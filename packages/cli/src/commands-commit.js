/**
 * CLI Commands: repokeel commit check | hook, repokeel readme check
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * commit check: lints commit messages (a file for the commit-msg hook, a range, or the commits not
 * yet pushed). Conventional Commits and DCO turn on by flag or when the repository asks for them.
 * readme check: plain-language, accessibility and first-screen checks for a README.
 * Exit 0 clean, 1 errors (or warnings with --strict), 2 usage error.
 */

import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintCommitMessage, detectCommitPolicy, runGit, PRIVATE_SESSION_LINK } from '@repokeel/lifecycle';
import { lintReadme, readReadmeText, readCheckedBytes } from '@repokeel/core';
import { runReadmeCheck } from './commands-readme.js';
import { c } from './colors.js';

const MAX_MSG = 64 * 1024;
const MAX_COMMITS = 200;
const UTF8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const HOOK_NAME = 'commit-msg';
const CLI_ENTRY = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const CHECK_COMMAND = `${shellArg(process.execPath)} ${shellArg(CLI_ENTRY)} commit check`;

const sev = (s) => (s === 'error' ? c.red : s === 'warning' ? c.yellow : c.gray);
const wantJson = (p) => Boolean(p.flags?.json || p.options?.json);

function commitsInRange(targetDir, range) {
  try {
    const args = [
      'log', `-n${MAX_COMMITS + 1}`, '-z', '--no-show-signature', '--no-notes', '--encoding=UTF-8',
      '--format=%H%x00%B', '--end-of-options', range, '--',
    ];
    const out = UTF8.decode(execFileSync('git', args, {
      cwd: targetDir, timeout: 15000, stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: (MAX_COMMITS + 1) * (MAX_MSG + 66),
    }));
    const fields = out.split('\0');
    if (fields.pop() !== '' || fields.length % 2 || fields.length > 2 * MAX_COMMITS) return null;
    const commits = [];
    for (let i = 0; i < fields.length; i += 2) {
      const [sha, message] = [fields[i], fields[i + 1]];
      if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(sha) || Buffer.byteLength(message) > MAX_MSG) return null;
      commits.push({ sha: sha.slice(0, 7), message });
    }
    return commits;
  } catch {
    return null;
  }
}

export function cmdCommit(parsed, targetDir) {
  if (parsed.subcommand === 'hook') return cmdCommitHook(parsed, targetDir);
  if (parsed.subcommand !== 'check') {
    console.log('Usage: repokeel commit check [--message-file F | --range A..B] [--conventional] [--signoff] [--strict] [--json]\n       repokeel commit hook [--preview | --write]\n\nWrite a short subject that names the change. Use a blank line before a body that explains why.');
    return parsed.subcommand ? 2 : 0;
  }
  const messageFile = parsed.options['message-file'];
  const requestedRange = parsed.options.range;
  if (parsed.flags['message-file'] || parsed.flags.range || messageFile?.trim() === '' ||
    requestedRange?.trim() === '' || (messageFile && requestedRange)) {
    console.error('repokeel commit check: provide one nonempty --message-file or --range value.');
    return 2;
  }
  const policy = detectCommitPolicy(targetDir);
  const opts = { conventional: Boolean(parsed.flags.conventional || policy.conventional), signoff: Boolean(parsed.flags.signoff || policy.signoff) };
  let commits;
  if (messageFile) {
    let text;
    try {
      text = UTF8.decode(readCheckedBytes(targetDir, messageFile, MAX_MSG, false));
      if (text.includes('\0')) throw new Error('expected text');
    } catch {
      console.error('repokeel commit check: the message must be a readable UTF-8 text file of at most 64 KiB.');
      return 2;
    }
    commits = [{ sha: 'message', message: text }];
  } else {
    const range = requestedRange || (
      runGit(['rev-parse', '--abbrev-ref', '@{upstream}'], targetDir) ? '@{upstream}..HEAD'
        : runGit(['rev-parse', '--verify', 'HEAD~1'], targetDir) ? 'HEAD~1..HEAD' : 'HEAD'
    );
    commits = commitsInRange(targetDir, range);
    if (commits === null) {
      console.error('repokeel commit check: Git could not read the messages within the limits of 200 commits and 64 KiB per message.');
      return 2;
    }
  }
  const results = commits.map(({ sha, message }) => ({
    sha, subject: message.split('\n', 1)[0], findings: lintCommitMessage(message, opts),
  }));
  if (results.some(({ findings }) => findings.some((f) => f.id === PRIVATE_SESSION_LINK))) {
    // Text elsewhere in the batch may repeat a session identifier without the URL.
    for (const result of results) {
      result.subject = null;
      result.findings = result.findings.filter((f) => f.id === PRIVATE_SESSION_LINK);
    }
  }
  const all = results.flatMap((r) => r.findings);
  const errors = all.filter((f) => f.severity === 'error').length;
  const warnings = all.filter((f) => f.severity === 'warning').length;
  if (wantJson(parsed)) {
    console.log(JSON.stringify({ policy: { ...opts, sources: policy.sources }, commits: results }, null, 2));
  } else {
    const rules = [opts.conventional ? 'Conventional Commits' : null, opts.signoff ? 'DCO sign-off' : null].filter(Boolean);
    console.log(`\n${c.cyan}${c.bold}RepoKeel Commit Check${c.reset} ${c.gray}(${commits.length} message(s); rules: Git message format${rules.length ? ', ' + rules.join(', ') : ''})${c.reset}`);
    for (const r of results) {
      if (!r.findings.length) continue;
      console.log(`  ${c.bold}${r.sha}${c.reset}${r.subject === null ? '' : ` ${r.subject.slice(0, 72)}`}`);
      for (const f of r.findings) console.log(`    ${sev(f.severity)}${f.severity.toUpperCase()}${c.reset} ${f.id}: ${f.message}\n      ${c.gray}fix: ${f.fixHint}${c.reset}`);
    }
    if (!commits.length) console.log('  No commit messages in this range.');
    else if (!all.length) console.log(`  ${c.green}No message-format findings.${c.reset}`);
    console.log('');
  }
  return errors > 0 || (parsed.flags.strict && warnings > 0) ? 1 : 0;
}

