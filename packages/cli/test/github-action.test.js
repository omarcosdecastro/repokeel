// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import * as modules from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const cli = path.join(root, 'packages/cli/bin/repokeel.js');
const suite = { skip: typeof modules.registerHooks !== 'function' && 'The Action uses the Node 24 runner.' };
let temp, action, checkout, output, summary;
before(() => {
  temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-action-test-')));
  action = path.join(temp, 'installed-action');
  checkout = path.join(temp, 'consumer');
  output = path.join(temp, 'output');
  summary = path.join(temp, 'summary');
  // Reproduce the action archive with only its checked-in program and no workspace links.
  for (const name of ['action', 'packages/core/src', 'packages/governance/src']) {
    fs.cpSync(path.join(root, name), path.join(action, name), { recursive: true });
  }
  fs.mkdirSync(path.join(action, 'packages/cli/src'), { recursive: true });
  for (const name of [
    'action.yml', 'package.json', 'packages/core/package.json', 'packages/governance/package.json',
    'packages/cli/package.json', 'packages/cli/src/commands-pr-artifact.js', 'packages/cli/src/security-coverage.js', 'packages/cli/src/security-sarif.js'
  ]) {
    fs.copyFileSync(path.join(root, name), path.join(action, name));
  }
  fs.mkdirSync(checkout);
});
after(() => fs.rmSync(temp, { recursive: true, force: true }));

function run(inputs = {}, overrides = {}) {
  for (const file of [output, summary]) fs.writeFileSync(file, '');
  const result = spawnSync(process.execPath, [path.join(action, 'action/audit.mjs')], {
    cwd: checkout, encoding: 'utf8', timeout: 10000,
    env: {
      SystemRoot: process.env.SystemRoot, ProgramFiles: process.env.ProgramFiles,
      GITHUB_WORKSPACE: checkout, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary,
      ...inputs, ...overrides
    }
  });
  assert.ifError(result.error);
  return { ...result, outputs: fs.readFileSync(output, 'utf8'), summary: fs.readFileSync(summary, 'utf8') };
}

function digest(directory) {
  const hash = createHash('sha256');
  function visit(folder) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(folder, entry.name);
      hash.update(path.relative(directory, file) + '\0');
      if (entry.isDirectory()) visit(file);
      else if (entry.isSymbolicLink()) hash.update(fs.readlinkSync(file));
      else hash.update(fs.readFileSync(file));
    }
  }
  visit(directory);
  return hash.digest('hex');
}

function expected(folder, stage) {
  const result = spawnSync(process.execPath, [cli, 'audit', '--json', '--strict', '--stage', stage, '--path', folder], { encoding: 'utf8' });
  assert.ifError(result.error);
  const { totalScore, findings } = JSON.parse(result.stdout);
  const count = severity => findings.filter(f => f.severity === severity).length;
  return { status: result.status, outputs: `score=${totalScore}\nerrors=${count('error')}\nwarnings=${count('warning')}\ninfos=${count('info')}\n` };
}

function invalid(inputs, overrides) {
  const result = run(inputs, overrides);
  assert.equal(result.status, 2, result.stdout + result.stderr);
  assert.equal(result.outputs + result.summary, '');
  assert.doesNotMatch(result.stderr, /PRIVATE_FIXTURE|::|\x1b/);
}

test('standalone action reports CLI metrics and enforces CLI strict status without mutating inputs', suite, () => {
  for (const [fixture, stage] of [['bad-repo', 'governed'], ['good-repo', 'public'], ['bad-repo', 'seed'], ['good-repo', 'community']]) {
    const dir = path.join(checkout, fixture);
    fs.cpSync(path.join(root, 'packages/core/fixtures', fixture), dir, { recursive: true });
    const before = digest(dir);
    const wanted = expected(dir, stage);
    for (const mode of ['report', 'enforce']) {
      const result = run({ INPUT_MODE: mode, INPUT_STAGE: stage, INPUT_PATH: fixture });
      assert.equal(result.status, mode === 'enforce' ? wanted.status : 0, result.stderr);
      assert.equal(result.outputs, wanted.outputs);
      assert.match(result.summary, /\[RepoKeel\]\(https:\/\/github.com\/omarcosdecastro\/repokeel\) by Marcos de Castro/);
    }
    assert.equal(digest(dir), before);
  }
});

