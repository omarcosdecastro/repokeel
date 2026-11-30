/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const generator = { name: 'RepoKeel', author: 'Marcos de Castro', url: 'https://github.com/omarcosdecastro/repokeel' };
const source = '<!-- repokeel:credit source | Generated with RepoKeel, a tool by Marcos de Castro. https://github.com/omarcosdecastro/repokeel -->';
const visible = 'Generated with [RepoKeel](https://github.com/omarcosdecastro/repokeel), a tool by Marcos de Castro. <!-- repokeel:credit visible -->';
const notice = /Generated with|repokeel:credit/;

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-credit-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
    name: 'river-project', description: 'Target project', author: 'Riley River <riley@example.com>'
  }));
  const run = (...args) => {
    const result = spawnSync(process.execPath, [bin, ...args, '--path', dir], { encoding: 'utf8', timeout: 20_000 });
    assert.ifError(result.error);
    return result;
  };
  const ok = (...args) => {
    const result = run(...args);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return result.stdout;
  };
  const readme = () => fs.readFileSync(path.join(dir, 'README.md'), 'utf8');
  const preview = () => fs.readFileSync(path.join(dir, '.repokeel', 'preview', 'README.md'), 'utf8');
  return { dir, run, ok, readme, preview };
}

function assertCredit(content, line) {
  assert.equal(content.trimEnd().split('\n').at(-1), line);
  assert.equal(content.match(/repokeel:credit/g)?.length, 1);
}

