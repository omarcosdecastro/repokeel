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

const cli = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const section = (title, word) => `## ${title}\n\n${(word + ' ').repeat(320)}\n`;

function fixture(t, content) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-docs-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const repo = path.join(root, 'repo');
  fs.mkdirSync(repo);
  const readme = path.join(repo, 'README.md');
  fs.writeFileSync(readme, content);
  const docs = path.join(repo, 'docs');
  const sync = (...flags) => spawnSync(process.execPath, [cli, 'docs', 'sync', ...flags], { cwd: repo, encoding: 'utf8' });
  return { root, repo, readme, docs, sync };
}

test('docs sync previews without changing the README or creating docs', (t) => {
  const original = section('Usage Guide', 'preview');
  const { readme, repo, sync } = fixture(t, original);
  for (const flags of [[], ['--preview'], ['--write', '--preview']]) {
    const result = sync(...flags);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /docs\/usage-guide\.md/);
    assert.deepEqual(fs.readdirSync(repo), ['README.md']);
    assert.equal(fs.readFileSync(readme, 'utf8'), original);
  }
});

test('docs sync writes distinct complete documents and is idempotent', (t) => {
  const inputs = [['Guide', 'first'], ['Guide', 'second'], ['Guide-2', 'third'],
    ['架構', 'fourth'], ['../../!!!', 'fifth'], ['界'.repeat(400), 'sixth']];
  const { repo, readme, docs, sync } = fixture(t, inputs.map(([title, word]) => section(title, word)).join('\n'));
  const first = sync('--write');
  assert.equal(first.status, 0, first.stderr);
  const hub = fs.readFileSync(readme, 'utf8');
  const links = Array.from(hub.matchAll(/\]\((docs\/[^)]+\.md)\)/g), match => match[1]);
  assert.equal(new Set(links).size, inputs.length);
  assert.equal(fs.readdirSync(docs).length, inputs.length);
  for (const [i, rel] of links.entries()) {
    assert.equal(path.dirname(rel), 'docs');
    assert.notEqual(path.basename(rel), '.md');
    assert.ok(fs.readFileSync(path.join(repo, rel), 'utf8').includes((inputs[i][1] + ' ').repeat(320)));
  }
  assert.equal(sync('--write').status, 0);
  assert.equal(fs.readFileSync(readme, 'utf8'), hub);
});

test('docs sync refuses authored conflicts before publishing and resumes identical partial output', (t) => {
  const original = section('First', 'alpha') + '\n' + section('Second', 'beta');
  const { readme, docs, sync } = fixture(t, original);
  fs.mkdirSync(docs);
  const second = path.join(docs, 'second.md');
  fs.writeFileSync(second, 'authored');
  const result = sync('--write');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /second\.md/i);
  assert.equal(fs.readFileSync(readme, 'utf8'), original);
  assert.equal(fs.readFileSync(second, 'utf8'), 'authored');
  assert.deepEqual(fs.readdirSync(docs), ['second.md']);
  fs.unlinkSync(second);
  fs.writeFileSync(second, '# Second\n\n' + ('beta ').repeat(320) + '\n');
  const partial = fs.statSync(second);
  const retry = sync('--write');
  assert.equal(retry.status, 0, retry.stderr);
  assert.equal(fs.statSync(second).ino, partial.ino);
  assert.match(fs.readFileSync(readme, 'utf8'), /docs\/first\.md/);
});

for (const linked of ['directory', 'document', 'README']) {
  test(`docs sync refuses a symlinked ${linked}`, (t) => {
    const original = section('Guide', 'entry');
    const { root, readme, docs, sync } = fixture(t, original);
    const outside = path.join(root, 'outside');
    fs.mkdirSync(outside);
    const file = path.join(outside, 'original');
    fs.writeFileSync(file, original);
    if (linked === 'directory') fs.symlinkSync(outside, docs);
    if (linked === 'document') {
      fs.mkdirSync(docs);
      fs.symlinkSync(file, path.join(docs, 'guide.md'));
    }
    if (linked === 'README') {
      fs.unlinkSync(readme);
      fs.symlinkSync(file, readme);
    }
    const result = sync('--write');
    assert.notEqual(result.status, 0);
    assert.equal(fs.readFileSync(readme, 'utf8'), original);
    assert.equal(fs.readFileSync(file, 'utf8'), original);
    assert.deepEqual(fs.readdirSync(outside), ['original']);
  });
}

test('docs sync accepts an empty README', t => {
  const { repo, sync } = fixture(t, '');
  assert.equal(sync('--write').status, 0);
  assert.deepEqual(fs.readdirSync(repo), ['README.md']);
});

test('docs sync preserves the README after an interrupted write and can retry', async (t) => {
  const original = section('First', 'alpha') + '\n' + section('Second', 'beta');
  const { repo, readme, docs, sync } = fixture(t, original);
  const { cmdDocs } = await import('../src/commands-identity.js');
  const realLink = fs.promises.link;
  t.mock.method(fs.promises, 'link', async (source, target) => {
    if (target.endsWith('/second.md')) throw new Error('simulated disk write failure');
    return realLink(source, target);
  });
  await assert.rejects(cmdDocs({ subcommand: 'sync', flags: { write: true } }, repo), /simulated disk write failure/);
  assert.equal(fs.readFileSync(readme, 'utf8'), original);
  assert.deepEqual(fs.readdirSync(repo).sort(), ['README.md', 'docs']);
  assert.deepEqual(fs.readdirSync(docs), ['first.md']);
  assert.ok(fs.readFileSync(path.join(docs, 'first.md'), 'utf8').includes(('alpha ').repeat(320)));
  assert.equal(sync('--write').status, 0);
  assert.match(fs.readFileSync(readme, 'utf8'), /docs\/second\.md/);
});

test('docs sync refuses malformed text without changing the source bytes', t => {
  const original = Buffer.concat([Buffer.from(section('Guide', 'entry')), Buffer.from([0xff])]);
  const { repo, readme, sync } = fixture(t, original);
  const result = sync('--write');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /UTF-8/);
  assert.deepEqual(fs.readFileSync(readme), original);
  assert.deepEqual(fs.readdirSync(repo), ['README.md']);
});
