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
  const result = JSON.parse(calibration.stdout);
  assert.equal(result.samples, 1);
  assert.equal(result.malformedLines, 1);
  assert.equal(result.invalidRecords, 2);
  assert.equal(result.readyToPromote, false);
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
