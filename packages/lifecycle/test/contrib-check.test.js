/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { parseContribPolicy, parseLabelRules, collectContribFacts, checkContribution, buildPrBody, contributionSteps } from '../src/contrib-check.js';

const NOW = Date.parse('2026-11-29T12:00:00Z');
const repo = (over = {}) => ({ archived: false, fork: false, has_issues: true, default_branch: 'main', pushed_at: '2026-11-20T00:00:00Z', ...over });
const issue = (over = {}) => ({ __typename: 'Issue', number: 7, state: 'OPEN', locked: false, assignees: { nodes: [] }, labels: { nodes: [{ name: 'help wanted' }] }, closedByPullRequestsReferences: { nodes: [] }, timelineItems: { nodes: [] }, ...over });
const facts = (over = {}) => ({ slug: 'up/proj', repo: repo(), me: 'me', guide: null, template: null, aiPolicy: null, issue: null, fork: { name: 'me/proj', behindBy: 0 }, now: NOW, ...over });

test('contrib: policy flags carry the sentence that set them', () => {
  const p = parseContribPolicy('Please sign off every commit (git commit -s).\n\nWe use Conventional Commits.\n\nAdd tests for every fix.\n\nOpen an issue first before starting a large change.\n\nRun pnpm changeset before you push.');
  assert.match(p.dco, /git commit -s/);
  assert.match(p.conventional, /Conventional Commits/);
  assert.match(p.tests, /tests/);
  assert.match(p.issueFirst, /issue first/);
  assert.match(p.changesets, /changeset/);
  assert.strictEqual(p.cla, null);
  assert.strictEqual(p.signedCommits, null, 'sign-off is the DCO, not commit signing');
});

test('contrib: AI policy is ban, disclose, mentioned or silent', () => {
  assert.strictEqual(parseContribPolicy('We do not accept AI-generated pull requests.').ai, 'ban');
  assert.strictEqual(parseContribPolicy('If you used an LLM, please disclose it in the PR description.').ai, 'disclose');
  assert.strictEqual(parseContribPolicy('If you are an AI agent, answer "Who wrote this" honestly.').ai, 'disclose');
  assert.strictEqual(parseContribPolicy('We like Copilot.').ai, 'mentioned');
  assert.strictEqual(parseContribPolicy('Be kind.').ai, 'silent');
  assert.strictEqual(parseContribPolicy('```\nAI must not be banned\n```\nBe kind.').ai, 'silent', 'code blocks are not policy');
});

test('contrib: label gates, including a "do NOT" section (cli/cli shape)', () => {
  const guide = 'We accept external pull requests only for issues labelled `help wanted` with explicit Acceptance Criteria.\n\n### Please _do NOT_:\n\n* Open a pull request for issues without the `help wanted` label\n* Open pull requests for any issue marked `core`. These issues need context\n\n## Building';
  assert.deepStrictEqual(parseLabelRules(guide), { requiredLabels: ['help wanted'], forbiddenLabels: ['core'] });
  assert.deepStrictEqual(parseLabelRules('### Please do:\n* Open a pull request for an issue labelled `good first issue`'), { requiredLabels: [], forbiddenLabels: [] });
});

test('contrib: go when the issue is free and the rules are met', () => {
  const r = checkContribution(facts({ issue: issue() }));
  assert.strictEqual(r.verdict, 'go', JSON.stringify(r));
});

