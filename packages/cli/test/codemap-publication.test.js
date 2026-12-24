/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const goodRepo = fileURLToPath(new URL('../../core/fixtures/good-repo', import.meta.url));
const files = ['codemap.json', 'codemap.html', 'codemap.lock'];

function fixture(t, good = true) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-publication-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  if (good) fs.cpSync(goodRepo, dir, { recursive: true });
  return dir;
}

function cli(dir, args, preload) {
  const nodeArgs = preload ? ['--require', preload] : [];
  const result = spawnSync(process.execPath, [...nodeArgs, bin, ...args], {
    cwd: dir, encoding: 'utf8', timeout: 30000
  });
  assert.ifError(result.error);
  return result;
}

function expectExit(result, code) {
  assert.equal(result.status, code, result.stdout + result.stderr);
}

function built(t) {
  const dir = fixture(t);
  expectExit(cli(dir, ['codemap', 'infer', '--write']), 0);
  expectExit(cli(dir, ['codemap', 'stale']), 1);
  expectExit(cli(dir, ['codemap', 'build']), 0);
  expectExit(cli(dir, ['codemap', 'stale']), 0);
  return { dir, map: path.join(dir, 'docs', 'codemap') };
}

test('a missing or changed member of the codemap trio blocks freshness and strict audit', t => {
  const { dir, map } = built(t);
  for (const name of files) {
    const file = path.join(map, name);
    const saved = fs.readFileSync(file);
    fs.unlinkSync(file);
    expectExit(cli(dir, ['codemap', 'stale']), 1);
    const absent = cli(dir, ['audit', '--strict', '--json']);
    expectExit(absent, 1);
    assert.ok(JSON.parse(absent.stdout).findings.some(f => f.id.startsWith('ARCH_CODEMAP')));
    fs.writeFileSync(file, Buffer.concat([saved, Buffer.from('tampered')]));
    expectExit(cli(dir, ['codemap', 'stale']), 1);
    fs.writeFileSync(file, saved);
  }
  expectExit(cli(dir, ['codemap', 'stale']), 0);
  expectExit(cli(dir, ['audit', '--strict']), 0);
  expectExit(cli(dir, ['codemap', 'infer', '--write']), 0);
  expectExit(cli(dir, ['codemap', 'stale']), 1);
});

test('publication rejects a competing writer and reader, then restores all files after a rename failure', t => {
  const { dir, map } = built(t);
  const before = files.map(name => fs.readFileSync(path.join(map, name)));
  const hook = path.join(dir, 'fail-second-rename.cjs');
  // The first new artifact is visible at its public path while the writer still owns the marker.
  fs.writeFileSync(hook, `
    const fs = require('node:fs');
    const path = require('node:path');
    const { spawnSync } = require('node:child_process');
    const rename = fs.renameSync;
    fs.renameSync = function (src, dest) {
      if (path.basename(src) === 'codemap.html' && path.dirname(dest) === ${JSON.stringify(map)}) {
        const calls = [['build'], ['infer', '--write'], ['stale']].map(args => {
          const p = spawnSync(process.execPath, [${JSON.stringify(bin)}, 'codemap', ...args],
            { cwd: ${JSON.stringify(dir)}, encoding: 'utf8', timeout: 10000 });
          return { status: p.status, text: p.stdout + p.stderr };
        });
        fs.writeFileSync('competing.json', JSON.stringify(calls));
        throw new Error('injected publication failure');
      }
      return rename(src, dest);
    };
  `);
  const failed = cli(dir, ['codemap', 'build'], hook);
  expectExit(failed, 1);
  assert.match(failed.stderr, /injected publication failure/);
  for (const result of JSON.parse(fs.readFileSync(path.join(dir, 'competing.json')))) {
    assert.equal(result.status, 1, result.text);
    assert.match(result.text, /publication in progress or interrupted/);
  }
  assert.deepEqual(fs.readdirSync(map).sort(), [...files].sort());
  for (const [i, name] of files.entries()) assert.deepEqual(fs.readFileSync(path.join(map, name)), before[i]);
  expectExit(cli(dir, ['codemap', 'stale']), 0);
});

