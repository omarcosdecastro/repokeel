/**
 * @fileoverview High-Signal File Path Scorer & Noise Filter
 * Adapted from calchiwo/ExplainThisRepo (commit d416e44, MIT License)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Noise extensions and directory markers that provide low or zero architectural signal.
 */
const NOISE_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico', '.webp',
  '.mp4', '.mov', '.avi', '.mkv',
  '.zip', '.tar', '.gz', '.7z', '.rar',
  '.lock', '.min.js', '.min.css', '.map'
]);

const NOISE_DIR_SEGMENTS = [
  '/dist/', '/build/', '/.git/', '/node_modules/', '/coverage/',
  '/.next/', '/.turbo/', '/.venv/', '/venv/', '/__pycache__/'
];

/**
 * Checks whether a relative path represents a low-signal noise file.
 * @param {string} filePath 
 * @returns {boolean}
 */
export function isNoisePath(filePath) {
  if (!filePath || typeof filePath !== 'string') return true;
  const p = filePath.toLowerCase().replace(/\\/g, '/');

  // Directory segment check
  const padded = '/' + p + '/';
  for (const seg of NOISE_DIR_SEGMENTS) {
    if (padded.includes(seg)) return true;
  }
  if (p.startsWith('dist/') || p.startsWith('build/') || p.startsWith('node_modules/')) {
    return true;
  }

  // Exact noise filenames
  const basename = p.split('/').pop() || '';
  if (basename === 'package-lock.json' || basename === 'pnpm-lock.yaml' || basename === 'yarn.lock') {
    return true;
  }
  if (basename.endsWith('.min.js') || basename.endsWith('.min.css') || basename.endsWith('.map') || basename.endsWith('.lock')) {
    return true;
  }

  // Extension check
  const dotIdx = basename.lastIndexOf('.');
  if (dotIdx !== -1) {
    const ext = basename.slice(dotIdx);
    if (NOISE_EXTENSIONS.has(ext)) return true;
  }

  return false;
}

/** Return the static role of a CMake or Bazel file by basename. */
export function nativeBuildRole(basename) {
  switch (basename.toLowerCase()) {
    case 'cmakelists.txt': return 'CMake build configuration.';
    case 'module.bazel': return 'Bazel module definition.';
    case 'build.bazel': return 'Bazel package build definition.';
  }
}

/** Match workflow configuration filenames exactly, including case. */
export function workflowConfigRole(basename) {
  switch (basename) {
    case 'wmill.yaml': return 'Windmill workspace configuration.';
    case 'trigger.config.ts':
    case 'trigger.config.js':
    case 'trigger.config.mjs': return 'Trigger.dev project configuration.';
  }
}

/**
 * Scores a file path by empirical architectural importance (0 to 100).
 * Manifests, Schemas & Root Build Files: 100
 * Documentation Roots: 90
 * Primary Entrypoints: 85
 * Servers & Applications: 80
 * Orchestration, CI & Nested Build Files: 75
 * Tooling & Configs: 70
 * Core Source Modules: 60
 * Tests: 40
 * Generic / Fallback: 10
 *
 * @param {string} filePath 
 * @returns {number} Score from 0 to 100
 */
export function scoreFilePath(filePath) {
  if (!filePath || typeof filePath !== 'string') return 0;
  if (isNoisePath(filePath)) return 0;

  const normalized = filePath.replace(/\\/g, '/');
  const filename = normalized.slice(normalized.lastIndexOf('/') + 1);
  const p = normalized.toLowerCase();
  const basename = filename.toLowerCase();

  // Large native workspaces can have a build file in every package.
  if (nativeBuildRole(basename)) return p === basename ? 100 : 75;

  // 1. Primary Manifests (Score: 100)
  if (
    basename === 'package.json' ||
    basename === 'pnpm-workspace.yaml' ||
    basename === 'pyproject.toml' ||
    basename === 'cargo.toml' ||
    basename === 'go.mod' ||
    basename === 'requirements.txt' ||
    basename === 'setup.py' ||
    basename === 'pom.xml' ||
    basename === 'build.gradle'
  ) {
    return 100;
  }

  // 2. Documentation Roots & Governance (Score: 90)
  if (
    basename === 'readme.md' ||
    basename === 'readme' ||
    basename === 'agents.md' ||
    basename === 'claude.md' ||
    basename === 'gemini.md' ||
    basename === 'explain.md' ||
    p === 'docs/index.md'
  ) {
    return 90;
  }

  // 3. Primary Executable & CLI Entrypoints (Score: 85)
  if (
    basename === 'cli.js' ||
    basename === 'cli.ts' ||
    basename === 'cli.py' ||
    basename === '__main__.py' ||
    basename === 'main.py' ||
    basename === 'main.go' ||
    basename === 'main.rs' ||
    basename === 'repokeel.js'
  ) {
    return 85;
  }

  // 4. Server & Application Entrypoints (Score: 80)
  if (
    basename === 'index.js' ||
    basename === 'index.ts' ||
    basename === 'server.js' ||
    basename === 'server.ts' ||
    basename === 'app.js' ||
    basename === 'app.ts' ||
    basename === 'mod.ts'
  ) {
    return 80;
  }

  // 5. Container & Infrastructure Orchestration (Score: 75)
  if (
    basename === 'dockerfile' ||
    basename === 'compose.yml' ||
    basename === 'docker-compose.yml' ||
    p.startsWith('.github/workflows/')
  ) {
    return 75;
  }

  // 6. Build Configurations & Tooling (Score: 70)
  if (
    workflowConfigRole(filename) ||
    basename === 'tsconfig.json' ||
    basename === 'vite.config.ts' ||
    basename === 'vite.config.js' ||
    basename === 'next.config.js' ||
    basename === 'next.config.mjs' ||
    basename === 'vercel.json' ||
    basename === 'turbo.json'
  ) {
    return 70;
  }

  // 7. Core Source Directory Modules (Score: 60)
  if (
    p.startsWith('src/') ||
    p.startsWith('lib/') ||
    p.startsWith('packages/') ||
    p.startsWith('apps/') ||
    p.startsWith('app/')
  ) {
    return 60;
  }

  // 8. Test Suites (Score: 40)
  if (
    p.startsWith('test/') ||
    p.startsWith('tests/') ||
    p.includes('.test.') ||
    p.includes('.spec.')
  ) {
    return 40;
  }

  return 10;
}

/**
 * Filters and ranks a list of candidate file paths, returning the top high-signal files.
 * @param {string[]} paths 
 * @param {number} [limit=7] 
 * @returns {Array<{ path: string, score: number }>}
 */
export function pickHighSignalFiles(paths, limit = 7) {
  if (!Array.isArray(paths)) return [];

  const scored = [];
  for (const p of paths) {
    if (isNoisePath(p)) continue;
    const score = scoreFilePath(p);
    if (score > 0) {
      scored.push({ path: p, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  return scored.slice(0, limit);
}
