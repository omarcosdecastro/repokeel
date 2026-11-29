/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanForSecrets } from '../src/secrets.js';
import { evaluateConversionPsychology, runPreflight } from '../src/preflight.js';
import { detectProject } from '../src/detector.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const badRepoPath = path.resolve(__dirname, '../fixtures/bad-repo');
const goodRepoPath = path.resolve(__dirname, '../fixtures/good-repo');

test('packages/core: preflight detects blockers on bad-repo', async () => {
  const report = await runPreflight(badRepoPath, { stage: 'public', preset: 'library' });
  assert.strictEqual(report.verdict, 'BLOCKED');
  assert.strictEqual(report.allHardGatesPassed, false);

  const gateIds = report.hardGates.filter(g => !g.passed).map(g => g.id);
  assert.ok(gateIds.includes('HG_LICENSE'), 'Should fail license hard gate');
  assert.ok(gateIds.includes('HG_EVIDENCE_TRUTH'), 'Should fail evidence truth hard gate');
  assert.ok(gateIds.includes('HG_LINK_INTEGRITY'), 'Should fail link integrity hard gate');
  assert.ok(report.blockers.length > 0);
});

test('packages/core: preflight approves good-repo for publication', async () => {
  const report = await runPreflight(goodRepoPath, { stage: 'public', preset: 'library' });
  assert.strictEqual(report.verdict, 'APPROVED_FOR_PUBLISH');
  assert.strictEqual(report.allHardGatesPassed, true);
  assert.strictEqual(report.blockers.length, 0);
  assert.ok(report.conversionIndex.score >= 80, `Expected high conversion score, got ${report.conversionIndex.score}`);
});

test('packages/core: conversion psychology evaluator checks key star drivers', async () => {
  const evidence = await detectProject(goodRepoPath);
  const conversion = evaluateConversionPsychology(evidence);
  assert.ok(conversion.criteria.aboveTheFold.passed);
  assert.ok(conversion.criteria.quickStart.passed);
  assert.ok(conversion.criteria.credibility.passed);
  assert.ok(conversion.score >= 80);
});
