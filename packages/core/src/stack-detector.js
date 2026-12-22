/**
 * @fileoverview Deterministic Tech Stack Detector
 * Adapted from calchiwo/ExplainThisRepo (commit d416e44, MIT License)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

// Package name, display label and optional configuration paths, in map order.
const TOOLING = [
  ['typescript', 'TypeScript', 'tsconfig.json'],
  ['jest', 'Jest'],
  ['vitest', 'Vitest'],
  ['@playwright/test', 'Playwright Test'],
  ['playwright', 'Playwright (library)'],
  ['@playwright/mcp', 'Playwright MCP'],
  ['axe-core', 'axe-core'],
  ['lighthouse', 'Lighthouse'],
  ['repomix', 'Repomix'],
  ['@ast-grep/cli', 'ast-grep'],
  ['@upstash/context7-mcp', 'Context7 MCP'],
  ['chrome-devtools-mcp', 'Chrome DevTools MCP'],
  ['agent-browser', 'agent-browser'],
  ['eslint', 'ESLint', '.eslintrc.json', 'eslint.config.js'],
  ['@changesets/cli', 'Changesets', '.changeset/config.json'],
  ['renovate', 'Renovate', 'renovate.json', '.github/renovate.json']
];

function declaresDependency(pkg, name) {
  return [pkg?.dependencies, pkg?.devDependencies].some(group =>
    group && typeof group === 'object' && !Array.isArray(group) &&
    Object.hasOwn(group, name) && typeof group[name] === 'string' && group[name].trim()
  );
}

/** Keep only known names. Dependency values may contain private URLs or paths. */
export function readToolingDependencies(pkg) {
  return TOOLING.map(([name]) => name).filter(name => declaresDependency(pkg, name));
}

/**
 * @typedef {Object} TechStackReport
 * @property {string[]} languages
 * @property {string[]} packageManagers
 * @property {string[]} frameworks
 * @property {string[]} infrastructure
 * @property {string[]} databases
 * @property {string[]} tooling
 */

/**
 * Detects the tech stack of a repository based on file paths and manifest evidence.
 * @param {import('./types.js').ProjectEvidence} evidence 
 * @param {string[]} [allPaths=[]] Optional full list of repository file paths
 * @returns {TechStackReport}
 */
export function detectTechStack(evidence = {}, allPaths = []) {
  const report = {
    languages: [],
    packageManagers: [],
    frameworks: [],
    infrastructure: [],
    databases: [],
    tooling: []
  };

  const pathSet = new Set((allPaths || []).map(p => p.toLowerCase().replace(/\\/g, '/')));

  // Add paths from evidence structure
  if (evidence.structure && Array.isArray(evidence.structure.rootFiles)) {
    for (const f of evidence.structure.rootFiles) {
      pathSet.add(f.toLowerCase().replace(/\\/g, '/'));
    }
  }
  if (Array.isArray(evidence.workflowFiles)) {
    for (const f of evidence.workflowFiles) {
      pathSet.add(f.toLowerCase().replace(/\\/g, '/'));
    }
  }

  // 1. Languages
  if (evidence.manifestType && evidence.manifestType !== 'unknown') {
    if (evidence.manifestType === 'node') report.languages.push('JavaScript');
    else if (evidence.manifestType === 'python') report.languages.push('Python');
    else if (evidence.manifestType === 'go') report.languages.push('Go');
    else if (evidence.manifestType === 'rust') report.languages.push('Rust');
    else if (evidence.manifestType === 'polyglot') report.languages.push('Polyglot');
  }

  for (const p of pathSet) {
    if (p.endsWith('.ts') || p.endsWith('.tsx') || p === 'tsconfig.json') {
      if (!report.languages.includes('TypeScript')) report.languages.push('TypeScript');
    }
    if (p.endsWith('.py') && !report.languages.includes('Python')) {
      report.languages.push('Python');
    }
    if (p.endsWith('.go') && !report.languages.includes('Go')) {
      report.languages.push('Go');
    }
    if (p.endsWith('.rs') && !report.languages.includes('Rust')) {
      report.languages.push('Rust');
    }
  }

  // 2. Package Managers
  if (pathSet.has('pnpm-lock.yaml') || pathSet.has('pnpm-workspace.yaml')) {
    report.packageManagers.push('pnpm');
  } else if (pathSet.has('yarn.lock')) {
    report.packageManagers.push('yarn');
  } else if (pathSet.has('package-lock.json')) {
    report.packageManagers.push('npm');
  } else if (pathSet.has('bun.lockb') || pathSet.has('bun.lock')) {
    report.packageManagers.push('bun');
  }

  if (pathSet.has('pyproject.toml') || pathSet.has('requirements.txt') || pathSet.has('setup.py')) {
    report.packageManagers.push('pip');
  }
  if (pathSet.has('cargo.toml')) {
    report.packageManagers.push('cargo');
  }
  if (pathSet.has('go.mod')) {
    report.packageManagers.push('go modules');
  }

  // 3. Infrastructure & Orchestration
  if (pathSet.has('dockerfile')) report.infrastructure.push('Docker');
  if (pathSet.has('docker-compose.yml') || pathSet.has('compose.yml')) report.infrastructure.push('Docker Compose');
  if (evidence.hasWorkflows || Array.from(pathSet).some(p => p.startsWith('.github/workflows/'))) {
    report.infrastructure.push('GitHub Actions');
  }
  if (pathSet.has('vercel.json')) report.infrastructure.push('Vercel');
  if (pathSet.has('netlify.toml')) report.infrastructure.push('Netlify');

  // 4. Frameworks, Databases & Tooling from dependency contents
  const hasDep = name => declaresDependency(evidence.packageJson, name);

  // Frameworks
  if (hasDep('react') || pathSet.has('next.config.js') || pathSet.has('next.config.mjs')) {
    if (!report.frameworks.includes('React')) report.frameworks.push('React');
  }
  if (hasDep('next') || pathSet.has('next.config.js') || pathSet.has('next.config.mjs')) {
    report.frameworks.push('Next.js');
  }
  if (hasDep('express')) report.frameworks.push('Express');
  if (hasDep('fastify')) report.frameworks.push('Fastify');
  if (hasDep('vue')) report.frameworks.push('Vue');
  if (hasDep('svelte')) report.frameworks.push('Svelte');
  if (hasDep('django')) report.frameworks.push('Django');
  if (hasDep('fastapi')) report.frameworks.push('FastAPI');

  // Databases & ORMs
  if (hasDep('@prisma/client') || hasDep('prisma') || pathSet.has('prisma/schema.prisma')) {
    report.databases.push('Prisma');
  }
  if (hasDep('drizzle-orm')) report.databases.push('Drizzle');
  if (hasDep('mongoose')) report.databases.push('MongoDB');
  if (hasDep('pg')) report.databases.push('PostgreSQL');
  if (hasDep('redis') || hasDep('ioredis')) report.databases.push('Redis');
  if (hasDep('better-sqlite3') || hasDep('sqlite3')) report.databases.push('SQLite');

  // Only static labels enter the map, including for caller-supplied evidence.
  const declared = Array.isArray(evidence.toolingDependencies) ? evidence.toolingDependencies : [];
  for (const [name, label, ...configs] of TOOLING) {
    if (declared.includes(name) || hasDep(name) || configs.some(file => pathSet.has(file))) {
      report.tooling.push(label);
    }
  }

  return report;
}
