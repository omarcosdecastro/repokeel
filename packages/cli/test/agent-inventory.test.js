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
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));

function write(root, rel, content) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function git(root, ...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' });
}

function fixture(t, files, useGit = true) {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-agents-'));
  t.after(() => fs.rmSync(sandbox, { recursive: true, force: true }));
  const root = path.join(sandbox, 'repo');
  fs.mkdirSync(root);
  for (const [rel, text] of Object.entries(files)) write(root, rel, text);
  if (useGit) git(root, 'init', '-q', '-b', 'main');
  return { root, sandbox };
}

function run(cwd, ...args) {
  return spawnSync(process.execPath, [BIN, ...args], {
    cwd, encoding: 'utf8', timeout: 60000,
    env: { ...process.env, XDG_CONFIG_HOME: path.join(path.dirname(cwd), 'repokeel-test-config') }
  });
}

function inventory(cwd, ...args) {
  const result = run(cwd, 'agents', 'inventory', '--json', ...args);
  return { ...result, data: JSON.parse(result.stdout) };
}

test('agent inventory classifies selected paths and exposes only metadata', t => {
  const marker = 'agent-audit-inventory-fixture-canary';
  const unusualName = process.platform === 'win32' ? 'docs/unusual.md' : 'docs/line\n' + '\u001b\u202e' + '.md';
  const payload = `Résumé: ${marker}\n`;
  const { root } = fixture(t, {
    '.gitignore': 'ignored/\n',
    '.agent/rules/demo.md': payload,
    '.agent/workflows/repokeel.md': payload,
    '.agent/workflows/examples/data.json': payload,
    'AGENTS.md': payload,
    'packages/demo/AGENTS.override.md': payload,
    'packages/demo/GEMINI.md': payload,
    '.claude/rules/demo.md': payload,
    '.cursor/rules/demo.mdc': payload,
    '.github/copilot-instructions.md': payload,
    '.github/instructions/demo.instructions.md': payload,
    'packages/demo/SKILL.md': payload,
    'packages/demo/references/nested/table.csv': payload,
    'references/ordinary.md': payload,
    'fixtures/good-repo/AGENTS.md': payload,
    'fixtures/good-repo/.agent/rules/demo.md': payload,
    'docs/architecture.rst': payload,
    'llms-full.txt': payload,
    'ignored/selected.md': payload,
    'ignored/AGENTS.md': payload,
    'src/index.js': payload,
    [unusualName]: payload
  });
  git(root, 'add', 'AGENTS.md');
  git(root, 'add', '-f', 'ignored/selected.md');
  const before = git(root, 'status', '--porcelain=v1', '-z');

  const result = inventory(root);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.data.source, 'git');
  assert.equal(result.data.coverage, 'complete');
  assert.doesNotMatch(result.stdout, new RegExp(marker));
  assert.equal(result.stdout.includes(root), false);
  assert.doesNotMatch(result.stdout, /[\u001b\u202e]/);
  const files = result.data.files;
  assert.deepEqual(Object.fromEntries(files.map(f => [f.path, f.role])), {
    '.agent/rules/demo.md': 'harness-rule',
    '.agent/workflows/repokeel.md': 'harness-rule',
    '.claude/rules/demo.md': 'harness-rule',
    '.cursor/rules/demo.mdc': 'harness-rule',
    '.github/copilot-instructions.md': 'harness-rule',
    '.github/instructions/demo.instructions.md': 'harness-rule',
    'AGENTS.md': 'canonical-instruction',
    'docs/architecture.rst': 'technical-doc',
    [unusualName]: 'technical-doc',
    'fixtures/good-repo/.agent/rules/demo.md': 'harness-rule',
    'fixtures/good-repo/AGENTS.md': 'canonical-instruction',
    'ignored/selected.md': 'technical-doc',
    'llms-full.txt': 'technical-doc',
    'packages/demo/AGENTS.override.md': 'canonical-instruction',
    'packages/demo/GEMINI.md': 'harness-rule',
    'packages/demo/SKILL.md': 'skill',
    'packages/demo/references/nested/table.csv': 'skill-reference',
    'references/ordinary.md': 'technical-doc'
  });
  for (const file of files) {
    assert.equal(file.bytes, Buffer.byteLength(payload));
    assert.equal(file.fixture, file.path.startsWith('fixtures/'));
  }

  const text = run(root, 'agents', 'inventory');
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /Agent Inventory \(git, complete\)/);
  assert.doesNotMatch(text.stdout, /[\u001b\u202e]/);
  if (process.platform !== 'win32') assert.match(text.stdout, /line\\n\\u001b\\u202e/);

  const nested = inventory(root, '--path', 'packages/demo');
  assert.equal(nested.status, 0, nested.stderr);
  assert.deepEqual(nested.data.files.map(f => f.path), ['AGENTS.override.md', 'GEMINI.md', 'SKILL.md', 'references/nested/table.csv']);
  assert.equal(git(root, 'status', '--porcelain=v1', '-z'), before);
});

