/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateAutoApproval,
  revalidateApproval,
  evaluateSessionBundle,
  computeShadowCalibration,
  formatApprovalReceipt,
  resolveApprovalPolicy,
  hashPolicy
} from '../src/auto-approval.js';

const SHA = 'a'.repeat(40);
const SHA2 = 'b'.repeat(40);

function smallFix(overrides = {}) {
  return {
    pr: {
      repo: 'acme/app', author: 'agent-bot', reviewer: 'repokeel-reviewer', headSha: SHA,
      changedFiles: ['src/task-title.js', 'test/task-title.test.js'], additions: 6, deletions: 1,
      isAgentAuthored: true, ...(overrides.pr || {})
    },
    findings: overrides.findings === undefined ? [] : overrides.findings,
    evidence: overrides.evidence || { testsPassed: true, testedSha: SHA },
    dependencyChanges: overrides.dependencyChanges,
    policy: overrides.policy,
    now: '2026-11-18T00:00:00.000Z'
  };
}

test('packages/lifecycle/auto-approval: small fix with positive evidence enters fast lane in observe mode', () => {
  const r = evaluateAutoApproval(smallFix());
  assert.equal(r.decision, 'fast-lane');
  assert.equal(r.action, 'label');
  assert.equal(r.receipt.headSha, SHA);
  assert.equal(r.humanApprovalStillRequired, true, 'agent PRs keep Never-Rule 7 human approval');
  assert.deepEqual(r.reasons, []);
});

test('packages/lifecycle/auto-approval: fails closed on missing review, stale tests and self-approval', () => {
  assert.equal(evaluateAutoApproval(smallFix({ findings: null })).decision, 'hold');
  const stale = evaluateAutoApproval(smallFix({ evidence: { testsPassed: true, testedSha: SHA2 } }));
  assert.equal(stale.decision, 'hold');
  assert.ok(stale.reasons.some(x => x.startsWith('tests-on-head')));
  const self = evaluateAutoApproval(smallFix({ pr: { reviewer: 'agent-bot' } }));
  assert.ok(self.reasons.some(x => x.startsWith('independent-reviewer')));
  assert.equal(evaluateAutoApproval(smallFix({ pr: { headSha: '0'.repeat(40) } })).decision, 'hold');
});

test('packages/lifecycle/auto-approval: security category blocks at any severity, unknown severity fails closed', () => {
  const sec = evaluateAutoApproval(smallFix({ findings: [{ severity: 'low', category: 'path-traversal', title: 'log path escape' }] }));
  assert.equal(sec.decision, 'hold');
  assert.ok(sec.reasons.some(x => x.startsWith('finding-category')));
  const unknown = evaluateAutoApproval(smallFix({ findings: [{ severity: 'weird' }] }));
  assert.ok(unknown.reasons.some(x => x.startsWith('finding-severity')));
  assert.equal(evaluateAutoApproval(smallFix({ findings: [{ severity: 'info', category: 'style' }] })).decision, 'fast-lane');
});

test('packages/lifecycle/auto-approval: sensitive zones, scope guards and blast radius hold', () => {
  assert.equal(evaluateAutoApproval(smallFix({ pr: { changedFiles: ['src/auth/login.js'] } })).decision, 'hold');
  // Known fail-closed false positive: the auth pattern matches any 'session*' path segment.
  assert.equal(evaluateAutoApproval(smallFix({ pr: { changedFiles: ['src/session-name.js'] } })).decision, 'hold');
  const denied = evaluateAutoApproval(smallFix({ policy: { scope: { denyRepos: ['acme/*'] } } }));
  assert.ok(denied.reasons.some(x => x.startsWith('scope-repo')));
  const big = evaluateAutoApproval(smallFix({ pr: { additions: 900 } }));
  assert.ok(big.reasons.some(x => x.startsWith('blast-radius')));
  assert.equal(evaluateAutoApproval(smallFix({ pr: { changedFiles: [] } })).decision, 'hold');
});

test('packages/lifecycle/auto-approval: dependency updates allow lockfile touch but block major and unpinned bumps', () => {
  const dep = {
    pr: { changedFiles: ['package.json', 'pnpm-lock.yaml'], author: 'dependabot[bot]', isAgentAuthored: false },
    dependencyChanges: [{ name: 'lodash', from: '4.17.20', to: '4.17.21', type: 'prod' }]
  };
  const ok = evaluateAutoApproval(smallFix(dep));
  assert.equal(ok.decision, 'fast-lane', ok.reasons.join(' | '));
  assert.equal(ok.humanApprovalStillRequired, false);
  assert.equal(ok.mergeRisk.level, 'low');
  const mixed = evaluateAutoApproval(smallFix({ ...dep, pr: { changedFiles: ['package.json', 'src/title.js'] } }));
  assert.equal(mixed.decision, 'hold', 'source edits do not qualify for the dependency-only exception');
  const major = evaluateAutoApproval(smallFix({ ...dep, dependencyChanges: [{ name: 'lodash', from: '4.0.0', to: '5.0.0', type: 'prod' }] }));
  assert.ok(major.reasons.some(x => x.startsWith('dependency-major')));
  const unpinned = evaluateAutoApproval(smallFix({ ...dep, dependencyChanges: [{ name: 'x', from: '1.0.0', to: 'latest', type: 'dev' }] }));
  assert.ok(unpinned.reasons.some(x => x.startsWith('dependency-pin')));
});

