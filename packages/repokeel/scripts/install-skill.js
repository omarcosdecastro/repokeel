#!/usr/bin/env node
/**
 * @fileoverview RepoKeel skill installer: links this skill folder into the skill directory of each
 * AI tool already installed under $HOME. It never creates a tool's home folder, never deletes a
 * real directory, and replaces only symlinks.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skillPackageDir = path.resolve(__dirname, '..');

// [tool home folder, skill directory inside it]. A tool counts as installed when its home folder exists.
const TOOLS = [
  ['.agents', 'skills'],
  ['.claude', 'skills'],
  ['.codex', 'skills'],
  ['.cursor', 'skills'],
  ['.gemini', path.join('config', 'skills')],
  ['.gemini', path.join('antigravity', 'skills')],
  [path.join('.config', 'opencode'), 'skills']
];

/**
 * Where links go. REPOKEEL_SKILL_HUB names an optional shared skills folder that holds the one
 * canonical link; every tool link then points at it, so moving the checkout means fixing one link.
 * @returns {{hub: string|null, targets: string[]}}
 */
export function planTargets() {
  const home = os.homedir();
  const hubRoot = process.env.REPOKEEL_SKILL_HUB ? path.resolve(process.env.REPOKEEL_SKILL_HUB) : null;
  const targets = TOOLS
    .filter(([root]) => existsSync(path.join(home, root)))
    .map(([root, dir]) => path.join(home, root, dir, 'repokeel'));
  return { hub: hubRoot ? path.join(hubRoot, 'repokeel') : null, targets: [...new Set(targets)] };
}

async function linkInto(source, target) {
  await fs.mkdir(path.dirname(target), { recursive: true });
  try {
    const stat = await fs.lstat(target);
    if (!stat.isSymbolicLink()) throw new Error('a real directory or file is already there; left untouched');
    await fs.unlink(target);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  await fs.symlink(source, target, 'dir');
}

/** Links the skill into every installed tool, through REPOKEEL_SKILL_HUB when it is set. */
export async function installSkill() {
  const { hub, targets } = planTargets();
  console.log('RepoKeel skill installation');
  let source = skillPackageDir;
  if (hub) {
    try {
      await linkInto(skillPackageDir, hub);
      console.log(`✓ Shared skills folder: ${hub}`);
      source = hub;
    } catch (err) {
      console.warn(`▲ Skipped the shared folder ${hub}: ${err.message}. Tools link to the package folder instead.`);
    }
  }
  let linked = 0;
  for (const target of targets) {
    try {
      await linkInto(source, target);
      console.log(`  ✓ ${target}`);
      linked++;
    } catch (err) {
      console.warn(`  ▲ Skipped ${target}: ${err.message}`);
    }
  }
  if (!targets.length) console.log('No AI tool folder found under your home (.claude, .codex, .cursor, .agents, .gemini, .config/opencode).');
  console.log(`\nLinked RepoKeel into ${linked} tool folder(s).`);
  return linked;
}

export const USAGE = `Usage: node install-skill.js [--yes]      (or: repokeel skill install [--yes])

Links the RepoKeel skill into the skill folder of each AI tool already installed under $HOME
(.claude, .codex, .cursor, .agents, .gemini, .config/opencode). Tools that are not installed are left alone.
Set REPOKEEL_SKILL_HUB=<folder> to keep one canonical link there and point every tool at it.
It replaces only symlinks; a real directory is never deleted.
Without --yes it prints the plan and changes nothing.`;

export function printPlan() {
  const { hub, targets } = planTargets();
  console.log(USAGE);
  console.log('\nPlanned links:');
  if (hub) console.log(`  ${hub}  (shared folder)`);
  for (const t of targets) console.log(`  ${t}`);
  if (!hub && !targets.length) console.log('  none: no AI tool folder found');
}

if (process.argv[1] && process.argv[1].endsWith('install-skill.js')) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(USAGE);
    process.exit(0);
  }
  if (!args.includes('--yes')) {
    printPlan();
    process.exit(0);
  }
  installSkill().catch((err) => {
    console.error('Failed to install the RepoKeel skill:', err);
    process.exit(1);
  });
}
