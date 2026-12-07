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
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const bin = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const token = 'ghp_' + 'B'.repeat(36);
const term = 'sample-private-label';
const localPath = ['', 'home', 'sample-user', 'docs'].join('/');

function fixture(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-share-test-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, 'repo');
  fs.mkdirSync(root);
  const config = path.join(base, 'config');
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], { cwd: root, stdio: 'pipe' });
  const put = (rel, data) => {
    fs.mkdirSync(path.join(root, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), data);
  };
  function run(args = [], target = 'repo') {
    const result = spawnSync(process.execPath, [bin, 'share', 'check', '--path', target, '--json', ...args],
      { cwd: base, env: { ...process.env, XDG_CONFIG_HOME: config }, encoding: 'utf8', timeout: 30000 });
    assert.ok(result.stdout.startsWith('{'), result.stderr);
    const { findings } = JSON.parse(result.stdout);
    return { ...result, findings, find: (id) => findings.find(f => f.id === id) };
  }
  git('init', '-q', '-b', 'main');
  put('README.md', '# Demo\n\nDemo turns CSV files into charts for analysts.\n');
  put('LICENSE', 'MIT');
  put('AGENTS.md', '# Demo\n\n```bash\nnpm test\n```\n');
  return { base, root, git, put, run };
}

test('share reports configured words in paths, content and linter snippets without reflecting them', t => {
  const { put, run } = fixture(t);
  put('.git/info/repokeel-private-terms', term);
  put('docs/' + term + '.md', '');
  put('README.md', '# Demo\n\nDemo turns CSV files into charts for analysts.\n\n![](' + term + '.svg)\n');
  const result = run();
  assert.equal(result.status, 1);
  assert.ok(result.find('SHARE_PRIVATE_TERM'));
  assert.doesNotMatch(result.stdout.toLowerCase(), new RegExp(term));
  put('README.md', '# Demo\n\nDemo turns CSV files into charts for analysts.\n');
  assert.equal(run().status, 1, 'a filename alone can publish the term');
});

test('share checks selected Git paths for keys including fixtures and ignores excluded files', t => {
  const { put, git, run } = fixture(t);
  put('.gitignore', 'ignored/\ndist/\n');
  put('dist/generated.txt', token);
  git('add', '-f', 'dist/generated.txt');
  put('fixtures/config.txt', token);
  put('ignored/key.txt', token);
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.find('SHARE_SECRET').message, /^2 match/);
  assert.ok(!result.stdout.includes(token));
});

test('share checks distinct HEAD and index contents after working files are cleaned', t => {
  const { put, git, run } = fixture(t);
  put('.git/info/repokeel-private-terms', term);
  put('data.txt', term);
  git('add', '.');
  git('commit', '-qm', 'Synthetic snapshot');
  put('data.txt', token);
  git('add', 'data.txt');
  put('data.txt', 'clean working text');
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.find('SHARE_PRIVATE_TERM').message, /HEAD/);
  assert.match(result.find('SHARE_SECRET').message, /index/i);
  assert.ok(!result.stdout.includes(term) && !result.stdout.includes(token));
});

test('linked worktrees share clone-local terms and repository checks include siblings of --path', t => {
  const { base, git, put, run } = fixture(t);
  put('src/start.txt', 'demo');
  put('notes.txt', term);
  git('add', '.');
  git('commit', '-qm', 'Synthetic snapshot');
  git('worktree', 'add', '-q', '--detach', path.join(base, 'linked'));
  put('.git/info/repokeel-private-terms', term);
  const result = run([], 'linked/src');
  assert.equal(result.status, 1);
  assert.equal(result.find('SHARE_PRIVATE_TERM')?.evidencePath, 'notes.txt');
});

test('share scans link text without opening the target or reading files under a replaced directory', t => {
  const { put, git, root, base, run } = fixture(t);
  const outside = path.join(base, 'outside');
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, 'n.txt'), 'Use `npx unrelated-outside-package`\n' + token);
  put('nested/n.txt', 'public');
  git('add', 'nested/n.txt');
  fs.rmSync(path.join(root, 'nested'), { recursive: true });
  fs.symlinkSync(outside, path.join(root, 'nested'));
  fs.symlinkSync(path.join(outside, 'n.txt'), path.join(root, 'llms.txt'));
  fs.symlinkSync(localPath, path.join(root, 'pointer'));
  const result = run();
  assert.ok(result.find('SHARE_LOCAL_PATH'));
  assert.ok(!result.find('SHARE_SECRET') && !result.find('SC_NPX_UNPINNED') && !result.findings.some(f => /^LLMS/.test(f.id)));
  assert.ok(!result.stdout.includes(localPath));
});

