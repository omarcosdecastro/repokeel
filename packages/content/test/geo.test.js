/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { generateLlmsTxt, generateJsonLdSchema, recommendGitHubTopics, lintLlmsTxt } from '../src/geo.js';

test('packages/content: generateLlmsTxt follows llmstxt.org (H1, summary, link-only H2 sections)', () => {
  const meta = {
    name: 'repokeel',
    description: 'Repository Operating System',
    keywords: ['repository', 'governance', 'cli'],
    keyCapabilities: ['Deterministic audit'],
    quickStartCommands: ['node packages/cli/bin/repokeel.js audit'],
    coreFiles: [{ title: 'Architecture', path: 'docs/architecture.md', description: 'Core design spec' }]
  };
  const output = generateLlmsTxt(meta);
  assert.ok(output.startsWith('# repokeel\n'));
  assert.ok(output.includes('> Repository Operating System'));
  assert.ok(output.includes('### Quick start'), 'commands sit above the first H2, under an H3');
  assert.ok(output.includes('- [Architecture](docs/architecture.md): Core design spec'));
  assert.ok(!output.includes('llms-full.txt'), 'no Optional link unless the file exists');
  assert.ok(!/open-source engineering system|high reliability/.test(output), 'no invented prose');
  assert.deepStrictEqual(lintLlmsTxt(output), []);
});

test('packages/content: lintLlmsTxt flags the old free-form layout and missing files', () => {
  const old = '# x\n\n> s\n\n## Overview\n\nProse.\n\n## Key Capabilities\n\n- **Audit**: text\n\n## Quick Start\n\n```bash\nx\n```\n';
  assert.deepStrictEqual(lintLlmsTxt(old).map((f) => f.id), ['LLMS_SECTION_NOT_LINKS']);
  assert.strictEqual(lintLlmsTxt('no heading')[0].id, 'LLMS_NO_H1');
  assert.strictEqual(lintLlmsTxt('')[0].id, 'LLMS_NO_H1');
  assert.strictEqual(lintLlmsTxt(null)[0].id, 'LLMS_NO_H1');
  assert.ok(lintLlmsTxt('# x\nno quote').some((f) => f.id === 'LLMS_NO_SUMMARY'));
  const missing = lintLlmsTxt('# x\n> s\n## Docs\n- [A](docs/a.md)\n- [B](https://e.com)\n', { exists: () => false });
  assert.strictEqual(missing.length, 1);
  assert.match(missing[0].message, /docs\/a\.md/);
  const big = '# x\n> s\n## Docs\n' + '- [A](a.md)\n'.repeat(40000);
  assert.deepStrictEqual(lintLlmsTxt(big, { exists: () => true }), []);
});

test('packages/content: recommendGitHubTopics maps project corpus to high-intent tags', () => {
  const topics = recommendGitHubTopics('repokeel', 'Repository Operating System CLI for GitHub Actions CI and open source compliance');
  assert.ok(topics.includes('cli'));
  assert.ok(topics.includes('github-actions'));
  assert.ok(topics.includes('repository-management'));
  assert.ok(topics.includes('open-source'));
});

test('packages/content: generateJsonLdSchema outputs valid Schema.org structure', () => {
  const schema = generateJsonLdSchema({
    name: 'repokeel',
    description: 'Repository Operating System',
    license: 'MIT',
    repository: 'https://github.com/example/project'
  });
  assert.strictEqual(schema['@context'], 'https://schema.org');
  assert.strictEqual(schema['@type'], 'SoftwareSourceCode');
  assert.strictEqual(schema.name, 'repokeel');
  assert.ok(schema.license.includes('MIT'));
  assert.strictEqual(generateJsonLdSchema({ name: 'x' }).license, undefined, 'no license invented');
  assert.strictEqual(generateJsonLdSchema({ name: 'x' }).programmingLanguage, undefined, 'no language invented');
});