test('contrib: each blocker stops', () => {
  const cases = [
    [{ repo: repo({ archived: true }) }, /archived/],
    [{ issue: issue({ state: 'CLOSED', stateReason: 'COMPLETED' }) }, /closed/],
    [{ issue: issue({ locked: true }) }, /locked/],
    [{ issue: issue({ __typename: 'PullRequest' }) }, /pull request, not an issue/],
    [{ issue: { missing: true } }, /does not exist/],
    [{ issue: issue({ assignees: { nodes: [{ login: 'someone' }] } }) }, /assigned to someone/],
    [{ issue: issue({ timelineItems: { nodes: [{ source: { number: 9, state: 'OPEN', author: { login: 'other' } } }] } }) }, /#9 by other/],
    [{ issue: issue({ closedByPullRequestsReferences: { nodes: [{ number: 5, state: 'OPEN', isDraft: true, author: { login: 'x' } }] } }) }, /#5 by x \(draft\)/],
    [{ guide: { text: 'We do not accept AI-generated contributions.' } }, /AI-assisted/],
    [{ guide: { text: 'We accept pull requests only for issues labelled `accepted`.' }, issue: issue() }, /only for issues labelled "accepted"/]
  ];
  for (const [over, re] of cases) {
    const r = checkContribution(facts(over));
    assert.strictEqual(r.verdict, 'stop', re.source);
    assert.ok(r.blockers.some((b) => re.test(b)), `${re.source}: ${r.blockers.join(' | ')}`);
  }
});

test('contrib: my own assignment or PR is not a blocker; --no-ai lifts an AI ban', () => {
  const mine = issue({ assignees: { nodes: [{ login: 'ME' }] }, timelineItems: { nodes: [{ source: { number: 9, state: 'OPEN', author: { login: 'me' } } }] } });
  assert.strictEqual(checkContribution(facts({ issue: mine })).verdict, 'go');
  assert.strictEqual(checkContribution(facts({ guide: { text: 'We do not accept AI-generated contributions.' } }), { aiAssisted: false }).verdict, 'go');
});

test('contrib: cautions ask first (stale repo, fork behind, CLA, triage label, issue-first without an issue)', () => {
  const cases = [
    [{ repo: repo({ pushed_at: '2024-01-01T00:00:00Z' }) }, /No push for/],
    [{ fork: { name: 'me/proj', behindBy: 12 } }, /12 commit\(s\) behind/],
    [{ guide: { text: 'You must sign the Contributor License Agreement.' } }, /Contributor License Agreement/],
    [{ issue: issue({ labels: { nodes: [{ name: 'needs-triage' }] } }) }, /not settled/],
    [{ guide: { text: 'Open an issue first to discuss the change.' } }, /issue first/],
    [{ target: 'real/proj' }, /itself a fork/]
  ];
  for (const [over, re] of cases) {
    const r = checkContribution(facts(over));
    assert.strictEqual(r.verdict, 'ask-first', `${re.source}: ${JSON.stringify(r.blockers)}`);
    assert.ok(r.cautions.some((c) => re.test(c)), `${re.source}: ${r.cautions.join(' | ')}`);
  }
});

test('contrib: steps and PR body follow the detected rules', () => {
  const policy = parseContribPolicy('Sign off with git commit -s. We use Conventional Commits. Add tests. Use npx changeset. You must sign the CLA.');
  const steps = contributionSteps(facts({ fork: null, issue: issue() }), policy);
  assert.match(steps[0], /^gh repo fork up\/proj --clone$/);
  assert.ok(steps.some((s) => /git commit -s -m "fix\(scope\)/.test(s)), steps.join('\n'));
  assert.ok(steps.some((s) => /changeset/.test(s)));
  assert.ok(steps.at(-1).includes('--draft'));
  assert.match(contributionSteps(facts(), policy)[0], /gh repo sync me\/proj --source up\/proj/);
  const body = buildPrBody(facts({ template: { path: '.github/pull_request_template.md', text: 'Describe\u202e it' } }), policy, { issue: 7 });
  for (const re of [/Fixes #7/, /## AI assistance/, /Signed-off-by/, /CLA signed/, /Tests added/, /Changeset added/, /Repository template/]) assert.match(body, re);
  assert.ok(!body.includes('\u202e'), 'bidi characters are stripped from the template');
  assert.ok(!buildPrBody(facts(), parseContribPolicy('Be kind.'), { aiAssisted: false }).includes('AI assistance'));
});

test('contrib: collectContribFacts reads guide, issue and fork through the runner', () => {
  const calls = [];
  const run = (args) => {
    const s = args.join(' ');
    calls.push(s);
    if (s === 'api repos/up/proj') return { ok: true, status: 'ok', data: repo() };
    if (s.includes('contents/.github/CONTRIBUTING.md')) return { ok: true, status: 'ok', text: 'We use Conventional Commits.' };
    if (s.includes('contents/')) return { ok: false, status: 'not-found' };
    if (s.includes('issueOrPullRequest')) return { ok: true, status: 'ok', data: { data: { repository: { issueOrPullRequest: issue({ number: undefined }) } } } };
    if (s.includes('forks(')) return { ok: true, status: 'ok', data: { data: { repository: { forks: { nodes: [{ nameWithOwner: 'me/fork-renamed', defaultBranchRef: { name: 'main' } }] } } } } };
    if (s.includes('/compare/')) return { ok: true, status: 'ok', data: { behind_by: 3, ahead_by: 1 } };
    return { ok: false, status: 'not-found' };
  };
  const f = collectContribFacts('up/proj', { issue: 7, me: 'me', now: NOW }, run);
  assert.strictEqual(f.guide.path, '.github/CONTRIBUTING.md');
  assert.strictEqual(f.issue.number, 7);
  assert.deepStrictEqual(f.fork, { name: 'me/fork-renamed', behindBy: 3, aheadBy: 1 });
  assert.ok(calls.some((c) => c.includes('compare/main...me%3Amain')), calls.join('\n'));
  assert.ok(calls.every((c) => !/\b(POST|PUT|PATCH|DELETE)\b|repo fork|repo sync|pr create/.test(c)), 'read-only');
});

test('contrib: draft asks for observed tests and disclosure without attesting for the author', () => {
  const policy = parseContribPolicy('Please disclose AI assistance.');
  for (const aiAssisted of [true, false]) {
    const body = buildPrBody(facts(), policy, { aiAssisted });
    assert.match(body, /## AI assistance/);
    assert.match(body, /tool/i);
    assert.match(body, /not run|did not run/i);
    assert.doesNotMatch(body, /I read|I ran|I understand|I can answer|How I tested it/);
  }
});
