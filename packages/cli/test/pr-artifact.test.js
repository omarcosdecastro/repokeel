// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const env = {
  PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
  GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@example.org',
  GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@example.org'
};
function run(args, extra = {}) {
  return spawnSync(process.execPath, [cli, 'pr', 'artifact', ...args],
    { encoding: 'utf8', env: { ...env, ...extra } });
}

test('pr artifact reports only pinned merge-base counts and ignores external Git overrides', t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'artifact-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();
  function commit() {
    git('add', '.');
    git('commit', '-qm', 'PRIVATE');
    return git('rev-parse', 'HEAD');
  }
  git('init', '-q');
  fs.writeFileSync(path.join(cwd, 'a'), 'old\n');
  const common = commit();
  fs.writeFileSync(path.join(cwd, 'base-only'), 'base\n');
  const base = commit();
  git('checkout', '-q', '--detach', common);
  fs.writeFileSync(path.join(cwd, 'a'), 'new\n');
  fs.mkdirSync(path.join(cwd, '.github/workflows'), { recursive: true });
  fs.writeFileSync(path.join(cwd, '.github/workflows/check.yml'), 'name: PRIVATE\n');
  fs.writeFileSync(path.join(cwd, 'PRIVATE.test.js'), 'PRIVATE\n');
  fs.writeFileSync(path.join(cwd, process.platform === 'win32' ? 'PRIVATE' : 'PRIVATE\n::error::\t# |'), 'a\0b');
  const head = commit();
  fs.writeFileSync(path.join(cwd, 'a'), 'dirty\nworktree\n');
  git('config', 'diff.external', 'exit 1');
  const args = (a, b) => ['--base', a, '--head', b, '--path', cwd];
  const result = run(args(base, head), { GIT_DIR: '/missing', GIT_EXTERNAL_DIFF: 'exit 1' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, [
    '## RepoKeel PR artifact', '', '- Base: `' + base + '`', '- Head: `' + head + '`',
    '- Merge base: `' + common + '`', '- Changed files: 4', '- Text lines added: 3',
    '- Text lines removed: 1', '- Binary files: 1', '- Test paths: 1', '- Workflow paths: 1',
    '', 'No tests were run by this command. This report does not grant approval.', ''
  ].join('\n'));
  const tree = git('rev-parse', 'HEAD^{tree}');
  for (const pair of [[base, common], [head, head], [tree, head], ['f'.repeat(40), head]]) {
    const failure = run(args(...pair));
    assert.equal(failure.status, 1);
    assert.equal(failure.stdout, '');
    assert.doesNotMatch(failure.stderr, /PRIVATE|fatal:|artifact-/);
  }
});

test('pr artifact rejects invalid, missing, repeated and oversized arguments', () => {
  const id = '1'.repeat(40);
  const args = ['--base', id, '--head', id];
  for (const extra of [['--base', id], ['--path', ' '], ['--path', 'x'.repeat(4097)], ['--write'], ['--path', 'a', '--path', 'b']]) {
    assert.equal(run([...args, ...extra]).status, 2);
  }
  for (const value of ['', 'HEAD', id.slice(1), id + '\n', 'a'.repeat(4097), '--help']) {
    const result = run(['--base', value, '--head', id]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
  }
});
