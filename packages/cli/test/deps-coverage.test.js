/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));

function depsFixture(t, env = process.env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-deps-cli-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return {
    dir,
    write: (filename, data) => fs.writeFileSync(path.join(dir, filename), data),
    run: (...args) => spawnSync(process.execPath, [cli, 'deps', ...args, '--path', dir], {
      cwd: dir, env, encoding: 'utf8', timeout: 10_000
    })
  };
}

test('deps check exposes inconclusive results and reserved passing exit codes', t => {
  const fixture = depsFixture(t);
  const advisory = fixture.run('check');
  assert.equal(advisory.status, 0, advisory.stderr);
  assert.match(advisory.stdout, /INCONCLUSIVE/);
  assert.match(advisory.stdout, /Manifest Coverage\s+: none/);

  assert.equal(fixture.run('check', '--strict').status, 1);
  const json = fixture.run('check', '--json');
  assert.equal(json.status, 1);
  assert.equal(JSON.parse(json.stdout).verdict, 'inconclusive');

  fixture.write('requirements.txt', 'requests==2.32.5\n');
  fixture.write('uv.lock', 'presence only');
  const pass = fixture.run('check', '--strict');
  assert.equal(pass.status, 0, pass.stderr);
  assert.match(pass.stdout, /Present \(uv\)/);
  assert.doesNotMatch(pass.stdout, /\bValid\b/);
  assert.match(pass.stdout, /requirements\.txt \[python, complete, declarations checked: 1\]/);
  assert.match(pass.stdout, /manifest agreement not checked/);
  const pinCheck = fixture.run('check', '--json');
  assert.equal(pinCheck.status, 0, pinCheck.stderr);
  const pinReport = JSON.parse(pinCheck.stdout);
  assert.equal(pinReport.lockfileAgreement, 'not-checked');
  assert.deepEqual(pinReport.auditedManifests, [
    { path: 'requirements.txt', ecosystem: 'python', declarationsChecked: 1, coverage: 'complete' }
  ]);

  const status = fixture.run('status', '--json');
  assert.equal(status.status, 0, status.stderr);
  const report = JSON.parse(status.stdout).health;
  assert.equal(report.coverage, 'complete');
  assert.equal(report.totalDependencies, 1);
  assert.equal(report.lockfiles[0].path, 'uv.lock');
});

test('deps check exposes missing tomllib without executing an interpreter from the target', t => {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.toLowerCase() === 'path') delete env[key];
  }
  env.PATH = '.';
  const fixture = depsFixture(t, env);
  fixture.write('pyproject.toml', '[project]\ndependencies = ["fixture==1.2.3"]\n');
  fixture.write('requirements.txt', 'literal==2.3.4\n');
  if (process.platform !== 'win32') {
    fixture.write('python3', '#!/bin/sh\ntouch target-python-invoked\nexit 7\n');
    fs.chmodSync(path.join(fixture.dir, 'python3'), 0o755);
    env.PATH = fixture.dir + path.delimiter + env.PATH;
  }
  const result = fixture.run('check', '--json');
  assert.equal(result.status, 1, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.coverage, 'partial');
  assert.equal(report.verdict, 'inconclusive');
  assert.equal(report.totalDependencies, 1);
  assert.deepEqual(report.auditedManifests.map(row => row.path), ['requirements.txt']);
  assert.equal(report.coverageIssues[0].code, 'toml-parser-unavailable');
  assert.equal(fs.existsSync(path.join(fixture.dir, 'target-python-invoked')), false);
});


test('deps skips a host interpreter without tomllib and continues after a file timeout', {
  skip: process.platform === 'win32'
}, t => {
  const host = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-deps-host-fixture-'));
  t.after(() => fs.rmSync(host, { recursive: true, force: true }));
  const older = path.join(host, 'older');
  const newer = path.join(host, 'newer');
  fs.mkdirSync(older);
  fs.mkdirSync(newer);
  fs.writeFileSync(path.join(older, 'python3'), '#!/bin/sh\nexit 3\n', { mode: 0o755 });
  fs.writeFileSync(path.join(newer, 'python3'), [
    '#!/bin/sh',
    'value=$(/bin/cat)',
    'case "$value" in *timeout-fixture*) exec /bin/sleep 5 ;; esac',
    'printf "%s\n" \'{"project":true,"invalid":false,"dynamic":false,"unsupported":false,"items":[["project.dependencies","production","synthetic==1.2.3"]]}\''
  ].join('\n') + '\n', { mode: 0o755 });

  const fixture = depsFixture(t, { ...process.env, PATH: [older, newer].join(path.delimiter) });
  fixture.write('pyproject.toml', '[project]\nname = "timeout-fixture"\n');
  fs.mkdirSync(path.join(fixture.dir, 'packages', 'other'), { recursive: true });
  fixture.write('packages/other/pyproject.toml', '[project]\nname = "static-fixture"\n');
  const result = fixture.run('check', '--json');
  assert.equal(result.status, 1, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.coverage, 'partial');
  assert.equal(report.verdict, 'inconclusive');
  assert.equal(report.totalDependencies, 1);
  assert.deepEqual(report.coverageIssues.map(issue => [issue.path, issue.code]), [
    ['pyproject.toml', 'toml-parser-failed']
  ]);
});
