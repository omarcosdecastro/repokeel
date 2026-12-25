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
import { inspectBindings } from '../../lifecycle/src/review-bindings.js';

const standalone = fileURLToPath(new URL('../../../bin/security-review.mjs', import.meta.url));
const cli = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const flowPath = '.github/workflows/private-token.yml';
const actionPath = 'nested/private-token/action.yaml';
const pinned = 'a'.repeat(40);
const zero = { introduced: 0, persisting: 0, removed: 0 };

function fixture(t, format = 'sha1') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-security-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
    '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=' + os.devNull, ...args], { cwd: root, encoding: 'utf8' }).trim();
  git('init', '-q', '--object-format=' + format);
  function write(file, content) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  }
  function commit() {
    git('add', '-A');
    git('commit', '-qm', 'Fixture', '--allow-empty');
    return git('rev-parse', 'HEAD');
  }
  function run(base, head, flags = [], binary = standalone, env = process.env) {
    return spawnSync(process.execPath, [binary, ...(binary === cli ? ['security', 'review'] : []),
      '--path', root, '--base', base, '--head', head, '--json', ...flags], { encoding: 'utf8', env });
  }
  return { root, git, write, commit, run };
}

function workflow(refs, permission = 'read-all') {
  return ['on: push', 'permissions: ' + permission, 'jobs:', '  audit:', '    permissions: write-all',
    '    runs-on: ubuntu-latest', '    steps:', ...refs.map(ref => '      - uses: ' + ref)].join('\n');
}

test('both CLIs compare committed content by file, rule, value and multiplicity without reading working-tree inputs', t => {
  const { write, commit, run } = fixture(t);
  write(flowPath, workflow(['a/b@v1','a/b@v1','c/d@v2','missing/in-head@v1']));
  write(actionPath, 'runs:\n  using: composite\n  steps:\n    - uses: cross/file@v1');
  const base = commit();
  write(flowPath, workflow(['a/b@v1','c/d@v3','cross/file@v1','x/y@' + pinned, 'docker://image@sha256:' + '0'.repeat(64)], 'write-all'));
  write(actionPath, 'runs:\n  using: composite\n  steps:\n    - uses: docker://image:v1');
  const head = commit();
  write(flowPath, 'private-token\0broken');
  for (const binary of [standalone, cli]) {
    const result = run(base, head, ['--strict'], binary);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.equal(result.stderr, '');
    assert.doesNotMatch(result.stdout, /private-token|missing\/in-head|image:v1/);
    assert.deepEqual(JSON.parse(result.stdout), {
      status: 'compared', base, head, files: { base: 2, head: 2 },
      totals: { introduced: 4, persisting: 2, removed: 4 },
      rules: {
        SC_ACTION_UNPINNED: { introduced: 3, persisting: 1, removed: 4 },
        WORKFLOW_WRITE_ALL: { ...zero, introduced: 1 }, JOB_WRITE_ALL: { ...zero, persisting: 1 }
      }
    });
    assert.equal(run(base, head, [], binary).status, 0);
    assert.equal(run(head, head, ['--strict'], binary).status, 0);
  }
});

test('recognizes literal bindings only, with indentless steps, inline comments and line moves', () => {
  const flow = [
    'name: review', 'permissions:', '  "write-all" # literal', 'env:', '  permissions: write-all',
    'jobs:', '  run:', '    uses: tool/base/.github/workflows/reuse.yml@v1',
    '    permissions: {contents: read}', '  build:', '    steps:',
    '    - name: example', '      run: |-','        uses: fake/action@v1','        permissions: write-all',
    '    - "uses": "real/action@v1" # visible', '      with:', '        uses: ignored/ref@v2',
    '    - uses: org/action@' + 'AB'.repeat(20), '    - uses: org/action@' + 'aB'.repeat(20),
    '    - uses: ./local', '    - uses: docker://a@sha256:' + 'a'.repeat(64),
    "    - uses: 'org/action@" + pinned + "'", '    - uses: docker://registry/image:stable',
    '  deploy:', '    permissions: write-all', '    runs-on: linux'
  ];
  const read = source => {
    const out = [];
    inspectBindings(source, true, (id, value) => out.push([id, value]));
    return out;
  };
  const expected = [
    ['WORKFLOW_WRITE_ALL','write-all'], ['SC_ACTION_UNPINNED','tool/base/.github/workflows/reuse.yml@v1'],
    ['SC_ACTION_UNPINNED','real/action@v1'], ['SC_ACTION_UNPINNED','docker://registry/image:stable'],
    ['JOB_WRITE_ALL','deploy']
  ];
  assert.deepEqual(read(flow.join('\n')), expected);
  assert.deepEqual(read(['# move all lines','',...flow].join('\r')), expected);
});