test('agent inventory preserves unavailable metadata without following symlinks', t => {
  const { root, sandbox } = fixture(t, {
    'alpha/SKILL.md': '',
    'beta/SKILL.md': Buffer.from([0xc3, 0x28]),
    'large/SKILL.md': Buffer.alloc(1024 * 1024 + 1),
    'missing/SKILL.md': 'tracked',
    'redirected/SKILL.md': 'tracked'
  });
  git(root, 'add', 'missing/SKILL.md', 'redirected/SKILL.md');
  fs.unlinkSync(path.join(root, 'missing/SKILL.md'));
  const external = 'external-inventory-fixture-canary';
  write(sandbox, external + '/SKILL.md', 'fixture bytes outside selection');
  fs.rmSync(path.join(root, 'redirected'), { recursive: true });
  fs.symlinkSync(path.join(sandbox, external), path.join(root, 'redirected'), 'junction');
  fs.mkdirSync(path.join(root, 'linked'));
  fs.symlinkSync(path.join(sandbox, external, 'SKILL.md'), path.join(root, 'linked/SKILL.md'), 'file');

  const result = inventory(root);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.data.coverage, 'partial');
  assert.deepEqual(result.data.files.map(f => [f.path, f.bytes]), [
    ['alpha/SKILL.md', 0], ['beta/SKILL.md', 2], ['large/SKILL.md', 1024 * 1024 + 1],
    ['linked/SKILL.md', null], ['missing/SKILL.md', null], ['redirected/SKILL.md', null]
  ]);
  assert.equal((result.stdout + result.stderr).includes(external), false);
  assert.equal(fs.readFileSync(path.join(sandbox, external, 'SKILL.md'), 'utf8'), 'fixture bytes outside selection');
});

test('agent inventory identifies the bounded filesystem fallback and Git listing errors', t => {
  const { root } = fixture(t, {
    'AGENTS.md': 'test',
    'deps/SKILL.md': 'skill',
    'deps/references/setup.md': 'reference',
    'a/b/c/d/e/f/README.md': 'included at limit',
    'a/b/c/d/e/f/g/README.md': 'beyond limit',
    'node_modules/vendor/AGENTS.md': 'excluded'
  }, false);
  const fallback = inventory(root);
  assert.equal(fallback.status, 0, fallback.stderr);
  assert.equal(fallback.stdout.includes(root), false);
  assert.equal(fallback.data.source, 'filesystem');
  assert.equal(fallback.data.coverage, 'partial');
  assert.deepEqual(fallback.data.files.map(f => f.path), [
    'AGENTS.md', 'a/b/c/d/e/f/README.md', 'deps/SKILL.md', 'deps/references/setup.md'
  ]);

  write(root, '.git', 'gitdir: missing-fixture-directory\n');
  const brokenWorktree = inventory(root);
  assert.equal(brokenWorktree.status, 1, brokenWorktree.stderr);
  assert.deepEqual(brokenWorktree.data, { source: 'unknown', coverage: 'unobserved', files: [] });
  fs.unlinkSync(path.join(root, '.git'));

  git(root, 'init', '-q', '-b', 'main');
  write(root, '.git/index', 'unreadable fixture index');
  const unknown = inventory(root);
  assert.equal(unknown.status, 1, unknown.stderr);
  assert.equal(unknown.stderr, '');
  assert.deepEqual(unknown.data, { source: 'unknown', coverage: 'unobserved', files: [] });
  const check = run(root, 'agents', 'check', '--strict', '--json');
  assert.equal(check.status, 1, check.stderr);
  assert.ok(JSON.parse(check.stdout).findings.some(f => f.id === 'AGENTS_INVENTORY_INCOMPLETE'));
});
