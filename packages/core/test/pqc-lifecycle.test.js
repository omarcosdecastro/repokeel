// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { detectProject } from '../src/detector.js';
import { planRepository } from '../src/planner.js';
import { applyPlan } from '../src/applier.js';
import { auditRepository } from '../src/auditor.js';

const planPath = 'docs/pqc-migration.md';

async function fixture(t, files = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'repokeel-pqc-plan-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const [name, body] of Object.entries(files)) {
    const file = path.join(root, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, body);
  }
  return root;
}

function migrationPlan(evidence, options) {
  return planRepository(evidence, options).files.find(file => file.relativePath === planPath);
}

test('fresh application and detected deployment receive a plan with open ownership and rollback decisions', async t => {
  const root = await fixture(t);
  const empty = await detectProject(root);
  assert.equal(migrationPlan(empty), undefined);
  const plan = migrationPlan(empty, { preset: 'app' });
  assert.equal(plan.action, 'create');
  assert.match(plan.content, /Provider settings and negotiated groups are unknown/);
  assert.match(plan.content, /Signing and verification/);
  assert.match(plan.content, /long.*confidential|confidential for years/);
  assert.match(plan.content, /historical signatures after rollback/);
  assert.doesNotMatch(plan.content, /repokeel pqc migrate/);
  await fs.writeFile(path.join(root, 'vercel.json'), '{}');
  const deployed = await detectProject(root);
  assert.match(migrationPlan(deployed).content, /vercel\.json/);
  assert.ok(auditRepository(deployed).some(item => item.id.startsWith('LIFECYCLE_PQC_')));
});

test('default inventory grounds the plan in a crypto configuration and preserves edits across previews and writes', async t => {
  const config = 'KexAlgorithms curve25519-sha256\n';
  const root = await fixture(t, { sshd_config: config });
  const evidence = await detectProject(root);
  assert.equal(evidence.pqc.status, 'review-needed');
  const findings = auditRepository(evidence).filter(item => item.id.startsWith('LIFECYCLE_PQC_'));
  assert.deepEqual(findings.map(item => item.id), ['LIFECYCLE_PQC_REVIEW_NEEDED']);
  assert.match(findings[0].message, /Deployed algorithms.*unverified/);
  const plan = migrationPlan(evidence);
  assert.equal(plan.action, 'create');
  assert.doesNotMatch(plan.content, /sshd_config:1/);
  assert.match(plan.content, /ssh-kex/);
  assert.match(plan.content, /curve25519-sha256/i);
  assert.match(plan.content, /pqc migrate --file/);
  const apply = (doc, mode) => applyPlan({ files: [doc] }, { rootDir: root, [mode]: true });
  const target = path.join(root, planPath);
  await apply(plan, 'preview');
  assert.equal(await fs.readFile(path.join(root, '.repokeel/preview', planPath), 'utf8'), plan.content);
  await assert.rejects(fs.stat(target), { code: 'ENOENT' });
  await apply(plan, 'write');
  assert.equal(await fs.readFile(target, 'utf8'), plan.content);
  await fs.writeFile(target, '# Reviewed by the maintainer\n');
  assert.equal(migrationPlan(await detectProject(root)).action, 'noop');
  assert.deepEqual((await apply(plan, 'write')).skipped, [planPath]); // Stale create plan.
  assert.equal(await fs.readFile(target, 'utf8'), '# Reviewed by the maintainer\n');
  assert.equal(await fs.readFile(path.join(root, 'sshd_config'), 'utf8'), config);
});

test('partial coverage remains visible with findings and without findings', async t => {
  const root = await fixture(t, { 'app.js': ' '.repeat(256 * 1024) });
  for (const status of ['inconclusive', 'review-needed']) {
    if (status === 'review-needed') {
      await fs.writeFile(path.join(root, 'unsafe`[x].conf'), 'ssl_ecdh_curve X25519;\n');
    }
    const evidence = await detectProject(root);
    assert.equal(evidence.pqc.status, status);
    assert.equal(evidence.pqc.coverage.partial, true);
    assert.match(auditRepository(evidence).find(item => item.id.startsWith('LIFECYCLE_PQC_')).message, /Coverage is partial/);
    const plan = migrationPlan(evidence, { preset: 'app' });
    assert.match(plan.content, /Coverage is partial/);
    if (status === 'review-needed') assert.doesNotMatch(plan.content, /unsafe/);
  }
});
