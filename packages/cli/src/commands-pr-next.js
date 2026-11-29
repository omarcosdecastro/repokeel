/**
 * CLI Command: repokeel pr next
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * One iteration of the PR follow-up loop: read the PR (from --input or a read-only `gh pr view`),
 * print the one next action. Never merges. Exit 0 stop/wait/ready, 1 action needed, 2 bad input.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { decidePrNextStep, PR_NEXT_FIELDS, PR_NEXT_ACTIONS_OK } from '@repokeel/lifecycle';
import { c } from './colors.js';

const MAX_INPUT_BYTES = 2 * 1024 * 1024;

function readPr(parsed, targetDir) {
  const input = parsed.options?.input;
  if (input) {
    const full = path.resolve(targetDir, String(input));
    const stat = fs.statSync(full);
    if (!stat.isFile()) throw new Error(`${input} is not a file`);
    if (stat.size > MAX_INPUT_BYTES) throw new Error(`${input} exceeds ${MAX_INPUT_BYTES} bytes`);
    return fs.readFileSync(full, 'utf-8');
  }
  const number = parsed.options?.pr;
  if (!number || !/^\d+$/.test(String(number))) throw new Error('give --input <pr.json> or --pr <number>');
  const args = ['pr', 'view', String(number), '--json', PR_NEXT_FIELDS];
  const repo = parsed.options?.repo;
  if (repo) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(String(repo))) throw new Error('--repo must be owner/name');
    args.push('-R', String(repo));
  }
  return execFileSync('gh', args, { cwd: targetDir, encoding: 'utf-8', maxBuffer: MAX_INPUT_BYTES, stdio: ['ignore', 'pipe', 'pipe'] });
}

function intOption(value, name, min) {
  if (value === undefined) return undefined;
  if (!/^\d+$/.test(String(value)) || Number(value) < min) throw new Error(`--${name} must be an integer >= ${min}`);
  return Number(value);
}

export function handlePrNext(parsed, targetDir, isJson) {
  let pr;
  let opts;
  try {
    const text = readPr(parsed, targetDir);
    if (!text.trim()) throw new Error('empty PR JSON');
    pr = JSON.parse(text);
    if (!pr || typeof pr !== 'object' || Array.isArray(pr) || !('state' in pr)) {
      throw new Error("expected a gh pr view --json object with 'state'");
    }
    opts = {
      me: parsed.options?.me ? String(parsed.options.me) : '',
      cap: intOption(parsed.options?.cap, 'cap', 1) ?? 3,
      pushes: intOption(parsed.options?.pushes, 'pushes', 0) ?? null,
      bots: String(parsed.options?.bot || '').split(',').map((s) => s.trim()).filter(Boolean)
    };
  } catch (err) {
    console.error(`${c.red}repokeel pr next: ${err.message}${c.reset}`);
    return 2;
  }
  const result = decidePrNextStep(pr, opts);
  if (isJson) {
    console.log(JSON.stringify(result));
  } else {
    const color = PR_NEXT_ACTIONS_OK.has(result.action) ? c.green : c.yellow;
    console.log(`${color}${c.bold}${result.action}${c.reset}  ${result.reasons.join('; ')}`);
  }
  return PR_NEXT_ACTIONS_OK.has(result.action) ? 0 : 1;
}

export function printNextHelp() {
  return `
  next             One PR follow-up iteration: the single next action (never merges)

Next Options:
  --input <file>   gh pr view --json output (max 2 MB), or
  --pr <number>    read the PR with a read-only gh pr view [--repo owner/name]
  --me <login>     login whose events are not reviews (default: the PR author)
  --cap <n>        pushes since the last human event before ask-human (default 3)
  --pushes <n>     fix pushes this loop already made (when the PR has no human event)
  --bot <a,b>      extra bot or app logins`;
}
