/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { findBrokenRelativeLinks } from '../src/relative-links.js';

const cli = fileURLToPath(new URL('../../cli/bin/repokeel.js', import.meta.url));

async function project(t, files, options = []) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'repokeel-preview-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const [name, body] of Object.entries(files)) {
    const dest = path.join(root, name);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, body);
  }
  const run = (...args) => execFileSync(process.execPath, [cli, 'apply', ...args, ...options], { cwd: root, encoding: 'utf8' });
  const output = run('--preview');
  const read = (name) => fs.readFile(path.join(root, name), 'utf8');
  const preview = (name) => read(path.join('.repokeel/preview', name));
  return { root, run, output, read, preview, readme: await preview('README.md'), agents: await preview('AGENTS.md') };
}

test('empty seed preview reports missing evidence and links only available files', async (t) => {
  const p = await project(t, {}, ['--preset', 'seed']);
  assert.doesNotMatch(p.readme, /npm|TODO|Node\.js|CONTRIBUTING|releases?|Star the Repository|\]\(LICENSE\)/i);
  assert.doesNotMatch(p.agents, /TODO|## Layout|## Rules|npm/);
  assert.match(p.agents, /No .*command/i);
  assert.match(p.output, /description/i);
  assert.match(p.output, /quick start/i);
  assert.doesNotMatch(await p.preview('assets/hero.svg'), /zero-overhead bootstrap/i);
  await assert.rejects(p.read('README.md'), { code: 'ENOENT' });
});

test('npm workspace preview selects repository scripts and preserves authored files on write', async (t) => {
  const manifest = { name: 'sample', description: 'Compare two maps.', workspaces: ['modules/*'], packageManager: 'npm@10.9.0',
    scripts: { test: 'node --test', dev: 'node dev.js', deploy: 'custom-command' } };
  const p = await project(t, { 'package.json': JSON.stringify(manifest), 'README.md': '# My original\n',
    'LICENSE.txt': 'Apache License\nVersion 2.0\n', 'AGENTS.md': 'Use npm ci on the test runner.\n',
    '.github/copilot-instructions.md': 'Keep this guidance.\n', 'docs/README.md': '# Guide\n' });
  assert.match(p.readme, /Compare two maps/);
  assert.match(p.readme, /npm (?:test|run dev)/);
  assert.match(p.readme, /\]\(LICENSE\.txt\)/);
  assert.match(p.readme, /\]\(docs\/(?:README\.md)?\)/);
  assert.doesNotMatch(p.readme, /pnpm|deploy|npm install sample|TODO|Star the Repository|Actively maintained/);
  assert.doesNotMatch(p.agents, /TODO|deploy|## Layout/);
  assert.match(p.readme, /\]\(CONTRIBUTING.md\)/);
  p.run('--write');
  assert.equal(await p.read('AGENTS.md'), 'Use npm ci on the test runner.\n');
  assert.equal(await p.read('.github/copilot-instructions.md'), 'Keep this guidance.\n');
  await assert.rejects(p.read('LICENSE'), { code: 'ENOENT' });
  const [backup] = await fs.readdir(path.join(p.root, '.repokeel/backup'));
  assert.equal(await p.read(path.join('.repokeel/backup', backup, 'README.md')), '# My original\n');
});

test('Makefile target takes priority over generic tool commands and explicit license matches plan', async (t) => {
  const p = await project(t, { 'Cargo.toml': '[package]\nname="seed"\n', Makefile: 'check:\n\t@true\n' }, ['--license', 'MIT']);
  assert.match(p.readme, /make check/);
  assert.match(p.agents, /make check/);
  assert.match(p.readme, /\[.*MIT.*\]\(LICENSE\)/);
  assert.match(await p.preview('LICENSE'), /^MIT License/);
  assert.doesNotMatch(p.readme, /npm|Node\.js|v0\.x|TODO/);
});

test('unknown, malformed and oversized metadata cannot invent a package command or break preview', async (t) => {
  for (const manifest of ['{', JSON.stringify({ name: {}, description: [], scripts: { test: {} } }),
    JSON.stringify({ name: ' '.repeat(10000), description: ' ', scripts: { test: ' '.repeat(10000) } })]) {
    const p = await project(t, { 'package.json': manifest }, ['--preset', 'seed']);
    assert.doesNotMatch(p.readme + p.agents, /npm (test|install)|\[object Object\]|undefined|TODO/);
  }
});

test('native Go preview follows its module, original license and contribution guide', async (t) => {
  const p = await project(t, { 'go.mod': 'module example.com/sample\n\ngo 1.22\n', COPYING: 'Project-specific terms.\n',
    '.github/CONTRIBUTING.md': 'Run checks offline.\n' });
  assert.match(p.readme, /go test \.\/\.\.\./);
  assert.match(p.agents, /From `go\.mod`/);
  assert.match(p.agents, /\]\(\.github\/CONTRIBUTING\.md\)/);
  assert.match(p.readme, /\]\(\.github\/CONTRIBUTING\.md\)/);
  assert.match(p.readme, /\[license file\]\(COPYING\)/);
  assert.equal(await p.preview('COPYING'), 'Project-specific terms.\n');
  await assert.rejects(p.preview('CONTRIBUTING.md'), { code: 'ENOENT' });
  assert.doesNotMatch(p.readme + p.agents, /npm|pnpm|Node\.js|test(s)? pass(ed|ing)/i);
});

