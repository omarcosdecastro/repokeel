// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { runCli } from '../src/index.js';
import { bin, fixture, token } from './share-fixture.js';

function map(cwd, args = [], env = {}) {
  const result = spawnSync(process.execPath, [bin, 'map', ...args], {
    cwd, encoding: 'utf8', timeout: 20_000, env: { ...process.env, ...env }
  });
  assert.ifError(result.error);
  return result;
}

function read(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function commit(git) {
  git('add', '-f', '.');
  git('commit', '-qm', 'fixture');
  return git('rev-parse', 'HEAD').toString().trim();
}

test('map --json ranks only HEAD paths, counts immediate directories and bounds each list', t => {
  const { root, git, put } = fixture(t);
  put('package.json', 'content is never returned');
  for (const name of 'abcdefgh') put(name + '/main.py', 'unused');
  put('h/lib/index.js', '');
  put('h/lib/styles.css', '');
  put('dist/bundle.js', '');
  put('h/logo.png', '');
  const head = commit(git);
  const before = map(root, ['--json']);
  const report = read(before);
  assert.equal(report.commit, head);
  assert.equal(report.focus, '.');
  assert.deepEqual(report.coverage, { total: 16, excluded: 2, eligible: 14, shown: 7, omitted: 7 });
  assert.deepEqual(report.files.slice(0, 4), [
    { path: 'package.json', score: 100 }, { path: 'AGENTS.md', score: 90 },
    { path: 'README.md', score: 90 }, { path: 'a/main.py', score: 85 }
  ]);
  assert.equal(report.files.length, 7);
  assert.equal(report.directories.length, 7);
  assert.deepEqual(report.directories.slice(0, 2), [{ path: 'h', count: 3 }, { path: 'a', count: 1 }]);
  assert.equal(report.omittedDirectories, 1);
  fs.unlinkSync(path.join(root, 'package.json'));
  put('new/main.go', 'staged');
  git('add', '-A');
  put('untracked/README.md', '');
  assert.equal(map(root, ['--json']).stdout, before.stdout);
  assert.equal(fs.existsSync(path.join(root, 'REPO_MAP.md')), false);
});

test('map --commit replays a nested query after HEAD changes and ignores replacement objects', t => {
  const { root, git, put } = fixture(t);
  for (const name of ['app/src/a/main.go', 'app/src/b/main.py', 'app/src/index.js',
    'app/src/dist/main.go', 'app/src/secrets/main.go', 'app/other/main.go', 'other/src/main.go']) put(name, '');
  const first = commit(git);
  const args = ['--json', '--path', 'app', '--focus=src', '--match=main', '--limit', '1'];
  const original = map(root, args);
  assert.deepEqual(read(original), {
    commit: first, focus: 'src',
    coverage: { total: 5, excluded: 2, eligible: 3, shown: 1, omitted: 1, unmatched: 1 },
    files: [{ path: 'src/a/main.go', score: 85 }],
    directories: [{ path: 'src/a', count: 1 }], omittedDirectories: 1
  });

  put('app/src/main', '');
  const second = commit(git);
  git('replace', first, second);
  const current = read(map(root, args));
  assert.equal(current.commit, second);
  assert.equal(current.files[0].path, 'src/main');
  const replay = map(root, [...args, '--commit', first.toUpperCase()]);
  assert.equal(read(replay).commit, first);
  assert.equal(replay.stdout, original.stdout);
  assert.equal(git('rev-parse', 'HEAD').toString().trim(), second);
  for (const dir of ['dist', 'secrets']) {
    const report = read(map(root, ['--json', '--path=app/src/' + dir, '--commit=' + first]));
    assert.deepEqual(report.coverage, { total: 1, excluded: 1, eligible: 0, shown: 0, omitted: 0 });
  }
});

test('map --commit requires the entire local commit ID in a SHA-256 repository', t => {
  const { root, git, put } = fixture(t);
  git('init', '-q', '--object-format=sha256', 'project');
  put('project/main.go', '');
  const id = commit((...args) => git('-C', 'project', ...args));
  assert.equal(id.length, 64);
  const args = ['--json', '--path=project'];
  assert.equal(read(map(root, [...args, '--commit=' + id])).commit, id);
  const short = map(root, [...args, '--commit=' + id.slice(0, 40)]);
  assert.equal(short.status, 1);
  assert.equal(short.stdout, '');
  assert.ok(!short.stderr.includes(id.slice(0, 40)));
});

test('map --commit rejects missing objects, trees, blobs and annotated tags without leaking the selector', t => {
  const { root, git } = fixture(t);
  const id = commit(git);
  git('tag', '-a', 'snapshot', '-m', 'fixture');
  const oid = ref => git('rev-parse', ref).toString().trim();
  for (const value of ['f'.repeat(id.length), oid('HEAD^{tree}'), oid('HEAD:README.md'), oid('refs/tags/snapshot')]) {
    const result = map(root, ['--json', '--commit', value]);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.ok(JSON.parse(result.stderr).error);
    assert.ok(!result.stderr.includes(value) && !result.stderr.includes(root));
  }
});

test('map --commit rejects invalid selectors and Markdown writes before touching output files', async t => {
  const { root, git } = fixture(t);
  const id = commit(git);
  const errors = t.mock.method(console, 'error', () => {});
  const output = t.mock.method(console, 'log', () => {});
  const invalid = [
    ['--commit', id], ['--commit=' + id, '--out=out.md'], ['--write', '--commit', id], ['--write', '-commit'],
    ['--json', '--commit'], ['--json', '--commit=' + id, '--commit', id],
    ['--json', '--commit', id, '--write'], ['--json', '--out', 'out.md', '--commit=' + id],
    ...['', ' ', 'HEAD', 'private-query', '--help', id.slice(0, 12), id + '^', id + '\n',
      'g'.repeat(40), 'a'.repeat(63), 'a'.repeat(4097)].map(value => ['--json', '--commit=' + value])
  ];
  for (const args of invalid) {
    assert.equal(await runCli(['map', '--path', root, ...args]), 2);
    const message = errors.mock.calls.at(-1).arguments[0];
    assert.match(JSON.parse(message).error, /--commit/);
    assert.match(JSON.parse(message).error, /40 or 64 hex digits/);
    assert.ok(message.length < 200 && !message.includes('private-query') && !message.includes(id));
  }
  assert.equal(output.mock.callCount(), 0);
  assert.deepEqual(fs.readdirSync(root).sort(), ['.git', 'AGENTS.md', 'LICENSE', 'README.md']);
});

test('map ranks workflow configurations by filename and labels their roles in Markdown', t => {
  const { root, git, put } = fixture(t);
  const configs = ['trigger.config.js', 'trigger.config.mjs', 'trigger.config.ts', 'wmill.yaml'];
  for (const name of configs) put(name, 'throw new Error("config should not run")');
  put('src/job.ts', '');
  put('dist/wmill.yaml', '');
  put('secrets/trigger.config.ts', '');
  commit(git);

  const report = read(map(root, ['--json']));
  assert.equal(report.coverage.excluded, 2);
  assert.deepEqual(report.files.slice(2), [
    ...configs.map(path => ({ path, score: 70 })), { path: 'src/job.ts', score: 60 }
  ]);
  const markdown = map(root);
  assert.equal(markdown.status, 0, markdown.stderr);
  assert.match(markdown.stdout, /\*\*`wmill\.yaml`\*\*: Windmill workspace configuration\./);
  for (const name of configs.slice(0, 3)) {
    assert.ok(markdown.stdout.includes('**`' + name + '`**: Trigger.dev project configuration.'));
  }
  assert.doesNotMatch(markdown.stdout, /config should not run/);
});

test('map help describes the optional commit selector and HEAD default', t => {
  const { root } = fixture(t);
  const help = map(root, ['--help']);
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /--json \[--commit ID\].*HEAD/);
});

