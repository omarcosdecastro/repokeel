/**
 * @fileoverview Real Git coverage for the optional commit-msg installer.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cliDir = fileURLToPath(new URL('../', import.meta.url));

function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'repokeel-commit-hook-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const repo = path.join(root, "consumer's repo ");
  const home = path.join(root, 'home');
  const bin = path.join(root, 'bin');
  const template = path.join(root, 'git-template');
  for (const dir of [repo, home, bin, template]) fs.mkdirSync(dir);

  const git = process.env.PATH.split(path.delimiter)
    .map((dir) => path.resolve(dir, 'git'))
    .find((file) => fs.existsSync(file));
  assert.ok(git, 'Git must be available on PATH');
  fs.symlinkSync(git, path.join(bin, 'git'));
  const env = {
    PATH: bin,
    HOME: home,
    XDG_CONFIG_HOME: home,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: path.join(home, '.gitconfig'),
    GIT_TEMPLATE_DIR: template,
    GIT_TERMINAL_PROMPT: '0',
    GIT_AUTHOR_NAME: 'RepoKeel Fixture',
    GIT_AUTHOR_EMAIL: 'fixture@example.test',
    GIT_COMMITTER_NAME: 'RepoKeel Fixture',
    GIT_COMMITTER_EMAIL: 'fixture@example.test',
    LANG: 'C',
    NO_COLOR: '1',
  };

  function runGit(args, cwd = repo) {
    return spawnSync('git', args, { cwd, env, encoding: 'utf8' });
  }
  const initialized = runGit(['init', '-q']);
  assert.equal(initialized.status, 0, initialized.stderr);
  const hooks = path.join(repo, '.git', 'hooks');
  return { root, repo, hooks, hook: path.join(hooks, 'commit-msg'), env, runGit };
}

function runCli(f, args, cwd = f.repo, entry = path.join(cliDir, 'bin', 'repokeel.js')) {
  return spawnSync(process.execPath, [entry, ...args], { cwd, env: f.env, encoding: 'utf8' });
}

function gitOk(f, args, cwd) {
  const result = f.runGit(args, cwd);
  assert.equal(result.status, 0, result.stdout + result.stderr);
}

test('commit hook previews privately, then a fresh consumer checks real commits with the originating CLI', (t) => {
  const f = fixture(t);
  const localCli = path.join(f.root, "maintainer's $tools");
  fs.mkdirSync(localCli);
  for (const entry of ['bin', 'src', 'package.json']) {
    fs.cpSync(path.join(cliDir, entry), path.join(localCli, entry), { recursive: true });
  }
  fs.symlinkSync(path.join(cliDir, 'node_modules'), path.join(localCli, 'node_modules'));
  const entry = path.join(localCli, 'bin', 'repokeel.js');
  const args = ['commit', 'hook', '--path', f.repo];
  const preview = runCli(f, args, f.root, entry);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /commit-msg/);
  assert.match(preview.stdout, /--write/);
  assert.equal(fs.existsSync(f.hooks), false);
  assert.deepEqual(fs.readdirSync(f.repo), ['.git']);

  for (const invalidFlags of [['--preview', '--write'], ['--write=invalid']]) {
    const rejected = runCli(f, [...args, ...invalidFlags], f.root, entry);
    assert.equal(rejected.status, 2, rejected.stdout + rejected.stderr);
    assert.equal(fs.existsSync(f.hooks), false);
  }

  const installed = runCli(f, [...args, '--write'], f.root, entry);
  assert.equal(installed.status, 0, installed.stdout + installed.stderr);
  assert.deepEqual(fs.readdirSync(f.hooks), ['commit-msg']);
  assert.doesNotThrow(() => fs.accessSync(f.hook, fs.constants.X_OK));
  assert.match(fs.readFileSync(f.hook, 'utf8'), /repokeel\.js/);
  assert.deepEqual(fs.readdirSync(f.repo), ['.git']);

  gitOk(f, ['commit', '--allow-empty', '-m', 'Describe the consumer change']);
  for (const [message, finding] of [
    [' ', /COMMIT_EMPTY/],
    ['x'.repeat(101), /COMMIT_SUBJECT_TOO_LONG/],
    ['x'.repeat(65_537), /at most 64 KiB/],
  ]) {
    const rejected = f.runGit(['commit', '--allow-empty', '--allow-empty-message', '-m', message]);
    assert.equal(rejected.status, 1, rejected.stdout + rejected.stderr);
    assert.match(rejected.stdout + rejected.stderr, finding);
  }
  assert.equal(f.runGit(['rev-list', '--count', 'HEAD']).stdout.trim(), '1');
});

test('commit hook leaves effective global and relative project hooks paths alone', (t) => {
  const f = fixture(t);
  const shared = path.join(f.root, "shared maintainer's hooks");
  const project = path.join(f.repo, 'project hooks');
  const nested = path.join(f.repo, 'nested');
  for (const dir of [shared, project, nested]) fs.mkdirSync(dir);

  gitOk(f, ['config', '--global', 'core.hooksPath', shared]);
  for (const flag of ['--preview', '--write']) {
    const result = runCli(f, ['commit', 'hook', flag]);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stdout + result.stderr, /core\.hooksPath/);
    assert.match(result.stdout + result.stderr, /commit check --message-file/);
  }
  assert.deepEqual(fs.readdirSync(shared), []);
  assert.equal(fs.existsSync(f.hooks), false);

  gitOk(f, ['config', '--local', 'core.hooksPath', 'project hooks']);
  const relative = runCli(f, ['commit', 'hook', '--write'], nested);
  assert.equal(relative.status, 1, relative.stdout + relative.stderr);
  assert.match(relative.stderr, /project hooks[/\\]commit-msg/);
  assert.deepEqual(fs.readdirSync(project), []);
  assert.deepEqual(fs.readdirSync(shared), []);
  assert.equal(fs.existsSync(f.hooks), false);

  const parent = path.join(f.root, 'other-repo');
  const outside = path.join(parent, '.git', 'hooks');
  fs.mkdirSync(outside, { recursive: true });
  fs.mkdirSync(path.join(parent, 'nested'));
  fs.symlinkSync(path.join(parent, 'nested'), path.join(f.repo, 'alias'));
  gitOk(f, ['config', '--local', 'core.hooksPath', 'alias/../.git/hooks']);
  const redirected = runCli(f, ['commit', 'hook', '--write']);
  assert.equal(redirected.status, 1, redirected.stdout + redirected.stderr);
  assert.match(redirected.stderr, /core\.hooksPath/);
  assert.deepEqual(fs.readdirSync(outside), []);
  assert.equal(fs.existsSync(f.hooks), false);

  gitOk(f, ['config', '--local', 'core.hooksPath', '.git/hooks']);
  const defaultOverride = runCli(f, ['commit', 'hook', '--write'], nested);
  assert.equal(defaultOverride.status, 0, defaultOverride.stdout + defaultOverride.stderr);
  assert.equal(fs.existsSync(f.hook), true);
});

test('commit hook uses the shared private Git directory from a linked worktree', (t) => {
  const f = fixture(t);
  gitOk(f, ['commit', '--allow-empty', '-m', 'Seed worktree fixture']);
  const linked = path.join(f.root, "linked's worktree ");
  gitOk(f, ['worktree', 'add', '-b', 'linked', linked]);
  const nested = path.join(linked, 'nested');
  fs.mkdirSync(nested);

  gitOk(f, ['config', '--local', 'extensions.worktreeConfig', 'true']);
  gitOk(f, ['config', '--worktree', 'core.hooksPath', 'project-hooks'], linked);
  const overridden = runCli(f, ['commit', 'hook', '--write'], nested);
  assert.equal(overridden.status, 1, overridden.stdout + overridden.stderr);
  assert.match(overridden.stderr, /core\.hooksPath/);
  assert.equal(fs.existsSync(path.join(linked, 'project-hooks')), false);
  assert.equal(fs.existsSync(f.hooks), false);
  gitOk(f, ['config', '--worktree', '--unset', 'core.hooksPath'], linked);

  const installed = runCli(f, ['commit', 'hook', '--write'], nested);
  assert.equal(installed.status, 0, installed.stdout + installed.stderr);
  assert.deepEqual(fs.readdirSync(f.hooks), ['commit-msg']);
  assert.equal(fs.existsSync(path.join(f.repo, '.git', 'worktrees', path.basename(linked), 'hooks')), false);
  gitOk(f, ['commit', '--allow-empty', '-m', 'Describe the linked worktree change'], linked);
  const rejected = f.runGit(['commit', '--allow-empty', '--allow-empty-message', '-m', ' '], linked);
  assert.equal(rejected.status, 1, rejected.stdout + rejected.stderr);
  assert.match(rejected.stdout + rejected.stderr, /COMMIT_EMPTY/);
});

test('commit hook preserves existing files and dangling hook symlinks', (t) => {
  const f = fixture(t);
  fs.mkdirSync(f.hooks);
  fs.writeFileSync(f.hook, 'existing hook\n', { mode: 0o751 });
  const args = ['commit', 'hook', '--write'];
  const existing = runCli(f, args);
  assert.equal(existing.status, 1, existing.stdout + existing.stderr);
  assert.match(existing.stderr, /already exists/);
  assert.equal(fs.readFileSync(f.hook, 'utf8'), 'existing hook\n');
  assert.equal(fs.statSync(f.hook).mode & 0o777, 0o751);
  fs.unlinkSync(f.hook);

  const missing = path.join(f.root, 'missing');
  fs.symlinkSync(missing, f.hook);
  const dangling = runCli(f, args);
  assert.equal(dangling.status, 1, dangling.stdout + dangling.stderr);
  assert.match(dangling.stderr, /already exists/);
  assert.equal(fs.readlinkSync(f.hook), missing);
  assert.equal(fs.existsSync(missing), false);
});

test('commit hook rejects redirected hooks and Git metadata directories', (t) => {
  const f = fixture(t);
  const redirected = path.join(f.root, 'redirected');
  fs.mkdirSync(redirected);
  fs.symlinkSync(redirected, f.hooks);
  const args = ['commit', 'hook', '--write'];
  const hooks = runCli(f, args);
  assert.equal(hooks.status, 1, hooks.stdout + hooks.stderr);
  assert.match(hooks.stderr, /directory/);
  assert.deepEqual(fs.readdirSync(redirected), []);
  fs.unlinkSync(f.hooks);

  const moved = path.join(f.root, 'moved');
  const gitDir = path.join(f.repo, '.git');
  fs.renameSync(gitDir, moved);
  fs.symlinkSync(moved, gitDir);
  const metadata = runCli(f, args);
  assert.equal(metadata.status, 1, metadata.stdout + metadata.stderr);
  assert.match(metadata.stderr, /directory/);
  assert.equal(fs.existsSync(path.join(moved, 'hooks')), false);
});

test('simultaneous hook installers publish one complete hook', async (t) => {
  const f = fixture(t);
  const results = await Promise.all([0, 1].map(() => new Promise((resolve, reject) => {
    const entry = path.join(cliDir, 'bin', 'repokeel.js');
    const child = spawn(process.execPath, [entry, 'commit', 'hook', '--write'], {
      cwd: f.repo, env: f.env, stdio: 'ignore',
    });
    child.on('error', reject);
    child.on('close', resolve);
  })));
  assert.deepEqual(results.sort(), [0, 1]);
  assert.deepEqual(fs.readdirSync(f.hooks), ['commit-msg']);
  gitOk(f, ['commit', '--allow-empty', '-m', 'Describe the raced installer change']);
});