test('unsupported tracked YAML fails closed and hides raw names, forms and content', t => {
  const { write, commit, run } = fixture(t);
  const base = commit();
  for (const input of ['', Buffer.from([0xff]), 'permissions: *private-token',
    'jobs: {build: {steps: [{uses: private-token}]}}', 'jobs:\n  build:\n    steps:\n      - uses: >\n          private-token',
    'jobs:\n  build:\n    <<: *defaults', 'permissions: write-all\npermissions: read-all']) {
    write(flowPath, input);
    const result = run(base, commit());
    assert.equal(result.status, 2);
    assert.equal(JSON.parse(result.stdout).status, 'incomplete');
    assert.doesNotMatch(result.stdout + result.stderr, /private-token/);
  }
});

test('repository input boundaries reject noncommit objects, missing revisions, unsafe options, shared stores and symlinks', t => {
  const { root, git, write, commit, run } = fixture(t);
  const base = commit();
  write('blob.txt', 'private-token');
  fs.mkdirSync(path.join(root, '.github/workflows'), { recursive: true });
  fs.symlinkSync('../../blob.txt', path.join(root, flowPath));
  const head = commit();
  const expectFailure = (result, status) => {
    assert.equal(result.status, 2);
    assert.equal(JSON.parse(result.stdout).status, status);
    assert.doesNotMatch(result.stdout + result.stderr, /private-token/);
  };
  expectFailure(run(base, head), 'incomplete');
  expectFailure(run(base, git('rev-parse','HEAD:blob.txt')), 'incomplete');
  expectFailure(run(base, '0'.repeat(40)), 'incomplete');
  for (const id of ['', 'HEAD', '--help', 'private-token'.repeat(2000)]) expectFailure(run(base, id), 'invalid');
  expectFailure(run(base, base, ['--head',base]), 'invalid');
  const external = { ...process.env, GIT_DIR: '/private-token', GIT_OBJECT_DIRECTORY: '/private-token',
    GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'format.pretty', GIT_CONFIG_VALUE_0: 'private-token' };
  assert.equal(run(base, base, [], standalone, external).status, 0);
  const objects = path.join(root, '.git/objects');
  fs.symlinkSync(root, path.join(objects,'private-token'));
  expectFailure(run(base, base), 'incomplete');
  fs.unlinkSync(path.join(objects,'private-token'));
  fs.writeFileSync(path.join(objects, 'info/alternates'), root + '\n');
  expectFailure(run(base, base), 'incomplete');
  fs.renameSync(path.join(root,'.git'),path.join(root,'actual-git'));
  fs.writeFileSync(path.join(root,'.git'), 'gitdir: actual-git\n');
  expectFailure(run(base, base), 'incomplete');
});

test('file count, per-blob size and cumulative selected bytes return incomplete instead of partial zero findings', t => {
  const { root, write, commit, run } = fixture(t);
  const base = commit();
  write(flowPath, 'x'.repeat(256 * 1024 + 1));
  const oversized = commit();
  const reason = id => {
    const result = run(base, id);
    assert.equal(result.status, 2);
    return JSON.parse(result.stdout).reason;
  };
  assert.equal(reason(oversized), 'blob_limit');
  fs.unlinkSync(path.join(root, flowPath));
  for (let i = 0; i < 17; i++) write('a' + i + '/action.yml', '#'.repeat(256 * 1024));
  assert.equal(reason(commit()), 'byte_limit');
  for (let i = 17; i < 257; i++) write('a' + i + '/action.yml', 'name: ok');
  assert.equal(reason(commit()), 'file_limit');
});

