/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import fs from 'node:fs';
import path from 'node:path';
import { workingPaths, workingStat } from './share-snapshots.js';

const SKIP_DIRECTORY = new Set(['.git', '.repokeel', 'node_modules', 'dist', 'build']);
const MAX_DEPTH = 6;
const MAX_ENTRIES = 10000;
const FIXTURE = /(?:^|\/)(?:__fixtures__|fixtures?|testdata|test-data)(?:\/|$)/i;
const HARNESS_RULE = /(?:^|\/)(?:CLAUDE(?:\.local)?\.md|GEMINI\.md|\.cursorrules|\.windsurfrules|\.github\/copilot-instructions\.md|\.github\/instructions\/.+\.instructions\.md|\.claude\/rules\/.+\.md|\.cursor\/rules\/.+\.mdc|\.windsurf\/rules\/.+\.md|\.agent\/(?:rules|workflows)\/.+\.md)$/;
const TECHNICAL_DOC = /\.(?:md|markdown|mdx|rst|adoc|asciidoc)$|(?:^|\/)(?:README|CHANGELOG|CONTRIBUTING|llms(?:-full)?)\.txt$|(?:^|\/)docs?\/.+\.txt$/i;

export const isSkill = rel => path.posix.basename(rel) === 'SKILL.md';

export function fallbackPaths(root) {
  const paths = new Set();
  let entries = 0;
  let incomplete = false;
  let observed = false;

  function walk(dir, depth) {
    if (dir && !workingStat(root, dir)?.isDirectory()) {
      incomplete = true;
      return;
    }
    let scan;
    try {
      scan = fs.opendirSync(path.join(root, dir));
      observed = true;
      while (entries < MAX_ENTRIES) {
        const entry = scan.readSync();
        if (!entry) return;
        entries++;
        const rel = dir ? `${dir}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          if (SKIP_DIRECTORY.has(entry.name)) continue;
          if (depth === MAX_DEPTH) incomplete = true;
          else walk(rel, depth + 1);
        } else {
          paths.add(rel);
        }
      }
      incomplete = true;
    } catch {
      incomplete = true;
    } finally {
      scan?.closeSync();
    }
  }

  walk('', 0);
  return { source: 'filesystem', paths, observed, incomplete };
}

export function agentSelection(root) {
  try {
    const paths = workingPaths(root);
    if (paths) return { source: 'git', paths, observed: true, incomplete: false };
  } catch {
    return { source: 'unknown', paths: new Set(), observed: false, incomplete: true };
  }
  return fallbackPaths(root);
}

function isSkillReference(rel, paths) {
  let dir = path.posix.dirname(rel);
  while (dir !== '.') {
    if (path.posix.basename(dir) === 'references' && paths.has(path.posix.join(dir, '..', 'SKILL.md'))) return true;
    dir = path.posix.dirname(dir);
  }
  return false;
}

function roleOf(rel, paths) {
  if (/(?:^|\/)AGENTS(?:\.override)?\.md$/.test(rel)) return 'canonical-instruction';
  if (HARNESS_RULE.test(rel)) return 'harness-rule';
  if (isSkill(rel)) return 'skill';
  if (isSkillReference(rel, paths)) return 'skill-reference';
  if (TECHNICAL_DOC.test(rel)) return 'technical-doc';
  return null;
}

function printablePath(rel) {
  // JSON quoting also confines filenames containing newlines or terminal control characters.
  return escapeInvisible(JSON.stringify(rel));
}

function escapeInvisible(text) {
  return text.replace(/[\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g,
    char => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'));
}

export function cmdAgentInventory(parsed, root) {
  const { source, paths, observed } = agentSelection(root);
  const files = [];
  let unavailable = false;
  for (const rel of [...paths].sort()) {
    // Reject absolute and unsafe names before inspecting or reporting any metadata.
    if (path.win32.isAbsolute(rel) || rel.split('/').some(part => !part || part === '.' || part === '..')) {
      unavailable = true;
      continue;
    }
    const role = roleOf(rel, paths);
    if (!role) continue;
    const stat = workingStat(root, rel);
    const bytes = stat?.isFile() ? stat.size : null;
    if (bytes === null) unavailable = true;
    files.push({ path: rel, role, bytes, fixture: FIXTURE.test(rel) });
  }
  const coverage = !observed ? 'unobserved' : source === 'git' && !unavailable ? 'complete' : 'partial';
  if (parsed.flags?.json || parsed.options?.json) {
    console.log(escapeInvisible(JSON.stringify({ source, coverage, files }, null, 2)));
  } else {
    console.log(`Agent Inventory (${source}, ${coverage})`);
    for (const file of files) {
      const size = file.bytes === null ? 'unavailable' : `${file.bytes} bytes`;
      console.log(`  ${file.role}${file.fixture ? ' (fixture)' : ''}  ${size}  ${printablePath(file.path)}`);
    }
  }
  return observed ? 0 : 1;
}