// Git emits one trailing newline. Other whitespace can be part of the path.
function gitPath(cwd, ...args) {
  try {
    return execFileSync('git', ['rev-parse', ...args], {
      cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 15000,
    }).replace(/\n$/, '');
  } catch {
    return null;
  }
}

function shellArg(value) {
  return "'" + value.replaceAll("'", "'\"'\"'") + "'";
}

function refuseHook(reason) {
  console.error(`repokeel commit hook: ${reason}\nFrom the project root, check a prepared message with:\n  ${CHECK_COMMAND} --message-file MESSAGE_FILE`);
  return 1;
}

function privateDirectory(directory) {
  const stat = fs.lstatSync(directory, { throwIfNoEntry: false });
  if (stat && (!stat.isDirectory() || fs.realpathSync(directory) !== directory)) {
    throw new Error(`${directory} is not a physical Git directory`);
  }
  return stat;
}

// Pin relative writes to the verified directory even if its pathname is replaced.
function enterDirectory(directory) {
  const expected = privateDirectory(directory);
  if (!expected) throw new Error(`${directory} disappeared during installation`);
  process.chdir(directory);
  const actual = fs.statSync('.');
  if (actual.dev !== expected.dev || actual.ino !== expected.ino || process.cwd() !== directory) {
    throw new Error(`${directory} changed during installation`);
  }
}

function publishHook(hookPath, body) {
  const originalCwd = process.cwd();
  const hooksDir = path.dirname(hookPath);
  const commonDir = path.dirname(hooksDir);
  try {
    enterDirectory(commonDir);
    try {
      fs.mkdirSync('hooks');
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
    enterDirectory(hooksDir);

    // A hard link publishes the complete executable and fails if any hook already occupies the name.
    const staging = `.repokeel-${randomUUID()}`;
    const fd = fs.openSync(staging, 'wx', 0o700);
    try {
      try {
        fs.writeFileSync(fd, body);
        fs.fchmodSync(fd, 0o755);
      } finally {
        fs.closeSync(fd);
      }
      fs.linkSync(staging, HOOK_NAME);
    } finally {
      fs.unlinkSync(staging);
    }
  } finally {
    process.chdir(originalCwd);
  }
}

/** Auto-installs in the private Git hooks directory shared by linked worktrees. */
function cmdCommitHook(parsed, targetDir) {
  if ((parsed.flags.preview && parsed.flags.write) || parsed.options.write !== undefined ||
    parsed.options.preview !== undefined) {
    console.error('repokeel commit hook: use --preview or --write as a flag.');
    return 2;
  }
  if (['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE'].some((key) => process.env[key] !== undefined)) {
    return refuseHook('unset GIT_DIR, GIT_COMMON_DIR and GIT_WORK_TREE before choosing a checkout.');
  }

  const root = gitPath(targetDir, '--show-toplevel');
  const common = root && gitPath(root, '--git-common-dir');
  const effective = root && gitPath(root, '--git-path', `hooks/${HOOK_NAME}`);
  if (!common || !effective) {
    console.error('repokeel commit hook: could not locate the Git worktree and hooks directory.');
    return 2;
  }
  const hooksDir = path.resolve(root, common, 'hooks');
  const hookPath = path.join(hooksDir, HOOK_NAME);
  const effectivePath = path.resolve(root, effective);

  try {
    privateDirectory(path.dirname(hooksDir));
    privateDirectory(hooksDir);
    if (effectivePath !== hookPath) {
      return refuseHook(`effective core.hooksPath uses ${effectivePath}. Auto-install requires ${hookPath}.`);
    }
    // A lexical match after collapsing ".." can hide a different filesystem destination.
    const effectiveDirectory = effective.slice(0, -HOOK_NAME.length - 1);
    const traversesParent = effectiveDirectory.split('/').includes('..');
    const physicalEffective = traversesParent && fs.realpathSync.native(
      path.isAbsolute(effectiveDirectory) ? effectiveDirectory : `${root}/${effectiveDirectory}`,
    );
    if (traversesParent && physicalEffective !== hooksDir) {
      return refuseHook(`effective core.hooksPath resolves to ${physicalEffective}. Auto-install requires ${hooksDir}.`);
    }
    if (fs.lstatSync(hookPath, { throwIfNoEntry: false })) {
      return refuseHook(`${hookPath} already exists.`);
    }
    if (!parsed.flags.write) {
      console.log(`Would install a local commit-msg hook at ${hookPath}. Use --write to install it.`);
      return 0;
    }

    const body = `#!/bin/sh\n# Installed by repokeel commit hook --write.\nexec ${CHECK_COMMAND} --message-file="$1"\n`;
    publishHook(hookPath, body);
  } catch (err) {
    return refuseHook(err.code === 'EEXIST' ? `${hookPath} already exists.` : err.message);
  }
  console.log(`${c.green}installed${c.reset} ${hookPath}`);
  return 0;
}

export function cmdReadme(parsed, targetDir) {
  return runReadmeCheck(parsed, targetDir, { readReadmeText, lintReadme });
}
