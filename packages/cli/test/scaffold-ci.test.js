// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { detectProject } from '@repokeel/core/detector';
import { planRepository } from '@repokeel/core/planner';

const workflow = '.github/workflows/ci.yml';
const bin = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));

async function fixture(t, files) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'repokeel-scaffold-ci-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await writeFile(path.join(root, name), content);
  }
  return root;
}

for (const [name, files, expected, excluded] of [
  ['npm workspace', { 'package.json': JSON.stringify({ workspaces: ['apps/*'], scripts: { check: 'tsc --noEmit' } }), 'package-lock.json': '{}' }, ['npm ci', 'npm run check'], ['pnpm', 'npm test']],
  ['pnpm package', { 'package.json': JSON.stringify({ packageManager: 'pnpm@10.33.0', scripts: { test: 'node --test' } }), 'pnpm-lock.yaml': '' }, ['pnpm install --frozen-lockfile', 'pnpm test'], ['npm ci', 'version: 10']],
  ['single pnpm lock with an older format', { 'package.json': '{"scripts":{"test":"node --test"}}', 'pnpm-lock.yaml': "lockfileVersion: '6.0'\n" + ' '.repeat(270000) }, ['version: 8', 'pnpm install --frozen-lockfile', 'pnpm test'], ['version: 10']],
  ['unrecognized pnpm lock', { 'package.json': '{"scripts":{"test":"node --test"}}', 'pnpm-lock.yaml': 'lockfileVersion: 99' }, [], []],
  ['npm without a lock', { 'package.json': '{"scripts":{"lint":"eslint ."}}' }, ['npm install', 'npm run lint'], ['npm ci', 'npm test']],
  ['Yarn classic', { 'package.json': '{"packageManager":"yarn@1.22.22","scripts":{"lint":"eslint ."}}', 'yarn.lock': '' }, ['corepack yarn install --frozen-lockfile', 'corepack yarn lint'], ['npm test', 'pnpm']],
  ['Yarn modern', { 'package.json': '{"packageManager":"yarn@4.3.1","scripts":{"build":"tsc"}}', 'yarn.lock': '', 'foo.lock': '' }, ['corepack yarn install --immutable', 'corepack yarn build'], ['npm test']],
  ['Bun package', { 'package.json': '{"packageManager":"bun@1.2.0","scripts":{"test":"bun test"}}', 'bun.lock': '' }, ['bun-version-file: package.json', 'bun install --frozen-lockfile', 'bun run test'], ['npm test']],
  ['declared Node version', { 'package.json': '{"engines":{"node":">=24"},"scripts":{"test":"node --test"}}' }, ['node-version-file: package.json'], ['node-version: 22']],
  ['Go module', { 'go.mod': 'module example.org/hello\n\ngo 1.22\n' }, ['go-version-file: go.mod', 'go test'], ['setup-node', 'npm']],
  ['Rust crate', { 'Cargo.toml': '[package]\nname="sample"\nversion="0.1.0"\n' }, ['cargo test'], ['setup-node', 'npm']],
  ['pytest project', { 'pyproject.toml': '', 'pytest.ini': '[pytest]\n', 'requirements.txt': 'pytest\n' }, ['python -m pip install -r requirements.txt', 'python -m pytest'], ['setup-node']],
  ['pytest from pyproject', { 'pyproject.toml': '[project]\nname="demo"\nversion="1"\nrequires-python=">=3.11,<3.13"\n[tool.pytest.ini_options]\n' }, ['python-version-file: pyproject.toml', 'python -m pip install -e .', 'python -m pytest'], ['setup-node']],
  ['pytest from requirements', { 'requirements-dev.txt': 'pytest>=7\n' }, ['python -m pip install -r requirements-dev.txt', 'python -m pytest'], ['setup-node']],
  ['uv project', { 'pyproject.toml': '', 'uv.lock': '', 'pytest.ini': '[pytest]\n' }, ['uv run --locked pytest'], ['pip install pytest']],
  ['bare project', {}, [], []],
  ['docs with no check', { 'docs/guide.md': '# Guide' }, [], []],
  ['invalid manifest', { 'package.json': '{' }, [], []],
  ['blank script', { 'package.json': '{"scripts":{"test":"  "}}' }, [], []],
  ['empty verification', { 'package.json': '{"scripts":{"test":"echo ok","check":"exit 0","verify":"true"}}' }, [], []],
  ['malformed manager', { 'package.json': JSON.stringify({ packageManager: 'npm@invalid\ncommand', scripts: { test: 'node --test' } }) }, [], []],
  ['conflicting package locks', { 'package.json': '{"scripts":{"test":"node --test"}}', 'yarn.lock': '', 'package-lock.json': '{}' }, [], []],
  ['malformed manager object', { 'package.json': '{"scripts":{"test":"node --test"},"packageManager":{}}' }, [], []],
  ['oversized blank script', { 'package.json': JSON.stringify({ scripts: { test: ' '.repeat(100000) } }) }, [], []],
  ['unknown Python tests', { 'pyproject.toml': '[project]\nname="demo"\n', 'tests/test_item.py': '' }, [], []]
]) {
  test('scaffold CI: ' + name, async (t) => {
    const root = await fixture(t, files);
    const plan = planRepository(await detectProject(root));
    const ci = plan.files.find((f) => f.relativePath === workflow);
    if (!expected.length) {
      assert.equal(ci, undefined);
      assert.ok(plan.warnings.some((w) => /CI/.test(w) && /check|test/i.test(w)));
      return;
    }
    assert.ok(ci);
    for (const value of expected) assert.ok(ci.content.includes(value), value);
    for (const value of excluded) assert.ok(!ci.content.includes(value), value);
    assert.doesNotMatch(ci.content, /branches: \[main\]/);
  });
}

