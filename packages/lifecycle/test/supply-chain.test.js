/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scanText, scanSupplyChain, scanPnpmVersionConflict } from '../src/supply-chain.js';
import { getCIWorkflow, getRepoKeelAuditWorkflow, getAgentApprovalWorkflow } from '../src/workflows.js';

const ids = (rel, text) => scanText(rel, text).map((f) => f.id);
const SHA = 'a'.repeat(40);

test('actions: tags and branches flagged, full SHA and local actions pass', () => {
  const wf = '.github/workflows/ci.yml';
  assert.deepEqual(ids(wf, 'steps:\n  - uses: actions/checkout@v4\n'), ['SC_ACTION_UNPINNED']);
  assert.deepEqual(ids(wf, '  - uses: "org/a/sub@main"\n'), ['SC_ACTION_UNPINNED']);
  assert.deepEqual(ids(wf, '  - uses: org/a\n'), ['SC_ACTION_UNPINNED'], 'no ref at all');
  assert.deepEqual(ids(wf, `  - uses: actions/checkout@${SHA} # v4.4.0\n`), []);
  for (const ref of ['AB'.repeat(20), 'aB'.repeat(20)]) {
    assert.deepEqual(ids(wf, `  - uses: org/action@${ref}\n`), []);
  }
  for (const ref of ['A'.repeat(39), 'A'.repeat(41), 'G'.repeat(40)]) {
    assert.deepEqual(ids(wf, `  - uses: org/action@${ref}\n`), ['SC_ACTION_UNPINNED']);
  }
  assert.deepEqual(ids(wf, '  - uses: ./.github/actions/setup\n'), []);
  assert.deepEqual(ids(wf, '  - uses: docker://alpine:3.20\n'), ['SC_ACTION_UNPINNED']);
  assert.deepEqual(ids(wf, `  - uses: docker://alpine@sha256:${'b'.repeat(64)}\n`), []);
  assert.deepEqual(ids(wf, '  # - uses: actions/checkout@v4\n'), [], 'commented out');
  assert.deepEqual(ids('docs/ci.md', 'uses: actions/checkout@v4'), [], 'docs are not workflows');
  assert.deepEqual(ids('.github/actions/x/action.yml', '    - uses: actions/cache@v4\n'), ['SC_ACTION_UNPINNED']);
});

test('every workflow RepoKeel generates is pinned to a commit SHA', () => {
  const all = [getCIWorkflow('node'), getCIWorkflow('node', true), getCIWorkflow('python'), getCIWorkflow('go'),
    getCIWorkflow('rust'), getRepoKeelAuditWorkflow(), getAgentApprovalWorkflow()];
  for (const wf of all) assert.deepEqual(ids('.github/workflows/x.yml', wf), []);
});

test('pipe to shell, mutable raw URLs and unpinned npx', () => {
  assert.deepEqual(ids('README.md', 'curl -fsSL https://x.sh/install | bash'), ['SC_PIPE_TO_SHELL']);
  assert.deepEqual(ids('install.sh', 'wget -qO- https://x | sudo sh'), ['SC_PIPE_TO_SHELL']);
  assert.deepEqual(ids('README.md', 'iwr https://x/i.ps1 | iex'), ['SC_PIPE_TO_SHELL']);
  assert.deepEqual(ids('README.md', 'curl -o i.sh https://x && less i.sh'), []);
  assert.deepEqual(ids('setup.sh', 'curl -O https://raw.githubusercontent.com/o/r/main/i.sh'), ['SC_REMOTE_REF_MUTABLE']);
  assert.deepEqual(ids('setup.sh', `curl -O https://raw.githubusercontent.com/o/r/${SHA}/i.sh`), []);
  assert.deepEqual(ids('README.md', '![logo](https://raw.githubusercontent.com/o/r/main/logo.png)'), [], 'an image is not code');
  assert.deepEqual(ids('README.md', 'Run `npx create-thing my-app`.'), ['SC_NPX_UNPINNED']);
  assert.deepEqual(ids('README.md', 'Run `npx @scope/tool@1.2.3 init`.'), []);
  assert.deepEqual(ids('README.md', '```bash\nnpx tool@latest\n```'), ['SC_NPX_UNPINNED']);
  assert.deepEqual(ids('README.md', 'The npx installer pulls skills.'), [], 'prose is not a command');
});

test('PowerShell downloads distinguish execution from saving a pinned file', () => {
  const raw = 'https://raw.githubusercontent.com/o/r';
  for (const command of ['IrM', 'Invoke-RestMethod', 'IWR', 'Invoke-WebRequest']) {
    const pinned = `${command} ${raw}/${SHA}/bootstrap`;
    assert.deepEqual(ids('setup.ps1', `${pinned} | iEx`), ['SC_PIPE_TO_SHELL']);
    assert.deepEqual(ids('setup.ps1', `${pinned} -OutFile local.ps1`), []);
    assert.deepEqual(ids('setup.ps1', `${command} ${raw}/main/bootstrap`), ['SC_REMOTE_REF_MUTABLE']);
  }
  assert.deepEqual(ids('README.md', `${raw}/main/module.psm1`), ['SC_REMOTE_REF_MUTABLE']);
  assert.deepEqual(ids('setup.ps1', 'irm | iex'), []);
});

