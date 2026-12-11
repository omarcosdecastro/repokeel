/**
 * @fileoverview CLI target selection and README check contracts.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runReadmeCheck } from '../src/commands-readme.js';

const cli = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const standalone = fileURLToPath(new URL('../../../bin/readme-check.mjs', import.meta.url));

function checkout(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-dispatch-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  fs.writeFileSync(path.join(cwd, 'README.md'), '# Tool\n\nThis tool helps readers inspect repositories.\n');
  const run = (...args) => {
    const result = spawnSync(process.execPath, args, { cwd, encoding: 'utf8', timeout: 10000 });
    assert.ifError(result.error);
    return result;
  };
  return { cwd, run };
}

test('invalid explicit --path refuses writes in both the working and named directories', t => {
  const { cwd, run } = checkout(t);
  fs.mkdirSync(path.join(cwd, 'named'));
  for (const args of [
    ['--path'], ['--path', ''], ['--path='], ['--path= \t'], ['--path', '--extras'],
    ['--path', 'named', '--path=.'], ['--path=.', '--path', 'named'], ['--path=named', '--path'],
    ['--path', 'é'.repeat(2049)],
  ]) {
    const result = run(cli, 'identity', ...args);
    assert.deepEqual(fs.readdirSync(cwd, { recursive: true }).sort(), ['README.md', 'named'], args[0]);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /--path/);
  }
  const apply = run(cli, 'apply', '--path', '--write');
  assert.equal(apply.status, 2, apply.stderr);
  assert.deepEqual(fs.readdirSync(cwd, { recursive: true }).sort(), ['README.md', 'named']);
});

test('help is read-only and an explicit target can contain spaces, equals and a leading dash', t => {
  const { cwd, run } = checkout(t);
  for (const args of [['identity', '--path', '--help'], ['identity', '--help', 'extra'], ['deps', 'config', '-h', '--write']]) {
    const result = run(cli, ...args);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(fs.readdirSync(cwd), ['README.md']);
  }
  const dir = '-a = b';
  fs.mkdirSync(path.join(cwd, dir));
  const valid = run(cli, 'identity', '--path=' + dir);
  assert.equal(valid.status, 0, valid.stderr);
  assert.ok(fs.existsSync(path.join(cwd, dir, 'assets/hero.svg')));
  assert.ok(!fs.existsSync(path.join(cwd, 'assets')));
});

test('README entrypoints reject the same invalid input before reading a fallback file', t => {
  const { run } = checkout(t);
  for (const args of [
    ['--file'], ['--file', '  '], ['--path='], ['--path', '.', '--path=.'], ['--lang=en_US'],
    ['--file=README.md', '--file', 'README.md'], ['--lang', 'é'.repeat(33)], ['--path', 'é'.repeat(2049)],
    ['--file', 'x'.repeat(16385)], ['--unknown'], ['--strict=false'], ['--strict', 'false'], ['--strict', '--strict'],
  ]) {
    const full = run(cli, 'readme', 'check', '--json', ...args);
    const single = run(standalone, '--json', ...args);
    assert.equal(full.status, 2, args[0]);
    assert.equal(single.status, 2, args[0]);
    assert.equal(full.stdout, '');
    assert.equal(single.stdout, '');
    const { error } = JSON.parse(full.stderr);
    assert.ok(error && single.stderr.includes(error), single.stderr);
  }
  const missing = run(cli, 'readme', 'check', '--json', '--file=missing.md');
  assert.equal(missing.status, 2);
  assert.equal(missing.stdout, '');
  assert.match(JSON.parse(missing.stderr).error, /cannot read missing.md/);
  const help = run(cli, 'readme', 'check', '--help', '--path=missing');
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /readme check/);
});

test('README suggestions appear separately in JSON and text without failing strict mode', t => {
  const suggestion = { id: 'EXAMPLE', severity: 'info', message: 'Improve the introduction.', fixHint: 'Name the task.' };
  const handlers = {
    readReadmeText: () => '',
    lintReadme: () => ({ metrics: { words: 0, sentences: 0, avgSentenceWords: 0, longestParagraphWords: 0 },
      findings: [], suggestions: [suggestion] }),
  };
  const output = [];
  t.mock.method(console, 'log', line => output.push(line));
  const parsed = { subcommand: 'check', flags: { strict: true, json: true }, options: {} };
  assert.equal(runReadmeCheck(parsed, '.', handlers), 0);
  const report = JSON.parse(output.pop());
  assert.deepEqual(report.findings, []);
  assert.deepEqual(report.suggestions, [suggestion]);
  parsed.flags.json = false;
  assert.equal(runReadmeCheck(parsed, '.', handlers), 0);
  assert.match(output.join('\n'), /Suggestions[\s\S]*EXAMPLE[\s\S]*Name the task/);
});