test('map ranks native build files from the target root and preserves path exclusions', t => {
  const { root, git, put } = fixture(t);
  for (const name of ['BUILD.bazel', 'CMakeLists.txt', 'MODULE.bazel']) put(name, 'unused');
  for (let i = 0; i < 12; i++) put('lib/' + i + '/BUILD.bazel', '');
  put('dist/CMakeLists.txt', '');
  put('secrets/MODULE.bazel', '');
  commit(git);

  const report = read(map(root, ['--json']));
  assert.equal(report.coverage.excluded, 2);
  assert.deepEqual(report.files.slice(0, 5), [
    { path: 'BUILD.bazel', score: 100 }, { path: 'CMakeLists.txt', score: 100 },
    { path: 'MODULE.bazel', score: 100 }, { path: 'AGENTS.md', score: 90 },
    { path: 'README.md', score: 90 }
  ]);
  assert.deepEqual(read(map(root, ['--json', '--focus=lib/0'])).files, [{ path: 'lib/0/BUILD.bazel', score: 75 }]);
  assert.deepEqual(read(map(root, ['--json', '--path=lib/0'])).files, [{ path: 'BUILD.bazel', score: 100 }]);
  const markdown = map(root);
  assert.equal(markdown.status, 0, markdown.stderr);
  assert.match(markdown.stdout, /\*\*`BUILD\.bazel`\*\*: Bazel package build definition\./);
});

