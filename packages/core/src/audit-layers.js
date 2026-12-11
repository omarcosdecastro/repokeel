/**
 * @fileoverview Architectural Layers Audit Rules (A through F)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { isStartSection, readOutline } from './readme-sections.js';
import { projectTextLines } from './markdown-gfm.js';
import { hasArchitectureDiagram } from './diagram-lint.js';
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
      message: 'No hero image detected near the start of the README or hero.svg at the root.',
      fixHint: 'Link a hero near the top of the README. Run `repokeel apply --preview` to review .repokeel/preview/assets/hero.svg.',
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
      fixHint: 'Run `repokeel apply --preview` and review .repokeel/preview/README.md.',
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
      message: `Found ${evidence.readmeH1Count} top-level headings. A canonical README has exactly one H1 for title/identity and H2 for sections.`,
      evidencePath: evidence.readmePath,
      fixHint: 'Keep one H1 for the title. Change section headings to H2 (##).',
      autoFixable: false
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
  const { headings, lines } = readOutline(evidence.readmeContent);
  const hasQuickStart = headings.some(h => h.level >= 2 && (isStartSection(h) ||
    /\b(?:quick\s*start|getting\s*started|comece\s*aqui|instalação|installation)\b/iu.test(h.title)));
  if (!hasQuickStart && preset !== 'profile') {
    findings.push({
      id: 'CONTENT_NO_QUICK_START',
      layer: 'content',
      severity: 'warning',
      title: 'Missing Quick Start Section',
      message: 'No Quick Start heading detected in the README.',
      evidencePath: evidence.readmePath,
      fixHint: 'Add a Quick Start section with a tested command and its expected output.',
      autoFixable: false
    });
  }

  // Check placeholder words
  const placeholderMatch = projectTextLines(lines).join('\n').match(/\b(TODO|TBD|Coming soon|Lorem ipsum)\b/i);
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
        fixHint: 'Link the badge to a verified build or remove it.',
        autoFixable: false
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
        fixHint: 'Remove the profile widget from the project README.',
        autoFixable: false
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
  const target = Object.hasOwn(STAGE_REQUIREMENTS, stage) ? stage : 'public';
  const manual = {
    LICENSE: 'Ask the rights holder to choose the license. If they choose MIT, run `repokeel apply --preview --license MIT` and verify the copyright notice.',
    CODEOWNERS: 'Add a CODEOWNERS rule for a confirmed person or team with write access.',
    'ADOPTERS.md': 'In ADOPTERS.md, list only confirmed adopters who gave permission.',
    'MAINTAINERS.md': 'Record agreed roles and public contacts in MAINTAINERS.md.',
    'GOVERNANCE.md': 'Document who approves changes and releases in GOVERNANCE.md.',
    'CONTRIBUTOR_LADDER.md': 'Describe actual roles and selection criteria in CONTRIBUTOR_LADDER.md.'
  };

  for (const requiredFile of STAGE_REQUIREMENTS[target]) {
    if (!evidence.governanceFiles[requiredFile]) {
      const isCritical = requiredFile === 'LICENSE' || requiredFile === '.gitignore' || requiredFile === 'SECURITY.md';
      findings.push({
        id: `GOVERNANCE_MISSING_${requiredFile.replace(/[^A-Z0-9]/gi, '_').toUpperCase()}`,
        layer: 'governance',
        severity: isCritical ? 'error' : 'warning',
        title: `Missing Governance File: ${requiredFile}`,
        message: `The '${target}' stage requires ${requiredFile}.`,
        evidencePath: requiredFile,
        fixHint: manual[requiredFile] || `Run \`repokeel apply --preview --stage ${target}\` and review .repokeel/preview/${requiredFile}.`,
        autoFixable: !manual[requiredFile]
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
  const hasMermaidArch = evidence.hasMermaidDiagram || (evidence.readmeContent && hasArchitectureDiagram(evidence.readmeContent));

  if (!hasArchSection && !hasArchSvg && !hasMermaidArch && preset !== 'profile' && stage !== 'seed') {
    findings.push({
      id: 'ARCH_MISSING_MAP',
      layer: 'architecture',
      severity: 'warning',
      title: 'Missing Architecture Section / Visual Map',
      message: 'No architecture section or diagram detected.',
      evidencePath: evidence.readmePath || 'README.md',
      fixHint: 'Add an Architecture section describing the main modules. Check `repokeel apply --preview` for a diagram if source folders are present.',
      autoFixable: false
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
    evidence.docFiles?.some(f => /(?:^|\/)ci\.ya?ml(\.example)?$/i.test(f))
  );

  if (!evidence.hasWorkflows && stage !== 'seed') {
    if (hasStagedWorkflow) {
      findings.push({
        id: 'LIFECYCLE_WORKFLOW_STAGED',
        layer: 'lifecycle',
        severity: 'info',
        title: 'Possible CI Workflow Draft',
        message: 'A possible CI workflow was found outside .github/workflows/.',
        fixHint: 'Review the workflow and its permissions before adding it to .github/workflows/.',
        autoFixable: false
      });
    } else {
      findings.push({
        id: 'LIFECYCLE_NO_CI',
        layer: 'lifecycle',
        severity: 'error',
        title: 'No CI Workflow Detected',
        message: 'No GitHub Actions workflow detected.',
        evidencePath: '.github/workflows',
        fixHint: 'Run `repokeel apply --preview`. If no CI draft appears, add .github/workflows/ci.yml to run a tested project check.',
        autoFixable: false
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
      fixHint: 'Add .gitkeep to required directories or create them in setup scripts.',
      autoFixable: false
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
      message: 'No Renovate or Dependabot configuration detected.',
      fixHint: `Run \`repokeel apply --preview --stage ${stage}\` and review .repokeel/preview/renovate.json.`,
      autoFixable: true
    });
  }

  return findings;
}
