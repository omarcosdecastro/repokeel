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
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PR_NEXT_FIELDS } from '../../lifecycle/src/pr-next.js';

const bin = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const scripts = new URL('../../repokeel/scripts/', import.meta.url);
const { base } = JSON.parse(fs.readFileSync(new URL('../../repokeel/test/fixtures/pr-next-cases.json', import.meta.url), 'utf8'));
const MAX_INPUT_BYTES = 2 * 1024 * 1024;
const OVERSIZED_COUNT = '9007199254740992';

function workbench(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-pr-next-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const target = path.join(dir, 'target');
  const skill = path.join(dir, 'skill');
  fs.mkdirSync(target);
  fs.mkdirSync(skill);
  fs.writeFileSync(path.join(target, 'pr-next-policy.json'), '{}');
  for (const file of ['pr_next_step.py', 'pr-next-policy.json']) {
    fs.copyFileSync(new URL(file, scripts), path.join(skill, file));
  }
  const cli = (args, env = process.env) => spawnSync(process.execPath, [bin, 'pr', 'next', '--json', ...args], {
    cwd: target, env, encoding: 'utf8', timeout: 5000
  });
  const python = (file, args = [], input) => spawnSync('python3', ['-B', path.join(skill, 'pr_next_step.py'), file, ...args], {
    cwd: target, encoding: 'utf8', input, timeout: 5000
  });
  const write = (name, bytes) => fs.writeFileSync(path.join(target, name), bytes);
  return { target, cli, python, write };
}

