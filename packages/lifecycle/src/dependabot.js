/**
 * @fileoverview Hardened GitHub Dependabot Configuration Generator and Validator
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Implements stage-calibrated schedules, anti-flood dependency grouping rules,
 * PR limits, and conventional commits prefixes to eliminate PR notification fatigue.
 */

/**
 * Standard Dependabot Ecosystems mapping
 */
export const ECOSYSTEMS = {
  node: 'npm',
  npm: 'npm',
  pnpm: 'npm',
  yarn: 'npm',
  bun: 'npm',
  'github-actions': 'github-actions',
  actions: 'github-actions',
  rust: 'cargo',
  cargo: 'cargo',
  python: 'pip',
  pip: 'pip',
  go: 'gomod',
  gomod: 'gomod',
  docker: 'docker'
};

/**
 * Generates production-hardened .github/dependabot.yml configuration.
 *
 * @param {object} [options={}]
 * @param {'seed'|'public'|'community'|'governed'} [options.stage='public']
 * @param {Array<string|{ ecosystem: string, directory?: string }>} [options.ecosystems]
 * @param {'daily'|'weekly'|'monthly'} [options.interval]
 * @param {number} [options.openPullRequestsLimit]
 * @param {boolean} [options.enableGroups=true]
 * @returns {string} Clean YAML formatted configuration
 */
export function getDependabotPreset(options = {}) {
  const stage = options.stage || 'public';
  const enableGroups = options.enableGroups !== false;

  // Determine stage-calibrated interval and PR ceiling
  let interval = options.interval;
  let prLimit = options.openPullRequestsLimit;

  if (!interval) {
    if (stage === 'seed') {
      interval = 'monthly';
    } else if (stage === 'governed') {
      interval = 'daily';
    } else {
      interval = 'weekly';
    }
  }

  if (typeof prLimit !== 'number') {
    if (stage === 'seed') {
      prLimit = 3;
    } else if (stage === 'governed') {
      prLimit = 10;
    } else {
      prLimit = 5;
    }
  }

  // Resolve ecosystems
  let rawEcos = options.ecosystems;
  if (!rawEcos || rawEcos.length === 0) {
    rawEcos = ['npm', 'github-actions'];
  }

  const normalizedEcos = rawEcos.map(item => {
    if (typeof item === 'string') {
      const eco = ECOSYSTEMS[item.toLowerCase()] || item.toLowerCase();
      return { ecosystem: eco, directory: '/' };
    }
    const eco = ECOSYSTEMS[item.ecosystem?.toLowerCase()] || item.ecosystem?.toLowerCase() || 'npm';
    return { ecosystem: eco, directory: item.directory || '/' };
  });

  const lines = [
    '# .github/dependabot.yml — Automated Dependency Lifecycle',
    '# Hardened with RepoKeel (Anti-Flood Grouping & Stage-Calibrated Schedules)',
    'version: 2',
    'updates:'
  ];

  for (const eco of normalizedEcos) {
    lines.push(`  - package-ecosystem: "${eco.ecosystem}"`);
    lines.push(`    directory: "${eco.directory}"`);
    lines.push('    schedule:');
    lines.push(`      interval: "${interval}"`);
    if (interval === 'weekly') {
      lines.push('      day: "monday"');
    }
    lines.push(`    open-pull-requests-limit: ${prLimit}`);
    lines.push('    rebase-strategy: "auto"');
    lines.push('    commit-message:');
    lines.push('      prefix: "chore(deps)"');
    lines.push('      include: "scope"');

    if (enableGroups) {
      lines.push('    groups:');
      if (eco.ecosystem === 'npm') {
        lines.push('      minor-and-patch:');
        lines.push('        patterns:');
        lines.push('          - "*"');
        lines.push('        update-types:');
        lines.push('          - "minor"');
        lines.push('          - "patch"');
        lines.push('      dev-dependencies:');
        lines.push('        dependency-type: "development"');
        lines.push('        update-types:');
        lines.push('          - "minor"');
        lines.push('          - "patch"');
        lines.push('      type-definitions:');
        lines.push('        patterns:');
        lines.push('          - "@types/*"');
      } else if (eco.ecosystem === 'github-actions') {
        lines.push('      actions:');
        lines.push('        patterns:');
        lines.push('          - "*"');
      } else {
        lines.push('      non-major:');
        lines.push('        patterns:');
        lines.push('          - "*"');
        lines.push('        update-types:');
        lines.push('          - "minor"');
        lines.push('          - "patch"');
      }
    }
  }

  return lines.join('\n') + '\n';
}

/**
 * Validates a dependabot.yml configuration string.
 *
 * @param {string} yamlContent
 * @returns {{ ok: boolean, errors: string[], warnings: string[], updatesCount: number }}
 */
export function validateDependabotConfig(yamlContent = '') {
  const errors = [];
  const warnings = [];

  if (!yamlContent || typeof yamlContent !== 'string') {
    return { ok: false, errors: ['Configuration content is empty.'], warnings: [], updatesCount: 0 };
  }

  if (!/version:\s*2/m.test(yamlContent)) {
    errors.push('Dependabot configuration must specify "version: 2".');
  }

  if (!/updates:\s*/m.test(yamlContent)) {
    errors.push('Dependabot configuration missing "updates:" section.');
    return { ok: false, errors, warnings, updatesCount: 0 };
  }

  const updatesMatches = yamlContent.match(/package-ecosystem:\s*["']?([a-zA-Z0-9_-]+)["']?/g) || [];
  const updatesCount = updatesMatches.length;

  if (updatesCount === 0) {
    errors.push('No package-ecosystem entries defined under updates.');
  }

  if (!/open-pull-requests-limit:/m.test(yamlContent)) {
    warnings.push('Missing "open-pull-requests-limit". Default GitHub limit (10 or unlimited) can lead to PR flooding.');
  }

  if (!/groups:\s*/m.test(yamlContent)) {
    warnings.push('Missing "groups:" configuration. Individual dependency PRs cause severe lockfile merge conflict churn.');
  }

  if (!/commit-message:/m.test(yamlContent)) {
    warnings.push('Missing "commit-message:" configuration. Conventional commit prefixing is recommended.');
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    updatesCount
  };
}
