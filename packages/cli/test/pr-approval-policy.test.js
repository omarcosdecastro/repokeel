/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const cli = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));

test('approval reads only explicitly selected policy and preserves complete log evidence', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-approval-policy-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const run = (...args) => spawnSync(process.execPath, [cli, 'pr', ...args, '--json'], { cwd: dir, encoding: 'utf8' });
  const sha = '1'.repeat(40);
  const evidence = {
    pr: { repo: 'example/lib', author: 'author', reviewer: 'reviewer', headSha: sha,
      changedFiles: ['src/index.js'], additions: 1, deletions: 0 },
    findings: [], evidence: { testsPassed: true, testedSha: sha }
  };
  const input = path.join(dir, 'evidence.json');
  const approve = (...args) => run('approve', '--input', input, '--strict', ...args);
  fs.writeFileSync(input, JSON.stringify(evidence));
  assert.equal(JSON.parse(approve().stdout).action, 'label');
  fs.writeFileSync(path.join(dir, 'trusted.json'), JSON.stringify({ scope: { denyRepos: ['example/*'] } }));
  assert.equal(approve('--policy', 'trusted.json').status, 1);
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-explicit-policy-'));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  const selected = path.join(outside, 'rules.json');
  fs.writeFileSync(selected, JSON.stringify({ mode: 'approve' }));
  assert.equal(JSON.parse(approve('--policy', selected).stdout).action, 'review-approve');
  fs.writeFileSync(input, JSON.stringify({ ...evidence, policy: { mode: 'approve', scope: {} } }));
  assert.equal(approve('--policy', 'trusted.json').status, 2);
  fs.writeFileSync(input, JSON.stringify(evidence));
  fs.mkdirSync(path.join(dir, '.repokeel'));
  fs.writeFileSync(path.join(dir, '.repokeel/approval-policy.json'), JSON.stringify({ mode: 'approve' }));
  assert.equal(approve().status, 2);
  assert.equal(approve('--policy', 'trusted.json').status, 1);
  fs.writeFileSync(input, ' '.repeat(2 * 1024 * 1024 + 1));
  assert.equal(approve('--policy', 'trusted.json').status, 2);
  fs.writeFileSync(path.join(dir, 'log.jsonl'), '{"repokeel":"fast-lane","human":"approved"}\nnot-json\n{}\n');
  const calibration = run('calibrate', '--log', 'log.jsonl', '--min-samples', '1');
  assert.equal(calibration.status, 0, calibration.stderr);
  const result = JSON.parse(calibration.stdout);
  assert.equal(result.samples, 1);
  assert.equal(result.legacySamples, 1);
  assert.equal(result.malformedLines, 1);
  assert.equal(result.invalidRecords, 2);
  assert.equal(result.blockerCode, 'invalid-records');
  assert.equal(result.readyToPromote, false);
});

