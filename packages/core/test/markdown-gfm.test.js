/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { githubSlug, headingSlugs, lintGfm, scanFences } from '../src/markdown-gfm.js';
import { extractHeadingSlugs } from '../src/detector.js';

const ids = (md, opts) => lintGfm(md, opts).map((f) => f.id);

test('slug: GitHub rules for accents, punctuation, code, links and repeats', () => {
  assert.equal(githubSlug('Início Rápido'), 'início-rápido');
  assert.equal(githubSlug('What is `repokeel`?'), 'what-is-repokeel');
  assert.equal(githubSlug('See [the docs](docs/a.md) & more'), 'see-the-docs--more');
  assert.equal(githubSlug('snake_case **bold**'), 'snake_case-bold');
  const slugs = headingSlugs('# Usage\n## Usage\n```bash\n# Usage\n```\n## Usage ##\n');
  assert.deepEqual([...slugs], ['usage', 'usage-1', 'usage-2']);
  assert.ok(extractHeadingSlugs('## Conteúdo').has('conteúdo'), 'detector uses the same rules');
});

test('fences: nested backtick fences and tilde fences are tracked', () => {
  const { fences } = scanFences('````md\n```bash\nx\n```\n````\n~~~\ny\n~~~\n');
  assert.deepEqual(fences.map((f) => f.info), ['md', '']);
});

test('MD_CODE_NO_LANG: bare fence flagged, tagged fence clean', () => {
  assert.ok(ids('# T\n```\nnpm test\n```\n').includes('MD_CODE_NO_LANG'));
  assert.ok(!ids('# T\n```bash\nnpm test\n```\n').includes('MD_CODE_NO_LANG'));
  assert.ok(!ids('# T\nInline ```x``` is not a fence.\n').includes('MD_CODE_NO_LANG'));
});

test('alerts: nested, overuse and back-to-back alerts', () => {
  assert.ok(ids('# T\n- item\n  > [!NOTE]\n  > x\n').includes('MD_ALERT_NESTED'));
  assert.ok(ids('# T\n> > [!TIP]\n> > x\n').includes('MD_ALERT_NESTED'));
  const many = '# T\n> [!NOTE]\n> a\n\ntext\n\n> [!TIP]\n> b\n\ntext\n\n> [!WARNING]\n> c\n';
  assert.ok(ids(many).includes('MD_ALERT_OVERUSE'));
  assert.ok(!ids(many).includes('MD_ALERT_CONSECUTIVE'));
  assert.ok(ids('# T\n> [!NOTE]\n> a\n\n> [!TIP]\n> b\n').includes('MD_ALERT_CONSECUTIVE'));
  assert.deepEqual(ids('# T\n> [!IMPORTANT]\n> one alert is fine\n'), []);
  assert.deepEqual(ids('# T\n```md\n> [!NOTE]\n- > [!TIP]\n```\n'), [], 'alerts inside code are examples');
});

test('MD_ANCHOR_BROKEN: TOC links checked against GitHub slugs', () => {
  const good = '# Projeto\n- [Início rápido](#início-rápido)\n- [Uso](#uso-1)\n## Início Rápido\n## Uso\n## Uso\n';
  assert.ok(!ids(good).includes('MD_ANCHOR_BROKEN'));
  assert.ok(!ids('# P\n[x](#in%C3%ADcio)\n## Início\n').includes('MD_ANCHOR_BROKEN'), 'percent-encoded anchors decode');
  const bad = lintGfm('# P\n[Install](#instalation)\n## Installation\n');
  assert.equal(bad[0].id, 'MD_ANCHOR_BROKEN');
  assert.match(bad[0].message, /#instalation \(line 2\)/);
  assert.ok(!ids('# P\n`[x](#nowhere)`\n').includes('MD_ANCHOR_BROKEN'), 'inline code is not a link');
});

test('MD_README_FRONTMATTER: only for README files', () => {
  const fm = '---\ntitle: x\n---\n# X\n';
  assert.ok(ids(fm, { file: 'README.md' }).includes('MD_README_FRONTMATTER'));
  assert.ok(ids('\uFEFF' + fm, { file: 'docs/README.pt-BR.md' }).includes('MD_README_FRONTMATTER'));
  assert.ok(!ids(fm, { file: 'SKILL.md' }).includes('MD_README_FRONTMATTER'));
});

test('Markdown inside an HTML block shows literally on GitHub', () => {
  const broken = '<div align="center">\n  **English** • [Português](README.pt-BR.md)\n</div>\n';
  assert.ok(ids(broken).includes('MD_HTML_BLOCK_MARKDOWN'));
  assert.ok(ids('<p align="center">**bold**</p>\n').includes('MD_HTML_BLOCK_MARKDOWN'));
  const fine = [
    '<div align="center">\n\n**English** • [Português](README.pt-BR.md)\n\n</div>\n',
    '<p align="center"><b>English</b> · <a href="README.pt-BR.md">Português</a></p>\n',
    '<div align="center">\n  <img src="a.svg" alt="[x](y)" />\n</div>\n',
    '```html\n<div>\n**not rendered anyway**\n</div>\n```\n',
    'Text with **bold** and [a link](x).\n'
  ];
  for (const md of fine) assert.ok(!ids(md).includes('MD_HTML_BLOCK_MARKDOWN'), md);
});

test('blank, malformed and oversized input', () => {
  assert.deepEqual(lintGfm(''), []);
  assert.deepEqual(lintGfm(null), []);
  assert.ok(Array.isArray(lintGfm('```\n'.repeat(3) + '\u0000\u202E')));
  const big = '# H\n' + '[a](#h)\n'.repeat(50000);
  const t0 = Date.now();
  assert.deepEqual(ids(big), []);
  assert.ok(Date.now() - t0 < 3000, 'linear time on 50k links');
});
