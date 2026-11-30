// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const entry = fileURLToPath(new URL('../../../security-review/review.mjs', import.meta.url));

test('workflow security review action compares the supplied commits and bounds its runner outputs', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-pr-action-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = path.join(temp, 'checkout');
  const output = path.join(temp, 'output');
  const summary = path.join(temp, 'summary');
  fs.mkdirSync(root);
  const git = (...args) => execFileSync('git', ['-c', 'user.name=CI', '-c', 'user.email=ci@example.invalid',
    '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], {
    cwd: root, encoding: 'utf8'
  }).trim();
  git('init', '-q');
  git('commit', '-q', '--allow-empty', '-m', 'Base');
  const base = git('rev-parse', 'HEAD');
  fs.mkdirSync(path.join(root, '.github/workflows'), { recursive: true });
  fs.writeFileSync(path.join(root, '.github/workflows/private_fixture.yml'),
    'name: private_fixture\non: push\npermissions: write-all\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo ok\n');
  git('add', '.github');
  git('commit', '-q', '-m', 'Head');
  const head = git('rev-parse', 'HEAD');

  function run(overrides) {
    fs.writeFileSync(output, '');
    fs.writeFileSync(summary, '');
    const result = spawnSync(process.execPath, [entry], {
      encoding: 'utf8', cwd: root,
      env: { ...process.env, GITHUB_WORKSPACE: root, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary,
        INPUT_BASE: base, INPUT_HEAD: head, INPUT_STRICT: 'false', ...overrides }
    });
    assert.ifError(result.error);
    const metrics = fs.readFileSync(output, 'utf8');
    const markdown = fs.readFileSync(summary, 'utf8');
    assert.doesNotMatch(result.stdout + result.stderr + metrics + markdown, /private_fixture|::/);
    return { ...result, metrics, markdown };
  }

  for (const strict of ['false', 'true']) {
    const result = run({ INPUT_STRICT: strict });
    assert.equal(result.status, Number(strict === 'true'), result.stderr);
    assert.equal(result.metrics, 'introduced=1\npersisting=0\nremoved=0\n');
    assert.match(result.markdown, /Introduced: 1/);
  }
  const unchanged = run({ INPUT_BASE: head, INPUT_STRICT: 'true' });
  assert.equal(unchanged.status, 0, unchanged.stderr);
  assert.equal(unchanged.metrics, 'introduced=0\npersisting=1\nremoved=0\n');
  const removed = run({ INPUT_BASE: head, INPUT_HEAD: base, INPUT_STRICT: 'true' });
  assert.equal(removed.status, 0, removed.stderr);
  assert.equal(removed.metrics, 'introduced=0\npersisting=0\nremoved=1\n');

  for (const overrides of [
    { INPUT_BASE: '' }, { INPUT_HEAD: 'HEAD' }, { INPUT_BASE: 'a'.repeat(8192) },
    { INPUT_HEAD: 'a'.repeat(40) }, { INPUT_STRICT: '' }, { INPUT_STRICT: 'yes' },
    { GITHUB_OUTPUT: summary }, { GITHUB_STEP_SUMMARY: path.join(root, '.github/workflows/private_fixture.yml') }
  ]) {
    const result = run(overrides);
    assert.equal(result.status, 2);
    assert.equal(result.metrics + result.markdown, '');
  }
});
