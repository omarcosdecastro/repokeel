/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lintReadme, readability, stripCode, firstScreenHasSentence } from '../src/readme-quality.js';
import { planRepository } from '../src/planner.js';
import { detectProject } from '../src/detector.js';
import { applyPlan } from '../src/applier.js';

const ids = (md, opts) => lintReadme(md, opts).findings.map((f) => f.id).sort();
const GOOD = '# tool\n\nTool turns CSV files into charts in one command.\n\n![Chart made from sales.csv](docs/chart.png)\n\n## Install\n\nRun the installer.\n';

test('readme-quality: a short, clear README is clean', () => {
  assert.deepStrictEqual(ids(GOOD), []);
});

test('readme-quality: each finding fires on its trigger', () => {
  const cases = [
    ['README_IMAGE_NO_ALT', '# t\n\nT does x.\n\n![](a.png)\n'],
    ['README_IMAGE_NO_ALT', '# t\n\nT does x.\n\n<img src="a.png" alt="screenshot">\n'],
    ['README_VAGUE_LINK_TEXT', '# t\n\nT does x. Docs are [here](docs.md).\n'],
    ['README_HEADING_SKIP', '# t\n\nT does x.\n\n### Deep\n'],
    ['README_ALERT_UNKNOWN', '# t\n\nT does x.\n\n> [!DANGER]\n> careful\n'],
    ['README_BADGE_WALL', `# t\n\nT does x.\n\n${Array.from({ length: 9 }, (_, i) => `![b${i}](https://img.shields.io/b${i})`).join(' ')}\n`],
    ['README_TABLE_TOO_WIDE', '# t\n\nT does x.\n\n| a | b | c | d | e | f | g |\n|---|---|---|---|---|---|---|\n| 1 | 2 | 3 | 4 | 5 | 6 | 7 |\n'],
    ['README_WALL_OF_TEXT', `# t\n\n${'word '.repeat(130)}.\n`],
    ['README_LONG_SENTENCES', `# t\n\n${Array.from({ length: 3 }, () => `${'long '.repeat(30)}end.`).join(' ')}\n`],
    ['README_NO_FIRST_SENTENCE', '# t\n\n![logo of t](logo.png)\n\n## Install\n\nnpm i t\n']
  ];
  for (const [id, md] of cases) assert.ok(ids(md).includes(id), `${id}: ${ids(md).join(',')}`);
});

test('readme-quality: no false positives on known-good shapes', () => {
  // Description inside a centered HTML paragraph counts as the first sentence.
  assert.ok(!ids('<p align="center"><img src="logo.png" alt="t logo"></p>\n<p align="center">Fast JSON parser for Node.</p>\n').includes('README_NO_FIRST_SENTENCE'));
  // Badges are exempt from alt-text rules; decorative images may have empty alt.
  assert.ok(!ids('# t\n\nT does x.\n\n![](https://img.shields.io/x) <img src="d.svg" alt="" role="presentation">\n').includes('README_IMAGE_NO_ALT'));
  // Code is not prose.
  assert.ok(!ids(`# t\n\nT does x.\n\n\`\`\`\n${'word '.repeat(200)}\n\`\`\`\n`).includes('README_WALL_OF_TEXT'));
  // Known GitHub alerts are fine.
  assert.ok(!ids('# t\n\nT does x.\n\n> [!WARNING]\n> careful\n').includes('README_ALERT_UNKNOWN'));
});

test('readme-quality: heavy local images are flagged by size', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-rq-'));
  try {
    fs.writeFileSync(path.join(dir, 'big.gif'), Buffer.alloc(2 * 1024 * 1024 + 1));
    assert.ok(ids('# t\n\nT does x.\n\n![demo of t](big.gif)\n', { rootDir: dir }).includes('README_HEAVY_IMAGE'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('readme-quality: helpers', () => {
  assert.ok(!stripCode('a `code` b\n```\nx\n```\n<!-- c -->').includes('code'));
  const r = readability('One short line. Another short line.');
  assert.strictEqual(r.sentences, 2);
  assert.strictEqual(r.fleschReadingEase, null, 'under 30 words the formula is noise');
  assert.strictEqual(typeof readability('The cat sat on the mat. '.repeat(6)).fleschReadingEase, 'number');
  assert.strictEqual(readability('Uma frase curta.', 'pt').fleschReadingEase, null, 'English-only formula');
  assert.strictEqual(firstScreenHasSentence(['# t', '', 'Tool turns CSV files into charts.']), true);
  assert.strictEqual(firstScreenHasSentence(['# t', '', '![x](y.png)']), false);
});

test('planner honesty: no invented features, no default MIT, author from evidence', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-plan-'));
  let text, plan, withMit, kept;
  try {
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'lib', author: 'Grace Hopper' }));
    const evidence = await detectProject(dir);
    evidence.gitRemote = 'git@github.com:someone/lib.git';
    plan = planRepository(evidence, { stage: 'public' });
    withMit = planRepository(evidence, { stage: 'public', license: 'MIT' });
    fs.writeFileSync(path.join(dir, 'LICENSE'), 'Apache License\nVersion 2.0, January 2004\n');
    fs.writeFileSync(path.join(dir, 'SECURITY.md'), '# Our own policy\n');
    kept = planRepository(await detectProject(dir), { stage: 'public', license: 'MIT' });
    text = JSON.stringify(plan);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  assert.match(text, /Grace Hopper/, 'author comes from the manifest');
  assert.ok(!/Marcos de Castro/.test(text), 'the RepoKeel author never leaks into a user repository');
  assert.ok(!plan.files.some((f) => f.relativePath === 'LICENSE'), 'no default license file');
  assert.ok(plan.warnings.some((w) => /choosealicense/.test(w)), 'the missing license is a warning');
  assert.match(withMit.files.find((f) => f.relativePath === 'LICENSE').content, /^MIT License/, '--license MIT opts in');
  assert.strictEqual(kept.files.find((f) => f.relativePath === 'LICENSE')?.action, 'noop', 'an existing license is never replaced');
  assert.strictEqual(kept.files.find((f) => f.relativePath === 'SECURITY.md')?.action, 'noop', 'existing governance text is kept');
  // Fabricated claims, not checklist words like "tests passing".
  assert.ok(!/ZERO UNVERIFIED CLAIMS|100% Real|value":"Passing"|>Passing</i.test(text));
});

test('applier: write keeps noop files, backs up what it replaces, refuses paths outside the target', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-apply-'));
  try {
    fs.writeFileSync(path.join(dir, 'README.md'), 'mine\n');
    fs.writeFileSync(path.join(dir, 'SECURITY.md'), 'ours\n');
    const plan = { files: [
      { relativePath: 'README.md', content: 'new\n', action: 'update' },
      { relativePath: 'SECURITY.md', content: 'template\n', action: 'noop' },
      { relativePath: 'docs/new.md', content: 'x\n', action: 'create' }
    ] };
    const res = await applyPlan(plan, { rootDir: dir, write: true });
    assert.deepStrictEqual(res.skipped, ['SECURITY.md']);
    assert.strictEqual(fs.readFileSync(path.join(dir, 'SECURITY.md'), 'utf8'), 'ours\n');
    assert.strictEqual(fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), 'new\n');
    assert.strictEqual(res.backups.length, 1);
    assert.strictEqual(fs.readFileSync(res.backups[0], 'utf8'), 'mine\n');
    const preview = await applyPlan(plan, { rootDir: dir, preview: true });
    assert.strictEqual(preview.filesWritten.length, 3, 'preview stages every template, noop included, for comparison');
    await assert.rejects(applyPlan({ files: [{ relativePath: '../escape.md', content: 'x', action: 'create' }] }, { rootDir: dir, write: true }), /outside/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('detector: author comes from package.json or LICENSE', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-author-'));
  try {
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', author: 'Ada Lovelace <ada@example.com> (https://ada.dev)' }));
    assert.strictEqual((await detectProject(dir)).author, 'Ada Lovelace');
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', author: { name: 'Grace Hopper' } }));
    assert.strictEqual((await detectProject(dir)).author, 'Grace Hopper');
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x' }));
    fs.writeFileSync(path.join(dir, 'LICENSE'), 'MIT License\n\nCopyright (c) 2026 Alan Turing\n');
    assert.strictEqual((await detectProject(dir)).author, 'Alan Turing');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
