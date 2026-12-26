// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const driver = 'PRIVATE_FIXTURE_DRIVER';
const metadata = 'PRIVATE_FIXTURE_METADATA';
const successful = { executionSuccessful: true };
const run = (tool = driver, invocations = [successful], results = []) => ({
  tool: { driver: { name: tool, version: metadata, informationUri: 'https://example.invalid/' + metadata } },
  invocations, results
});
let root, planDir;

before(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-scanner-test-'));
  planDir = path.join(root, 'private');
  fs.mkdirSync(planDir);
});
after(() => fs.rmSync(root, { recursive: true, force: true }));

function report(name, runs, padding = '') {
  fs.writeFileSync(path.join(planDir, name), JSON.stringify({ version: '2.1.0', runs, padding }));
}

function plan(scanners) {
  fs.writeFileSync(path.join(planDir, 'PRIVATE_FIXTURE_PLAN.json'), JSON.stringify({ version: 1, scanners }));
}

function invoke(file = 'private/PRIVATE_FIXTURE_PLAN.json', tail = ['--json']) {
  const res = spawnSync(process.execPath, [cli, 'security', 'coverage', '--path', root, '--file', file, ...tail],
    { encoding: 'utf8', timeout: 5000 });
  assert.ifError(res.error);
  assert.doesNotMatch(res.stdout + res.stderr, /PRIVATE_FIXTURE|\.sarif|::|[0-9a-f]{64}/);
  assert.ok(!(res.stdout + res.stderr).includes(root));
  return res;
}

const source = (id, report) => ({ id, report, driver });
const state = (id, state, reason) => ({ id, state, reason });

test('coverage accepts confirmed zero findings across runs and a no-input receipt', () => {
  report('PRIVATE_FIXTURE_PASS.sarif', [run(), run()]);
  plan([source('scanner-a', 'PRIVATE_FIXTURE_PASS.sarif'), { id: 'no-source', status: 'no-input' }]);
  const res = invoke();
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(JSON.parse(res.stdout), { status: 'complete', scanners: [
    state('scanner-a', 'ran', 'confirmed-invocations'), state('no-source', 'no-input', 'caller-receipt')
  ] });
  assert.equal(invoke().stdout, res.stdout);
  const human = invoke(undefined, []);
  assert.equal(human.status, 0, human.stderr);
  assert.match(human.stdout, /scanner-a: ran \(confirmed-invocations\)/);
  assert.match(human.stdout, /Coverage checks execution evidence only\. Review any findings privately\. Complete coverage does not approve a release\./);
  assert.doesNotMatch(human.stdout, /report assignments|Never assume a clean scan/);

  const finding = { level: 'error', message: { text: 'PRIVATE_FIXTURE_RESULT::' } };
  report('PRIVATE_FIXTURE_PASS.sarif', [run(driver, [successful], [finding]), run()]);
  for (const [args, expected] of [[[], human], [['--json'], res]]) {
    const actual = invoke(undefined, args);
    assert.equal(actual.status, expected.status);
    assert.equal(actual.stdout, expected.stdout);
    assert.equal(actual.stderr, expected.stderr);
  }
});

test('coverage explains missing invocation evidence once per partial plan', () => {
  const { tool, results } = run();
  report('partial.sarif', [{ tool, results }]);
  plan([source('scanner-a', 'partial.sarif'), source('scanner-b', 'partial.sarif')]);
  const human = invoke(undefined, []);
  assert.equal(human.status, 1);
  assert.match(human.stdout, /scanner-a: incomplete \(partial-report\)/);
  assert.equal(human.stdout.match(/Check each run for successful invocations and a results array\. Never assume a clean scan\./g)?.length, 1);
});