test('an interrupted publication leaves recovery files and blocks reads and further writes', t => {
  const { dir, map } = built(t);
  const before = files.map(name => fs.readFileSync(path.join(map, name)));
  const hook = path.join(dir, 'interrupt.cjs');
  fs.writeFileSync(hook, `
    const fs = require('node:fs');
    const rename = fs.renameSync;
    fs.renameSync = function (src, dest) {
      rename(src, dest);
      process.exit(42);
    };
  `);
  const git = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8', timeout: 5000 });
  expectExit(git('init', '-q'), 0);
  expectExit(cli(dir, ['codemap', 'build'], hook), 42);
  expectExit(cli(dir, ['codemap', 'stale']), 1);
  expectExit(cli(dir, ['audit', '--strict']), 1);
  expectExit(cli(dir, ['codemap', 'build']), 1);
  expectExit(cli(dir, ['codemap', 'infer', '--write']), 1);
  const untracked = git('ls-files', '--others', '--exclude-standard');
  expectExit(untracked, 0);
  assert.doesNotMatch(untracked.stdout, /\.repokeel-codemap-write/);
  for (const [i, name] of files.entries()) {
    const copy = path.join(map, '.repokeel-codemap-write', name + '.previous');
    assert.deepEqual(fs.readFileSync(copy), before[i]);
  }
});

test('build preserves invalid input, rejects linked outputs and bounds source reads', t => {
  const { dir, map } = built(t);
  const json = path.join(map, 'codemap.json');
  const html = path.join(map, 'codemap.html');
  const lock = path.join(map, 'codemap.lock');
  const original = fs.readFileSync(json);
  const originalLock = fs.readFileSync(lock);
  const originalHtml = fs.readFileSync(html);
  for (const invalid of ['', '{', '{}']) {
    fs.writeFileSync(json, invalid);
    expectExit(cli(dir, ['codemap', 'build']), 1);
    assert.equal(fs.readFileSync(json, 'utf8'), invalid);
    assert.deepEqual(fs.readFileSync(html), originalHtml);
    assert.deepEqual(fs.readFileSync(lock), originalLock);
    assert.deepEqual(fs.readdirSync(map).sort(), [...files].sort());
  }
  fs.truncateSync(json, 33 * 1024 * 1024);
  const large = cli(dir, ['codemap', 'build']);
  expectExit(large, 1);
  assert.match(large.stderr, /at most/);
  fs.writeFileSync(json, original);
  const outside = fixture(t, false);
  const target = path.join(outside, 'existing.html');
  fs.writeFileSync(target, 'outside');
  fs.unlinkSync(html);
  fs.symlinkSync(target, html);
  expectExit(cli(dir, ['codemap', 'build']), 1);
  expectExit(cli(dir, ['codemap', 'stale']), 1);
  assert.ok(fs.lstatSync(html).isSymbolicLink());
  assert.equal(fs.readFileSync(target, 'utf8'), 'outside');
  assert.deepEqual(fs.readFileSync(json), original);
  assert.deepEqual(fs.readFileSync(lock), originalLock);
  fs.renameSync(map, path.join(dir, 'saved-map'));
  fs.symlinkSync(outside, map, 'dir');
  expectExit(cli(dir, ['codemap', 'infer', '--write']), 1);
  assert.deepEqual(fs.readdirSync(outside), ['existing.html']);
});

test('audit retains report mode and applies strict exit codes in JSON and terminal output', t => {
  const good = fixture(t);
  const empty = fixture(t, false);
  for (const format of [[], ['--json']]) {
    expectExit(cli(good, ['audit', '--strict', ...format]), 0);
    expectExit(cli(empty, ['audit', ...format]), 0);
    expectExit(cli(empty, ['audit', '--strict', ...format]), 1);
  }
  // One missing recommended file produces a warning without any error.
  fs.unlinkSync(path.join(good, 'CODE_OF_CONDUCT.md'));
  const warning = cli(good, ['audit', '--strict', '--json']);
  expectExit(warning, 1);
  const findings = JSON.parse(warning.stdout).findings;
  assert.ok(findings.some(f => f.severity === 'warning'));
  assert.ok(findings.every(f => f.severity !== 'error'));
  expectExit(cli(good, ['audit']), 0);
  expectExit(cli(good, ['audit', '--strict']), 1);
});

