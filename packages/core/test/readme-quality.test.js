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
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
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
    ['README_IMAGE_NO_ALT', '# t\n\nT does x.\n\n<img src="a.png">\n'],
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
  // Decorative and redundant images may have explicit empty alt.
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

test('readme-quality: image-only links require useful names in Markdown and HTML', () => {
  const md = [
    GOOD, '[![](https://img.shields.io/x)](https://example.org)', '',
    '[![badge][status]][checks]', '', '[status]: docs/badge.svg', '[checks]: docs/ci.md', '',
    '<a href="install.md">', '  <img src="docs/download.svg" alt="&nbsp;">', '</a>', '',
    '[![Install the CLI](docs/download.svg)](install.md)', '',
    '<a href="install.md"><img src=docs/download.svg alt=""> Install guide</a>', '',
    '<img src="docs/decor.svg" alt="" data-note="logo">', '',
    '<a href="install.md"><picture><source srcset="dark.svg"><img src="light.svg" alt="Install guide"></picture></a>'
  ].join('\n');
  const findings = lintReadme(md).findings;
  const warning = findings.find((f) => f.id === 'README_ICON_LINK_LABEL');
  assert.match(warning.message, /3 image-only link\(s\).*lines 11, 13, 18/);
  assert.equal(warning.severity, 'warning');
  assert.ok(!findings.some((f) => f.id === 'README_IMAGE_NO_ALT'));
  assert.ok(ids(GOOD + '\n<img src="x.png" data-alt="not an alt attribute">\n').includes('README_IMAGE_NO_ALT'));
  assert.ok(!ids(GOOD + '\n<img src=x.png alt=Chart>\n').includes('README_IMAGE_NO_ALT'));
});

test('readme-quality: table width uses GFM headers and escaped pipes', () => {
  const narrow = 'a\\|b\\|c\\|d\\|e\\|f\\|g | `x\\|y`\n--- | ---\n1 | 2 | extra | extra | extra | extra | extra';
  const wide = 'a | b | c | d | e | f | g\n--- | --- | --- | --- | --- | --- | ---\n';
  assert.equal(lintReadme(narrow).metrics.visuals, 1);
  assert.ok(!ids(narrow).includes('README_TABLE_TOO_WIDE'));
  assert.match(lintReadme(wide).findings.find((f) => f.id === 'README_TABLE_TOO_WIDE').message, /line 1 has 7 columns/);
  assert.equal(lintReadme('a | b\n--- | --- | ---\n').metrics.visuals, 0);
  assert.equal(lintReadme('| a | b |\n| 1 | 2 |\n| 3 | 4 |\n').metrics.visuals, 0);
});

test('readme-quality: fenced, commented, escaped and inline examples are not visual evidence', () => {
  const examples = [
    '<!--', '```mermaid', 'A --> B', '```', '-->', '',
    '   ````markdown', '```mermaid', '<img src=x>', '```', '   ````', '',
    '> ````markdown', '> ```mermaid', '> <img src=x>', '> ```', '> ````', '',
    '<details>', '```mermaid', 'graph LR', 'A --> B', '```', '</details>', '',
    '`[![](icon.png)](install.md)`', '\\![](decorative.svg)', '',
    '~~~mermaid', '%% This is a comment, not a diagram.', '~~~', '',
    '```mermaid', 'graph LR', 'A --> B'
  ].join('\n');
  const report = lintReadme(examples);
  assert.equal(report.metrics.visuals, 0);
  assert.equal(report.metrics.images, 0);
  assert.ok(!report.findings.some((f) => f.id === 'README_ICON_LINK_LABEL'));
  const diagram = '~~~mermaid\nflowchart LR\n  in --> out\n~~~~';
  assert.equal(lintReadme(diagram).metrics.visuals, 1);
  assert.ok(ids('# Flow\n\n' + diagram).includes('README_DIAGRAM_TEXT_REVIEW'));
  assert.ok(!ids('# Flow\n\n' + diagram + '\n\nThe command turns the input into an SVG.').includes('README_DIAGRAM_TEXT_REVIEW'));
});

test('readme-quality: only resolves and reports image sizes inside the target', () => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-rq-path-'));
  try {
    const root = path.join(parent, 'repo');
    const docs = path.join(root, 'docs');
    fs.mkdirSync(docs, { recursive: true });
    const bytes = Buffer.alloc(2 * 1024 * 1024 + 1);
    const external = path.join(parent, 'outside.gif');
    fs.writeFileSync(external, bytes);
    fs.writeFileSync(path.join(docs, 'my image.gif'), bytes);
    fs.symlinkSync(external, path.join(docs, 'escape.gif'));
    fs.symlinkSync(parent, path.join(docs, 'escape-dir'));
    fs.symlinkSync('my image.gif', path.join(docs, 'within.gif'));
    const md = [
      '![Example result](my%20image.gif?key=irrelevant)', '<img src="/docs/within.gif" alt="Result">',
      '![Outside](escape.gif)', '<img src="escape-dir/outside.gif" alt="Outside">',
      '![Outside](../../outside.gif)', '![Outside](%2e%2e/%2e%2e/outside.gif)',
      '![Remote](//example.org/a.gif)', '![Malformed](%xy.png)'
    ].join('\n');
    const findings = lintReadme(md, { rootDir: root, file: 'docs/README.pt-BR.md' }).findings
      .filter((f) => f.id === 'README_HEAVY_IMAGE');
    assert.deepStrictEqual(findings.map((f) => f.evidencePath), ['docs/my image.gif', 'docs/within.gif']);
  } finally { fs.rmSync(parent, { recursive: true, force: true }); }
});

