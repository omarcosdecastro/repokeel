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

test('heading anchors use visible labels and preserve literal code and comparisons', () => {
  assert.equal(githubSlug('Use <span title="A > B">ranges</span>'), 'use-ranges');
  assert.equal(githubSlug('Use `<T>`'), 'use-t');
  assert.equal(githubSlug('A < B or C > D'), 'a--b-or-c--d');
  assert.equal(githubSlug('Visit <https://example.org>'), 'visit-httpsexampleorg');
  assert.equal(githubSlug('Use <!-- note > here -->labels'), 'use-labels');
});

test('raw HTML warnings ignore Markdown in quoted attributes', () => {
  const md = ['<div title=\'first > **private**\'>', '<span title="second > [hidden](url)">Shown</span>', '0 < **bound** > 0', '</div>'].join('\n');
  const finding = lintGfm(md).find((item) => item.id === 'MD_HTML_BLOCK_MARKDOWN');
  assert.match(finding.message, /^Line 3 has Markdown/);
});

test('a comment marker inside an attribute cannot hide later headings', () => {
  const md = '<span title="<!-- editorial convention">Example</span>\n\n## Usage';
  assert.deepEqual(scanFences(md).visibleLines, md.split('\n'));
  assert.deepEqual([...headingSlugs(md)], ['usage']);
  const comment = '<span title=">">Shown</span><!-- real\nprivate\n-->After';
  assert.deepEqual(scanFences(comment).visibleLines, ['<span title=">">Shown</span>', '', 'After']);
});

test('an HTML comment closes even when it contains unmatched Markdown backticks', () => {
  const md = '<!-- ` -->shown<!-- second -->`\n\n## Usage';
  assert.deepEqual(scanFences(md).visibleLines, [' shown `', '', '## Usage']);
  assert.deepEqual([...headingSlugs(md)], ['usage']);
  assert.deepEqual(scanFences('`<!--` stays literal').visibleLines, ['`<!--` stays literal']);
});

test('text projection handles empty, incomplete and long input', () => {
  assert.equal(githubSlug(''), '');
  assert.equal(githubSlug('Use <span title="unfinished'), 'use-span-titleunfinished');
  assert.equal(githubSlug('<b title="a > b">x</b>'.repeat(10000)), 'x'.repeat(10000));
});

test('a wrapped attribute in a raw HTML block keeps comment markers literal', () => {
  const lines = ['<div title="first line', '<!-- second line">Visible</div>', '', '## Usage'];
  assert.deepEqual(scanFences(lines.join('\n')).visibleLines, lines);
  assert.deepEqual([...headingSlugs(lines.join('\n'))], ['usage']);
});

test('inline attributes can wrap inside a paragraph without starting comments', () => {
  const lines = ['Compare <span title="A > B', '<!-- editorial note">ranges</span>.', '', '## Usage'];
  assert.deepEqual(scanFences(lines.join('\n')).visibleLines, lines);
  assert.deepEqual([...headingSlugs(lines.join('\n'))], ['usage']);
  const fence = ['Use `<span>` in prose.', '```html', '<span title="open', '```', '<!-- real', '## Hidden', '-->', '## Visible'];
  assert.deepEqual([...headingSlugs(fence.join('\n'))], ['visible']);
});