test('enforcement distinguishes a warning from an informational finding', suite, () => {
  for (const name of ['warning-only', 'info-only']) {
    const dir = path.join(checkout, name);
    fs.cpSync(path.join(root, 'packages/core/fixtures/good-repo'), dir, { recursive: true });
    const text = name === 'warning-only' ? '![image](assets/hero.svg)' : '[click here](LICENSE)';
    fs.appendFileSync(path.join(dir, 'README.md'), '\n' + text + '\n');
    const wanted = expected(dir, 'public');
    assert.match(wanted.outputs, /^errors=0$/m);
    assert.match(wanted.outputs, name === 'warning-only' ? /^warnings=[1-9]/m : /^infos=[1-9]/m);
    const result = run({ INPUT_MODE: 'enforce', INPUT_PATH: name });
    assert.equal(result.status, wanted.status, result.stderr);
    assert.equal(result.status, name === 'warning-only' ? 1 : 0);
    assert.equal(result.outputs, wanted.outputs);
  }
});

test('default inputs never execute consumer scripts or expose repository text in workflow files', suite, () => {
  const dir = path.join(checkout, 'private');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
    name: 'PRIVATE_FIXTURE', scripts: { test: 'touch executed', preinstall: 'touch executed' }
  }));
  fs.writeFileSync(path.join(dir, 'README.md'), '# PRIVATE_FIXTURE\n\n::error::PRIVATE_FIXTURE\n\n[broken](PRIVATE_FIXTURE).\n');
  const before = digest(dir);
  const wanted = expected(dir, 'public');
  const result = run({}, { GITHUB_WORKSPACE: dir });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.outputs, wanted.outputs);
  assert.match(result.summary, /CONTENT_BROKEN_LINKS/);
  assert.doesNotMatch(result.summary + result.stderr + result.stdout + result.outputs, /PRIVATE_FIXTURE|::/);
  assert.equal(digest(dir), before);
});

test('the standalone action detects missing Quick Start scripts and redacts their details', suite, () => {
  const name = 'quick-start-script';
  const dir = path.join(checkout, name);
  fs.cpSync(path.join(root, 'packages/core/fixtures/good-repo'), dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
    name: 'PRIVATE_FIXTURE', scripts: { start: 'touch PRIVATE_FIXTURE_EXECUTED' }
  }));
  const readme = path.join(dir, 'README.md');
  const original = fs.readFileSync(readme, 'utf8');
  let missingWarnings;
  for (const script of ['dev', 'start']) {
    fs.writeFileSync(readme, original + '\n## Quick Start\n\n```sh\nnpm run ' + script + '\n```\n');
    const before = digest(dir);
    const wanted = expected(dir, 'public');
    const result = run({ INPUT_PATH: name });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.outputs, wanted.outputs);
    if (script === 'dev') {
      assert.match(result.summary, /\| warning \| `README_MISSING_PACKAGE_SCRIPT` \| 1 \|/);
      missingWarnings = Number(/^warnings=(\d+)$/m.exec(result.outputs)[1]);
    } else {
      assert.doesNotMatch(result.summary, /README_MISSING_PACKAGE_SCRIPT/);
      assert.equal(Number(/^warnings=(\d+)$/m.exec(result.outputs)[1]), missingWarnings - 1);
    }
    assert.doesNotMatch(result.outputs + result.stdout + result.stderr,
      /README_MISSING_PACKAGE_SCRIPT/);
    assert.doesNotMatch(result.summary + result.outputs + result.stdout + result.stderr,
      /PRIVATE_FIXTURE|npm run (?:dev|start)|Quick Start references|absent from root package\.json/);
    assert.equal(digest(dir), before);
  }
});

