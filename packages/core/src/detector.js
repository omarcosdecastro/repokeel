/**
 * @fileoverview RepoKeel Core Evidence Detector
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs/promises';
import { getRequiredFilesForStage, hasProjectScript } from '@repokeel/governance';
import path from 'node:path';
import { lintMermaidBlocks, lintSvgContent } from './diagram-lint.js';
import { detectCsvFormulaInjection } from './sanitizer.js';
import { headingSlugs } from './markdown-gfm.js';
import { readProjectTools } from './project-tooling.js';
import { readProjectLicense } from './project-license.js';

export { lintMermaidBlocks, lintSvgContent };

/**
 * Checks if a file or directory exists.
 * @param {string} targetPath 
 * @returns {Promise<boolean>}
 */
export async function pathExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Parse badges from markdown content.
 * @param {string} content 
 * @returns {import('./types.js').BadgeEvidence[]}
 */
export function extractBadges(content) {
  const badges = [];
  // Regex to match markdown images: [![alt](img_url)](target_url) or ![alt](img_url)
  const badgeRegex = /\[!\[([^\]]*)\]\(([^)]+)\)\]\(([^)]+)\)|!\[([^\]]*)\]\(([^)]+)\)/g;
  let match;

  while ((match = badgeRegex.exec(content)) !== null) {
    const raw = match[0];
    const alt = match[1] || match[4] || '';
    const imgUrl = match[2] || match[5] || '';
    const linkUrl = match[3] || '';
    const combined = `${imgUrl} ${linkUrl} ${alt}`.toLowerCase();

    /** @type {import('./types.js').BadgeEvidence['type']} */
    let type = 'other';
    if (/github-readme-stats|streak-stats|github-profile-trophy|activity-graph/.test(combined)) {
      type = 'profile';
    } else if (/workflow|actions|ci|build|travis|circleci/.test(combined)) {
      type = 'build';
    } else if (/coverage|codecov|coveralls/.test(combined)) {
      type = 'coverage';
    } else if (/npm|version|pypi|crates|release|v\d+/.test(combined)) {
      type = 'version';
    } else if (/license/.test(combined)) {
      type = 'license';
    } else if (/download|downloads|installs/.test(combined)) {
      type = 'downloads';
    }

    badges.push({ alt, url: imgUrl, raw, type });
  }

  return badges;
}

/**
 * Extracts GitHub-compatible heading slugs from markdown content.
 * Same rules as GitHub (Unicode letters kept, repeats get -1); see markdown-gfm.js.
 * @param {string} markdown 
 * @returns {Set<string>}
 */
export function extractHeadingSlugs(markdown) {
  return headingSlugs(markdown);
}

/**
 * Extracts relative markdown links and checks if they exist on disk, including verifying
 * in-page heading anchors (#target-anchor) when referencing markdown files.
 * Adapted from Docusaurus brokenLinks algorithm.
 * @param {string} content 
 * @param {string} baseDir 
 * @returns {Promise<string[]>} List of broken relative link paths
 */
export async function findBrokenRelativeLinks(content, baseDir) {
  const brokenLinks = [];
  // Matches [text](link) where link is not absolute http/https/mailto
  const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
  let match;

  while ((match = linkRegex.exec(content)) !== null) {
    const rawLink = match[2].trim();
    // Ignore external URLs and mailto
    if (/^(https?:\/\/|mailto:)/i.test(rawLink)) continue;

    // In-page anchor link e.g. [Quick Start](#quick-start)
    if (rawLink.startsWith('#')) {
      const anchor = rawLink.slice(1).toLowerCase();
      if (!anchor) continue;
      const slugs = extractHeadingSlugs(content);
      if (!slugs.has(anchor)) {
        brokenLinks.push(rawLink);
      }
      continue;
    }

    // Relative file link with optional anchor e.g. docs/architecture.md#layer-a
    const [cleanPath, anchor] = rawLink.split('?')[0].split('#');
    if (!cleanPath) continue;

    const resolved = path.resolve(baseDir, cleanPath);
    const exists = await pathExists(resolved);
    if (!exists) {
      brokenLinks.push(rawLink);
    } else if (anchor && /\.(md|markdown)$/i.test(cleanPath)) {
      try {
        const targetContent = await fs.readFile(resolved, 'utf8');
        const targetSlugs = extractHeadingSlugs(targetContent);
        if (!targetSlugs.has(anchor.toLowerCase())) {
          brokenLinks.push(rawLink);
        }
      } catch {
        brokenLinks.push(rawLink);
      }
    }
  }

  return brokenLinks;
}

