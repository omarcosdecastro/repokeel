#!/usr/bin/env node
/**
 * @fileoverview Preview or install personal links or project-local RepoKeel skill entries.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs/promises';
import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { DEFAULT_PROJECT_HOST, installProjectSkill, PROJECT_HOSTS } from './install-project-skill.js';

const scriptFile = fileURLToPath(import.meta.url);
const __dirname = path.dirname(scriptFile);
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
  const parent = await fs.realpath(path.dirname(target));
  const sourceParent = await fs.realpath(path.dirname(source));
  const desired = path.join(sourceParent, path.basename(source));
  if (path.join(parent, path.basename(target)) === desired) return; // The tool folder is also the hub.

  let current;
  try {
    current = await fs.readlink(target);
  } catch (err) {
    if (err.code === 'ENOENT') return fs.symlink(source, target, 'dir');
    if (err.code === 'EINVAL') throw new Error('a real directory or file is already there; left untouched');
    throw err;
  }
  const currentPath = path.resolve(parent, current);
  if (currentPath === source || currentPath === desired) return;
  // Only a direct link to this checkout can migrate to its shared hub.
  if (source === skillPackageDir || currentPath !== skillPackageDir) {
    throw new Error('a link to another skill source is already there; left untouched');
  }
  const stage = await fs.mkdtemp(path.join(parent, '.repokeel-link-'));
  try {
    const replacement = path.join(stage, 'repokeel');
    await fs.symlink(source, replacement, 'dir');
    await fs.rename(replacement, target);
  } finally {
    await fs.rm(stage, { recursive: true, force: true });
  }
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

const hostChoices = PROJECT_HOSTS.join(', ');
export const USAGE = `Usage: repokeel skill install [--yes]
       repokeel skill install --scope project --path DIRECTORY [--host HOST] [--yes]
       node install-skill.js [same options]

Personal installation links the skill into the skill folder of each AI tool already installed under $HOME
(.claude, .codex, .cursor, .agents, .gemini, .config/opencode). Tools that are not installed are left alone.
Set REPOKEEL_SKILL_HUB=<folder> to keep one canonical link there and point every tool at it.
Existing directories and links to other skill sources are kept. Direct links to this checkout can move to the shared hub.

Project installation uses the checkout at DIRECTORY/tools/repokeel.
Project hosts are ${hostChoices}.
The default ${DEFAULT_PROJECT_HOST} selects .agents and .claude. Select all for all five project skill directories.
Existing project files are kept.
Without --yes the installer prints the plan and changes nothing.`;

export function printPlan() {
  const { hub, targets } = planTargets();
  console.log(USAGE);
  console.log('\nPlanned links:');
  if (hub) console.log(`  ${hub}  (shared folder)`);
  for (const t of targets) console.log(`  ${t}`);
  if (!hub && !targets.length) console.log('  none: no AI tool folder found');
}

function parseInstallOptions(args) {
  const { values, tokens } = parseArgs({
    args,
    tokens: true,
    options: {
      scope: { type: 'string' },
      path: { type: 'string' },
      host: { type: 'string' },
      yes: { type: 'boolean' }
    }
  });
  const seen = new Set();
  for (const token of tokens) {
    if (token.kind !== 'option') throw new Error('Unexpected argument.');
    if (seen.has(token.name)) throw new Error(`Repeated option: --${token.name}.`);
    seen.add(token.name);
  }
  if (values.scope === undefined) {
    if (values.path !== undefined || values.host !== undefined) {
      throw new Error('--path and --host require --scope project.');
    }
    return values;
  }
  if (values.scope !== 'project') throw new Error('--scope must be project.');
  if (!values.path?.trim() || /[\u0000-\u001f\u007f-\u009f]/.test(values.path) ||
      Buffer.byteLength(values.path) > 4096 || (path.parse(values.path).root && !path.isAbsolute(values.path))) {
    throw new Error('--scope project requires a valid --path DIRECTORY.');
  }
  if (values.host !== undefined && !PROJECT_HOSTS.includes(values.host)) {
    throw new Error(`--host must be one of ${hostChoices}.`);
  }
  return values;
}

export async function runSkillInstaller(args) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(USAGE);
    return 0;
  }
  let options;
  try {
    options = parseInstallOptions(args);
  } catch (err) {
    console.error(`Invalid skill install options: ${err.message}`);
    return 2;
  }
  try {
    if (options.scope === 'project') {
      return installProjectSkill({
        projectPath: options.path,
        host: options.host,
        write: options.yes,
        checkoutDir: path.resolve(skillPackageDir, '../..')
      });
    }
    if (options.yes) await installSkill();
    else printPlan();
    return 0;
  } catch (err) {
    console.error(`Failed to install the RepoKeel skill: ${err.message}`);
    return 1;
  }
}

function isScriptEntryPoint() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(scriptFile);
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return false;
    throw err;
  }
}

if (import.meta.main ?? isScriptEntryPoint()) {
  process.exitCode = await runSkillInstaller(process.argv.slice(2));
}
