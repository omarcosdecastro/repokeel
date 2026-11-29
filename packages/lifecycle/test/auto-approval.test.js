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
  const ok = evaluateAutoApproval(smallFix());
  const held = evaluateAutoApproval(smallFix({ findings: null }));
  assert.equal(evaluateSessionBundle([{ id: '1', repo: 'a', result: ok }, { id: '2', repo: 'a', result: ok }]).decision, 'fast-lane');
  assert.equal(evaluateSessionBundle([{ id: '1', repo: 'a', result: ok }, { id: '2', repo: 'a', result: held }]).decision, 'hold');
  const cross = evaluateSessionBundle([{ id: '1', repo: 'api', result: ok }, { id: '2', repo: 'web', result: ok }]);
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
