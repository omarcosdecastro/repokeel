/**
 * @fileoverview RepoKeel Pre-Flight Publication Gate & Conversion Engine
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { detectProject } from './detector.js';
import { auditRepository } from './auditor.js';
import { scanForSecrets } from './secrets.js';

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
 * @property {'APPROVED_FOR_PUBLISH' | 'BLOCKED' | 'DEFERRED'} verdict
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
 * Evaluates the Conversion Psychology Index (CPI) of a repository.
 * Evaluates factors that drive developer trust, adoption, and GitHub stars.
 * @param {import('./types.js').ProjectEvidence} evidence 
 * @returns {ConversionScore}
 */
export function evaluateConversionPsychology(evidence) {
  const content = evidence.readmeContent || '';
  const criteria = {};

  // 1. Above-The-Fold Clarity (Hero SVG + single H1 + crisp tagline) - 25 pts
  const hasHeroSvg = evidence.structure.rootFiles.some(f => /hero\.svg$/i.test(f)) ||
    evidence.structure.rootFiles.includes('assets');
  const hasSingleH1 = evidence.readmeH1Count === 1;
  const hasTagline = content.includes('>') && content.indexOf('>') < 500;
  const aboveFoldScore = (hasHeroSvg ? 10 : 0) + (hasSingleH1 ? 8 : 0) + (hasTagline ? 7 : 0);
  criteria.aboveTheFold = {
    score: aboveFoldScore,
    maxScore: 25,
    passed: aboveFoldScore >= 18,
    hint: 'Include a clean SVG hero, a single H1, and an immediate 1-line blockquote tagline.'
  };

  // 2. Frictionless Quick Start (<= 5 commands, runnable copy-paste) - 25 pts
  const hasQuickStart = /quick\s*start|getting\s*started/i.test(content);
  const hasCodeBlock = /```(?:bash|sh|shell)?\s*\n[\s\S]*?```/.test(content);
  const qsScore = (hasQuickStart ? 15 : 0) + (hasCodeBlock ? 10 : 0);
  criteria.quickStart = {
    score: qsScore,
    maxScore: 25,
    passed: qsScore === 25,
    hint: 'Provide a Quick Start section with copy-pasteable shell commands (<= 5).'
  };

  // 3. Credibility Anchors (Architecture diagram + Status/Limitations) - 20 pts
  const hasArch = /architecture|overview|diagram/i.test(content) || content.includes('```mermaid') || content.includes('```text');
  const hasStatus = /status|limitations|supported/i.test(content);
  const credScore = (hasArch ? 10 : 0) + (hasStatus ? 10 : 0);
  criteria.credibility = {
    score: credScore,
    maxScore: 20,
    passed: credScore === 20,
    hint: 'Add an explicit Architecture section and a radical transparency Status & Limitations section.'
  };

  // 4. Social Proof & Star Anchor (Star CTA or community engagement) - 15 pts
  const hasStarCta = /star|⭐|github discussions|sponsor/i.test(content);
  const starScore = hasStarCta ? 15 : 5;
  criteria.starEngagement = {
    score: starScore,
    maxScore: 15,
    passed: starScore === 15,
    hint: 'Add a tasteful star prompt or link to GitHub Discussions to invite contributor engagement.'
  };

  // 5. Scannability & Conciseness (250-1500 words, no empty placeholders) - 15 pts
  const lengthOk = evidence.readmeWordCount >= 200 && evidence.readmeWordCount <= 1500;
  const noPlaceholders = !/\b(TODO|TBD|Coming soon|Lorem ipsum)\b/i.test(content);
  const scanScore = (lengthOk ? 8 : 4) + (noPlaceholders ? 7 : 0);
  criteria.scannability = {
    score: scanScore,
    maxScore: 15,
    passed: scanScore === 15,
    hint: 'Keep README between 200 and 1500 words; offload deep technical guides to docs/.'
  };

  const totalScore = Object.values(criteria).reduce((sum, item) => sum + item.score, 0);

  return {
    score: totalScore,
    criteria
  };
}

