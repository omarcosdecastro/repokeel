/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const bin = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
export const token = 'ghp_' + 'B'.repeat(36);
export const term = 'sample-private-label';

export function fixture(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-share-test-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, 'repo');
  fs.mkdirSync(root);
  const config = path.join(base, 'config');
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], { cwd: root, stdio: 'pipe' });
  const put = (rel, data) => {
    fs.mkdirSync(path.join(root, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), data);
  };
  function run(args = [], target = 'repo') {
    const result = spawnSync(process.execPath, [bin, 'share', 'check', '--path', target, '--json', ...args],
      { cwd: base, env: { ...process.env, XDG_CONFIG_HOME: config }, encoding: 'utf8', timeout: 30000 });
    assert.ok(result.stdout.startsWith('{'), result.stderr);
    const { findings } = JSON.parse(result.stdout);
    return { ...result, findings, find: (id) => findings.find(f => f.id === id) };
  }
  git('init', '-q', '-b', 'main');
  put('README.md', '# Demo\n\nDemo turns CSV files into charts for analysts.\n');
  put('LICENSE', 'MIT');
  put('AGENTS.md', '# Demo\n\n```bash\nnpm test\n```\n');
  return { base, root, git, put, run };
}