test('map --match ranks literal basenames before score and path, then limits both lists', t => {
  const { root, git, put } = fixture(t);
  for (const name of ['plain/main', 'a/main.go', 'lib/main.rs', 'main.py', 'b/main.txt',
    'src/main.test.js', 'src/domain.js', 'main/other.js', 'dist/main.go', 'secrets/main.go']) put(name, '');
  const head = commit(git);
  put('new/main', 'untracked');
  const report = read(map(root, ['--json', '--match', 'MaIn']));
  assert.deepEqual(report, {
    commit: head, focus: '.',
    coverage: { total: 13, excluded: 2, eligible: 11, unmatched: 4, shown: 7, omitted: 0 },
    files: [
      { path: 'plain/main', score: 10 }, { path: 'a/main.go', score: 85 },
      { path: 'lib/main.rs', score: 85 }, { path: 'main.py', score: 85 },
      { path: 'b/main.txt', score: 10 }, { path: 'src/main.test.js', score: 60 },
      { path: 'src/domain.js', score: 60 }
    ],
    directories: [
      { path: 'src', count: 2 }, { path: 'a', count: 1 }, { path: 'b', count: 1 },
      { path: 'lib', count: 1 }, { path: 'plain', count: 1 }
    ],
    omittedDirectories: 0
  });
  const limited = read(map(root, ['--json', '--match=main', '--limit=1']));
  assert.deepEqual(limited.coverage, { ...report.coverage, shown: 1, omitted: 6 });
  assert.deepEqual(limited.files, [report.files[0]]);
  assert.deepEqual(limited.directories, [report.directories[0]]);
  assert.equal(limited.omittedDirectories, 4);
});

test('map --match respects nested path and focus, treats punctuation literally and reports empty results', t => {
  const { root, git, put } = fixture(t);
  for (const name of ['one/lib/A[1].js', 'one/lib/a1.js', 'one/other/a[1].js', 'two/lib/a[1].js']) put(name, '');
  commit(git);
  const args = ['--json', '--path=one', '--focus=lib', '--match'];
  const report = read(map(root, [...args, 'a[1]']));
  assert.equal(report.focus, 'lib');
  assert.deepEqual(report.files, [{ path: 'lib/A[1].js', score: 60 }]);
  for (const term of ['*', '.*', 'é'.repeat(64)]) {
    const empty = read(map(root, [...args, term]));
    assert.deepEqual(empty.coverage, { total: 2, excluded: 0, eligible: 2, unmatched: 2, shown: 0, omitted: 0 });
    assert.deepEqual(empty.files, []);
    assert.deepEqual(empty.directories, []);
    assert.equal(empty.omittedDirectories, 0);
  }
});

test('focus and nested targets keep separate roots and ignore inherited Git locations', t => {
  const { root, base, git, put } = fixture(t);
  const other = fixture(t);
  commit(other.git);
  put('app/src/a/main.go', '');
  put('app/src/a/more/example.txt', '');
  put('app/src/b/index.js', '');
  put('app/src2/README.md', '');
  const head = commit(git);
  const report = read(map(base, ['--path', 'repo', '--focus=app/src', '--json', '--limit', '1'],
    { GIT_DIR: path.join(other.root, '.git'), GIT_WORK_TREE: other.root }));
  assert.deepEqual(report, {
    commit: head, focus: 'app/src', coverage: { total: 3, excluded: 0, eligible: 3, shown: 1, omitted: 2 },
    files: [{ path: 'app/src/a/main.go', score: 85 }],
    directories: [{ path: 'app/src/a', count: 2 }], omittedDirectories: 1
  });
  const nested = read(map(root, ['--json', '--path=app/src', '--limit=100']));
  assert.equal(nested.commit, head);
  assert.deepEqual(nested.files.map(f => f.path), ['a/main.go', 'b/index.js', 'a/more/example.txt']);
  fs.rmSync(path.join(root, 'app'), { recursive: true });
  assert.deepEqual(read(map(root, ['--json', '--focus', 'app/src', '--limit=1'])), report);
});

