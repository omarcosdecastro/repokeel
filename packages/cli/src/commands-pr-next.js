/**
 * CLI Command: repokeel pr next
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * One iteration of the PR follow-up loop: read the PR (from --input or a read-only `gh pr view`),
 * print the one next action. Never merges. Exit 0 stop/wait/ready, 1 action needed, 2 bad input.
 */

import { execFileSync } from 'node:child_process';
import { readCheckedBytes } from '@repokeel/core';
import { decidePrNextStep, PR_NEXT_FIELDS, PR_NEXT_ACTIONS_OK } from '@repokeel/lifecycle';
import { c } from './colors.js';

const MAX_INPUT_BYTES = 2 * 1024 * 1024;
const VALUE_OPTIONS = new Set(['--input', '--pr', '--repo', '--path', '--me', '--bot', '--cap', '--pushes']);
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function validateValueOptions(args) {
  // The shared parser keeps only the last assigned value of each option.
  for (const [index, arg] of args.entries()) {
    const separator = arg.indexOf('=');
    const option = separator < 0 ? arg : arg.slice(0, separator);
    if (!VALUE_OPTIONS.has(option)) continue;
    const value = separator < 0 ? args[index + 1] : arg.slice(separator + 1);
    if (!value?.trim() || (separator < 0 && value.startsWith('-'))) {
      throw new Error(`${option} requires a non-blank value`);
    }
  }
}

function readPr(parsed, targetDir) {
  const input = parsed.options?.input;
  if (input) return readCheckedBytes(targetDir, String(input), MAX_INPUT_BYTES, false);
  const number = parsed.options?.pr;
  if (!number || !/^\d+$/.test(String(number))) throw new Error('give --input <pr.json> or --pr <number>');
  const args = ['pr', 'view', String(number), '--json', PR_NEXT_FIELDS];
  const repo = parsed.options?.repo;
  if (repo) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(String(repo))) throw new Error('--repo must be owner/name');
    args.push('-R', String(repo));
  }
  return execFileSync('gh', args, {
    cwd: targetDir, maxBuffer: MAX_INPUT_BYTES, timeout: 20_000, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' }
  });
}

function intOption(value, name, min) {
  if (value === undefined) return undefined;
  const number = Number(value);
  if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(number) || number < min) {
    throw new Error(`--${name} must be a safe integer >= ${min}`);
  }
  return number;
}

export function handlePrNext(parsed, targetDir, isJson) {
  let pr;
  let opts;
  try {
    validateValueOptions(parsed.rawArgs);
    opts = {
      me: parsed.options?.me ? String(parsed.options.me) : '',
      cap: intOption(parsed.options?.cap, 'cap', 1) ?? 3,
      pushes: intOption(parsed.options?.pushes, 'pushes', 0) ?? null,
      bots: String(parsed.options?.bot || '').split(',').map((s) => s.trim()).filter(Boolean)
    };
    const text = utf8.decode(readPr(parsed, targetDir));
    if (!text.trim()) throw new Error('empty PR JSON');
    try { pr = JSON.parse(text); }
    catch { throw new Error('invalid PR JSON'); }
    if (!pr || typeof pr !== 'object' || Array.isArray(pr) || !('state' in pr)) {
      throw new Error("expected a gh pr view --json object with 'state'");
    }
  } catch (err) {
    console.error(`${c.red}repokeel pr next: ${err.message}${c.reset}`);
    return 2;
  }
  const result = decidePrNextStep(pr, opts);
  if (isJson) {
    console.log(JSON.stringify(result));
  } else {
    const color = PR_NEXT_ACTIONS_OK.has(result.action) ? c.green : c.yellow;
    console.log(`${color}${c.bold}${result.action}${c.reset}  ${result.reasons.join('\n  ')}`);
  }
  return PR_NEXT_ACTIONS_OK.has(result.action) ? 0 : 1;
}

export function printNextHelp() {
  return `
  next             One PR follow-up iteration: the single next action (never merges)

Next Options:
  --input <file>   gh pr view --json output (max 2 MiB), or
  --pr <number>    read the PR with a read-only gh pr view [--repo owner/name]
  --me <login>     login whose events are not reviews (default: the PR author)
  --cap <n>        pushes since the last human event before ask-human (default 3)
  --pushes <n>     fix pushes this loop already made (when the PR has no human event)
  --bot <a,b>      extra bot or app logins`;
}