test('reads packed SHA-256 commits from a shallow-style store, ignoring target config and replacement refs', t => {
  const { root, git, write, commit, run } = fixture(t, 'sha256');
  const base = commit();
  write(flowPath, workflow(['remote/action@v1']));
  const head = commit();
  assert.equal(head.length, 64);
  git('replace', base, head);
  git('repack', '-adq');
  fs.writeFileSync(path.join(root, '.git/shallow'), base + '\n');
  git('config', 'core.pager', 'unused-fixture');
  const result = run(base, head, ['--strict']);
  assert.equal(result.status, 1, result.stdout);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.files, { base: 0, head: 1 });
  assert.equal(report.totals.introduced, 2);
  const human = spawnSync(process.execPath, [standalone, '--path',root,'--base',base,'--head',head], { encoding: 'utf8' });
  assert.equal(human.status, 0);
  assert.match(human.stdout, /SC_ACTION_UNPINNED: 1 introduced, 0 persisting, 0 no longer observed/);
  assert.doesNotMatch(human.stdout, /private-token|remote\/action/);
});

test('a pinned Claude step can replace a risky setting without changing the total', t => {
  const { write, commit, run } = fixture(t);
  const flow = (last, job = 'review') => [
    'on: pull_request', 'jobs:', '  ' + job + ':', '    runs-on: ubuntu-latest',
    '    steps:', '      - uses: anthropics/claude-code-action@' + pinned,
    '        with:', '          prompt: |', '            private-token',
    '            allowed_non_write_users: "*"','          allowed_bots: "*"',
    '          allow_fork_prs: true', '          restrict_untrusted_prs: false', '          ' + last
  ].join('\n');
  const empty = commit();
  write(flowPath, flow('show_full_output: true'));
  const base = commit();
  write(flowPath, flow("allowed_non_write_users: '*'"));
  const head = commit();
  const added = { ...zero, introduced: 1 };
  const kept = { ...zero, persisting: 1 };
  const gone = { ...zero, removed: 1 };
  for (const binary of [standalone, cli]) {
    const report = run(empty, base, [], binary);
    assert.equal(report.status, 0);
    assert.deepEqual(JSON.parse(report.stdout).totals, { ...zero, introduced: 4 });
    const diff = run(base, head, ['--strict'], binary);
    assert.equal(diff.status, 1);
    assert.doesNotMatch(report.stdout + report.stderr + diff.stdout + diff.stderr, /private-token|claude-code-action/);
    const { rules, totals } = JSON.parse(diff.stdout);
    assert.deepEqual(totals, { introduced: 1, persisting: 3, removed: 1 });
    assert.deepEqual(rules.CLAUDE_ALL_BOTS, kept);
    assert.deepEqual(rules.CLAUDE_FORK_PRS, kept);
    assert.deepEqual(rules.CLAUDE_UNRESTRICTED_PRS, kept);
    assert.deepEqual(rules.CLAUDE_FULL_OUTPUT, gone);
    assert.deepEqual(rules.CLAUDE_ALL_NON_WRITERS, added);
    assert.equal(run(head, head, ['--strict'], binary).status, 0);
  }
  write(flowPath, flow("allowed_non_write_users: '*'", 'another_job'));
  assert.deepEqual(JSON.parse(run(head, commit()).stdout).totals, { introduced: 4, persisting: 0, removed: 4 });
  write(flowPath, flow('show_full_output: ${{ vars.PRIVATE_MARKER }}'));
  const incomplete = run(head, commit());
  assert.equal(incomplete.status, 2);
  assert.deepEqual(JSON.parse(incomplete.stdout), { status: 'incomplete', reason: 'unsupported_yaml' });
  assert.doesNotMatch(incomplete.stdout + incomplete.stderr, /PRIVATE_MARKER|private-token/);
});