function statusJson(dir, code = 0) {
  const result = cli(dir, ['codemap', 'status', '--json']);
  expectExit(result, code);
  assert.equal(result.stderr, '');
  assert.ok(!result.stdout.includes(dir));
  assert.doesNotMatch(result.stdout, /PRIVATE/);
  const report = JSON.parse(result.stdout);
  assert.equal(report.repo, '.');
  return report;
}

test('codemap status JSON contains no local paths or parser diagnostics', t => {
  const dir = fixture(t, false);
  const map = path.join(dir, 'docs', 'codemap');
  const file = path.join(map, 'codemap.json');
  assert.equal(statusJson(dir).exists, false);
  fs.mkdirSync(map, { recursive: true });
  function invalid(code) {
    const report = statusJson(dir, code);
    assert.equal(report.valid, false);
    assert.equal(report.stale, true);
    return report;
  }
  for (const source of ['', 'PRIVATE{', ' '.repeat(33 * 1024 * 1024)]) {
    fs.writeFileSync(file, source);
    invalid(1);
  }
  for (const source of ['null', '{"nodes":{"length":"PRIVATE"},"edges":"PRIVATE","flows":null}']) {
    fs.writeFileSync(file, source);
    const report = invalid(0);
    assert.deepEqual([report.nodesCount, report.edgesCount, report.flowsCount], [0, 0, 0]);
  }
  fs.unlinkSync(file);
  fs.symlinkSync('PRIVATE', file);
  invalid(1);
  fs.rmSync(map, { recursive: true });
  fs.symlinkSync(dir, map);
  invalid(1);
});

test('codemap status JSON separates validity from freshness and filters lock data', t => {
  const { dir, map } = built(t);
  const file = path.join(map, 'codemap.lock');
  const lock = JSON.parse(fs.readFileSync(file));
  const fresh = statusJson(dir);
  assert.equal(fresh.valid, true);
  assert.equal(fresh.stale, false);
  assert.equal(fresh.lockGeneratedAt, lock.generated_at);
  lock.codemap.node_fingerprints['/PRIVATE'] = 'PRIVATE';
  fs.writeFileSync(file, JSON.stringify({ ...lock, commit: 'PRIVATE', dirty: {}, generated_at: 'PRIVATE' }));
  const report = statusJson(dir);
  assert.equal(report.valid, true);
  assert.equal(report.stale, true);
  assert.deepEqual([report.lockCommit, report.lockDirty, report.lockGeneratedAt], [null, null, null]);
  fs.writeFileSync(file, 'PRIVATE');
  assert.equal(statusJson(dir).stale, true);
});

function checkPublishedLabel(dir, expected) {
  expectExit(cli(dir, ['codemap', 'build']), 0);
  for (const file of files) {
    const text = fs.readFileSync(path.join(dir, 'docs', 'codemap', file), 'utf8');
    assert.ok(!text.includes(path.basename(dir)), `checkout name leaked into ${file}`);
    if (file === 'codemap.html') {
      assert.ok(text.includes(`<title>${expected} codemap</title>`));
      assert.ok(text.includes(`"repo": "${expected}"`));
    }
  }
}

test('codemap uses the declared package name across differently named checkouts', t => {
  for (const dir of [fixture(t), fixture(t)]) {
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: '@example/widget' }));
    expectExit(cli(dir, ['codemap', 'infer', '--write']), 0);
    checkPublishedLabel(dir, '@example/widget');
  }
});

test('codemap uses a neutral title without a valid, bounded, regular root manifest', t => {
  const dir = fixture(t, false);
  fs.writeFileSync(path.join(dir, 'index.js'), 'export const widget = 1;');
  expectExit(cli(dir, ['codemap', 'infer', '--write']), 0);
  checkPublishedLabel(dir, 'Repository');
  const manifest = path.join(dir, 'package.json');
  const valid = JSON.stringify({ name: 'private-canary' });
  for (const text of ['', '{', '{}', '{"name":""}', '{"name":"../private"}', '{"name":".."}',
    JSON.stringify({ name: 'a'.repeat(215) }), valid + ' '.repeat(256 * 1024)]) {
    fs.writeFileSync(manifest, text);
    checkPublishedLabel(dir, 'Repository');
  }
  fs.unlinkSync(manifest);
  fs.writeFileSync(path.join(dir, 'linked.json'), valid);
  fs.symlinkSync('linked.json', manifest);
  checkPublishedLabel(dir, 'Repository');
});
