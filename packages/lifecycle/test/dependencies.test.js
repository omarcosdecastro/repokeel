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

function dependencyFixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-dependency-fixture-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return {
    root,
    write(filename, data) {
      const target = path.join(root, filename);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, data);
    }
  };
}

test('dependency coverage is explicit for missing, unsupported, malformed and oversized sources', t => {
  const fixture = dependencyFixture(t);
  const initial = analyzeDependencyHealth(fixture.root);
  assert.equal(initial.coverage, 'none');
  assert.equal(initial.verdict, 'inconclusive');
  assert.equal(initial.ok, false);
  assert.equal(initial.totalDependencies, 0);
  assert.deepEqual(initial.auditedManifests, []);

  fixture.write('Pipfile', '[packages]\nmodule = "*"\n');
  fixture.write('Cargo.toml', '[dependencies]\nmodule = "1"\n');
  fixture.write('setup.py', 'raise RuntimeError("This file must not run")\n');
  fixture.write('package.json', '   \n');
  fixture.write('packages/blank/package.json', 'null');
  fixture.write('packages/malformed/package.json', '{"dependencies":');
  fixture.write('packages/shape/package.json', '{"dependencies":{"wrong":null,"blank":" "},"devDependencies":[1]}');
  fixture.write('requirements.txt', '# Intentional empty fixture\n');
  fixture.write('requirements-extra.txt', Buffer.alloc(256 * 1024 + 1, 65));
  const partial = analyzeDependencyHealth(fixture.root);

  assert.equal(partial.coverage, 'partial');
  assert.equal(partial.verdict, 'inconclusive');
  assert.equal(partial.totalDependencies, 0);
  assert.equal(partial.ok, false);
  assert.equal(partial.manifestsCount, partial.auditedManifests.length);
  assert.deepEqual(partial.auditedManifests, [
    { path: 'packages/shape/package.json', ecosystem: 'javascript', declarationsChecked: 0, coverage: 'partial' }
  ]);
  const issueCodes = partial.coverageIssues.map(issue => issue.code);
  for (const code of ['unsupported-manifest', 'invalid-manifest', 'invalid-declaration', 'invalid-declarations', 'empty-manifest', 'size-limit']) {
    assert.ok(issueCodes.includes(code), code);
  }
});

test('literal Python requirements count pins and do not follow includes, URLs or options', t => {
  const fixture = dependencyFixture(t);
  fixture.write('requirements.txt', [
    '# UTF-8 example',
    'exact[fast,dev] == 1.2.3 ; python_version >= "3.10" and (sys_platform == "linux" or os_name != "posix")',
    'continued == 2.0 \\',
    '  ; implementation_name in "cpython,pypy"',
    'range >= 1.0, < 2',
    'wildcard == 1.2.*',
    'unpinned',
    'reference @ https://user:synthetic-password@example.invalid/p?token=synthetic-token#sha256=abcd',
    '-r https://example.invalid/?token=pip-include-secret',
    'substituted==\x24{TOKEN}',
    'broken == 1.3 ; os_name ==',
    'malformed == 1 nope',
    'long == ' + '1'.repeat(2049)
  ].join('\n'));
  const scan = analyzeDependencyHealth(fixture.root);

  assert.equal(scan.coverage, 'partial');
  assert.equal(scan.verdict, 'fail');
  assert.equal(scan.totalDependencies, 6);
  assert.deepEqual(scan.unpinned.map(item => item.name), ['range', 'wildcard', 'unpinned']);
  assert.deepEqual(scan.gitDependencies.map(item => [item.name, item.line]), [['reference', 8]]);
  assert.equal(scan.errors.length, 4);
  assert.equal(scan.coverageIssues.length, 5);
  assert.deepEqual(scan.auditedManifests, [
    { path: 'requirements.txt', ecosystem: 'python', declarationsChecked: 6, coverage: 'partial' }
  ]);
  assert.ok(scan.coverageIssues.some(issue => issue.code === 'unsupported-pip-directive' && issue.line === 9));
  assert.doesNotMatch(JSON.stringify(scan), /synthetic-password|synthetic-token|pip-include-secret|example\.invalid/);
});

