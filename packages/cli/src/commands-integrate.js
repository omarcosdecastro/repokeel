/**
 * @fileoverview Preview or install the RepoKeel consumer workflow
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { getRepoKeelAuditWorkflow } from '@repokeel/lifecycle';

const workflowPath = '.github/workflows/repokeel-audit.yml';
const usage = `Usage: repokeel integrate github [--preview | --write] [--mode report|enforce]
       [--schedule weekly|daily|off] [--stage seed|public|community|governed]
       [--ref FULL_SHA] [--path DIRECTORY]

Print the workflow with no flags or --preview. Use --write to create ${workflowPath}.
Defaults: report mode, weekly schedule (Monday at 04:17 UTC), public stage and the bundled action pin.
The daily schedule runs at 04:17 UTC. --ref selects a reviewed 40-character RepoKeel commit SHA.`;

function parseOptions(args) {
  const { values, tokens } = parseArgs({ args, tokens: true, options: {
    mode: { type: 'string' }, schedule: { type: 'string' }, stage: { type: 'string' },
    ref: { type: 'string' }, path: { type: 'string' }, write: { type: 'boolean' }, preview: { type: 'boolean' }
  } });
  const seen = new Set();
  for (const token of tokens) {
    if (token.kind !== 'option') throw new Error('Unexpected argument.');
    if (seen.has(token.name)) throw new Error(`Repeated option: --${token.name}.`);
    seen.add(token.name);
  }
  if (values.write && values.preview) throw new Error('Choose either --preview or --write.');
  if (values.path !== undefined && !values.path.trim()) throw new Error('--path requires a directory.');
  return values;
}

function existingWorkflowMatches(target, bytes) {
  if (!fs.lstatSync(target).isFile()) throw new Error(`Expected a regular file at ${workflowPath}.`);
  const fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size !== bytes.length) return false;
    const current = Buffer.alloc(bytes.length);
    return fs.readSync(fd, current, 0, current.length, 0) === current.length && current.equals(bytes);
  } finally {
    fs.closeSync(fd);
  }
}

// Relative operations stay in the directory whose device and inode we verified.
function enterDirectory(directory) {
  const expected = fs.lstatSync(directory, { bigint: true });
  if (!expected.isDirectory()) throw new Error(`Expected a regular directory at ${directory}.`);
  process.chdir(directory);
  const actual = fs.statSync('.', { bigint: true });
  if (actual.dev !== expected.dev || actual.ino !== expected.ino) {
    throw new Error(`Directory changed during installation: ${directory}.`);
  }
}

function installWorkflow(root, yaml) {
  const originalCwd = process.cwd();
  try {
    enterDirectory(root);
    for (const component of ['.github', 'workflows']) {
      try {
        fs.mkdirSync(component);
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
      }
      enterDirectory(component);
    }
    const target = path.basename(workflowPath);
    const bytes = Buffer.from(yaml);
    const existing = () => existingWorkflowMatches(target, bytes) ? 'unchanged' : 'conflict';
    if (fs.lstatSync(target, { throwIfNoEntry: false })) return existing();
    // Publish the complete file exclusively, including when two installs run concurrently.
    const ready = `.repokeel-${randomUUID()}`;
    const fd = fs.openSync(ready, 'wx');
    try {
      try {
        fs.writeFileSync(fd, bytes);
      } finally {
        fs.closeSync(fd);
      }
      try {
        fs.linkSync(ready, target);
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
        return existing();
      }
      return 'created';
    } finally {
      fs.unlinkSync(ready);
    }
  } finally {
    process.chdir(originalCwd);
  }
}

export function cmdIntegrate(args) {
  if (args.includes('--help') || args.includes('-h') || args[0] === 'help') {
    console.log(usage);
    return 0;
  }
  let options, yaml;
  try {
    if (args[0] !== 'github') throw new Error('Expected the github integration.');
    options = parseOptions(args.slice(1));
    yaml = getRepoKeelAuditWorkflow(options);
  } catch (err) {
    console.error(`${err.message}\n${usage}`);
    return 2;
  }
  if (!options.write) {
    process.stdout.write(yaml);
    return 0;
  }
  try {
    const status = installWorkflow(path.resolve(options.path ?? '.'), yaml);
    if (status === 'conflict') {
      console.error(`Existing ${workflowPath} differs. Review the YAML below and merge the desired settings manually.`);
      process.stdout.write(yaml);
      return 1;
    }
    console.log(`${workflowPath}: ${status}`);
    return 0;
  } catch (err) {
    console.error(err.message);
    return 1;
  }
}
