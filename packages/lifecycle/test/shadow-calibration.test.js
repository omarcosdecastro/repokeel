/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeShadowCalibration } from '../src/auto-approval.js';

const HEAD = 'a'.repeat(40);
const OTHER_HEAD = 'b'.repeat(40);
const POLICY = '1234567890abcdef';
const OTHER_POLICY = '0123456789abcdef';

function observation(prId, decision = 'hold', human = 'changes-requested') {
  return {
    receipt: { repo: 'acme/app', prId, headSha: HEAD, policyValid: true, policyHash: POLICY, mode: 'observe', decision },
    human, reviewedHeadSha: HEAD
  };
}

test('shadow calibration needs enough distinct pairs and zero false approvals', () => {
  const rows = [observation(1, 'fast-lane', 'approved'),
    ...Array.from({ length: 29 }, (_, i) => observation(i + 2))];
  const ready = computeShadowCalibration(rows);
  assert.equal(ready.readyToPromote, true);
  assert.equal(ready.blocker, null);
  assert.equal(ready.blockerCode, null);
  assert.equal(ready.policyHash, POLICY);
  assert.deepEqual(ready.paired, {
    samples: 30, agreement: 1, falseApprovals: 0, missedApprovals: 0, fastLaneProposals: 1, humanChangeRequests: 29
  });
  assert.equal(computeShadowCalibration(rows.slice(0, 29)).blockerCode, 'insufficient-samples');
  const failed = computeShadowCalibration([...rows, observation(31, 'fast-lane')]);
  assert.equal(failed.readyToPromote, false);
  assert.equal(failed.blockerCode, 'false-approvals');
  assert.equal(failed.paired.falseApprovals, 1);
});

test('repeated legacy hold labels remain diagnostic and cannot promote', () => {
  const legacy = { repokeel: 'hold', human: 'changes-requested' };
  const result = computeShadowCalibration(Array(30).fill(legacy));
  assert.equal(result.readyToPromote, false);
  assert.equal(result.blockerCode, 'unbound-observations');
  assert.equal(result.samples, 30);
  assert.equal(result.agreement, 1);
  assert.equal(result.legacySamples, 30);
  assert.equal(result.paired.samples, 0);

  const mixed = computeShadowCalibration([observation(1, 'fast-lane', 'approved'), observation(2), legacy], { minSamples: 2 });
  assert.equal(mixed.samples, 3);
  assert.equal(mixed.paired.samples, 2);
  assert.equal(mixed.blockerCode, 'unbound-observations');
});

test('historical structured receipts need explicit policy validation evidence', () => {
  const previous = observation(2);
  delete previous.receipt.policyValid;
  const result = computeShadowCalibration([observation(1, 'fast-lane', 'approved'), previous], { minSamples: 2 });
  assert.equal(result.blockerCode, 'invalid-records');
  assert.equal(result.invalidRecords, 1);
  assert.equal(result.paired.samples, 1);
  assert.equal(result.readyToPromote, false);
});

test('the same repo and PR number count once across canonical spelling variants', () => {
  const initial = observation(1, 'fast-lane', 'approved');
  const row = { ...initial, receipt: { ...initial.receipt, repo: 'ACME/App', prId: '1' } };
  const result = computeShadowCalibration([initial, row, observation(2)], { minSamples: 2 });
  assert.equal(result.duplicateRecords, 1);
  assert.equal(result.conflictingPullRequests, 0);
  assert.equal(result.samples, 2);
  assert.equal(result.paired.samples, 2);
  assert.equal(result.readyToPromote, true);
  const repeats = computeShadowCalibration(Array(30).fill(row));
  assert.equal(repeats.paired.samples, 1);
  assert.equal(repeats.duplicateRecords, 29);
  assert.equal(repeats.blockerCode, 'insufficient-samples');
  const otherRepo = observation(1);
  otherRepo.receipt.repo = 'acme/web';
  const pooled = computeShadowCalibration([initial, otherRepo], { minSamples: 2 });
  assert.equal(pooled.readyToPromote, true);
  assert.equal(pooled.scope, 'all');
  assert.equal(pooled.repositoryCount, 2);
  assert.equal(pooled.excludedRecords, 0);
  const scoped = computeShadowCalibration([initial, otherRepo], { repo: 'acme/app', minSamples: 2 });
  assert.equal(scoped.blockerCode, 'insufficient-samples');
  assert.equal(scoped.paired.samples, 1);
  assert.equal(scoped.excludedRecords, 1);
});

