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
import { spawnSync, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { cmdIntegrate } from '../src/commands-integrate.js';

const bin = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const ref = 'abcde12345'.repeat(4);
const cli = [bin, 'integrate', 'github'];
const workflow = '.github/workflows/repokeel-audit.yml';
const exec = promisify(execFile);

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-integrate-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function run(root, ...args) {
  return spawnSync(process.execPath, [...cli, ...args], { cwd: root, encoding: 'utf8' });
}

test('default CLI output matches the shipped consumer workflow byte for byte', (t) => {
  const result = spawnSync(process.execPath, cli, { cwd: fixture(t) });
  assert.equal(result.status, 0, result.stderr.toString());
  const example = new URL('../../../examples/workflows/repokeel-audit.yml', import.meta.url);
  assert.deepEqual(result.stdout, fs.readFileSync(example));
});

test('integration previews YAML, installs once, and keeps an existing customized workflow', async (t) => {
  const root = fixture(t);
  const flags = ['--ref', ref, '--mode=enforce', '--schedule=off', '--stage=governed'];
  const plain = run(root, ...flags);
  assert.equal(plain.status, 0, plain.stderr);
  assert.equal(run(root, '--preview', ...flags).stdout, plain.stdout);
  assert.match(plain.stdout, /mode: enforce\n          stage: governed/);
  assert.doesNotMatch(plain.stdout, /schedule:|cron:/);
  assert.deepEqual(fs.readdirSync(root), []);

  const target = path.join(root, 'consumer');
  fs.mkdirSync(target);
  const simultaneous = await Promise.all([1, 2].map(() => exec(process.execPath,
    [...cli, ...flags, '--write', '--path', target], { cwd: root })));
  assert.deepEqual(simultaneous.map(r => r.stdout.trim()).sort(), [`${workflow}: created`, `${workflow}: unchanged`]);
  const dest = path.join(target, workflow);
  assert.equal(fs.readFileSync(dest, 'utf8'), plain.stdout);
  assert.deepEqual(fs.readdirSync(path.dirname(dest)), [path.basename(dest)]);
  fs.writeFileSync(dest, 'name: Keep this workflow\n');
  const conflict = run(target, ...flags, '--write');
  assert.equal(conflict.status, 1);
  assert.match(conflict.stderr, /repokeel-audit\.yml differs.*merge.*manually/);
  assert.equal(conflict.stdout, plain.stdout);
  assert.equal(fs.readFileSync(dest, 'utf8'), 'name: Keep this workflow\n');
});

test('integration rejects malformed, repeated, missing, and conflicting options before writing', (t) => {
  const root = fixture(t);
  for (const invalid of [
    ['--ref=main'], ['--ref', 'b'.repeat(4096)], ['--ref', 'b'.repeat(39) + '\n'], ['--ref='], ['--ref'],
    ['--mode', ''], ['--stage=maintained'], ['--schedule=hourly'], ['--path='], ['--path', '  '],
    ['--write', '--preview'], ['--write=false'], ['--stage=seed', '--stage=public'],
    ['--mode=report', '--mode=enforce'], ['--unknown'], ['unexpected']
  ]) {
    const args = invalid.some(arg => arg.startsWith('--ref')) ? invalid : ['--ref', ref, ...invalid];
    const result = run(root, ...args);
    assert.equal(result.status, 2, `${invalid[0]}: ${result.stderr}`);
    assert.equal(result.stdout, '');
  }
  const help = run(root, '--write', '--help');
  assert.equal(help.status, 0);
  assert.match(help.stdout, /repokeel integrate github.*--preview.*--write/);
  assert.deepEqual(fs.readdirSync(root), []);
});

test('installation publishes relative to the verified directory and restores cwd on failure', (t) => {
  const root = fixture(t);
  const original = process.cwd();
  const expected = path.join(fs.realpathSync(root), '.github/workflows');
  let publish;
  t.mock.method(fs, 'linkSync', (source, target) => {
    publish = { cwd: process.cwd(), source, target };
    throw new Error('Simulated publication failure');
  });
  t.mock.method(console, 'error', () => {});
  assert.equal(cmdIntegrate(['github', '--write', '--path', root]), 1);
  assert.equal(process.cwd(), original);
  assert.equal(publish.cwd, expected);
  assert.equal(path.isAbsolute(publish.source), false);
  assert.equal(publish.target, 'repokeel-audit.yml');
  assert.deepEqual(fs.readdirSync(expected), []);
});

test('integration rejects symlinks in either parent directory and in the destination', (t) => {
  const outside = fixture(t);
  const outsideFile = path.join(outside, 'existing.yml');
  fs.writeFileSync(outsideFile, 'keep');
  for (const linkedPath of ['.github', '.github/workflows', workflow]) {
    const root = fixture(t);
    const link = path.join(root, linkedPath);
    fs.mkdirSync(path.dirname(link), { recursive: true });
    const isFile = linkedPath === workflow;
    fs.symlinkSync(isFile ? outsideFile : outside, link, isFile ? 'file' : 'dir');
    const result = run(root, '--ref', ref, '--write');
    assert.equal(result.status, 1, result.stderr);
    assert.deepEqual(fs.readdirSync(outside), ['existing.yml']);
    assert.equal(fs.readFileSync(outsideFile, 'utf8'), 'keep');
    assert.ok(fs.lstatSync(link).isSymbolicLink());
  }
});
