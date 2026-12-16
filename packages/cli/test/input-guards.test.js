// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { bin } from './share-fixture.js';
import { originContainsCommit } from '../src/commands-social-upload.js';
import { runCli } from '../src/index.js';
import { detectProject, auditRepository } from '@repokeel/core';
import { detectCommitPolicy, parseGithubRemote, parseRepoSlug } from '@repokeel/lifecycle';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-input-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('audit rejects valued, duplicated and misspelled switches before inspecting the target', async t => {
  const root = fixture(t);
  const errors = t.mock.method(console, 'error', () => {});
  const output = t.mock.method(console, 'log', () => {});
  for (const args of [
    ['--strict=true'], ['--strict', 'yes'], ['--strict', '--strict'], ['--strict', ''],
    ['--strict='], ['-strict'], ['--strcit'], ['--__proto__'], ['--unknown=' + 'x'.repeat(5000)],
    ['--json', '--json'], ['--json=no'], ['--json', '--compact', '--strict', '--strict']
  ]) {
    assert.equal(await runCli(['audit', '--path', root, ...args]), 2);
    assert.ok(errors.mock.calls.at(-1).arguments[0].length < 200);
  }
  assert.equal(output.mock.calls.length, 0);
});

test('audit CLI keeps findings and the empty target intact across strict exit codes', t => {
  const cwd = fixture(t);
  function audit(expected, ...flags) {
    const result = spawnSync(process.execPath, [bin, 'audit', '--json', ...flags], {
      cwd, encoding: 'utf8', timeout: 30000
    });
    assert.equal(result.status, expected, result.stderr);
    assert.deepEqual(fs.readdirSync(cwd), []);
    return result;
  }
  const { findings } = JSON.parse(audit(0).stdout);
  assert.ok(findings.length > 0);
  assert.deepEqual(JSON.parse(audit(1, '--strict').stdout).findings, findings);
  const invalid = audit(2, '--strict=true');
  assert.equal(invalid.stdout, '');
  assert.match(invalid.stderr, /valueless --strict/);
});

test('unusable package.json produces an audit warning and does not suppress independent commit rules', async t => {
  const root = fixture(t);
  const file = path.join(root, 'package.json');
  fs.writeFileSync(path.join(root, 'CONTRIBUTING.md'), 'Use Conventional Commits.');
  const issues = async () => auditRepository(await detectProject(root)).filter(f => f.id === 'ARCH_PACKAGE_UNREADABLE');
  assert.deepEqual(await issues(), []);
  for (const body of ['null', '', '{', '[]', 'true', '{"commitlint":{}}' + ' '.repeat(256 * 1024)]) {
    fs.writeFileSync(file, body);
    const findings = await issues();
    assert.equal(findings.length, 1);
    assert.equal(findings[0].severity, 'warning');
    assert.equal(detectCommitPolicy(root).sources.commitlint, null);
    assert.equal(detectCommitPolicy(root).conventional, true);
  }
  fs.writeFileSync(file, '{"commitlint":{}}');
  assert.deepEqual(await issues(), []);
  assert.equal(detectCommitPolicy(root).sources.commitlint, 'package.json');
});

test('social upload only recognizes GitHub repository remotes', () => {
  for (const url of ['https://github.com/a/b.git', 'git@github.com:a/b.git', 'ssh://git@github.com/a/b']) {
    assert.deepEqual(parseGithubRemote(url), { owner: 'a', repo: 'b' });
  }
  for (const url of ['https://notgithub.com/a/b', 'https://example.org/github.com/a/b', 'https://github.com/a/b?query', '']) {
    assert.equal(parseGithubRemote(url), null);
  }
});

test('only explicit repository input accepts slugs and GitHub page URLs', () => {
  for (const value of ['org/repo', 'https://github.com/org/repo/pull/2']) {
    assert.equal(parseRepoSlug(value), 'org/repo');
    assert.equal(parseGithubRemote(value), null);
  }
  for (const value of ['https://notgithub.com/org/repo', 'https://example.org/github.com/org/repo']) {
    assert.equal(parseRepoSlug(value), null);
  }
});

test('unknown subcommands never fall back to status, help or risk', async t => {
  const root = fixture(t);
  t.mock.method(console, 'error', () => {});
  for (const command of ['deps', 'pr', 'github']) {
    assert.equal(await runCli([command, 'chek', '--strict', '--path', root]), 2);
  }
});

test('a failed Git query cannot prove origin contains the card', t => {
  assert.equal(originContainsCommit(fixture(t), 'a'.repeat(40)), false);
});
