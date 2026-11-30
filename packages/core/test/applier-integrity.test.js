/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { applyPlan } from '../src/applier.js';
import { detectProject } from '../src/detector.js';
import { planRepository } from '../src/planner.js';

const file = (relativePath, content = 'generated', action = 'create') => ({ relativePath, content, action });

async function fixture(t) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'repokeel-apply-test-'));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  const root = path.join(temp, 'repo');
  const outside = path.join(temp, 'outside');
  await fs.mkdir(root);
  await fs.mkdir(outside);
  const state = path.join(root, '.repokeel');
  const preview = path.join(state, 'preview');
  const apply = (mode, ...files) => applyPlan({ files }, { rootDir: root, [mode]: true });
  return { root, outside, state, preview, apply };
}

test('successive previews contain exactly the current plan and preserve the old editable tree', async (t) => {
  const { root, preview, apply } = await fixture(t);
  const old = await apply('preview', file('LICENSE'), file('.github/workflows/ci.yml'), file('README.md'));
  assert.equal(old.filesWritten.length, 3);
  await fs.writeFile(path.join(preview, 'README.md'), 'my draft');
  await fs.writeFile(path.join(preview, 'notes.md'), 'my notes');
  const result = await apply('preview', file('SECURITY.md', 'compare this', 'noop'));
  assert.deepEqual(result.filesWritten, [path.join(preview, 'SECURITY.md')]);
  assert.deepEqual(await fs.readdir(preview), ['SECURITY.md']);
  assert.equal(await fs.readFile(path.join(preview, 'SECURITY.md'), 'utf8'), 'compare this');
  assert.equal(await fs.readFile(path.join(result.archivedPreview, 'README.md'), 'utf8'), 'my draft');
  assert.equal(await fs.readFile(path.join(result.archivedPreview, 'notes.md'), 'utf8'), 'my notes');
  assert.deepEqual(await fs.readdir(root), ['.repokeel']);
});

test('failed preview publication restores the previous preview and permits retry', async (t) => {
  const { preview, apply } = await fixture(t);
  await apply('preview', file('before.txt', 'kept'));
  const rename = fs.rename;
  let injected = false;
  t.mock.method(fs, 'rename', async (src, dst) => {
    if (dst === preview && !injected) {
      injected = true;
      throw new Error('simulated publish error');
    }
    return rename(src, dst);
  });
  await assert.rejects(apply('preview', file('after.txt')), /simulated publish error/);
  assert.deepEqual(await fs.readdir(preview), ['before.txt']);
  await apply('preview', file('after.txt'));
  assert.deepEqual(await fs.readdir(preview), ['after.txt']);
});

for (const [label, mode, rel, target] of [
  ['project parent', 'write', 'nested', 'nested/file.md'],
  ['project file', 'write', 'file.md', 'file.md'],
  ['state', 'preview', '.repokeel', 'file.md'],
  ['preview', 'preview', '.repokeel/preview', 'file.md'],
  ['backup', 'write', '.repokeel/backup', 'file.md']
]) {
  test(`apply refuses a symbolic link used as the ${label}`, async t => {
    const { root, state, outside, apply } = await fixture(t);
    const marker = path.join(outside, 'marker');
    await fs.writeFile(marker, 'outside');
    if (rel.startsWith('.repokeel/')) await fs.mkdir(state);
    if (label === 'backup') await fs.writeFile(path.join(root, 'file.md'), 'authored');
    await fs.symlink(label === 'project file' ? marker : outside, path.join(root, rel));
    await assert.rejects(apply(mode, file(target)));
    assert.deepEqual(await fs.readdir(outside), ['marker']);
    assert.equal(await fs.readFile(marker, 'utf8'), 'outside');
    if (label === 'backup') assert.equal(await fs.readFile(path.join(root, 'file.md'), 'utf8'), 'authored');
  });
}

test('apply refuses unreadable originals and rejects directories before replacing them', async t => {
  const { root, apply } = await fixture(t);
  const original = path.join(root, 'authored');
  await fs.writeFile(original, 'authored');
  const deny = Object.assign(new Error('permission denied'), { code: 'EACCES' });
  for (const name of ['open', 'readFile']) {
    const real = fs[name];
    t.mock.method(fs, name, async (subject, ...args) => {
      if (subject === original) throw deny;
      return real(subject, ...args);
    });
  }
  await assert.rejects(apply('write', file('authored')), /permission denied/);
  t.mock.restoreAll();
  assert.equal(await fs.readFile(original, 'utf8'), 'authored');
  await fs.mkdir(path.join(root, 'a-directory'));
  await assert.rejects(apply('write', file('a-directory')));
  assert.ok((await fs.lstat(path.join(root, 'a-directory'))).isDirectory());
});

