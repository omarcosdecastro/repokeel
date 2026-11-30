/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inferCodemap, renderCodemapHtml, safePath, validateCodemap } from '../src/codemap.js';

function fixture(t, files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-infer-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [file, value] of Object.entries(files)) {
    const full = path.join(dir, file);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, typeof value === 'string' ? value : JSON.stringify(value));
  }
  return dir;
}

const workspace = (...workspacePackages) => ({ isMonorepo: true, workspacePackages });

test('codemap inference cites declared workspace dependencies regardless of package order', t => {
  const dir = fixture(t, {
    'packages/app/package.json': {
      name: '@work/app', main: './src/index.js',
      dependencies: { '@work/helper': 'workspace:*', '@work/unrelated': '^1.0.0' }
    },
    'packages/app/src/index.js': '// export function invented() {}\nexport * from "./entry.js";',
    'packages/app/src/entry.js': 'export function run() {}',
    'packages/helper/package.json': { name: '@work/helper' },
    'packages/unrelated/package.json': { name: '@work/unrelated' },
    'README.md': '# Another name\n'
  });
  const first = inferCodemap(workspace('helper', 'unrelated', 'app'), dir);
  const second = inferCodemap(workspace('packages/app', 'packages/helper', 'packages/unrelated'), dir);
  assert.deepEqual(first.nodes, second.nodes);
  assert.deepEqual(first.edges, second.edges);
  assert.deepEqual(first.edges, [{
    from: 'app', to: 'helper', type: 'depends_on',
    evidence: [{ path: 'packages/app/package.json', symbol: '"@work/helper":"workspace:*"' }]
  }]);
  assert.deepEqual(first.nodes[0].entrypoints, ['packages/app/src/index.js']);
  assert.deepEqual(first.nodes[0].evidence, [{ path: 'packages/app/package.json', symbol: '"name":"@work/app"' }]);
  assert.ok(first.nodes.every(node => node.aliases.length === 0));
  assert.deepEqual(first.flows, []);
  assert.deepEqual(first.mismatches, []);
  const validation = validateCodemap(first, dir);
  assert.deepEqual(validation.errors, []);
  assert.equal(validation.ok, true);
  const { page } = renderCodemapHtml(first, validation, {}, 'R&D $& <tools>');
  const embedded = JSON.parse(page.match(/<script id="codemap-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(embedded.repo, 'R&D $& <tools>');
  assert.equal(embedded.lock.dirty, null);
  assert.ok(page.includes('<title>R&amp;D $&amp; &lt;tools&gt; codemap</title>'));
  assert.deepEqual(embedded.map.edges, first.edges);
  assert.match(page, /\.t-depends_on\{/);
  assert.match(page, /Direct relationships/);
});

test('codemap inference omits ambiguous dependencies and emits a safe ID for reserved names', t => {
  const dir = fixture(t, {
    'packages/constructor/package.json': { name: 'caller', dependencies: {
      helper: 'workspace:*', renamed: 'workspace:target@*', absent: 'workspace:*'
    } },
    'packages/helper/package.json': { name: 'helper' },
    'extra/helper/package.json': { name: 'helper' },
    'packages/renamed/package.json': { name: 'renamed' }
  });
  const starter = inferCodemap(workspace('constructor', 'helper', 'extra/helper', 'renamed'), dir);
  assert.equal(new Set(starter.nodes.map(node => node.id)).size, 4);
  assert.ok(starter.nodes.some(node => node.id === 'constructor-2'));
  assert.deepEqual(starter.edges, []);
  assert.equal(validateCodemap(starter, dir).ok, true);
});

test('codemap inference cites a leading JavaScript re-export and ignores comment or string examples', t => {
  const commented = '/* export const invented = true; */\n';
  const dir = fixture(t, {
    'src/index.js': `${commented}export * from './feature.js';\n`,
    'src/feature.js': 'export const feature = true;\n'
  });
  const starter = inferCodemap({}, dir);
  assert.deepEqual(starter.nodes[0].evidence, [{ path: 'src/index.js', symbol: "export * from './feature.js'" }]);
  assert.equal(validateCodemap(starter, dir).ok, true);
  fs.writeFileSync(path.join(dir, 'src/index.js'), commented + 'const sample = `\nexport const invented = true;\n`;');
  assert.deepEqual(inferCodemap({}, dir).nodes, []);
});

test('codemap inference stays empty on documentation-only, malformed, blank and oversized input', t => {
  const dir = fixture(t);
  for (const [file, content] of [
    ['README.md', '# Documented project\n'],
    ['main.py', 'def main():\n    return 1\n'],
    ['package.json', '{broken'],
    ['package.json', ''],
    ['package.json', `{"name":"large"}${' '.repeat(257 * 1024)}`]
  ]) {
    fs.writeFileSync(path.join(dir, file), content);
    const starter = inferCodemap({}, dir);
    assert.deepEqual(starter.nodes, []);
    assert.deepEqual(starter.boundaries, []);
    assert.deepEqual(starter.flows, []);
  }
});

test('codemap inference and file validation reject escaping symlinks and traversal', t => {
  const outside = fixture(t, { 'package.json': { name: 'external' }, 'index.js': 'export const outside = true;\n' });
  const dir = fixture(t, { 'packages/app/package.json': { name: 'app', main: '../../index.js' }, 'local.js': 'export const local = true;' });
  fs.symlinkSync(outside, path.join(dir, 'packages', 'outside'), 'dir');
  fs.symlinkSync('local.js', path.join(dir, 'linked.js'), 'file');
  fs.symlinkSync('absent.js', path.join(dir, 'dangling.js'), 'file');
  assert.equal(safePath(dir, 'packages/outside/package.json'), null);
  assert.equal(safePath(dir, 'packages/outside/missing.js'), null);
  assert.equal(safePath(dir, 'dangling.js'), null);
  assert.equal(safePath(dir, 'C:outside.js'), null);
  assert.equal(safePath(dir, 'linked.js'), path.join(dir, 'linked.js'));
  assert.equal(safePath(dir, 'absent.js'), path.join(dir, 'absent.js'));
  const starter = inferCodemap(workspace('app', 'outside', '..', '../outside', outside, null), dir);
  assert.deepEqual(starter.nodes.map(node => [node.id, node.entrypoints]), [['app', []]]);
  starter.nodes[0].evidence.push({ path: 'packages/outside/package.json', symbol: 'external' });
  assert.equal(validateCodemap(starter, dir).ok, false);
});
