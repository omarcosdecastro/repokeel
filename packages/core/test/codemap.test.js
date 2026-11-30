/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import {
  tokenize,
  wordMatches,
  extractCodeNames,
  deriveMismatches,
  safePath,
  computeCodemapLayout,
  embedJsonSafe,
  renderCodemapHtml,
  validateCodemap,
  inferCodemap,
  buildCodemapLock,
  checkCodemapStale,
  auditCodemap
} from '../src/codemap.js';

test('packages/core/codemap: tokenize handles camelCase, kebab, snake, and plural normalization', () => {
  const tokens = tokenize('useCartControllers');
  assert.ok(tokens.has('use'));
  assert.ok(tokens.has('cart'));
  assert.ok(tokens.has('controller'));
  assert.strictEqual(tokens.has('controllers'), false);

  const snakeTokens = tokenize('payment_gateway_service');
  assert.ok(snakeTokens.has('payment'));
  assert.ok(snakeTokens.has('gateway'));
  assert.ok(snakeTokens.has('service'));

  const bossTokens = tokenize('boss');
  assert.ok(bossTokens.has('boss')); // does not strip -ss
});

test('packages/core/codemap: wordMatches evaluates subset token inclusion', () => {
  const names = ['useCartController', 'checkoutFlow'];
  assert.strictEqual(wordMatches('cart', names), true);
  assert.strictEqual(wordMatches('cart controller', names), true);
  assert.strictEqual(wordMatches('Basket', names), false);
  assert.strictEqual(wordMatches('', names), false);
});

test('packages/core/codemap: safePath blocks path traversal and absolute escapes', () => {
  const repo = '/mock/repo';
  assert.strictEqual(safePath(repo, '../outside.js'), null);
  assert.strictEqual(safePath(repo, '/etc/passwd'), null);
  assert.strictEqual(safePath(repo, 'sub/../../outside.js'), null);
  assert.strictEqual(safePath(repo, 'src/index.js'), path.resolve('/mock/repo/src/index.js'));
});

test('packages/core/codemap: deriveMismatches identifies red words and ranks by collision blast radius', () => {
  const mapData = {
    nodes: [
      {
        id: 'cart',
        path: 'src/cart.ts',
        evidence: [{ path: 'src/cart.ts', symbol: 'useCartController' }],
        aliases: [
          { word: 'Basket', source: 'README', path: 'README.md' },
          { word: 'cart', source: 'commit titles' }
        ]
      },
      {
        id: 'pay',
        path: 'src/pay.ts',
        evidence: [{ path: 'src/pay.ts', symbol: 'charge' }],
        aliases: [
          { word: 'payment service', source: 'UI text', path: 'app/ui.tsx' }
        ]
      }
    ],
    mismatches: [
      { word: 'Basket', code_name: 'useCartController', path: 'src/cart.ts', change: 'word' },
      { word: 'payment service', code_name: 'charge', path: 'src/pay.ts', change: 'code' }
    ]
  };

  const derived = deriveMismatches(mapData);
  assert.deepStrictEqual(derived.red.cart, ['Basket']);
  assert.deepStrictEqual(derived.red.pay, ['payment service']);

  // 'payment service' has source 'UI text' (user-facing, +2), so it scores higher
  assert.ok(derived.ranked_mismatches[0].score >= derived.ranked_mismatches[1].score);
});

test('packages/core/codemap: computeCodemapLayout creates layers and avoids cycle deadlocks', () => {
  const data = {
    boundaries: [{ id: 'core', label: 'Core' }],
    nodes: [
      { id: 'a', boundary: 'core' },
      { id: 'b', boundary: 'core' },
      { id: 'c', boundary: 'core' }
    ],
    edges: [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
      { from: 'c', to: 'a' } // cycle
    ]
  };

  const layout = computeCodemapLayout(data);
  assert.ok(Array.isArray(layout.columns));
  assert.ok(layout.bands.length > 0);
  assert.strictEqual(typeof layout.crossings, 'number');
});

test('packages/core/codemap: embedJsonSafe escapes left-angle-bracket to prevent script tag injection', () => {
  const payload = { title: '</script><script>alert("xss")</script>' };
  const safe = embedJsonSafe(payload);
  assert.strictEqual(safe.includes('</script>'), false);
  assert.ok(safe.includes('\\u003c/script>'));
});