test('static pyproject plus npm count each source and a Python lockfile does not satisfy npm', t => {
  const fixture = dependencyFixture(t);
  fixture.write('package.json', '{"dependencies":{"shared":"1.2.3"}}');
  fixture.write('pyproject.toml', [
    '[project]',
    'name = "fixture"',
    'dependencies = ["shared==1.2.3", "win[fast] (== 5.0rc2) ; os_name == \'nt\'"]',
    '[project.optional-dependencies]',
    'test = ["test-pkg==2.3.4"]',
    '[build-system]',
    'requires = ["setuptools==80.0.0"]'
  ].join('\n'));
  fixture.write('requirements/local.in', 'separate==3.1.0\n');
  fixture.write('uv.lock', 'synthetic presence fixture');
  const withoutJsLock = analyzeDependencyHealth(fixture.root);
  if (withoutJsLock.coverageIssues.some(issue => issue.code === 'toml-parser-unavailable')) {
    t.skip('Host Python with tomllib is unavailable.');
    return;
  }
  assert.equal(withoutJsLock.coverage, 'complete');
  assert.equal(withoutJsLock.verdict, 'fail');
  assert.match(withoutJsLock.errors[0], /No lockfile detected/);
  assert.equal(withoutJsLock.monorepoDrift.length, 0);
  assert.deepEqual(withoutJsLock.lockfiles, [{ path: 'uv.lock', ecosystem: 'python', type: 'uv' }]);
  assert.deepEqual(withoutJsLock.ecosystems, {
    javascript: { manifestsCount: 1, totalDependencies: 1 },
    python: { manifestsCount: 2, totalDependencies: 5 }
  });

  fixture.write('package-lock.json', 'synthetic presence fixture');
  const complete = analyzeDependencyHealth(fixture.root);
  assert.equal(complete.coverage, 'complete');
  assert.equal(complete.verdict, 'pass');
  assert.equal(complete.ok, true);
  assert.equal(complete.totalDependencies, 6);
  assert.deepEqual(complete.lockfiles.map(file => file.type), ['npm', 'uv']);
});

test('dynamic, Poetry and malformed pyproject inputs cannot become a pass', t => {
  const fixture = dependencyFixture(t);
  fixture.write('pyproject.toml', '[project]\ndynamic = ["dependencies"]\n[tool.poetry.dependencies]\nmodule = "^1.0"\n');
  fixture.write('packages/bad/pyproject.toml', '[project]\ndependencies = [\n');
  fixture.write('packages/legacy/pyproject.toml', '[tool.poetry.dependencies]\nmodule = "^1.0"\n');
  fixture.write('packages/wrong/pyproject.toml', '[project]\ndependencies = 12\n');
  const scan = analyzeDependencyHealth(fixture.root);
  if (scan.coverageIssues.some(issue => issue.code === 'toml-parser-unavailable')) {
    t.skip('Host Python with tomllib is unavailable.');
    return;
  }
  assert.equal(scan.coverage, 'partial');
  assert.equal(scan.verdict, 'inconclusive');
  assert.equal(scan.errors.length, 0);
  assert.equal(scan.totalDependencies, 0);
  for (const code of ['dynamic-python-dependencies', 'unsupported-python-metadata', 'invalid-manifest', 'invalid-declarations']) {
    assert.ok(scan.coverageIssues.some(issue => issue.code === code), code);
  }
});

test('workspace coverage marks declared out-of-scope and missing manifests', t => {
  const fixture = dependencyFixture(t);
  fixture.write('package.json', '{"workspaces":["packages/*","packages/missing","other/*"]}');
  fixture.write('pnpm-workspace.yaml', "packages:\n  - 'apps/*'\n  - 'nested/*'\n");
  fixture.write('packages/ready/package.json', '{}');
  fixture.write('apps/ready/package.json', '{}');

  const scan = analyzeDependencyHealth(fixture.root);
  assert.equal(scan.coverage, 'partial');
  assert.equal(scan.verdict, 'inconclusive');
  assert.equal(scan.manifestsCount, 3);
  assert.deepEqual(scan.auditedManifests.map(row => [row.path, row.coverage]), [
    ['package.json', 'partial'],
    ['packages/ready/package.json', 'complete'],
    ['apps/ready/package.json', 'complete']
  ]);
  assert.deepEqual(scan.coverageIssues.map(issue => [issue.path, issue.code]), [
    ['package.json', 'unsupported-workspace-pattern'],
    ['pnpm-workspace.yaml', 'unsupported-workspace-pattern']
  ]);
});

test('dependency discovery reports skipped links and capped workspaces', t => {
  const fixture = dependencyFixture(t);
  fixture.write('packages/first/package.json', '{}');
  const unscannable = path.join(fixture.root, 'requirements.txt');
  if (process.platform === 'win32') {
    fs.mkdirSync(unscannable);
  } else {
    fixture.write('name-outside-scope', '{"dependencies":{"hidden":"*"}}');
    fs.symlinkSync(path.join(fixture.root, 'name-outside-scope'), unscannable);
  }
  for (let i = 0; i < 66; i++) fixture.write(path.join('apps', 'app-' + i, 'package.json'), '{}');

  const scan = analyzeDependencyHealth(fixture.root);
  assert.equal(scan.coverage, 'partial');
  assert.equal(scan.verdict, 'inconclusive');
  assert.equal(scan.auditedManifests.some(row => row.path === 'requirements.txt'), false);
  assert.ok(scan.coverageIssues.some(issue => issue.code === 'not-regular'));
  assert.ok(scan.coverageIssues.some(issue => issue.code === 'discovery-limit'));
  assert.equal(scan.totalDependencies, 0);
});


