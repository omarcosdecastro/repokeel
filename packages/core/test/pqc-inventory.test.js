// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inspectPqc } from '../src/pqc-inventory.js';

function tree(t, files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-pqc-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return root;
}

test('explicit TLS and SSH lists retain distinct algorithms and source locations', t => {
  const root = tree(t, {
    'nginx.conf': '# ssl_ecdh_curve X448;\n  ssl_ecdh_curve X25519MLKEM768:X25519;',
    'openssl.cnf': 'Groups = *SecP384r1MLKEM1024/MLKEM768:X25519Kyber768Draft00',
    'sshd_config': 'KexAlgorithms +mlkem768x25519-sha256,curve25519-sha256\nKexAlgorithms -diffie-hellman-group14-sha256,curve25519-sha256',
  });
  const { findings, status, coverage } = inspectPqc(root);
  assert.equal(status, 'review-needed');
  assert.equal(coverage.partial, true);
  assert.equal(coverage.skipped.unresolved, 2);
  assert.equal(coverage.filesScanned, 3);
  assert.deepEqual(findings.map(f => [f.path, f.line, f.kind, f.algorithm, f.classification]), [
    ['nginx.conf', 2, 'tls-group', 'X25519MLKEM768', 'hybrid'],
    ['nginx.conf', 2, 'tls-group', 'X25519', 'classical'],
    ['openssl.cnf', 1, 'tls-group', 'SecP384r1MLKEM1024', 'hybrid'],
    ['openssl.cnf', 1, 'tls-group', 'MLKEM768', 'post-quantum'],
    ['openssl.cnf', 1, 'tls-group', 'X25519Kyber768Draft00', 'legacy-draft'],
    ['sshd_config', 1, 'ssh-kex', 'mlkem768x25519-sha256', 'hybrid'],
    ['sshd_config', 1, 'ssh-kex', 'curve25519-sha256', 'classical'],
  ]);
});

test('selected key generation and signing call shapes give line evidence without literal payloads', t => {
  const root = tree(t, {
    'worker.mjs': "/* generateKeyPairSync('rsa') */\nconst sample = \"generateKeyPairSync('rsa')\";\ncrypto.generateKeyPairSync(\n  'ml-dsa-65');\ncrypto.generateKeyPairSync('rsa' + suffix);",
    'worker.go': 'package worker\n// ed25519.Sign(k, msg)\nfunc sign() { rsa.SignPSS(r, key, hash, msg, nil) }',
    'worker.py': '"""rsa.generate_private_key(123)"""\nkey = ec.generate_private_key(ec.SECP256R1())\n',
  });
  const report = inspectPqc(root);
  assert.deepEqual(report.findings.map(f => [f.path, f.line, f.algorithm, f.kind]), [
    ['worker.go', 3, 'RSA-PSS', 'signing'],
    ['worker.mjs', 3, 'ML-DSA-65', 'key-generation'],
    ['worker.py', 2, 'EC', 'key-generation'],
  ]);
  assert.ok(!JSON.stringify(report).includes('suffix'));
});

test('hybrid evidence does not imply deployment and unrelated mentions produce no inventory', t => {
  assert.equal(inspectPqc(tree(t, { ssh_config: 'KexAlgorithms ^sntrup761x25519-sha512@openssh.com' })).status, 'signals-found');
  const root = tree(t, {
    'docs/sshd_config': 'KexAlgorithms curve25519-sha256',
    'fixtures/openssl.cnf': 'Groups = X25519',
    'keys/stealth.js': "generateKeyPairSync('rsa')",
    'credentials.conf': 'ssl_ecdh_curve P-256;',
    'example.conf': 'Groups = X25519',
    'sample.test.js': "crypto.generateKeyPairSync('rsa')",
    'main.js': "console.log('RSA Ed25519 ML-KEM');",
  });
  const report = inspectPqc(root);
  assert.equal(report.status, 'no-signals');
  assert.equal(report.coverage.filesScanned, 1);
  assert.deepEqual(report.findings, []);
});

test('missing, invalid, oversized, symbolic, binary and unresolved configuration report incomplete coverage', t => {
  const root = tree(t, {
    'oversized.js': ' '.repeat(1024 * 1024),
    'binary.js': Buffer.from([0, 255]),
    'nginx.conf': 'ssl_ecdh_curve ${UNKNOWN}:PrivateHostValue;',
  });
  const outside = tree(t, { 'target.cnf': 'Groups = X25519' });
  fs.symlinkSync(path.join(outside, 'target.cnf'), path.join(root, 'link.cnf'));
  for (const input of [undefined, '', '\0', path.join(root, 'missing'), root]) {
    const report = inspectPqc(input);
    assert.equal(report.status, 'inconclusive');
    assert.equal(report.coverage.partial, true);
    assert.deepEqual(report.findings, []);
    assert.ok(!JSON.stringify(report).includes('PrivateHostValue'));
    assert.ok(!JSON.stringify(report).includes(outside));
  }
  fs.writeFileSync(path.join(root, 'sshd_config'), 'KexAlgorithms mlkem768x25519-sha256');
  const mixed = inspectPqc(root);
  assert.equal(mixed.status, 'signals-found');
  assert.equal(mixed.coverage.partial, true);
  assert.equal(mixed.findings.length, 1);
});

