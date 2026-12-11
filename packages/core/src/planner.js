/**
 * @fileoverview RepoKeel Core Planner
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { assembleReadme, escapeReadmeText, renderReadmeCredit, README_PRECEDENCE } from '@repokeel/content';
import { generateGovernanceFiles, getRequiredFilesForStage, projectCommandGroups } from '@repokeel/governance';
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
import { planPqcProfile } from './pqc-profiles.js';
import { planPqc } from './pqc-lifecycle.js';
import { readmeTour } from './readme-tour.js';
import { scanFences } from './markdown-gfm.js';

function boundedText(value, limit) {
  return typeof value === 'string' && value.length <= limit ? value.trim().replace(/\s+/g, ' ') : '';
}

function detectReadmeCredit(markdown) {
  if (!markdown?.includes('repokeel:credit')) return 'off';
  const modes = new Set();
  scanFences(markdown, line => {
    if (line === renderReadmeCredit('source')) modes.add('source');
    if (line === renderReadmeCredit('visible')) modes.add('visible');
  });
  return modes.size === 1 ? [...modes][0] : 'off';
}

const readmeNames = new Set(README_PRECEDENCE.map(name => name.toLowerCase()));

/**
 * Plans changes required to align a repository with a target preset and stage.
 * @param {import('./types.js').ProjectEvidence} evidence 
 * @param {Object} [options]
 * @param {import('./types.js').PresetName} [options.preset='library']
 * @param {import('./types.js').Stage} [options.stage]
 * @param {'nginx' | 'openssh'} [options.pqcTarget] Explicit deployment target for a starter fragment
 * @param {string} [options.author]
 * @param {string} [options.ownerHandle] Confirmed code owner
 * @param {string} [options.repoUrl] Confirmed public GitHub repository URL
 * @param {string} [options.securityEmail]
 * @param {string} [options.conductEmail]
 * @param {string} [options.discussionsUrl] Confirmed GitHub Discussions URL
 * @param {'source' | 'visible' | 'off'} [options.credit] Optional attribution for the README generator
 * @returns {import('./types.js').PlanResult}
 */
