/**
 * @fileoverview Checks SKILL.md files against the Agent Skills specification (agentskills.io):
 * front matter that every host can parse, a valid name that matches its folder, a description
 * within limits. A skill that parses in one host can vanish silently in a stricter one.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

export const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SKILL_NAME_MAX = 64;
export const SKILL_DESCRIPTION_MAX = 1024;
export const SKILL_COMPATIBILITY_MAX = 500;
export const SKILL_BODY_LINES = 500;

function finding(id, severity, title, message, fixHint, evidencePath, line) {
  return { id, layer: 'governance', severity, title, message, fixHint, evidencePath, line, autoFixable: false };
}

/** Reads top-level scalar keys, joining block (|, >) and indented continuation lines. */
function topLevel(lines) {
  const keys = {};
  let current = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = /^([A-Za-z][\w-]*):(?:\s(.*)|$)/.exec(line);
    if (m) {
      current = { raw: (m[2] || '').trim(), line: i + 2, parts: [] };
      keys[m[1]] = current;
    } else if (current && /^\s+\S/.test(line)) {
      current.parts.push(line.trim());
    } else if (line.trim()) {
      current = null;
    }
  }
  for (const k of Object.values(keys)) {
    const block = /^[|>][+-]?$/.test(k.raw);
    let value = block ? k.parts.join(k.raw[0] === '|' ? '\n' : ' ') : [k.raw, ...k.parts].join(' ').trim();
    if (/^(["']).*\1$/s.test(value)) value = value.slice(1, -1);
    k.value = value;
    k.plain = !block && k.raw !== '' && !/^["'[{|>]/.test(k.raw);
  }
  return keys;
}

/**
 * @param {string} text SKILL.md content
 * @param {{file?: string, dirName?: string}} [opts]
 * @returns {object[]}
 */
export function lintSkillMd(text, opts = {}) {
  const file = opts.file || 'SKILL.md';
  const out = [];
  const src = String(text || '').replace(/^\uFEFF/, '');
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(src);
  if (!m) {
    return [finding('SKILL_NO_FRONTMATTER', 'error', 'SKILL.md without front matter',
      'Hosts find a skill by its YAML front matter (name, description). Without it the skill never loads.',
      'Start the file with ---, name: <folder-name>, description: <what it does and when to use it>, ---.', file, 1)];
  }
  const lines = m[1].split(/\r?\n/);
  const tab = lines.findIndex((l) => /^\s*\t/.test(l));
  if (tab !== -1) {
    out.push(finding('SKILL_YAML_TAB', 'error', 'Tab in front matter indentation',
      'YAML forbids tabs for indentation; strict parsers reject the whole block.', 'Indent with spaces.', file, tab + 2));
  }
  const keys = topLevel(lines);
  for (const [key, k] of Object.entries(keys)) {
    if (k.plain && /:\s|\s#/.test(k.value)) {
      out.push(finding('SKILL_YAML_COLON', 'warning', 'Unquoted value a strict parser misreads',
        `The ${key} value holds ": " or " #". Lenient hosts accept it; strict YAML parsers fail or cut it.`,
        `Quote the value: ${key}: "..."`, file, k.line));
    }
  }
  const name = keys.name?.value;
  if (!name) {
    out.push(finding('SKILL_NAME_MISSING', 'error', 'Skill without a name', 'The name field is required.', 'Add name: <folder-name>.', file, 2));
  } else {
    if (!SKILL_NAME.test(name) || name.length > SKILL_NAME_MAX) {
      out.push(finding('SKILL_NAME_INVALID', 'warning', 'Skill name breaks the specification',
        `"${name}" must be 1-64 lowercase letters, digits and single hyphens, not starting or ending with one.`,
        'Rename it, for example "my-skill", and rename the folder to match.', file, keys.name.line));
    }
    if (opts.dirName && name !== opts.dirName) {
      out.push(finding('SKILL_NAME_DIR_MISMATCH', 'warning', 'Skill name differs from its folder',
        `name is "${name}" but the folder is "${opts.dirName}". The specification requires them to match.`,
        'Rename the folder or the name so they are equal.', file, keys.name.line));
    }
  }
  const description = keys.description?.value;
  if (!description) {
    out.push(finding('SKILL_DESCRIPTION_MISSING', 'error', 'Skill without a description',
      'Agents choose a skill from its description alone.', 'Add description: what it does and when to use it, with the words users type.', file, 2));
  } else if (description.length > SKILL_DESCRIPTION_MAX) {
    out.push(finding('SKILL_DESCRIPTION_TOO_LONG', 'warning', 'Description over 1024 characters',
      `The description has ${description.length} characters; hosts may cut or reject it.`, 'Keep the trigger words; move detail into the body.', file, keys.description.line));
  }
  const compat = keys.compatibility?.value;
  if (compat && compat.length > SKILL_COMPATIBILITY_MAX) {
    out.push(finding('SKILL_COMPATIBILITY_TOO_LONG', 'warning', 'Compatibility over 500 characters',
      `compatibility has ${compat.length} characters.`, 'State only the hard requirements: host, runtime, network.', file, keys.compatibility.line));
  }
  const bodyLines = src.slice(m[0].length).split('\n').length;
  if (bodyLines > SKILL_BODY_LINES) {
    out.push(finding('SKILL_BODY_LONG', 'info', 'SKILL.md body over 500 lines',
      `${bodyLines} lines load into the agent's context every time the skill runs.`, 'Move detail into references/ files that the body links one level deep.', file));
  }
  return out;
}
