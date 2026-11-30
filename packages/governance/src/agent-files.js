/**
 * @fileoverview Lean agent instruction files: a short AGENTS.md built from repository evidence,
 * a Copilot file that points to it instead of repeating it, and checks for both.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { markdownContainerLine } from './markdown-containers.js';

import { projectCommandGroups } from './project-commands.js';
export { projectCommandGroups, projectCommands } from './project-commands.js';

// RepoKeel heuristic: a root AGENTS.md is read on every task, so it stays short.
export const AGENTS_MAX_LINES = 100;
// Codex reads at most project_doc_max_bytes (32 KiB by default) of AGENTS.md text; the rest is cut.
export const AGENTS_MAX_BYTES = 32 * 1024;

const LOCAL_PATH = /(?:^|[\s"'`(])((?:\/Users|\/home)\/[A-Za-z0-9._-]+\/[^\s"'`)]*|[A-Za-z]:\\Users\\[^\s"'`)]+)/;

function finding(id, severity, title, message, fixHint, evidencePath) {
  return { id, layer: 'governance', severity, title, message, fixHint, evidencePath, autoFixable: false };
}

/** Generate only task commands and links to repository-specific instructions. */
export function getLeanAgentsTemplate(info = {}) {
  const groups = projectCommandGroups(info);
  const lines = [`# ${info.name || 'Project'}`, '', '## Commands', ''];
  if (!groups.length) lines.push('No build or test command was detected in the root project files.');
  else {
    lines.push('Run the command for your task from the repository root.', '');
    for (const group of groups) {
      if (group.note) lines.push(group.note, '');
      lines.push(`From \`${group.source}\`:`, '', '```bash', ...group.commands, '```', '');
    }
  }
  if (info.contributingPath) {
    lines.push('', `Follow the [contribution guide](${info.contributingPath}) for project-specific requirements.`);
  }
  return lines.join('\n').trimEnd() + '\n';
}

export function getCopilotInstructionsTemplate() {
  return 'Follow the [repository instructions](../AGENTS.md).\n';
}

/**
 * @param {string} text AGENTS.md content
 * @param {{file?: string}} [opts]
 * @returns {object[]}
 */
export function lintAgentsMd(text, opts = {}) {
  const file = opts.file || 'AGENTS.md';
  const raw = String(text || '');
  const out = [];
  if (!raw.trim()) {
    return [finding('AGENTS_EMPTY', 'warning', 'Empty agent instructions', `${file} is empty.`, 'Write the build and test commands and the folder layout.', file)];
  }
  const lines = raw.split(/\r?\n/);
  const bytes = Buffer.byteLength(raw, 'utf8');
  if (bytes > AGENTS_MAX_BYTES) {
    out.push(finding('AGENTS_OVER_CAP', 'error', 'Agent instructions will be cut',
      `${file} is ${bytes} bytes. Codex stops reading at 32 KiB by default, so the end of the file is lost.`,
      'Move task-specific detail into docs/ or nested AGENTS.md files and link them.', file));
  }
  if (lines.length > AGENTS_MAX_LINES) {
    out.push(finding('AGENTS_TOO_LONG', 'warning', 'Agent instructions are long',
      `${file} has ${lines.length} lines; every task pays for all of them.`,
      `Keep the root file under ${AGENTS_MAX_LINES} lines: identity, commands, layout, a few rules. Link the rest.`, file));
  }
  const containers = {};
  let fence = null;
  let nonempty = false;
  let fencedCommand = false;
  for (const line of lines) {
    const scope = markdownContainerLine(line, containers, Boolean(fence));
    if (fence && scope.line.trim() && (scope.depth < fence.depth || scope.indent < fence.indent)) fence = null;
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(scope.line);
    if (!fence && marker) {
      fence = { depth: scope.depth, indent: scope.indent, marker: marker[1], command: /^(?:bash|sh|shell|console|zsh|powershell|ps1)?$/.test(marker[2].trim()) };
      nonempty = false;
    } else if (fence && marker && marker[1][0] === fence.marker[0] && marker[1].length >= fence.marker.length && !marker[2].trim()) {
      if (fence.command && nonempty) { fencedCommand = true; break; }
      fence = null;
    } else if (fence && scope.line.trim()) nonempty = true;
  }
  const hasCommand = fencedCommand || /`[^`\n]*\b(npm|pnpm|yarn|make|cargo|go|pytest|python3?|uv|node|gradle|mvn|dotnet|swift|bundle|just)\b[^`\n]*`/.test(raw);
  if (!hasCommand) {
    out.push(finding('AGENTS_NO_COMMANDS', 'warning', 'No commands for agents to run',
      `${file} names no build or test command, so agents guess.`, 'Add the exact test and build commands in a ```bash block.', file));
  }
  const local = lines.map((l, i) => [LOCAL_PATH.exec(l), i + 1]).find(([m]) => m);
  if (local) {
    out.push(finding('AGENTS_LOCAL_PATH', 'warning', 'Machine-specific path in shared instructions',
      `Line ${local[1]} names ${local[0][1].slice(0, 60)}; it does not exist on anyone else's machine and reveals a user name.`,
      'Use paths relative to the repository root.', file));
  }
  return out;
}

/**
 * Flags a Copilot file that repeats AGENTS.md (Copilot reads both, so repeats cost twice).
 * @param {string} copilot
 * @param {string} agents
 * @returns {object[]}
 */
export function lintCopilotInstructions(copilot, agents) {
  const norm = (s) => String(s || '').split(/\r?\n/).map((l) => l.trim().toLowerCase()).filter((l) => l.length > 30);
  const agentLines = new Set(norm(agents));
  const repeated = norm(copilot).filter((l) => agentLines.has(l));
  const out = [];
  if (repeated.length >= 3) {
    out.push(finding('COPILOT_REPEATS_AGENTS', 'info', 'Copilot instructions repeat AGENTS.md',
      `${repeated.length} lines appear in both files. Copilot loads both, so each repeat is read twice.`,
      'Keep shared rules in AGENTS.md only; leave Copilot-specific notes in .github/copilot-instructions.md.', '.github/copilot-instructions.md'));
  }
  const local = LOCAL_PATH.exec(String(copilot || ''));
  if (local) {
    out.push(finding('AGENTS_LOCAL_PATH', 'warning', 'Machine-specific path in shared instructions',
      `.github/copilot-instructions.md names ${local[1].slice(0, 60)}.`, 'Use paths relative to the repository root.', '.github/copilot-instructions.md'));
  }
  return out;
}