test('missing, valueless, unreadable and malformed explicit lists fail; a blank list passes', t => {
  const { root, base, put, run } = fixture(t);
  put('empty', '# comment\n\n');
  assert.equal(run(['--private-terms', 'empty']).status, 1, 'selected list is public');
  put('.git/empty-list', '\n');
  assert.equal(run(['--private-terms', '.git/empty-list', '--strict']).status, 0);
  put('.git/bad-list', Buffer.from([255]));
  put('.git/large-list', Buffer.alloc(1024 * 1024 + 1, 97));
  assert.equal(run(['--private-terms', '.git/large-list']).find('SHARE_PRIVATE_TERMS_UNREADABLE')?.severity, 'error');
  for (const args of [['--private-terms'], ['--private-terms='], ['--private-terms', 'missing'], ['--private-terms', '.git'], ['--private-terms', '.git/bad-list']]) {
    assert.equal(run(args).find('SHARE_PRIVATE_TERMS_UNREADABLE')?.severity, 'error');
  }
  fs.writeFileSync(path.join(base, 'outside-list'), term);
  fs.symlinkSync(base, path.join(root, 'private-link'));
  assert.ok(run(['--private-terms', 'private-link/outside-list']).find('SHARE_PRIVATE_TERMS_UNREADABLE'));
  if (process.getuid?.() !== 0) {
    fs.chmodSync(path.join(root, 'empty'), 0);
    assert.equal(run(['--private-terms', 'empty']).status, 1);
  }
});

test('large and binary files produce visible incomplete coverage and strict failure', t => {
  const { put, run } = fixture(t);
  put('big.txt', Buffer.alloc(1024 * 1024 + 1, 65));
  put('odd.dat', Buffer.from([0, 1, 2]));
  const result = run();
  assert.equal(result.status, 0);
  assert.equal(result.find('SHARE_SCAN_INCOMPLETE')?.severity, 'warning');
  assert.equal(run(['--strict']).status, 1);
});

test('share suppresses validators for ignored private files and fails normally for unreadable public content', t => {
  const { root, put, run } = fixture(t);
  put('.gitignore', 'README.zz.md\nllms.txt\n');
  put('README.zz.md', '# Demo\n\n![](private-sample-artifact.svg)\n');
  put('llms.txt', 'malformed ignored text');
  assert.equal(run(['--strict']).status, 0);
  if (process.getuid?.() === 0) return;
  put('selected.txt', 'data');
  fs.chmodSync(path.join(root, 'selected.txt'), 0);
  const result = run();
  assert.equal(result.status, 1);
  assert.equal(result.find('SHARE_CONTENT_UNREADABLE')?.evidencePath, 'selected.txt');
});

test('recognized PNGs report raw text coverage; private PNG metadata fails and SVG remains text', t => {
  const { put, run } = fixture(t);
  put('.git/info/repokeel-private-terms', term);
  const simple = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOoZqgGAAHwAPdEY0kzAAAAAElFTkSuQmCC', 'base64');
  const annotated = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAAHHRFWHRDb21tZW50AHNhbXBsZS1wcml2YXRlLWxhYmVs1fhrOgAAAAxJREFUeJxjqGaoBgAB8AD3RGNJMwAAAABJRU5ErkJggg==', 'base64');
  put('preview.png', simple);
  const clean = run(['--strict']);
  assert.equal(clean.status, 0);
  assert.equal(clean.find('SHARE_BINARY_CONTENT')?.format, 'PNG');
  assert.equal(clean.find('SHARE_BINARY_CONTENT').severity, 'info');
  put('preview.png', annotated);
  const metadata = run();
  assert.equal(metadata.status, 1);
  assert.equal(metadata.find('SHARE_PRIVATE_TERM').evidencePath, 'preview.png');
  assert.ok(!metadata.stdout.includes(term));
  put('preview.png', simple);
  put('diagram.svg', '<svg><title>' + term + '</title></svg>');
  const svg = run();
  assert.equal(svg.status, 1);
  assert.equal(svg.find('SHARE_PRIVATE_TERM').line, 1);
  assert.equal(svg.find('SHARE_PRIVATE_TERM').evidencePath, 'diagram.svg');
});