test('packages/core/codemap: validateCodemap verifies ground truth against repository files', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-codemap-test-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'test'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'README.md'), '# Shop\nThe Basket page lets people buy things.\n', 'utf8');
    fs.writeFileSync(path.join(tmpDir, 'src/cart.ts'), 'export function useCartController() { return 1; }\n', 'utf8');
    fs.writeFileSync(path.join(tmpDir, 'test/cart.test.ts'), '// test\n', 'utf8');

    const validData = {
      generated_at: '',
      generated_from_commit: '',
      scope: [],
      boundaries: [{ id: 'app', label: 'App' }],
      nodes: [
        {
          id: 'cart',
          label: 'Cart',
          kind: 'controller',
          boundary: 'app',
          path: 'src/cart.ts',
          role: 'Cart state',
          entrypoints: ['useCartController'],
          tests: ['test/cart.test.ts'],
          constraints: [],
          evidence: [{ path: 'src/cart.ts', symbol: 'useCartController' }],
          aliases: [{ word: 'Basket', source: 'README', path: 'README.md' }]
        }
      ],
      edges: [],
      flows: [
        { name: 'F1', trigger: 'T1', steps: ['cart'], outcome: 'O1' },
        { name: 'F2', trigger: 'T2', steps: ['cart'], outcome: 'O2' },
        { name: 'F3', trigger: 'T3', steps: ['cart'], outcome: 'O3' }
      ],
      mismatches: [
        { word: 'Basket', code_name: 'useCartController', path: 'src/cart.ts', change: 'word' }
      ]
    };

    const result = validateCodemap(validData, tmpDir);
    assert.strictEqual(result.ok, true, `Expected valid, got: ${result.errors.join(', ')}`);

    // Tamper: missing evidence symbol
    const invalidData = JSON.parse(JSON.stringify(validData));
    invalidData.nodes[0].evidence[0].symbol = 'nonExistentFunction';
    const badResult = validateCodemap(invalidData, tmpDir);
    assert.strictEqual(badResult.ok, false);
    assert.ok(badResult.errors.some(e => e.includes('nonExistentFunction')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('packages/core/codemap: inferCodemap scaffolds grounded starter map from evidence', () => {
  const mockEvidence = {
    name: 'test-monorepo',
    isMonorepo: true,
    workspacePackages: ['packages/core', 'packages/cli']
  };

  const starter = inferCodemap(mockEvidence, process.cwd());
  assert.ok(starter.nodes.length >= 2);
  assert.deepEqual(starter.flows, []);
  assert.ok(starter.nodes.some(n => n.id === 'core'));
  assert.ok(starter.nodes.some(n => n.id === 'cli'));
});

test('packages/core/codemap: checkCodemapStale detects changes against lock', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-codemap-stale-'));
  try {
    const codemapDir = path.join(tmpDir, 'docs/codemap');
    fs.mkdirSync(codemapDir, { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });

    fs.writeFileSync(path.join(tmpDir, 'src/file.js'), 'export const x = 1;\n', 'utf8');

    const mapData = {
      generated_at: '2026-11-05T00:00:00Z',
      generated_from_commit: 'abc',
      scope: [],
      nodes: [
        { id: 'mod', path: 'src/file.js', evidence: [{ path: 'src/file.js', symbol: 'x' }] }
      ]
    };

    const jsonText = JSON.stringify(mapData, null, 2);
    const htmlText = '<html></html>';
    const lock = buildCodemapLock(tmpDir, mapData, jsonText, htmlText);

    fs.writeFileSync(path.join(codemapDir, 'codemap.json'), jsonText, 'utf8');
    fs.writeFileSync(path.join(codemapDir, 'codemap.html'), htmlText, 'utf8');
    fs.writeFileSync(path.join(codemapDir, 'codemap.lock'), JSON.stringify(lock, null, 2), 'utf8');

    // Initially fresh
    const freshCheck = checkCodemapStale(tmpDir);
    assert.strictEqual(freshCheck.stale, false);

    // Modify file
    fs.writeFileSync(path.join(tmpDir, 'src/file.js'), 'export const x = 2; // modified\n', 'utf8');
    const staleCheck = checkCodemapStale(tmpDir);
    assert.strictEqual(staleCheck.stale, true);
    assert.ok(staleCheck.changedNodes.includes('mod'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
