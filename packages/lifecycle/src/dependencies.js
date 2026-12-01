/**
 * @fileoverview Offline JavaScript and Python dependency health analyzer
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Implements offline package manifest parsing, pin safety validation,
 * zero-version volatility detection, monorepo version drift auditing,
 * lockfile presence, and dependency merge risk evaluation.
 */

import path from 'node:path';
import { calculateMergeRisk } from './merge-risk.js';
import { discoverDependencyManifests, readDependencyManifest } from './dependency-manifests.js';
import { createPyprojectReader, readPythonRequirements } from './python-dependencies.js';

const GIT_OR_URL = /^(?:git(?:\+https?|\+ssh)?|https?|github):/i;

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
  if (GIT_OR_URL.test(v)) {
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
    return { status: 'volatile-zero', reason: 'A zero-version caret range may select a later release of an unstable package.' };
  }

  // Loose wide ranges (e.g. >=1.0.0 <3.0.0 or 1.x || 2.x)
  if (/\|\|/i.test(v) || (v.includes(' ') && !/^[~^]/.test(v) && !/^\d+\.\d+\.\d+/.test(v))) {
    return { status: 'loose', reason: 'Wide or union version range spans multiple majors.' };
  }

  // Standard safe pinned (exact, tilde, or caret on >= 1.0.0)
  return { status: 'pinned' };
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const JS_PACKAGE_NAME = /^(?:@[a-z0-9._~-]+\/)?[a-z0-9._~-]+$/i;
const JS_DEPENDENCIES = [
  ['dependencies', 'production'],
  ['devDependencies', 'development'],
  ['peerDependencies', 'peer'],
  ['optionalDependencies', 'optional']
];