export function planRepository(evidence, options = {}) {
  const presetDef = getPreset(options.preset || 'library');
  const stage = options.stage || presetDef.defaultStage;
  const name = boundedText(evidence.name, 200) || 'repokeel-project';
  const tagline = boundedText(evidence.description, 500);
  // Never default to RepoKeel's own author: a LICENSE copyright line must name the real holder.
  const author = options.author || evidence.author;

  /** @type {import('./types.js').PlannedFile[]} */
  const files = [];
  const warnings = [];

  // 1. Identity SVGs
  const theme = extractTheme(evidence);
  const heroSvg = renderHeroSvg({
    title: name,
    tagline,
    theme
  });

  files.push({
    relativePath: 'assets/hero.svg',
    content: heroSvg,
    action: evidence.structure.rootFiles.includes('assets') ? 'update' : 'create',
    reason: 'Deterministic project-derived SVG hero'
  });

  // The selected target stage is a planning choice, not evidence of maturity.
  const signals = deriveProofSignals({ ...evidence, version: boundedText(evidence.version, 100) });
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
  const workspacePackages = (evidence.workspacePackages || []).filter(pkg =>
    typeof pkg === 'string' && pkg.length <= 100 && /^[\p{L}\p{N}._@ /-]+$/u.test(pkg));
  const archNodes = deriveArchitectureNodes({ ...evidence, workspacePackages }, name);
  if (archNodes) {
    files.push({
      relativePath: 'assets/architecture.svg',
      content: renderArchitectureDiagramSvg({ title: `${name} layout`, nodes: archNodes, theme }),
      action: 'create',
      reason: 'Layout diagram drawn from real top-level folders'
    });
  }

  // 2. Canonical README.md
  const required = getRequiredFilesForStage(stage);
  const existingGuide = evidence.contributingPath || (evidence.governanceFiles?.['CONTRIBUTING.md'] ? 'CONTRIBUTING.md' : undefined);
  const contributingPath = existingGuide || (required.includes('CONTRIBUTING.md') ? 'CONTRIBUTING.md' : undefined);
  const projectInfo = {
    name,
    description: tagline,
    author,
    ownerHandle: options.ownerHandle,
    repoUrl: options.repoUrl,
    securityEmail: options.securityEmail,
    conductEmail: options.conductEmail,
    discussionsUrl: options.discussionsUrl,
    hasDocs: evidence.hasDocs,
    pytestSource: evidence.pytestSource,
    installPythonProject: evidence.installPythonProject,
    scripts: evidence.scripts,
    packageManager: evidence.packageManager,
    makeTargets: evidence.makeTargets,
    rootFiles: evidence.structure.rootFiles,
    contributingPath: existingGuide
  };
  const commands = projectCommandGroups(projectInfo);
  const quickStart = commands.find((group) => group.quickStart.length);
  if (!tagline) warnings.push('Project description missing. Add one sentence explaining what the project does and who uses it.');
  if (!quickStart) warnings.push('No quick start detected. Add a documented example that a contributor can run from a fresh checkout.');
  const writeMit = String(options.license || '').toUpperCase() === 'MIT';
  const license = evidence.license || (writeMit && required.includes('LICENSE') ? { type: 'MIT', path: 'LICENSE' } : undefined);
  const existingReadme = evidence.hasReadme || evidence.structure.rootFiles.some(file => readmeNames.has(file.toLowerCase()));
  const credit = options.credit ?? (existingReadme ? detectReadmeCredit(evidence.readmeContent) : 'source');
  const tour = readmeTour(evidence, quickStart);
  const source = quickStart?.source;
  const location = source && source.length <= 200 && !/[`\x00-\x1f\x7f]/.test(source)
    ? `Run from the directory containing \`${source}\`.`
    : 'Run from the repository root.';
  const readmeContent = assembleReadme({
    ...tour,
    name: escapeReadmeText(name),
    tagline: escapeReadmeText(tagline),
    heroPath: 'assets/hero.svg',
    heroAlt: tagline ? `${name}: ${tagline}` : name,
    proofStripPath: signals.length ? 'assets/proof-strip.svg' : undefined,
    proofStripAlt: proofStripAlt(signals),
    architectureSvgPath: archNodes ? 'assets/architecture.svg' : undefined,
    architectureAlt: archNodes ? `${name} layout: ${describeArchitecture(archNodes)}` : undefined,
    architectureMap: tour.howItWorks.length ? undefined : escapeReadmeText(describeArchitecture(archNodes) || ''),
    quickStartNote: quickStart ? [location, quickStart.note].filter(Boolean).join(' ') : undefined,
    quickStartCommands: quickStart?.quickStart,
    docLinks: evidence.hasDocs ? [{ title: 'Browse the project documentation', path: 'docs/' }] : undefined,
    contributingText: contributingPath ? `See the [contribution guide](${contributingPath}).` : undefined,
    licenseType: license?.type === 'Custom' ? undefined : license?.type,
    licensePath: license?.path,
    missingLicenseFile: !license,
    author: escapeReadmeText(boundedText(options.author || evidence.manifestAuthor, 200)),
    credit
  });

  files.push({
    relativePath: 'README.md',
    content: readmeContent,
    action: evidence.hasReadme ? 'update' : 'create',
    reason: 'README from detected repository facts and available guides'
  });

  // 3. Governance files
  const profile = planPqcProfile(options.pqcTarget, evidence);
  const pqcPlan = planPqc(evidence, presetDef.name, profile);
  if (profile) files.push(profile);
  const govFiles = generateGovernanceFiles(stage, {
    ...projectInfo,
    pqcPlanPath: pqcPlan?.relativePath,
    agentsTemplate: options.agents === 'full' ? 'full' : 'lean'
  });

  // An existing governance file is the maintainers' text: keep it ('noop'); apply --preview still
  // stages the template next to it for comparison. A license is a legal choice, so RepoKeel writes one
  // only when asked (--license MIT) and never replaces an existing one.
  for (const [relPath, content] of Object.entries(govFiles)) {
    if (relPath === 'CONTRIBUTING.md' && existingGuide !== relPath && existingGuide) continue;
    const exists = Boolean(evidence.governanceFiles?.[relPath]) || (relPath === 'LICENSE' && Boolean(evidence.license));
    if (relPath === 'LICENSE' && !exists && !writeMit) {
      warnings.push('No root license file detected. To add a license, choose its terms (https://choosealicense.com) or pass --license MIT for the MIT text.');
      continue;
    }
    if (relPath === 'LICENSE' && evidence.license) {
      files.push({
        relativePath: evidence.license.path,
        content: evidence.license.content ?? 'Refer to the existing project license for its terms.\n',
        action: 'noop',
        reason: 'Keep the existing project license'
      });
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
  if (pqcPlan) files.push(pqcPlan);

  if (presetDef.requiresCI && !evidence.hasWorkflows) {
    const workflow = getCIWorkflow(evidence.manifestType || 'unknown', evidence.isMonorepo, {
      packageManager: evidence.packageManager,
      rootFiles: projectInfo.rootFiles,
      nodeVersionFile: evidence.nodeVersionFile,
      pythonVersionFile: evidence.pythonVersionFile,
      pnpmMajor: evidence.pnpmMajor,
      pytestSource: evidence.pytestSource,
      installPythonProject: evidence.installPythonProject,
      verification: commands.find((group) => group.source === 'package.json')?.verification
    });
    if (workflow) {
      files.push({ relativePath: '.github/workflows/ci.yml', content: workflow, action: 'create', reason: 'Run the project check in GitHub Actions' });
    } else {
      warnings.push('CI workflow omitted. Document the setup and verification command for a fresh checkout, then add a workflow that runs that check.');
    }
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