test('repository selection precedes policy, duplicate, conflict and outcome counts', () => {
  const proposal = observation(1, 'fast-lane', 'approved');
  const duplicate = { ...proposal, receipt: { ...proposal.receipt, repo: 'Acme/App' } };
  const foreign = observation(1, 'fast-lane');
  foreign.receipt.repo = 'private/foreign';
  foreign.receipt.policyHash = OTHER_POLICY;
  const rows = [foreign, proposal, duplicate, observation(2), foreign, { ...foreign, human: 'approved' }];
  const opts = { repo: 'ACME/app', minSamples: 2 };
  const result = computeShadowCalibration(rows, opts);
  assert.equal(result.readyToPromote, true);
  assert.equal(result.scope, 'repository');
  assert.equal(result.repositoryCount, 1);
  assert.equal(result.excludedRecords, 3);
  assert.equal(result.policyHash, POLICY);
  assert.equal(result.samples, 2);
  assert.equal(result.duplicateRecords, 1);
  assert.equal(result.conflictingPullRequests, 0);
  assert.equal(result.falseApprovals, 0);
  assert.doesNotMatch(JSON.stringify(result), /acme|private|foreign/i);
  assert.deepEqual(computeShadowCalibration(rows.reverse(), opts), result);
  const conflict = computeShadowCalibration([proposal, { ...duplicate, human: 'changes-requested' }], opts);
  assert.equal(conflict.blockerCode, 'conflicting-observations');
  assert.equal(conflict.repositoryCount, 1);
});

test('a selector cannot hide malformed or unbound evidence, even with no matching repository', () => {
  const opts = { repo: 'private/absent' };
  const row = observation(1);
  for (const rows of [[], [row]]) {
    const result = computeShadowCalibration(rows, opts);
    assert.equal(result.blockerCode, 'no-matching-repository');
    assert.equal(result.readyToPromote, false);
    assert.equal(result.repositoryCount, 0);
    assert.equal(result.excludedRecords, rows.length);
    assert.equal(result.policyCount, 0);
  }
  const invalid = computeShadowCalibration([row, { ...row, reviewedHeadSha: OTHER_HEAD }, null], opts);
  assert.equal(invalid.blockerCode, 'invalid-records');
  assert.equal(invalid.invalidRecords, 2);
  assert.equal(invalid.excludedRecords, 1);
  const legacy = computeShadowCalibration([row, { repokeel: 'hold', human: 'changes-requested' }], opts);
  assert.equal(legacy.blockerCode, 'unbound-observations');
  assert.equal(legacy.legacySamples, 1);
});

test('invalid explicit repository options never fall back to pooled calibration', () => {
  const rows = [observation(1, 'fast-lane', 'approved'), observation(2)];
  for (const repo of [undefined, null, false, ['acme/app'], '', ' ', ' acme/app', 'acme/app\n', 'acme/.', 'acme/..',
    'acme/app.GIT', 'https://github.com/acme/app', 'acme/' + 'x'.repeat(101)]) {
    const result = computeShadowCalibration(rows, { repo, minSamples: 2 });
    assert.equal(result.blockerCode, 'invalid-repository');
    assert.equal(result.readyToPromote, false);
    assert.equal(result.paired.samples, 0);
  }
});

test('full commit IDs pair and deduplicate across hexadecimal case', () => {
  const row = observation(1, 'fast-lane', 'approved');
  const upper = HEAD.toUpperCase();
  const upperReview = { ...row, reviewedHeadSha: upper };
  const upperReceipt = { ...upperReview, receipt: { ...row.receipt, headSha: upper } };
  const result = computeShadowCalibration([upperReview, upperReceipt, row, observation(2)], { minSamples: 2 });
  assert.equal(result.invalidRecords, 0);
  assert.equal(result.duplicateRecords, 2);
  assert.equal(result.conflictingPullRequests, 0);
  assert.equal(result.paired.samples, 2);
  assert.equal(result.readyToPromote, true);
});

test('contradictory duplicate evidence is excluded in either row order', () => {
  const row = observation(1, 'fast-lane', 'approved');
  const contradictions = [
    { ...row, human: 'changes-requested' },
    { ...row, receipt: { ...row.receipt, decision: 'hold' } },
    { ...row, receipt: { ...row.receipt, policyHash: OTHER_POLICY } },
    { ...row, receipt: { ...row.receipt, headSha: OTHER_HEAD }, reviewedHeadSha: OTHER_HEAD }
  ];
  for (const other of contradictions) {
    const records = [row, other, observation(2)];
    const result = computeShadowCalibration(records, { minSamples: 1 });
    assert.equal(result.blockerCode, 'conflicting-observations');
    assert.equal(result.duplicateRecords, 1);
    assert.equal(result.conflictingPullRequests, 1);
    assert.equal(result.paired.samples, 1);
    assert.equal(result.paired.fastLaneProposals, 0);
    assert.deepEqual(computeShadowCalibration(records.reverse(), { minSamples: 1 }), result);
  }
});