/**
 * Runs the comprehensive Pre-Flight Publication Gate on a repository.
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

  // ── GATE 1: Zero Secrets & Credentials ──
  const passedSecrets = secrets.length === 0;
  hardGates.push({
    id: 'HG_SECRETS',
    name: 'Zero Secrets & Exposed Credentials',
    passed: passedSecrets,
    details: passedSecrets 
      ? 'No sensitive credentials, API keys, or exposed .env files detected.'
      : `Detected ${secrets.length} potential credential leaks.`,
    violations: secrets.map(s => `${s.file}:${s.line} (${s.type})`)
  });
  if (!passedSecrets) {
    blockers.push(`Remove or gitignore ${secrets.length} detected secret(s) / .env file(s).`);
  }

  // ── GATE 2: Clean Working Tree & Git Hygiene ──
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
    name: 'Clean Working Tree & Git Hygiene',
    passed: passedTree,
    details: passedTree 
      ? 'Working tree is clean of OS junk, unignored logs, and unignored node_modules.'
      : `Found ${badFiles.length} unignored transient/junk file(s).`,
    violations: badFiles
  });
  if (!passedTree) {
    blockers.push(`Clean or gitignore unignored junk files: ${badFiles.join(', ')}.`);
  }

  // ── GATE 3: License Integrity ──
  const passedLicense = !!evidence.license;
  hardGates.push({
    id: 'HG_LICENSE',
    name: 'License Integrity',
    passed: passedLicense,
    details: passedLicense 
      ? `Valid license file found (${evidence.license.type}).`
      : 'No LICENSE or LICENSE.md found in repository.'
  });
  if (!passedLicense) {
    blockers.push('Repository must include a valid LICENSE file before public release.');
  }

  // ── GATE 4: Factual Signal, Grounded Claims & Zero Orphan Badges ──
  const signalFindings = auditFindings.filter(f => f.layer === 'signal' && f.severity === 'error');
  const passedSignal = signalFindings.length === 0;
  hardGates.push({
    id: 'HG_EVIDENCE_TRUTH',
    name: 'Factual Signals, Grounded Claims & Zero Orphan Badges',
    passed: passedSignal,
    details: passedSignal 
      ? 'All README status badges and repo:// Grounded Claims are corroborated by disk evidence.'
      : `Found ${signalFindings.length} uncorroborated badge(s) or broken Grounded Claim(s).`,
    violations: signalFindings.map(f => f.message)
  });
  if (!passedSignal) {
    blockers.push(`Reconcile unbacked badges or broken Grounded Claims: ${signalFindings.map(f => f.title).join(', ')}.`);
  }

  // ── GATE 5: Link & Asset Integrity ──
  const linkFindings = auditFindings.filter(f => f.id === 'CONTENT_BROKEN_LINKS');
  const passedLinks = linkFindings.length === 0;
  hardGates.push({
    id: 'HG_LINK_INTEGRITY',
    name: 'Internal Link & Asset Integrity',
    passed: passedLinks,
    details: passedLinks 
      ? 'Zero broken relative links detected in README.md.'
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

  // Conversion Psychology Index (CPI)
  const conversionIndex = evaluateConversionPsychology(evidence);
  if (conversionIndex.score < 75 && stage !== 'seed') {
    recommendations.push(`Conversion score is ${conversionIndex.score}/100. Enhance above-the-fold clarity and quick start to maximize stars.`);
  }

  const allHardGatesPassed = hardGates.every(g => g.passed);
  let verdict = 'APPROVED_FOR_PUBLISH';

  if (!allHardGatesPassed || blockers.length > 0) {
    verdict = 'BLOCKED';
  }

  let summary = '';
  if (verdict === 'APPROVED_FOR_PUBLISH') {
    summary = `Repository passes all 5 Hard Gates and meets '${stage.toUpperCase()}' governance standards. Conversion Psychology Index is ${conversionIndex.score}/100. Ready for publication.`;
  } else {
    summary = `Publication BLOCKED: ${blockers.length} issue(s) require resolution before release.`;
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
