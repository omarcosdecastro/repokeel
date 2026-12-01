/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { extractHeadingSlugs, findBrokenRelativeLinks } from '../src/detector.js';

test('packages/core: extractHeadingSlugs generates correct GitHub/Docusaurus slugs', () => {
  const markdown = `
# Main Project Header
## Getting Started with Node.js & TypeScript
### 1. Installation (Advanced)
#### FAQ / Troubleshooting?
<a name="custom-anchor-point"></a>
<a id="another-anchor"></a>
`;

  const slugs = extractHeadingSlugs(markdown);
  assert.ok(slugs.has('main-project-header'));
  assert.ok(slugs.has('getting-started-with-nodejs--typescript') || slugs.has('getting-started-with-nodejs-typescript'));
  assert.ok(slugs.has('1-installation-advanced'));
  assert.ok(slugs.has('faq--troubleshooting') || slugs.has('faq-troubleshooting'));
  assert.ok(slugs.has('custom-anchor-point'));
  assert.ok(slugs.has('another-anchor'));
});

test('packages/core: findBrokenRelativeLinks validates in-page and cross-file anchor links', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'repokeel-anchor-test-'));

  try {
    const targetDoc = `
# Target Guide

## Section One
Content for section one.

## Section Two
Content for section two.
`;
    await fs.writeFile(path.join(tmpDir, 'guide.md'), targetDoc, 'utf8');

    const readmeContent = `
# Readme

## Overview
Check [Section One](./guide.md#section-one) or [Self Section](#overview).

## Broken Links
- [Dead Anchor](#non-existent-anchor)
- [Dead Cross Doc Anchor](./guide.md#missing-heading)
- [Missing File](./does-not-exist.md#section-one)
`;

    const brokenLinks = await findBrokenRelativeLinks(readmeContent, tmpDir);

    assert.ok(!brokenLinks.includes('./guide.md#section-one'));
    assert.ok(!brokenLinks.includes('#overview'));

    assert.ok(brokenLinks.includes('#non-existent-anchor'));
    assert.ok(brokenLinks.includes('./guide.md#missing-heading'));
    assert.ok(brokenLinks.includes('./does-not-exist.md#section-one'));
    assert.strictEqual(brokenLinks.length, 3);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('link checks decode fragments once and keep paths and reported links as written', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'repokeel-encoded-anchors-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const headings = '# Café\n<a id="literal%"></a>\n';
  await fs.writeFile(path.join(root, 'guide%20one.md'), headings);
  const links = [
    '#caf%C3%A9', '?view=full#caf%C3%A9', 'guide%20one.md#caf%C3%A9',
    'guide%20one.md?view=full#caf%C3%A9', '#literal%', 'guide%20one.md#literal%',
    '#', 'guide%20one.md#', '#caf%25C3%25A9', 'guide%20one.md?view=full#absent',
    '?view=full#absent', '#missing%', 'guide%20one.md#missing%',
  ];
  const content = headings + links.map(link => '[Read](' + link + ')').join('\n');
  assert.deepEqual(await findBrokenRelativeLinks(content, root), [
    '#caf%25C3%25A9', 'guide%20one.md?view=full#absent', '?view=full#absent',
    '#missing%', 'guide%20one.md#missing%',
  ]);
});

test('link checks inspect internal symlinks and skip destinations outside the repository', async (t) => {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'repokeel-linked-docs-'));
  t.after(() => fs.rm(parent, { recursive: true, force: true }));
  const root = path.join(parent, 'repo');
  await fs.mkdir(root);
  await fs.writeFile(path.join(root, 'guide.md'), 'Notes\n\n'.repeat(155000) + '# Contents\n');
  await fs.writeFile(path.join(parent, 'notes.md'), '# Contents\n');
  await fs.symlink(path.join(root, 'guide.md'), path.join(root, 'alias.md'), 'file');
  await fs.symlink(path.join(parent, 'notes.md'), path.join(root, 'elsewhere.md'), 'file');
  const links = ['guide.md#contents', 'alias.md#contents', '../notes.md#absent', 'elsewhere.md#absent', 'missing.md#next'];
  const unchecked = [];
  const broken = await findBrokenRelativeLinks(links.map(link => '[Read](' + link + ')').join('\n'), root,
    link => unchecked.push(link));
  assert.deepEqual(broken, ['missing.md#next']);
  assert.deepEqual(unchecked, ['../notes.md#absent', 'elsewhere.md#absent']);
});