test('share detects fine-grained tokens and hides a quoted credential value repeated in a lint finding', t => {
  const { put, run } = fixture(t);
  const fine = 'github_' + 'pat_' + 'R'.repeat(22) + '_' + 'S'.repeat(59);
  put('fine.txt', fine);
  const first = run();
  assert.equal(first.status, 1);
  assert.ok(first.find('SHARE_SECRET'));
  assert.ok(!first.stdout.includes(fine));
  const value = 'synthetic-' + 'Z'.repeat(20);
  put('fine.txt', "password = '" + value + "'");
  put('llms.txt', '# Demo\n\n> A sample project.\n\n## Docs\n\n- [Guide](' + value + '.md)\n');
  const second = run();
  assert.equal(second.status, 1);
  assert.ok(second.find('SHARE_SECRET'));
  assert.equal(second.find('LLMS_LINK_MISSING').message, '[redacted]');
  assert.ok(!second.stdout.includes(value));
});


test('share flags retained drafts and backup files in legacy repos with no ignore rules', t => {
  const { put, run } = fixture(t);
  put('.repokeel/preview-history/snapshot-old/preview/notes.md', 'draft');
  put('.repokeel/backup/run/file.md', 'previous version');
  const result = run();
  assert.equal(result.status, 1);
  assert.ok(result.find('SHARE_PRIVATE_FILE'));
});

test('share accepts readable root license names and ignores private, nested or linked licenses', t => {
  const { root, put, run } = fixture(t);
  fs.unlinkSync(path.join(root, 'LICENSE'));
  for (const name of ['COPYING', 'LICENSE.txt', 'licence.MD']) {
    put(name, 'Project license');
    assert.equal(run(['--strict']).status, 0, name);
    fs.unlinkSync(path.join(root, name));
  }
  put('.gitignore', 'COPYING\n');
  put('COPYING', 'Private');
  put('docs/LICENSE', 'Nested');
  fs.symlinkSync('docs/LICENSE', path.join(root, 'LICENSE.txt'));
  const missing = run(['--strict']);
  assert.equal(missing.status, 1);
  assert.ok(missing.find('SHARE_NO_LICENSE'));
});

test('share warns on actual SARIF and bounded Claude scan folders without changing the tree', t => {
  const { root, put, git, run } = fixture(t);
  const directory = 'CLAUDE-SECURITY-20261130T142233Z';
  const sentinel = 'Synthetic report contents must stay private';
  const paths = [
    'private-client/raw.SARIF', 'private-client/raw.SARIF.JSON', 'private-client/raw.SARIF.GZ',
    `${directory}/CLAUDE-SECURITY-RESULTS.md`, `${directory}/CLAUDE-SECURITY-RESULTS.jsonl`,
    `${directory}/CLAUDE-SECURITY-REVISION-abc123.json`, `${directory}/FINDINGS-TRIAGE.md`,
    `${directory}/CLAUDE-SECURITY-PRECONDITIONS.md`, `${directory}/diagnostics/details.txt`,
    `${directory}/patches/F1.patch`, `${directory}/attack-surface-patches/PATCHES.md`
  ];
  for (const rel of paths) put(rel, rel.endsWith('.GZ') ? gzipSync(sentinel) : sentinel);
  const before = git('status', '--porcelain=v1', '-z');
  const result = run();
  assert.equal(result.status, 0);
  const warning = result.find('SHARE_RAW_SECURITY_REPORT');
  assert.equal(warning?.severity, 'warning');
  assert.match(warning.message, /^11 path\(s\)\. Sources: working tree\./);
  assert.equal(warning.evidencePath, '.');
  assert.equal(run(['--strict']).status, 1);
  assert.deepEqual(git('status', '--porcelain=v1', '-z'), before);
  for (const rel of paths) {
    assert.ok(!result.stdout.includes(rel));
    assert.deepEqual(fs.readFileSync(path.join(root, rel)), rel.endsWith('.GZ') ? gzipSync(sentinel) : Buffer.from(sentinel));
  }
  for (const privateText of [sentinel, 'private-client', directory, 'details.txt', 'F1.patch']) assert.ok(!result.stdout.includes(privateText));
});

