/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { prepareMetadata, versionAt } from '../../../scripts/release/metadata.mjs';

const names = ['cli', 'content', 'core', 'governance', 'identity', 'lifecycle', 'presets', 'repokeel'];
const manifests = ['package.json', ...names.map(name => `packages/${name}/package.json`)];
const skill = 'packages/repokeel/SKILL.md';
const cli = 'packages/cli/src/index.js';
const log = 'CHANGELOG.md';
const history = '## 1.9.0\n\n- Prior release\n\n## 1.8.0\n\n- Older release\n';
const notes = '\n\n- Changed the CLI since 1.9.0\n\n';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'rk-metadata-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const files = new Map(manifests.map(file => [file, '{"version":"1.9.0","other":"1.9.0"}']));
  files.set('action.yml', 'name: RepoKeel\n');
  files.set(skill, '---\nmetadata:\n  version: "1.9.0"\n---\nExample 1.9.0\n');
  files.set(cli, 'Repository Operating System (v1.9.0)\n');
  files.set(log, '# Changelog\n\n## Unreleased' + notes + history);
  for (const [file, text] of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return { root, files, read: file => readFileSync(join(root, file), 'utf8') };
}

test('promotes pending notes and changes only the eleven version fields', t => {
  const { root, files, read } = fixture(t);
  assert.equal(versionAt(root), '1.9.0');
  prepareMetadata(root, '1.10.0');
  assert.equal(versionAt(root), '1.10.0');
  for (const file of [...manifests, skill, cli]) {
    assert.equal(read(file), files.get(file).replace('1.9.0', '1.10.0'));
  }
  assert.equal(read(log), '# Changelog\n\n## Unreleased\n\n## 1.10.0' + notes + history);
  assert.equal(read('action.yml'), files.get('action.yml'));
  assert.throws(() => prepareMetadata(root, '2.0.0'), /empty/);
  assert.equal(versionAt(root), '1.10.0');
});

test('invalid or non-increasing targets leave the checkout unchanged', t => {
  const { root, files, read } = fixture(t);
  for (const version of ['', ' ', null, 'v2.0.0', '02.0.0', '2.0', '2.0.0-rc', '2.0.0+build',
    '1.9.0', '1.8.99', '0.99.1', '2'.repeat(10000) + '.0.0']) {
    assert.throws(() => prepareMetadata(root, version), /version/i);
  }
  for (const [file, text] of files) assert.equal(read(file), text);
});

test('rejects missing or inconsistent release inputs before writing', t => {
  const { root, files, read } = fixture(t);
  for (const [file, bad] of [
    ['action.yml', null], [manifests.at(-1), null], [manifests[1], '{'],
    [manifests[2], '{"version":"2.0.0"}'], [skill, '  version: "1.9.0"'],
    [skill, files.get(skill).replace('1.9.0', '1.9.1')], [cli, ''], [cli, files.get(cli).repeat(2)],
    [log, files.get(log).replace('- Prior release', '')], [log, files.get(log).replace('## 1.9.0', '## 1.9.1')],
  ]) {
    const path = join(root, file);
    if (bad === null) rmSync(path);
    else writeFileSync(path, bad);
    assert.throws(() => versionAt(root), file);
    assert.throws(() => prepareMetadata(root, '2.0.0'), file);
    writeFileSync(path, files.get(file));
    for (const [name, text] of files) assert.equal(read(name), text);
  }
});

test('checks the target against the history before writing', t => {
  const { root, files, read } = fixture(t);
  writeFileSync(join(root, log), files.get(log).replace('## 1.8.0', '## 2.0.0'));
  assert.throws(() => prepareMetadata(root, '2.0.0'), /already/);
  assert.equal(read('package.json'), files.get('package.json'));
});

test('rejects linked files and linked parent directories', t => {
  const { root, files, read } = fixture(t);
  const other = fixture(t);
  for (const [file, link] of [[log, linkSync], [cli, symlinkSync], ['packages', symlinkSync]]) {
    rmSync(join(root, file), { recursive: true });
    link(join(other.root, file), join(root, file));
    assert.throws(() => prepareMetadata(root, '2.0.0'), /Unsafe/);
    assert.equal(read('package.json'), files.get('package.json'));
    for (const [name, text] of files) assert.equal(other.read(name), text);
    if (file !== 'packages') {
      rmSync(join(root, file));
      writeFileSync(join(root, file), files.get(file));
    }
  }
});
