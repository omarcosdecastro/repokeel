/**
 * @fileoverview Canonical Repo Map Generator
 * Adapted from calchiwo/ExplainThisRepo (commit d416e44, MIT License)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { pickHighSignalFiles } from './signal-scorer.js';
import { detectTechStack } from './stack-detector.js';

/**
 * Generates a clean, factual, deterministic REPO_MAP.md from repository evidence.
 *
 * @param {import('./types.js').ProjectEvidence} evidence 
 * @param {Object} [options]
 * @param {string[]} [options.allPaths] Optional list of all files in repository
 * @returns {string} Markdown text of REPO_MAP.md
 */
export function generateRepoMap(evidence, options = {}) {
  const name = evidence.name || 'Repository';
  const desc = evidence.description || 'Verified repository managed with RepoKeel';
  const allPaths = options.allPaths || (evidence.structure && evidence.structure.rootFiles) || [];

  // Compute tech stack and high-signal files
  const stack = detectTechStack(evidence, allPaths);
  const candidates = [];

  // Collect candidate paths from evidence
  if (evidence.structure && Array.isArray(evidence.structure.rootFiles)) {
    candidates.push(...evidence.structure.rootFiles);
  }
  if (Array.isArray(evidence.workflowFiles)) {
    candidates.push(...evidence.workflowFiles);
  }
  if (Array.isArray(evidence.docFiles)) {
    candidates.push(...evidence.docFiles);
  }
  if (Array.isArray(evidence.testPaths)) {
    candidates.push(...evidence.testPaths);
  }
  if (Array.isArray(evidence.workspacePackages)) {
    for (const pkg of evidence.workspacePackages) {
      candidates.push(`${pkg}/package.json`);
      candidates.push(`${pkg}/src/index.js`);
    }
  }

  // Ensure common key files are evaluated if they exist
  const coreFiles = ['AGENTS.md', 'README.md', 'package.json', 'pnpm-workspace.yaml', 'pyproject.toml', 'Cargo.toml', 'go.mod'];
  for (const cf of coreFiles) {
    if (evidence.governanceFiles && evidence.governanceFiles[cf]) candidates.push(cf);
  }

  const topFiles = pickHighSignalFiles(candidates.length > 0 ? candidates : allPaths, 7);

  // Fallback to minimal sensible defaults if candidate list is sparse
  if (topFiles.length === 0) {
    if (evidence.manifestPath) topFiles.push({ path: evidence.manifestPath, score: 100 });
    if (evidence.readmePath) topFiles.push({ path: evidence.readmePath, score: 90 });
    topFiles.push({ path: 'AGENTS.md', score: 90 });
  }

  const lines = [];

  // Header
  lines.push(`# Repo Map: ${name}`);
  lines.push('');
  lines.push(`> ${desc}`);
  lines.push('');

  // Tech Stack Summary pill
  const stackParts = [];
  if (stack.languages.length > 0) stackParts.push(`**Languages:** ${stack.languages.join(', ')}`);
  if (stack.packageManagers.length > 0) stackParts.push(`**Package Manager:** ${stack.packageManagers.join(', ')}`);
  if (stack.frameworks.length > 0) stackParts.push(`**Frameworks:** ${stack.frameworks.join(', ')}`);
  if (stack.infrastructure.length > 0) stackParts.push(`**Infrastructure:** ${stack.infrastructure.join(', ')}`);

  if (stackParts.length > 0) {
    lines.push(stackParts.join(' | '));
    lines.push('');
  }

  // Section 1: Start Here
  lines.push('## Start Here');
  lines.push('');
  for (const item of topFiles) {
    const reason = describeFileRole(item.path, evidence);
    lines.push(`- **\`${item.path}\`**: ${reason}`);
  }
  lines.push('');

  // Section 2: Main Flow
  lines.push('## Main Flow');
  lines.push('');
  if (evidence.isMonorepo) {
    lines.push('1. **Workspace Coordination**: Packages are linked via workspace configuration and compiled/tested as an integrated unit.');
  }
  if (evidence.hasWorkflows) {
    lines.push('2. **Automated Verification**: GitHub Actions workflows validate builds, test suites, and audit governance on every pull request.');
  }
  if (evidence.hasTests) {
    lines.push('3. **Test Invariant Gate**: Unit and integration test suites enforce red-green verification before changes land on the default branch.');
  } else {
    lines.push('1. **Primary Execution**: Inspect entrypoints and manifest scripts to execute standard tasks.');
  }
  lines.push('');

  // Section 3: Important Files
  lines.push('## Important Files');
  lines.push('');
  lines.push('### Manifests & Workspaces');
  if (evidence.manifestPath) lines.push(`- \`${evidence.manifestPath}\`: Project dependencies, metadata, and runnable scripts.`);
  if (evidence.isMonorepo) lines.push(`- \`pnpm-workspace.yaml\` (or workspace config): Declares workspace package boundaries.`);
  lines.push('');

  lines.push('### Core Runtime & Interfaces');
  if (evidence.workspacePackages && evidence.workspacePackages.length > 0) {
    for (const pkg of evidence.workspacePackages.slice(0, 5)) {
      lines.push(`- \`${pkg}\`: Workspace package module.`);
    }
  } else {
    lines.push(`- \`src/\` (or \`lib/\`): Core application or library implementation.`);
  }
  lines.push('');

  lines.push('### Governance & Invariants');
  lines.push(`- \`AGENTS.md\`: Operational brief and subagent freshness invariants for AI coding assistants.`);
  lines.push(`- \`README.md\`: Canonical project homepage and 12-section architecture hub.`);
  if (evidence.governanceFiles && evidence.governanceFiles['SECURITY.md']) {
    lines.push(`- \`SECURITY.md\`: Vulnerability disclosure process and security invariants.`);
  }
  lines.push('');

  // Section 4: Architecture & Boundaries
  lines.push('## Architecture');
  lines.push('');
  if (evidence.isMonorepo) {
    lines.push(`- **Monorepo Architecture**: Partitioned into ${evidence.workspacePackages.length} independent workspace packages under \`packages/\`.`);
  } else {
    lines.push('- **Single Package Architecture**: Clean separation between manifests, source code, and test suites.');
  }
  lines.push('- **Governance Layering**: Distinct separation between Identity, Content, Signal, Governance, Architecture, and Lifecycle.');
  lines.push('');

  // Section 5: Ignore First
  lines.push('## Ignore First');
  lines.push('');
  lines.push('- `node_modules/` or package caches: Third-party dependencies installed by package managers.');
  lines.push('- `dist/`, `build/`, `.turbo/`, `.next/`: Ephemeral compilation artifacts and cache directories.');
  lines.push('- `*-lock.yaml`, `package-lock.json`: Machine-generated dependency lockfiles.');
  lines.push('- Test fixture directories: Synthetic mock repositories used exclusively for automated test verification.');
  lines.push('');

  // Section 6: Open Questions
  lines.push('## Open Questions');
  lines.push('');
  const openQuestions = [];
  if (!evidence.hasTests) {
    openQuestions.push('No automated test suite detected. How should behavioral regressions be verified?');
  }
  if (!evidence.hasWorkflows) {
    openQuestions.push('No CI workflows found in `.github/workflows`. What automation gates pull requests?');
  }
  if (evidence.structure && evidence.structure.isRootPolluted) {
    openQuestions.push('Multiple loose files in root. Can they be consolidated into `src/` or `packages/`?');
  }

  if (openQuestions.length > 0) {
    for (const q of openQuestions) {
      lines.push(`- ${q}`);
    }
  } else {
    lines.push('- None. All primary architectural signals (manifests, tests, workflows, governance) are grounded and verified.');
  }
  lines.push('');

  return lines.join('\n');
}