test('coverage groups identical report bytes in plan order without changing successful rows', () => {
  report('original.sarif', [run()]);
  const original = path.join(planDir, 'original.sarif');
  fs.copyFileSync(original, path.join(planDir, 'copy.sarif'));
  fs.copyFileSync(original, path.join(planDir, 'newline.sarif'));
  fs.appendFileSync(path.join(planDir, 'newline.sarif'), '\n');
  const scanners = [
    source('z', 'original.sarif'), source('d', 'newline.sarif'), source('b', 'newline.sarif'),
    source('a', 'copy.sarif'), source('c', 'original.sarif')
  ];
  plan(scanners);
  const res = invoke();
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(JSON.parse(res.stdout), {
    status: 'complete', scanners: scanners.map(({ id }) => state(id, 'ran', 'confirmed-invocations')),
    repeatedReports: [['z', 'a', 'c'], ['d', 'b']]
  });
  const human = invoke(undefined, []);
  assert.equal(human.status, 0, human.stderr);
  assert.match(human.stdout, /Check report assignments for \(z, a, c\), \(d, b\)\./);
  plan(scanners.slice(0, 2));
  assert.equal(Object.hasOwn(JSON.parse(invoke().stdout), 'repeatedReports'), false);
});

test('coverage excludes mismatched drivers and repeated unusable, failed or partial reports', () => {
  report('match.sarif', [run()]);
  fs.writeFileSync(path.join(planDir, 'broken.sarif'), '{');
  report('failed.sarif', [run(driver, [{ executionSuccessful: false }])]);
  report('partial.sarif', [run(driver, [])]);
  plan([
    source('ok', 'match.sarif'), { ...source('wrong', 'match.sarif'), driver: 'PRIVATE_FIXTURE_OTHER' },
    ...['broken', 'failed', 'partial'].flatMap(id => [source(id, id + '.sarif'), source(id + '-copy', id + '.sarif')])
  ]);
  const res = invoke();
  assert.equal(res.status, 1, res.stderr);
  const coverage = JSON.parse(res.stdout);
  assert.equal(Object.hasOwn(coverage, 'repeatedReports'), false);
  assert.deepEqual(coverage.scanners.map(row => row.state),
    ['ran', 'incomplete', 'incomplete', 'incomplete', 'failed', 'failed', 'incomplete', 'incomplete']);
});

test('coverage distinguishes scanner failure, incomplete evidence and explicit skips', () => {
  report('false.sarif', [run(driver, [{ executionSuccessful: false }])]);
  report('execution-error.sarif', [run(driver, [{
    ...successful, toolExecutionNotifications: [{ level: 'error', message: { text: metadata } }]
  }], [{ message: { text: metadata }, locations: [{ physicalLocation: { artifactLocation: { uri: metadata } } }] }])]);
  report('unconfirmed.sarif', [run(driver, [])]);
  report('empty.sarif', []);
  report('conversion.sarif', [{ ...run(), conversion: {
    tool: { driver: { name: metadata } }, invocation: { executionSuccessful: false }
  } }]);
  report('mismatch.sarif', [run(), run('PRIVATE_FIXTURE_MISMATCH', [{ executionSuccessful: false }])]);
  fs.writeFileSync(path.join(planDir, 'invalid.sarif'), '{ "metadata": "' + metadata);
  const expectations = [
    [source('explicit-in-report', 'false.sarif'), 'failed', 'scanner-execution-error'],
    [source('execution-error', 'execution-error.sarif'), 'failed', 'scanner-execution-error'],
    [{ id: 'explicit-without-report', status: 'failed' }, 'failed', 'caller-receipt'],
    [{ id: 'not-reported' }, 'incomplete', 'missing-evidence'],
    [source('missing', 'missing.sarif'), 'incomplete', 'unusable-report'],
    [source('invalid', 'invalid.sarif'), 'incomplete', 'unusable-report'],
    [source('unconfirmed', 'unconfirmed.sarif'), 'incomplete', 'partial-report'],
    [source('empty-runs', 'empty.sarif'), 'incomplete', 'partial-report'],
    [source('converter-failed', 'conversion.sarif'), 'incomplete', 'partial-report'],
    [source('mismatch', 'mismatch.sarif'), 'incomplete', 'driver-mismatch'],
    [{ id: 'no-source', status: 'no-input' }, 'no-input', 'caller-receipt']
  ];
  plan(expectations.map(([scanner]) => scanner));
  const res = invoke();
  assert.equal(res.status, 1, res.stderr);
  assert.deepEqual(JSON.parse(res.stdout), {
    status: 'incomplete', scanners: expectations.map(([{ id }, outcome, reason]) => state(id, outcome, reason))
  });
  plan([{ id: 'no-source', status: 'no-input' }]);
  assert.equal(invoke().status, 1);
});