test('optional manifest evidence skips safely and unsafe manifest files fail closed', suite, () => {
  const name = 'optional-manifest';
  const dir = path.join(checkout, name);
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'README.md'),
    '# Private example\n\nThis project documents a portable command line tool.\n\n## Quick Start\n\n```sh\nnpm run dev\n```\n');
  const manifest = path.join(dir, 'package.json');
  for (const content of [null, '', '{', JSON.stringify({ padding: 'x'.repeat(256 * 1024), scripts: { start: 'unused' } })]) {
    if (content !== null) fs.writeFileSync(manifest, content);
    const before = digest(dir);
    const wanted = expected(dir, 'public');
    const result = run({ INPUT_PATH: name });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.outputs, wanted.outputs);
    assert.doesNotMatch(result.summary, /README_MISSING_PACKAGE_SCRIPT/);
    assert.equal(digest(dir), before);
  }
  fs.unlinkSync(manifest);
  fs.mkdirSync(manifest);
  invalid({ INPUT_PATH: name });
  fs.rmdirSync(manifest);
  const victim = path.join(temp, 'PRIVATE_FIXTURE_PACKAGE');
  fs.writeFileSync(victim, '{"scripts":{}}');
  fs.symlinkSync(victim, manifest);
  invalid({ INPUT_PATH: name });
  assert.equal(fs.readFileSync(victim, 'utf8'), '{"scripts":{}}');
  fs.unlinkSync(manifest);
  if (process.platform !== 'win32') {
    execFileSync('mkfifo', [manifest]);
    invalid({ INPUT_PATH: name });
  }
});

test('blank, malformed, oversized and escaping inputs fail in report mode', suite, () => {
  const absent = path.join(checkout, 'absent');
  for (const input of [
    { INPUT_MODE: '' }, { INPUT_STAGE: '  ' }, { INPUT_PATH: '' }, { INPUT_STAGE: 'x'.repeat(8192) },
    { INPUT_MODE: 'report\n::error::PRIVATE_FIXTURE' }, { INPUT_PATH: 'x'.repeat(4097) },
    { INPUT_PATH: '../outside' }, { INPUT_PATH: '/tmp' }, { INPUT_PATH: 'Z:\\outside' }, { INPUT_PATH: 'absent' }
  ]) invalid(input);
  invalid({}, { GITHUB_WORKSPACE: absent });
  invalid({}, { GITHUB_WORKSPACE: '' });
});

test('unsafe repository evidence and unsafe runner files fail without writing output', suite, () => {
  const dir = path.join(checkout, 'unsafe');
  fs.mkdirSync(dir);
  const victim = path.join(temp, 'PRIVATE_FIXTURE');
  fs.writeFileSync(victim, '# PRIVATE_FIXTURE\n');
  const readme = path.join(dir, 'README.md');
  fs.symlinkSync(victim, readme);
  invalid({ INPUT_PATH: 'unsafe' });
  fs.unlinkSync(readme);
  fs.writeFileSync(readme, '[outside](../../PRIVATE_FIXTURE#anchor)');
  invalid({ INPUT_PATH: 'unsafe' });
  fs.writeFileSync(readme, '# Empty');
  fs.symlinkSync(temp, path.join(dir, 'escape'), 'dir');
  invalid({ INPUT_PATH: 'unsafe/escape' });
  const aliasedOutput = path.join(temp, 'alias');
  fs.symlinkSync(victim, aliasedOutput);
  invalid({ INPUT_PATH: 'unsafe' }, { GITHUB_OUTPUT: aliasedOutput });
  invalid({ INPUT_PATH: 'unsafe' }, { GITHUB_STEP_SUMMARY: readme });
  invalid({ INPUT_PATH: 'unsafe' }, { GITHUB_STEP_SUMMARY: output });
  invalid({ INPUT_PATH: 'unsafe' }, { GITHUB_OUTPUT: path.join(temp, 'missing-output') });
  assert.equal(fs.readFileSync(victim, 'utf8'), '# PRIVATE_FIXTURE\n');
  assert.equal(fs.readFileSync(readme, 'utf8'), '# Empty');
  if (process.platform !== 'win32') {
    fs.unlinkSync(readme);
    execFileSync('mkfifo', [readme]);
    invalid({ INPUT_PATH: 'unsafe' });
  }
});