test('readme-quality: prose counts support localized punctuation and large documents', () => {
  const ja = '# ツール\n\nCSVファイルを読み取りグラフを生成します。画像を保存します。';
  const translated = lintReadme(ja, { file: 'README.ja.md' });
  assert.equal(translated.metrics.sentences, 2);
  assert.equal(translated.metrics.fleschReadingEase, null);
  assert.ok(translated.metrics.words >= 5);
  assert.ok(!translated.findings.some((f) => f.id === 'README_NO_FIRST_SENTENCE'));
  assert.equal(lintReadme('', { lang: '{bad locale}' }).metrics.words, 0);
  assert.equal(lintReadme(null).metrics.visuals, 0);
  assert.equal(lintReadme('# Test\n\n# ' + '[!['.repeat(20000) + '\n`unterminated').metrics.images, 0);
  const large = 'A line of prose.\n\n'.repeat(140000);
  assert.equal(lintReadme(large).metrics.sentences, 140000);
});

test('readme-quality: the readme check executable returns structured findings and preserves files', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-rq-cli-'));
  try {
    const md = GOOD + '\n<a href="install.md"><img src="docs/download.svg" alt=""></a>\n';
    fs.writeFileSync(path.join(root, 'README.md'), md);
    const cli = fileURLToPath(new URL('../../cli/bin/repokeel.js', import.meta.url));
    const cmd = ['readme', 'check', '--path', root, '--json'];
    const strict = spawnSync(process.execPath, [cli, ...cmd, '--strict'], { encoding: 'utf8' });
    assert.equal(strict.status, 1, strict.stderr);
    assert.ok(JSON.parse(strict.stdout).findings.some((f) => f.id === 'README_ICON_LINK_LABEL' && f.evidencePath === 'README.md'));
    const normal = spawnSync(process.execPath, [cli, ...cmd], { encoding: 'utf8' });
    assert.equal(normal.status, 0, normal.stderr);
    assert.deepStrictEqual(fs.readdirSync(root), ['README.md']);
    assert.equal(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), md);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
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
  const readme = plan.files.find((f) => f.relativePath === 'README.md').content;
  const sourceCredit = /^<!-- repokeel:credit source .*Marcos de Castro.* -->$/m;
  assert.match(readme, sourceCredit, 'the default tool attribution is a source comment');
  assert.doesNotMatch(readme.replace(sourceCredit, ''), /Marcos de Castro/, 'the tool author is absent from project copy');
  assert.ok(plan.files.filter(f => f.relativePath !== 'README.md').every(f => !/Marcos de Castro/.test(f.content)),
    'other generated files do not inherit the tool author');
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

test('diagram descriptions and link labels use text outside quoted tag attributes', () => {
  const diagram = '~~~mermaid\nflowchart LR\nA --> B\n~~~\n\n';
  const wrapper = '<span title="lower > upper"></span>';
  assert.ok(ids(diagram + wrapper).includes('README_DIAGRAM_TEXT_REVIEW'));
  assert.ok(!ids(diagram + '0 < lower > 0').includes('README_DIAGRAM_TEXT_REVIEW'));
  const image = '<a href="guide.md"><img src="guide.svg" alt="">';
  assert.ok(ids(image + wrapper + '</a>').includes('README_ICON_LINK_LABEL'));
  assert.ok(!ids(image + '0 < limit > 0</a>').includes('README_ICON_LINK_LABEL'));
});

test('only visible prose in a wrapped inline element describes a diagram', () => {
  const diagram = '~~~mermaid\nflowchart LR\nA --> B\n~~~\n';
  const tag = '<span title="lower > upper\nrange used by the index">';
  assert.ok(ids(diagram + tag + '</span>').includes('README_DIAGRAM_TEXT_REVIEW'));
  assert.ok(!ids(diagram + tag + 'Data flows from A to B.</span>').includes('README_DIAGRAM_TEXT_REVIEW'));
});

test('the first screen counts inline prose and ignores hidden attributes and heading text', () => {
  const title = '<span title="first > five hidden words inside the attribute\ncontinued">';
  assert.equal(firstScreenHasSentence(('# Tool\n\nRead ' + title + '</span>').split('\n')), false);
  assert.equal(firstScreenHasSentence(('# Tool\n\nRead ' + title + 'the files from this folder.</span>').split('\n')), true);
  assert.equal(firstScreenHasSentence(['<h1 title="first > second">Five words inside a heading only</h1>']), false);
});