/**
 * Returns a 1-sentence description of a file's role in the repository.
 * @param {string} filePath 
 * @param {import('./types.js').ProjectEvidence} evidence 
 * @returns {string}
 */
function describeFileRole(filePath, evidence) {
  const p = filePath.toLowerCase().replace(/\\/g, '/');
  const basename = p.split('/').pop() || '';

  if (basename === 'package.json') return 'Defines workspace metadata, dependencies, and test/build scripts.';
  if (basename === 'pnpm-workspace.yaml') return 'Declares monorepo package boundaries and shared workspaces.';
  if (basename === 'pyproject.toml') return 'Configures Python packaging, build system, and project tools.';
  if (basename === 'cargo.toml') return 'Declares Rust crate dependencies, targets, and edition.';
  if (basename === 'go.mod') return 'Defines Go module path and dependency requirements.';
  if (basename === 'readme.md') return 'The front door of the repository, providing quick start and hub documentation.';
  if (basename === 'agents.md') return 'Instructions and subagent freshness invariants for AI coding assistants.';
  if (basename === 'claude.md' || basename === 'gemini.md') return 'Platform-specific agent activation context stub.';
  if (basename === 'repokeel.js' || basename === 'cli.js' || basename === 'cli.ts') return 'Command-line interface entrypoint and argument parser.';
  if (basename === 'index.js' || basename === 'index.ts') return 'Public API exports and core module entrypoint.';
  if (p.startsWith('.github/workflows/')) return 'Automated continuous integration and release pipeline.';
  if (p.includes('test')) return 'Automated regression test suite verifying behavioral invariants.';

  return 'Primary architectural component providing essential project capabilities.';
}
