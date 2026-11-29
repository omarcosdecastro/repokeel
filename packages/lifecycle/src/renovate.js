/**
 * @fileoverview RepoKeel Dependency Automation Configuration
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Returns canonical Renovate configuration.
 * @returns {string} JSON formatted string
 */
export function getRenovateConfig() {
  const config = {
    $schema: 'https://docs.renovatebot.com/renovate-schema.json',
    extends: [
      'config:recommended',
      ':semanticCommits',
      ':prHourlyLimit2',
      ':prConcurrentLimit10'
    ],
    packageRules: [
      {
        description: 'Group all minor and patch linter / test devDependencies',
        matchDepTypes: ['devDependencies'],
        matchUpdateTypes: ['minor', 'patch'],
        groupName: 'dev dependencies',
        automerge: false
      },
      {
        description: 'Lockfile maintenance monthly',
        matchUpdateTypes: ['lockFileMaintenance'],
        schedule: ['before 5am on the first day of the month']
      }
    ]
  };

  return JSON.stringify(config, null, 2) + '\n';
}

/**
 * Returns canonical Dependabot configuration.
 * @param {'node' | 'python' | 'go' | 'rust' | 'unknown'} [manifestType='node']
 * @returns {string} YAML formatted string
 */
export function getDependabotConfig(manifestType = 'node') {
  let eco = 'npm';
  if (manifestType === 'python') eco = 'pip';
  else if (manifestType === 'go') eco = 'gomod';
  else if (manifestType === 'rust') eco = 'cargo';

  return `version: 2
updates:
  - package-ecosystem: "${eco}"
    directory: "/"
    schedule:
      interval: "weekly"
  - package-ecosystem: "github-actions"
    directory: "/"
    schedule:
      interval: "monthly"
`;
}
