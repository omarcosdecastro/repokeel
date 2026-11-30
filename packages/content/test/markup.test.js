/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_MARKUPS,
  README_PRECEDENCE,
  detectMarkupFormat,
  resolveCanonicalReadme,
  lintMarkupSecurity
} from '../src/markup.js';

test('detectMarkupFormat identifies all canonical GitHub markup extensions', () => {
  assert.equal(detectMarkupFormat('README.md')?.format, 'markdown');
  assert.equal(detectMarkupFormat('guide.markdown')?.format, 'markdown');
  assert.equal(detectMarkupFormat('doc.rst')?.format, 'restructuredtext');
  assert.equal(detectMarkupFormat('manual.adoc')?.format, 'asciidoc');
  assert.equal(detectMarkupFormat('notes.org')?.format, 'org');
  assert.equal(detectMarkupFormat('page.textile')?.format, 'textile');
  assert.equal(detectMarkupFormat('api.rdoc')?.format, 'rdoc');
  assert.equal(detectMarkupFormat('wiki.mediawiki')?.format, 'mediawiki');
  assert.equal(detectMarkupFormat('syntax.creole')?.format, 'creole');
  assert.equal(detectMarkupFormat('perl.pod')?.format, 'pod');
  assert.equal(detectMarkupFormat('perl6.pod6')?.format, 'pod6');
  assert.equal(detectMarkupFormat('unknown.xyz'), null);
});

test('resolveCanonicalReadme resolves exact GitHub precedence hierarchy', () => {
  const files = ['README.rst', 'README.md', 'README.adoc', 'package.json'];
  const result = resolveCanonicalReadme(files);

  assert.equal(result.canonical, 'README.md');
  assert.equal(result.format, 'markdown');
  assert.equal(result.hasCollision, true);
  assert.deepEqual(result.shadowed, ['README.rst', 'README.adoc']);
});

test('resolveCanonicalReadme selects single README without collision', () => {
  const files = ['src/index.js', 'README.adoc', 'package.json'];
  const result = resolveCanonicalReadme(files);

  assert.equal(result.canonical, 'README.adoc');
  assert.equal(result.format, 'asciidoc');
  assert.equal(result.hasCollision, false);
  assert.deepEqual(result.shadowed, []);
});

test('resolveCanonicalReadme returns null when no README file exists', () => {
  const files = ['src/index.js', 'package.json'];
  const result = resolveCanonicalReadme(files);

  assert.equal(result.canonical, null);
  assert.equal(result.hasCollision, false);
});

test('lintMarkupSecurity flags HTML pipeline sanitizer violations', () => {
  const dangerousMarkup = `
# Project Title

<script>alert("xss")</script>
<style>body { display: none; }</style>
<p style="color: red;">Styled text</p>
<a href="javascript:doEvil()">Click here</a>
<iframe src="https://evil.com"></iframe>
  `;

  const report = lintMarkupSecurity(dangerousMarkup);
  assert.equal(report.valid, false);
  assert.equal(report.violations.length, 5);

  const codes = report.violations.map(v => v.code);
  assert.ok(codes.includes('MARKUP_SCRIPT_TAG_INJECTION'));
  assert.ok(codes.includes('MARKUP_STYLE_TAG_INJECTION'));
  assert.ok(codes.includes('MARKUP_INLINE_STYLE_INJECTION'));
  assert.ok(codes.includes('MARKUP_UNSAFE_PROTOCOL_URI'));
  assert.ok(codes.includes('MARKUP_DANGEROUS_EMBED_TAG'));
});

test('lintMarkupSecurity approves clean documentation', () => {
  const cleanMarkup = `
# My Project

Clean description with standard markdown features.

- [Link](https://github.com/github/markup)
- \`code snippet\`
- Image: ![Hero](assets/hero.svg)
  `;

  const report = lintMarkupSecurity(cleanMarkup);
  assert.equal(report.valid, true);
  assert.equal(report.violations.length, 0);
});

test('markup rules distinguish opening elements from prose comparisons and tag names with a suffix', () => {
  assert.equal(lintMarkupSecurity('Expected render cost < script evaluation cost.\nCSS load time < style recalculation time.').valid, true);
  assert.equal(lintMarkupSecurity('<style-guide>Guide</style-guide>').valid, true);
  assert.deepEqual(lintMarkupSecurity('<style media="print">\nbody {}').violations.map(issue => issue.code), ['MARKUP_STYLE_TAG_INJECTION']);
});