test('packages/lifecycle/auto-approval: approve mode, receipt revalidation and policy hash binding', () => {
  const r = evaluateAutoApproval(smallFix({ policy: { mode: 'approve' } }));
  assert.equal(r.action, 'review-approve');
  assert.equal(revalidateApproval(r.receipt, SHA).valid, true);
  assert.equal(revalidateApproval(r.receipt, SHA2).valid, false);
  assert.equal(revalidateApproval(r.receipt, SHA, { mode: 'approve', maxChangedFiles: 3 }).valid, false);
  assert.equal(revalidateApproval(r.receipt, SHA, { mode: 'approve' }).valid, true);
  const a = hashPolicy(resolveApprovalPolicy({ scope: { allowRepos: ['x'] } }).policy);
  const b = hashPolicy(resolveApprovalPolicy({ scope: { allowRepos: ['y'] } }).policy);
  assert.notEqual(a, b, 'nested scope changes must change the hash');
  assert.ok(resolveApprovalPolicy({ mode: 'yolo' }).errors.length > 0);
  assert.equal(evaluateAutoApproval(smallFix({ policy: { maxMergeRiskScore: 3 } })).decision, 'hold');
});

test('packages/lifecycle/auto-approval: session bundles never half-approve split or cross-repo changes', () => {
  const member = id => ({ id, repo: 'acme/app', headSha: SHA, result: evaluateAutoApproval(smallFix({ pr: { id } })) });
  const first = member(1);
  const second = member('2');
  assert.equal(evaluateSessionBundle([first, second]).decision, 'fast-lane');
  assert.equal(evaluateSessionBundle([first, { ...second, result: evaluateAutoApproval(smallFix({ findings: null })) }]).decision, 'hold');
  const cross = evaluateSessionBundle([first, { ...second, repo: 'web' }]);
  assert.equal(cross.decision, 'hold');
  assert.equal(cross.crossRepo, true);
  assert.equal(evaluateSessionBundle([]).decision, 'hold');
});

test('packages/lifecycle/auto-approval: shadow calibration blocks promotion on any false approval', () => {
  const good = Array.from({ length: 30 }, () => ({ repokeel: 'fast-lane', human: 'approved' }));
  assert.equal(computeShadowCalibration(good).readyToPromote, true);
  const bad = [...good, { repokeel: 'fast-lane', human: 'changes-requested' }];
  const c = computeShadowCalibration(bad);
  assert.equal(c.readyToPromote, false);
  assert.equal(c.falseApprovals, 1);
  assert.equal(computeShadowCalibration(good.slice(0, 5)).readyToPromote, false);
  assert.equal(computeShadowCalibration([null, { repokeel: 'x' }, 'junk']).samples, 0);
});

test('packages/lifecycle/auto-approval: receipt renders guards and escapes table pipes', () => {
  const r = evaluateAutoApproval(smallFix({ pr: { repo: 'a|b' }, findings: null }));
  const md = formatApprovalReceipt(r);
  assert.match(md, /hold/);
  assert.match(md, /\| reviewer-ran \| FAIL \|/);
  assert.match(md, /any new commit withdraws/);
});

test('packages/lifecycle/auto-approval: tolerates blank, malformed and oversized input', () => {
  assert.equal(evaluateAutoApproval().decision, 'hold');
  assert.equal(evaluateAutoApproval({ pr: 'junk', findings: 'junk', evidence: 5 }).decision, 'hold');
  const huge = Array.from({ length: 20000 }, (_, i) => `src/f${i}.js`);
  const r = evaluateAutoApproval(smallFix({ pr: { changedFiles: huge }, findings: Array.from({ length: 5000 }, () => ({ severity: 'info' })) }));
  assert.equal(r.decision, 'hold');
  assert.ok(r.reasons.some(x => x.startsWith('blast-radius')));
});

