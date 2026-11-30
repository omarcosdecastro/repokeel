/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile, readdir, rm, symlink } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));

test('launch previews and writes reviewed drafts without guessing a public URL or reach', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'repokeel-launch-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, 'package.json'), JSON.stringify({
    name: 'local-draft', description: 'Reads a selected local file.', private: true
  }));
  const run = (...args) => {
    const result = spawnSync(process.execPath, [bin, 'launch', '--path', root, ...args], { encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  const preview = run();
  assert.match(preview, /Reads a selected local file\./);
  assert.match(preview, /No repository URL supplied/);
  assert.doesNotMatch(preview, /github\.com\/owner|1,000|100% open source|Zero telemetry/);
  assert.deepEqual(await readdir(root), ['package.json']);

  const written = run('--write');
  assert.match(written, /Draft checklist ready/);
  assert.doesNotMatch(written, /300\+/);
  const playbook = await readFile(path.join(root, 'docs', 'launch-playbook.md'), 'utf8');
  assert.ok(preview.includes(playbook), 'write must persist the same reviewed draft');
  assert.match(playbook, /confirm.*public/i);
  assert.doesNotMatch(playbook, /github\.com\/owner/);
});

test('launch and GitHub status never publish a raw private origin', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'repokeel-share-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, 'package.json'), '{"name":"share-draft"}');
  // Only expose Git on PATH. The GitHub status command must not find an authenticated gh CLI.
  const tools = path.join(root, 'bin');
  await mkdir(tools);
  const git = process.env.PATH.split(path.delimiter).map(dir => path.join(dir, process.platform === 'win32' ? 'git.exe' : 'git')).find(existsSync);
  await symlink(git, path.join(tools, path.basename(git)));
  const env = { PATH: tools, HOME: root, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1',
    SystemRoot: process.env.SystemRoot, NO_COLOR: '1' };
  function run(cmd, args) {
    const result = spawnSync(cmd, args, { cwd: root, env, encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  }
  run(git, ['init', '-q']);
  run(git, ['remote', 'add', 'origin', 'file:///tmp/PRIVATE_FIXTURE_MARKER']);
  for (const origin of ['file:///tmp/PRIVATE_FIXTURE_MARKER',
    'https://user:PRIVATE_FIXTURE_MARKER@example.test/org/repo',
    'https://example.test/org/repo?key=PRIVATE_FIXTURE_MARKER']) {
    run(git, ['remote', 'set-url', 'origin', origin]);
    const preview = run(process.execPath, [bin, 'launch']);
    assert.match(preview, /No repository URL supplied/);
    assert.doesNotMatch(preview, /PRIVATE_FIXTURE_MARKER/);
    run(process.execPath, [bin, 'launch', '--write']);
    assert.doesNotMatch(await readFile(path.join(root, 'docs', 'launch-playbook.md'), 'utf8'), /PRIVATE_FIXTURE_MARKER/);
    const bridge = run(process.execPath, [bin, 'github']);
    assert.match(bridge, /No shareable origin reference/);
    assert.doesNotMatch(bridge, /PRIVATE_FIXTURE_MARKER/);
  }
  run(git, ['remote', 'set-url', 'origin', 'git@github.com:sample/tool.git']);
  assert.match(run(process.execPath, [bin, 'launch']), /Repository: https:\/\/github\.com\/sample\/tool\n/);
  assert.match(run(process.execPath, [bin, 'github']), /Remote: .*https:\/\/github\.com\/sample\/tool/);
});