test('finding budget truncates explicitly and does not leak unreviewed source text', t => {
  const report = inspectPqc(tree(t, { 'nginx.conf': 'ssl_ecdh_curve X25519;\n'.repeat(1500) }));
  assert.ok(report.findings.length > 0 && report.findings.length < 1500);
  assert.equal(report.coverage.partial, true);
  assert.equal(report.status, 'review-needed');
  assert.ok(!JSON.stringify(report).includes('ssl_ecdh_curve'));
});

test('unsupported and dynamic algorithms preserve uncertainty and do not emit user values', t => {
  const report = inspectPqc(tree(t, {
    'agent.js': "generateKeyPairSync(process.env.DEPLOYMENT_TYPE);\ngenerateKeyPairSync('slh-dsa-shake-128s');",
    'sshd_config': 'KexAlgorithms FAKE_CUSTOM_VALUE,MLKEM768X25519-SHA256',
  }));
  assert.equal(report.status, 'signals-found');
  assert.equal(report.coverage.partial, true);
  assert.deepEqual(report.findings.map(f => f.algorithm), ['SLH-DSA-SHAKE-128s']);
  assert.ok(!JSON.stringify(report).includes('DEPLOYMENT_TYPE'));
  assert.ok(!JSON.stringify(report).includes('FAKE_CUSTOM_VALUE'));
});

test('traversal depth, file and aggregate byte limits are reported', t => {
  const files = Object.fromEntries(Array.from({ length: 520 }, (_, i) => ['file' + i + '.js', '']));
  files['nested/'.repeat(20) + 'sshd_config'] = 'KexAlgorithms curve25519-sha256';
  const report = inspectPqc(tree(t, files));
  assert.equal(report.status, 'inconclusive');
  assert.equal(report.coverage.filesScanned, 512);
  assert.ok(report.coverage.skipped.depthLimit > 0);
  assert.ok(report.coverage.skipped.fileLimit > 0);
  const large = Buffer.alloc(128 * 1024, 32);
  const bulk = Object.fromEntries(Array.from({ length: 65 }, (_, i) => ['file' + i + '.conf', large]));
  const limited = inspectPqc(tree(t, bulk));
  assert.equal(limited.status, 'inconclusive');
  assert.equal(limited.coverage.bytesRead, 8 * 1024 * 1024);
  assert.equal(limited.coverage.skipped.byteLimit, 1);
});

test('symlink directories and unresolved external placeholders do not produce findings', t => {
  const outside = tree(t, { 'sshd_config': 'KexAlgorithms curve25519-sha256' });
  const root = tree(t, { 'agent.js': 'version https://git-lfs.github.com/spec/v1\noid sha256:example' });
  fs.symlinkSync(outside, path.join(root, 'external'), 'dir');
  const report = inspectPqc(root);
  assert.equal(report.status, 'inconclusive');
  assert.equal(report.coverage.filesScanned, 0);
  assert.equal(report.coverage.skipped.symlink, 1);
  assert.equal(report.coverage.skipped.unresolved, 1);
  assert.deepEqual(report.findings, []);
});

test('classical alternatives on a mixed directive stay visible without hiding independent review signals', t => {
  const root = tree(t, { 'openssl.cnf': 'Groups = x25519mlkem768:x25519' });
  const report = inspectPqc(root);
  assert.equal(report.status, 'signals-found');
  assert.equal(report.coverage.partial, false);
  assert.deepEqual(report.findings.map(f => [f.algorithm, f.fallback]), [
    ['X25519MLKEM768', undefined], ['X25519', true],
  ]);
  fs.writeFileSync(path.join(root, 'sshd_config'), 'KexAlgorithms curve25519-sha256');
  assert.equal(inspectPqc(root).status, 'review-needed');
  fs.writeFileSync(path.join(root, 'sshd_config'), 'KexAlgorithms mlkem768x25519-sha256,curve25519-sha256');
  assert.equal(inspectPqc(root).status, 'signals-found');
  fs.writeFileSync(path.join(root, 'openssl.cnf'), 'Groups = X25519Kyber768Draft00:X25519MLKEM768');
  assert.equal(inspectPqc(root).status, 'review-needed');
  fs.writeFileSync(path.join(root, 'openssl.cnf'), 'Groups = ?X25519MLKEM768:X25519');
  assert.equal(inspectPqc(root).status, 'review-needed');
});

