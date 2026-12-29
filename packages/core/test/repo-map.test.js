/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { detectProject } from '../src/detector.js';
import { generateRepoMap } from '../src/repo-map.js';

test('packages/core: generateRepoMap produces canonical sections from known paths', () => {
  const evidence = {
    name: 'test-application',
    description: 'Multi-tenant cloud application',
    manifestType: 'node',
    manifestPath: 'package.json',
    readmePath: 'README.md',
    hasWorkflows: true,
    workflowFiles: ['ci.yml'],
    hasTests: true,
    testPaths: ['test/server.test.js'],
    isMonorepo: true,
    workspacePackages: ['core', 'apps/api'],
    governanceFiles: { 'AGENTS.md': true, 'SECURITY.md': true },
    structure: { rootFiles: ['package.json', 'pnpm-workspace.yaml', 'README.md', 'AGENTS.md'] }
  };

  const map = generateRepoMap(evidence, {
    allPaths: ['packages/core/Cargo.toml', 'packages/core/src/main.rs', 'node_modules/vendor/index.js']
  });

  assert.ok(map.startsWith('# Repo Map: test-application'));
  assert.match(map, /Multi-tenant cloud application/);
  for (const section of ['Start Here', 'Main Flow', 'Important Files', 'Architecture', 'Ignore First', 'Open Questions']) {
    assert.ok(map.includes('## ' + section));
  }
  assert.ok(map.indexOf('**`package.json`**') < map.indexOf('**`AGENTS.md`**'));
  assert.equal([...map.matchAll(/\*\*`package\.json`\*\*/g)].length, 1);
  for (const observed of ['packages/core/Cargo.toml', 'pnpm-workspace.yaml', 'packages/core/', 'apps/api/', '.github/workflows/ci.yml', 'node_modules/', 'SECURITY.md']) {
    assert.ok(map.includes(observed), observed);
  }
  assert.match(map, /\*\*Package Manager:\*\* pnpm/);
  assert.match(map, /Workflow triggers and branch requirements are unknown/);
  assert.match(map, /Test execution and coverage are unknown/);
  assert.doesNotMatch(map, /packages\/core\/package\.json|apps\/api\/package\.json|src\/index\.js|every pull request|default branch|Governance Layering/);
  assert.doesNotMatch(map, /node_modules\/vendor\/index\.js|^.*\*\*`ci\.yml`/m);
});

test('packages/core: Markdown describes build files and keeps the README above nested packages', () => {
  const map = generateRepoMap({
    structure: { rootFiles: ['CMakeLists.txt', 'MODULE.bazel', 'README.md'] }
  }, {
    allPaths: [
      ...Array.from({ length: 12 }, (_, i) => 'lib/' + i + '/BUILD.bazel'),
      'dist/BUILD.bazel', '../MODULE.bazel'
    ]
  });
  const start = map.split('## Main Flow')[0];
  assert.match(start, /\*\*`CMakeLists\.txt`\*\*: CMake build configuration\./);
  assert.match(start, /\*\*`MODULE\.bazel`\*\*: Bazel module definition\./);
  assert.match(start, /\*\*`README\.md`\*\*: Repository documentation\./);
  assert.match(start, /\*\*`lib\/0\/BUILD\.bazel`\*\*: Bazel package build definition\./);
  assert.doesNotMatch(map, /dist\/BUILD|\.\.\/MODULE|No project manifest or workspace configuration/);
});

test('packages/core: GitHub Actions paths take precedence over workflow configuration names', () => {
  const names = ['wmill.yaml', 'trigger.config.ts', 'trigger.config.js', 'trigger.config.mjs'];
  const allPaths = names.map(name => '.github/workflows/' + name);
  const map = generateRepoMap({ name: 'Example', structure: { rootFiles: [] } }, { allPaths });
  assert.ok(map.includes('**`.github/workflows/wmill.yaml`**: GitHub Actions workflow definition.'));
  assert.doesNotMatch(map, /Trigger\.dev project configuration/);
});

test('packages/core: generateRepoMap marks sparse evidence without inventing files', () => {
  const evidence = {
    name: 'sparse-repo',
    manifestType: 'unknown',
    structure: { rootFiles: ['index.js'], isRootPolluted: true }
  };
  const map = generateRepoMap(evidence);

  assert.match(map, /No automated test suite detected/);
  assert.match(map, /No GitHub Actions workflows detected/);
  assert.match(map, /Multiple loose files in root/);
  assert.match(map, /\*\*`index\.js`\*\*: Repository file/);
  assert.match(map, /Component boundaries and dependencies are unknown/);
  assert.doesNotMatch(map, /src\/|lib\/|AGENTS\.md|README\.md|node_modules\/|Single Package Architecture|Public API exports/);
  const emptyMap = generateRepoMap({});
  assert.match(emptyMap, /Unknown\. No files ranked/);
  assert.doesNotMatch(emptyMap, /AGENTS\.md|Verified repository/);
});