test('Python fresh-checkout preview installs declared dependencies and the src package before pytest', async t => {
  const p = await project(t, {
    'requirements-dev.txt': 'pytest>=7\n',
    'requirements.txt': 'packaging>=20\n',
    'pyproject.toml': '[build-system]\nrequires=["setuptools"]\nbuild-backend="setuptools.build_meta"\n[project]\nname="demo"\nversion="1.0"\n',
    'src/demo/__init__.py': 'answer = 42\n',
    'tests/test_demo.py': 'from demo import answer\n\ndef test_answer():\n    assert answer == 42\n'
  });
  for (const doc of [p.readme, p.agents, await p.preview('CONTRIBUTING.md')]) {
    assert.ok(doc.includes('Windows PowerShell') && doc.includes('Activate.ps1'));
    assert.match(doc, /python3 -m venv \.venv\n\. \.venv\/bin\/activate\npython -m pip install -r requirements\.txt -r requirements-dev\.txt -e \. pytest\npython -m pytest\n/);
    assert.doesNotMatch(doc, /tests? pass(?:ed|ing)/i);
  }
  const config = '[build-system]\n# No backend configured.\n[tool.ruff]\nline-length=88\n';
  const scripts = await project(t, { 'requirements-dev.txt': 'pytest\n', 'pyproject.toml': config });
  assert.match(scripts.readme, /pip install -r requirements-dev\.txt pytest\npython -m pytest/);
  assert.doesNotMatch(scripts.readme + scripts.agents, /install[^\n]*-e \./);
  const unknown = await project(t, { 'pyproject.toml': config, 'tests/test_demo.py': 'pass\n' });
  assert.doesNotMatch(unknown.readme + unknown.agents, /pip install|python -m pytest/);
});

test('preview links observed features and explains the selected command without copying shell bodies', async t => {
  const p = await project(t, {
    'package.json': JSON.stringify({ name: 'maps', scripts: {
      test: 'node --test', build: 'node secret-build-body.js', deploy: 'custom-command'
    } }),
    'src/index.js': '', 'tests/maps.js': '', 'examples/demo.js': '', 'docs/usage.md': '',
    'docs/](javascript:bad).md': '', '.github/workflows/check.yml': ''
  });
  const { readme } = p;
  assert.match(readme, /\[Highlights\]\(#highlights\).*\[Quick Start\]\(#quick-start\).*\[How it works\]\(#how-it-works\).*\[Documentation\]\(#documentation\)/);
  assert.match(readme, /## Highlights\n\n- .*\]\(examples\/\)/);
  assert.match(readme, /\]\(docs\/usage.md\)/);
  assert.match(readme, /npm run build/);
  assert.match(readme, /## How it works\n\n1\. .*\]\(package\.json\).*\n2\. .*\]\(src\/\).*\n3\. .*\]\(tests\/\)/);
  assert.equal(readme.match(/npm test/g)?.length, 1);
  assert.equal(readme.match(/assets\/architecture\.svg/g)?.length, 1);
  assert.doesNotMatch(readme, /## Architecture|secret-build-body|deploy|custom-command|javascript:bad|tests pass/i);
  assert.equal(p.run('--preview').includes('Error:'), false);
  assert.equal(await p.preview('README.md'), readme);
  p.run('--write');
  assert.equal(await p.read('README.md'), readme);
  const unchecked = [];
  assert.deepEqual(await findBrokenRelativeLinks(readme, p.root, link => unchecked.push(link)), []);
  assert.deepEqual(unchecked, []);
});

test('preview avoids empty navigation, fabricated flows and unsafe metadata', async t => {
  const empty = await project(t, { 'package.json': '{', 'docs/](javascript:bad).md': '' }, ['--preset', 'seed']);
  assert.doesNotMatch(empty.readme, /## Highlights|## How it works|\]\(#|javascript:/);
  const p = await project(t, {
    'package.json': JSON.stringify({ name: 'sample', description: 'x'.repeat(10000), scripts: { test: 'node --test' } }),
    'src/demo.js': '', 'packages/](javascript:bad)/package.json': '{}',
    'docs/getting-started.md': '', 'docs/test.md': ''
  });
  assert.match(p.readme, /## How it works/);
  assert.doesNotMatch(p.readme, /javascript:|x{1000}/);
});

test('preview follows Makefile priority and keeps the Go module path grounded', async t => {
  const p = await project(t, {
    Makefile: 'check:\n\t@true\n', 'go.mod': 'module example.org/maps\n',
    'cmd/main.go': '', 'internal/check.go': '', 'examples/sample.go': ''
  });
  assert.match(p.readme, /## How it works\n\n1\. .*check.*\]\(Makefile\)/);
  assert.match(p.readme, /\]\(internal\/\)/);
  assert.doesNotMatch(p.readme, /package\.json|npm|tests pass/i);
});

test('uv.lock alone cannot select uv or suppress a requirements-based pytest setup', async t => {
  const orphan = await project(t, { 'uv.lock': '' });
  for (const text of [orphan.readme, orphan.agents]) assert.doesNotMatch(text, /uv sync|uv run|## Quick Start/);
  const p = await project(t, { 'uv.lock': '', 'requirements-dev.txt': 'pytest>=7\n', 'tests/test_demo.py': '' });
  for (const text of [p.readme, p.agents, await p.preview('CONTRIBUTING.md')]) {
    assert.match(text, /python -m pip install -r requirements-dev\.txt pytest\npython -m pytest/);
    assert.doesNotMatch(text, /uv sync|uv run/);
  }
  const workflow = await p.preview('.github/workflows/ci.yml');
  assert.match(workflow, /python -m pip install -r requirements-dev\.txt/);
  assert.match(workflow, /python -m pytest/);
  assert.doesNotMatch(workflow, /setup-uv|uv run/);
  const uv = await project(t, { 'pyproject.toml': '[project]\nname="maps"\n', 'uv.lock': '', 'pytest.ini': '[pytest]\n' });
  assert.match(uv.readme, /uv sync\nuv run pytest/);
});