test('CLI plan and apply --preview agree on commands and preserve existing files', async (t) => {
  const root = await fixture(t, { 'go.mod': 'module example.org/cli\n\ngo 1.22\n', 'SECURITY.md': 'Keep this private contact.\n' });
  const run = (...args) => execFileSync(process.execPath, [bin, ...args, '--path', root], { encoding: 'utf8' });
  assert.ok(run('plan').includes(workflow));
  run('apply', '--preview');
  const preview = path.join(root, '.repokeel/preview');
  const ci = await readFile(path.join(preview, workflow), 'utf8');
  const guide = await readFile(path.join(preview, 'CONTRIBUTING.md'), 'utf8');
  assert.match(ci, /go test/);
  assert.match(guide, /go test/);
  assert.doesNotMatch(guide, /npm|repokeel audit|Conventional Commits|from `main`/);
  assert.equal(await readFile(path.join(root, 'SECURITY.md'), 'utf8'), 'Keep this private contact.\n');
  await assert.rejects(readFile(path.join(root, workflow)), { code: 'ENOENT' });
});

test('private contacts, ownership, support and discussion links use only supplied facts', async (t) => {
  const files = {
    '.git/config': '[remote "origin"]\n\turl = git@github.com:example/sample.git\n',
    'README.md': '# Sample\n'
  };
  const root = await fixture(t, files);
  const evidence = await detectProject(root);
  const filesFor = (options) => Object.fromEntries(planRepository(evidence, { stage: 'governed', ...options }).files.map((f) => [f.relativePath, f.content]));
  const a = filesFor();
  assert.doesNotMatch(a['SECURITY.md'], /https:\/\/github.com/);
  assert.match(a['SECURITY.md'], /If the repository/);
  assert.doesNotMatch(a['SECURITY.md'], /@|48 hours|Supported Versions/);
  assert.doesNotMatch(a['CODE_OF_CONDUCT.md'], /@|Contributor Covenant/);
  assert.doesNotMatch(a['SUPPORT.md'], /Discussions|\]\(docs\/\)|Commercial/);
  assert.doesNotMatch(a['CODEOWNERS'], /^\*/m);
  assert.doesNotMatch(a['MAINTAINERS.md'] + a['ADOPTERS.md'] + a['CHANGELOG.md'], /Project Lead|Example Org|@maintainer|Semantic Versioning/);
  assert.equal(a['.github/ISSUE_TEMPLATE/config.yml'], 'blank_issues_enabled: false\n');
  const confirmed = filesFor({ repoUrl: 'https://github.com/example/sample' });
  assert.match(confirmed['SECURITY.md'], /https:\/\/github.com\/example\/sample\/security/);
  const b = filesFor({ securityEmail: 'security@sample.org', conductEmail: 'conduct@sample.org', ownerHandle: 'example/owners', discussionsUrl: 'https://github.com/example/sample/discussions' });
  assert.match(b['SECURITY.md'], /security@sample\.org/);
  assert.match(b['CODE_OF_CONDUCT.md'], /conduct@sample\.org/);
  assert.doesNotMatch(b['CODE_OF_CONDUCT.md'], /security@sample/);
  assert.match(b['CODEOWNERS'], /^\* @example\/owners$/m);
  assert.match(b['.github/ISSUE_TEMPLATE/config.yml'], /url: https:\/\/github.com\/example\/sample\/discussions\n/);
  const c = filesFor({ securityEmail: '\n', conductEmail: 'too long'.repeat(1000), discussionsUrl: 'https://evilgithub.com/example/sample/discussions' });
  assert.equal(c['SECURITY.md'], a['SECURITY.md']);
  assert.equal(c['CODE_OF_CONDUCT.md'], a['CODE_OF_CONDUCT.md']);
  assert.equal(c['.github/ISSUE_TEMPLATE/config.yml'], a['.github/ISSUE_TEMPLATE/config.yml']);
});

test('existing CI and contributing text stay under maintainer control', async (t) => {
  const root = await fixture(t, {
    'go.mod': 'module example.org/cli\n\ngo 1.22\n',
    '.github/workflows/check.yml': 'name: Keep this workflow\n',
    '.github/CONTRIBUTING.md': 'Keep this guide.\n'
  });
  const plan = planRepository(await detectProject(root), { stage: 'governed' });
  assert.ok(!plan.files.some((f) => f.relativePath === workflow || f.relativePath === 'CONTRIBUTING.md'));
  assert.match(plan.files.find((f) => f.relativePath === 'CONTRIBUTOR_LADDER.md').content, /\]\(\.github\/CONTRIBUTING\.md\)/);
});

test('placeholder test scripts do not produce proof, and a real check after echo remains available', async (t) => {
  const root = await fixture(t, { 'package.json': '{"scripts":{"test":"echo pending && exit 0","lint":"echo lint && eslint ."}}' });
  const evidence = await detectProject(root);
  const plan = planRepository(evidence);
  assert.equal(evidence.hasTests, false);
  assert.doesNotMatch(plan.files.find((f) => f.relativePath === 'AGENTS.md').content, /npm test/);
  assert.match(plan.files.find((f) => f.relativePath === workflow).content, /npm run lint/);
});