function readDecision(result, status) {
  assert.equal(result.status, status, result.error?.message || result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function badInput(result, message) {
  assert.equal(result.status, 2, result.error?.message || result.stderr);
  assert.equal(result.stdout, '');
  if (message) assert.match(result.stderr, message);
}

test('pr next CLI uses the installed table and preserves decision exit codes', (t) => {
  const { target, cli, write } = workbench(t);
  const cases = [
    [base, 'pr-ready', 0],
    [{ state: 'OPEN' }, 'snapshot-incomplete', 0],
    [{ ...base, mergeStateStatus: 'BLOCKED' }, 'branch-blocked', 0],
    [{ state: 'OPEN', mergeable: 'CONFLICTING' }, 'merge-conflict', 1],
    [{ state: 'MERGED' }, 'pr-terminal', 0]
  ];
  for (const [snapshot, ruleId, code] of cases) {
    write('pr.json', JSON.stringify(snapshot));
    assert.equal(readDecision(cli(['--input', 'pr.json']), code).ruleId, ruleId);
  }
  assert.deepEqual(fs.readdirSync(target).sort(), ['pr-next-policy.json', 'pr.json']);
  assert.equal(fs.readFileSync(path.join(target, 'pr-next-policy.json'), 'utf8'), '{}');
});

test('pr next CLI rejects unreadable JSON, invalid UTF-8, unsafe counts and oversized files', (t) => {
  const { target, cli, write } = workbench(t);
  write('blank.json', '');
  write('bad.json', 'This text should stay in the input file.');
  write('list.json', '[]');
  write('no-state.json', '{}');
  write('bad-utf8.json', Buffer.concat([Buffer.from('{"state":"OPEN","note":"'), Buffer.from([255]), Buffer.from('"}')]));
  write('large.json', Buffer.alloc(MAX_INPUT_BYTES + 1, 32));
  write('pr.json', JSON.stringify(base));

  for (const name of ['blank.json', 'list.json', 'no-state.json', 'bad-utf8.json']) badInput(cli(['--input', name]));
  const invalid = cli(['--input', 'bad.json']);
  badInput(invalid, /invalid PR JSON/);
  assert.doesNotMatch(invalid.stderr, /This text should stay/);
  badInput(cli(['--input', 'large.json']), /exceeds 2097152 bytes/);
  for (const flag of ['--cap', '--pushes']) badInput(cli(['--input', 'pr.json', flag, OVERSIZED_COUNT]), /safe integer/);
  badInput(cli(['--input', 'pr.json', '--cap=-1']), /safe integer/);

  if (process.platform !== 'win32') {
    assert.equal(spawnSync('mkfifo', [path.join(target, 'pr.pipe')]).status, 0);
    badInput(cli(['--input', 'pr.pipe']), /expected a regular file/);
  }
});

test('pr next CLI rejects missing and blank operands before reading the snapshot', (t) => {
  const { cli } = workbench(t);
  for (const flag of ['--input', '--pr', '--repo', '--path', '--me', '--bot', '--cap', '--pushes']) {
    const error = new RegExp(`${flag} requires a non-blank value`);
    for (const invalid of [[flag], [`${flag}=`], [flag, ' \t']]) {
      badInput(cli(['--input', 'missing.json', ...invalid]), error);
    }
  }
  badInput(cli(['--input', 'missing.json', '--pushes=', '--pushes', '0']), /--pushes requires a non-blank value/);
});

test('pr next CLI applies explicit option values, accepts zero pushes, and prints help without input', (t) => {
  const { target, cli } = workbench(t);
  const snapshot = {
    ...base,
    mergeable: 'CONFLICTING',
    comments: [
      { author: { login: 'reviewer' }, createdAt: '2026-11-28T09:00:00Z', body: 'Please recheck' },
      { author: { login: 'actual-author' }, createdAt: '2026-11-28T11:00:00Z', body: 'Check the auth flow' },
      { author: { login: 'our-app' }, createdAt: '2026-11-28T12:00:00Z', body: 'Check the auth flow' }
    ]
  };
  const alternate = path.dirname(target);
  fs.writeFileSync(path.join(alternate, 'pr.json'), JSON.stringify(snapshot));
  const args = ['--path', alternate, '--input=pr.json', '--me', 'actual-author', '--bot', 'our-app', '--cap', '1'];
  assert.equal(readDecision(cli(args), 1).ruleId, 'push-cap-conflict');
  badInput(cli([...args, '--pushes']), /--pushes requires a non-blank value/);
  assert.equal(readDecision(cli([...args, '--pushes', '0']), 1).ruleId, 'merge-conflict');

  const help = cli(['--help']);
  assert.equal(help.status, 0, help.stderr);
  assert.equal(help.stderr, '');
  assert.match(help.stdout, /Next Options/);
});

test('pr next live mode calls gh view once with prompts disabled', { skip: process.platform === 'win32' }, (t) => {
  const { target, cli } = workbench(t);
  const expected = ['pr', 'view', '41', '--json', PR_NEXT_FIELDS, '-R', 'example/repo'];
  fs.writeFileSync(path.join(target, 'gh'), `#!/usr/bin/env node
require('node:fs').writeFileSync('gh-called', '', { flag: 'wx' });
if (process.env.GH_PROMPT_DISABLED !== "1" || JSON.stringify(process.argv.slice(2)) !== ${JSON.stringify(JSON.stringify(expected))}) {
  process.exit(1);
}
process.stdout.write('{"state":"OPEN"}');
`, { mode: 0o700 });
  const env = {
    ...process.env, PATH: [target, path.dirname(process.execPath), process.env.PATH].join(path.delimiter)
  };
  const args = ['--pr', '41', '--repo', 'example/repo'];
  badInput(cli([...args, '--cap', OVERSIZED_COUNT], env), /safe integer/);
  badInput(cli([...args, '--input'], env), /--input requires a non-blank value/);
  badInput(cli(['--pr', '41', '--repo='], env), /--repo requires a non-blank value/);
  assert.ok(!fs.existsSync(path.join(target, 'gh-called')));
  assert.equal(readDecision(cli(args, env), 0).ruleId, 'snapshot-incomplete');
  assert.ok(fs.existsSync(path.join(target, 'gh-called')));
});

test('pr next gives both runners the same scope guidance for mixed review feedback', (t) => {
  const havePython = spawnSync('python3', ['--version'], { encoding: 'utf8' });
  if (havePython.error?.code === 'ENOENT') return t.skip('Python 3 is unavailable');
  assert.equal(havePython.status, 0, havePython.stderr);
  const { cli, python, write } = workbench(t);
  const snapshot = {
    ...base,
    reviews: [
      { author: { login: 'alice' }, submittedAt: '2026-11-28T11:00:00Z', state: 'CHANGES_REQUESTED',
        body: 'This change breaks an existing caller.' },
      { author: { login: 'build-service', is_bot: true }, submittedAt: '2026-11-28T12:00:00Z', state: 'COMMENTED',
        body: 'Optional: rename a pre-existing helper in another package.' }
    ]
  };
  write('pr.json', JSON.stringify(snapshot));
  const decideBoth = (options = []) => {
    const result = readDecision(cli(['--input', 'pr.json', ...options]), 1);
    assert.deepEqual(readDecision(python('pr.json', options), 1), result);
    return result;
  };

  const { action, ruleId, reasons } = decideBoth();
  assert.equal(action, 'address-comments');
  assert.equal(ruleId, 'feedback-open');
  assert.equal(reasons.length, 2);
  assert.equal(reasons[0], '1 human and 1 bot review event(s) after the last push');
  assert.match(reasons[1], /agreed scope and base.*smallest fix.*unrelated findings separately.*ask the owner/);

  assert.deepEqual(decideBoth(['--pushes', '3']), {
    action: 'ask-human', ruleId: 'push-cap-feedback',
    reasons: ['3 pushes since the last human event and address-comments is still open (cap 3)']
  });
  snapshot.reviews[0].body = 'This change needs a design decision.';
  write('pr.json', JSON.stringify(snapshot));
  assert.deepEqual(decideBoth(), {
    action: 'escalate', ruleId: 'sensitive-feedback',
    reasons: ['a reviewer raised design. Ask the author before patching.']
  });
});

test('copied Python fallback agrees with the native CLI and bounds file and stdin input', (t) => {
  const havePython = spawnSync('python3', ['--version'], { encoding: 'utf8' });
  if (havePython.error?.code === 'ENOENT') return t.skip('Python 3 is unavailable');
  assert.equal(havePython.status, 0, havePython.stderr);
  const { target, cli, python, write } = workbench(t);
  for (const [snapshot, ruleId, status] of [
    [{ ...base, isDraft: true, mergeStateStatus: 'DRAFT', reviewDecision: 'REVIEW_REQUIRED' }, 'draft-ready', 0],
    [{ ...base, mergeStateStatus: 'UNKNOWN' }, 'merge-state-unknown', 0],
    [{ ...base, mergeStateStatus: 'BEHIND', reviewDecision: 'REVIEW_REQUIRED' }, 'branch-behind', 1],
    [{ state: 'OPEN', mergeable: 'CONFLICTING' }, 'merge-conflict', 1]
  ]) {
    const input = JSON.stringify(snapshot);
    write('pr.json', input);
    const native = readDecision(cli(['--input', 'pr.json']), status);
    assert.equal(native.ruleId, ruleId);
    assert.deepEqual(readDecision(python('pr.json'), status), native);
    assert.deepEqual(readDecision(python('-', [], input), status), native);
  }
  const optionInput = JSON.stringify({
    ...base,
    comments: ['acting-user', 'custom-app', 'other-app'].map((login) => ({
      author: { login }, createdAt: '2026-11-28T11:00:00Z', body: 'Please revise'
    }))
  });
  write('pr.json', optionInput);
  const options = ['--me', 'acting-user', '--bot', 'custom-app', '--bot', 'other-app'];
  assert.equal(readDecision(python('pr.json'), 1).ruleId, 'feedback-open');
  assert.equal(readDecision(python('pr.json', options), 0).ruleId, 'pr-ready');
  assert.equal(readDecision(python('-', options, optionInput), 0).ruleId, 'pr-ready');
  for (const flag of ['--me', '--bot']) {
    const error = new RegExp(`argument ${flag}: expected a non-blank value`);
    for (const invalid of [[`${flag}=`], [flag, ''], [flag, ' \t'], [`${flag}=`, flag, 'example']]) {
      badInput(python('pr.json', invalid), error);
      badInput(python('-', invalid, optionInput), error);
    }
  }
  const prefix = Buffer.from('{"state":"OPEN"}');
  const full = Buffer.alloc(MAX_INPUT_BYTES, 32);
  prefix.copy(full);
  write('max.json', full);
  assert.deepEqual(readDecision(python('-', [], full), 0), readDecision(cli(['--input', 'max.json']), 0));
  const large = Buffer.concat([full, Buffer.from(' ')]);
  write('large.json', large);
  badInput(python('large.json'), /exceeds 2097152 bytes/);
  badInput(python('-', [], large), /exceeds 2097152 bytes/);
  badInput(python('-', [], ''));
  badInput(python('-', [], '{"state":NaN}'));
  badInput(python('-', [], Buffer.from([255])));
  for (const flag of ['--cap', '--pushes']) badInput(python('pr.json', [flag, OVERSIZED_COUNT]), /safe integer/);
  if (process.platform !== 'win32') {
    assert.equal(spawnSync('mkfifo', [path.join(target, 'pr.pipe')]).status, 0);
    badInput(python('pr.pipe'), /expected a regular file/);
  }
});