test('JavaScript URL credentials stay out of all findings and version drift', t => {
  const fixture = dependencyFixture(t);
  fixture.write('package.json', '{"dependencies":{"fixture":"https://name:secret-token@example.invalid/package"}}');
  fixture.write('packages/other/package.json', '{"dependencies":{"fixture":"git+https://example.invalid/secret-path#branch"}}');
  fixture.write('pnpm-lock.yaml', 'presence only');
  const scan = analyzeDependencyHealth(fixture.root);

  assert.equal(scan.coverage, 'complete');
  assert.equal(scan.verdict, 'fail');
  assert.equal(scan.gitDependencies.length, 2);
  assert.equal(scan.monorepoDrift.length, 1);
  assert.doesNotMatch(JSON.stringify(scan), /secret-token|secret-path|example\.invalid/);
});

test('manifest inventory uses sanitized relative paths', t => {
  const fixture = dependencyFixture(t);
  fixture.write('packages/desk\u202eapp/package.json', '{}');
  const report = analyzeDependencyHealth(fixture.root);
  assert.deepEqual(report.auditedManifests, [
    { path: 'packages/desk?app/package.json', ecosystem: 'javascript', declarationsChecked: 0, coverage: 'complete' }
  ]);
});

test('comment-only pip lines do not hide the following requirement', t => {
  const fixture = dependencyFixture(t);
  const backslash = String.fromCharCode(92);
  fixture.write('requirements.txt', [
    '# comment ends with a backslash ' + backslash,
    'unpinned',
    'continued==2.1.0' + backslash,
    '# an in-progress requirement ends here ' + backslash,
    'pinned==2.3.4'
  ].join('\n'));
  const scan = analyzeDependencyHealth(fixture.root);
  assert.equal(scan.coverage, 'complete');
  assert.equal(scan.verdict, 'fail');
  assert.equal(scan.totalDependencies, 3);
  assert.deepEqual(scan.unpinned.map(item => [item.name, item.line]), [['unpinned', 2]]);
  assert.match(scan.errors[0], /requirements\.txt:2/);
});

test('nested requirements directories mark discovery partial', t => {
  const fixture = dependencyFixture(t);
  fixture.write('requirements.txt', 'root-pin==1.2.3\n');
  fixture.write('requirements/nested/production.txt', 'outside-current-depth\n');
  const scan = analyzeDependencyHealth(fixture.root);
  assert.equal(scan.coverage, 'partial');
  assert.equal(scan.verdict, 'inconclusive');
  assert.equal(scan.totalDependencies, 1);
  assert.ok(scan.coverageIssues.some(issue => issue.code === 'unsupported-requirements-directory'));
});

test('recognized pyproject tooling configuration is contextual to literal requirements', t => {
  const fixture = dependencyFixture(t);
  fixture.write('requirements.txt', 'pin==1.2.3\n');
  fixture.write('pyproject.toml', '[tool.ruff]\nline-length = 100\n[tool.black]\nline-length = 100\n');
  const scan = analyzeDependencyHealth(fixture.root);
  if (scan.coverageIssues.some(issue => issue.code === 'toml-parser-unavailable')) {
    t.skip('Host Python with tomllib is unavailable.');
    return;
  }
  assert.equal(scan.coverage, 'complete');
  assert.equal(scan.verdict, 'pass');
  assert.equal(scan.manifestsCount, 1);
  assert.equal(scan.totalDependencies, 1);
});

test('JavaScript audit detects tags, partial ranges, aliases and shorthand repository references', t => {
  const fixture = dependencyFixture(t);
  fixture.write('package.json', JSON.stringify({ dependencies: {
    disttag: 'next',
    wildcard: '1.x',
    floatingAlias: 'npm:another@latest',
    arbitraryRepo: 'owner/repo#branch',
    pinnedAlias: 'npm:@fixture/another@2.1.0',
    local: 'workspace:*',
    unsupported: 'not a version'
  } }));
  fixture.write('package-lock.json', 'presence only');
  const scan = analyzeDependencyHealth(fixture.root);
  assert.equal(scan.coverage, 'partial');
  assert.equal(scan.verdict, 'fail');
  assert.deepEqual(scan.unpinned.map(item => item.name), ['disttag', 'wildcard', 'floatingAlias']);
  assert.deepEqual(scan.gitDependencies.map(item => item.name), ['arbitraryRepo']);
  assert.equal(scan.totalDependencies, 6);
  assert.equal(scan.coverageIssues[0].code, 'unsupported-js-specifier');
});
