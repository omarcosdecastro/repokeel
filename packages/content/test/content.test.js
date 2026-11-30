/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { validateSectionOrder } from '../src/contract.js';
import { detectJargon, filterJargon } from '../src/jargon.js';
import { assembleReadme } from '../src/assembler.js';
import { extractBloatedSections, parseNumberPrefix, stripNumberPrefix, formatDocFrontmatter } from '../src/docs-sync.js';

test('packages/content: section order validation', () => {
  const validReadme = `
# Sample

## Why
Some reason

## Quick Start
\`\`\`bash
npm install
\`\`\`

## Architecture
Diagram

## License
MIT
`;
  const validResult = validateSectionOrder(validReadme);
  assert.strictEqual(validResult.valid, true);

  const invalidReadme = `
# Sample

## License
MIT

## Quick Start
npm install
`;
  const invalidResult = validateSectionOrder(invalidReadme);
  assert.strictEqual(invalidResult.valid, false);
  assert.ok(invalidResult.errors.length > 0);
});

test('packages/content: jargon detector and filter', () => {
  const text = 'Our blazing fast engine offers a game-changing, seamless experience with next-generation capabilities.';
  const detected = detectJargon(text);
  assert.strictEqual(detected.length, 4);

  const cleaned = filterJargon(text);
  assert.ok(!cleaned.includes('blazing fast'));
  assert.ok(!cleaned.includes('game-changing'));
  assert.ok(!cleaned.includes('seamless'));
  assert.ok(!cleaned.includes('next-generation'));
});

test('packages/content: assembler produces clean canonical README without placeholders', () => {
  const readme = assembleReadme({
    name: 'demo-app',
    tagline: 'A fast demo app',
    heroPath: 'assets/hero.svg',
    whyBullets: ['Solve latency', 'Simplify config', 'Automate builds'],
    quickStartCommands: ['pnpm install', 'pnpm dev'],
    whatItDoes: 'Compiles assets in under 5ms and serves on port 3000.',
    limitations: ['Node >= 20 required', 'No Windows native support yet'],
    licenseType: 'MIT',
    licensePath: 'LICENSE'
  });

  assert.ok(readme.includes('# demo-app'));
  assert.ok(readme.includes('> A fast demo app'));
  assert.ok(readme.includes('## Why'));
  assert.ok(readme.includes('## Quick Start'));
  assert.ok(readme.includes('## What It Does'));
  assert.ok(readme.includes('## Status & Limitations'));
  assert.ok(readme.includes('## License'));
  // Empty sections should not be rendered
  assert.ok(!readme.includes('## Architecture'));
  assert.ok(!readme.includes('## Configuration'));
});

test('assembler omits unsupported sections and keeps explicit author content', () => {
  assert.strictEqual(assembleReadme({ name: 'draft' }), '# draft\n');
  const content = assembleReadme({ name: 'draft', contributingText: 'Open a draft proposal.',
    starCta: 'Bookmark this example.', maintainer: 'River', licenseType: 'MIT', usage: 'Read a local file.' });
  for (const supplied of ['Open a draft proposal.', 'Bookmark this example.', 'River', 'MIT', 'Read a local file.']) {
    assert.ok(content.includes(supplied));
  }
  assert.doesNotMatch(content, /\]\(LICENSE\)|CONTRIBUTING\.md|Active v0\.x|Requires Node\.js/);
});

test('packages/content: docs-sync extracts bloated sections to hub links', () => {
  const longParagraph = 'word '.repeat(300);
  const bloatedReadme = `
# Big Repo

## Why
Short why

## Deep Architecture Guide
${longParagraph}

## License
MIT
`;
  const result = extractBloatedSections(bloatedReadme);
  assert.strictEqual(result.extracted.length, 1);
  assert.strictEqual(result.extracted[0].title, 'Deep Architecture Guide');
  assert.strictEqual(result.extracted[0].slug, 'deep-architecture-guide');
  assert.ok(result.hubContent.includes('docs/deep-architecture-guide.md'));
});

test('packages/content: docusaurus number prefix parsing and stripping', () => {
  const parsed1 = parseNumberPrefix('01-getting-started.md');
  assert.deepStrictEqual(parsed1, {
    numberPrefix: 1,
    suffix: 'getting-started.md',
    filenameName: 'getting-started'
  });

  const parsedDecimal = parseNumberPrefix('02.5_advanced_config.md');
  assert.deepStrictEqual(parsedDecimal, {
    numberPrefix: 2.5,
    suffix: 'advanced_config.md',
    filenameName: 'advanced_config'
  });

  assert.strictEqual(parseNumberPrefix('regular-file.md'), undefined);
  assert.strictEqual(stripNumberPrefix('10 - my guide.md'), 'my guide.md');
  assert.strictEqual(stripNumberPrefix('architecture.md'), 'architecture.md');

  const frontmatter = formatDocFrontmatter({
    id: 'intro',
    title: 'Introduction Guide',
    description: 'A quick overview',
    slug: '/intro',
    sidebar_position: 1,
    sidebar_label: 'Intro',
    keywords: ['guide', 'overview'],
    tags: ['docs']
  });

  assert.ok(frontmatter.startsWith('---\n'));
  assert.ok(frontmatter.includes('id: intro'));
  assert.ok(frontmatter.includes('title: "Introduction Guide"'));
  assert.ok(frontmatter.includes('sidebar_position: 1'));
  assert.ok(frontmatter.includes('keywords:\n  - "guide"\n  - "overview"'));
  assert.ok(frontmatter.endsWith('\n---'));
});



test('star CTA stays opt-in, preserves custom copy and uses a neutral bookmark default', () => {
  for (const value of [undefined, false, '']) {
    assert.doesNotMatch(assembleReadme({ name: 'sample', starCta: value }), /Bookmark|Star the Repository|starring/);
  }
  const defaultCopy = assembleReadme({ name: 'sample', starCta: true });
  assert.match(defaultCopy, /bookmark/i);
  assert.doesNotMatch(defaultCopy, /supports ongoing maintenance|helps other engineers|please consider/);
  const custom = assembleReadme({ name: 'sample', starCta: 'Keep my custom wording.' });
  assert.match(custom, /Keep my custom wording\./);
});
