/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { renderHeroSvg } from '../src/hero.js';
import { renderProofStripSvg } from '../src/proof-strip.js';
import { renderSectionRuleSvg } from '../src/section-rule.js';
import {
  renderArchitectureDiagramSvg,
  validateDiagramDensity,
  EDITORIAL_DIAGRAM_TOKENS,
  renderResponsiveDiagramHtml
} from '../src/diagram.js';
import { extractTheme } from '../src/theme.js';

test('packages/identity: hero SVG is clean, GitHub-safe and contains project metadata', () => {
  const svg = renderHeroSvg({
    title: 'RepoKeel',
    tagline: 'Repository Operating System',
    domainBadge: 'SYSTEMS'
  });

  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('RepoKeel'));
  assert.ok(svg.includes('Repository Operating System'));
  assert.ok(svg.includes('SYSTEMS'));
  assert.ok(!svg.includes('<script>'), 'Hero SVG must never contain scripts');
});

test('packages/identity: proof-strip SVG renders verified pills', () => {
  const svg = renderProofStripSvg([
    { label: 'License', value: 'MIT' },
    { label: 'CI', value: 'GitHub Actions' },
    { label: 'Unconfirmed', value: 'not checked', verified: false }
  ]);

  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('LICENSE'));
  assert.ok(svg.includes('MIT'));
  assert.ok(svg.includes('License: MIT, CI: GitHub Actions'));
  assert.doesNotMatch(svg, /undefined|Unconfirmed|not checked/);
});

test('packages/identity: section-rule SVG is valid', () => {
  const svg = renderSectionRuleSvg();
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('ruleGrad'));
});

test('packages/identity: theme extractor derives accent from language', () => {
  const rustTheme = extractTheme({ manifestType: 'rust' });
  assert.strictEqual(rustTheme.accent, '#f97316');

  const defaultTheme = extractTheme({ manifestType: 'node' });
  assert.strictEqual(defaultTheme.accent, '#0ea5e9');
});

test('packages/identity: renderArchitectureDiagramSvg generates lint-clean vector diagram with markers and card fallback', () => {
  const svg = renderArchitectureDiagramSvg({
    title: 'Pipeline Flow',
    nodes: [
      { id: 'src', label: 'Sources', items: ['GitHub', 'Docs'], type: 'input' },
      { id: 'core', label: 'Engine', items: ['Lint', 'Gate'], type: 'process' },
      { id: 'dst', label: 'Release', items: ['Assets'], type: 'output' }
    ]
  });

  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('viewBox='));
  assert.ok(svg.includes('Pipeline Flow'));
  assert.ok(svg.includes('markerUnits="userSpaceOnUse"'));
  assert.ok(svg.includes('PingFang SC'));
  assert.ok(svg.includes('rect width='));
  assert.ok(svg.includes('arrow-blue'));
  assert.ok(svg.includes('arrow-orange'));
  assert.ok(svg.includes('id="arrow-focal"'), 'Should define arrow-focal marker');

  // Verify viewBox width & height are divisible by 4
  const vbMatch = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
  assert.ok(vbMatch, 'Should have standard viewBox');
  assert.strictEqual(Number(vbMatch[1]) % 4, 0, 'viewBox width must be divisible by 4');
  assert.strictEqual(Number(vbMatch[2]) % 4, 0, 'viewBox height must be divisible by 4');
});

test('packages/identity: renderArchitectureDiagramSvg binds arrow-focal marker for focal nodes', () => {
  const svg = renderArchitectureDiagramSvg({
    title: 'Focal Flow',
    nodes: [
      { id: 'src', label: 'Sources', type: 'input' },
      { id: 'gate', label: 'Security Gate', focal: true },
      { id: 'dst', label: 'Deploy', type: 'output' }
    ]
  });

  assert.ok(svg.includes('marker-end="url(#arrow-focal)"'), 'Should connect focal node using arrow-focal marker');
  assert.ok(svg.includes('stroke="#bf4520"'), 'Should stroke focal connector with focal accent');
});