test('scanSupplyChain checks PowerShell scripts and modules', () => {
  const files = ['setup.ps1', 'module.PSM1'];
  const readText = (rel) => files.includes(rel) ? 'iNvOkE-ReStMeThOd https://example.invalid/setup | Invoke-Expression' : null;
  const { findings } = scanSupplyChain('.', { files, readText });
  assert.deepEqual(findings.map(f => [f.id, f.evidencePath]), files.map(file => ['SC_PIPE_TO_SHELL', file]));
});

test('scanSupplyChain walks files, skips node_modules and symlinks, handles blank input', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-supply-'));
  fs.mkdirSync(path.join(dir, '.github/workflows'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'node_modules/x'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.github/workflows/ci.yml'), 'jobs:\n  t:\n    steps:\n      - uses: actions/checkout@v4\n');
  fs.writeFileSync(path.join(dir, 'node_modules/x/README.md'), 'curl x | sh');
  fs.writeFileSync(path.join(dir, 'empty.md'), '');
  fs.symlinkSync('/etc', path.join(dir, 'etc-link'));
  const r = scanSupplyChain(dir);
  assert.deepEqual(r.findings.map((f) => `${f.id}:${f.evidencePath}:${f.line}`), ['SC_ACTION_UNPINNED:.github/workflows/ci.yml:4']);
  assert.equal(r.truncated, false);
  assert.deepEqual(scanText('x.md', ''), []);
  assert.deepEqual(scanSupplyChain(path.join(dir, 'missing')).findings, []);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('pnpm version set in the action and in packageManager: the first-run CI failure of this repo', () => {
  const wf = '.github/workflows/ci.yml';
  const step = (extra) => `jobs:\n  t:\n    steps:\n      - uses: pnpm/action-setup@${SHA} # v4.3.0\n${extra}      - uses: actions/setup-node@${SHA}\n        with:\n          node-version: 22\n`;
  const withVersion = step('        with:\n          version: 10\n');
  const hit = scanPnpmVersionConflict(wf, withVersion, 'pnpm@10.33.0');
  assert.deepEqual(hit.map((f) => `${f.id}:${f.severity}:${f.line}`), ['SC_PNPM_VERSION_DUP:error:6']);
  assert.equal(scanPnpmVersionConflict(wf, step('        with:\n          version: "10.33.0"\n'), 'pnpm@10.33.0')[0].severity, 'warning', 'equal today, drifts later');
  assert.deepEqual(scanPnpmVersionConflict(wf, step(''), 'pnpm@10.33.0'), [], 'no input: the action reads package.json');
  assert.deepEqual(scanPnpmVersionConflict(wf, withVersion, undefined), [], 'no packageManager: the input is required');
  assert.deepEqual(scanPnpmVersionConflict(wf, withVersion, 'pnpm@'), [], 'lockfile guess is not a pin');
  assert.deepEqual(scanPnpmVersionConflict(wf, withVersion, 'yarn@4.1.0'), []);
  assert.deepEqual(scanPnpmVersionConflict(wf, step('        with:\n          version: 10\n          package_json_file: web/package.json\n'), 'pnpm@10.33.0'), [], 'another package.json');
  assert.deepEqual(scanPnpmVersionConflict(wf, step('        with:\n          node-version: 22\n'), 'pnpm@10.33.0'), [], 'node-version of the next step is not counted');
  const laterStep = `      - uses: pnpm/action-setup@${SHA}\n      - uses: other/tool@${SHA}\n        with:\n          version: 3\n`;
  assert.deepEqual(scanPnpmVersionConflict(wf, laterStep, 'pnpm@10.33.0'), [], 'a later step owns its own version input');
  assert.deepEqual(scanPnpmVersionConflict(wf, '', 'pnpm@10.33.0'), []);
  assert.deepEqual(scanPnpmVersionConflict(wf, 'x'.repeat(200000), 'pnpm@10.33.0'), []);
  for (const root of [true, false]) assert.deepEqual(scanPnpmVersionConflict(wf, getCIWorkflow('node', root, { packageManager: 'pnpm@10.33.0' }), 'pnpm@10.33.0'), []);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-pnpm-'));
  fs.mkdirSync(path.join(dir, '.github/workflows'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.github/workflows/ci.yml'), withVersion);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ packageManager: 'pnpm@10.33.0' }));
  assert.deepEqual(scanSupplyChain(dir).findings.map((f) => f.id), ['SC_PNPM_VERSION_DUP']);
  fs.writeFileSync(path.join(dir, 'package.json'), '{not json');
  assert.deepEqual(scanSupplyChain(dir).findings, [], 'malformed package.json is not a pin');
  fs.rmSync(dir, { recursive: true, force: true });
});
