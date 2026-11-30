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

import fs from 'node:fs';
import path from 'node:path';
import { lintCommitMessage, detectCommitPolicy, runGit } from '@repokeel/lifecycle';
import { lintReadme } from '@repokeel/core';
import { c } from './colors.js';

const MAX_MSG = 64 * 1024;
const MAX_COMMITS = 200;
const HOOK = '#!/bin/sh\n# Installed by repokeel commit hook --write. Checks the message before Git records the commit.\nexec npx --no-install repokeel commit check --message-file "$1"\n';

const sev = (s) => (s === 'error' ? c.red : s === 'warning' ? c.yellow : c.gray);
const wantJson = (p) => Boolean(p.flags?.json || p.options?.json);

function commitsInRange(targetDir, range) {
  const out = runGit(['log', `-n${MAX_COMMITS}`, '--format=%H%x00%B%x1e', '--end-of-options', range, '--'], targetDir);
  if (out === null) return null;
  return out.split('\x1e').map((s) => s.replace(/^\n/, '')).filter((s) => s.trim()).map((s) => {
    const [sha, body] = s.split('\x00');
    return { sha: sha.slice(0, 7), message: body || '' };
  });
}

export function cmdCommit(parsed, targetDir) {
  if (parsed.subcommand === 'hook') return cmdCommitHook(parsed, targetDir);
  if (parsed.subcommand !== 'check') {
    console.log('Usage: repokeel commit check [--message-file F | --range A..B] [--conventional] [--signoff] [--strict] [--json]\n       repokeel commit hook [--write]\n\nWrite a short subject that names the change. Use a blank line before a body that explains why.');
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
    const file = path.resolve(targetDir, messageFile);
    let text;
    try {
      const stat = fs.statSync(file);
      if (!stat.isFile() || stat.size > MAX_MSG) {
        console.error('repokeel commit check: the message must be a text file of at most 64 KiB.');
        return 2;
      }
      text = fs.readFileSync(file, 'utf8');
    } catch (err) {
      console.error(`${c.red}repokeel commit check: cannot read ${file}: ${err.code || err.message}${c.reset}`);
      return 2;
    }
    commits = [{ sha: 'message', message: text }];
  } else {
    const range = requestedRange || (runGit(['rev-parse', '--abbrev-ref', '@{upstream}'], targetDir) ? '@{upstream}..HEAD' : 'HEAD~1..HEAD');
    commits = commitsInRange(targetDir, range);
    if (commits === null && !requestedRange) commits = commitsInRange(targetDir, 'HEAD')?.slice(0, 1) ?? null;
    if (commits === null) {
      console.error(`${c.red}repokeel commit check: git could not read ${range}${c.reset}`);
      return 2;
    }
  }
  const results = commits.map((x) => ({ ...x, findings: lintCommitMessage(x.message, opts) }));
  const all = results.flatMap((r) => r.findings);
  const errors = all.filter((f) => f.severity === 'error').length;
  const warnings = all.filter((f) => f.severity === 'warning').length;
  if (wantJson(parsed)) {
    console.log(JSON.stringify({ policy: { ...opts, sources: policy.sources }, commits: results.map(({ message, ...r }) => ({ ...r, subject: message.split('\n')[0] })) }, null, 2));
  } else {
    const rules = [opts.conventional ? 'Conventional Commits' : null, opts.signoff ? 'DCO sign-off' : null].filter(Boolean);
    console.log(`\n${c.cyan}${c.bold}RepoKeel Commit Check${c.reset} ${c.gray}(${commits.length} message(s); rules: Git message format${rules.length ? ', ' + rules.join(', ') : ''})${c.reset}`);
    for (const r of results) {
      if (!r.findings.length) continue;
      console.log(`  ${c.bold}${r.sha}${c.reset} ${r.message.split('\n')[0].slice(0, 72)}`);
      for (const f of r.findings) console.log(`    ${sev(f.severity)}${f.severity.toUpperCase()}${c.reset} ${f.id}: ${f.message}\n      ${c.gray}fix: ${f.fixHint}${c.reset}`);
    }
    if (!commits.length) console.log('  No commit messages in this range.');
    else if (!all.length) console.log(`  ${c.green}No message-format findings.${c.reset}`);
    console.log('');
  }
  return errors > 0 || (parsed.flags.strict && warnings > 0) ? 1 : 0;
}

/** Prints the commit-msg hook; --write installs it only where no hook exists yet. */
function cmdCommitHook(parsed, targetDir) {
  const rel = runGit(['rev-parse', '--git-path', 'hooks/commit-msg'], targetDir);
  if (!rel) {
    console.error(`${c.red}repokeel commit hook: not a git repository${c.reset}`);
    return 2;
  }
  const hookPath = path.resolve(targetDir, rel);
  if (!parsed.flags.write) {
    console.log(`Hook for ${hookPath}:\n\n${HOOK}\nRun repokeel commit hook --write to install it (an existing hook is never replaced).`);
    return 0;
  }
  if (fs.existsSync(hookPath)) {
    console.error(`${c.yellow}${hookPath} already exists; add this line to it instead:${c.reset}\n  npx --no-install repokeel commit check --message-file "$1" || exit 1`);
    return 1;
  }
  fs.mkdirSync(path.dirname(hookPath), { recursive: true });
  fs.writeFileSync(hookPath, HOOK, { encoding: 'utf8', mode: 0o755 });
  console.log(`${c.green}installed${c.reset} ${hookPath}`);
  return 0;
}

export function cmdReadme(parsed, targetDir) {
  if (parsed.subcommand !== 'check') {
    console.log('Usage: repokeel readme check [--file README.md] [--lang en|pt|...] [--strict] [--json]');
    return parsed.subcommand ? 2 : 0;
  }
  const file = parsed.options.file || 'README.md';
  let md;
  try { md = fs.readFileSync(path.resolve(targetDir, file), 'utf8'); } catch (err) {
    console.error(`${c.red}repokeel readme check: cannot read ${file}: ${err.code || err.message}${c.reset}`);
    return 2;
  }
  const { findings, metrics } = lintReadme(md, { rootDir: targetDir, lang: parsed.options.lang, file });
  if (wantJson(parsed)) {
    console.log(JSON.stringify({ file, metrics, findings }, null, 2));
  } else {
    console.log(`\n${c.cyan}${c.bold}RepoKeel README Check${c.reset} ${file}`);
    const m = metrics;
    const ease = m.fleschReadingEase == null ? '' : `, reading ease ${m.fleschReadingEase}`;
    console.log(`  ${c.gray}${m.words} words, ${m.sentences} sentences, ${m.avgSentenceWords} words per sentence, longest paragraph ${m.longestParagraphWords} words${ease}${c.reset}`);
    for (const f of findings) console.log(`  ${sev(f.severity)}${f.severity.toUpperCase()}${c.reset} ${f.id}: ${f.message}\n    ${c.gray}fix: ${f.fixHint}${c.reset}`);
    if (!findings.length) console.log(`  ${c.green}clean${c.reset}`);
    console.log('');
  }
  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.filter((f) => f.severity === 'warning').length;
  return errors > 0 || (parsed.flags.strict && warnings > 0) ? 1 : 0;
}
