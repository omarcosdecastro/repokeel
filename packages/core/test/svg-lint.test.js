/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { lintSvgContent } from '../src/detector.js';
import { auditRepository } from '../src/auditor.js';

test('packages/core: lintSvgContent passes clean, well-formed SVG diagram', () => {
  const cleanSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400" width="100%">
  <style>
    text { font-family: 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', system-ui, sans-serif; }
  </style>
  <defs>
    <marker id="arrow" markerWidth="8" markerHeight="8" refX="2" refY="4" orient="auto" markerUnits="userSpaceOnUse">
      <path d="M0,0 L8,4 L0,8 L2,4 z" fill="#64748b"/>
    </marker>
  </defs>
  <rect width="100%" height="100%" rx="8" fill="#ffffff"/>
  <text x="100" y="50">Safe &amp; Clean Architecture</text>
</svg>`;

  const findings = lintSvgContent(cleanSvg);
  assert.strictEqual(findings.length, 0, `Expected 0 findings but got: ${JSON.stringify(findings)}`);
});

test('packages/core: lintSvgContent flags missing viewBox, unescaped XML, missing fallback, and bad marker units', () => {
  const brokenSvg = `<svg xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="arrow" markerWidth="8" markerHeight="8" refX="2" refY="4">
      <path d="M0,0 L8,4 L0,8 L2,4 z" fill="#64748b"/>
    </marker>
  </defs>
  <circle cx="50" cy="50" r="40" fill="red"/>
  <text x="100" y="50">Load & Save</text>
</svg>`;

  const findings = lintSvgContent(brokenSvg);
  const rules = findings.map(f => f.rule);

  assert.ok(rules.includes('VIEWBOX_MISSING'), 'Should flag missing viewBox');
  assert.ok(rules.includes('XML_UNESCAPED_AMPERSAND'), 'Should flag unescaped &');
  assert.ok(rules.includes('MARKER_UNITS_MISSING_USERSPACE'), 'Should flag marker without userSpaceOnUse');
  assert.ok(rules.includes('LIGHT_BG_FALLBACK_MISSING'), 'Should flag missing background card rect');
  assert.ok(rules.includes('FONT_STACK_MISSING'), 'Should flag missing font-family stack');
});

test('packages/core: auditRepository emits IDENTITY_SVG_LINT_HAZARD for problematic SVGs', () => {
  const mockEvidence = {
    hasReadme: true,
    readmePath: 'README.md',
    readmeContent: '# Test Project\n\nA minimal description for testing.',
    readmeH1Count: 1,
    badges: [],
    brokenRelativeLinks: [],
    groundedClaims: [],
    mermaidLintFindings: [],
    svgFiles: ['assets/arch.svg'],
    svgLintFindings: [
      {
        file: 'assets/arch.svg',
        findings: [
          { line: 5, rule: 'XML_UNESCAPED_AMPERSAND', severity: 'error', message: "Unescaped '&' found" }
        ]
      }
    ],
    governanceFiles: {},
    hasGit: true,
    hasWorkflows: true,
    hasTests: true,
    structure: { rootFiles: ['README.md', 'package.json'], isRootPolluted: false }
  };

  const findings = auditRepository(mockEvidence, 'minimal');
  const svgFinding = findings.find(f => f.id === 'IDENTITY_SVG_LINT_HAZARD');

  assert.ok(svgFinding, 'Should produce IDENTITY_SVG_LINT_HAZARD finding');
  assert.strictEqual(svgFinding.severity, 'error');
  assert.ok(svgFinding.message.includes('assets/arch.svg') || svgFinding.evidencePath === 'assets/arch.svg');
});

test('packages/core: lintSvgContent flags feDropShadow and drop-shadow filters', () => {
  const shadowSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400">
  <defs>
    <filter id="shadow">
      <feDropShadow dx="2" dy="2" stdDeviation="3"/>
    </filter>
  </defs>
  <rect width="100%" height="100%" fill="#ffffff"/>
  <rect x="50" y="50" width="100" height="50" filter="url(#shadow)"/>
  <text x="60" y="70" font-family="system-ui">Shadow Box</text>
</svg>`;

  const findings = lintSvgContent(shadowSvg);
  assert.ok(findings.some(f => f.rule === 'BOX_SHADOW_DISALLOWED'));
});

test('packages/core: lintSvgContent flags elements painted outside viewBox boundaries', () => {
  const overflowSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400">
  <rect width="100%" height="100%" fill="#ffffff"/>
  <rect x="750" y="50" width="100" height="50" fill="#f8fafc"/>
  <circle cx="850" cy="50" r="20" fill="#3b82f6"/>
  <text x="60" y="70" font-family="system-ui">Inside</text>
</svg>`;

  const findings = lintSvgContent(overflowSvg);
  const outsideFindings = findings.filter(f => f.rule === 'SVG_ELEMENT_OUTSIDE_VIEWBOX');
  assert.ok(outsideFindings.length >= 2, `Expected at least 2 outside viewBox findings, got: ${outsideFindings.length}`);
  assert.strictEqual(outsideFindings[0].severity, 'error');
});

test('packages/core: lintSvgContent handles quote-agnostic SVG attributes and flags CSS transforms', () => {
  const singleQuoteSvg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 400'>
  <rect width='100%' height='100%' fill='#ffffff'/>
  <rect x='50' y='50' width='100' height='50' style='transform: rotate(45deg);' fill='#f8fafc'/>
  <text x='60' y='70' font-family='system-ui'>Transformed</text>
</svg>`;

  const findings = lintSvgContent(singleQuoteSvg);
  assert.ok(!findings.some(f => f.rule === 'VIEWBOX_MISSING'), 'Should parse single-quoted viewBox');
  assert.ok(findings.some(f => f.rule === 'SVG_PROJECTED_CSS_TRANSFORM'), 'Should flag inline style transform');
});

test('packages/core: lintSvgContent exempts brand assets (logo, icon, badge) from architecture diagram rules', () => {
  // Brand icon with 25x25 viewBox (not divisible by 4) and no light background card
  const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 25 25" width="25" height="25">
  <path d="M12 2L2 22h20L12 2z" fill="#000000"/>
</svg>`;

  // When filename or path indicates brand asset:
  const logoFindings = lintSvgContent(logoSvg, 'assets/logo.svg');
  assert.ok(!logoFindings.some(f => f.rule === 'VIEWBOX_GRID_INDIVISIBLE'), 'Brand logo must be exempt from VIEWBOX_GRID_INDIVISIBLE');
  assert.ok(!logoFindings.some(f => f.rule === 'LIGHT_BG_FALLBACK_MISSING'), 'Brand logo must be exempt from LIGHT_BG_FALLBACK_MISSING');

  // When filename is generic, standard diagram rules apply:
  const diagramFindings = lintSvgContent(logoSvg, 'docs/architecture.svg');
  assert.ok(diagramFindings.some(f => f.rule === 'VIEWBOX_GRID_INDIVISIBLE'), 'Standard diagram should flag indivisible viewBox');
  assert.ok(diagramFindings.some(f => f.rule === 'LIGHT_BG_FALLBACK_MISSING'), 'Standard diagram should flag missing background');
});


test('SVG checks share visible shapes and inspect commented inline declarations', () => {
  const svg = '<svg viewBox="0 0 40 40"><defs><rect width="1000" height="1000"/></defs>' +
    '<rect width="100%" height="100%" fill="white"/><circle cx="8" cy="8" r="2" ' +
    'style="fill: blue; /* layout */ transform: rotate(25deg)"/></svg>';
  const rules = lintSvgContent(svg).map(finding => finding.rule);
  assert.ok(rules.includes('SVG_PROJECTED_CSS_TRANSFORM'));
  assert.ok(!rules.includes('LIGHT_BG_FALLBACK_MISSING'));
  assert.ok(!rules.includes('SVG_ELEMENT_OUTSIDE_VIEWBOX'));
});