test('a tracked codemap matches CLI results without inheriting Git config or executing a checkout helper', suite, () => {
  const name = 'codemap-project';
  const dir = path.join(checkout, name);
  fs.cpSync(path.join(root, 'packages/core/fixtures/good-repo'), dir, { recursive: true });
  const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
  git('init', '-q');
  git('add', '.');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false',
    '-c', 'core.hooksPath=' + os.devNull, 'commit', '-qm', 'Initial fixture');
  for (const args of [['infer', '--write'], ['build']]) execFileSync(process.execPath, [cli, 'codemap', ...args], { cwd: dir });
  const wanted = expected(dir, 'public');
  assert.equal(wanted.status, 0);
  // A checkout-controlled helper would leave this marker if Git loaded the consumer configuration.
  const helper = path.join(dir, 'fsmonitor-script');
  fs.writeFileSync(helper, '#!/bin/sh\ntouch executed\n', { mode: 0o755 });
  git('config', 'core.fsmonitor', helper);
  const before = digest(dir);
  const result = run({ INPUT_MODE: 'enforce', INPUT_PATH: name });
  assert.equal(result.status, wanted.status, result.stderr + result.summary);
  assert.equal(result.outputs, wanted.outputs);
  assert.equal(digest(dir), before);
});

test('standalone scanner coverage reports fixed rows and enforces incomplete plans only when enabled', suite, () => {
  const fixture = 'scanner-project';
  const project = path.join(checkout, fixture);
  fs.cpSync(path.join(root, 'packages/core/fixtures/good-repo'), project, { recursive: true });
  const runnerTemp = path.join(temp, 'runner-temp');
  const evidence = path.join(runnerTemp, 'evidence');
  fs.mkdirSync(evidence, { recursive: true });
  const filename = 'PRIVATE_FIXTURE_PLAN.json';
  const report = 'PRIVATE_FIXTURE_REPORT.sarif';
  const driver = 'PRIVATE_FIXTURE_DRIVER';
  const scanner = { id: 'scanner-a', report, driver };
  const noInput = { id: 'scanner-b', status: 'no-input' };
  const plan = scanners => fs.writeFileSync(path.join(evidence, filename), JSON.stringify({ version: 1, scanners }));
  const writeReport = data => fs.writeFileSync(path.join(evidence, report), JSON.stringify({ version: '2.1.0',
    runs: [{ tool: { driver: { name: driver, version: 'PRIVATE_FIXTURE_VERSION' } }, ...data }]
  }));
  const invocations = [{ executionSuccessful: true }];
  writeReport({ results: [], invocations });
  const auditInputs = { INPUT_PATH: fixture, RUNNER_TEMP: runnerTemp };
  const inputs = { ...auditInputs, 'INPUT_SCANNER-COVERAGE': 'evidence/' + filename };
  const normal = run({ ...auditInputs, INPUT_MODE: 'enforce' });
  assert.equal(normal.status, 0, normal.stderr + normal.summary);
  assert.doesNotMatch(normal.outputs + normal.summary, /scanner.coverage|execution evidence/i);

  plan([scanner, noInput]);
  const complete = run({ ...inputs, INPUT_MODE: 'enforce' });
  assert.equal(complete.status, 0, complete.stderr + complete.summary);
  assert.equal(complete.outputs, normal.outputs + 'scanner-coverage-status=complete\n');
  assert.match(complete.summary, /\| `scanner-a` \| ran \| confirmed-invocations \|/);
  assert.match(complete.summary, /Coverage checks execution evidence only\. Review any findings privately\. Complete coverage does not approve a release\./);
  assert.doesNotMatch(complete.summary, /report assignments|Never assume a clean scan/);

  writeReport({ results: [] });
  const partial = run({ ...inputs, INPUT_MODE: 'enforce' });
  assert.equal(partial.status, 1);
  assert.equal(partial.outputs, normal.outputs + 'scanner-coverage-status=incomplete\n');
  assert.match(partial.summary, /\| `scanner-a` \| incomplete \| partial-report \|/);
  assert.match(partial.summary, /Check each run for successful invocations and a results array\. Never assume a clean scan\./);
  assert.doesNotMatch(partial.stdout + partial.stderr + partial.outputs + partial.summary, /PRIVATE_FIXTURE|\.sarif|::|[0-9a-f]{64}/);

  writeReport({ results: [{ level: 'error', message: { text: 'PRIVATE_FIXTURE_RESULT::' } }], invocations });
  const withFinding = run({ ...inputs, INPUT_MODE: 'enforce' });
  for (const key of ['status', 'summary', 'outputs', 'stdout', 'stderr']) assert.equal(withFinding[key], complete[key]);

  plan([scanner, noInput, { ...scanner, id: 'scanner-c' }]);
  const repeated = run({ ...inputs, INPUT_MODE: 'enforce' });
  assert.equal(repeated.status, 0, repeated.stderr + repeated.summary);
  assert.equal(repeated.outputs, complete.outputs);
  assert.match(repeated.summary, /Check report assignments for \(scanner-a, scanner-c\)\./);
  assert.doesNotMatch(repeated.stdout + repeated.stderr + repeated.outputs + repeated.summary,
    /PRIVATE_FIXTURE|\.sarif|::|[0-9a-f]{64}/);

  plan([scanner, noInput, { id: 'scanner-c', status: 'failed' }, { id: 'scanner-d', report: 'missing.sarif', driver }]);
  for (const [mode, status] of [['report', 0], ['enforce', 1]]) {
    const result = run({ ...inputs, INPUT_MODE: mode });
    assert.equal(result.status, status, result.stderr + result.summary);
    assert.equal(result.outputs, normal.outputs + 'scanner-coverage-status=incomplete\n');
    assert.match(result.summary, /^## RepoKeel scanner coverage$/m);
    assert.match(result.summary, /\| `scanner-b` \| no-input \| caller-receipt \|/);
    assert.match(result.summary, /\| `scanner-c` \| failed \| caller-receipt \|/);
    assert.match(result.summary, /\| `scanner-d` \| incomplete \| unusable-report \|/);
    assert.doesNotMatch(result.stdout + result.stderr + result.outputs + result.summary, /PRIVATE_FIXTURE|\.sarif|::|[0-9a-f]{64}/);
  }

  fs.symlinkSync(project, path.join(evidence, 'outside'), 'dir');
  fs.copyFileSync(path.join(evidence, report), path.join(project, report));
  plan([{ ...scanner, report: 'outside/' + report }]);
  const escaped = run({ ...inputs, INPUT_MODE: 'enforce' });
  assert.equal(escaped.status, 1, escaped.stderr + escaped.summary);
  assert.match(escaped.summary, /\| `scanner-a` \| incomplete \| unusable-report \|/);
  assert.doesNotMatch(escaped.stdout + escaped.stderr + escaped.outputs + escaped.summary, /PRIVATE_FIXTURE|\.sarif|::/);

  for (const mode of ['report', 'enforce']) {
    const modeInputs = { ...inputs, INPUT_MODE: mode };
    invalid({ ...modeInputs, 'INPUT_SCANNER-COVERAGE': '../' + filename });
    invalid({ ...modeInputs, 'INPUT_SCANNER-COVERAGE': path.join(evidence, filename) });
    invalid({ ...modeInputs, 'INPUT_SCANNER-COVERAGE': ' ' });
    invalid({ ...modeInputs, RUNNER_TEMP: '' });
    invalid({ ...modeInputs, RUNNER_TEMP: project });
    invalid({ ...modeInputs, RUNNER_TEMP: temp });
    plan([{ id: 'PRIVATE_FIXTURE\n::error::' }]);
    invalid(modeInputs);
  }
});

test('PQC summary reports bounded coverage and keeps detailed locations in the checkout', suite, () => {
  const root = path.join(checkout, 'pqc');
  fs.mkdirSync(root);
  fs.writeFileSync(path.join(root, 'internal-inventory.conf'), 'ssl_ecdh_curve X25519; # INTERNAL_CANARY\n');
  const result = run({ INPUT_PATH: 'pqc' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.summary, /PQC inventory: \*\*review-needed\*\*/);
  assert.match(result.summary, /Files inspected: 1/);
  assert.doesNotMatch(result.summary + result.stdout + result.outputs, /internal-inventory|INTERNAL_CANARY|ssl_ecdh_curve/);
});

test('artifact publication requires explicit opt-in and a valid PR event', suite, () => {
  const token = { 'INPUT_GITHUB-TOKEN': 'PRIVATE_FIXTURE' };
  const disabled = run(token);
  assert.equal(disabled.status, 0);
  assert.doesNotMatch(disabled.outputs, /pr-artifact-status/);
  invalid({ 'INPUT_PUBLISH-PR-ARTIFACT': 'yes' });
  const enabled = run({ ...token, 'INPUT_PUBLISH-PR-ARTIFACT': 'true' });
  assert.equal(enabled.status, 2);
  assert.doesNotMatch(enabled.stderr + enabled.summary + enabled.outputs, /PRIVATE_FIXTURE|pr-artifact-status=verified/);
});
