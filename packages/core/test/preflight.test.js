/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { evaluateConversionPsychology, runPreflight } from '../src/preflight.js';
import { detectProject } from '../src/detector.js';
import { LOCALIZED_HEADINGS } from '@repokeel/content';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const badRepoPath = path.resolve(__dirname, '../fixtures/bad-repo');
const goodRepoPath = path.resolve(__dirname, '../fixtures/good-repo');

test('packages/core: preflight detects blockers on bad-repo', async () => {
  const report = await runPreflight(badRepoPath, { stage: 'public', preset: 'library' });
  assert.strictEqual(report.verdict, 'BLOCKED');
  assert.strictEqual(report.allHardGatesPassed, false);

  const gateIds = report.hardGates.filter(g => !g.passed).map(g => g.id);
  assert.ok(gateIds.includes('HG_LICENSE'), 'Should fail license hard gate');
  assert.ok(gateIds.includes('HG_EVIDENCE_TRUTH'), 'Should fail evidence truth hard gate');
  assert.ok(gateIds.includes('HG_LINK_INTEGRITY'), 'Should fail link integrity hard gate');
  assert.ok(report.blockers.length > 0);
});

test('packages/core: preflight approves good-repo for publication', async () => {
  const report = await runPreflight(goodRepoPath, { stage: 'public', preset: 'library' });
  assert.strictEqual(report.verdict, 'APPROVED_FOR_PUBLISH');
  assert.strictEqual(report.allHardGatesPassed, true);
  assert.strictEqual(report.blockers.length, 0);
  assert.ok(report.conversionIndex.score >= 80, `Expected high conversion score, got ${report.conversionIndex.score}`);
});

test('packages/core: legacy evaluator reports README presentation signals', async () => {
  const evidence = await detectProject(goodRepoPath);
  const conversion = evaluateConversionPsychology(evidence);
  assert.ok(conversion.criteria.aboveTheFold.passed);
  assert.ok(conversion.criteria.quickStart.passed);
  assert.ok(conversion.criteria.credibility.passed);
  assert.ok(conversion.score >= 80);
});

function presentation(readmeContent, extra = {}) {
  return evaluateConversionPsychology({
    readmeContent, readmeH1Count: 1, readmeWordCount: 500,
    structure: { rootFiles: [] }, brokenRelativeLinks: [], ...extra
  });
}

const usefulReadme = `# Small tool

Inspect local repository files and report the evidence.

## Quick Start

~~~sh
node ./tool.js --help
~~~

## Architecture

The command reads files and returns a report.

## Status & Limitations

Local checks do not prove a release works.

## Next steps

Read the [contributing guide](CONTRIBUTING.md).
`;

test('a concise plain README earns full presentation points without a hero or star prompt', () => {
  const result = presentation(usefulReadme, { readmeWordCount: 58 });
  assert.strictEqual(result.score, 100);
  assert.strictEqual(result.criteria.starEngagement.passed, true);
});

test('Quick Start and ordinary start words are not engagement', () => {
  for (const text of ['# Tool\n\n## Quick Start\n\n```sh\nnode start.js\n```', '# Tool\n\nStart the server.', '# Tool\n\nThe star parser returns an AST.']) {
    assert.strictEqual(presentation(text).criteria.starEngagement.passed, false, text);
  }
});

test('hidden content, fenced examples and inline code do not earn presentation points', () => {
  const hidden = '# Tool\n\n<!--\nUseful opening sentence that is not shown.\n## Quick Start\n[Contributing guide](CONTRIBUTING.md)\n-->\n\n```md\n# Another H1\n## Architecture\n## Status\n[Documentation](docs/guide.md)\n```\n\n`Star this repository to bookmark it.`';
  const result = presentation(hidden, { structure: { rootFiles: ['assets', 'hero.svg'] } });
  assert.strictEqual(result.criteria.aboveTheFold.passed, false);
  assert.strictEqual(result.criteria.quickStart.score, 0);
  assert.strictEqual(result.criteria.credibility.score, 0);
  assert.strictEqual(result.criteria.starEngagement.passed, false);
});

test('metadata delimiters and image markup are not an opening description', () => {
  for (const text of ['---\ndescription: >\n  This metadata is not a product opening.\n---\n# Tool', '<div align="center">\n<img src="assets/hero.svg" alt="A useful project description in an image" />\n</div>\n\n# Tool']) {
    assert.strictEqual(presentation(text).criteria.aboveTheFold.passed, false, text);
  }
});

test('actual H1 headings determine title clarity, including setext and HTML titles', () => {
  for (const title of ['# Tool', 'Tool\n====', '<h1>Tool</h1>']) {
    assert.strictEqual(presentation(`${title}\n\nThis tool reads local files and reports results.`, { readmeH1Count: 0 }).criteria.aboveTheFold.score, 25);
    assert.ok(presentation(`${title}\n\n# Second\n\nThis tool reads local files and reports results.`).criteria.aboveTheFold.score < 25);
  }
});