test('removed defaults and invalid Node key type casing do not give active algorithm evidence', t => {
  const root = tree(t, {
    ssh_config: 'KexAlgorithms -mlkem768x25519-sha256',
    'crypto.js': "generateKeyPairSync('ED25519');",
  });
  const report = inspectPqc(root);
  assert.equal(report.status, 'inconclusive');
  assert.equal(report.coverage.skipped.unresolved, 2);
  assert.deepEqual(report.findings, []);
});

test('Web Crypto literal asymmetric key generation preserves benign symmetric use and source lines', t => {
  const root = tree(t, { 'frontend.ts': [
    "/* crypto.subtle.generateKey({ name: 'ECDSA' }) */",
    "const key = await window.crypto.subtle.generateKey({ name: 'eCdH', namedCurve: 'P-256' }, true, []);",
    "const sig = await crypto.subtle.generateKey('Ed25519', true, ['sign']);",
    "await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);",
    "const pq = await crypto.subtle.generateKey({ 'name': 'ML-DSA-65' }, false, ['sign']);",
  ].join('\n') });
  const report = inspectPqc(root);
  assert.equal(report.status, 'review-needed');
  assert.equal(report.coverage.partial, false);
  assert.deepEqual(report.findings.map(f => [f.line, f.kind, f.algorithm]), [
    [2, 'key-generation', 'ECDH'], [3, 'key-generation', 'Ed25519'], [5, 'key-generation', 'ML-DSA-65'],
  ]);
});

test('JCA algorithm selection is distinct from key generation and ignores comments and text blocks', t => {
  const root = tree(t, { 'Keys.java': [
    '/* KeyPairGenerator.getInstance("DSA") */',
    'String sample = """', 'KeyPairGenerator.getInstance("RSA")', '""";',
    'KeyPairGenerator keys = KeyPairGenerator.getInstance("rSa");',
    'KeyPairGenerator pq = KeyPairGenerator.getInstance("ML-KEM-768", provider);',
    'KeyGenerator symmetric = KeyGenerator.getInstance("AES");',
  ].join('\n') });
  const report = inspectPqc(root);
  assert.equal(report.coverage.partial, false);
  assert.deepEqual(report.findings.map(f => [f.line, f.kind, f.algorithm]), [
    [5, 'key-generator-selection', 'RSA'], [6, 'key-generator-selection', 'ML-KEM-768'],
  ]);
});

test('unsupported implementation languages report unassessed source, including alongside findings', t => {
  const root = tree(t, { 'backend.rs': 'placeholder', 'device.swift': '', 'Keys.cs': '', 'docs/backend.rs': '' });
  const report = inspectPqc(root);
  assert.equal(report.status, 'inconclusive');
  assert.equal(report.coverage.bytesRead, 0);
  assert.equal(report.coverage.skipped.unsupportedSource, 3);
  fs.writeFileSync(path.join(root, 'tls.conf'), 'Groups = X25519MLKEM768');
  const mixed = inspectPqc(root);
  assert.equal(mixed.status, 'signals-found');
  assert.equal(mixed.coverage.partial, true);
});

test('EC agreement and JOSE signature selection are distinct from symmetric encryption', t => {
  const root = tree(t, { 'app.js': [
    "const key = crypto.createECDH('secp256k1');",
    "signer.setProtectedHeader({ alg: 'ES256K' });",
    "jwe.setProtectedHeader({ alg: 'dir' });"
  ].join('\n') });
  assert.deepEqual(inspectPqc(root).findings.map(f => [f.line, f.kind, f.algorithm]), [
    [1, 'key-agreement-selection', 'secp256k1'], [2, 'signature-selection', 'ES256K']
  ]);
});

test('a literal Go TLS opt-out merits review without emitting other environment values', t => {
  const root = tree(t, { Dockerfile: '# ENV GODEBUG=tlsmlkem=0\nENV GODEBUG="other=PRIVATE_CANARY,tlsmlkem=0"\n',
    'go.mod': 'module demo.invalid/demo\n\ngodebug tlsmlkem=0\n' });
  const report = inspectPqc(root);
  assert.equal(report.status, 'review-needed');
  assert.deepEqual(report.findings.map(f => [f.path, f.line, f.algorithm]), [
    ['Dockerfile', 2, 'tlsmlkem=0'], ['go.mod', 3, 'tlsmlkem=0']
  ]);
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE_CANARY/);
});
