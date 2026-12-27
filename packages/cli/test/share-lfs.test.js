/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fixture, term, token } from './share-fixture.js';

const version = 'version https://git-lfs.github.com/spec/v1';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const pointer = (bytes, size = Buffer.byteLength(bytes)) =>
  `${version}\noid sha256:${digest(bytes)}\nsize ${size}\n`;
const incomplete = result => result.findings.filter(f => f.id === 'SHARE_SCAN_INCOMPLETE');

test('share warns once for identical working, index and HEAD pointers with an unchecked Git LFS payload', t => {
  const { git, put, run } = fixture(t);
  put('report.pdf', pointer('absent', 8500000));
  git('add', '.');
  git('commit', '-qm', 'Store only the pointer');
  const result = run();
  assert.equal(result.status, 0);
  assert.equal(incomplete(result).length, 1);
  const [warning] = incomplete(result);
  assert.equal(warning.severity, 'warning');
  assert.equal(warning.evidencePath, 'report.pdf');
  assert.match(warning.message, /working tree/);
  assert.match(warning.fixHint, /Git LFS/);
  assert.deepEqual(Object.keys(warning).sort(), ['evidencePath', 'fixHint', 'id', 'layer', 'message', 'severity', 'title']);
  assert.ok(!result.stdout.includes(digest('absent')) && !result.stdout.includes('8500000'));
  assert.equal(run(['--strict']).status, 1);
});

test('share compares each stored pointer with scanned working bytes at its own path', t => {
  const { git, put, run } = fixture(t);
  const pdf = Buffer.from('%PDF-1.7\n\0\xff', 'latin1');
  put('report.pdf', pointer(pdf));
  put('empty', pointer(''));
  put('text', pointer('café').trimEnd().replaceAll('\n', '\r\n'));
  git('add', '.');
  git('commit', '-qm', 'Store pointers');
  put('report.pdf', pdf);
  put('empty', '');
  put('text', 'café');
  const clean = run(['--strict']);
  assert.equal(clean.status, 0);
  assert.equal(incomplete(clean).length, 0);
  assert.equal(clean.find('SHARE_BINARY_CONTENT')?.format, 'PDF');

  put('text', pointer('cafe!'));
  git('add', 'text');
  put('text', 'cafe!');
  put('other', 'café');
  const changed = run(['--strict']);
  assert.equal(changed.status, 1);
  assert.equal(incomplete(changed).length, 1);
  assert.match(incomplete(changed)[0].message, /HEAD/);
  put('text', 'café');
  assert.match(incomplete(run())[0].message, /index/);
});

test('share keeps LFS warnings for wrong sizes, extended pointers, links and skipped working files', t => {
  const { git, put, run, root } = fixture(t);
  const payload = 'document';
  put('wrong', pointer(payload, payload.length + 1));
  put('extra', pointer(payload) + 'size 8\n');
  put('extended', pointer(payload).replace('oid ', 'ext-0-test sha256:' + digest(payload) + '\noid '));
  put('link', pointer(payload));
  put('missing', pointer(payload));
  const huge = Buffer.alloc(1024 * 1024 + 1, 65);
  put('large', pointer(huge));
  git('add', '.');
  put('extended', payload);
  put('extra', payload);
  put('wrong', payload);
  put('large', huge);
  fs.unlinkSync(path.join(root, 'missing'));
  fs.unlinkSync(path.join(root, 'link'));
  fs.symlinkSync(payload, path.join(root, 'link'));
  const findings = incomplete(run());
  assert.deepEqual(findings.filter(f => f.fixHint.includes('Git LFS')).map(f => f.evidencePath).sort(),
    ['extended', 'extra', 'large', 'link', 'missing', 'wrong']);
  assert.ok(findings.some(f => f.message.includes('oversized')));
});

test('share recognizes legacy pointers and incomplete fields without matching prose or link text', t => {
  const { root, put, run } = fixture(t);
  const sample = pointer('data');
  const candidates = [
    sample.replace(version, 'version https://hawser.github.com/spec/v1').replaceAll('\n', '\r\n'),
    sample.replace(version, 'version http://git-media.io/v/2').trimEnd(), ' \t\n' + sample,
    sample.split('\nsize')[0], version + '\nsize 4', version + '\noid\nsize -1',
    version + '\noid sha256:' + 'a'.repeat(4096) + '\nsize ' + '9'.repeat(2048)
  ];
  candidates.forEach((text, index) => put('candidate-' + index, text));
  put('blank', '');
  put('url', version);
  put('mention', 'See ' + sample);
  put('example.md', '```text\n' + sample + '```\n');
  put('unrelated', sample.replace('/v1', '/v10'));
  fs.symlinkSync(sample, path.join(root, 'link'));
  const result = run();
  assert.equal(result.status, 0);
  assert.deepEqual(incomplete(result).map(f => f.evidencePath).sort(), candidates.map((_, i) => 'candidate-' + i));
});

test('share checks visible LFS fields for private text and keeps the warning free of input data', t => {
  const { put, run } = fixture(t);
  const localPath = ['', 'home', 'sample-user', 'docs'].join('/');
  put('.git/info/repokeel-private-terms', term);
  put('item', pointer('data') + [term, token, localPath].join('\n'));
  const result = run();
  assert.equal(result.status, 1);
  assert.ok(incomplete(result)[0]?.fixHint.includes('Git LFS'));
  for (const id of ['SHARE_PRIVATE_TERM', 'SHARE_SECRET', 'SHARE_LOCAL_PATH']) assert.ok(result.find(id));
  for (const value of [term, token, localPath, digest('data')]) assert.ok(!result.stdout.includes(value));
});
