/**
 * @fileoverview RepoKeel local preflight checks and advisory README presentation signals
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { detectProject } from './detector.js';
import { auditRepository } from './auditor.js';
import { scanForSecrets } from './secrets.js';
import { evaluateReadmePresentation } from './readme-presentation.js';

/**
 * @typedef {Object} HardGateResult
 * @property {string} id
 * @property {string} name
 * @property {boolean} passed
 * @property {string} details
 * @property {string[]} [violations]
 */

/**
 * @typedef {Object} ConversionScore
 * @property {number} score 0-100
 * @property {Record<string, { score: number, maxScore: number, passed: boolean, hint?: string }>} criteria
 */

/**
 * @typedef {Object} PreflightReport
 * @property {'APPROVED_FOR_PUBLISH' | 'BLOCKED'} verdict
 * @property {string} summary
 * @property {HardGateResult[]} hardGates
 * @property {boolean} allHardGatesPassed
 * @property {ConversionScore} conversionIndex
 * @property {import('./types.js').Stage} stage
 * @property {string[]} blockers
 * @property {string[]} recommendations
 * @property {string} timestamp
 */

/**
 * Evaluates observable README presentation signals, not conversion or adoption.
 * The exported name and numeric schema remain stable for existing callers.
 * @param {import('./types.js').ProjectEvidence} evidence
 * @returns {ConversionScore}
 */
export function evaluateConversionPsychology(evidence) {
  return evaluateReadmePresentation(evidence);
}

/**
 * Runs local preflight checks. A pass is not publication authorization.
 * @param {string} rootDir 
 * @param {Object} [options]
 * @param {import('./types.js').Stage} [options.stage='public']
 * @param {import('./types.js').PresetName} [options.preset='library']
 * @returns {Promise<PreflightReport>}
 */
export async function runPreflight(rootDir, options = {}) {
  const stage = options.stage || 'public';
  const preset = options.preset || 'library';
  const evidence = await detectProject(rootDir);
  const auditFindings = auditRepository(evidence, stage, preset);
  const secrets = await scanForSecrets(rootDir);

  /** @type {HardGateResult[]} */
  const hardGates = [];
  const blockers = [];
  const recommendations = [];

  // ── GATE 1: Configured secret patterns ──
  const passedSecrets = secrets.length === 0;
  hardGates.push({
    id: 'HG_SECRETS',
    name: 'Secret Pattern Scan',
    passed: passedSecrets,
    details: passedSecrets 
      ? 'No configured secret patterns or active .env files found in scanned files; excluded files are not checked.'
      : `Detected ${secrets.length} potential credential leaks.`,
    violations: secrets.map(s => `${s.file}:${s.line} (${s.type})`)
  });
  if (!passedSecrets) {
    blockers.push(`Inspect and remove ${secrets.length} detected secret(s) / active .env file(s); rotate exposed credentials.`);
  }

  // ── GATE 2: Root junk files ──
  let gitignoreContent = '';
  if (evidence.structure.rootFiles.includes('.gitignore')) {
    try {
      gitignoreContent = await fs.readFile(path.join(rootDir, '.gitignore'), 'utf8');
    } catch {}
  }

  const badFiles = [];
  for (const f of evidence.structure.rootFiles) {
    if (f === '.DS_Store' || f === 'Thumbs.db' || (f.endsWith('.log') && !f.startsWith('.'))) {
      badFiles.push(f);
    } else if (f === 'node_modules' && !gitignoreContent.includes('node_modules')) {
      badFiles.push('node_modules (unignored in .gitignore)');
    }
  }

  const passedTree = badFiles.length === 0;
  hardGates.push({
    id: 'HG_CLEAN_TREE',
    name: 'Root Junk File Check',
    passed: passedTree,
    details: passedTree 
      ? 'No flagged root OS junk or loose log files found; this check does not inspect Git status.'
      : `Found ${badFiles.length} flagged root transient/junk file(s).`,
    violations: badFiles
  });
  if (!passedTree) {
    blockers.push(`Review and remove flagged root junk files: ${badFiles.join(', ')}.`);
  }

  // ── GATE 3: License file presence ──
  const passedLicense = !!evidence.license;
  hardGates.push({
    id: 'HG_LICENSE',
    name: 'License File Presence',
    passed: passedLicense,
    details: passedLicense 
      ? `License file detected (${evidence.license.path}); license terms and legal suitability are not validated.`
      : 'No recognized license file found in repository.'
  });
  if (!passedLicense) {
    blockers.push('Add an author-selected license file to satisfy the local license presence check.');
  }

  // ── GATE 4: Recognized README evidence ──
  const signalFindings = auditFindings.filter(f => f.layer === 'signal' && f.severity === 'error');
  const passedSignal = signalFindings.length === 0;
  hardGates.push({
    id: 'HG_EVIDENCE_TRUTH',
    name: 'Recognized README Evidence Checks',
    passed: passedSignal,
    details: passedSignal 
      ? 'No signal-layer errors found for recognized badges and repo:// references; live CI or registry state is not verified.'
      : `Found ${signalFindings.length} uncorroborated badge(s) or broken Grounded Claim(s).`,
    violations: signalFindings.map(f => f.message)
  });
  if (!passedSignal) {
    blockers.push(`Reconcile unbacked badges or broken Grounded Claims: ${signalFindings.map(f => f.title).join(', ')}.`);
  }

  // ── GATE 5: Relative Markdown links ──
  const linkFindings = auditFindings.filter(f => f.id === 'CONTENT_BROKEN_LINKS');
  const passedLinks = linkFindings.length === 0;
  hardGates.push({
    id: 'HG_LINK_INTEGRITY',
    name: 'Relative Markdown Link Check',
    passed: passedLinks,
    details: passedLinks 
      ? 'No broken relative Markdown links detected in the selected README; external URLs are not checked.'
      : `Found ${evidence.brokenRelativeLinks.length} broken relative link(s).`,
    violations: evidence.brokenRelativeLinks
  });
  if (!passedLinks) {
    blockers.push(`Fix broken relative links: ${evidence.brokenRelativeLinks.join(', ')}.`);
  }

  // Check stage governance blockers
  const criticalGovFindings = auditFindings.filter(f => f.layer === 'governance' && f.severity === 'error');
  for (const gf of criticalGovFindings) {
    blockers.push(gf.message);
  }

  // Advisory presentation signals never affect the verdict.
  const conversionIndex = evaluateConversionPsychology(evidence);
  if (conversionIndex.score < 75 && stage !== 'seed') {
    recommendations.push(`README presentation signals: ${conversionIndex.score}/100 (advisory). Review the criterion hints; the score does not predict stars or adoption.`);
  }

  const allHardGatesPassed = hardGates.every(g => g.passed);
  let verdict = 'APPROVED_FOR_PUBLISH';

  if (!allHardGatesPassed || blockers.length > 0) {
    verdict = 'BLOCKED';
  }

  let summary = '';
  if (verdict === 'APPROVED_FOR_PUBLISH') {
    summary = `Repository passes 5/5 local preflight checks and the checked '${stage.toUpperCase()}' governance requirements. README presentation signals: ${conversionIndex.score}/100 (advisory). This is not publication authorization or proof of release readiness.`;
  } else {
    summary = `Local preflight BLOCKED: ${blockers.length} issue(s) require resolution for these checks to pass.`;
  }

  return {
    verdict,
    summary,
    hardGates,
    allHardGatesPassed,
    conversionIndex,
    stage,
    blockers,
    recommendations,
    timestamp: new Date().toISOString()
  };
}
