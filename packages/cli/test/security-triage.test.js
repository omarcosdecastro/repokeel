// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'PRIVATE_TRIAGE_'));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const file = 'PRIVATE_RECORD.json';
const input = path.join(root, file);
const base = { version: 1, scope: 'in-scope', evidence: 'reproduced', impact: 'demonstrated', history: 'unknown' };
const flags = ['--path', root, '--file', file, '--json'];

function invoke(args = flags, prefix = ['security', 'triage']) {
  const result = spawnSync(process.execPath, [cli, ...prefix, ...args], { cwd: root, encoding: 'utf8', timeout: 5000 });
  assert.ifError(result.error);
  assert.doesNotMatch(result.stdout + result.stderr, /PRIVATE_|::warning/);
  return result;
}

function check(changes, validity, priorRecord, nextStep, code = 1) {
  const record = { ...base, ...changes };
  fs.writeFileSync(input, JSON.stringify(record));
  const result = invoke();
  assert.equal(result.status, code);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), { scope: record.scope, validity, priorRecord, nextStep, authorized: false });
}

function invalid(args = flags) {
  const result = invoke(args);
  assert.equal(result.status, 2);
  assert.equal(result.stderr, '');
  const { status, authorized } = JSON.parse(result.stdout);
  assert.equal(status, 'invalid');
  assert.equal(authorized, false);
}

test('history never dismisses supported evidence or grants authority', () => {
  check({}, 'supported', 'unknown', 'human-review', 0);
  check({ history: 'similar' }, 'supported', 'duplicate-risk', 'human-review', 0);
  check({ history: 'same-open' }, 'supported', 'duplicate', 'link-duplicate', 0);
  check({ history: 'different' }, 'supported', 'distinct', 'human-review', 0);
  check({ history: 'verified-return', evidence: 'independent' }, 'supported', 'regression', 'human-review', 0);
  assert.deepEqual(fs.readdirSync(root), [file]);
  assert.deepEqual(JSON.parse(fs.readFileSync(input)), { ...base, history: 'verified-return', evidence: 'independent' });
});

test('scope stops action independently of evidence and prior record', () => {
  for (const scope of ['unknown', 'conflict', 'out-of-scope']) {
    check({ scope, history: 'same-open' }, 'supported', 'duplicate', 'stop');
  }
});

test('uncertainty, conflicting evidence and missing impact stay distinct', () => {
  for (const impact of ['none', 'demonstrated', 'unknown']) {
    check({ impact, evidence: 'inconclusive', history: 'same-open' }, 'inconclusive', 'duplicate', 'clarify-evidence');
  }
  check({ evidence: 'refuted' }, 'inconclusive', 'unknown', 'clarify-evidence');
  check({ evidence: 'refuted', impact: 'none' }, 'refuted', 'unknown', 'record-refutation');
  check({ evidence: 'refuted', impact: 'unknown' }, 'refuted', 'unknown', 'record-refutation');
  check({ impact: 'none' }, 'informational', 'unknown', 'record-informational');
  check({ impact: 'unknown', evidence: 'independent' }, 'needs-impact', 'unknown', 'document-impact');
});

test('rejects malformed, ambiguous, oversized and untrusted records without echoing them', () => {
  const data = JSON.stringify(base);
  const boundary = data.padEnd(16 * 1024);
  fs.writeFileSync(input, boundary);
  assert.equal(invoke().status, 0);
  for (const text of ['', '  ', '{', 'null', '[]', data + data, boundary + ' ',
    '{"scop\\u0065":"unknown",' + data.slice(1), Buffer.concat([Buffer.from(data), Buffer.from([0xff])]),
    ...[{ version: '1' }, { evidence: undefined }, { history: ['unknown'] }, { scope: 'PRIVATE_SCOPE' },
      { evidence: '::warning PRIVATE_VALUE' }, { impact: null }, { history: 'constructor' },
      { authorized: true }, { exec: 'PRIVATE_COMMAND' }].map(change => JSON.stringify({ ...base, ...change }))]) {
    fs.writeFileSync(input, text);
    invalid();
  }
  assert.equal(invoke(['--file', file]).status, 2);
});

test('strict flags reject duplicates, positionals, missing arguments and unknown options', () => {
  fs.writeFileSync(input, JSON.stringify(base));
  for (const tail of [['--file', file], ['--path', root], ['--json'], ['--'], ['PRIVATE_ARG'], ['--PRIVATE_FLAG']]) {
    invalid([...flags, ...tail]);
  }
  for (const args of [[], ['--file'], ['--file', ' '], ['--file', file, '--path', '']]) invalid(['--json', ...args]);
});

test('rejects symlinks, paths outside the selected directory and non-files', () => {
  fs.writeFileSync(input, JSON.stringify(base));
  const dir = path.join(root, 'records');
  fs.mkdirSync(dir);
  fs.symlinkSync(input, path.join(dir, 'link'));
  fs.symlinkSync(root, path.join(dir, 'parent'));
  fs.symlinkSync(input, path.join(root, 'internal'));
  invalid(['--json', '--file', 'internal']);
  for (const name of ['.', 'missing', 'link', '../' + file, 'parent/' + file, input]) {
    invalid(['--json', '--path', dir, '--file', name]);
  }
});

test('plain text reports no authority and help is discoverable at each level', () => {
  fs.writeFileSync(input, JSON.stringify(base));
  const plain = invoke(['--file', file]);
  assert.equal(plain.status, 0);
  assert.match(plain.stdout, /nextStep: human-review\nauthorized: false/);
  for (const prefix of [[], ['security'], ['security', 'triage']]) {
    const help = invoke(['--help'], prefix);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /security triage/);
  }
});