test('shell examples belong to an actual Quick Start section', () => {
  for (const text of [
    '# Tool\n\nQuick Start is described elsewhere.\n\n```sh\nnode tool.js\n```',
    '# Tool\n\n## Quick Start\n\nSee instructions below.\n\n## Development\n\n```sh\nnode tool.js\n```',
    '# Tool\n\n## Quick Start\n\n```sh\n# TODO add commands\n```',
    '# Tool\n\n## Quick Start\n\n```sh\nnode tool.js',
    '# Tool\n\n<div>\n## Quick Start\n```sh\nnode tool.js\n```\n</div>'
  ]) assert.strictEqual(presentation(text).criteria.quickStart.passed, false, text);
});

test('canonical Quick Start headings work in each of the eight README languages', () => {
  assert.strictEqual(Object.keys(LOCALIZED_HEADINGS).length, 8);
  for (const headings of Object.values(LOCALIZED_HEADINGS)) {
    const text = `# Tool\n\n## ${headings.quickStart}\n\n~~~sh\nnode tool.js\n~~~`;
    assert.strictEqual(presentation(text).criteria.quickStart.passed, true, headings.quickStart);
    assert.strictEqual(presentation(`# Tool\n\n[${headings.documentation}](docs/guide.md)`).criteria.starEngagement.passed, true);
  }
});

test('many flat headings retain section boundaries without treating empty headings as content', () => {
  const emptySections = Array.from({ length: 12000 }, (_, index) => `## Empty ${index}`).join('\n\n');
  const result = presentation(`# Tool\n\n${emptySections}\n\n## Quick Start\n\n## Development\n\n~~~sh\nnode tool.js\n~~~`);
  assert.strictEqual(result.criteria.quickStart.score, 15);
  assert.strictEqual(result.criteria.scannability.score, 7);
  assert.strictEqual(result.criteria.credibility.score, 0);
});

test('next-step links need a useful label and a supported target', () => {
  for (const text of ['[here](docs/guide.md)', '[Contributing guide]()', '[Documentation](javascript:alert)', '![Documentation](docs/guide.png)', '\\[Documentation](docs/guide.md)', '[Documentation](missing.md)']) {
    assert.strictEqual(presentation(`# Tool\n\n${text}`, { brokenRelativeLinks: ['missing.md'] }).criteria.starEngagement.passed, false, text);
  }
  for (const text of ['[Documentation](docs/guide.md)', '[Usable example](examples/demo.md)', 'If useful, star this repository to bookmark it.']) {
    assert.strictEqual(presentation(`# Tool\n\n${text}`).criteria.starEngagement.passed, true, text);
  }
});

test('blank, malformed and oversized README input keeps the numeric legacy schema', () => {
  for (const content of ['', '```\n# broken\n[Documentation](', `${usefulReadme}\n${'Detailed information. '.repeat(10000)}`]) {
    const report = presentation(content);
    assert.deepStrictEqual(Object.keys(report), ['score', 'criteria']);
    assert.deepStrictEqual(Object.keys(report.criteria), ['aboveTheFold', 'quickStart', 'credibility', 'starEngagement', 'scannability']);
    assert.deepStrictEqual(Object.values(report.criteria).map(item => item.maxScore), [25, 25, 20, 15, 15]);
    for (const item of Object.values(report.criteria)) {
      assert.strictEqual(typeof item.passed, 'boolean');
      assert.strictEqual(typeof item.score, 'number');
      assert.ok(item.score >= 0 && item.score <= item.maxScore);
    }
    assert.ok(report.score >= 0 && report.score <= 100);
  }
});

test('presentation score never grants or prevents a local preflight pass', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'repokeel-presentation-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.cp(goodRepoPath, root, { recursive: true });
  await fs.writeFile(path.join(root, 'README.md'), '# Tool\n');
  const low = await runPreflight(root);
  assert.strictEqual(low.verdict, 'APPROVED_FOR_PUBLISH');
  assert.ok(low.conversionIndex.score < 75);
  assert.ok(low.recommendations.length > 0);
  assert.match(low.summary, /not publication authorization/i);

  await fs.writeFile(path.join(root, 'README.md'), usefulReadme);
  await fs.rm(path.join(root, 'LICENSE'));
  const high = await runPreflight(root);
  assert.strictEqual(high.conversionIndex.score, 100);
  assert.strictEqual(high.verdict, 'BLOCKED');
  assert.ok(high.blockers.length > 0);
});

test('section content comes from visible HTML text', () => {
  const section = '# Tool\n\n## Architecture\n\n';
  assert.equal(presentation(section + '<p title=\'limit > range\'></p>').criteria.credibility.score, 0);
  assert.equal(presentation(section + '<p>0 < limit > 0</p>').criteria.credibility.score, 10);
});
