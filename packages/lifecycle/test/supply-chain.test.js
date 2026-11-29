/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scanText, scanSupplyChain } from '../src/supply-chain.js';
import { getCIWorkflow, getRepoKeelAuditWorkflow, getAgentApprovalWorkflow } from '../src/workflows.js';

const ids = (rel, text) => scanText(rel, text).map((f) => f.id);
const SHA = 'a'.repeat(40);

test('actions: tags and branches flagged, full SHA and local actions pass', () => {
  const wf = '.github/workflows/ci.yml';
  assert.deepEqual(ids(wf, 'steps:\n  - uses: actions/checkout@v4\n'), ['SC_ACTION_UNPINNED']);
  assert.deepEqual(ids(wf, '  - uses: "org/a/sub@main"\n'), ['SC_ACTION_UNPINNED']);
  assert.deepEqual(ids(wf, '  - uses: org/a\n'), ['SC_ACTION_UNPINNED'], 'no ref at all');
  assert.deepEqual(ids(wf, `  - uses: actions/checkout@${SHA} # v4.4.0\n`), []);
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
