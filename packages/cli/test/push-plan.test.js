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
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const URL_A = 'https://github.com/fixture-owner/publication-demo.git';
const URL_B = 'https://github.com/second-owner/other-destination.git';
const REF = 'refs/heads/synthetic-publication';
const ENV = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
Object.assign(ENV, {
  GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: os.devNull,
  GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
  GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
  GIT_ALLOW_PROTOCOL: '', GIT_TERMINAL_PROMPT: '0'
});

function fixture(t, objectFormat = 'sha1') {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-push-plan-')));
  t.after(() => fs.rmSync(root, { force: true, recursive: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, env: ENV, encoding: 'utf8' }).trimEnd();
  git('init', '-q', '--template=', `--object-format=${objectFormat}`, '-b', 'fixture');
  fs.writeFileSync(path.join(root, 'fixture.txt'), 'local test fixture\n');
  git('add', 'fixture.txt');
  git('commit', '-qm', 'test fixture');
  git('remote', 'add', 'origin', URL_A);
  return { root, oid: git('rev-parse', 'HEAD'), git };
}

function plan(repo, overrides = {}) {
  const { root, oid, remote, url, ref } = {
    root: repo.root, oid: repo.oid, remote: 'origin', url: URL_A, ref: REF, ...overrides
  };
  return {
    options: ['--path', root, '--remote', remote, '--expect-url', url,
      '--expect-commit', oid, '--expect-ref', ref, '--json'],
    argv: ['git', '-C', root, 'push', '--no-follow-tags', '--recurse-submodules=no', '--',
      remote, `${oid}^{commit}:${ref}`]
  };
}

function run({ options, argv }, env = {}, baseEnv = ENV) {
  return spawnSync(process.execPath, [BIN, 'share', 'push-check', ...options, '--', ...argv], {
    env: { ...baseEnv, ...env }, encoding: 'utf8', timeout: 20000
  });
}

function verdict(result, status, reason) {
  assert.ifError(result.error);
  assert.equal(result.stderr, '');
  assert.equal(result.status, { match: 0, blocked: 1, inconclusive: 2 }[status], result.stdout);
  const receipt = JSON.parse(result.stdout);
  assert.deepEqual(Object.keys(receipt), [
    'format', 'status', 'reason', ...(status === 'match' ? ['planSha256'] : [])
  ]);
  assert.equal(receipt.format, 'repokeel-push-plan-v1');
  assert.equal(receipt.status, status);
  assert.equal(receipt.reason, reason);
  if (status === 'match') assert.match(receipt.planSha256, /^[a-f0-9]{64}$/);
  return receipt;
}

test('push-check matches only the literal plan and emits a stable digest without write effects', t => {
  const repo = fixture(t);
  const expected = plan(repo);
  const hooksDir = path.join(repo.root, '.git', 'hooks');
  const trace = path.join(repo.root, 'git-read-trace');
  const hookMarker = path.join(repo.root, 'push-hook-ran');
  const globalConfig = path.join(repo.root, 'fixture.config');
  fs.mkdirSync(hooksDir, { recursive: true });
  fs.writeFileSync(path.join(hooksDir, 'pre-push'), '#!/bin/sh\n: >push-hook-ran\n', { mode: 0o755 });
  fs.writeFileSync(globalConfig, `[trace2]\n\teventTarget = "${trace.replaceAll('\\', '\\\\')}"\n`);
  const before = repo.git('show-ref', '--head');
  const config = fs.readFileSync(path.join(repo.root, '.git', 'config'));

  const { planSha256 } = verdict(run(expected, {
    GIT_TRACE: trace, GIT_TRACE2_PERF: trace, GIT_CONFIG_GLOBAL: globalConfig
  }), 'match', 'plan-matched');
  assert.equal(planSha256, createHash('sha256').update(JSON.stringify([URL_A, expected.argv])).digest('hex'));
  verdict(run(expected, {
    git_trace: trace, git_trace2_perf: trace, git_curl_verbose: '1'
  }), 'match', 'plan-matched');
  const text = run({ ...expected, options: expected.options.filter(arg => arg !== '--json') });
  assert.equal(text.status, 0);
  assert.equal(text.stderr, '');
  assert.equal(text.stdout, `Push plan status = match\nReason = plan-matched\nPlan SHA-256 = ${planSha256}\n`);
  assert.equal(repo.git('show-ref', '--head'), before);
  assert.deepEqual(fs.readFileSync(path.join(repo.root, '.git', 'config')), config);
  assert.equal(fs.existsSync(trace), false);
  assert.equal(fs.existsSync(hookMarker), false);
});

test('push-check stops before Git when Node child process diagnostics are enabled', t => {
  const expected = plan(fixture(t));
  const marker = 'synthetic-private-env-marker';
  for (const mode of ['child_process', 'child_*']) {
    const result = run(expected, { PATH: '', NODE_DEBUG: mode, REPOKEEL_FIXTURE_MARKER: marker }, {});
    verdict(result, 'inconclusive', 'child-process-debug-enabled');
    assert.equal(result.stdout.includes(marker), false);
  }
});

test('push-check checks the effective push URL and rejects extra destinations and raw differences', t => {
  const repo = fixture(t);
  const expected = plan(repo);
  const original = verdict(run(expected), 'match', 'plan-matched');
  repo.git('config', 'remote.origin.pushurl', URL_B);
  assert.equal(repo.git('remote', 'get-url', 'origin'), URL_A);
  verdict(run(expected), 'blocked', 'push-url-mismatch');
  const different = verdict(run(plan(repo, { url: URL_B })), 'match', 'plan-matched');
  assert.notEqual(different.planSha256, original.planSha256);
  repo.git('config', '--add', 'remote.origin.pushurl', URL_B);
  verdict(run(plan(repo, { url: URL_B })), 'blocked', 'push-url-mismatch');
  repo.git('config', '--unset-all', 'remote.origin.pushurl');
  repo.git('config', 'remote.origin.pushurl', URL_A + '\n');
  verdict(run(expected), 'blocked', 'push-url-mismatch');
  repo.git('remote', 'remove', 'origin');
  verdict(run(expected), 'inconclusive', 'push-url-unavailable');
});

test('push-check preserves Git URL rewrites and explicitly included configuration', t => {
  const repo = fixture(t);
  const expected = plan(repo);
  const config = path.join(repo.root, 'include.config');
  fs.writeFileSync(config, `[url "${URL_B}"]\n\tpushInsteadOf = ${URL_A}\n`);
  repo.git('config', 'include.path', config);
  assert.equal(repo.git('remote', 'get-url', 'origin'), URL_A);
  verdict(run(expected), 'blocked', 'push-url-mismatch');
  verdict(run(plan(repo, { url: URL_B })), 'match', 'plan-matched');
  repo.git('config', 'remote.origin.pushurl', URL_A);
  verdict(run(expected), 'match', 'plan-matched');
  verdict(run(expected, {
    GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: `url.${URL_B}.insteadOf`, GIT_CONFIG_VALUE_0: URL_A
  }), 'blocked', 'push-url-mismatch');
});

test('push-check blocks configuration that changes the checked push behavior', t => {
  const repo = fixture(t);
  const expected = plan(repo);
  for (const [key, value] of [
    ['remote.origin.mirror', 'yes'], ['remote.origin.vcs', 'fixture-helper'],
    ['remote.origin.receivepack', 'fixture-receive-pack'], ['push.pushoption', 'fixture-option'],
    ['push.negotiate', 'true'], ['push.gpgsign', 'if-asked'],
    ['core.alternateRefsCommand', 'fixture-command'], ['remotes.ORIGIN', 'origin other']
  ]) {
    repo.git('config', key, value);
    verdict(run(expected), 'blocked', 'push-config-unsupported');
    repo.git('config', '--unset-all', key);
  }
  repo.git('config', 'remote.other.mirror', 'true');
  repo.git('config', 'remotes.unselected', 'origin other');
  repo.git('config', 'remote.origin.mirror', 'false');
  repo.git('config', 'push.negotiate', 'no');
  repo.git('config', 'push.gpgsign', 'false');
  repo.git('config', 'push.followTags', 'true');
  repo.git('config', 'push.recurseSubmodules', 'on-demand');
  verdict(run(expected), 'match', 'plan-matched');
  verdict(run(expected, { GIT_DIR: path.join(repo.root, '.git') }), 'blocked', 'environment-override');
  verdict(run(expected, { GIT_OBJECT_DIRECTORY: 'different-objects' }), 'blocked', 'environment-override');
  verdict(run(expected, { GIT_CONFIG: os.devNull }), 'blocked', 'environment-override');
});

test('push-check rejects changed argv including forced and additional branch updates', t => {
  const repo = fixture(t);
  const expected = plan(repo);
  for (const [index, replacement] of [
    [0, 'other-git'], [2, '.'], [3, 'fetch'], [4, '--force'], [5, '--recurse-submodules=on-demand'],
    [6, '--all'], [7, 'unknown-remote'], [8, `+${expected.argv[8]}`], [8, `HEAD:${REF}`]
  ]) {
    const argv = expected.argv.slice();
    argv[index] = replacement;
    verdict(run({ ...expected, argv }), 'blocked', 'argv-mismatch');
  }
  for (const argv of [
    [...expected.argv, `${repo.oid}^{commit}:refs/heads/additional`],
    [...expected.argv.slice(0, 4), '--force', ...expected.argv.slice(4)],
    expected.argv.slice(0, -1)
  ]) {
    verdict(run({ ...expected, argv }), 'blocked', 'invalid-arguments');
  }
});

test('push-check parses closed, unique options and redacts malformed, blank and oversized input', t => {
  const repo = fixture(t);
  const expected = plan(repo);
  for (const options of [
    ['--json'], [...expected.options, '--json'], [...expected.options, '--path=' + repo.root],
    [...expected.options, '--unknown-fixture-value'], [...expected.options, 'extra-fixture-argument'],
    ['--path', 'x'.repeat(9000), ...expected.options.slice(2)],
    ['--path', '--remote', 'origin', ...expected.options.slice(4)]
  ]) {
    verdict(run({ ...expected, options }), 'blocked', 'invalid-arguments');
  }
  for (const [overrides, reason] of [
    [{ root: '' }, 'invalid-path'], [{ remote: '' }, 'invalid-remote'],
    [{ remote: 'credential-like:value' }, 'invalid-remote'],
    [{ url: '' }, 'invalid-url'], [{ url: 'https://fixture:word@github.com/owner/repo' }, 'invalid-url'],
    [{ url: 'https://github.com/owner/..' }, 'invalid-url'], [{ url: URL_A + '\n' }, 'invalid-url'],
    [{ oid: repo.oid.slice(0, 12) }, 'invalid-commit'], [{ oid: '' }, 'invalid-commit'],
    [{ ref: '' }, 'invalid-ref'], [{ ref: 'refs/tags/fixture-tag' }, 'invalid-ref'],
    [{ ref: 'refs/heads/invalid..fixture' }, 'invalid-ref'], [{ ref: 'refs/heads/' + 'x'.repeat(1500) }, 'invalid-ref']
  ]) {
    verdict(run(plan(repo, overrides)), 'blocked', reason);
  }
  const missingSeparator = spawnSync(process.execPath, [BIN, 'share', 'push-check', ...expected.options], {
    env: ENV, encoding: 'utf8'
  });
  verdict(missingSeparator, 'blocked', 'invalid-arguments');
  const help = spawnSync(process.execPath, [BIN, 'share', 'push-check', '--help'], {
    env: { ...ENV, PATH: '' }, encoding: 'utf8'
  });
  assert.equal(help.status, 0);
  assert.equal(help.stderr, '');
  assert.match(help.stdout, /^Usage: repokeel share push-check /);
});

test('push-check needs a canonical worktree root and a complete commit of its object format', t => {
  const repo = fixture(t);
  const expected = plan(repo);
  const subdir = path.join(repo.root, 'subdir');
  fs.mkdirSync(subdir);
  verdict(run(plan(repo, { root: subdir })), 'blocked', 'worktree-root-required');
  verdict(run(plan(repo, { root: repo.root + path.sep })), 'blocked', 'noncanonical-path');
  verdict(run(plan(repo, { root: path.join(repo.root, 'missing') })), 'inconclusive', 'worktree-unavailable');
  verdict(run(expected, { PATH: '' }), 'inconclusive', 'worktree-unavailable');
  verdict(run(plan(repo, { oid: 'a'.repeat(64) })), 'blocked', 'object-format-mismatch');
  verdict(run(plan(repo, { oid: 'a'.repeat(40) })), 'inconclusive', 'commit-unavailable');
  verdict(run(plan(repo, { oid: repo.git('rev-parse', 'HEAD^{tree}') })), 'blocked', 'expected-commit-required');

  const shallow = path.join(repo.root, '.git', 'shallow');
  fs.writeFileSync(shallow, repo.oid + '\n');
  verdict(run(expected), 'inconclusive', 'shallow-history');
  fs.unlinkSync(shallow);
  const graft = path.join(repo.root, '.git', 'info', 'grafts');
  fs.mkdirSync(path.dirname(graft), { recursive: true });
  fs.writeFileSync(graft, repo.oid + '\n');
  verdict(run(expected), 'inconclusive', 'grafted-history');
  fs.unlinkSync(graft);
  repo.git('update-ref', 'refs/replace/' + repo.oid, repo.oid);
  verdict(run(expected), 'inconclusive', 'replacement-history');
  repo.git('update-ref', '-d', 'refs/replace/' + repo.oid);
  verdict(run(expected), 'match', 'plan-matched');

  const blobOid = repo.git('rev-parse', 'HEAD:fixture.txt');
  fs.unlinkSync(path.join(repo.root, '.git', 'objects', blobOid.slice(0, 2), blobOid.slice(2)));
  verdict(run(expected), 'inconclusive', 'reachable-objects-unavailable');
});

test('push-check supports Git SHA-256 object format when the installed Git does', t => {
  const repo = fixture(t, 'sha256');
  verdict(run(plan(repo)), 'match', 'plan-matched');
  verdict(run(plan(repo, { oid: 'a'.repeat(40) })), 'blocked', 'object-format-mismatch');
});
