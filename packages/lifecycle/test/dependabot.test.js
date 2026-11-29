/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import {
  getDependabotPreset,
  validateDependabotConfig,
  ECOSYSTEMS
} from '../src/dependabot.js';

test('packages/lifecycle/dependabot: ECOSYSTEMS mapping is comprehensive', () => {
  assert.strictEqual(ECOSYSTEMS.node, 'npm');
  assert.strictEqual(ECOSYSTEMS.pnpm, 'npm');
  assert.strictEqual(ECOSYSTEMS.yarn, 'npm');
  assert.strictEqual(ECOSYSTEMS.bun, 'npm');
  assert.strictEqual(ECOSYSTEMS['github-actions'], 'github-actions');
  assert.strictEqual(ECOSYSTEMS.rust, 'cargo');
  assert.strictEqual(ECOSYSTEMS.python, 'pip');
  assert.strictEqual(ECOSYSTEMS.go, 'gomod');
  assert.strictEqual(ECOSYSTEMS.docker, 'docker');
});

test('packages/lifecycle/dependabot: stage calibration governs schedule intervals and PR limits', () => {
  // Seed stage: monthly interval, 3 PR ceiling (low noise)
  const seedPreset = getDependabotPreset({ stage: 'seed' });
  assert.ok(seedPreset.includes('interval: "monthly"'));
  assert.ok(seedPreset.includes('open-pull-requests-limit: 3'));

  // Public stage: weekly interval, monday, 5 PR ceiling
  const publicPreset = getDependabotPreset({ stage: 'public' });
  assert.ok(publicPreset.includes('interval: "weekly"'));
  assert.ok(publicPreset.includes('day: "monday"'));
  assert.ok(publicPreset.includes('open-pull-requests-limit: 5'));

  // Governed stage: daily interval, 10 PR ceiling
  const governedPreset = getDependabotPreset({ stage: 'governed' });
  assert.ok(governedPreset.includes('interval: "daily"'));
  assert.ok(governedPreset.includes('open-pull-requests-limit: 10'));
});

test('packages/lifecycle/dependabot: generates smart grouping rules for npm and actions', () => {
  const preset = getDependabotPreset({
    stage: 'public',
    ecosystems: ['npm', 'github-actions']
  });

  assert.ok(preset.includes('version: 2'));
  assert.ok(preset.includes('package-ecosystem: "npm"'));
  assert.ok(preset.includes('package-ecosystem: "github-actions"'));
  assert.ok(preset.includes('minor-and-patch:'));
  assert.ok(preset.includes('dev-dependencies:'));
  assert.ok(preset.includes('type-definitions:'));
  assert.ok(preset.includes('actions:'));
  assert.ok(preset.includes('prefix: "chore(deps)"'));
});

test('packages/lifecycle/dependabot: validateDependabotConfig validates syntax and catches hazards', () => {
  // Clean preset
  const clean = getDependabotPreset({ stage: 'public' });
  const valClean = validateDependabotConfig(clean);
  assert.strictEqual(valClean.ok, true);
  assert.strictEqual(valClean.errors.length, 0);
  assert.strictEqual(valClean.warnings.length, 0);
  assert.strictEqual(valClean.updatesCount, 2);

  // Missing version: 2
  const missingVer = validateDependabotConfig('updates:\n  - package-ecosystem: "npm"');
  assert.strictEqual(missingVer.ok, false);
  assert.ok(missingVer.errors.some(e => e.includes('version: 2')));

  // Missing grouping and open-pull-requests-limit
  const unhardened = `
version: 2
updates:
  - package-ecosystem: "npm"
    directory: "/"
    schedule:
      interval: "daily"
`;
  const valUnhardened = validateDependabotConfig(unhardened);
  assert.strictEqual(valUnhardened.ok, true);
  assert.ok(valUnhardened.warnings.some(w => w.includes('open-pull-requests-limit')));
  assert.ok(valUnhardened.warnings.some(w => w.includes('groups:')));
});