test('share leaves generic documentation, patch names, report mentions and ignored artifacts alone', t => {
  const { put, run } = fixture(t);
  put('.gitignore', 'ignored/\nCLAUDE-SECURITY-20261130/\n');
  for (const rel of ['docs/security-report.md', 'diagnostics/report.json', 'patches/F1.patch',
    'CLAUDE-SECURITY-guide/patches/F1.patch', 'docs/example.sarif.md', 'ignored/results.sarif',
    'CLAUDE-SECURITY-20261130/CLAUDE-SECURITY-RESULTS.md']) put(rel, 'public sample');
  put('notes.txt', 'results.sarif CLAUDE-SECURITY-20261130/patches/F1.patch');
  assert.equal(run(['--strict']).status, 0);
  assert.ok(!run().find('SHARE_RAW_SECURITY_REPORT'));
});

test('share keeps copied Cloudflare security audit reports private', t => {
  const { root, git, put, run } = fixture(t);
  put('.gitignore', 'ignored/\n');
  for (const rel of [
    'docs/findings.json', 'docs/REPORT.md',
    'security-audit-skill-guide/demo/run-1/REPORT.md',
    'security-audit-skill/demo/run-1-notes/REPORT.md',
    'security-audit-skill/demo/run-1',
    'ignored/security-audit-skill/demo/run-1/REPORT.md'
  ]) put(rel, 'synthetic control');
  const clean = run(['--strict']);
  assert.equal(clean.status, 0);

  const folder = 'copied/security-audit-skill/synthetic-private-target/run-12';
  const report = folder + '/REPORT.md';
  const details = folder + '/agents/synthetic-reviewer/artifacts/private-details.json';
  const marker = 'synthetic-private-report-dependency';
  const ledger = 'security-audit-skill/another-synthetic-target/run-1/coverage-ledger.json';
  put(report, '\x60npx ' + marker + '\x60');
  put(details, '{');
  put(ledger, '');
  git('add', details);

  const json = run(['--strict']);
  const warning = json.find('SHARE_RAW_SECURITY_REPORT');
  assert.equal(warning?.severity, 'warning');
  assert.match(warning.message, /^3 path\(s\)\. Sources: (index, working tree|working tree, index)\./);
  assert.equal(json.status, 1);
  const validator = json.find('SC_NPX_UNPINNED');
  assert.equal(validator?.evidencePath, '.');
  assert.equal(validator.message, 'Details are private.');

  const human = spawnSync(process.execPath, [bin, 'share', 'check', '--strict'], { cwd: root, encoding: 'utf8' });
  assert.equal(human.status, 1);
  assert.ok(human.stdout.includes('SHARE_RAW_SECURITY_REPORT'));
  assert.ok(human.stdout.includes('SC_NPX_UNPINNED'));
  for (const output of [json, human]) {
    for (const privateText of [report, details, ledger, 'synthetic-private-target', 'synthetic-reviewer', 'private-details.json', marker]) {
      assert.ok(!(output.stdout + output.stderr).includes(privateText), privateText);
    }
  }
});

test('share checks raw artifacts retained only in HEAD and index and force-added ignored fixtures', t => {
  const { root, git, put, run } = fixture(t);
  put('head-only.sarif', 'synthetic HEAD');
  git('add', '.');
  git('commit', '-qm', 'Synthetic report snapshot');
  git('rm', 'head-only.sarif');
  put('index-only.sarif.json', 'synthetic index');
  git('add', 'index-only.sarif.json');
  fs.unlinkSync(path.join(root, 'index-only.sarif.json'));
  put('.gitignore', 'fixtures/\n');
  put('fixtures/fake.sarif', 'synthetic fixture');
  git('add', '-f', 'fixtures/fake.sarif');
  const result = run(['--strict']);
  assert.equal(result.status, 1);
  assert.match(result.find('SHARE_RAW_SECURITY_REPORT')?.message, /^3 path\(s\).*HEAD.*index|^3 path\(s\).*index.*HEAD/);
  assert.match(result.find('SHARE_RAW_SECURITY_REPORT').fixHint, /synthetic fixtures/);
});

