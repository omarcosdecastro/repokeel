// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { auditRepository, STAGE_REQUIREMENTS } from '../src/auditor.js';
import { auditGovernance, auditLifecycle } from '../src/audit-layers.js';
import { detectProject } from '../src/detector.js';
import { planRepository } from '../src/planner.js';
import { applyPlan } from '../src/applier.js';

async function emptyProject(t) {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), 'repokeel-hints-'));
  t.after(() => rm(rootDir, { recursive: true, force: true }));
  return detectProject(rootDir);
}

test('missing governance paths match the chosen stage and distinguish human decisions from drafts', async t => {
  const evidence = await emptyProject(t);
  for (const [stage, required] of Object.entries(STAGE_REQUIREMENTS)) {
    const findings = auditGovernance(evidence, stage);
    assert.deepEqual(findings.map(f => f.evidencePath), required);
    const paths = planRepository(evidence, { stage }).files.map(f => f.relativePath);
    for (const { evidencePath: file, fixHint, autoFixable } of findings) {
      if (file === 'LICENSE') {
        assert.equal(autoFixable, false);
        assert.match(fixHint, /choose/i);
        assert.match(fixHint, /repokeel apply --preview --license MIT/);
        assert.ok(!paths.includes(file));
        assert.ok(planRepository(evidence, { stage, license: 'MIT' }).files.some(f => f.relativePath === file));
      } else if (autoFixable) {
        assert.match(fixHint, new RegExp('repokeel apply --preview --stage ' + stage));
        assert.ok(paths.some(p => p === file || p.startsWith(file + '/')), file);
      } else {
        assert.ok(fixHint.includes(file));
      }
    }
    assert.equal(findings.find(f => f.evidencePath === 'AGENTS.md').autoFixable, true);
    if (stage === 'governed') {
      assert.match(findings.find(f => f.evidencePath === 'ADOPTERS.md').fixHint, /consent|permission/);
      assert.match(findings.find(f => f.evidencePath === 'CODEOWNERS').fixHint, /write access/);
    }
  }
});

test('only a known stage can appear in a suggested command', () => {
  for (const stage of ['', 'public && exit', '__proto__', 'x'.repeat(10000)]) {
    const findings = auditGovernance({ governanceFiles: {} }, stage);
    assert.match(findings.find(f => f.evidencePath === 'AGENTS.md').fixHint, /--stage public`/);
  }
});

test('a preview without a workflow or architecture map does not promise or prove either', async t => {
  const evidence = await emptyProject(t);
  const plan = planRepository(evidence);
  const paths = plan.files.map(f => f.relativePath);
  assert.ok(!paths.includes('assets/architecture.svg'));
  assert.ok(!paths.includes('.github/workflows/ci.yml'));
  const findings = auditRepository(evidence);
  const find = id => findings.find(f => f.id === id);
  for (const id of ['CONTENT_NO_README', 'IDENTITY_NO_HERO']) {
    assert.match(find(id).fixHint, /repokeel apply --preview/);
  }
  for (const id of ['ARCH_MISSING_MAP', 'LIFECYCLE_NO_CI']) {
    assert.equal(find(id).autoFixable, false);
    assert.doesNotMatch(find(id).fixHint, /machine\.svg|repokeel apply`/);
  }
  assert.doesNotMatch(find('ARCH_MISSING_MAP').message, /converting/i);
  await applyPlan(plan, { rootDir: evidence.rootDir, preview: true });
  const after = await detectProject(evidence.rootDir);
  assert.deepEqual(auditLifecycle(after, 'public').map(f => f.id), ['LIFECYCLE_NO_CI']);
});

test('multiple headings need a manual edit, not a nonexistent formatter', async t => {
  const evidence = await emptyProject(t);
  const findings = auditRepository({ ...evidence, hasReadme: true, readmeContent: '# A\n# B', readmeH1Count: 2 });
  const h1 = findings.find(f => f.id === 'CONTENT_MULTIPLE_H1');
  assert.equal(h1.autoFixable, false);
  assert.match(h1.fixHint, /H2/);
  assert.doesNotMatch(h1.fixHint, /repokeel content/);
});
