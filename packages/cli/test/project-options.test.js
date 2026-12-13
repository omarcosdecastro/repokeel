// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCli } from '../src/index.js';

const bin = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const demo = fileURLToPath(new URL('../../../examples/demo-lib', import.meta.url));

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-project-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function run(dir, ...args) {
  const result = spawnSync(process.execPath, [bin, ...args, '--path', dir], {
    encoding: 'utf8', timeout: 20_000
  });
  assert.ifError(result.error);
  return result;
}

test('all project commands reject unknown stages and presets before inspecting the target', async t => {
  const dir = fixture(t);
  const output = t.mock.method(console, 'log', () => {});
  const errors = t.mock.method(console, 'error', () => {});
  for (const command of ['audit', 'score', 'preflight', 'init', 'plan', 'apply']) {
    for (const key of ['stage', 'preset']) {
      const args = command === 'apply' ? ['--write'] : [];
      const code = await runCli([command, ...args, '--' + key, 'bogus', '--path', path.join(dir, 'absent')]);
      assert.equal(code, 2, command);
      assert.match(errors.mock.calls.at(-1).arguments[0], new RegExp('--' + key));
    }
  }
  assert.equal(output.mock.callCount(), 0);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('blank, malformed, oversized and repeated options fail with bounded diagnostics', async t => {
  const dir = fixture(t);
  const errors = t.mock.method(console, 'error', () => {});
  for (const [key, valid] of [['--stage', 'public'], ['--preset', 'library'], ['--top', '3']]) {
    for (const args of [
      [key], [key, ''], [key + '='], [key, ' '], [key, 'constructor'], [key + '=__proto__'],
      [key, 'x'.repeat(5000)], [key, valid, key + '=' + valid], [key, key + '=' + valid]
    ]) {
      assert.equal(await runCli(['audit', '--path', dir, ...args]), 2);
      const message = errors.mock.calls.at(-1).arguments[0];
      assert.ok(message.includes(key) && message.length < 200, message);
    }
  }
  for (const value of ['0', '11', '-1', '01', '3.0', '1e1', '3x', '2\n']) {
    assert.equal(await runCli(['audit', '--path', dir, '--top=' + value]), 2);
  }
});

test('apply rejects conflicting or valued modes before preview or write', t => {
  const dir = fixture(t);
  for (const args of [['--preview', '--write'], ['--write', '--preview=false'], ['--write=true', '--preview']]) {
    const result = run(dir, 'apply', ...args);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /--preview.*--write/);
    assert.equal(result.stdout, '');
  }
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('score honors the audit preset and a valid alias still works for planning', t => {
  const dir = fixture(t);
  fs.writeFileSync(path.join(dir, 'README.md'), '# Demo\n\nThis project shows how to test a CLI.\n');
  const args = ['--preset=profile', '--stage', 'community'];
  const report = JSON.parse(run(dir, 'audit', '--json', ...args).stdout);
  const score = run(dir, 'score', ...args);
  assert.equal(score.status, 0, score.stderr);
  assert.equal(report.stage, 'community');
  assert.match(score.stdout, new RegExp('Score: ' + report.totalScore + '/100'));
  assert.match(score.stdout, /Identity: 100\/100/);
  assert.notEqual(score.stdout, run(dir, 'score', '--stage=community').stdout);
  const plan = run(dir, 'plan', '--preset', 'systems', '--stage=governed');
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /Stage: governed/);
});

test('audit --top keeps strict, coverage, layer scores and stable severity order without duplicating findings', t => {
  const dir = fixture(t);
  fs.writeFileSync(path.join(dir, 'README.md'), '# Demo\n\nSee [missing](missing.md).\n');
  const full = run(dir, 'audit', '--strict', '--json');
  const short = run(dir, 'audit', '--strict', '--top=3', '--json');
  assert.equal(full.status, 1, full.stderr);
  assert.equal(short.status, 1, short.stderr);
  const original = JSON.parse(full.stdout);
  const report = JSON.parse(short.stdout);
  assert.equal(original.totalFindings, undefined);
  assert.equal(report.totalScore, original.totalScore);
  assert.deepEqual(report.pqc, original.pqc);
  assert.deepEqual(report.generator, original.generator);
  assert.equal(report.totalFindings, original.findings.length);
  assert.equal(report.omittedFindings, original.findings.length - 3);
  assert.ok(report.omittedFindings > 0);
  const expected = ['error', 'warning', 'info'].flatMap(s => original.findings.filter(f => f.severity === s));
  assert.deepEqual(report.findings, expected.slice(0, 3));
  assert.equal(report.findings[0].evidencePath, 'README.md');
  const ten = JSON.parse(run(dir, 'audit', '--top', '10', '--json').stdout);
  assert.deepEqual(ten.findings, expected.slice(0, 10));
  assert.ok(ten.findings.some(f => f.severity === 'warning'));
  for (const [id, layer] of Object.entries(original.layers)) {
    const { findings, ...scores } = layer;
    assert.deepEqual(report.layers[id], { ...scores, totalFindings: findings.length });
  }
  assert.ok(short.stdout.length < full.stdout.length);
  const text = run(dir, 'audit', '--top', '1', '--strict');
  assert.equal(text.status, 1, text.stderr);
  assert.match(text.stdout, /Showing 1 of \d+ findings \(\d+ omitted\)/);
  assert.match(text.stdout, /\[ERROR\].*README\.md/);
  assert.match(text.stdout, /Fix:/);
  assert.equal(text.stdout.match(/\[ERROR\]/g).length, 1);
  assert.doesNotMatch(text.stdout, /\[WARNING\]|\[INFO\]/);
});

test('audit --top allows fewer findings than requested and strict passes on info alone', () => {
  const info = run(demo, 'audit', '--top', '10', '--strict', '--json');
  assert.equal(info.status, 0, info.stderr);
  const report = JSON.parse(info.stdout);
  assert.equal(report.omittedFindings, 0);
  assert.equal(report.findings.length, report.totalFindings);
  const clean = run(demo, 'audit', '--top', '3', '--preset=profile', '--strict');
  assert.equal(clean.status, 0, clean.stderr);
  assert.match(clean.stdout, /Showing 0 of 0 findings \(0 omitted\)/);
});

test('audit --json --compact keeps every finding in audit order on one line', t => {
  const dir = fixture(t);
  fs.writeFileSync(path.join(dir, 'README.md'), '# Demo\n\nSee [missing](missing.md).\n');
  const full = run(dir, 'audit', '--json', '--strict');
  const compact = run(dir, 'audit', '--compact', '--strict', '--json');
  assert.equal(full.status, 1, full.stderr);
  assert.equal(compact.status, 1, compact.stderr);
  assert.match(full.stdout, /^\{\n  "/);
  assert.match(compact.stdout, /^\{[^\n]*\}\n$/);
  assert.ok(compact.stdout.length < full.stdout.length);
  const original = JSON.parse(full.stdout);
  const report = JSON.parse(compact.stdout);
  assert.ok(original.findings.length > 10);
  assert.equal(run(dir, 'audit', '--json', '--compact').status, 0);
  assert.equal(report.totalFindings, original.findings.length);
  assert.equal(report.omittedFindings, 0);
  assert.equal(new Date(report.timestamp).toISOString(), report.timestamp);
  // Undo the projection using only the compact report. Each CLI run has its own timestamp.
  const { totalFindings, omittedFindings, ...restored } = report;
  for (const [id, layer] of Object.entries(restored.layers)) {
    assert.equal(layer.findings, undefined);
    layer.findings = report.findings.filter(f => f.layer === id);
    assert.equal(layer.totalFindings, layer.findings.length);
    delete layer.totalFindings;
  }
  assert.deepEqual(restored, { ...original, timestamp: report.timestamp });
});

test('audit --json --compact passes strict for informational and empty reports', () => {
  for (const [args, isClean] of [[[], false], [['--preset=profile'], true]]) {
    const result = run(demo, 'audit', '--json', '--compact', '--strict', ...args);
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.totalFindings, report.findings.length);
    assert.equal(report.omittedFindings, 0);
    assert.equal(report.findings.length === 0, isClean);
    assert.ok(report.findings.every(f => f.severity === 'info'));
  }
});

test('invalid --compact modes fail before inspecting the target with bounded diagnostics', async t => {
  const dir = fixture(t);
  const output = t.mock.method(console, 'log', () => {});
  const errors = t.mock.method(console, 'error', () => {});
  for (const args of [
    ['audit', '--compact'], ['score', '--json', '--compact'],
    ['audit', '--json=true', '--compact'], ['audit', '--json', '--compact', '--json=false'],
    ['audit', '--json', '--compact', '--top=1'], ['audit', '--top', '10', '--json', '--compact'],
    ...[
      ['--compact', '--compact'], ['--compact='], ['--compact', ''], ['--compact', ' '],
      ['--compact=false'], ['--compact', 'private-value'], ['--compact', '-1'], ['-compact'],
      ['--compact=' + 'x'.repeat(5000)]
    ].map(args => ['audit', '--json', ...args])
  ]) {
    assert.equal(await runCli([...args, '--path', path.join(dir, 'absent')]), 2);
    const message = errors.mock.calls.at(-1).arguments[0];
    assert.match(message, /--compact/);
    assert.doesNotMatch(message, /private-value|false|xxxxx/);
    assert.ok(message.length < 200);
  }
  assert.equal(output.mock.callCount(), 0);
  assert.deepEqual(fs.readdirSync(dir), []);
});
