/**
 * @fileoverview Canonical Repo Map Generator
 * Adapted from calchiwo/ExplainThisRepo (commit d416e44, MIT License)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import path from 'node:path';
import { nativeBuildRole, pickHighSignalFiles, workflowConfigRole } from './signal-scorer.js';
import { detectTechStack } from './stack-detector.js';

const WORKSPACE_CONFIGS = ['pnpm-workspace.yaml', 'lerna.json', 'nx.json', 'turbo.json'];
const SOURCE_DIRS = ['src', 'lib', 'app', 'bin'];
const SECONDARY_DIRS = ['node_modules', 'dist', 'build', '.turbo', '.next', 'coverage'];
const LOCKFILES = ['bun.lock', 'bun.lockb', 'Cargo.lock', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock'];
const TEST_PATH = /^(?:test|tests|__tests__|spec|specs)\/|\.(?:test|spec)\./;

function relativeEvidencePath(file, root) {
  if (typeof file !== 'string' || !file.trim()) return undefined;
  if (path.isAbsolute(file)) {
    if (!root) return undefined;
    file = path.relative(root, file);
  }
  const relative = file.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/$/, '');
  if (/^(?:\/|[a-z]:)/i.test(relative) || relative.split('/').some(part => part === '..' || part === '.')) {
    return undefined;
  }
  return relative || undefined;
}

function inDirectory(file, directory) {
  return file.startsWith(directory + '/') ? file : directory + '/' + file;
}

function fileRole(file) {
  const filename = path.posix.basename(file);
  const buildRole = nativeBuildRole(filename);
  if (buildRole) return buildRole;
  const basename = filename.toLowerCase();
  if (basename === 'package.json') return 'Node.js package manifest.';
  if (basename === 'pnpm-workspace.yaml') return 'pnpm workspace configuration.';
  if (basename === 'pyproject.toml') return 'Python project configuration.';
  if (basename === 'cargo.toml') return 'Rust crate or workspace manifest.';
  if (basename === 'go.mod') return 'Go module manifest.';
  if (/^readme(?:\.md|\.markdown)?$/.test(basename)) return 'Repository documentation.';
  if (basename === 'agents.md') return 'Instructions for coding agents.';
  if (basename === 'claude.md' || basename === 'gemini.md') return 'Agent context file.';
  if (basename === 'security.md') return 'Security policy file.';
  if (file.startsWith('.github/workflows/')) return 'GitHub Actions workflow definition.';
  const workflowRole = workflowConfigRole(filename);
  if (workflowRole) return workflowRole;
  if (TEST_PATH.test(file)) return 'Test file by path convention.';
  return 'Repository file.';
}

/**
 * Generates a clean, factual, deterministic REPO_MAP.md from repository evidence.
 *
 * @param {import('./types.js').ProjectEvidence} evidence
 * @param {Object} [options]
 * @param {string[]} [options.allPaths] Optional list of all files in repository
 * @returns {string} Markdown text of REPO_MAP.md
 */
