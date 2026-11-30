/**
 * @fileoverview Pure JavaScript Dependency Health & Supply Chain Analyzer
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Implements offline package manifest parsing, pin safety validation,
 * zero-version volatility detection, monorepo version drift auditing,
 * lockfile verification, and dependency merge risk evaluation.
 */

import fs from 'node:fs';
import path from 'node:path';
import { calculateMergeRisk } from './merge-risk.js';

/**
 * Classifies semver pin safety for a dependency version string.
 *
 * @param {string} versionStr
 * @returns {{ status: 'pinned'|'unpinned'|'volatile-zero'|'git-unpinned'|'loose', reason?: string }}
 */
export function checkSemverPinSafety(versionStr) {
  if (!versionStr || typeof versionStr !== 'string') {
    return { status: 'unpinned', reason: 'Missing or empty version specification.' };
  }

  const v = versionStr.trim();

  // Wildcards and latest
  if (v === '*' || v === 'latest' || v === '') {
    return { status: 'unpinned', reason: 'Wildcard or latest range permits unverified code execution.' };
  }

  // URL / Git dependencies
  if (/^(?:git(?:\+https?|\+ssh)?|https?|github):/i.test(v)) {
    // Check if pinned to a 40-character commit SHA
    if (/[#|/](?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(v)) {
      return { status: 'pinned', reason: 'Immutable commit SHA hash pinned.' };
    }
    return { status: 'git-unpinned', reason: 'URL or git dependency without immutable commit hash.' };
  }

  // Unbounded greater-than
  if (v.startsWith('>') && v.length > 1 && !v.includes('<')) {
    return { status: 'unpinned', reason: 'Unbounded greater-than range permits arbitrary future versions.' };
  }

  // Zero-version caret (^0.x.x)
  if (/^\^0\.\d+/i.test(v)) {
    return { status: 'volatile-zero', reason: 'Zero-version caret (^0.x.x) permits breaking changes on minor bumps.' };
  }

  // Loose wide ranges (e.g. >=1.0.0 <3.0.0 or 1.x || 2.x)
  if (/\|\|/i.test(v) || (v.includes(' ') && !/^[~^]/.test(v) && !/^\d+\.\d+\.\d+/.test(v))) {
    return { status: 'loose', reason: 'Wide or union version range spans multiple majors.' };
  }

  // Standard safe pinned (exact, tilde, or caret on >= 1.0.0)
  return { status: 'pinned' };
}

/**
 * Safely reads and parses a package.json file.
 *
 * @param {string} filePath
 * @returns {object|null}
 */
export function parsePackageJson(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const content = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

/**
 * Analyzes repository dependency health across root and monorepo workspace packages.
 *
 * @param {string} repoDir
 * @param {object} [options={}]
 * @returns {object} Detailed dependency health report
 */
export function analyzeDependencyHealth(repoDir, options = {}) {
  const rootPkgPath = path.join(repoDir, 'package.json');
  const rootPkg = parsePackageJson(rootPkgPath);

  const manifests = [];
  if (rootPkg) {
    manifests.push({
      path: 'package.json',
      name: rootPkg.name || 'root',
      data: rootPkg
    });
  }

  // Discover workspace packages in monorepo layout (e.g. packages/*)
  const packagesDir = path.join(repoDir, 'packages');
  if (fs.existsSync(packagesDir)) {
    try {
      const entries = fs.readdirSync(packagesDir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory()) {
          const subPkgPath = path.join(packagesDir, entry.name, 'package.json');
          const subPkg = parsePackageJson(subPkgPath);
          if (subPkg) {
            manifests.push({
              path: path.join('packages', entry.name, 'package.json'),
              name: subPkg.name || entry.name,
              data: subPkg
            });
          }
        }
      }
    } catch {
      // Ignore directory read errors
    }
  }

  const unpinned = [];
  const volatileZero = [];
  const gitDependencies = [];
  const packageVersionMap = new Map();
  const warnings = [];
  const errors = [];
  let totalDependencies = 0;

  for (const manifest of manifests) {
    const pkg = manifest.data;

    // Check install scripts in package
    if (pkg.scripts && (pkg.scripts.preinstall || pkg.scripts.postinstall)) {
      warnings.push(`Package ${manifest.name} defines automated preinstall/postinstall lifecycle scripts.`);
    }

    const depSections = [
      { type: 'production', deps: pkg.dependencies || {} },
      { type: 'development', deps: pkg.devDependencies || {} },
      { type: 'peer', deps: pkg.peerDependencies || {} },
      { type: 'optional', deps: pkg.optionalDependencies || {} }
    ];

    for (const { type, deps } of depSections) {
      for (const [depName, versionStr] of Object.entries(deps)) {
        totalDependencies += 1;
        const safety = checkSemverPinSafety(versionStr);

        const record = {
          name: depName,
          version: versionStr,
          workspace: manifest.name,
          manifestPath: manifest.path,
          type,
          reason: safety.reason
        };

        if (safety.status === 'unpinned') {
          unpinned.push(record);
          if (type === 'production') {
            errors.push(`Unpinned production dependency "${depName}": "${versionStr}" in ${manifest.path}.`);
          } else {
            warnings.push(`Unpinned dependency "${depName}": "${versionStr}" in ${manifest.path}.`);
          }
        } else if (safety.status === 'volatile-zero') {
          volatileZero.push(record);
        } else if (safety.status === 'git-unpinned') {
          gitDependencies.push({ ...record, isPinned: false });
          errors.push(`Unpinned git/URL dependency "${depName}": "${versionStr}" in ${manifest.path}.`);
        } else if (safety.status === 'loose') {
          warnings.push(`Loose version range for "${depName}": "${versionStr}" in ${manifest.path}.`);
        }

        // Track for monorepo drift
        if (!packageVersionMap.has(depName)) {
          packageVersionMap.set(depName, []);
        }
        packageVersionMap.get(depName).push({
          workspace: manifest.name,
          version: versionStr,
          type
        });
      }
    }
  }

  // Detect monorepo version drift across internal workspaces
  const monorepoDrift = [];
  for (const [depName, occurrences] of packageVersionMap.entries()) {
    if (occurrences.length > 1) {
      const distinctVersions = new Set(occurrences.map(o => o.version));
      if (distinctVersions.size > 1) {
        monorepoDrift.push({
          name: depName,
          occurrences
        });
        warnings.push(
          `Monorepo version drift for "${depName}": declared with conflicting versions across workspaces (${Array.from(distinctVersions).join(', ')}).`
        );
      }
    }
  }

  // Check lockfile presence
  let hasLockfile = false;
  let lockfileType = null;
  const lockfiles = [
    { name: 'pnpm-lock.yaml', type: 'pnpm' },
    { name: 'package-lock.json', type: 'npm' },
    { name: 'yarn.lock', type: 'yarn' },
    { name: 'bun.lockb', type: 'bun' }
  ];

  for (const lf of lockfiles) {
    if (fs.existsSync(path.join(repoDir, lf.name))) {
      hasLockfile = true;
      lockfileType = lf.type;
      break;
    }
  }

  if (totalDependencies > 0 && !hasLockfile) {
    errors.push('No lockfile detected (pnpm-lock.yaml, package-lock.json, or yarn.lock). Reproducible builds cannot be guaranteed.');
  }

  return {
    ok: errors.length === 0,
    manifestsCount: manifests.length,
    totalDependencies,
    unpinned,
    volatileZero,
    gitDependencies,
    monorepoDrift,
    hasLockfile,
    lockfileType,
    warnings,
    errors
  };
}

/**
 * Calculates merge risk for dependency updates.
 *
 * @param {Array<{ name: string, from?: string, to?: string, type?: 'prod'|'dev', isLockfileOnly?: boolean }>} changes
 * @returns {object}
 */
export function calculateDependencyMergeRisk(changes = []) {
  if (!Array.isArray(changes) || changes.length === 0) {
    return {
      score: 1.0,
      level: 'low',
      symbol: '✅',
      label: 'Low Risk',
      isOneWayDoor: false,
      blastRadius: 'Localized',
      sensitiveTouches: []
    };
  }

  let hasProdMajorBump = false;
  let hasDatabaseOrAuth = false;
  let prodBumpCount = 0;

  for (const change of changes) {
    const isProd = change.type !== 'dev';
    if (isProd) prodBumpCount += 1;

    // Check if major bump (e.g. 1.2.3 -> 2.0.0)
    if (change.from && change.to) {
      const fromMajor = String(change.from).replace(/^[^\d]*/, '').split('.')[0];
      const toMajor = String(change.to).replace(/^[^\d]*/, '').split('.')[0];
      if (fromMajor && toMajor && fromMajor !== toMajor) {
        if (isProd) hasProdMajorBump = true;
      }
    }

    // Check if critical dependency (auth, db, crypt, stripe)
    if (/(?:auth|prisma|postgres|mysql|sqlite|stripe|crypto|token|session|jwt)/i.test(change.name)) {
      hasDatabaseOrAuth = true;
    }
  }

  let blastRadius = 'Localized';
  if (changes.length > 25) {
    blastRadius = 'Global';
  } else if (changes.length > 10) {
    blastRadius = 'Subsystem';
  } else if (changes.length > 3) {
    blastRadius = 'Contained';
  }

  const isOneWayDoor = hasProdMajorBump && hasDatabaseOrAuth;

  // Determine category verdicts
  const verdicts = {
    impact: (hasProdMajorBump || hasDatabaseOrAuth) ? 3 : (prodBumpCount > 0 ? 2 : 1),
    verification: (hasProdMajorBump || prodBumpCount > 2) ? 2 : 1,
    rollback: isOneWayDoor ? 3 : (hasProdMajorBump ? 2 : 1),
    errorDetection: hasDatabaseOrAuth ? 2 : 1,
    alignment: blastRadius === 'Global' ? 2 : 1
  };

  const riskResult = calculateMergeRisk(verdicts);

  return {
    ...riskResult,
    isOneWayDoor,
    blastRadius,
    changesCount: changes.length,
    prodBumpCount,
    hasProdMajorBump
  };
}