test('share conceals artifact names across combined findings and preserves secret/private checks', t => {
  const { put, run } = fixture(t);
  const name = 'customer-internal.sarif';
  put('.git/info/repokeel-private-terms', term);
  put('private-customer/' + name, `${term}\n${token}\n${localPath}`);
  put('llms.txt', '# Demo\n\n> A sample project.\n\n## Docs\n\n- [Guide](private-customer/' + name + '/missing.md)\n');
  const result = run();
  for (const id of ['SHARE_RAW_SECURITY_REPORT', 'SHARE_PRIVATE_TERM', 'SHARE_SECRET', 'SHARE_LOCAL_PATH', 'LLMS_LINK_MISSING']) assert.ok(result.find(id), id);
  assert.equal(result.status, 1);
  for (const privateText of ['private-customer', name, term, token, localPath]) assert.ok(!result.stdout.includes(privateText));
  assert.equal(result.find('LLMS_LINK_MISSING').message, '[redacted]');
});

test('share recognizes malformed, blank, oversized and unmerged report snapshots by path', t => {
  const { root, put, git, run } = fixture(t);
  put('conflict.sarif', 'base');
  git('add', '.');
  git('commit', '-qm', 'Synthetic base');
  git('checkout', '-qb', 'other');
  put('conflict.sarif', 'other');
  git('commit', '-qam', 'Synthetic other');
  git('checkout', '-q', 'main');
  put('conflict.sarif', 'main');
  git('commit', '-qam', 'Synthetic main');
  assert.throws(() => git('merge', 'other'));
  fs.unlinkSync(path.join(root, 'conflict.sarif'));
  put('blank.sarif', '');
  put('malformed.sarif.json', '{not json');
  put('oversized.sarif', Buffer.alloc(1024 * 1024 + 1, 65));
  const result = run(['--strict']);
  assert.equal(result.status, 1);
  assert.match(result.find('SHARE_RAW_SECURITY_REPORT')?.message, /^4 path\(s\).*unmerged index/);
  assert.ok(result.find('SHARE_SCAN_INCOMPLETE'));
  assert.ok(!result.stdout.includes('conflict.sarif') && !result.stdout.includes('oversized.sarif'));
});

test('identical and oversized artifacts report every present source once per path', t => {
  const { root, git, put, run } = fixture(t);
  const names = ['secret-client-small.sarif', 'secret-client-large.sarif'];
  put(names[0], 'identical');
  put(names[1], Buffer.alloc(1024 * 1024 + 1, 65));
  git('add', '.');
  git('commit', '-qm', 'Synthetic report snapshots');
  const check = sources => {
    const result = run();
    const message = result.find('SHARE_RAW_SECURITY_REPORT')?.message;
    assert.match(message, /^2 path\(s\)\. Sources:/);
    assert.deepEqual(message.split('Sources: ')[1].split('.')[0].split(', ').sort(), sources.sort());
    assert.ok(!result.stdout.includes('secret-client'));
  };
  check(['index', 'HEAD', 'working tree']);
  for (const name of names) fs.unlinkSync(path.join(root, name));
  check(['index', 'HEAD']);
});

test('report-derived validator messages stay private in JSON and readable output', t => {
  const { root, git, put, run } = fixture(t);
  const folder = 'CLAUDE-SECURITY-20261130T142233Z';
  const marker = 'private-synthetic-dependency';
  put(folder + '/FINDINGS-TRIAGE.md', '\x60npx ' + marker + '\x60');
  put(folder + '/private-screenshot.png', Buffer.from('89504e470d0a1a0a', 'hex'));
  if (process.platform !== 'win32') {
    const stored = folder + '/private-diagnostic.txt';
    put(stored, 'synthetic input');
    git('add', stored);
    fs.unlinkSync(path.join(root, stored));
    execFileSync('mkfifo', [path.join(root, stored)]);
  }
  const json = run();
  if (process.platform !== 'win32') {
    const unreadable = json.find('SHARE_CONTENT_UNREADABLE');
    assert.equal(unreadable?.severity, 'error');
    assert.equal(unreadable.evidencePath, '.');
  }
  const human = spawnSync(process.execPath, [bin, 'share', 'check'], { cwd: root, encoding: 'utf8' });
  for (const id of ['SC_NPX_UNPINNED', 'SHARE_BINARY_CONTENT']) {
    const finding = json.find(id);
    assert.equal(finding.severity, 'info');
    assert.equal(finding.evidencePath, '.');
    assert.equal(finding.line, undefined);
    assert.ok(human.stdout.includes(id));
  }
  for (const text of [folder, 'private-screenshot', 'private-diagnostic', marker, 'FINDINGS-TRIAGE']) {
    for (const output of [json, human]) assert.ok(!(output.stdout + output.stderr).includes(text));
  }
});