test('apply keeps each original backup and identical retries do not allocate backups', async t => {
  const { root, apply } = await fixture(t);
  await fs.writeFile(path.join(root, 'page'), 'v0');
  const first = await apply('write', file('page', 'v1', 'update'));
  const next = await apply('write', file('page', 'v2', 'update'));
  assert.notEqual(first.backups[0], next.backups[0]);
  assert.equal(await fs.readFile(first.backups[0], 'utf8'), 'v0');
  assert.equal(await fs.readFile(next.backups[0], 'utf8'), 'v1');
  const retry = await apply('write', file('page', 'v2', 'update'));
  assert.deepEqual(retry.backups, []);
});

test('overlapping applies refuse the second request and allow a retry after publication', async t => {
  const { preview, root, apply } = await fixture(t);
  const rename = fs.rename;
  let announce;
  let finish;
  const started = new Promise(resolve => { announce = resolve; });
  const hold = new Promise(resolve => { finish = resolve; });
  t.mock.method(fs, 'rename', async (from, to) => {
    if (to === preview) {
      announce();
      await hold;
    }
    return rename(from, to);
  });
  const first = apply('preview', file('first'));
  try {
    await started;
    await assert.rejects(apply('write', file('second')), /lock/i);
    await assert.rejects(fs.access(path.join(root, 'second')), { code: 'ENOENT' });
  } finally {
    finish();
    await first;
  }
  await apply('write', file('second'));
  assert.equal(await fs.readFile(path.join(root, 'second'), 'utf8'), 'generated');
});

test('failed backup or replacement leaves original bytes and permits the next write', async t => {
  const { root, apply } = await fixture(t);
  const original = path.join(root, 'page');
  const before = Buffer.from([0x00, 0x80, 0xff]);
  await fs.writeFile(original, before);
  for (const operation of ['writeFile', 'rename']) {
    const real = fs[operation];
    const stub = t.mock.method(fs, operation, async (source, dest, ...rest) => {
      if (operation === 'writeFile' && source.includes(path.join('.repokeel', 'backup'))) throw new Error('simulated backup error');
      if (operation === 'rename' && dest === original) throw new Error('simulated rename error');
      return real(source, dest, ...rest);
    });
    await assert.rejects(apply('write', file('page', 'new', 'update')), /simulated/);
    assert.deepEqual(await fs.readFile(original), before);
    stub.mock.restore();
  }
  const result = await apply('write', file('page', 'new', 'update'));
  assert.deepEqual(await fs.readFile(result.backups[0]), before);
  assert.equal(await fs.readFile(original, 'utf8'), 'new');
});

test('malformed plans and long names leave the previous preview intact', async t => {
  const { apply, preview } = await fixture(t);
  await apply('preview', file('page', 'old'));
  for (const invalid of ['', '.', '../outside', '.repokeel/apply.lock', 'x'.repeat(300)]) {
    await assert.rejects(apply('preview', file('first'), file(invalid)));
    assert.deepEqual(await fs.readdir(preview), ['page']);
    assert.equal(await fs.readFile(path.join(preview, 'page'), 'utf8'), 'old');
  }
  const empty = await apply('preview');
  assert.deepEqual(empty.filesWritten, []);
  assert.deepEqual(await fs.readdir(preview), []);
  assert.equal(await fs.readFile(path.join(empty.archivedPreview, 'page'), 'utf8'), 'old');
});

test('saved plans keep subsequently authored governance and still back up regenerated assets', async t => {
  const { root, apply } = await fixture(t);
  const plan = planRepository(await detectProject(root), { stage: 'public', license: 'MIT' });
  const paths = ['LICENSE', 'CONTRIBUTING.md'];
  for (const name of paths) assert.equal(plan.files.find(f => f.relativePath === name).action, 'create');
  await apply('preview', ...plan.files);
  for (const name of paths) await fs.writeFile(path.join(root, name), 'Authored ' + name);
  await fs.mkdir(path.join(root, 'assets'));
  await fs.writeFile(path.join(root, 'assets/hero.svg'), 'previous hero');
  const result = await apply('write', ...plan.files);
  for (const name of paths) {
    assert.ok(result.skipped.includes(name), name);
    assert.equal(await fs.readFile(path.join(root, name), 'utf8'), 'Authored ' + name);
  }
  assert.match(await fs.readFile(path.join(root, 'assets/hero.svg'), 'utf8'), /<svg/);
  assert.equal(result.backups.length, 1);
  assert.equal(await fs.readFile(result.backups[0], 'utf8'), 'previous hero');
});

test('governance creation keeps the concurrent author who wins the exclusive link', async t => {
  const { root, apply } = await fixture(t);
  const license = path.join(root, 'LICENSE');
  const link = fs.link;
  t.mock.method(fs, 'link', async (from, to) => {
    if (to === license) await fs.writeFile(to, 'Author terms', { flag: 'wx' });
    return link(from, to);
  });
  const result = await apply('write', file('LICENSE'), file('README.md'));
  assert.deepEqual(result.skipped, ['LICENSE']);
  assert.deepEqual(result.filesWritten, [path.join(root, 'README.md')]);
  assert.equal(await fs.readFile(license, 'utf8'), 'Author terms');
});