test('map excludes sensitive names, unsafe paths, links and gitlinks from both lists', t => {
  const { root, git, put } = fixture(t);
  const oid = commit(git);
  const names = ['.env.local', 'credentials.json', '.npmrc', '.ssh/id_ed25519', 'keys/private.pem',
    'secrets/README.md', 'bad\nname.js', 'bad\tname.js', 'bad\u202ename.js', 'file-' + token + '.txt'];
  for (const name of names) put(name, '');
  fs.symlinkSync('README.md', path.join(root, 'linked'));
  git('add', '-f', '.');
  git('update-index', '--add', '--cacheinfo', '160000,' + oid + ',module');
  git('commit', '-qm', 'excluded names');
  const report = read(map(root, ['--json', '--limit', '100']));
  assert.equal(report.coverage.excluded, names.length + 2);
  assert.deepEqual(report.files.map(f => f.path), ['AGENTS.md', 'README.md', 'LICENSE']);
  assert.deepEqual(report.directories, []);
});

test('nested targets preserve excluded ancestors and report zero eligible paths', t => {
  const { root, git, put } = fixture(t);
  put('dist/lib/main.go', '');
  put('secrets/README.md', '');
  commit(git);
  for (const dir of ['dist/lib', 'secrets']) {
    const report = read(map(root, ['--json', '--path', dir]));
    assert.deepEqual(report.coverage, { total: 1, excluded: 1, eligible: 0, shown: 0, omitted: 0 });
    assert.deepEqual(report.files, []);
    assert.deepEqual(report.directories, []);
  }
});

test('map rejects absent scopes, unborn HEAD and non-repositories without leaking local paths', t => {
  const { base, root, git, put } = fixture(t);
  function fails(dir, ...args) {
    const result = map(dir, ['--json', ...args]);
    assert.ok(result.status > 0);
    assert.equal(result.stdout, '');
    assert.ok(JSON.parse(result.stderr).error);
    assert.ok(!result.stderr.includes(base) && !result.stderr.includes('private-directory'));
  }
  fails(base);
  fails(root);
  commit(git);
  put('private-directory/untracked.js', '');
  fails(root, '--focus', 'private-directory');
  fails(root, '--focus', 'README.md');
  fails(root, '--path', 'private-directory');
});

test('map rejects malformed, repeated and write options without changing Markdown behavior', async t => {
  const { root } = fixture(t);
  const errors = t.mock.method(console, 'error', () => {});
  const output = t.mock.method(console, 'log', () => {});
  const invalid = [
    ['--json'], ['--json=false'], ['--write'], ['--write=false'], ['--out', 'out.md'], ['--out=out.md'],
    ['--unknown'], ['positional'], ['--focus'], ['--limit'], ['--focus=a', '--focus', 'b'], ['--limit=1', '--limit=2'],
    ...['', ' ', '..', 'a/../b', './a', '/a', 'a//b', 'a\\b', 'C:/a', 'a\0b', 'a\nb', 'x'.repeat(4097)].map(s => ['--focus=' + s]),
    ...['', ' ', '0', '-1', '01', '1.0', '101', '1e1', '2\n', '1'.repeat(4097)].map(s => ['--limit=' + s]),
    ['--match'], ['--match', 'private-query', '--match=other'], ['--match=private-query', '--write'],
    ['--out', 'out.md', '--match=private-query'],
    ...['', ' ', ' private-query', 'private-query ', 'a/b', 'a\\b', 'a\0b', 'a\nb', 'a\u0085b',
      'é'.repeat(64) + 'a', 'x'.repeat(129)].map(s => ['--match=' + s])
  ];
  for (const args of invalid) {
    assert.equal(await runCli(['map', '--path', root, '--json', ...args]), 2);
    const message = errors.mock.calls.at(-1).arguments[0];
    assert.ok(message.length < 200 && !message.includes('private-query'));
    if (args[0].startsWith('--match')) {
      assert.match(JSON.parse(message).error, /1-128 bytes.*slashes, controls or padding/);
    }
  }
  assert.equal(await runCli(['map', '--path', root, '--match', 'main']), 2);
  assert.equal(await runCli(['map', '--path', root, '--match=main', '--out=out.md']), 2);
  for (const arg of ['--focus=src', '--limit=3', '--json=false', '-json', '--match=main', '-match']) {
    assert.equal(await runCli(['map', '--path', root, '--write', arg]), 2);
  }
  assert.equal(output.mock.callCount(), 0);
  assert.deepEqual(fs.readdirSync(root).sort(), ['.git', 'AGENTS.md', 'LICENSE', 'README.md']);
  const markdown = map(root, ['--write']);
  assert.equal(markdown.status, 0, markdown.stderr);
  assert.ok(fs.readFileSync(path.join(root, 'REPO_MAP.md'), 'utf8').includes('Start Here'));
});
