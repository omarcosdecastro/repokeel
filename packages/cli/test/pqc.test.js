// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { applyPlan } from '@repokeel/core';

const cli = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
function setup(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pqc-fixture-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  assert.equal(spawnSync('git', ['init', '-q', root]).status, 0);
  function run(...args) {
    const result = spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8', timeout: 12000 });
    assert.ifError(result.error);
    return result;
  }
  return { root, run };
}

for (const [file, directive, groups, wanted] of [
  ['nginx/groups.conf', 'ssl_ecdh_curve', 'X25519:P-256;', 'X25519MLKEM768:'],
  ['sshd_config.d/40-kex.conf', 'KexAlgorithms', 'curve25519-sha256', 'mlkem768x25519-sha256,']
]) {
  test('preview, apply and restore ' + file, t => {
    const { root, run } = setup(t);
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target));
    const before = '# INTERNAL_MARKER\r\n  ' + directive + ' ' + groups + ' # INTERNAL_MARKER\r\n';
    fs.writeFileSync(target, before, { mode: 0o640 });
    const args = ['pqc', 'migrate', '--file', file, '--json'];
    const preview = run(...args);
    assert.equal(preview.status, 0, preview.stderr);
    const plan = JSON.parse(preview.stdout);
    assert.equal(plan.status, 'planned');
    assert.doesNotMatch(preview.stdout, /INTERNAL_MARKER/);
    assert.equal(fs.readFileSync(target, 'utf8'), before);
    assert.ok(!fs.existsSync(path.join(root, '.repokeel')));
    const write = [...args, '--write', '--expect-sha256', plan.sha256];
    fs.appendFileSync(target, '# edited after preview\n');
    assert.equal(run(...write).status, 2);
    assert.match(fs.readFileSync(target, 'utf8'), /edited after preview/);
    fs.writeFileSync(target, before);
    const applied = run(...write);
    assert.equal(applied.status, 0, applied.stderr);
    const result = JSON.parse(applied.stdout);
    assert.equal(result.status, 'applied');
    assert.equal(fs.readFileSync(target, 'utf8'), before.replace(groups, wanted + groups));
    assert.equal(JSON.parse(run(...args).stdout).status, 'already-configured');
    assert.equal(run('pqc', 'check', '--strict').status, 0);
    const backup = path.join(root, result.backup);
    assert.equal(fs.readFileSync(backup, 'utf8'), before);
    fs.copyFileSync(backup, target);
    assert.equal(run('pqc', 'check', '--strict').status, 1);
  });
}

test('migration rejects ambiguous inputs and preserves unreviewed files', async t => {
  const { root, run } = setup(t);
  const target = path.join(root, 'sshd_config');
  const args = ['pqc', 'migrate', '--file', 'sshd_config', '--json'];
  for (const config of ['', 'KexAlgorithms +curve25519-sha256', 'KexAlgorithms unknown',
    'Match User example\n  KexAlgorithms curve25519-sha256', 'KexAlgorithms curve25519-sha256\nPort 22']) {
    fs.writeFileSync(target, config);
    const result = run(...args);
    assert.equal(result.status, 1);
    assert.equal(JSON.parse(result.stdout).status, 'manual-review');
    assert.equal(fs.readFileSync(target, 'utf8'), config);
  }
  fs.writeFileSync(target, Buffer.alloc(128 * 1024 + 1, 32));
  assert.equal(run(...args).status, 2);
  fs.writeFileSync(target, Buffer.from([0xff]));
  assert.equal(run(...args).status, 2);
  fs.unlinkSync(target);
  fs.symlinkSync('other.conf', target);
  fs.writeFileSync(path.join(root, 'other.conf'), 'KexAlgorithms curve25519-sha256');
  for (const extra of [[], ['--write'], ['--write', '--expect-sha256', 'bad']]) assert.equal(run(...args, ...extra).status, 2);
  assert.equal(run('pqc', 'migrate', '--file', '../sshd_config').status, 2);
  fs.unlinkSync(target);
  fs.writeFileSync(target, 'edited');
  await assert.rejects(applyPlan({ files: [{
    action: 'update', relativePath: 'sshd_config', content: 'replacement', expectedSha256: '0'.repeat(64)
  }] }, { rootDir: root, write: true }), /changed/);
  assert.equal(fs.readFileSync(target, 'utf8'), 'edited');
});

test('scaffold routes crypto changes to the plan and preserves the selected app preset', t => {
  const { root, run } = setup(t);
  assert.match(run('init', '--preset', 'app').stdout, /apply --preset app --stage public --preview/);
  assert.equal(run('apply', '--preset', 'app', '--preview').status, 0);
  assert.match(fs.readFileSync(path.join(root, '.repokeel/preview/AGENTS.md'), 'utf8'), /docs\/pqc-migration\.md/);
});