test('calibration consumes approve JSON receipts and reports paired thresholds', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-calibration-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const run = (...args) => spawnSync(process.execPath, [cli, 'pr', ...args], { cwd: dir, encoding: 'utf8' });
  const input = path.join(dir, 'evidence.json');
  const log = path.join(dir, 'log.jsonl');

  function observation(id, human, ...approveArgs) {
    const sha = String(id).repeat(40);
    fs.writeFileSync(input, JSON.stringify({
      pr: { id, repo: 'example/lib', author: 'author', reviewer: 'reviewer', headSha: sha,
        changedFiles: ['src/index.js'], additions: 1, deletions: 0 },
      findings: human === 'approved' ? [] : [{ severity: 'high', category: 'correctness' }],
      evidence: { testsPassed: true, testedSha: sha }
    }));
    const result = run('approve', '--input', input, '--json', ...approveArgs);
    assert.equal(result.status, 0, result.stderr);
    const { receipt } = JSON.parse(result.stdout);
    assert.equal(receipt.mode, 'observe');
    assert.equal(receipt.decision, human === 'approved' ? 'fast-lane' : 'hold');
    return { receipt, human, reviewedHeadSha: sha };
  }

  const rows = [observation(1, 'approved'), observation(2, 'changes-requested')];
  fs.writeFileSync(log, rows.map(row => JSON.stringify(row)).join('\n'));
  const args = ['calibrate', '--log', log, '--min-samples', '2'];
  const raw = run(...args, '--json');
  assert.equal(raw.status, 0, raw.stderr);
  const result = JSON.parse(raw.stdout);
  assert.equal(result.readyToPromote, true);
  assert.equal(result.policyHash, rows[0].receipt.policyHash);
  assert.equal(result.paired.samples, 2);
  assert.equal(result.paired.humanChangeRequests, 1);
  assert.equal(result.paired.fastLaneProposals, 1);
  const report = run(...args);
  assert.equal(report.status, 0, report.stderr);
  assert.match(report.stdout, /Paired PRs 2/);
  assert.match(report.stdout, /Paired evidence meets the configured calibration thresholds/);
  assert.equal(JSON.parse(run('calibrate', '--log', log, '--min-samples', '--json').stdout).blockerCode, 'invalid-thresholds');

  const invalidPolicy = path.join(dir, 'trusted.json');
  fs.writeFileSync(invalidPolicy, JSON.stringify({ maxChangedFile: 1 }));
  const invalidHold = observation(2, 'changes-requested', '--policy', invalidPolicy);
  fs.writeFileSync(log, [rows[0], invalidHold].map(row => JSON.stringify(row)).join('\n'));
  const invalidPolicyCalibration = run(...args, '--json');
  assert.equal(invalidPolicyCalibration.status, 0, invalidPolicyCalibration.stderr);
  const invalidPolicyResult = JSON.parse(invalidPolicyCalibration.stdout);
  assert.equal(invalidPolicyResult.blockerCode, 'invalid-records');
  assert.equal(invalidPolicyResult.invalidRecords, 1);
  assert.equal(invalidPolicyResult.paired.samples, 1);
  assert.equal(invalidPolicyResult.readyToPromote, false);

  rows[0].reviewedHeadSha = rows[1].reviewedHeadSha;
  fs.writeFileSync(log, rows.map(row => JSON.stringify(row)).join('\n'));
  const mismatched = run(...args, '--json');
  assert.equal(mismatched.status, 0, mismatched.stderr);
  assert.equal(JSON.parse(mismatched.stdout).blockerCode, 'invalid-records');

  fs.writeFileSync(log, '\n  \n');
  const blank = run(...args, '--json');
  assert.equal(blank.status, 0, blank.stderr);
  assert.equal(JSON.parse(blank.stdout).blockerCode, 'insufficient-samples');

  fs.writeFileSync(log, ' '.repeat(2 * 1024 * 1024 + 1));
  const oversized = run(...args, '--json');
  assert.equal(oversized.status, 2);
  assert.equal(oversized.stdout, '');
  assert.match(oversized.stderr, /at most 2 MiB/);
});

test('private filenames, invalid JSON and malformed UTF-8 stay out of reader diagnostics', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-private-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const marker = 'PRIVATE-CUSTOMER-SENTINEL';
  const file = path.join(dir, marker);
  function rejected(...args) {
    const r = spawnSync(process.execPath, [cli, 'pr', ...args, '--json'], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 2);
    assert.ok(!(r.stdout + r.stderr).includes(marker));
  }
  rejected('approve', '--input', file);
  rejected('calibrate', '--log', file);
  fs.writeFileSync(file, marker);
  rejected('approve', '--input', file);
  fs.writeFileSync(file, Buffer.concat([Buffer.from('{"note":"'), Buffer.from([255]), Buffer.from('"}')]));
  rejected('approve', '--input', file);
  rejected('calibrate', '--log', file);
});
