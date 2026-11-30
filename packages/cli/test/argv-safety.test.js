/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isSafeRef } from '../src/commands-pr.js';

const BIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../bin/repokeel.js');
const ENV = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.com' };

test('argv safety: isSafeRef accepts branch and tag names, rejects options and shell text', () => {
  for (const ok of ['main', 'origin/main', 'release/v1.2.0', 'HEAD~1', 'v2.0.0-rc.1', 'feat_x']) assert.ok(isSafeRef(ok), ok);
  for (const bad of ['--output=/tmp/x', '-p', 'main; rm -rf ~', '$(touch x)', 'a b', 'a..b', '', 'x'.repeat(201), 'a\nb']) assert.ok(!isSafeRef(bad), bad);
});

test('argv safety: a folder name with $(...) never runs as a command', () => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-argv-'));
  const marker = path.join(parent, 'pwned');
  const dir = path.join(parent, 'repo-$(touch pwned)');
  try {
    fs.mkdirSync(dir);
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir, env: ENV });
    fs.writeFileSync(path.join(dir, 'a.txt'), 'x');
    execFileSync('git', ['add', '.'], { cwd: dir, env: ENV });
    execFileSync('git', ['-c', 'commit.gpgsign=false', 'commit', '-qm', 'init'], { cwd: dir, env: ENV });
    for (const args of [['pr', 'risk', '--path', dir, '--json'], ['gate', 'status', '--path', dir], ['commit', 'check', '--path', dir]]) {
      spawnSync(process.execPath, [BIN, ...args], { cwd: parent, env: ENV, encoding: 'utf8', timeout: 60000 });
    }
    assert.ok(!fs.existsSync(marker), 'no command ran from the folder name');
    const run = (...args) => spawnSync(process.execPath, [BIN, ...args, '--path', dir], {
      cwd: parent, env: ENV, encoding: 'utf8', timeout: 60000
    });

    const cleanDiff = run('pr', 'format', '--base', 'HEAD', '--json');
    assert.strictEqual(cleanDiff.status, 0, cleanDiff.stderr);
    assert.match(JSON.parse(cleanDiff.stdout).markdown, /The Git comparison found no changed paths/);

    const badRef = run('pr', 'risk', '--base', 'missing/repokeel-test-ref', '--json');
    assert.strictEqual(badRef.status, 0, badRef.stderr);
    const unknownRisk = JSON.parse(badRef.stdout);
    assert.strictEqual(unknownRisk.level, 'unknown');
    assert.strictEqual(unknownRisk.score, null);
    assert.strictEqual(unknownRisk.lineStatsKnown, false);
    assert.strictEqual(unknownRisk.isOneWayDoor, null);

    fs.mkdirSync(path.join(dir, 'auth'));
    fs.writeFileSync(path.join(dir, 'auth', 'user data.js'), 'test\n');
    fs.appendFileSync(path.join(dir, 'a.txt'), '\nmore\n');
    const changed = run('pr', 'risk', '--json');
    assert.strictEqual(changed.status, 0, changed.stderr);
    const changedRisk = JSON.parse(changed.stdout);
    assert.strictEqual(changedRisk.changedFilesCount, 2);
    assert.equal(changedRisk.additions, 2);
    assert.strictEqual(changedRisk.lineStatsKnown, false);
    execFileSync('git', ['add', '.'], { cwd: dir, env: ENV });
    assert.strictEqual(JSON.parse(run('pr', 'risk', '--json').stdout).lineStatsKnown, true);
    assert.strictEqual(changedRisk.sensitiveTouches[0].file, 'auth/user data.js');

    const emptyRange = run('commit', 'check', '--range', 'HEAD..HEAD');
    assert.strictEqual(emptyRange.status, 0, emptyRange.stderr);
    assert.match(emptyRange.stdout, /No commit messages in this range/);
    const invalidRange = run('commit', 'check', '--range=--all');
    assert.strictEqual(invalidRange.status, 2, invalidRange.stdout);
    const res = spawnSync(process.execPath, [BIN, 'pr', 'risk', '--path', dir, '--base=--output=pwned'], { cwd: parent, env: ENV, encoding: 'utf8', timeout: 60000 });
    assert.strictEqual(res.status, 2, res.stdout + res.stderr);
    assert.ok(!fs.existsSync(marker) && !fs.existsSync(path.join(dir, 'pwned')), 'a ref that looks like an option never reaches git');
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});

test('strict PR risk returns the same high-risk status in both output modes', () => {
  const args = [BIN, 'pr', 'risk', '--files', 'migrations/schema.sql', '--one-way', '--strict'];
  const terminal = spawnSync(process.execPath, args, { encoding: 'utf8' });
  const json = spawnSync(process.execPath, [...args, '--json'], { encoding: 'utf8' });
  assert.equal(terminal.status, 1, terminal.stderr);
  assert.equal(json.status, 1, json.stderr);
  assert.match(terminal.stdout, /line counts unavailable/);
  const risk = JSON.parse(json.stdout);
  assert.equal(risk.level, 'high');
  assert.equal(risk.lineStatsKnown, false);
});
