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
import { lintCommitMessage, cleanMessage, detectCommitPolicy } from '../src/commit-check.js';

const ids = (msg, opts) => lintCommitMessage(msg, opts).map((f) => f.id).sort();

test('commit-check: a well-formed message is clean under every rule set', () => {
  const msg = 'fix(parser): keep the trailing newline\n\nThe parser dropped it on Windows line endings.\n\nSigned-off-by: Ada Lovelace <ada@example.com>\n';
  assert.deepStrictEqual(ids(msg, { conventional: true, signoff: true }), []);
});

test('commit-check: cleanMessage drops comments and everything after the scissors line', () => {
  const raw = 'feat: add x\n# Please enter the commit message\n\nbody\n# ------------------------ >8 ------------------------\ndiff --git a b\n';
  assert.strictEqual(cleanMessage(raw), 'feat: add x\n\nbody');
});

test('commit-check: empty, long, period, missing blank line, WIP', () => {
  assert.deepStrictEqual(ids('# only a comment\n'), ['COMMIT_EMPTY']);
  assert.deepStrictEqual(ids('x'.repeat(80)), ['COMMIT_SUBJECT_LONG']);
  assert.deepStrictEqual(ids('x'.repeat(101)), ['COMMIT_SUBJECT_TOO_LONG']);
  assert.deepStrictEqual(ids('Add a thing.'), ['COMMIT_SUBJECT_PERIOD']);
  assert.deepStrictEqual(ids('Wait for it...'), []);
  assert.deepStrictEqual(ids('Add a thing\nbody right away'), ['COMMIT_NO_BLANK_LINE']);
  assert.deepStrictEqual(ids('fixup! Add a thing'), ['COMMIT_WIP']);
  assert.deepStrictEqual(ids('WIP parser'), ['COMMIT_WIP']);
});

test('commit-check: body wrap ignores URLs and indented code', () => {
  const long = 'word '.repeat(25);
  assert.deepStrictEqual(ids(`Add x\n\n${long}`), ['COMMIT_BODY_WRAP']);
  assert.deepStrictEqual(ids(`Add x\n\nhttps://example.com/${'a'.repeat(120)}`), []);
  assert.deepStrictEqual(ids(`Add x\n\n    ${'code '.repeat(30)}`), []);
});

test('commit-check: Conventional Commits header, type list, capital, breaking change', () => {
  assert.deepStrictEqual(ids('Add parser', { conventional: true }), ['COMMIT_NOT_CONVENTIONAL']);
  assert.deepStrictEqual(ids('feature: add parser', { conventional: true }), ['COMMIT_UNKNOWN_TYPE']);
  assert.deepStrictEqual(ids('feat: Add parser', { conventional: true }), ['COMMIT_DESC_CAPITAL']);
  assert.deepStrictEqual(ids('feat!: drop node 18', { conventional: true }), ['COMMIT_BREAKING_UNEXPLAINED']);
  assert.deepStrictEqual(ids('feat!: drop node 18\n\nBREAKING CHANGE: node 20 is now required', { conventional: true }), []);
  assert.deepStrictEqual(ids('feat(api)!: drop v1\n\nThe v1 routes are gone; use /v2.', { conventional: true }), []);
  assert.deepStrictEqual(ids('Merge branch main into dev', { conventional: true }), []);
  assert.deepStrictEqual(ids('feat: x', { conventional: true, types: ['feat'] }), []);
});

test('commit-check: trailers \u2014 sign-off required, Name <email> format, breaking token case', () => {
  assert.deepStrictEqual(ids('Add x', { signoff: true }), ['COMMIT_NO_SIGNOFF']);
  assert.deepStrictEqual(ids('Add x\n\nCo-authored-by: someone', {}), ['COMMIT_TRAILER_FORMAT']);
  assert.deepStrictEqual(ids('Add x\n\nCo-authored-by: Grace Hopper <grace@example.com>'), []);
  assert.deepStrictEqual(ids('feat: x\n\nbreaking change: y', { conventional: true }), ['COMMIT_BREAKING_TOKEN']);
  // A "Key: value" line inside prose is not a trailer block.
  assert.deepStrictEqual(ids('Add x\n\nNote: this is prose, and more prose follows here.\nIt keeps going.', { signoff: false }), []);
});

test('commit-check: detectCommitPolicy reads commitlint, package.json and the guide', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-commit-'));
  try {
    assert.deepStrictEqual([detectCommitPolicy(dir).conventional, detectCommitPolicy(dir).signoff], [false, false]);
    fs.writeFileSync(path.join(dir, 'commitlint.config.js'), 'export default {};');
    assert.strictEqual(detectCommitPolicy(dir).conventional, true);
    fs.writeFileSync(path.join(dir, 'CONTRIBUTING.md'), 'All commits need a Developer Certificate of Origin sign-off.');
    assert.strictEqual(detectCommitPolicy(dir).signoff, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('commit-check: reports a placeholder without rewriting quoted text or identifiers', () => {
  for (const msg of ['TODO', 'fix(parser): update', 'docs: TBD']) {
    const [finding] = lintCommitMessage(msg, { conventional: msg.includes(':') });
    assert.strictEqual(finding.id, 'COMMIT_PLACEHOLDER_SUBJECT');
    assert.strictEqual(finding.severity, 'warning');
  }
  assert.deepStrictEqual(ids('fix(parser): keep "TODO" in parseValue()', { conventional: true }), []);
  assert.deepStrictEqual(ids('fix(parser): update quoted values', { conventional: true }), []);
});