test('packages/core: project detection yields relative manifest and prefixed workflow and docs paths', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'repokeel-map-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, '.github', 'workflows'), { recursive: true });
  await mkdir(path.join(root, 'docs'));
  await mkdir(path.join(root, 'src'));
  await writeFile(path.join(root, '.github', 'workflows', 'manual.yml'), 'on: workflow_dispatch\n');
  await writeFile(path.join(root, 'docs', 'guide.md'), '# Guide\n');
  await writeFile(path.join(root, 'package.json'), '{"name":"regular-package"}\n');

  const map = generateRepoMap(await detectProject(root));
  assert.match(map, /\*\*`package\.json`\*\*/);
  assert.match(map, /`src\/`: Detected directory/);
  assert.match(map, /\*\*`\.github\/workflows\/manual\.yml`\*\*/);
  assert.match(map, /\*\*`docs\/guide\.md`\*\*/);
  assert.match(map, /Workflow triggers and branch requirements are unknown/);
  assert.ok(!map.includes(root));
  assert.doesNotMatch(map, /README\.md|AGENTS\.md|pnpm-workspace\.yaml|every pull request|default branch/);
});

test('packages/core: the map reports root tooling signals without exposing dependency values or scripts', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'repokeel-map-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, 'package.json'), JSON.stringify({
    dependencies: { 'axe-core': '4.99.99', '@private/internal': '1', django: '1', vitest: '3' },
    devDependencies: {
      '@upstash/context7-mcp': '1', 'agent-browser': '1', 'chrome-devtools-mcp': '1',
      '@ast-grep/cli': '1', repomix: '1', lighthouse: '1', '@playwright/test': 'file:private-location', vitest: ' '
    },
    scripts: { postinstall: 'echo private-command' }
  }));
  const evidence = await detectProject(root);
  assert.deepEqual(evidence.toolingDependencies, [
    'vitest', '@playwright/test', 'axe-core', 'lighthouse', 'repomix', '@ast-grep/cli',
    '@upstash/context7-mcp', 'chrome-devtools-mcp', 'agent-browser'
  ]);
  assert.equal(Object.hasOwn(evidence, 'packageJson'), false);
  assert.equal(evidence.hasTests, false);
  const map = generateRepoMap(evidence);
  assert.match(map, /^\*\*Tooling signals:\*\* Vitest, Playwright Test, axe-core, Lighthouse, Repomix, ast-grep, Context7 MCP, Chrome DevTools MCP, agent-browser$/m);
  assert.doesNotMatch(map, /private|4\.99\.99|Django|installed|passing|Test paths or configuration/i);
});

test('packages/core: Playwright library and MCP declarations are distinct from Playwright Test', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'repokeel-map-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'packages', 'app'), { recursive: true });
  await writeFile(path.join(root, 'packages', 'app', 'package.json'), '{"dependencies":{"@playwright/test":"1"}}');
  await writeFile(path.join(root, 'package.json'), JSON.stringify({
    dependencies: {
      playwright: '1', '@playwright/mcp': '1', 'vitest-extra': '1',
      'context7-mcp': '1', 'chrome-devtools': '1', 'agent-browser-extra': '1'
    },
    devDependencies: { '@playwright/test': {}, vitest: '\t', 'axe-core': null, lighthouse: true },
    peerDependencies: { '@playwright/test': '1' },
    scripts: { lint: 'vitest && playwright test' }
  }));
  const evidence = await detectProject(root);
  assert.deepEqual(evidence.toolingDependencies, ['playwright', '@playwright/mcp']);
  const map = generateRepoMap(evidence);
  assert.match(map, /^\*\*Tooling signals:\*\* Playwright \(library\), Playwright MCP$/m);
  assert.doesNotMatch(map, /Playwright Test|Vitest|axe-core|Lighthouse/);
});

test('packages/core: blank, malformed and oversized manifests supply no tooling signals', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'repokeel-map-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const content of [
    '', '{"dependencies":{"vitest":"1"}', '{"dependencies":["vitest"],"devDependencies":"vitest"}',
    '{"dependencies":{"__proto__":{"vitest":"1"},"vitest":""}}',
    '{"dependencies":{"vitest":"1"}}' + ' '.repeat(256 * 1024)
  ]) {
    await writeFile(path.join(root, 'package.json'), content);
    const map = generateRepoMap(await detectProject(root));
    assert.doesNotMatch(map, /Tooling signals|Vitest/);
  }
});
