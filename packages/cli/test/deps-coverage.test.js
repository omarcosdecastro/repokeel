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

function depsFixture(t, env = process.env, nodeArgs = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-deps-cli-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return {
    dir,
    write: (filename, data) => fs.writeFileSync(path.join(dir, filename), data),
    run: (...args) => spawnSync(process.execPath, [...nodeArgs, cli, 'deps', ...args, '--path', dir], {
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

function pythonFixture(t, interpreters) {
  const host = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-deps-host-fixture-')));
  t.after(() => fs.rmSync(host, { recursive: true, force: true }));
  const dirs = interpreters.map(name => {
    const dir = path.join(host, name);
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'python3'), '#!/bin/sh\nexec /bin/sleep 5\n', { mode: 0o755 });
    return dir;
  });

  // Keep discovery and reporting real. Only the sleep case depends on OS scheduling.
  const preload = path.join(host, 'python.cjs');
  fs.writeFileSync(preload, `
    const child = require('node:child_process');
    const path = require('node:path');
    const spawn = child.spawnSync;
    child.spawnSync = (file, args, options) => {
      const name = path.basename(path.dirname(file));
      if (file !== path.join(__dirname, name, 'python3')) return spawn(file, args, options);
      const { input, timeout, killSignal } = options;
      let result;
      if (name === 'sleep') result = spawn(file, args, options);
      else if (name === 'older') result = { status: 3 };
      else if (input.includes('timeout-fixture')) {
        result = { status: null, signal: 'SIGKILL', error: { code: 'ETIMEDOUT' } };
      } else {
        result = { status: 0, stdout: JSON.stringify({
          project: true, invalid: false, dynamic: false, unsupported: false,
          items: [['project.dependencies', 'production', 'synthetic==1.2.3']]
        }) };
      }
      require('node:fs').appendFileSync(path.join(__dirname, 'calls'), JSON.stringify([
        name, input, timeout, killSignal, result.status, result.signal, result.error?.code
      ]) + '\\n');
      return result;
    };
    require('node:module').syncBuiltinESMExports();
  `);
  const env = { ...process.env, PATH: dirs.join(path.delimiter) };
  return {
    ...depsFixture(t, env, ['--require', preload]),
    calls: () => fs.readFileSync(path.join(host, 'calls'), 'utf8').trim().split('\n').map(line => JSON.parse(line))
  };
}

const slow = '[project]\nname = "timeout-fixture"\n';
const valid = '[project]\nname = "static-fixture"\n';

test('deps skips a host interpreter without tomllib and continues after a file timeout', {
  skip: process.platform === 'win32'
}, t => {
  const fixture = pythonFixture(t, ['older', 'newer']);
  fixture.write('pyproject.toml', slow);
  fs.mkdirSync(path.join(fixture.dir, 'packages', 'other'), { recursive: true });
  fixture.write('packages/other/pyproject.toml', valid);
  const result = fixture.run('check', '--json');
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(fixture.calls(), [
    ['older', slow, 1000, 'SIGKILL', 3, null, null],
    ['newer', slow, 1000, 'SIGKILL', null, 'SIGKILL', 'ETIMEDOUT'],
    ['newer', valid, 1000, 'SIGKILL', 0, null, null]
  ]);
  const report = JSON.parse(result.stdout);
  assert.equal(report.coverage, 'partial');
  assert.equal(report.verdict, 'inconclusive');
  assert.equal(report.totalDependencies, 1);
  assert.deepEqual(report.coverageIssues.map(issue => [issue.path, issue.code]), [
    ['pyproject.toml', 'toml-parser-failed']
  ]);
});

test('deps kills a stalled host interpreter and reports its timeout', {
  skip: process.platform === 'win32'
}, t => {
  const fixture = pythonFixture(t, ['sleep']);
  fixture.write('pyproject.toml', slow);
  const result = fixture.run('check', '--json');
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(fixture.calls(), [
    ['sleep', slow, 1000, 'SIGKILL', null, 'SIGKILL', 'ETIMEDOUT']
  ]);
  const report = JSON.parse(result.stdout);
  assert.equal(report.verdict, 'inconclusive');
  assert.equal(report.totalDependencies, 0);
  assert.deepEqual(report.coverageIssues.map(issue => [issue.path, issue.code]), [
    ['pyproject.toml', 'toml-parser-failed']
  ]);
});
