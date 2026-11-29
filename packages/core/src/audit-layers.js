/**
 * @fileoverview Architectural Layers Audit Rules (A through F)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { auditCodemap } from './codemap.js';
import { STAGE_REQUIREMENTS } from './audit-stages.js';

/**
 * Layer A: Identity
 * @param {import('./types.js').ProjectEvidence} evidence 
 * @param {import('./types.js').PresetName} preset 
 * @returns {import('./types.js').AuditFinding[]}
 */
export function auditIdentity(evidence, preset) {
  const findings = [];
  // A hero is an image on the README's first screen (badges do not count) or a root hero.svg.
  // An assets/ or .repokeel/ folder alone proves nothing: it once silenced this finding for any repo.
  const firstScreen = String(evidence.readmeContent || '').split('\n').slice(0, 25).join('\n');
  const srcs = [...firstScreen.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']|!\[[^\]]*\]\(\s*<?([^)\s>]+)/gi)].map((m) => m[1] || m[2]);
  const hasHeroSvg = evidence.structure.rootFiles.some(f => /hero\.svg$/i.test(f)) ||
    srcs.some((s) => !/shields\.io|badge|\/actions\/workflows\/|codecov/i.test(s));

  if (!hasHeroSvg && preset !== 'profile') {
    findings.push({
      id: 'IDENTITY_NO_HERO',
      layer: 'identity',
      severity: 'info',
      title: 'Missing SVG Hero Header',
      message: 'No project hero SVG found in assets/hero.svg. An identity hero communicates purpose instantly without bloating Markdown.',
      fixHint: 'Run `repokeel identity` to generate a project-derived SVG hero.',
      autoFixable: true
    });
  }

  return findings;
}

/**
 * Layer B: Content
 * @param {import('./types.js').ProjectEvidence} evidence 
 * @param {import('./types.js').PresetName} preset 
 * @returns {import('./types.js').AuditFinding[]}
 */
export function auditContent(evidence, preset) {
  const findings = [];

  if (!evidence.hasReadme) {
    findings.push({
      id: 'CONTENT_NO_README',
      layer: 'content',
      severity: 'error',
      title: 'Missing README.md',
      message: 'The repository does not have a README.md file at its root.',
      fixHint: 'Run `repokeel init` or `repokeel apply` to assemble the canonical README.',
      autoFixable: true
    });
    return findings;
  }

  // Check multiple H1s
  if (evidence.readmeH1Count > 1) {
    findings.push({
      id: 'CONTENT_MULTIPLE_H1',
      layer: 'content',
      severity: 'warning',
      title: 'Multiple H1 Headings in README',
      message: `Found ${evidence.readmeH1Count} top-level '# ' headings. A canonical README has exactly one H1 for title/identity and H2 for sections.`,
      evidencePath: evidence.readmePath,
      fixHint: 'Demote secondary H1 headings to H2 (##) or run `repokeel content format`.',
      autoFixable: true
    });
  }

  // Check README bloat
  if (evidence.readmeWordCount > 1500 && (!evidence.hasDocs || evidence.docFiles.length === 0)) {
    findings.push({
      id: 'CONTENT_README_BLOAT',
      layer: 'content',
      severity: 'warning',
      title: 'README Content Bloat (Encyclopedic)',
      message: `README contains ${evidence.readmeWordCount} words with no docs/ folder. The README must serve as an entrypoint hub; detailed specifications belong in docs/.`,
      evidencePath: evidence.readmePath,
      fixHint: 'Move deep technical documentation into docs/ and link from README.',
      autoFixable: false
    });
  }

  // Check Quick Start
  const hasQuickStart = /quick\s*start|getting\s*started|comece\s*aqui|instalação|installation/i.test(evidence.readmeContent || '');
  if (!hasQuickStart && preset !== 'profile') {
    findings.push({
      id: 'CONTENT_NO_QUICK_START',
      layer: 'content',
      severity: 'warning',
      title: 'Missing Quick Start Section',
      message: 'No Quick Start section found in README. Users need <= 5 commands to achieve their first success.',
      evidencePath: evidence.readmePath,
      fixHint: 'Add a concise Quick Start section with executable commands.',
      autoFixable: true
    });
  }

  // Check placeholder words
  const placeholderMatch = (evidence.readmeContent || '').match(/\b(TODO|TBD|Coming soon|Lorem ipsum)\b/i);
  if (placeholderMatch) {
    findings.push({
      id: 'CONTENT_PLACEHOLDER_FOUND',
      layer: 'content',
      severity: 'warning',
      title: 'Placeholder Text in README',
      message: `Found placeholder term '${placeholderMatch[0]}' in README. Production repositories should omit unbuilt sections rather than showing empty promises.`,
      evidencePath: evidence.readmePath,
      fixHint: 'Remove placeholder text or complete the section with real artifacts.',
      autoFixable: false
    });
  }

  // Check broken relative links
  if (evidence.brokenRelativeLinks.length > 0) {
    findings.push({
      id: 'CONTENT_BROKEN_LINKS',
      layer: 'content',
      severity: 'error',
      title: 'Broken Relative Links in README',
      message: `Found ${evidence.brokenRelativeLinks.length} broken relative link(s): ${evidence.brokenRelativeLinks.slice(0, 3).join(', ')}${evidence.brokenRelativeLinks.length > 3 ? '...' : ''}`,
      evidencePath: evidence.readmePath,
      fixHint: 'Fix the relative links or create the missing target files.',
      autoFixable: false
    });
  }

  // Check Mermaid diagram syntax hazards
  if (evidence.mermaidLintFindings && evidence.mermaidLintFindings.length > 0) {
    findings.push({
      id: 'CONTENT_MERMAID_SYNTAX_HAZARD',
      layer: 'content',
      severity: 'warning',
      title: 'Mermaid Diagram Syntax Safety Hazard',
      message: `Found ${evidence.mermaidLintFindings.length} syntax hazard(s) in Mermaid diagrams: ${evidence.mermaidLintFindings.map(f => f.message).join('; ')}`,
      evidencePath: evidence.readmePath,
      fixHint: 'Quote labels containing parentheses, avoid reserved keywords as node IDs, and remove semicolons in Mermaid blocks.',
      autoFixable: false
    });
  }

  // Check SVG diagram / vector asset lint findings
  if (evidence.svgLintFindings && evidence.svgLintFindings.length > 0) {
    const totalErrors = evidence.svgLintFindings.reduce((acc, f) => acc + f.findings.filter(x => x.severity === 'error').length, 0);
    const totalWarnings = evidence.svgLintFindings.reduce((acc, f) => acc + f.findings.filter(x => x.severity === 'warning').length, 0);
    const firstFile = evidence.svgLintFindings[0];
    const sampleMessage = firstFile.findings.map(x => `[${x.rule}] ${x.message}`).slice(0, 2).join('; ');

    findings.push({
      id: 'IDENTITY_SVG_LINT_HAZARD',
      layer: 'identity',
      severity: totalErrors > 0 ? 'error' : 'warning',
      title: 'SVG Diagram / Asset Quality Hazard',
      message: `Found ${evidence.svgLintFindings.length} SVG asset(s) with ${totalErrors} error(s) and ${totalWarnings} warning(s): ${sampleMessage}`,
      evidencePath: firstFile.file,
      fixHint: 'Ensure SVGs have valid viewBox, escaped XML entities (&amp;), background canvas card rect for dark theme resilience, and markerUnits="userSpaceOnUse".',
      autoFixable: false
    });
  }

  return findings;
}

/**
 * Layer C: Signal & Trust
 * @param {import('./types.js').ProjectEvidence} evidence 
 * @param {import('./types.js').PresetName} preset 
 * @returns {import('./types.js').AuditFinding[]}
 */
export function auditSignal(evidence, preset) {
  const findings = [];

  for (const badge of evidence.badges) {
    if (badge.type === 'build' && !evidence.hasWorkflows) {
      findings.push({
        id: 'SIGNAL_ORPHAN_BUILD_BADGE',
        layer: 'signal',
        severity: 'error',
        title: 'Unverified Build Badge',
        message: `README contains a build status badge (${badge.alt || badge.url}) but no GitHub Actions workflows exist in .github/workflows.`,
        evidencePath: evidence.readmePath,
        fixHint: 'Create .github/workflows/ci.yml or remove the orphan badge.',
        autoFixable: true
      });
    }

    if (badge.type === 'coverage' && !evidence.hasTests) {
      findings.push({
        id: 'SIGNAL_ORPHAN_COVERAGE_BADGE',
        layer: 'signal',
        severity: 'error',
        title: 'Unverified Coverage Badge',
        message: `README displays a test coverage badge (${badge.alt || badge.url}) but no test files or suites were detected in the repository.`,
        evidencePath: evidence.readmePath,
        fixHint: 'Implement tests and CI coverage reporting or remove the badge.',
        autoFixable: false
      });
    }

    if (badge.type === 'profile' && preset !== 'profile') {
      findings.push({
        id: 'SIGNAL_UNSUITABLE_PROFILE_WIDGET',
        layer: 'signal',
        severity: 'warning',
        title: 'Personal Profile Widget in Project Repo',
        message: `README embeds personal stats/trophy widget (${badge.alt || badge.url}). Profile widgets belong only in personal profile repositories, not code projects.`,
        evidencePath: evidence.readmePath,
        fixHint: 'Remove personal streak/trophy stats from project README.',
        autoFixable: true
      });
    }
  }

  // Check Grounded Claims (Layer C: Signal & Truthfulness)
  if (evidence.groundedClaims && evidence.groundedClaims.some(c => !c.valid)) {
    const staleClaims = evidence.groundedClaims.filter(c => !c.valid);
    findings.push({
      id: 'SIGNAL_STALE_GROUNDED_CLAIM',
      layer: 'signal',
      severity: 'error',
      title: 'Stale or Broken Grounded Claim Citation',
      message: `README cites ${staleClaims.length} repo:// code span(s) that do not match current disk evidence: ${staleClaims.map(c => c.error).join('; ')}`,
      evidencePath: evidence.readmePath,
      fixHint: 'Reconcile stale claims by confirming updated line spans, revising the assertions, or retracting obsolete claims.',
      autoFixable: false
    });
  }

  return findings;
}

/**
 * Layer D: Governance
 * @param {import('./types.js').ProjectEvidence} evidence 
 * @param {import('./types.js').Stage} stage 
 * @returns {import('./types.js').AuditFinding[]}
 */
export function auditGovernance(evidence, stage) {
  const findings = [];
  const requiredGovFiles = STAGE_REQUIREMENTS[stage] || STAGE_REQUIREMENTS.public;

  for (const requiredFile of requiredGovFiles) {
    if (!evidence.governanceFiles[requiredFile]) {
      const isCritical = requiredFile === 'LICENSE' || requiredFile === '.gitignore' || requiredFile === 'SECURITY.md';
      findings.push({
        id: `GOVERNANCE_MISSING_${requiredFile.replace(/[^A-Z0-9]/gi, '_').toUpperCase()}`,
        layer: 'governance',
        severity: isCritical ? 'error' : 'warning',
        title: `Missing Governance File: ${requiredFile}`,
        message: `The repository is at stage '${stage}' but is missing required governance file '${requiredFile}'.`,
        fixHint: `Run \`repokeel apply\` to generate ${requiredFile}.`,
        autoFixable: true
      });
    }
  }

  // Check CSV formula injection hazards (CWE-1236)
  if (evidence.csvFormulaRisks && evidence.csvFormulaRisks.length > 0) {
    findings.push({
      id: 'SECURITY_CSV_FORMULA_INJECTION_RISK',
      layer: 'governance',
      severity: 'error',
      title: 'Unsanitized CSV Formula Injection Risk (CWE-1236)',
      message: `Detected ${evidence.csvFormulaRisks.length} CSV file(s) with unescaped formula triggers ('=', '+', '-', '@'). Opening exported spreadsheets can lead to remote code execution.`,
      evidencePath: evidence.csvFormulaRisks[0].file,
      fixHint: "Sanitize cell values by prepending a single quote (') to dangerous formula trigger characters.",
      autoFixable: false
    });
  }

  return findings;
}

/**
 * Layer E: Architecture
 * @param {import('./types.js').ProjectEvidence} evidence 
 * @param {import('./types.js').Stage} stage 
 * @param {import('./types.js').PresetName} preset 
 * @returns {import('./types.js').AuditFinding[]}
 */
export function auditArchitecture(evidence, stage, preset) {
  const findings = [];

  if (evidence.structure.isRootPolluted) {
    findings.push({
      id: 'ARCH_ROOT_POLLUTED',
      layer: 'architecture',
      severity: 'warning',
      title: 'Polluted Root Directory',
      message: 'Multiple loose source code files detected in repository root. Clean architecture separates source into src/, lib/, or packages/.',
      fixHint: 'Move loose source files into src/ or packages/.',
      autoFixable: false
    });
  }

  if (evidence.isMonorepo && evidence.workspacePackages.length === 0) {
    findings.push({
      id: 'ARCH_EMPTY_MONOREPO_WORKSPACE',
      layer: 'architecture',
      severity: 'warning',
      title: 'Monorepo Workspace Configured Without Packages',
      message: 'Repository defines monorepo configuration but packages/ directory contains no packages.',
      fixHint: 'Add workspace packages or convert to single-repo mode.',
      autoFixable: false
    });
  }

  // Check Architecture representation (semantic headings, visual SVGs, or Mermaid diagrams)
  const hasArchSection = evidence.readmeContent &&
    /##\s*(architecture|how it works|como funciona|system architecture|design overview|system design|pipeline|arquitetura)/i.test(evidence.readmeContent);
  const hasArchSvg = evidence.svgFiles && evidence.svgFiles.some(f => /architecture\.svg|arch\.svg|machine\.svg|flow\.svg/i.test(f));
  const hasMermaidArch = evidence.hasMermaidDiagram || (evidence.readmeContent && /```mermaid[\s\S]*?(?:flowchart|graph|sequenceDiagram|classDiagram|stateDiagram)[\s\S]*?```/i.test(evidence.readmeContent));

  if (!hasArchSection && !hasArchSvg && !hasMermaidArch && preset !== 'profile' && stage !== 'seed') {
    findings.push({
      id: 'ARCH_MISSING_MAP',
      layer: 'architecture',
      severity: 'warning',
      title: 'Missing Architecture Section / Visual Map',
      message: 'No architecture map or schematic found in README.md or assets/. High-converting repositories provide an editorial schematic, physical machine explainer, or Mermaid workflow diagram.',
      fixHint: 'Run `repokeel identity` to generate architecture.svg and machine.svg, or `repokeel apply` to assemble the canonical Architecture section.',
      autoFixable: true
    });
  }

  // Check Source File Token Ceiling (< 5,000 tokens / 20 KB per file for AI agent maintainability)
  if (evidence.oversizedSourceFiles && evidence.oversizedSourceFiles.length > 0) {
    findings.push({
      id: 'ARCH_SOURCE_FILE_BLOAT',
      layer: 'architecture',
      severity: 'warning',
      title: 'Source File Exceeds Agent Token Ceiling (>5,000 tokens / 20 KB)',
      message: `Found ${evidence.oversizedSourceFiles.length} source file(s) exceeding 5,000 tokens (~20 KB): ${evidence.oversizedSourceFiles.slice(0, 3).map(f => `${f.file} (~${f.estimatedTokens} tokens)`).join(', ')}${evidence.oversizedSourceFiles.length > 3 ? '...' : ''}. Monolithic files degrade AI agent context windows and increase bug rates.`,
      evidencePath: evidence.oversizedSourceFiles[0].file,
      fixHint: 'Split monolithic files by single responsibility into submodules or extract helper functions.',
      autoFixable: false
    });
  }

  // Audit docs/codemap if present (Layer E & Layer B vocabulary drift)
  if (evidence.hasCodemap && evidence.rootDir) {
    const cmResult = auditCodemap(evidence.rootDir);
    if (!cmResult.passed) {
      for (const finding of cmResult.findings) {
        const isCollision = finding.includes('vocabulary collision');
        const isStale = finding.includes('stale');
        findings.push({
          id: isCollision ? 'CONTENT_VOCABULARY_DRIFT' : (isStale ? 'ARCH_CODEMAP_STALE' : 'ARCH_CODEMAP_INVALID'),
          layer: isCollision ? 'content' : 'architecture',
          severity: isCollision ? 'warning' : 'error',
          title: isCollision ? 'Vocabulary Drift Detected' : (isStale ? 'Stale Architectural Codemap' : 'Invalid Codemap Specification'),
          message: finding,
          evidencePath: 'docs/codemap/codemap.json',
          fixHint: 'Run `repokeel codemap build` or reconcile words vs names in docs/codemap/codemap.json.',
          autoFixable: false
        });
      }
    }
  }

  return findings;
}

/**
 * Layer F: Lifecycle
 * @param {import('./types.js').ProjectEvidence} evidence 
 * @param {import('./types.js').Stage} stage 
 * @returns {import('./types.js').AuditFinding[]}
 */
export function auditLifecycle(evidence, stage) {
  const findings = [];

  const hasStagedWorkflow = Boolean(
    evidence.hasStagedWorkflows ||
    (evidence.stagedWorkflows && evidence.stagedWorkflows.length > 0) ||
    (evidence.structure && evidence.structure.rootFiles && evidence.structure.rootFiles.includes('docs') &&
      evidence.docFiles && evidence.docFiles.some(f => /ci\.ya?ml(\.example)?$/i.test(f))) ||
    (evidence.structure && evidence.structure.rootFiles && evidence.structure.rootFiles.includes('.repokeel'))
  );

  if (!evidence.hasWorkflows && stage !== 'seed') {
    if (hasStagedWorkflow) {
      findings.push({
        id: 'LIFECYCLE_WORKFLOW_STAGED',
        layer: 'lifecycle',
        severity: 'info',
        title: 'CI Workflow Staged for Deployment',
        message: 'A CI workflow is staged in docs/ or .repokeel/. Ready to be committed to .github/workflows/ by a maintainer with GitHub Actions workflow OAuth scope.',
        fixHint: 'Move staged workflow file to .github/workflows/ci.yml using git with workflow scope.',
        autoFixable: false
      });
    } else {
      findings.push({
        id: 'LIFECYCLE_NO_CI',
        layer: 'lifecycle',
        severity: 'error',
        title: 'No CI Workflow Detected',
        message: 'No GitHub Actions workflow found in .github/workflows. Automated verification is essential for public repositories.',
        fixHint: 'Generate .github/workflows/ci.yml with `repokeel apply`.',
        autoFixable: true
      });
    }
  }

  // Check Fresh Clone / Untracked Empty Directory Hazard
  if (evidence.freshCloneHazards && evidence.freshCloneHazards.length > 0) {
    findings.push({
      id: 'LIFECYCLE_FRESH_CLONE_GATE',
      layer: 'lifecycle',
      severity: 'warning',
      title: 'Empty Untracked Directory Hazard',
      message: `Found ${evidence.freshCloneHazards.length} empty directory/directories without .gitkeep: ${evidence.freshCloneHazards.slice(0, 3).join(', ')}. Git does not track empty directories; tests assuming their existence will fail on fresh clones.`,
      evidencePath: evidence.freshCloneHazards[0],
      fixHint: 'Add .gitkeep to required empty directories or update scripts to use mkdir(parents=True) / fs.mkdir(..., { recursive: true }).',
      autoFixable: true
    });
  }

  const hasRenovate = evidence.structure.rootFiles.includes('renovate.json') ||
    evidence.structure.rootFiles.includes('.renovaterc.json') ||
    evidence.structure.rootFiles.includes('.github') && evidence.governanceFiles['.github/dependabot.yml'];

  if (!hasRenovate && (stage === 'community' || stage === 'governed')) {
    findings.push({
      id: 'LIFECYCLE_NO_DEPENDENCY_BOT',
      layer: 'lifecycle',
      severity: 'info',
      title: 'Missing Automated Dependency Updates',
      message: 'No Renovate or Dependabot configuration found. Maintenance degrades as dependencies age silently.',
      fixHint: 'Add renovate.json or .github/dependabot.yml.',
      autoFixable: true
    });
  }

  return findings;
}
