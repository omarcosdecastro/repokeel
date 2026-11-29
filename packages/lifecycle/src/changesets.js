/**
 * @fileoverview RepoKeel Changesets Configuration
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Returns canonical Changesets configuration.
 * @param {string} [baseBranch='main']
 * @returns {string} JSON formatted string
 */
export function getChangesetsConfig(baseBranch = 'main') {
  const config = {
    $schema: 'https://unpkg.com/@changesets/config@3.0.0/schema.json',
    changelog: '@changesets/cli/changelog',
    commit: false,
    fixed: [],
    linked: [],
    access: 'public',
    baseBranch,
    updateInternalDependencies: 'patch',
    ignore: []
  };

  return JSON.stringify(config, null, 2) + '\n';
}