/**
 * Extracts and verifies repo:// grounded claims in markdown content.
 * @param {string} content 
 * @param {string} baseDir 
 * @returns {Promise<Array<{ raw: string, filePath: string, startLine?: number, endLine?: number, valid: boolean, error?: string }>>}
 */
export async function verifyGroundedClaims(content, baseDir) {
  const claims = [];
  const claimRegex = /repo:\/\/([a-zA-Z0-9_\-\.\/]+)(?:#L(\d+)(?:-L(\d+))?)?/g;
  let match;

  while ((match = claimRegex.exec(content)) !== null) {
    const raw = match[0];
    const relPath = match[1];
    const startLine = match[2] ? parseInt(match[2], 10) : undefined;
    const endLine = match[3] ? parseInt(match[3], 10) : (startLine || undefined);

    const fullPath = path.resolve(baseDir, relPath);
    let valid = false;
    let error = undefined;

    try {
      const stats = await fs.stat(fullPath);
      if (!stats.isFile()) {
        error = `Target path '${relPath}' is a directory, not a file`;
      } else if (startLine !== undefined) {
        const fileContent = await fs.readFile(fullPath, 'utf8');
        const lineCount = fileContent.split('\n').length;
        if (startLine > lineCount || (endLine && endLine > lineCount)) {
          error = `Line range #L${startLine}${endLine ? '-L' + endLine : ''} exceeds file line count (${lineCount}) in ${relPath}`;
        } else {
          valid = true;
        }
      } else {
        valid = true;
      }
    } catch {
      error = `Referenced file '${relPath}' does not exist on disk`;
    }

    claims.push({ raw, filePath: relPath, startLine, endLine, valid, error });
  }

  return claims;
}

const IGNORED_SCAN_DIRS = new Set([
  'node_modules', '.git', '.repokeel', 'dist', 'build', '.next', '.turbo',
  'coverage', '.cache', 'fixtures'
]);
// Root dot-folders other than .github hold tool and agent state, not the project's source.
const isToolStateDir = (name) => name.startsWith('.') && name !== '.github';

/**
 * Scans the repository for oversized source files (>5,000 tokens / 20 KB),
 * empty untracked directories, and CSV formula injection triggers.
 */
async function scanRepoQualitySignals(rootDir) {
  const oversizedSourceFiles = [];
  const freshCloneHazards = [];
  const csvFormulaRisks = [];

  const SOURCE_EXT_REGEX = /\.(js|ts|jsx|tsx|py|go|rs|c|cpp|h|hpp|swift|java|rb|php)$/i;

  async function walk(currentDir, depth = 0) {
    if (depth > 6) return;
    let entries;
    try {
      entries = await fs.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    const hasGitKeep = entries.some(e => e.name === '.gitkeep');
    const visibleEntries = entries.filter(e => !e.name.startsWith('.') || e.name === '.github');
    if (visibleEntries.length === 0 && !hasGitKeep && depth > 0) {
      const rel = path.relative(rootDir, currentDir);
      if (rel && !rel.startsWith('.git') && !rel.startsWith('node_modules')) {
        freshCloneHazards.push(rel);
      }
      return;
    }

    for (const entry of visibleEntries) {
      if (IGNORED_SCAN_DIRS.has(entry.name) || isToolStateDir(entry.name)) continue;
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(rootDir, fullPath);

      if (entry.isDirectory()) {
        await walk(fullPath, depth + 1);
      } else if (entry.isFile()) {
        if (SOURCE_EXT_REGEX.test(entry.name) && !entry.name.endsWith('.min.js')) {
          try {
            const stat = await fs.stat(fullPath);
            if (stat.size > 20000) {
              oversizedSourceFiles.push({
                file: relPath,
                size: stat.size,
                estimatedTokens: Math.round(stat.size / 4)
              });
            }
          } catch {}
        } else if (entry.name.endsWith('.csv')) {
          try {
            const content = await fs.readFile(fullPath, 'utf8');
            const risks = detectCsvFormulaInjection(content, relPath);
            if (risks.length > 0) {
              csvFormulaRisks.push({
                file: relPath,
                violations: risks
              });
            }
          } catch {}
        }
      }
    }
  }

  await walk(rootDir, 0);

  return {
    oversizedSourceFiles: oversizedSourceFiles.sort((a, b) => b.size - a.size).slice(0, 10),
    freshCloneHazards: freshCloneHazards.slice(0, 10),
    csvFormulaRisks
  };
}

/** Top-level folder names, sorted. */
async function listTopDirs(root, rootFiles) {
  const dirs = [];
  for (const name of rootFiles) {
    try { if ((await fs.lstat(path.join(root, name))).isDirectory()) dirs.push(name); } catch { /* gone */ }
  }
  return dirs.sort();
}

/**
 * Detects all project evidence from a target directory.
 * @param {string} rootDir 
 * @returns {Promise<import('./types.js').ProjectEvidence>}
 */
export async function detectProject(rootDir) {
  const resolvedRoot = path.resolve(rootDir);
  let rootFiles = [];
  try {
    rootFiles = await fs.readdir(resolvedRoot);
  } catch (err) {
    throw new Error(`Cannot read directory: ${resolvedRoot}. Details: ${err.message}`);
  }

  const topDirs = await listTopDirs(resolvedRoot, rootFiles);

  // 1. Manifest detection
  let name = path.basename(resolvedRoot);
  let description = '';
  let version = undefined;
  /** @type {import('./types.js').ProjectEvidence['manifestType']} */
  let manifestType = 'unknown';
  let manifestPath = undefined;
  let packageJson = null;
  let author = undefined;

  if (rootFiles.includes('package.json')) {
    manifestType = 'node';
    manifestPath = path.join(resolvedRoot, 'package.json');
    try {
      const pkg = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
      packageJson = pkg;
      if (typeof pkg.name === 'string' && pkg.name.trim()) name = pkg.name.trim().replace(/\s+/g, ' ');
      if (typeof pkg.description === 'string') description = pkg.description.trim().replace(/\s+/g, ' ');
      if (typeof pkg.version === 'string') version = pkg.version.trim() || undefined;
      if (typeof pkg.author === 'string' && pkg.author.trim()) author = pkg.author.replace(/\s*[<(].*$/, '').trim();
      else if (pkg.author && typeof pkg.author.name === 'string') author = pkg.author.name.trim();
    } catch {}
  } else if (rootFiles.includes('pyproject.toml') || rootFiles.includes('setup.py')) {
    manifestType = 'python';
    manifestPath = path.join(resolvedRoot, rootFiles.includes('pyproject.toml') ? 'pyproject.toml' : 'setup.py');
  } else if (rootFiles.includes('go.mod')) {
    manifestType = 'go';
    manifestPath = path.join(resolvedRoot, 'go.mod');
  } else if (rootFiles.includes('Cargo.toml')) {
    manifestType = 'rust';
    manifestPath = path.join(resolvedRoot, 'Cargo.toml');
  }

  const tools = await readProjectTools(resolvedRoot, rootFiles, packageJson);
  if (manifestType === 'unknown' && tools.pytestSource) {
    manifestType = 'python';
    manifestPath = path.join(resolvedRoot, tools.pytestSource);
  }
  const manifestAuthor = author;

  // 2. License detection
  const license = await readProjectLicense(resolvedRoot, rootFiles);
  if (!author && license?.content) {
    const holder = license.content.match(/Copyright\s*(?:\(c\)|©)?\s*\d{4}(?:\s*[-–]\s*\d{4})?,?\s+([^\n]+)/i);
    if (holder) author = holder[1].replace(/\s*<.*$/, '').trim() || undefined;
  }

  // 3. Git detection
  const hasGit = rootFiles.includes('.git');
  let gitRemote = undefined;
  if (hasGit) {
    const gitConfigPath = path.join(resolvedRoot, '.git', 'config');
    if (await pathExists(gitConfigPath)) {
      try {
        const gitConfig = await fs.readFile(gitConfigPath, 'utf8');
        const remoteMatch = gitConfig.match(/url\s*=\s*(.+)/);
        if (remoteMatch) gitRemote = remoteMatch[1].trim();
      } catch {}
    }
  }

  // 4. Workflows detection
  const workflowsDir = path.join(resolvedRoot, '.github', 'workflows');
  let hasWorkflows = false;
  let workflowFiles = [];
  if (await pathExists(workflowsDir)) {
    try {
      const files = await fs.readdir(workflowsDir, { withFileTypes: true });
      workflowFiles = files.filter((f) => f.isFile() && /\.ya?ml$/i.test(f.name)).map((f) => f.name);
      hasWorkflows = workflowFiles.length > 0;
    } catch {}
  }

  // 5. Tests detection
  let hasTests = false;
  let testPaths = [];
  const testCandidateDirs = ['test', 'tests', '__tests__', 'spec', 'specs'];
  for (const dir of testCandidateDirs) {
    if (topDirs.includes(dir)) {
      hasTests = true;
      testPaths.push(dir);
    }
  }
  if (!hasTests && ['test', 'test:ci', 'test:unit'].some((name) => hasProjectScript(packageJson?.scripts, name))) {
    hasTests = true;
  }

  // 6. Docs detection
  let hasDocs = false;
  let docFiles = [];
  const docsDir = path.join(resolvedRoot, 'docs');
  if (await pathExists(docsDir)) {
    try {
      const dFiles = await fs.readdir(docsDir);
      docFiles = dFiles.filter(f => !f.startsWith('.'));
      hasDocs = docFiles.length > 0;
    } catch {}
  }

  // 6b. Codemap detection
  const hasCodemap = await pathExists(path.join(docsDir, 'codemap'));

  // 7. README detection & analysis
  const readmeFile = rootFiles.find(f => /^readme(\.md|\.markdown)?$/i.test(f));
  let hasReadme = false;
  let readmePath = undefined;
  let readmeContent = undefined;
  let readmeWordCount = 0;
  let readmeH1Count = 0;
  let badges = [];
  let brokenRelativeLinks = [];
  let groundedClaims = [];
  let mermaidLintFindings = [];

  if (readmeFile) {
    hasReadme = true;
    readmePath = readmeFile;
    readmeContent = await fs.readFile(path.join(resolvedRoot, readmeFile), 'utf8');
    const words = readmeContent.trim().split(/\s+/).filter(Boolean);
    readmeWordCount = words.length;

    // Strip code blocks before counting markdown headings
    const contentWithoutCode = readmeContent.replace(/```[\s\S]*?```/g, '');
    const h1Matches = contentWithoutCode.match(/^#\s+[^\n]+/gm);
    readmeH1Count = h1Matches ? h1Matches.length : 0;

    badges = extractBadges(readmeContent);
    brokenRelativeLinks = await findBrokenRelativeLinks(readmeContent, resolvedRoot);
    groundedClaims = await verifyGroundedClaims(readmeContent, resolvedRoot);
    mermaidLintFindings = lintMermaidBlocks(readmeContent);
  }

  // 8. Governance files detection
  const governanceChecks = [
    ...getRequiredFilesForStage('governed'), '.github/ISSUE_TEMPLATE', '.github/CODEOWNERS',
    '.github/CONTRIBUTING.md', 'docs/CONTRIBUTING.md'
  ];

  /** @type {Record<string, boolean>} */
  const governanceFiles = {};
  for (const item of governanceChecks) {
    const fullPath = path.join(resolvedRoot, item);
    governanceFiles[item] = await pathExists(fullPath);
  }

  // Normalize CODEOWNERS
  if (governanceFiles['.github/CODEOWNERS']) {
    governanceFiles['CODEOWNERS'] = true;
  }

  const contributingPath = ['.github/CONTRIBUTING.md', 'CONTRIBUTING.md', 'docs/CONTRIBUTING.md']
    .find((candidate) => governanceFiles[candidate]);

  if (contributingPath) governanceFiles['CONTRIBUTING.md'] = true;
  if (license) governanceFiles.LICENSE = true;

  // 9. Monorepo detection
  const workspaces = packageJson?.workspaces?.packages || packageJson?.workspaces;
  const isMonorepo = (Array.isArray(workspaces) && workspaces.some((w) => typeof w === 'string' && w.trim())) ||
    rootFiles.includes('pnpm-workspace.yaml') ||
    rootFiles.includes('lerna.json') ||
    rootFiles.includes('nx.json') ||
    rootFiles.includes('turbo.json') ||
    topDirs.includes('packages');

  let workspacePackages = [];
  if (isMonorepo) {
    const pkgsDir = path.join(resolvedRoot, 'packages');
    if (await pathExists(pkgsDir)) {
      try {
        const sub = await fs.readdir(pkgsDir, { withFileTypes: true });
        for (const dir of sub.filter((d) => d.isDirectory() && !d.name.startsWith('.'))) {
          const files = await fs.readdir(path.join(pkgsDir, dir.name));
          if (files.some((f) => ['package.json', 'Cargo.toml', 'go.mod', 'pyproject.toml', 'Package.swift'].includes(f))) {
            workspacePackages.push(dir.name);
          }
        }
      } catch {}
    }
  }

  // 10. Root directory pollution check
  // Non-config, non-dot source files loose in root
  const looseSourceFiles = rootFiles.filter(f => {
    return /\.(js|ts|jsx|tsx|py|go|rs|c|cpp|java)$/i.test(f) && !f.endsWith('.config.js') && !f.endsWith('.config.ts');
  });
  const isRootPolluted = looseSourceFiles.length > 3;

  // 11. SVG assets detection & linting
  const svgFiles = [];
  const svgLintFindings = [];
  const searchDirs = ['', 'assets', 'docs/assets', 'docs', 'img', 'images'];
  for (const dir of searchDirs) {
    const dirPath = dir ? path.join(resolvedRoot, dir) : resolvedRoot;
    if (await pathExists(dirPath)) {
      try {
        const entries = await fs.readdir(dirPath);
        for (const entry of entries) {
          if (entry.endsWith('.svg') && !entry.startsWith('.')) {
            const relFile = dir ? path.join(dir, entry) : entry;
            if (!svgFiles.includes(relFile)) {
              svgFiles.push(relFile);
              const content = await fs.readFile(path.join(resolvedRoot, relFile), 'utf8');
              const findings = lintSvgContent(content, relFile);
              if (findings.length > 0) {
                svgLintFindings.push({ file: relFile, findings });
              }
            }
          }
        }
      } catch {}
    }
  }

  // 12. Repo quality signals (oversized source files, empty untracked dirs, CSV formula injection)
  const repoSignals = await scanRepoQualitySignals(resolvedRoot);
  const hasMermaidDiagram = readmeContent ? /```mermaid[\s\S]*?(?:flowchart|graph|sequenceDiagram|classDiagram|stateDiagram)[\s\S]*?```/i.test(readmeContent) : false;
  const hasSemanticArchHeading = readmeContent ? /##\s*(?:architecture|how it works|como funciona|system architecture|design overview|system design|pipeline|arquitetura)/i.test(readmeContent) : false;

  return {
    rootDir: resolvedRoot,
    name,
    description,
    manifestType,
    manifestPath,
    version,
    license,
    hasGit,
    gitRemote,
    author,
    manifestAuthor,
    hasWorkflows,
    workflowFiles,
    hasTests,
    testPaths,
    hasDocs,
    docFiles,
    hasCodemap,
    codemapPath: hasCodemap ? 'docs/codemap/codemap.json' : undefined,
    hasReadme,
    readmePath,
    readmeContent,
    readmeWordCount,
    readmeH1Count,
    badges,
    brokenRelativeLinks,
    groundedClaims,
    mermaidLintFindings,
    svgFiles,
    svgLintFindings,
    governanceFiles,
    contributingPath,
    isMonorepo,
    workspacePackages,
    hasMermaidDiagram,
    hasSemanticArchHeading,
    oversizedSourceFiles: repoSignals.oversizedSourceFiles,
    freshCloneHazards: repoSignals.freshCloneHazards,
    csvFormulaRisks: repoSignals.csvFormulaRisks,
    scripts: packageJson && packageJson.scripts && typeof packageJson.scripts === 'object' ? { ...packageJson.scripts } : {},
    ...tools,
    topDirs,
    structure: {
      rootFiles,
      isRootPolluted
    }
  };
}
