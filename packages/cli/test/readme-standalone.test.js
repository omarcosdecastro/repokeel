/**
 * @fileoverview Standalone README checks in a checkout without workspace links.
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

const source = fileURLToPath(new URL('../../../', import.meta.url));

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-readme-entry-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const checkout = path.join(root, 'fresh clone');
  fs.mkdirSync(checkout);
  // Copy the runtime source, without node_modules, workspace links or Git metadata.
  for (const rel of ['bin/readme-check.mjs', 'packages/core/src', 'packages/core/package.json',
    'packages/cli/src/commands-readme.js', 'packages/cli/src/colors.js', 'packages/cli/package.json']) {
    const destination = path.join(checkout, rel);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.cpSync(path.join(source, rel), destination, { recursive: true });
  }
  const target = path.join(root, 'my project');
  fs.mkdirSync(target);
  fs.writeFileSync(path.join(target, 'README.md'), '# Greeting\n\nThis program prints a friendly greeting in the terminal.\n');
  function run(args = [], cwd = root) {
    return spawnSync(process.execPath, [path.join(checkout, 'bin/readme-check.mjs'), ...args], {
      cwd, encoding: 'utf8', timeout: 5000, env: { PATH: '', NO_COLOR: '1', NODE_PATH: '' },
    });
  }
  return { root, checkout, target, run };
}

function snapshot(root) {
  return fs.readdirSync(root, { recursive: true }).sort().map((rel) => {
    const file = path.join(root, rel);
    return [rel, fs.statSync(file).isFile() ? fs.readFileSync(file).toString('base64') : null];
  });
}

test('standalone reads an external checkout, returns JSON, and writes nothing', (t) => {
  const { root, target, run } = fixture(t);
  const before = snapshot(root);
  const result = run(['--path', target, '--json', '--strict']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout).findings, []);
  assert.deepEqual(snapshot(root), before);
  assert.equal(run(['--json'], target).status, 0, 'default path is current directory');
});

test('standalone uses the same handler output and strict warning exit code', (t) => {
  const { target, run } = fixture(t);
  fs.writeFileSync(path.join(target, 'README.md'), '# Greeting\n\nThis program prints a friendly greeting in the terminal.\n\n[Install guide](#missing)\n');
  const regular = run(['--path', target, '--json']);
  const strict = run(['--path', target, '--json', '--strict']);
  assert.equal(regular.status, 0, regular.stderr);
  assert.equal(strict.status, 1, strict.stderr);
  assert.ok(JSON.parse(strict.stdout).findings.some((f) => f.severity === 'warning'));
  const shared = spawnSync(process.execPath, [path.join(source, 'packages/cli/bin/repokeel.js'), 'readme', 'check',
    '--path', target, '--json', '--strict'], { encoding: 'utf8' });
  assert.equal(shared.status, strict.status, shared.stderr);
  assert.equal(shared.stdout, strict.stdout);
  const text = run(['--path', target]);
  assert.match(text.stdout, /MD_ANCHOR_BROKEN/);
  assert.match(text.stdout, /README\.md/);
});

test('standalone checks an alternate file and accepts a language code', (t) => {
  const { target, run } = fixture(t);
  fs.writeFileSync(path.join(target, 'GUIDE.md'), '');
  const result = run([`--path=${target}`, '--file=GUIDE.md', '--lang=pt-BR', '--json', '--strict']);
  assert.equal(result.status, 1, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.file, 'GUIDE.md');
  assert.ok(report.findings.some((f) => f.id === 'README_NO_FIRST_SENTENCE'));
  assert.equal(report.metrics.fleschReadingEase, null);
});

test('standalone help is read-only and does not read a missing target', (t) => {
  const { root, run } = fixture(t);
  const before = snapshot(root);
  const result = run(['--path', path.join(root, 'missing'), '--help']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /No files are written/);
  assert.deepEqual(snapshot(root), before);
});

test('standalone reports missing files with exit 2 and machine-readable JSON', (t) => {
  const { target, run } = fixture(t);
  const result = run(['--path', target, '--file', 'missing.md', '--json']);
  assert.equal(result.status, 2);
  const report = JSON.parse(result.stdout);
  assert.equal(report.file, 'missing.md');
  assert.match(report.error, /ENOENT/);
});

test('standalone rejects malformed, blank, duplicate and oversized options', (t) => {
  const { run } = fixture(t);
  const invalid = [ ['--unknown'], ['extra'], ['--path'], ['--path', '--json'],
    ['--path='], ['--file', '   '], ['--lang', 'en_US'], ['--json=false'],
    ['--strict', '--strict'], ['--help', '-h'], ['--path=a', '--path=b'],
    ['--file', 'x'.repeat(4097)], ['--lang', 'x'.repeat(65)],
    ['--path', 'x'.repeat(16385)],
  ];
  for (const args of invalid) {
    const result = run(args);
    assert.equal(result.status, 2, `${args[0]}: ${result.stderr}`);
    assert.match(result.stderr, /readme-check: .+\nUse --help/);
    assert.equal(result.stdout, '');
  }
});

test('the deliberate drift example has a real start command', () => {
  const example = path.join(source, 'examples/quick-start-drift');
  const pkg = JSON.parse(fs.readFileSync(path.join(example, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.start, 'node index.js');
  assert.equal(pkg.scripts.dev, undefined);
  const result = spawnSync(process.execPath, ['index.js'], { cwd: example, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Hello from the RepoKeel greeting demo/);
  const readme = fs.readFileSync(path.join(example, 'README.md'), 'utf8');
  assert.equal(readme.match(/^## Quick Start$/gm)?.length, 1);
  assert.match(readme, /```sh\nnpm run dev\n```/);

  const entry = path.join(source, 'bin/readme-check.mjs');
  const checked = spawnSync(process.execPath, [entry, '--path', example, '--strict', '--json'], { encoding: 'utf8' });
  assert.equal(checked.status, 1, checked.stderr);
  const { findings } = JSON.parse(checked.stdout);
  assert.deepEqual(findings.map(item => item.id), ['README_MISSING_PACKAGE_SCRIPT']);
  const location = 'README.md:' + (readme.split('\n').indexOf('npm run dev') + 1);
  assert.ok(findings[0].message.startsWith(location + ':'));
  assert.ok(fs.readFileSync(path.join(source, 'README.md'), 'utf8').includes('`' + location + '`'));
});

test('standalone accepts equivalent root names and keeps a nested README separate', t => {
  const { target, run } = fixture(t);
  const markdown = '# Demo\n\nThis program prints a friendly greeting in the terminal.\n\n## Quick Start\n\n```sh\nnpm run dev\n```\n';
  const readme = path.join(target, 'README.md');
  fs.writeFileSync(readme, markdown);
  fs.writeFileSync(path.join(target, 'package.json'), '{}');
  for (const file of ['README.md', './README.md', readme]) {
    const result = run(['--path', target, '--file', file, '--strict', '--json']);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(JSON.parse(result.stdout).findings[0].evidencePath, 'README.md');
  }
  fs.mkdirSync(path.join(target, 'docs'));
  fs.writeFileSync(path.join(target, 'docs', 'README.md'), markdown);
  const nested = run(['--path', target, '--file', 'docs/README.md', '--strict', '--json']);
  assert.equal(nested.status, 0, nested.stderr);
  assert.deepEqual(JSON.parse(nested.stdout).findings, []);
  fs.writeFileSync(path.join(target, 'package.json'), '{');
  assert.match(run(['--path', target]).stdout, /No findings/);
});

test('standalone bounds input and rejects escaping paths, symlinks, directories and FIFOs', t => {
  const { root, target, run } = fixture(t);
  const external = path.join(root, 'external');
  fs.mkdirSync(external);
  const other = path.join(external, 'README.md');
  fs.writeFileSync(other, 'EXTERNAL-FIXTURE-CONTENT');
  fs.symlinkSync(other, path.join(target, 'linked.md'));
  fs.symlinkSync(external, path.join(target, 'alias'), 'dir');
  const big = path.join(target, 'big.md');
  fs.writeFileSync(big, '');
  fs.truncateSync(big, 1024 * 1024 + 1);
  const invalid = [other, '../external/README.md', 'linked.md', 'alias/README.md', 'big.md', '.'];
  if (process.platform !== 'win32') {
    const fifo = spawnSync('mkfifo', [path.join(target, 'pipe.md')]);
    assert.equal(fifo.status, 0);
    invalid.push('pipe.md');
  }
  for (const file of invalid) {
    const result = run(['--path', target, '--file', file, '--json']);
    assert.ifError(result.error);
    assert.equal(result.status, 2, file);
    assert.match(JSON.parse(result.stdout).error, /cannot read/);
    assert.doesNotMatch(result.stdout + result.stderr, /EXTERNAL-FIXTURE-CONTENT/);
  }
});

test('full CLI handler preserves explicit outside files and stderr for unreadable files', t => {
  const { root, target } = fixture(t);
  const outside = path.join(root, 'external.md');
  fs.writeFileSync(outside, '# Example\n\nThis example displays a greeting for the user.\n');
  const run = file => spawnSync(process.execPath, [path.join(source, 'packages/cli/bin/repokeel.js'),
    'readme', 'check', '--path', target, '--file', file, '--json'], { encoding: 'utf8', timeout: 5000 });
  const valid = run(outside);
  assert.equal(valid.status, 0, valid.stderr);
  assert.equal(JSON.parse(valid.stdout).file, outside);
  fs.truncateSync(outside, 1024 * 1024 + 1);
  const invalid = [outside, 'missing.md'];
  if (process.platform !== 'win32') {
    assert.equal(spawnSync('mkfifo', [path.join(target, 'pipe.md')]).status, 0);
    invalid.push('pipe.md');
  }
  for (const file of invalid) {
    const result = run(file);
    assert.ifError(result.error);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /cannot read/);
  }
});
