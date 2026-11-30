/**
 * @fileoverview RepoKeel Core Planner
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { assembleReadme } from '@repokeel/content';
import { generateGovernanceFiles } from '@repokeel/governance';
import {
  renderHeroSvg,
  renderProofStripSvg,
  renderSectionRuleSvg,
  renderArchitectureDiagramSvg,
  extractTheme,
  deriveProofSignals,
  proofStripAlt,
  deriveArchitectureNodes,
  describeArchitecture
} from '@repokeel/identity';
import { getCIWorkflow, getRenovateConfig, getChangesetsConfig } from '@repokeel/lifecycle';
import { getPreset } from '@repokeel/presets';

/**
 * Plans changes required to align a repository with a target preset and stage.
 * @param {import('./types.js').ProjectEvidence} evidence 
 * @param {Object} [options]
 * @param {import('./types.js').PresetName} [options.preset='library']
 * @param {import('./types.js').Stage} [options.stage]
 * @param {string} [options.author='Marcos de Castro']
 * @param {string} [options.ownerHandle]
 * @returns {import('./types.js').PlanResult}
 */
export function planRepository(evidence, options = {}) {
  const presetDef = getPreset(options.preset || 'library');
  const stage = options.stage || presetDef.defaultStage;
  const name = evidence.name || 'repokeel-project';
  // Never default to RepoKeel's own author: a LICENSE copyright line must name the real holder.
  const author = options.author || evidence.author;
  const remoteOwner = /github\.com[:/]([^/]+)\//.exec(evidence.gitRemote || '');
  const ownerHandle = options.ownerHandle || (remoteOwner ? remoteOwner[1] : undefined);

  /** @type {import('./types.js').PlannedFile[]} */
  const files = [];
  const warnings = [];

  // 1. Identity SVGs
  const theme = extractTheme(evidence);
  const heroSvg = renderHeroSvg({
    title: name,
    tagline: evidence.description || presetDef.description,
    domainBadge: presetDef.title.toUpperCase(),
    theme
  });
  const tagline = evidence.description || '';

  files.push({
    relativePath: 'assets/hero.svg',
    content: heroSvg,
    action: evidence.structure.rootFiles.includes('assets') ? 'update' : 'create',
    reason: 'Deterministic project-derived SVG hero'
  });

  // Proof strip: only facts the repository proves (license file, version, workflows, tests, stage).
  const signals = deriveProofSignals(evidence, stage);
  if (signals.length) {
    files.push({
      relativePath: 'assets/proof-strip.svg',
      content: renderProofStripSvg(signals, theme),
      action: 'create',
      reason: `Proof strip from repository evidence: ${signals.map((s) => s.label).join(', ')}`
    });
  }

  const sectionRuleSvg = renderSectionRuleSvg(theme);
  files.push({
    relativePath: 'assets/section-rule.svg',
    content: sectionRuleSvg,
    action: 'create',
    reason: 'Reusable horizontal section divider'
  });

  // Architecture: boxes from real folders and workspace packages, or nothing.
  const archNodes = deriveArchitectureNodes(evidence, name);
  if (archNodes) {
    files.push({
      relativePath: 'assets/architecture.svg',
      content: renderArchitectureDiagramSvg({ title: `${name} layout`, nodes: archNodes, theme }),
      action: 'create',
      reason: 'Layout diagram drawn from real top-level folders'
    });
  }

  // 2. Canonical README.md
  const readmeContent = assembleReadme({
    name,
    tagline: tagline || 'TODO: one sentence on what this project does and for whom.',
    heroPath: 'assets/hero.svg',
    heroAlt: tagline ? `${name}: ${tagline}` : name,
    proofStripPath: signals.length ? 'assets/proof-strip.svg' : undefined,
    proofStripAlt: proofStripAlt(signals),
    architectureSvgPath: archNodes ? 'assets/architecture.svg' : undefined,
    architectureAlt: archNodes ? `${name} layout: ${describeArchitecture(archNodes)}` : undefined,
    architectureMap: describeArchitecture(archNodes) || 'TODO: describe the main parts and how a request flows through them, or run `repokeel codemap build`.',
    whyBullets: presetDef.defaultWhy,
    quickStartCommands: presetDef.defaultQuickStart(name),
    // RepoKeel cannot know a project's features: it leaves marked gaps that `repokeel audit` blocks until filled.
    whatItDoes: tagline || 'TODO: say what a user can do with this project, in one or two plain sentences.',
    featuresGrid: [
      { title: 'TODO: feature', impact: 'TODO: what the user gains, with a link to the code or docs that prove it.' }
    ],
    starCta: true,
    limitations: presetDef.defaultLimitations,
    contributingText: 'Contributions and proposals are welcome. Follow the instructions in [CONTRIBUTING.md](CONTRIBUTING.md).',
    licenseType: evidence.license ? evidence.license.type : undefined,
    licensePath: 'LICENSE',
    maintainer: author
  });

  files.push({
    relativePath: 'README.md',
    content: readmeContent,
    action: evidence.hasReadme ? 'update' : 'create',
    reason: 'Canonical 12-section README hub'
  });

  // 3. Governance files
  const govFiles = generateGovernanceFiles(stage, {
    name,
    description: evidence.description || presetDef.description,
    author,
    ownerHandle,
    scripts: evidence.scripts,
    packageManager: evidence.packageManager,
    makeTargets: evidence.makeTargets,
    rootFiles: evidence.structure?.rootFiles,
    dirs: evidence.topDirs,
    hasDocs: evidence.hasDocs,
    agentsTemplate: options.agents === 'full' ? 'full' : 'lean'
  });

  // An existing governance file is the maintainers' text: keep it ('noop'); apply --preview still
  // stages the template next to it for comparison. A license is a legal choice, so RepoKeel writes one
  // only when asked (--license MIT) and never replaces an existing one.
  for (const [relPath, content] of Object.entries(govFiles)) {
    const exists = Boolean(evidence.governanceFiles?.[relPath]) || (relPath === 'LICENSE' && Boolean(evidence.license));
    if (relPath === 'LICENSE' && !exists && String(options.license || '').toUpperCase() !== 'MIT') {
      warnings.push('No LICENSE: without one, nobody may legally reuse the code. Choosing a license is your decision (https://choosealicense.com); run with --license MIT to have RepoKeel write the MIT text, or add another license yourself.');
      continue;
    }
    files.push({
      relativePath: relPath,
      content,
      action: exists ? 'noop' : 'create',
      reason: exists ? 'Exists; RepoKeel keeps your version (apply --preview stages the template for comparison)' : `Required governance document for stage '${stage}'`
    });
  }

  // 4. Lifecycle files (Workflows, Renovate, Changesets)
  if (presetDef.requiresCI && !evidence.hasWorkflows) {
    files.push({
      relativePath: '.github/workflows/ci.yml',
      content: getCIWorkflow(evidence.manifestType, evidence.isMonorepo, { packageManager: evidence.packageManager }),
      action: 'create',
      reason: 'Automated CI test workflow'
    });
  }

  if (stage === 'community' || stage === 'governed') {
    files.push({
      relativePath: 'renovate.json',
      content: getRenovateConfig(),
      action: 'create',
      reason: 'Automated dependency upgrade configuration'
    });
  }

  if (evidence.isMonorepo || presetDef.name === 'monorepo') {
    files.push({
      relativePath: '.changeset/config.json',
      content: getChangesetsConfig(),
      action: 'create',
      reason: 'Changesets configuration for coordinated semantic releases'
    });
  }

  return {
    stage,
    preset: presetDef.name,
    files,
    warnings
  };
}