export function generateRepoMap(evidence, options = {}) {
  const normalize = file => relativeEvidencePath(file, evidence.rootDir);
  const rootFiles = (evidence.structure?.rootFiles ?? []).map(normalize).filter(Boolean);
  const topDirs = (evidence.topDirs ?? []).map(normalize).filter(Boolean);
  const paths = (options.allPaths ?? []).map(normalize).filter(Boolean);
  const manifest = normalize(evidence.manifestPath);
  const readme = normalize(evidence.readmePath);
  const workflows = (evidence.workflowFiles ?? []).map(normalize).filter(Boolean)
    .map(file => inDirectory(file, '.github/workflows'));
  const docs = (evidence.docFiles ?? []).map(normalize).filter(Boolean)
    .map(file => inDirectory(file, 'docs'));
  const tests = (evidence.testPaths ?? []).map(normalize).filter(Boolean);
  const packageDirs = (evidence.workspacePackages ?? []).map(normalize).filter(Boolean)
    .map(dir => dir.includes('/') ? dir : inDirectory(dir, 'packages'));
  const governance = ['AGENTS.md', 'SECURITY.md', 'CLAUDE.md', 'GEMINI.md']
    .filter(file => evidence.governanceFiles?.[file]);
  const inventory = new Set([...rootFiles, ...paths, ...workflows, ...docs, ...tests, ...governance]);
  if (manifest) inventory.add(manifest);
  if (readme) inventory.add(readme);

  const pathList = [...inventory];
  const directories = new Set([...topDirs, ...packageDirs]);
  const files = pathList.filter(file => !directories.has(file));
  const topFiles = pickHighSignalFiles(files, 7);
  const workspaceConfigs = [
    ...WORKSPACE_CONFIGS.filter(file => inventory.has(file)),
    ...files.filter(file => nativeBuildRole(file))
  ];
  const hasDirectory = dir => directories.has(dir) || pathList.some(file => file.startsWith(dir + '/'));
  const sourceDirs = SOURCE_DIRS.filter(hasDirectory);
  const readmeFile = readme ?? pathList.find(file => /^readme(?:\.md|\.markdown)?$/i.test(file));
  const governancePaths = ['AGENTS.md', readmeFile, 'SECURITY.md', 'CLAUDE.md', 'GEMINI.md']
    .filter(file => inventory.has(file));
  const hasWorkflows = evidence.hasWorkflows || pathList.some(file => /^\.github\/workflows\/.+\.ya?ml$/i.test(file));
  const hasTests = evidence.hasTests || tests.length > 0 || pathList.some(file => TEST_PATH.test(file));
  const stack = detectTechStack(evidence, pathList);
  const lines = [`# Repo Map: ${evidence.name || 'Repository'}`, ''];

  if (evidence.description) lines.push(`> ${evidence.description}`, '');
  const stackParts = [];
  if (stack.languages.length > 0) stackParts.push(`**Languages:** ${stack.languages.join(', ')}`);
  if (stack.packageManagers.length > 0) stackParts.push(`**Package Manager:** ${stack.packageManagers.join(', ')}`);
  if (stack.frameworks.length > 0) stackParts.push(`**Frameworks:** ${stack.frameworks.join(', ')}`);
  if (stack.infrastructure.length > 0) stackParts.push(`**Infrastructure:** ${stack.infrastructure.join(', ')}`);
  if (stackParts.length > 0) lines.push(stackParts.join(' | '), '');

  if (stack.tooling.length > 0) lines.push(`**Tooling signals:** ${stack.tooling.join(', ')}`, '');

  lines.push('## Start Here', '');
  for (const { path: file } of topFiles) {
    lines.push(`- **\`${file}\`**: ${fileRole(file)}`);
  }
  if (!topFiles.length) lines.push('- Unknown. No files ranked from the available evidence.');

  lines.push('', '## Main Flow', '');
  if (manifest) lines.push(`- Project manifest detected at \`${manifest}\`.`);
  if (packageDirs.length) lines.push('- Package directories with manifests were detected.');
  if (hasWorkflows) lines.push('- GitHub Actions workflow definitions detected. Workflow triggers and branch requirements are unknown.');
  if (hasTests) lines.push('- Test paths or configuration signals detected. Test execution and coverage are unknown.');
  lines.push('- Application runtime flow is unknown from the available evidence.');

  lines.push('', '## Important Files', '', '### Manifests & Workspaces');
  for (const file of new Set([manifest, ...workspaceConfigs].filter(Boolean))) {
    lines.push(`- \`${file}\`: ${fileRole(file)}`);
  }
  if (!manifest && !workspaceConfigs.length) lines.push('- Unknown. No project manifest or workspace configuration detected.');

  lines.push('', '### Core Runtime & Interfaces');
  for (const dir of packageDirs.slice(0, 5)) lines.push(`- \`${dir}/\`: Detected package directory.`);
  for (const dir of sourceDirs) lines.push(`- \`${dir}/\`: Detected directory with a conventional source name.`);
  if (!packageDirs.length && !sourceDirs.length) lines.push('- Unknown. No conventional source directory or package directory detected.');

  lines.push('', '### Governance & Invariants');
  for (const file of governancePaths) lines.push(`- \`${file}\`: ${fileRole(file)}`);
  if (!governancePaths.length) lines.push('- Unknown. No README or governance files detected for this section.');

  lines.push('', '## Architecture', '');
  if (evidence.isMonorepo || packageDirs.length) {
    lines.push(`- Detected monorepo signals. Package directories detected: ${packageDirs.length}.`);
  }
  lines.push('- Component boundaries and dependencies are unknown from the available evidence.');

  lines.push('', '## Ignore First', '');
  const secondaryDirs = SECONDARY_DIRS.filter(hasDirectory);
  const lockfiles = LOCKFILES.filter(file => inventory.has(file));
  for (const dir of secondaryDirs) lines.push(`- \`${dir}/\`: Conventional dependency, build, or cache directory.`);
  for (const file of lockfiles) lines.push(`- \`${file}\`: Dependency lockfile.`);
  if (!secondaryDirs.length && !lockfiles.length) lines.push('- No conventional dependency, build, cache, or lockfile paths detected.');

  lines.push('', '## Open Questions', '');
  if (!hasTests) lines.push('- No automated test suite detected. How should behavioral regressions be verified?');
  if (!hasWorkflows) lines.push('- No GitHub Actions workflows detected. Which automation verifies changes?');
  if (evidence.structure?.isRootPolluted) lines.push('- Multiple loose files in root. Which files are project entrypoints?');
  lines.push('- Which checks, if any, are required before changes can merge?', '');

  return lines.join('\n');
}
