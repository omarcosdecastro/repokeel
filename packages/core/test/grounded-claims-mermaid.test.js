/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyGroundedClaims, lintMermaidBlocks } from '../src/detector.js';
import { auditRepository } from '../src/auditor.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.resolve(__dirname, '../fixtures');
const goodRepoDir = path.join(fixturesDir, 'good-repo');

test('packages/core: verifyGroundedClaims validates existing file and valid line ranges', async () => {
  const content = `
This project enforces zero secrets:
Evidence: repo://package.json#L1-L5
`;
  const claims = await verifyGroundedClaims(content, goodRepoDir);
  assert.strictEqual(claims.length, 1);
  assert.strictEqual(claims[0].valid, true);
  assert.strictEqual(claims[0].filePath, 'package.json');
  assert.strictEqual(claims[0].startLine, 1);
  assert.strictEqual(claims[0].endLine, 5);
});

test('packages/core: verifyGroundedClaims flags missing files and line range overflows', async () => {
  const content = `
Invalid claims:
- Missing file: repo://src/does-not-exist.js#L1-L10
- Out of bounds: repo://package.json#L9999-L99999
`;
  const claims = await verifyGroundedClaims(content, goodRepoDir);
  assert.strictEqual(claims.length, 2);
  assert.strictEqual(claims[0].valid, false);
  assert.ok(claims[0].error.includes('does not exist on disk'));
  assert.strictEqual(claims[1].valid, false);
  assert.ok(claims[1].error.includes('exceeds file line count'));
});

test('packages/core: verifyGroundedClaims requires positive, ordered safe integer lines', async () => {
  const invalidRanges = ['#', '#L0', '#L3-L0', '#L5-L1', '#L1-L', '#L1.5', '#L9007199254740992'];
  const content = ['repo://package.json', 'repo://package.json#L2.',
    ...invalidRanges.map(range => `repo://package.json${range}`)].join('\n');
  const claims = await verifyGroundedClaims(content, goodRepoDir);
  assert.equal(claims.length, 2 + invalidRanges.length);
  assert.equal(claims[0].valid, true);
  assert.equal(claims[1].valid, true);
  assert.equal(claims[1].startLine, 2);
  assert.equal(claims[1].endLine, 2);
  for (const claim of claims.slice(2)) {
    assert.equal(claim.valid, false, claim.raw);
    assert.equal(claim.error, 'Citation line range must use positive, ordered line numbers');
  }
});

test('packages/core: verifyGroundedClaims checks only bounded regular files within the checkout', async (t) => {
  const scratch = await mkdtemp(path.join(tmpdir(), 'repokeel-citations-'));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const checkout = path.join(scratch, 'checkout');
  const neighboringFolder = path.join(scratch, 'checkout-neighbor');
  await mkdir(checkout);
  await mkdir(neighboringFolder);
  await writeFile(path.join(checkout, 'at-limit.txt'), Buffer.alloc(1024 * 1024, 'a'));
  await writeFile(path.join(checkout, 'over-limit.txt'), Buffer.alloc(1024 * 1024 + 1, 'a'));
  await writeFile(path.join(neighboringFolder, 'example.txt'), 'sample\n');
  await symlink(neighboringFolder, path.join(checkout, 'neighbor'), 'junction');

  const claims = await verifyGroundedClaims([
    'repo://at-limit.txt#L1',
    'repo://over-limit.txt',
    'repo://over-limit.txt#L1',
    'repo://neighbor/example.txt',
    'repo://neighbor/example.txt#L1',
  ].join('\n'), checkout);
  assert.deepEqual(claims.map(claim => claim.valid), [true, false, false, false, false]);
  assert.deepEqual(claims.map(claim => claim.error), [
    undefined,
    'Citation requires a readable, regular checkout file of at most 1048576 bytes',
    'Citation requires a readable, regular checkout file of at most 1048576 bytes',
    'Citation path must stay within the checkout',
    'Citation path must stay within the checkout',
  ]);

  const findings = auditRepository({
    hasReadme: true,
    readmePath: 'README.md',
    readmeH1Count: 1,
    readmeWordCount: 300,
    brokenRelativeLinks: [],
    badges: [],
    governanceFiles: {},
    structure: { rootFiles: [] },
    groundedClaims: claims,
  }, 'seed', 'library');
  const finding = findings.find(item => item.id === 'SIGNAL_STALE_GROUNDED_CLAIM');
  assert.match(finding.message, /Citation path must stay within the checkout/);
  assert.doesNotMatch(finding.message, /neighbor|example\.txt|over-limit\.txt|sample/);
});

test('packages/core: lintMermaidBlocks detects reserved keyword collisions and unquoted labels', () => {
  const badMermaid = `
\`\`\`mermaid
flowchart TD
  note["Starts here"]
  note --> B[calls foo(bar)]
  B --> C["invalid;label"]
\`\`\`
`;
  const findings = lintMermaidBlocks(badMermaid);
  assert.ok(findings.some(f => f.rule === 'RESERVED_KEYWORD_NODE_ID'));
  assert.ok(findings.some(f => f.rule === 'UNQUOTED_PARENTHESES_IN_LABEL'));
  assert.ok(findings.some(f => f.rule === 'SEMICOLON_IN_LABEL'));
});

test('packages/core: lintMermaidBlocks passes clean valid diagrams', () => {
  const goodMermaid = `
\`\`\`mermaid
flowchart TD
  Start["Initial Step"]
  Start --> Process["Execute foo"]
  Process --> Finish["Complete"]
\`\`\`
`;
  const findings = lintMermaidBlocks(goodMermaid);
  assert.strictEqual(findings.length, 0);
});

test('packages/core: auditRepository emits findings for stale claims and mermaid hazards', () => {
  const mockEvidence = {
    hasReadme: true,
    readmePath: 'README.md',
    readmeH1Count: 1,
    readmeWordCount: 300,
    brokenRelativeLinks: [],
    badges: [],
    governanceFiles: {
      'LICENSE': true,
      '.gitignore': true,
      'AGENTS.md': true
    },
    structure: { rootFiles: ['hero.svg'], isRootPolluted: false },
    groundedClaims: [
      { raw: 'repo://missing.js', filePath: 'missing.js', valid: false, error: 'File does not exist' }
    ],
    mermaidLintFindings: [
      { line: 2, rule: 'RESERVED_KEYWORD_NODE_ID', message: 'Keyword collision' }
    ]
  };

  const findings = auditRepository(mockEvidence, 'seed', 'library');
  assert.ok(findings.some(f => f.id === 'SIGNAL_STALE_GROUNDED_CLAIM'));
  assert.ok(findings.some(f => f.id === 'CONTENT_MERMAID_SYNTAX_HAZARD'));
});

test('architecture evidence belongs to a complete Mermaid block including a quoted block', async () => {
  const { hasArchitectureDiagram } = await import('../src/diagram-lint.js');
  const block = ['```mermaid', 'flowchart LR', 'A --> B', '```'];
  assert.ok(hasArchitectureDiagram(['1. Build', '', ...block.map(line => '    ' + line)].join('\n')));
  assert.equal(hasArchitectureDiagram(block.map(line => '    ' + line).join('\n')), false);
  assert.ok(hasArchitectureDiagram(block.map(line => '> ' + line).join('\n')));
  assert.equal(hasArchitectureDiagram(['```mermaid', 'pie', '```', 'flowchart LR', '```text', '```'].join('\n')), false);
  assert.equal(hasArchitectureDiagram(block.slice(0, -1).join('\n')), false);
});
