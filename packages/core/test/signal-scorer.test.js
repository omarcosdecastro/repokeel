/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { scoreFilePath, isNoisePath, pickHighSignalFiles } from '../src/signal-scorer.js';
import { detectTechStack } from '../src/stack-detector.js';

test('packages/core: isNoisePath detects noise and ignores essential files', () => {
  assert.strictEqual(isNoisePath('assets/logo.png'), true);
  assert.strictEqual(isNoisePath('dist/bundle.js'), true);
  assert.strictEqual(isNoisePath('node_modules/express/index.js'), true);
  assert.strictEqual(isNoisePath('pnpm-lock.yaml'), true);
  assert.strictEqual(isNoisePath('package-lock.json'), true);
  assert.strictEqual(isNoisePath('src/main.min.js'), true);

  assert.strictEqual(isNoisePath('package.json'), false);
  assert.strictEqual(isNoisePath('src/index.js'), false);
  assert.strictEqual(isNoisePath('README.md'), false);
  assert.strictEqual(isNoisePath('AGENTS.md'), false);
});

test('packages/core: scoreFilePath prioritizes manifests, entrypoints, and configs', () => {
  assert.strictEqual(scoreFilePath('package.json'), 100);
  assert.strictEqual(scoreFilePath('pyproject.toml'), 100);
  assert.strictEqual(scoreFilePath('Cargo.toml'), 100);
  assert.strictEqual(scoreFilePath('README.md'), 90);
  assert.strictEqual(scoreFilePath('AGENTS.md'), 90);
  assert.strictEqual(scoreFilePath('bin/repokeel.js'), 85);
  assert.strictEqual(scoreFilePath('src/index.js'), 80);
  assert.strictEqual(scoreFilePath('Dockerfile'), 75);
  assert.strictEqual(scoreFilePath('.github/workflows/ci.yml'), 75);
  assert.strictEqual(scoreFilePath('tsconfig.json'), 70);
  assert.strictEqual(scoreFilePath('src/utils.js'), 60);
  assert.strictEqual(scoreFilePath('test/app.test.js'), 40);
  assert.strictEqual(scoreFilePath('assets/banner.png'), 0); // noise
});

test('packages/core: CMake and Bazel descriptors use exact normalized names and respect noise', () => {
  for (const name of ['CMakeLists.txt', 'MODULE.bazel', 'BUILD.bazel']) {
    assert.strictEqual(scoreFilePath(name), 100);
    assert.strictEqual(scoreFilePath('packages/lib/' + name), 75);
    assert.strictEqual(scoreFilePath('src\\' + name.toUpperCase()), 75);
    assert.strictEqual(scoreFilePath('app/build/' + name), 0);
    assert.strictEqual(scoreFilePath('old-' + name), 10);
    assert.strictEqual(scoreFilePath(name + '.bak'), 10);
  }
  assert.strictEqual(scoreFilePath('MODULE.bazel.lock'), 0);
  assert.strictEqual(scoreFilePath('BUILD'), 0); // Existing build directory noise rule.
  assert.strictEqual(scoreFilePath('rules.bazel'), 10);
});

test('packages/core: workflow signals require exact filenames and preserve noise exclusions', () => {
  for (const name of ['wmill.yaml', 'trigger.config.ts', 'trigger.config.js', 'trigger.config.mjs']) {
    assert.strictEqual(scoreFilePath(name), 70);
    assert.strictEqual(scoreFilePath('.github/workflows/' + name), 75);
    assert.strictEqual(scoreFilePath('src/jobs/' + name), 70);
    assert.strictEqual(scoreFilePath('packages\\jobs\\' + name), 70);
    assert.strictEqual(scoreFilePath('jobs/build/' + name), 0);
    assert.strictEqual(scoreFilePath('node_modules/' + name), 0);
    assert.strictEqual(scoreFilePath(name.toUpperCase()), 10);
    assert.strictEqual(scoreFilePath('old-' + name), 10);
    assert.strictEqual(scoreFilePath('src/' + name + '.bak'), 60);
  }
  for (const name of ['wmill.yml', 'trigger.config.cjs', 'trigger.config.mts', 'trigger.config.tsx']) {
    assert.strictEqual(scoreFilePath(name), 10);
  }
});

test('packages/core: pickHighSignalFiles selects top files sorted by significance', () => {
  const paths = [
    'assets/hero.png',
    'src/helper.js',
    'README.md',
    'package.json',
    'node_modules/foo/bar.js',
    'bin/cli.js',
    'test/core.test.js',
    'pnpm-lock.yaml'
  ];

  const top = pickHighSignalFiles(paths, 3);
  assert.strictEqual(top.length, 3);
  assert.strictEqual(top[0].path, 'package.json');
  assert.strictEqual(top[0].score, 100);
  assert.strictEqual(top[1].path, 'README.md');
  assert.strictEqual(top[1].score, 90);
  assert.strictEqual(top[2].path, 'bin/cli.js');
  assert.strictEqual(top[2].score, 85);
});

test('packages/core: detectTechStack identifies languages, package managers, and tooling', () => {
  const evidence = {
    manifestType: 'node',
    hasWorkflows: true,
    workflowFiles: ['.github/workflows/ci.yml'],
    packageJson: {
      dependencies: {
        'react': '^19.0.0',
        'next': '^15.0.0',
        '@prisma/client': '^6.0.0'
      },
      devDependencies: {
        'typescript': '^5.0.0',
        'vitest': '^2.0.0'
      }
    },
    structure: {
      rootFiles: ['package.json', 'pnpm-lock.yaml', 'tsconfig.json', 'Dockerfile']
    }
  };

  const stack = detectTechStack(evidence, ['package.json', 'pnpm-lock.yaml', 'tsconfig.json', 'Dockerfile', 'src/app.tsx']);

  assert.ok(stack.languages.includes('JavaScript'));
  assert.ok(stack.languages.includes('TypeScript'));
  assert.ok(stack.packageManagers.includes('pnpm'));
  assert.ok(stack.infrastructure.includes('Docker'));
  assert.ok(stack.infrastructure.includes('GitHub Actions'));
  assert.ok(stack.frameworks.includes('React'));
  assert.ok(stack.frameworks.includes('Next.js'));
  assert.ok(stack.databases.includes('Prisma'));
  assert.ok(stack.tooling.includes('TypeScript'));
  assert.ok(stack.tooling.includes('Vitest'));
});

test('packages/core: tooling labels are allowlisted and deduplicated across evidence sources', () => {
  const stack = detectTechStack({
    toolingDependencies: ['eslint', 'eslint', 'untrusted', 'vitest-extra'],
    packageJson: {
      devDependencies: { eslint: '1', vitest: false, '@playwright/test': ['1'], jest: '1' },
      dependencies: Object.create({ vitest: '1' })
    }
  }, ['eslint.config.js', '.changeset/config.json', 'renovate.json']);
  assert.deepEqual(stack.tooling, ['Jest', 'ESLint', 'Changesets', 'Renovate']);
});