test('coverage rejects malformed plans, unsafe names, invalid arguments and plan aliases', () => {
  const valid = [{ id: 'scanner-a', status: 'no-input' }];
  for (const scanners of [
    [], Array.from({ length: 33 }, (_, i) => ({ id: 'scanner-' + i })), [...valid, ...valid],
    [{ id: '|PRIVATE_FIXTURE\n::error::' }], [{ id: 'scanner-a\n' }], [{ id: 'scanner-a', status: 'ran' }],
    [{ ...valid[0], report: 'file.sarif' }], [source('escape', '../outside.sarif')],
    [source('absolute', '/tmp/PRIVATE_FIXTURE')], [source('drive', 'X:\\PRIVATE_FIXTURE')]
  ]) {
    plan(scanners);
    assert.equal(invoke().status, 2);
  }
  const planPath = path.join(planDir, 'PRIVATE_FIXTURE_PLAN.json');
  for (const value of [
    '', '{ "bad": "PRIVATE_FIXTURE', ' '.repeat(64 * 1024 + 1), Buffer.from([0xff]),
    JSON.stringify({ version: 2, scanners: valid }), JSON.stringify({ version: 1, scanners: valid, private: metadata })
  ]) {
    fs.writeFileSync(planPath, value);
    assert.equal(invoke().status, 2);
  }
  plan(valid);
  fs.symlinkSync(planPath, path.join(root, 'alias.json'));
  for (const file of ['alias.json', '../PRIVATE_FIXTURE', planPath, ' ', 'a'.repeat(1025)]) {
    const res = invoke(file);
    assert.equal(res.status, 2);
    assert.equal(JSON.parse(res.stdout).status, 'invalid');
  }
  assert.equal(invoke(undefined, ['--json', '--file', 'PRIVATE_FIXTURE']).status, 2);
});

test('coverage bounds report reads and refuses paths that resolve beyond the selected directory', () => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-scanner-outside-'));
  try {
    fs.writeFileSync(path.join(outside, 'outside.sarif'), JSON.stringify({ version: '2.1.0', runs: [run()] }));
    fs.symlinkSync(outside, path.join(planDir, 'outside'), 'dir');
    fs.symlinkSync(path.join(outside, 'outside.sarif'), path.join(planDir, 'alias.sarif'));
    report('oversized.sarif', [run()], 'x'.repeat(8 * 1024 * 1024));
    report('large.sarif', [run()], 'x'.repeat(6 * 1024 * 1024));
    plan([
      source('escape', 'outside/outside.sarif'), source('link', 'alias.sarif'), source('oversized', 'oversized.sarif'),
      source('within-budget-a', 'large.sarif'), source('within-budget-b', 'large.sarif'),
      source('over-budget', 'large.sarif')
    ]);
    const res = invoke();
    assert.equal(res.status, 1);
    const coverage = JSON.parse(res.stdout);
    assert.deepEqual(coverage.repeatedReports, [['within-budget-a', 'within-budget-b']]);
    assert.deepEqual(coverage.scanners, [
      state('escape', 'incomplete', 'unusable-report'), state('link', 'incomplete', 'unusable-report'),
      state('oversized', 'incomplete', 'unusable-report'), state('within-budget-a', 'ran', 'confirmed-invocations'),
      state('within-budget-b', 'ran', 'confirmed-invocations'), state('over-budget', 'incomplete', 'unusable-report')
    ]);
  } finally {
    fs.rmSync(outside, { recursive: true, force: true });
  }
});
