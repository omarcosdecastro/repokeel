/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fixture } from './share-fixture.js';

const marker = 'synthetic-pipeline-value';

function assertPrivate(result, file, source) {
  const finding = result.find('SHARE_PRIVATE_FILE');
  assert.equal(finding?.severity, 'error', file);
  assert.equal(finding.evidencePath, file);
  assert.equal(finding.message, `First in ${source}.`);
  assert.equal(result.status, 1);
  assert.ok(!(result.stdout + result.stderr).includes(marker));
}

test('share checks private pipeline paths even without readable credentials', t => {
  const { root, put, run } = fixture(t);
  for (const [file, content] of [
    ['.dlt/secrets.toml', ''],
    ['apps/demo/.streamlit/secrets.toml', `[broken\n${marker}`],
    ['.meltano/meltano.db', Buffer.from(`SQLite format 3\0${marker}`)],
    ['projects/.meltano/meltano.db-journal', marker.repeat(50000)],
    ['projects/.meltano/meltano.db-wal', marker],
    ['projects/.meltano/meltano.db-shm', marker],
    ['portable/.DLT/SECRETS.TOML', marker]
  ]) {
    put(file, content);
    assertPrivate(run(), file, 'working tree');
    fs.unlinkSync(path.join(root, file));
  }
});

test('share checks ignored secrets once force-added, including index-only and HEAD-only copies', t => {
  const { root, put, git, run } = fixture(t);
  const file = 'nested/.dlt/secrets.toml';
  put('.gitignore', '.dlt/\n');
  put(file, marker);
  assert.equal(run(['--strict']).status, 0);
  git('add', '-f', file);
  fs.unlinkSync(path.join(root, file));
  assertPrivate(run(), file, 'index');
  git('commit', '-qm', 'Synthetic pipeline snapshot');
  git('rm', '--cached', file);
  assertPrivate(run(), file, 'HEAD');
});

test('share allows pipeline config, templates, unrelated files and lookalike paths', t => {
  const { put, run } = fixture(t);
  for (const file of [
    '.dlt/config.toml', '.streamlit/config.toml', 'secrets.toml', 'docs/secrets.toml',
    '.dlt/secrets.toml.example', '.streamlit/secrets.toml.template', 'other.dlt/secrets.toml',
    '.streamlit/examples/secrets.toml', 'other.meltano/meltano.db', '.meltano/meltano.db-wal.bak',
    '.meltano/meltano.db-old', '.meltano/other.db', 'meltano.db'
  ]) put(file, 'example');
  assert.equal(run(['--strict']).status, 0);
});