test('new README has source credit by default and MIT uses the target author', t => {
  const { dir, ok, readme, preview } = fixture(t);
  ok('apply', '--preview');
  assertCredit(preview(), source);
  assert.ok(!fs.existsSync(path.join(dir, 'README.md')));
  assert.ok(!fs.existsSync(path.join(dir, '.repokeel', 'preview', 'LICENSE')));
  ok('apply', '--preview', '--license', 'MIT');
  assertCredit(preview(), source);

  ok('apply', '--write', '--license', 'MIT');
  assertCredit(readme(), source);
  assert.match(readme(), /## Author\n\nRiley River\n/);
  const license = fs.readFileSync(path.join(dir, 'LICENSE'), 'utf8');
  assert.match(license, /^Copyright \(c\) \d{4} Riley River$/m);
  assert.doesNotMatch(license, /RepoKeel|Marcos de Castro/);
  ok('apply', '--preview');
  assertCredit(preview(), source);
});

test('existing authored README carries no default credit and its original stays available', t => {
  const { dir, ok, readme, preview } = fixture(t);
  const original = '# A human README\n\n## Maintainer\n\nRiver Team\n';
  const license = 'Custom terms for River Team.\n';
  fs.writeFileSync(path.join(dir, 'README.md'), original);
  fs.writeFileSync(path.join(dir, 'LICENSE'), license);
  ok('apply', '--preview');
  assert.doesNotMatch(preview(), notice);
  assert.equal(readme(), original);

  ok('apply', '--preview', '--credit=visible', '--license', 'MIT');
  assertCredit(preview(), visible);
  assert.equal(readme(), original);
  ok('apply', '--write', '--credit=visible', '--license', 'MIT');
  assertCredit(readme(), visible);
  assert.equal(fs.readFileSync(path.join(dir, 'LICENSE'), 'utf8'), license);
  const backups = path.join(dir, '.repokeel', 'backup');
  assert.ok(fs.readdirSync(backups).some(stamp => {
    const saved = path.join(backups, stamp, 'README.md');
    return fs.existsSync(saved) && fs.readFileSync(saved, 'utf8') === original;
  }));
});

test('an existing non-Markdown root README suppresses default source credit', t => {
  const { dir, ok, preview } = fixture(t);
  fs.writeFileSync(path.join(dir, 'README.rst'), 'A human README\n==============\n');
  ok('apply', '--preview');
  assert.doesNotMatch(preview(), notice);
});

test('credit modes survive regeneration and can be changed or removed', t => {
  const { dir, ok, readme, preview } = fixture(t);
  ok('init', '--credit', 'off');
  ok('plan', '--credit', 'visible');
  ok('apply', '--preview', '--credit', 'off');
  assert.doesNotMatch(preview(), notice);
  ok('apply', '--write', '--credit', 'off');
  assert.doesNotMatch(readme(), notice);
  ok('apply', '--preview');
  assert.doesNotMatch(preview(), notice);

  for (const [mode, line] of [['visible', visible], ['source', source]]) {
    ok('apply', '--preview', '--credit', mode);
    assertCredit(preview(), line);
    ok('apply', '--write', '--credit', mode);
    assertCredit(readme(), line);
    ok('apply', '--preview');
    assertCredit(preview(), line);
  }

  fs.writeFileSync(path.join(dir, 'README.md'), readme().replace(`${source}\n`, ''));
  ok('apply', '--preview');
  assert.doesNotMatch(preview(), notice);

  ok('apply', '--write', '--credit', 'visible');
  ok('apply', '--preview', '--credit', 'off');
  assert.doesNotMatch(preview(), notice);
  ok('apply', '--write', '--credit', 'off');
  ok('apply', '--preview');
  assert.doesNotMatch(readme(), notice);
  assert.doesNotMatch(preview(), notice);
});

test('credit detection accepts standalone markers before a footer and ignores Markdown examples', t => {
  const { dir, ok, preview } = fixture(t);
  const file = path.join(dir, 'README.md');
  const examples = [
    '> ' + source, '    ' + visible, '\t' + source, '````md', visible, '```', source, '````',
    '~~~markdown', visible, '~~~', '> ```md', '> ' + visible, '> ```'
  ].join('\n');
  for (const line of [source, visible]) {
    fs.writeFileSync(file, ['# Project', examples, '', line, '', 'Maintainer footer.'].join('\r\n'));
    ok('apply', '--preview');
    assertCredit(preview(), line);
  }
  for (const sample of [examples, source + '\n\n' + visible, visible + '\n\n' + source]) {
    fs.writeFileSync(file, '# Project\n\n' + sample + '\n');
    ok('apply', '--preview');
    assert.doesNotMatch(preview(), notice);
    ok('apply', '--preview', '--credit', 'visible');
    assertCredit(preview(), visible);
  }
});

test('invalid credit options are rejected before any writes', t => {
  const { dir, run } = fixture(t);
  for (const [args, message] of [
    [['--credit'], /--credit requires one of: source, visible, off/],
    [['--credit='], /--credit requires one of/],
    [['--credit', ''], /--credit requires one of/],
    [['--credit', ' Visible '], /--credit requires one of/],
    [['--credit=VISIBLE'], /--credit requires one of/],
    [['--credit=other'], /--credit requires one of/],
    [['--credit=source --> # false credit'], /--credit requires one of/],
    [[`--credit=${'x'.repeat(5000)}`], /--credit requires one of/],
    [['--credit=source', '--credit=source'], /Specify --credit only once/],
    [['--credit', 'visible', '--credit=off'], /Specify --credit only once/],
    [['--credit', '--credit=off'], /Specify --credit only once/]
  ]) {
    const result = run('apply', '--write', ...args);
    assert.equal(result.status, 2, JSON.stringify(args.map(arg => arg.slice(0, 80))));
    assert.match(result.stderr, message);
    assert.ok(result.stderr.length < 100);
  }
  for (const command of ['init', 'plan']) {
    const result = run(command, '--credit=other');
    assert.equal(result.status, 2);
    assert.match(result.stderr, /--credit requires one of/);
  }
  assert.deepEqual(fs.readdirSync(dir), ['package.json']);
});

test('audit JSON credits the tool, with the same metadata in strict mode', t => {
  const { ok, run } = fixture(t);
  const normal = JSON.parse(ok('audit', '--json'));
  const strict = run('audit', '--json', '--strict');
  assert.equal(strict.status, 1, strict.stderr);
  const strictReport = JSON.parse(strict.stdout);
  assert.deepEqual(normal.generator, generator);
  assert.deepEqual(strictReport.generator, generator);
  assert.equal(strictReport.totalScore, normal.totalScore);
  assert.deepEqual(strictReport.findings, normal.findings);
  assert.doesNotMatch(ok('audit'), /Marcos de Castro/);
});
