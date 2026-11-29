/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  checkSemverPinSafety,
  analyzeDependencyHealth,
  calculateDependencyMergeRisk
} from '../src/dependencies.js';

test('packages/lifecycle/dependencies: checkSemverPinSafety classifies version ranges accurately', () => {
  // Unpinned wildcards
  assert.strictEqual(checkSemverPinSafety('*').status, 'unpinned');
  assert.strictEqual(checkSemverPinSafety('latest').status, 'unpinned');
  assert.strictEqual(checkSemverPinSafety('').status, 'unpinned');
  assert.strictEqual(checkSemverPinSafety('>= 2.0.0').status, 'unpinned');

  // Git / URL unpinned
  assert.strictEqual(checkSemverPinSafety('git+https://github.com/foo/bar.git#main').status, 'git-unpinned');
  assert.strictEqual(checkSemverPinSafety('github:foo/bar').status, 'git-unpinned');

  // Git pinned to 40-char SHA
  const pinnedGit = 'git+https://github.com/foo/bar.git#bbaa42a223acbd059d11a3475ae0c5aded0ec1a3';
  assert.strictEqual(checkSemverPinSafety(pinnedGit).status, 'pinned');

  // Zero-version volatile carets (^0.x.x)
  assert.strictEqual(checkSemverPinSafety('^0.1.2').status, 'volatile-zero');
  assert.strictEqual(checkSemverPinSafety('^0.0.5').status, 'volatile-zero');

  // Safe pinned
  assert.strictEqual(checkSemverPinSafety('1.2.3').status, 'pinned');
  assert.strictEqual(checkSemverPinSafety('~1.2.0').status, 'pinned');
  assert.strictEqual(checkSemverPinSafety('^1.2.0').status, 'pinned');
});

test('packages/lifecycle/dependencies: analyzeDependencyHealth detects unpinned, drift, and missing lockfile', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-dep-test-'));

  try {
    // 1. Root package.json with an unpinned production dep and volatile zero
    const rootPkg = {
      name: 'fixture-monorepo',
      version: '1.0.0',
      dependencies: {
        'unpinned-pkg': '*',
        'volatile-pkg': '^0.2.0',
        'safe-pkg': '^1.0.0'
      },
      devDependencies: {
        'dev-helper': '~2.1.0'
      }
    };
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify(rootPkg, null, 2));

    // 2. Monorepo workspace package with conflicting version of safe-pkg (Drift!)
    const packagesDir = path.join(tmpDir, 'packages', 'sub-pkg');
    fs.mkdirSync(packagesDir, { recursive: true });
    const subPkg = {
      name: '@fixture/sub-pkg',
      version: '1.0.0',
      dependencies: {
        'safe-pkg': '^2.0.0' // Conflicting with root ^1.0.0!
      }
    };
    fs.writeFileSync(path.join(packagesDir, 'package.json'), JSON.stringify(subPkg, null, 2));

    // Test health without lockfile
    const report1 = analyzeDependencyHealth(tmpDir);
    assert.strictEqual(report1.ok, false);
    assert.strictEqual(report1.hasLockfile, false);
    assert.ok(report1.errors.some(e => e.includes('No lockfile detected')));
    assert.ok(report1.unpinned.some(u => u.name === 'unpinned-pkg'));
    assert.ok(report1.volatileZero.some(v => v.name === 'volatile-pkg'));
    assert.ok(report1.monorepoDrift.some(d => d.name === 'safe-pkg'));

    // Add lockfile
    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), 'lockfileVersion: 5.4\n');
    const report2 = analyzeDependencyHealth(tmpDir);
    assert.strictEqual(report2.hasLockfile, true);
    assert.strictEqual(report2.lockfileType, 'pnpm');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('packages/lifecycle/dependencies: calculateDependencyMergeRisk evaluates risk and door type', () => {
  // Scenario 1: Minor devDependency bump -> Low risk, two-way door
  const devRisk = calculateDependencyMergeRisk([
    { name: 'eslint', from: '8.1.0', to: '8.2.0', type: 'dev' }
  ]);
  assert.strictEqual(devRisk.level, 'low');
  assert.strictEqual(devRisk.isOneWayDoor, false);
  assert.strictEqual(devRisk.blastRadius, 'Localized');

  // Scenario 2: Major database / auth dependency bump -> High risk, One-Way Door
  const dbRisk = calculateDependencyMergeRisk([
    { name: 'prisma', from: '4.16.0', to: '5.0.0', type: 'prod' }
  ]);
  assert.strictEqual(dbRisk.isOneWayDoor, true);
  assert.strictEqual(dbRisk.hasProdMajorBump, true);
  assert.strictEqual(dbRisk.level, 'high');
  assert.strictEqual(dbRisk.symbol, '⚠️');

  // Scenario 3: Large lockfile maintenance update with 12 packages -> Subsystem blast radius
  const broadChanges = Array.from({ length: 12 }, (_, i) => ({
    name: `pkg-${i}`,
    from: '1.0.0',
    to: '1.0.1',
    type: 'dev'
  }));
  const broadRisk = calculateDependencyMergeRisk(broadChanges);
  assert.strictEqual(broadRisk.blastRadius, 'Subsystem');
});
