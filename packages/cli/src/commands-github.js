/**
 * CLI Commands: repokeel github check, repokeel contrib check
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Both are read-only. They print the commands that would change something (gh repo edit, fork,
 * sync, PR create) for a human to run; neither runs them.
 * github check: exit 0 no errors, 1 errors, 2 usage. contrib check: exit 0 go/ask-first, 1 stop, 2 usage.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  parseRepoSlug, parseGithubRemote, getGitRemoteUrl, collectGithubSettings, checkGithubSettings, unknownSettings,
  collectContribFacts, checkContribution, buildPrBody
} from '@repokeel/lifecycle';
import { c } from './colors.js';

const STAGES = new Set(['seed', 'public', 'community', 'governed']);
const sev = (s) => (s === 'error' ? c.red : s === 'warning' ? c.yellow : c.gray);
const wantJson = (p) => Boolean(p.flags?.json || p.options?.json);

function resolveSlug(parsed, targetDir) {
  if (parsed.options.repo) return parseRepoSlug(parsed.options.repo);
  const remote = parseGithubRemote(getGitRemoteUrl(targetDir));
  return remote ? `${remote.owner}/${remote.repo}` : null;
}

export function cmdGithubCheck(parsed, targetDir) {
  const stage = parsed.options.stage || 'public';
  if (!STAGES.has(stage)) {
    console.error(`${c.red}repokeel github check: unknown stage ${stage}${c.reset}`);
    return 2;
  }
  const slug = resolveSlug(parsed, targetDir);
  if (!slug) {
    console.error(`${c.red}repokeel github check: pass --repo owner/name (no GitHub remote found here)${c.reset}`);
    return 2;
  }
  const facts = collectGithubSettings(slug);
  const findings = checkGithubSettings(facts, { stage });
  const unknown = facts.repo ? unknownSettings(facts) : [];
  if (wantJson(parsed)) {
    console.log(JSON.stringify({ slug, stage, findings, unknown }, null, 2));
  } else {
    console.log(`\n${c.cyan}${c.bold}RepoKeel GitHub Settings Check${c.reset} ${slug} ${c.gray}(stage ${stage}, read-only)${c.reset}`);
    for (const f of findings) console.log(`  ${sev(f.severity)}${f.severity.toUpperCase()}${c.reset} ${f.id}: ${f.message}\n    ${c.gray}fix: ${f.fix}${c.reset}`);
    if (!findings.length) console.log(`  ${c.green}no gaps found in the settings this token can see${c.reset}`);
    if (unknown.length) console.log(`  ${c.gray}not visible with this token (unknown, not off): ${unknown.join('; ')}${c.reset}`);
    console.log('');
  }
  return findings.some((f) => f.severity === 'error') ? 1 : 0;
}

export function cmdContrib(parsed, targetDir) {
  if (parsed.subcommand !== 'check') {
    console.log('Usage: repokeel contrib check --repo owner/name [--issue N] [--no-ai] [--body-out pr-body.md] [--json]');
    return parsed.subcommand ? 2 : 0;
  }
  const slug = resolveSlug(parsed, targetDir);
  if (!slug) {
    console.error(`${c.red}repokeel contrib check: pass --repo owner/name${c.reset}`);
    return 2;
  }
  const issue = parsed.options.issue ? Number(String(parsed.options.issue).replace(/^#/, '')) : null;
  if (parsed.options.issue && (!Number.isInteger(issue) || issue <= 0)) {
    console.error(`${c.red}repokeel contrib check: --issue must be a positive number${c.reset}`);
    return 2;
  }
  const aiAssisted = !parsed.flags['no-ai'];
  const facts = collectContribFacts(slug, { issue });
  const result = checkContribution(facts, { aiAssisted });
  const body = result.policy ? buildPrBody(facts, result.policy, { aiAssisted, issue }) : '';
  if (parsed.options['body-out'] && body) {
    const out = path.resolve(targetDir, parsed.options['body-out']);
    fs.writeFileSync(out, body, 'utf8');
  }
  if (wantJson(parsed)) {
    console.log(JSON.stringify({ slug, issue, fork: facts.fork || null, ...result, prBody: body }, null, 2));
    return result.verdict === 'stop' ? 1 : 0;
  }
  const color = result.verdict === 'stop' ? c.red : result.verdict === 'ask-first' ? c.yellow : c.green;
  console.log(`\n${c.cyan}${c.bold}RepoKeel Contribution Check${c.reset} ${slug}${issue ? ` #${issue}` : ''} ${c.gray}(read-only)${c.reset}`);
  console.log(`  Verdict: ${color}${c.bold}${result.verdict.toUpperCase()}${c.reset}`);
  for (const b of result.blockers) console.log(`  ${c.red}STOP${c.reset} ${b}`);
  for (const w of result.cautions) console.log(`  ${c.yellow}ASK${c.reset}  ${w}`);
  if (result.policy) {
    const p = result.policy;
    const rules = [['DCO sign-off', p.dco], ['CLA', p.cla], ['Conventional Commits', p.conventional], ['Changesets', p.changesets], ['Signed commits', p.signedCommits], ['Issue first', p.issueFirst], ['Tests', p.tests]]
      .filter(([, v]) => v).map(([k]) => k);
    console.log(`  ${c.gray}Guide: ${facts.guide?.path || 'none found'}; template: ${facts.template?.path || 'none'}; rules: ${rules.join(', ') || 'none detected'}; AI policy: ${p.ai}${p.aiEvidence ? ` ("${p.aiEvidence}")` : ''}${c.reset}`);
  }
  if (result.verdict !== 'stop' && result.steps.length) {
    console.log(`\n  ${c.bold}Steps (run them yourself):${c.reset}`);
    result.steps.forEach((s, i) => console.log(`  ${i + 1}. ${s}`));
    console.log(parsed.options['body-out'] ? `\n  PR body written to ${parsed.options['body-out']}` : `\n  ${c.gray}Add --body-out pr-body.md to save the PR body draft.${c.reset}`);
  }
  console.log('');
  return result.verdict === 'stop' ? 1 : 0;
}
