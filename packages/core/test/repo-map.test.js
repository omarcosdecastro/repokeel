/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { generateRepoMap } from '../src/repo-map.js';

test('packages/core: generateRepoMap produces canonical Repo Map sections', () => {
  const evidence = {
    name: 'test-saas',
    description: 'Autonomous multi-tenant cloud agent platform',
    manifestType: 'node',
    manifestPath: 'package.json',
    readmePath: 'README.md',
    hasWorkflows: true,
    workflowFiles: ['.github/workflows/ci.yml'],
    hasTests: true,
    testPaths: ['test/server.test.js'],
    isMonorepo: true,
    workspacePackages: ['packages/core', 'packages/api'],
    governanceFiles: {
      'AGENTS.md': true,
      'README.md': true,
      'SECURITY.md': true
    },
    structure: {
      rootFiles: ['package.json', 'pnpm-workspace.yaml', 'README.md', 'AGENTS.md'],
      isRootPolluted: false
    }
  };

  const map = generateRepoMap(evidence);

  assert.ok(map.startsWith('# Repo Map: test-saas'));
  assert.ok(map.includes('Autonomous multi-tenant cloud agent platform'));
  assert.ok(map.includes('## Start Here'));
  assert.ok(map.includes('## Main Flow'));
  assert.ok(map.includes('## Important Files'));
  assert.ok(map.includes('## Architecture'));
  assert.ok(map.includes('## Ignore First'));
  assert.ok(map.includes('## Open Questions'));
  assert.ok(map.includes('node_modules/'));
  assert.ok(map.includes('pnpm-workspace.yaml'));
  assert.ok(map.includes('AGENTS.md'));
});

test('packages/core: generateRepoMap flags open questions when signals are missing', () => {
  const sparseEvidence = {
    name: 'sparse-repo',
    description: 'Empty prototype project',
    manifestType: 'unknown',
    hasWorkflows: false,
    hasTests: false,
    isMonorepo: false,
    workspacePackages: [],
    structure: {
      rootFiles: ['index.js'],
      isRootPolluted: true
    }
  };

  const map = generateRepoMap(sparseEvidence);

  assert.ok(map.includes('## Open Questions'));
  assert.ok(map.includes('No automated test suite detected'));
  assert.ok(map.includes('No CI workflows found'));
  assert.ok(map.includes('Multiple loose files in root'));
});
