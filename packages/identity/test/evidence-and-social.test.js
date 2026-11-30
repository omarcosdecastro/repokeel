/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { deriveProofSignals, proofStripAlt, deriveArchitectureNodes, describeArchitecture } from '../src/evidence-signals.js';
import { SOCIAL_PREVIEW, wrapText, renderSocialPreviewSvg, pngInfo, checkSocialPreviewPng, rasterizerCandidates } from '../src/social-preview.js';
import { renderHeroSvg } from '../src/hero.js';

function png(width, height, extraBytes = 0) {
  const buf = Buffer.alloc(33 + extraBytes);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

test('evidence-signals: only proven facts, never "Passing" or a default license', () => {
  assert.deepStrictEqual(deriveProofSignals({}), []);
  const s = deriveProofSignals({ license: { type: 'Apache-2.0' }, version: '1.2.0', hasWorkflows: true, workflowFiles: ['ci.yml', 'release.yml'], hasTests: true, testPaths: ['tests'] }, 'public');
  assert.deepStrictEqual(s.map((x) => `${x.label}=${x.value}`), ['License=Apache-2.0', 'Version=1.2.0', 'Actions=2 workflows', 'Test directory=tests/', 'Target stage=PUBLIC']);
  assert.ok(!JSON.stringify(s).match(/passing|100%|MIT/i));
  assert.match(proofStripAlt(s), /Apache-2\.0/);
  assert.deepStrictEqual(deriveProofSignals({ hasTests: true, scripts: { test: 'echo ok' } }),
    [{ label: 'Test script', value: 'declared' }]);
  assert.deepStrictEqual(deriveProofSignals({ hasTests: true }), []);
});

test('evidence-signals: architecture comes from real folders or is skipped', () => {
  assert.strictEqual(deriveArchitectureNodes({}, 'x'), null);
  const nodes = deriveArchitectureNodes({ topDirs: ['src', 'test', 'docs'], hasWorkflows: true }, 'x');
  const text = JSON.stringify(nodes);
  assert.match(text, /src/);
  assert.ok(!/Claude Code|LLM|Agent/i.test(text), text);
  assert.match(describeArchitecture(nodes), /test\//);
  assert.strictEqual(deriveArchitectureNodes({ topDirs: [], structure: { rootFiles: ['src'] } }), null);
});

test('social-preview: wrapText respects width and line cap', () => {
  const lines = wrapText('one two three four five six seven eight nine ten', 10, 2);
  assert.ok(lines.length <= 2);
  assert.ok(lines.every((l) => l.length <= 11), lines.join('|'));
  assert.deepStrictEqual(wrapText('', 10, 2), []);
});

test('social-preview: SVG is 1280x640, solid background, escaped text, no RepoKeel branding', () => {
  const svg = renderSocialPreviewSvg({ title: 'demo <lib>', tagline: 'Fast & small', owner: 'me', facts: ['MIT'] });
  assert.match(svg, /width="1280"/);
  assert.match(svg, /height="640"/);
  assert.match(svg, /demo &lt;lib&gt;/);
  assert.match(svg, /Fast &amp; small/);
  assert.ok(!/RepoKeel/.test(svg), 'user cards carry no tool branding');
  assert.ok(!/<script|onload=/i.test(svg));
});

test('social-preview: PNG check enforces GitHub limits', () => {
  assert.deepStrictEqual(pngInfo(png(1280, 640)), { width: 1280, height: 640, bytes: 33 });
  assert.strictEqual(pngInfo(Buffer.from('GIF89a')), null);
  assert.strictEqual(checkSocialPreviewPng(png(1280, 640)).ok, true);
  assert.match(checkSocialPreviewPng(png(600, 300)).problems.join(), /640x320/);
  assert.match(checkSocialPreviewPng(png(1280, 1280)).problems.join(), /2:1/);
  assert.match(checkSocialPreviewPng(png(1280, 640, SOCIAL_PREVIEW.maxBytes)).problems.join(), /under 1 MB/);
  assert.deepStrictEqual(checkSocialPreviewPng(Buffer.alloc(4)).problems, ['not a PNG file']);
});

test('social-preview: rasterizers are argv arrays (no shell)', () => {
  const c = rasterizerCandidates('/a b/s.svg', '/a b/s.png', '/a b');
  assert.ok(c.length >= 3);
  for (const x of c) assert.ok(Array.isArray(x.argv) && x.argv.every((a) => typeof a === 'string'));
  assert.ok(c.some((x) => x.argv.includes('/a b/s.svg')), 'paths with spaces stay one argument');
  assert.ok(!c.some((x) => x.tool === 'qlmanage'), 'qlmanage makes a square zoomed thumbnail');
  const browsers = c.filter((x) => x.argv.includes('--headless=new'));
  assert.ok(browsers.length > 0);
  for (const b of browsers) {
    assert.ok(b.argv.includes('--user-data-dir=/a b'), 'throwaway profile, never the user profile');
    assert.ok(b.argv.includes('--window-size=1280,640') && b.argv.at(-1) === 'file:///a%20b/s.svg');
  }
});

test('social-preview: a one-sentence pitch keeps its point in three lines', () => {
  const svg = renderSocialPreviewSvg({ title: 'repokeel', tagline: 'Audit, scaffold and guard GitHub repositories so the README, badges, agent files and CI state only what the code proves.' });
  assert.match(svg, /what the code proves\.<\/text>/);
  assert.ok(!svg.includes('…'));
});

test('hero: accessible SVG and no tool branding', () => {
  const svg = renderHeroSvg({ title: 'demo', tagline: 'does a thing' });
  assert.match(svg, /role="img"/);
  assert.match(svg, /<title>/);
  assert.ok(!/RepoKeel/.test(svg));
});