function parseJsonObject(content) {
  try {
    const value = JSON.parse(content);
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

/** Safely reads and parses a package.json object. */
export function parsePackageJson(filePath) {
  const { content } = readDependencyManifest(filePath);
  return content === undefined ? null : parseJsonObject(content);
}

function visibleVersion(version) {
  if (/^(?:workspace:)?(?:[0-9xv*~^<>=|. -][0-9xv*~^<>=|.+ -]*|latest)$/i.test(version)) return version;
  // Keep common semver prerelease names without copying tags, URLs or local paths.
  if (/^[~^]?\d+\.\d+\.\d+-(?:alpha|beta|next|pre|rc)(?:\.\d+)?$/i.test(version)) return version;
  return '[specifier omitted]';
}

const REGISTRY_TERM = /^(?:~>?|\^|<=|>=|=|<|>)?(?:v?\d+(?:\.\d+|\.[x*]){0,2}(?:-[a-z0-9-]+(?:\.[a-z0-9-]+)*)?(?:\+[a-z0-9-]+(?:\.[a-z0-9-]+)*)?|[x*])$/i;

function classifyJavaScriptVersion(specifier) {
  if (GIT_OR_URL.test(specifier)) return checkSemverPinSafety(specifier);
  if (/^(?:git\+[a-z][a-z0-9+.-]*|ssh|gitlab|bitbucket|gist):/i.test(specifier) ||
    /^[\w.-]+\/[\w.-]+(?:#\S+)?$/.test(specifier)) {
    return { status: 'git-unpinned', reason: 'Direct Git reference is outside the recognized immutable reference policy.' };
  }
  if (/^workspace:(?:[~^*]|(?:[~^]?\d+\.\d+\.\d+)|(?:\.\.?\/\S+))$/i.test(specifier) ||
    /^(?:file|link):(?!.*:\/\/)\S+$/i.test(specifier)) {
    return { status: 'pinned' };
  }

  let version = specifier;
  if (specifier.startsWith('npm:')) {
    const alias = /^(?:npm:)((?:@[^/\s]+\/)?[^@\s]+)(?:@(.+))?$/.exec(specifier);
    if (!alias || !JS_PACKAGE_NAME.test(alias[1])) return null;
    version = alias[2] ?? 'latest';
  }
  if (/^(?:v?\d+(?:\.\d+)?(?:\.[x*](?:\.[x*])?)?|[x*])$/i.test(version) ||
    (/^[a-z][a-z0-9._-]*$/i.test(version) && !REGISTRY_TERM.test(version))) {
    return { status: 'unpinned', reason: 'Floating registry tag or wildcard dependency.' };
  }
  const ranges = version.split(/\s*\|\|\s*|\s+-\s+/);
  const supported = ranges.every(range => range.replace(/([~^<>=]+)\s+/g, '$1')
    .split(/\s+/).every(term => REGISTRY_TERM.test(term)));
  return supported ? checkSemverPinSafety(version) : null;
}

function readJavaScriptManifest(content) {
  const pkg = parseJsonObject(content);
  const result = { supported: Boolean(pkg), declarations: [], issues: [] };
  if (!pkg) {
    result.issues.push({ code: 'invalid-manifest', message: 'package.json must contain a valid JSON object.' });
    return result;
  }

  result.name = typeof pkg.name === 'string' && JS_PACKAGE_NAME.test(pkg.name) ? pkg.name : undefined;
  result.hasInstallScripts = Boolean(pkg.scripts?.preinstall || pkg.scripts?.postinstall);
  if (Object.hasOwn(pkg, 'workspaces')) {
    result.workspaces = Array.isArray(pkg.workspaces) ? pkg.workspaces : pkg.workspaces?.packages ?? null;
  }

  let visited = 0;
  for (const [section, type] of JS_DEPENDENCIES) {
    if (!Object.hasOwn(pkg, section)) continue;
    const dependencies = pkg[section];
    if (!isObject(dependencies)) {
      result.issues.push({ code: 'invalid-declarations', message: 'Expected an object of dependency declarations.', section });
      continue;
    }

    for (const [name, value] of Object.entries(dependencies)) {
      if (++visited > 1024) {
        result.issues.push({ code: 'declaration-limit', message: 'Dependency declaration limit reached.' });
        return result;
      }
      if (typeof value !== 'string' || !value.trim() || value.length > 2048 ||
        /[\u0000-\u001f\u007f-\u009f]/.test(value) || name.length > 214 || !JS_PACKAGE_NAME.test(name)) {
        result.issues.push({ code: 'invalid-declaration', message: 'Expected a package name and a nonblank version specifier.', section });
        continue;
      }
      const version = value.trim();
      const safety = classifyJavaScriptVersion(version);
      if (!safety) {
        result.issues.push({ code: 'unsupported-js-specifier', message: 'JavaScript dependency specifier is outside the audit coverage.', section });
        continue;
      }
      result.declarations.push({ name, type, rawVersion: version, version: visibleVersion(version), ...safety });
    }
  }

  return result;
}

function readPnpmWorkspace(content) {
  const lines = content.split(/\r?\n/).filter(line => !/^\s*(?:#.*)?$/.test(line));
  if (!/^packages\s*:\s*(?:#.*)?$/.test(lines[0] ?? '')) return null;
  const entries = [];
  for (const line of lines.slice(1)) {
    const entry = /^ *- +(?:'([^']+)'|"([^"]+)"|([^\s#]+))(?:\s+#.*)?\s*$/.exec(line);
    if (!entry) return null;
    entries.push(entry[1] ?? entry[2] ?? entry[3]);
  }
  return entries.length ? entries : null;
}

function hasUncoveredWorkspaces(patterns, directory, manifestPaths) {
  if (!Array.isArray(patterns) || (patterns.length && directory !== '.')) return true;
  return patterns.some(pattern => {
    if (typeof pattern !== 'string' || !/^(?:packages|apps|examples)\/(?:\*|[a-zA-Z0-9_-][a-zA-Z0-9._-]*)\/?$/.test(pattern)) return true;
    const normalized = path.normalize(pattern.replace(/\/$/, ''));
    return !normalized.endsWith('*') && !manifestPaths.has(path.join(normalized, 'package.json'));
  });
}

function reportPath(filename) {
  return filename.split(path.sep).join('/').replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g, '?');
}

/** Analyzes recognized dependency manifests within the bounded discovery scope. */
export function analyzeDependencyHealth(repoDir) {
  const coverageIssues = [];
  const { root, manifests, lockfiles } = discoverDependencyManifests(repoDir, coverageIssues);
  const readPyproject = createPyprojectReader(root);
  const auditedManifests = [];
  const ecosystems = {
    javascript: { manifestsCount: 0, totalDependencies: 0 },
    python: { manifestsCount: 0, totalDependencies: 0 }
  };
  const unpinned = [];
  const volatileZero = [];
  const gitDependencies = [];
  const packageVersionMap = new Map();
  const warnings = [];
  const errors = [];
  const jsDirectoriesWithDependencies = new Set();
  const javascriptManifestPaths = new Set(manifests.filter(manifest => manifest.kind === 'javascript').map(manifest => manifest.path));
  function checkWorkspaceCoverage(patterns, manifest, manifestPath) {
    if (hasUncoveredWorkspaces(patterns, manifest.directory, javascriptManifestPaths)) {
      coverageIssues.push({ path: manifestPath, code: 'unsupported-workspace-pattern',
        message: 'Declared workspace paths extend beyond the discovered JavaScript manifests.' });
    }
  }
  const jsLockDirectories = new Set(lockfiles.filter(file => file.ecosystem === 'javascript').map(file => file.directory));

  for (const manifest of manifests) {
    const manifestPath = reportPath(manifest.path);
    if (manifest.kind === 'unsupported') {
      coverageIssues.push({ path: manifestPath, code: 'unsupported-manifest', message: 'Dependency manifest format is outside the audit coverage.' });
      continue;
    }
    const { content, code, message } = readDependencyManifest(path.join(root, manifest.path));
    if (content === undefined) {
      coverageIssues.push({ path: manifestPath, code, message });
      continue;
    }

    if (manifest.kind === 'pnpm-workspace') {
      checkWorkspaceCoverage(readPnpmWorkspace(content), manifest, manifestPath);
      continue;
    }
    const ecosystem = manifest.kind === 'javascript' ? 'javascript' : 'python';
    const reader = { javascript: readJavaScriptManifest, pyproject: readPyproject, requirements: readPythonRequirements }[manifest.kind];
    const scan = reader(content);
    const priorIssues = coverageIssues.length;
    if (scan.workspaces !== undefined) checkWorkspaceCoverage(scan.workspaces, manifest, manifestPath);
    coverageIssues.push(...scan.issues.map(issue => ({ path: manifestPath, ...issue })));
    if (scan.supported) {
      ecosystems[ecosystem].manifestsCount++;
      auditedManifests.push({
        path: manifestPath,
        ecosystem,
        declarationsChecked: scan.declarations.length,
        coverage: coverageIssues.length > priorIssues ? 'partial' : 'complete'
      });
    }
    ecosystems[ecosystem].totalDependencies += scan.declarations.length;
    const workspace = scan.name || (manifest.directory === '.' ? 'root' : reportPath(path.basename(manifest.directory)));
    if (scan.hasInstallScripts) warnings.push('Package ' + workspace + ' defines automated preinstall/postinstall lifecycle scripts.');
    if (ecosystem === 'javascript' && scan.declarations.length > 0) jsDirectoriesWithDependencies.add(manifest.directory);

    for (const declaration of scan.declarations) {
      const { name, version, type, status, reason } = declaration;
      const record = { name, version, workspace, manifestPath, ecosystem, type, reason };
      if (declaration.section) record.section = declaration.section;
      if (declaration.line) record.line = declaration.line;
      const location = declaration.line ? manifestPath + ':' + declaration.line
        : declaration.section ? manifestPath + ' [' + declaration.section + ']' : manifestPath;

      if (status === 'unpinned') {
        unpinned.push(record);
        if (type === 'production') {
          errors.push('Unpinned production dependency "' + name + '": "' + version + '" in ' + location + '.');
        } else {
          warnings.push('Unpinned dependency "' + name + '": "' + version + '" in ' + location + '.');
        }
      } else if (status === 'volatile-zero') {
        volatileZero.push(record);
      } else if (status === 'git-unpinned') {
        gitDependencies.push({ ...record, isPinned: false });
        errors.push('Unpinned git/URL dependency "' + name + '": "' + version + '" in ' + location + '.');
      } else if (status === 'loose') {
        warnings.push('Loose version range for "' + name + '": "' + version + '" in ' + manifestPath + '.');
      }

      if (ecosystem === 'javascript') {
        if (!packageVersionMap.has(name)) packageVersionMap.set(name, []);
        packageVersionMap.get(name).push({ workspace, version, type, rawVersion: declaration.rawVersion });
      }
    }
  }

  const monorepoDrift = [];
  for (const [name, occurrences] of packageVersionMap) {
    if (new Set(occurrences.map(item => item.rawVersion)).size > 1) {
      monorepoDrift.push({ name, occurrences: occurrences.map(({ workspace, version, type }) => ({ workspace, version, type })) });
      const versions = [...new Set(occurrences.map(item => item.version))].join(', ');
      warnings.push('Monorepo version drift for "' + name + '": declared with conflicting versions (' + versions + ').');
    }
  }

  if (!jsLockDirectories.has('.') && [...jsDirectoriesWithDependencies].some(directory => !jsLockDirectories.has(directory))) {
    errors.push('No lockfile detected for one or more JavaScript dependency manifests.');
  }

  const manifestsCount = auditedManifests.length;
  const totalDependencies = ecosystems.javascript.totalDependencies + ecosystems.python.totalDependencies;
  const coverage = coverageIssues.length ? 'partial' : manifestsCount ? 'complete' : 'none';
  const verdict = errors.length ? 'fail' : coverage === 'complete' ? 'pass' : 'inconclusive';
  return {
    ok: verdict === 'pass',
    coverage,
    verdict,
    coverageIssues: coverageIssues.map(issue => ({ ...issue, path: reportPath(issue.path) })),
    ecosystems,
    auditedManifests,
    manifestsCount,
    totalDependencies,
    unpinned,
    volatileZero,
    gitDependencies,
    monorepoDrift,
    hasLockfile: lockfiles.length > 0,
    lockfileType: lockfiles[0]?.type ?? null,
    lockfileAgreement: 'not-checked',
    lockfiles: lockfiles.map(({ path: filename, ecosystem, type }) => ({ path: reportPath(filename), ecosystem, type })),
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