test('paired records must share one observe policy', () => {
  const other = observation(2);
  other.receipt.policyHash = OTHER_POLICY;
  const mixed = computeShadowCalibration([observation(1, 'fast-lane', 'approved'), other], { minSamples: 2 });
  assert.equal(mixed.policyHash, null);
  assert.equal(mixed.policyCount, 2);
  assert.equal(mixed.paired.samples, 2);
  assert.equal(mixed.blockerCode, 'mixed-policies');
});

test('paired evidence rejects malformed, unbound and oversized identities', () => {
  const row = observation(1);
  const invalidReceipts = [
    { headSha: 'a'.repeat(39) }, { headSha: '0'.repeat(40) }, { headSha: '' }, { headSha: null },
    { policyHash: '' }, { policyHash: POLICY.toUpperCase() }, { policyHash: POLICY + '\n' },
    { policyValid: false }, { policyValid: 'true' },
    { mode: 'approve' }, { mode: undefined }, { decision: 'unknown' },
    ...['', ' acme/app', 'https://github.com/acme/app', 'acme/.', 'acme/..', 'acme/a%20b',
      'acme/app.GIT', 'acme/app\n', 'acme/' + 'x'.repeat(201)].map(repo => ({ repo })),
    ...[null, 0, -1, 1.2, true, '0', '01', '1e1', '1\n', Number.MAX_SAFE_INTEGER + 1,
      '9'.repeat(100000)].map(prId => ({ prId }))
  ];
  const invalidRows = [
    undefined, null, [], 'junk', {}, { ...row, human: undefined }, { ...row, human: 'commented' },
    { ...row, receipt: null },
    ...[undefined, null, 'a'.repeat(39), '0'.repeat(40), 'z'.repeat(40), OTHER_HEAD]
      .map(reviewedHeadSha => ({ ...row, reviewedHeadSha })),
    { ...row, repokeel: 'fast-lane' }, { ...row, receipt: null, repokeel: 'hold' },
    ...invalidReceipts.map(receipt => ({ ...row, receipt: { ...row.receipt, ...receipt } }))
  ];
  const sha256 = 'f'.repeat(64);
  const valid = { ...row, reviewedHeadSha: sha256, receipt: { ...row.receipt, headSha: sha256 } };
  const result = computeShadowCalibration([valid, ...invalidRows]);
  assert.equal(result.invalidRecords, invalidRows.length);
  assert.equal(result.paired.samples, 1);
  assert.equal(result.blockerCode, 'invalid-records');
  assert.equal(computeShadowCalibration(null).blockerCode, 'invalid-records');
});

test('paired decisions and human change requests both need coverage', () => {
  const opts = { minSamples: 1 };
  const allHeld = Array.from({ length: 30 }, (_, i) => observation(i + 1));
  assert.equal(computeShadowCalibration(allHeld).blockerCode, 'no-fast-lane-proposals');
  assert.equal(computeShadowCalibration([observation(1, 'fast-lane', 'approved')], opts).blockerCode, 'no-human-change-requests');
  assert.equal(computeShadowCalibration([], opts).blockerCode, 'insufficient-samples');
  for (const invalid of [null, [], { minSamples: 0 }, { minSamples: NaN },
    { minAgreement: -1 }, { minAgreement: Infinity }]) {
    assert.equal(computeShadowCalibration(allHeld, invalid).blockerCode, 'invalid-thresholds');
  }
});

test('the unrounded paired agreement determines the cutoff', () => {
  const rows = Array.from({ length: 2500 }, (_, i) => i === 0 ? observation(1, 'fast-lane', 'approved')
    : observation(i + 1, 'hold', i < 2249 ? 'changes-requested' : 'approved'));
  const justBelow = computeShadowCalibration(rows);
  assert.equal(justBelow.paired.agreement, 0.9);
  assert.equal(justBelow.paired.missedApprovals, 251);
  assert.equal(justBelow.blockerCode, 'insufficient-agreement');
  rows[2249].human = 'changes-requested';
  assert.equal(computeShadowCalibration(rows).readyToPromote, true);
});
