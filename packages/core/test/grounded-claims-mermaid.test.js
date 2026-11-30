/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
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
