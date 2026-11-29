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
import { checkRelease, collectReleaseEvidence, parseChangelog } from '../src/release-check.js';

const ids = (findings) => findings.map((f) => `${f.id}:${f.severity}`).sort();
const pkg = (over) => ({ name: 'lib', version: '1.2.0', private: false, path: 'package.json', changelogPath: 'CHANGELOG.md',
  changelog: '# Changelog\n\n## 1.2.0\n\n- Added x\n\n## 1.1.0\n\n- Fixed y\n', ...over });

test('packages/lifecycle/release-check: parseChangelog reads common heading styles', () => {
  const entries = parseChangelog('# Changelog\n## [2.0.0] - 2026-01-01\nBreaking: a\n## v1.9.1\n### 1.9.0\n');
  assert.deepStrictEqual(entries.map((e) => e.version), ['2.0.0', '1.9.1', '1.9.0']);
});

test('packages/lifecycle/release-check: clean, missing entry, missing changelog', () => {
  assert.deepStrictEqual(checkRelease({ manifests: [pkg()] }), []);
  assert.deepStrictEqual(ids(checkRelease({ manifests: [pkg({ version: '1.3.0' })] })), ['RELEASE_VERSION_NOT_IN_CHANGELOG:error']);
  assert.deepStrictEqual(ids(checkRelease({ manifests: [pkg({ version: '1.3.0' })], changesets: ['a.md'] })),
    ['RELEASE_PENDING_CHANGESETS:info', 'RELEASE_VERSION_NOT_IN_CHANGELOG:info']);
  assert.deepStrictEqual(ids(checkRelease({ manifests: [pkg({ changelog: null, changelogPath: null })] })), ['RELEASE_NO_CHANGELOG:warning']);
  assert.deepStrictEqual(ids(checkRelease({ manifests: [pkg({ changelog: null })], stage: 'governed' })), ['RELEASE_NO_CHANGELOG:error']);
});

test('packages/lifecycle/release-check: major bump needs migration notes; empty entry; tags', () => {
  const major = pkg({ version: '2.0.0', changelog: '## 2.0.0\n- New API\n## 1.2.0\n- x\n' });
  assert.deepStrictEqual(ids(checkRelease({ manifests: [major] })), ['RELEASE_MAJOR_WITHOUT_MIGRATION_NOTES:warning']);
  const noted = pkg({ version: '2.0.0', changelog: '## 2.0.0\n- BREAKING: renamed run(). Migration: call start().\n## 1.2.0\n- x\n' });
  assert.deepStrictEqual(checkRelease({ manifests: [noted] }), []);
  assert.deepStrictEqual(ids(checkRelease({ manifests: [pkg({ changelog: '## 1.2.0\n\n## 1.1.0\n- y\n' })] })), ['RELEASE_EMPTY_CHANGELOG_ENTRY:warning']);
  assert.deepStrictEqual(ids(checkRelease({ manifests: [pkg()], tags: ['v1.1.0'] })), ['RELEASE_TAG_MISSING:warning']);
  assert.deepStrictEqual(checkRelease({ manifests: [pkg()], tags: ['lib@1.2.0'] }), []);
  assert.deepStrictEqual(checkRelease({ manifests: [pkg()], tags: [] }), []);
});

test('packages/lifecycle/release-check: private, unversioned and malformed manifests', () => {
  assert.deepStrictEqual(ids(checkRelease({ manifests: [pkg({ private: true })] })), ['RELEASE_NO_VERSION:info']);
  assert.deepStrictEqual(ids(checkRelease({ manifests: [pkg({ version: 'next' })] })), ['RELEASE_NO_VERSION:info']);
  assert.deepStrictEqual(ids(checkRelease({})), ['RELEASE_NO_VERSION:info']);
});

test('packages/lifecycle/release-check: collectReleaseEvidence reads a monorepo from disk', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-release-'));
  try {
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'mono', private: true }));
    fs.mkdirSync(path.join(root, 'packages', 'a'), { recursive: true });
    fs.writeFileSync(path.join(root, 'packages', 'a', 'package.json'), JSON.stringify({ name: '@x/a', version: '0.3.0' }));
    fs.writeFileSync(path.join(root, 'packages', 'a', 'CHANGELOG.md'), '## 0.3.0\n- first\n');
    fs.mkdirSync(path.join(root, 'packages', 'py'));
    fs.writeFileSync(path.join(root, 'packages', 'py', 'pyproject.toml'), '[project]\nname = "py"\nversion = "1.0.0"\n');
    fs.writeFileSync(path.join(root, 'packages', 'broken'), 'not a dir');
    fs.mkdirSync(path.join(root, '.changeset'));
    fs.writeFileSync(path.join(root, '.changeset', 'README.md'), 'x');
    const ev = collectReleaseEvidence(root);
    assert.deepStrictEqual(ev.manifests.map((m) => `${m.name}@${m.version}:${m.changelogPath}`).sort(),
      ['@x/a@0.3.0:packages/a/CHANGELOG.md', 'mono@undefined:null', 'py@1.0.0:null']);
    assert.strictEqual(ev.changesets.length, 0);
    assert.deepStrictEqual(ids(checkRelease(ev)), ['RELEASE_NO_CHANGELOG:warning']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