test('incomplete evidence and invalid policy cannot enter the fast lane', () => {
  const cases = [
    smallFix({ findings: [null] }), smallFix({ findings: [['info']] }),
    smallFix({ findings: [{ severity: 'info' }] }),
    smallFix({ findings: [{ severity: 'unknown', category: 'style' }], policy: { maxFindingSeverity: 'critical' } }),
    smallFix({ findings: [{ severity: 'info', category: ' migrations ' }] }),
    smallFix({ policy: { requireTestsOnHeadSha: false }, evidence: {} }),
    smallFix({ policy: { requireIndependentReviewer: false }, pr: { reviewer: 'agent-bot' } }),
    smallFix({ pr: { reviewer: ' AGENT-BOT ', author: 'agent-bot' } }),
    smallFix({ pr: { repo: '   ' } }), smallFix({ pr: { reviewer: {} } }),
    smallFix({ policy: { scope: { denyRepos: 'acme/*' } } }),
    smallFix({ policy: { scope: { denyAuthor: ['agent-bot'] } } }), smallFix({ policy: { maxChangedFile: 0 } }),
    smallFix({ policy: { maxMergeRiskScore: 2 } }), smallFix({ policy: { maxChangedLines: Infinity } }),
    smallFix({ pr: { changedFiles: [null] } }), smallFix({ pr: { changedFiles: [' '] } }),
    smallFix({ pr: { additions: NaN } }), smallFix({ pr: { additions: -8 } }),
    smallFix({ pr: { deletions: undefined } }), smallFix({ pr: { lineStatsKnown: false } }),
    smallFix({ dependencyChanges: [null] }), smallFix({ dependencyChanges: [{}] }), null
  ];
  for (const input of cases) assert.equal(evaluateAutoApproval(input).decision, 'hold', JSON.stringify(input));
  const incomplete = evaluateAutoApproval(smallFix({ pr: { additions: undefined } }));
  assert.equal(incomplete.mergeRisk.score, null);
  assert.equal(incomplete.mergeRisk.level, 'unknown');
  assert.ok(incomplete.reasons.some(r => r.startsWith('merge-risk')));
  assert.equal(evaluateAutoApproval(smallFix({ pr: { isAgentAuthored: undefined } })).humanApprovalStillRequired, true);
  for (const length of [7, 39, 41, 63, 65]) {
    const sha = 'a'.repeat(length);
    assert.equal(evaluateAutoApproval(smallFix({ pr: { headSha: sha }, evidence: { testsPassed: true, testedSha: sha } })).decision, 'hold');
  }
  for (const length of [40, 64]) {
    const sha = 'a'.repeat(length);
    assert.equal(evaluateAutoApproval(smallFix({ pr: { headSha: sha }, evidence: { testsPassed: true, testedSha: sha } })).decision, 'fast-lane');
    const zero = '0'.repeat(length);
    assert.equal(evaluateAutoApproval(smallFix({ pr: { headSha: zero }, evidence: { testsPassed: true, testedSha: zero } })).decision, 'hold');
  }
});

test('every session member must have a decision and repository identity', () => {
  const member = { id: '1', repo: 'acme/app', result: evaluateAutoApproval(smallFix()) };
  for (const incomplete of [null, { id: '2', repo: 'acme/app' }, { ...member, repo: '' },
    { ...member, result: { decision: 'fast-lane' } }, { ...member, repo: 'different' }, { ...member, result: {} }, { ...member, result: { decision: 'hold' } }]) {
    assert.equal(evaluateSessionBundle([member, incomplete]).decision, 'hold');
  }
});

test('calibration preserves unusable records and rejects invalid thresholds', () => {
  const good = { repokeel: 'hold', human: 'changes-requested' };
  const rows = Array(30).fill(good);
  const mixed = computeShadowCalibration([...rows, {}]);
  assert.equal(mixed.invalidRecords, 1);
  assert.equal(mixed.samples, 30);
  assert.equal(mixed.readyToPromote, false);
  for (const opts of [{ minSamples: 0 }, { minSamples: NaN }, { minAgreement: -1 }, { minAgreement: Infinity }]) {
    assert.equal(computeShadowCalibration(rows, opts).readyToPromote, false);
  }
  const borderline = computeShadowCalibration([...Array(1799).fill(good), ...Array(201).fill({ repokeel: 'hold', human: 'approved' })]);
  assert.equal(borderline.readyToPromote, false, 'rounding cannot satisfy the agreement threshold');
});

test('session receipts match current PR number, repository, commit and trusted policy', () => {
  const result = evaluateAutoApproval(smallFix({ pr: { id: 9 }, policy: { mode: 'approve' } }));
  const current = { id: '9', repo: 'acme/app', headSha: SHA, result };
  const policy = { mode: 'approve' };
  assert.equal(evaluateSessionBundle([current], policy).decision, 'fast-lane');
  assert.equal(evaluateSessionBundle([current]).decision, 'hold');
  assert.equal(evaluateSessionBundle([current, current], policy).decision, 'hold');
  for (const changed of [{ headSha: SHA2 }, { headSha: undefined }, { repo: 'acme/web' }, { id: 10 }, { id: '' },
    { id: '0' }, { id: '1e1' }, { id: '0'.repeat(100000) },
    { result: evaluateAutoApproval(smallFix({ policy })) }]) {
    const held = evaluateSessionBundle([{ ...current, ...changed }], policy);
    assert.equal(held.decision, 'hold');
    assert.ok(held.reasons.length);
  }
});

test('approval details containing human text stay in a single Markdown table cell', () => {
  const result = evaluateAutoApproval(smallFix({ pr: { reviewer: 'Ana\\\\|Ops\\nEditorial <team>'.replace('\\n', '\n') } }));
  const markdown = formatApprovalReceipt(result);
  const row = markdown.split('\n').find(line => line.startsWith('| independent-reviewer '));
  assert.equal(row.split('|').length, 5);
  assert.ok(row.includes('Editorial &#60;team&#62;'));
  assert.ok(row.includes('&#92;&#124;'));
});