test('packages/identity: validateDiagramDensity enforces 4/10 cognitive density and focal accent limits', () => {
  assert.ok(EDITORIAL_DIAGRAM_TOKENS.paper);
  assert.ok(EDITORIAL_DIAGRAM_TOKENS.accent);

  const cleanNodes = [
    { id: '1', label: 'One', focal: true },
    { id: '2', label: 'Two' },
    { id: '3', label: 'Three' }
  ];
  const cleanResult = validateDiagramDensity(cleanNodes);
  assert.strictEqual(cleanResult.valid, true);
  assert.strictEqual(cleanResult.warnings.length, 0);

  const bloatedNodes = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}`, label: `Node ${i}` }));
  const bloatedResult = validateDiagramDensity(bloatedNodes);
  assert.strictEqual(bloatedResult.valid, false);
  assert.ok(bloatedResult.warnings.some(w => w.includes('exceeds recommended target density of 9 nodes')));

  const excessiveFocal = [
    { id: '1', label: 'A', focal: true },
    { id: '2', label: 'B', focal: true },
    { id: '3', label: 'C', focal: true }
  ];
  const focalResult = validateDiagramDensity(excessiveFocal);
  assert.strictEqual(focalResult.valid, false);
  assert.ok(focalResult.warnings.some(w => w.includes('exceeds editorial limit (max 2 focal nodes)')));

  // Test responsive container wrapper
  const testSvg = '<svg viewBox="0 0 960 600"><rect/></svg>';
  const wrappedHtml = renderResponsiveDiagramHtml(testSvg, { minWidth: 960 });
  assert.ok(wrappedHtml.includes('overflow-x: auto'));
  assert.ok(wrappedHtml.includes('min-width: 960px'));
});

test('packages/identity: isometric math and depth sorting adhere to anatomy standards', async () => {
  const { cameraOf, projectIsometric, depthOf, ANATOMY_CRAFT_INVARIANTS } = await import('../src/iso.js');

  assert.strictEqual(ANATOMY_CRAFT_INVARIANTS.antiPatterns.length, 16);
  assert.ok(ANATOMY_CRAFT_INVARIANTS.antiPatterns.some(ap => ap.id === 'no_abstract_stacks'));
  assert.ok(ANATOMY_CRAFT_INVARIANTS.antiPatterns.some(ap => ap.id === 'no_mid_air_lines'));
  assert.ok(ANATOMY_CRAFT_INVARIANTS.sizingTiers.S);
  assert.ok(ANATOMY_CRAFT_INVARIANTS.sizingTiers.XL);

  const cam = cameraOf({ scale: 1.5, origin: [300, 200] });
  assert.ok(cam.sinA !== undefined);
  assert.ok(cam.cosA !== undefined);

  const screenOrigin = projectIsometric([0, 0, 0], cam);
  assert.strictEqual(screenOrigin[0], 300);
  assert.strictEqual(screenOrigin[1], 200);

  // Depth calculation: farther points have smaller depth, nearer points have larger depth
  const depthBack = depthOf([-50, -50, 0], cam);
  const depthFront = depthOf([50, 50, 0], cam);
  assert.ok(depthFront > depthBack, 'Front points must have greater depth than back points for painter ordering');
});

test('packages/identity: renderIsometricSlab and renderFramedCardSvg produce valid 4-tone technical SVGs', async () => {
  const { cameraOf, renderIsometricSlab, renderFramedCardSvg } = await import('../src/iso.js');

  const cam = cameraOf({ scale: 1, origin: [340, 220] });
  const slabSvg = renderIsometricSlab({ x: -40, y: -40, w: 80, d: 80 }, 0, 20, cam, {
    lit: true,
    theme: 'light'
  });

  assert.ok(slabSvg.includes('<polygon'));
  assert.ok(slabSvg.includes('Shaded Isometric Slab (lit)'));
  assert.ok(slabSvg.includes('filter="blur(3px)"'), 'Base slab touching z=0 must render grounding halo');

  const framedSvg = renderFramedCardSvg(slabSvg, {
    figNumber: 'FIG. 07',
    title: 'TASK DISPATCH GANTRY',
    readout: 'STATE: ARMED | AZIMUTH: 45°',
    width: 681, // Odd dimension will be adjusted to divisible by 4
    height: 421
  });

  assert.ok(framedSvg.startsWith('<svg'));
  assert.ok(framedSvg.includes('FIG. 07'));
  assert.ok(framedSvg.includes('TASK DISPATCH GANTRY'));
  assert.ok(framedSvg.includes('STATE: ARMED | AZIMUTH: 45°'));
  assert.ok(framedSvg.includes('RepoKeel IDENTITY // PHYSICAL MACHINE METAPHOR'));

  // Ensure width & height are divisible by 4
  const vbMatch = framedSvg.match(/viewBox="0 0 (\d+) (\d+)"/);
  assert.ok(vbMatch);
  assert.strictEqual(Number(vbMatch[1]) % 4, 0, 'Card width must be divisible by 4');
  assert.strictEqual(Number(vbMatch[2]) % 4, 0, 'Card height must be divisible by 4');
});

test('packages/identity: renderMachineExplainerSvg produces turnkey framed physical machine illustration', async () => {
  const { renderMachineExplainerSvg } = await import('../src/iso.js');

  const machineSvg = renderMachineExplainerSvg({
    title: 'TASK DISPATCH GANTRY',
    figNumber: 'FIG. 02',
    hint: 'DUAL-RAIL SPEC',
    readout: 'STATE: ARMED'
  });

  assert.ok(machineSvg.startsWith('<svg'));
  assert.ok(machineSvg.includes('TASK DISPATCH GANTRY'));
  assert.ok(machineSvg.includes('FIG. 02'));
  assert.ok(machineSvg.includes('DUAL-RAIL SPEC'));
  assert.ok(machineSvg.includes('STATE: ARMED'));
  assert.ok(machineSvg.includes('Shaded Isometric Slab (lo)'));
  assert.ok(machineSvg.includes('Shaded Isometric Slab (lit)'));

  // Ensure viewBox is divisible by 4
  const vbMatch = machineSvg.match(/viewBox="0 0 (\d+) (\d+)"/);
  assert.ok(vbMatch);
  assert.strictEqual(Number(vbMatch[1]) % 4, 0);
  assert.strictEqual(Number(vbMatch[2]) % 4, 0);
});

