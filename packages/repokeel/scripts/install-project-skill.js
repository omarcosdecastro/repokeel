/**
 * @fileoverview Create project-local entries for the pinned RepoKeel skill.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const checkout = ['tools', 'repokeel'];
const skillDirectory = [...checkout, 'packages', 'repokeel'];
const cliDirectory = [...checkout, 'packages', 'cli', 'bin'];
const readmeCheckDirectory = [...checkout, 'bin'];
const skillFile = 'SKILL.md';
const cliFile = 'repokeel.js';
const readmeCheckFile = 'readme-check.mjs';
const adapterName = 'repokeel-project';
const canonicalSkill = [...skillDirectory, skillFile].join('/');
const canonicalCli = [...cliDirectory, cliFile].join('/');
const canonicalReadmeCheck = [...readmeCheckDirectory, readmeCheckFile].join('/');

const sharedHosts = ['codex', 'antigravity', 'gemini', 'opencode', 'hermes', 'openclaw', 'shared'];
const hostFolders = new Map([
  ...sharedHosts.map((host) => [host, ['.agents']]),
  ['claude', ['.claude']],
  ['cursor', ['.cursor']],
  ['grok', ['.grok']],
  ['copilot', ['.github']]
]);
const allFolders = [...new Set([...hostFolders.values()].flat())];
export const DEFAULT_PROJECT_HOST = 'both';
hostFolders.set(DEFAULT_PROJECT_HOST, [...hostFolders.get('codex'), ...hostFolders.get('claude')]);
hostFolders.set('all', allFolders);
export const PROJECT_HOSTS = Object.freeze([...hostFolders.keys()]);

const adapter = Buffer.from(`---
name: repokeel-project
description: Use when you need to audit, document, scaffold, or maintain this repository with its pinned RepoKeel checkout.
license: MIT
metadata:
  author: "Marcos de Castro"
  x_twitter: "@oMarcosdeCastro"
---
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel for this project

1. Follow this project's repository instructions and work from its root.
2. Read the [pinned RepoKeel skill](../../../${canonicalSkill}) and resolve its references from that file's directory. If the checkout is missing, ask the user to initialize the recorded submodule.
3. Run \`node ${canonicalReadmeCheck} --path .\` for a read-only README check without installing dependencies.
4. With the CLI workspace dependencies in place, you can run \`node ${canonicalCli} audit --path .\` for a broader read-only audit.
   In the pinned skill's recipes, replace \`repokeel\` with \`node ${canonicalCli}\`.
   Use the pinned skill's preview and approval steps before repo changes.
`);
const trackedVariants = [adapter, Buffer.from(adapter.toString().replaceAll('\n', '\r\n'))];

function entryStat(filename) {
  return fs.lstatSync(filename, { bigint: true, throwIfNoEntry: false });
}

function sameEntry(left, right) {
  return left.dev === right.dev && left.ino === right.ino;
}

// Keep mutations relative to directories verified by identity. The caller restores cwd
// before returning, and the entire project installation runs synchronously.
function enterDirectory(directory, label, expected) {
  if (!expected?.isDirectory()) throw new Error(`${label} must be a real directory.`);
  process.chdir(directory);
  if (!sameEntry(expected, fs.statSync('.', { bigint: true }))) {
    throw new Error(`${label} changed during installation.`);
  }
}

function selectProject(input) {
  const directory = fs.realpathSync.native(input);
  const identity = entryStat(directory);
  enterDirectory(directory, 'Project path', identity);
  return { directory, identity };
}

function enterProjectPath(project, components, create = false) {
  const root = entryStat(project.directory);
  if (!root?.isDirectory() || !sameEntry(project.identity, root)) {
    throw new Error('Project directory changed during installation.');
  }
  enterDirectory(project.directory, 'Project directory', root);
  for (const [index, component] of components.entries()) {
    let expected = entryStat(component);
    if (!expected && !create) return false;
    if (!expected) {
      try {
        fs.mkdirSync(component);
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
      }
      expected = entryStat(component);
    }
    const label = components.slice(0, index + 1).join('/');
    enterDirectory(component, label, expected);
  }
  return true;
}

// Relative writes stay anchored to the current directory even if another process moves it.
function assertProjectPath(project, components) {
  const expected = path.join(project.directory, ...components);
  try {
    const root = entryStat(project.directory);
    if (root?.isDirectory() && sameEntry(project.identity, root) &&
        !path.relative(expected, fs.realpathSync.native('.'))) return;
  } catch (err) {
    if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') throw err;
  }
  throw new Error(`${components.join('/')} changed during installation.`);
}

function checkSource(project, checkoutDir) {
  const expected = path.join(project.directory, ...checkout);
  if (path.relative(expected, checkoutDir)) {
    throw new Error('Run the installer from the RepoKeel checkout at tools/repokeel inside the selected project.');
  }
  const files = [[skillDirectory, skillFile], [readmeCheckDirectory, readmeCheckFile], [cliDirectory, cliFile]];
  for (const [directory, file] of files) {
    if (!enterProjectPath(project, directory) || !entryStat(file)?.isFile()) {
      throw new Error(`Expected a regular file at ${[...directory, file].join('/')} in the pinned checkout.`);
    }
  }
}

function adapterState() {
  const original = entryStat(skillFile);
  if (!original) return 'create';
  if (!original.isFile()) return 'conflict';
  const expected = trackedVariants.find((bytes) => original.size === BigInt(bytes.length));
  if (!expected) return 'conflict';
  const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK } = fs.constants;
  const fd = fs.openSync(skillFile, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
  try {
    const opened = fs.fstatSync(fd, { bigint: true });
    if (!opened.isFile() || !sameEntry(original, opened)) return 'conflict';
    const bytes = Buffer.alloc(expected.length + 1);
    const count = fs.readSync(fd, bytes, 0, bytes.length, 0);
    return count === expected.length && bytes.subarray(0, count).equals(expected) ? 'unchanged' : 'conflict';
  } finally {
    fs.closeSync(fd);
  }
}

function publishAdapter(project, components) {
  enterProjectPath(project, components, true);
  let status = adapterState();
  assertProjectPath(project, components);
  if (status !== 'create') return status;

  // Publish only complete bytes and keep a concurrently created destination intact.
  const staged = `.repokeel-${randomUUID()}`;
  const fd = fs.openSync(staged, 'wx');
  try {
    try {
      fs.writeFileSync(fd, adapter);
    } finally {
      fs.closeSync(fd);
    }
    assertProjectPath(project, components);
    try {
      fs.linkSync(staged, skillFile);
      status = 'created';
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      status = adapterState() === 'unchanged' ? 'unchanged' : 'conflict';
    }
  } finally {
    fs.unlinkSync(staged);
  }
  assertProjectPath(project, components);
  return status;
}

function reportConflict(relative, reason = 'destination already exists with different content or type') {
  console.error(`  conflict ${relative} (${reason})`);
}

export function installProjectSkill({ projectPath, host = DEFAULT_PROJECT_HOST, write, checkoutDir }) {
  const originalCwd = process.cwd();
  try {
    const project = selectProject(projectPath);
    checkSource(project, checkoutDir);
    console.log(`RepoKeel project skill plan\nSource: ${canonicalSkill}`);
    const plans = hostFolders.get(host).map((folder) => {
      const components = [folder, 'skills', adapterName];
      const relative = [...components, skillFile].join('/');
      try {
        const status = enterProjectPath(project, components) ? adapterState() : 'create';
        if (status === 'conflict') reportConflict(relative);
        else console.log(`  ${status} ${relative}`);
        return { components, relative, status };
      } catch (err) {
        reportConflict(relative, err.message);
        return { components, relative, status: 'conflict' };
      }
    });
    if (plans.some(({ status }) => status === 'conflict')) return 1;
    if (!write) {
      if (plans.some(({ status }) => status === 'create')) console.log('Add --yes to create the planned files.');
      return 0;
    }
    for (const { components, relative } of plans) {
      const status = publishAdapter(project, components);
      if (status === 'conflict') {
        reportConflict(relative, 'destination changed after planning');
        return 1;
      }
      if (status === 'created') console.log(`  created ${relative}`);
    }
    return 0;
  } finally {
    try {
      process.chdir(originalCwd);
    } catch (err) {
      if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') throw err;
      throw new Error('Original working directory changed during installation.', { cause: err });
    }
  }
}