test('explicit targets scaffold usable config and keep maintainer edits on a second apply', t => {
  for (const [name, file, hybrid] of [
    ['nginx', 'deploy/nginx/repokeel-groups.conf', 'X25519MLKEM768'],
    ['openssh', 'deploy/sshd_config.d/40-repokeel-kex.conf', 'mlkem768x25519-sha256']
  ]) {
    const { root, run } = setup(t);
    const args = ['--preset', 'app', '--pqc-target', name];
    assert.equal(run('apply', ...args, '--preview').status, 0);
    assert.ok(!fs.existsSync(path.join(root, file)));
    assert.match(fs.readFileSync(path.join(root, '.repokeel/preview', file), 'utf8'), new RegExp(hybrid));
    assert.equal(run('apply', ...args, '--write').status, 0);
    const target = path.join(root, file);
    assert.equal(JSON.parse(run('pqc', 'migrate', '--file', file, '--json').stdout).status, 'already-configured');
    const generated = fs.readFileSync(target, 'utf8');
    if (name === 'openssh') assert.match(generated, /KexAlgorithms \^mlkem768x25519-sha256,sntrup761x25519-sha512@openssh\.com/);
    const text = name === 'openssh' ? 'KexAlgorithms curve25519-sha256\n' : generated.replace(hybrid + ':', '');
    fs.writeFileSync(target, text);
    assert.equal(run('apply', ...args, '--write').status, 0);
    assert.equal(fs.readFileSync(target, 'utf8'), text);
    const plan = JSON.parse(run('pqc', 'migrate', '--file', file, '--json').stdout);
    assert.equal(run('pqc', 'migrate', '--file', file, '--write', '--expect-sha256', plan.sha256).status, 0);
    assert.equal(run('apply', '--pqc-target', 'unrecognized', '--write').status, 2);
  }
});

test('legacy SSH remains reviewable alongside hybrid support', t => {
  const { root, run } = setup(t);
  fs.writeFileSync(path.join(root, 'sshd_config'), 'KexAlgorithms mlkem768x25519-sha256,diffie-hellman-group1-sha1\n');
  const result = run('pqc', 'check', '--json', '--strict');
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).status, 'review-needed');
});

test('priorities ranks supplied observations, retains unknowns, and never invents extra assets', t => {
  const { root, run } = setup(t);
  const file = path.join(root, 'assessment.json');
  const args = ['pqc', 'prioritize', '--file', 'assessment.json'];
  const asset = { id: 'edge', surface: 'domain', role: 'key-exchange', crypto: 'classical', basis: 'live-tested',
    exposure: 'internet', lifetime: 'long', data: 'tax', owner: 'team', support: 'supported', vendorUpdate: 'none' };
  const cert = { ...asset, id: 'cert', role: 'signature', data: 'software' };
  const others = Array.from({ length: 6 }, (_, i) => ({ id: 'asset-' + i, surface: 'cloud' }));
  fs.writeFileSync(file, JSON.stringify({ version: 1, assets: [
    ...others, cert, asset, { id: 'router', surface: 'firmware', support: 'ended', exposure: 'internet', vendorUpdate: 'required' }
  ] }));
  const result = run(...args, '--json');
  assert.equal(result.status, 0);
  const report = JSON.parse(result.stdout);
  assert.equal(report.assets.length, 9);
  assert.deepEqual(report.thisWeek.map(a => a.id), ['router', 'edge', 'cert', 'asset-0', 'asset-1']);
  assert.match(report.thisWeek[2].action, /verifier/);
  assert.deepEqual(report.vendorUpdates, ['router']);
  assert.ok(report.needsChecking.includes('asset-5'));
  assert.match(run(...args).stdout, /\| edge \| domain \| key-exchange/);
  fs.writeFileSync(file, JSON.stringify({ version: 1, assets: [cert] }));
  assert.equal(JSON.parse(run(...args, '--json').stdout).thisWeek.length, 1);
  fs.writeFileSync(file, JSON.stringify({ version: 1, assets: [] }));
  assert.equal(run(...args).status, 1);
  for (const value of ['', '{', 'x'.repeat(65537), JSON.stringify({ version: 1, assets: [asset, asset] }),
    JSON.stringify({ version: 1, assets: [{ ...asset, secret: 'PRIVATE_CANARY' }] }),
    JSON.stringify({ version: 1, assets: [{ id: 'edge', surface: 'https://invalid.example' }] })]) {
    fs.writeFileSync(file, value);
    const invalid = run(...args);
    assert.equal(invalid.status, 2);
    assert.doesNotMatch(invalid.stderr + invalid.stdout, /PRIVATE_CANARY|invalid\.example/);
  }
});

test('NGINX migration prefers the standard hybrid and preserves the original fallback policy', t => {
  const { root, run } = setup(t);
  for (const [input, output] of [
    ['X25519:X25519MLKEM768', 'X25519MLKEM768:X25519'],
    ['X25519Kyber768Draft00', 'X25519MLKEM768'],
    ['X25519Kyber768Draft00:X25519', 'X25519MLKEM768:X25519']
  ]) {
    fs.writeFileSync(path.join(root, 'nginx.conf'), 'ssl_ecdh_curve ' + input + ';\n');
    assert.equal(run('pqc', 'check', '--strict').status, 1);
    const r = run('pqc', 'migrate', '--file', 'nginx.conf', '--json');
    assert.equal(JSON.parse(r.stdout).after, output);
  }
});
