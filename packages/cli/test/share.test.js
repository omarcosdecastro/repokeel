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
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../bin/repokeel.js');
const HOME_PATH = ['', 'Users', 'someone', 'proj'].join('/');
// Built at run time so the repository never holds a key-shaped string.
const FAKE_KEY = 'AKIA' + 'ABCDEFGHIJKLMNOP';
// An empty config home keeps the user's own private-terms list out of the test.
const CONFIG_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-config-'));
const run = (args, cwd) => spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: 'utf8', timeout: 60000, env: { ...process.env, XDG_CONFIG_HOME: CONFIG_HOME } });
const json = (res) => JSON.parse(res.stdout.slice(res.stdout.indexOf('{')));

function repo(files, git = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-share-'));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  }
  if (git) execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  return dir;
}

test('share check: blocks private files, home paths and unpinned actions in what git would push', () => {
  const dir = repo({
    'README.md': '# Demo\n\nDemo turns CSV files into charts for analysts.\n',
    'LICENSE': 'MIT',
    'AGENTS.md': `# Demo\n\n\`\`\`bash\nnpm test\n\`\`\`\nRoot: ${HOME_PATH}\n`,
    '.env': 'TOKEN=x',
    'src/config.js': `export const key = '${FAKE_KEY}';\n`,
    'ignored/key.js': `const k = '${FAKE_KEY}';\n`,
    '.github/workflows/ci.yml': 'jobs:\n  t:\n    steps:\n      - uses: actions/checkout@v4\n',
    'ignored/notes.md': `${HOME_PATH}/secret`,
    '.gitignore': 'ignored/\n'
  });
  try {
    const res = run(['share', 'check', '--path', dir, '--json'], dir);
    assert.strictEqual(res.status, 1, res.stdout + res.stderr);
    const ids = json(res).findings.map((f) => f.id);
    for (const id of ['SHARE_PRIVATE_FILE', 'SHARE_LOCAL_PATH', 'SHARE_SECRET', 'AGENTS_LOCAL_PATH', 'SC_ACTION_UNPINNED']) assert.ok(ids.includes(id), `${id} in ${ids}`);
    const local = json(res).findings.find((f) => f.id === 'SHARE_LOCAL_PATH');
    assert.ok(!/ignored\//.test(local.message), 'ignored files are not pushed, so not reported');
    const secret = json(res).findings.find((f) => f.id === 'SHARE_SECRET');
    assert.match(secret.message, /^2 match/, 'the env file and src/config.js, not ignored/key.js');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('share check: a clean repository passes; outside git it says so; bad subcommand exits 2', () => {
  const dir = repo({
    'README.md': '# Demo\n\nDemo turns CSV files into charts for analysts.\n',
    'LICENSE': 'MIT',
    'AGENTS.md': '# Demo\n\n```bash\nnpm test\n```\n',
    '.github/workflows/ci.yml': `jobs:\n  t:\n    steps:\n      - uses: actions/checkout@${'1'.repeat(40)} # v4\n`
  });
  const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-share-plain-'));
  try {
    const ok = run(['share', 'check', '--path', dir, '--json', '--strict'], dir);
    assert.strictEqual(ok.status, 0, ok.stdout + ok.stderr);
    assert.deepStrictEqual(json(ok).findings, []);
    const nogit = json(run(['share', 'check', '--path', plain, '--json'], plain)).findings.map((f) => f.id);
    assert.ok(nogit.includes('SHARE_NO_GIT') && nogit.includes('SHARE_NO_README'), nogit.join(','));
    assert.strictEqual(run(['share', 'bogus', '--path', dir], dir).status, 2);
    assert.strictEqual(run(['agents', 'check', '--path', dir], dir).status, 0);
    assert.strictEqual(run(['supply', 'check', '--path', dir, '--strict'], dir).status, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(plain, { recursive: true, force: true });
  }
});

const CLEAN = {
  'README.md': `# Demo\n\n${'Demo turns the rows of your file into a chart, and it is fast for you to use with the data from your team. '.repeat(8)}\n`,
  'LICENSE': 'MIT',
  'AGENTS.md': '# Demo\n\n```bash\nnpm test\n```\n'
};

const SKILL_DIR = '.agents/skills/file-demo';
const SKILL_FILE = SKILL_DIR + '/SKILL.md';
const skillText = (...lines) => [
  '---',
  'name: file-demo',
  'description: Use this skill to check demo files. [Example](references/metadata.md)',
  '---',
  '',
  ...lines,
  ''
].join('\n');

function resourceLines(result) {
  const findings = json(result).findings.filter(f => f.id === 'SKILL_RESOURCE_UNAVAILABLE');
  for (const { severity, evidencePath } of findings) {
    assert.strictEqual(severity, 'warning');
    assert.strictEqual(evidencePath, SKILL_FILE);
  }
  return findings.map(f => f.line);
}

test('agents and share check report absent skill resources without printing the destination', t => {
  const dir = repo({
    ...CLEAN,
    [SKILL_FILE]: skillText(
      'Open the [procedure](./references/fixture-marker-in-link.md?view=1#setup).',
      'See the [asset](<assets/Guide One.gif> "Sample asset").',
      'Run the [script](scripts/run).'
    ).replaceAll('\n', '\r\n'),
    [SKILL_DIR + '/assets/Guide One.gif']: Buffer.from([0, 255, 127]),
    [SKILL_DIR + '/scripts/run']: ''
  });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  for (const command of ['agents', 'share']) {
    const args = [command, 'check', '--path', dir, '--json'];
    const advisory = run(args, dir);
    assert.strictEqual(advisory.status, 0, advisory.stdout + advisory.stderr);
    assert.deepStrictEqual(resourceLines(advisory), [6]);
    const strict = run([...args, '--strict'], dir);
    assert.strictEqual(strict.status, 1, strict.stdout + strict.stderr);
    assert.deepStrictEqual(resourceLines(strict), [6]);
    assert.doesNotMatch(strict.stdout, /fixture-marker-in-link/);
    assert.doesNotMatch(strict.stderr, /fixture-marker-in-link/);
  }
});

test('agents and share check reject ignored files and symlink resources from Git selection', t => {
  const dir = repo({
    ...CLEAN,
    '.gitignore': 'ignored.md\nignored-skill/\n',
    [SKILL_FILE]: skillText(
      '[Ignored](references/ignored.md)',
      '[Linked file](references/pointer.md)',
      '[Linked parent](references/alias/guide.md)',
      '[Included](references/guide.md)'
    ),
    [SKILL_DIR + '/references/ignored.md']: 'Local only\n',
    [SKILL_DIR + '/references/guide.md']: 'Bundled\n',
    'ignored-skill/SKILL.md': skillText('[Never selected](references/missing.md)')
  });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const refs = path.join(dir, SKILL_DIR, 'references');
  fs.symlinkSync('guide.md', path.join(refs, 'pointer.md'), 'file');
  fs.symlinkSync('.', path.join(refs, 'alias'), 'dir');

  for (const command of ['agents', 'share']) {
    const result = run([command, 'check', '--path', dir, '--json', '--strict'], dir);
    assert.strictEqual(result.status, 1, result.stdout + result.stderr);
    assert.deepStrictEqual(resourceLines(result), [6, 7, 8]);
  }
});

test('agents check lints root controls only when Git selects them', t => {
  const copilot = '.github/copilot-instructions.md';
  const dir = repo({
    '.gitignore': `/AGENTS.md\n/${copilot}\n`,
    'AGENTS.md': `${CLEAN['AGENTS.md']}\nLocal root: ${HOME_PATH}/agents-fixture\n`,
    [copilot]: `Local root: ${HOME_PATH}/copilot-fixture\n`
  });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const args = ['agents', 'check', '--strict', '--json'];
  const ignored = run(args, dir);
  assert.equal(ignored.status, 0, ignored.stdout + ignored.stderr);
  assert.equal((ignored.stdout + ignored.stderr).includes(HOME_PATH), false);
  assert.ok(json(ignored).findings.every(f => f.severity === 'info'));

  execFileSync('git', ['add', '-f', 'AGENTS.md', copilot], { cwd: dir });
  const tracked = run(args, dir);
  assert.equal(tracked.status, 1, tracked.stdout + tracked.stderr);
  assert.deepEqual(json(tracked).findings.map(f => [f.id, f.evidencePath]), [
    ['AGENTS_LOCAL_PATH', 'AGENTS.md'], ['AGENTS_LOCAL_PATH', copilot]
  ]);
});

test('agents and share checks account for selected unavailable skills while skipping Git exclusions', t => {
  const canary = 'selected-skill-unavailable-fixture-canary';
  const dir = repo({
    ...CLEAN,
    '.gitignore': 'ignored-skill/\n',
    [SKILL_FILE]: skillText('Valid instructions.'),
    'invalid/SKILL.md': Buffer.concat([Buffer.from([0xc3, 0x28]), Buffer.from(canary)]),
    'large/SKILL.md': Buffer.alloc(1024 * 1024 + 1),
    'missing/SKILL.md': skillText('Tracked before removal.'),
    'ignored-skill/SKILL.md': Buffer.from([0xc3, 0x28])
  });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  execFileSync('git', ['add', 'missing/SKILL.md'], { cwd: dir });
  fs.unlinkSync(path.join(dir, 'missing/SKILL.md'));
  fs.mkdirSync(path.join(dir, 'linked'));
  fs.symlinkSync(canary + '.md', path.join(dir, 'linked/SKILL.md'), 'file');

  const before = execFileSync('git', ['status', '--porcelain=v1', '-z'], { cwd: dir, encoding: 'utf8' });
  for (const command of ['agents', 'share']) {
    for (const strict of [false, true]) {
      const args = [command, 'check', '--json', ...(strict ? ['--strict'] : [])];
      const result = run(args, dir);
      assert.equal(result.status, strict ? 1 : 0, result.stdout + result.stderr);
      const findings = json(result).findings.filter(f => f.id.startsWith('SKILL_'));
      assert.deepEqual(findings.map(f => [f.id, f.layer, f.severity]), Array(4).fill(['SKILL_UNAVAILABLE', 'governance', 'warning']));
      assert.deepEqual(findings.map(f => f.evidencePath).sort(),
        ['invalid/SKILL.md', 'large/SKILL.md', 'linked/SKILL.md', 'missing/SKILL.md']);
      assert.equal((result.stdout + result.stderr).includes(canary), false);
    }
  }
  fs.mkdirSync(path.join(dir, 'blank'));
  fs.writeFileSync(path.join(dir, 'blank/SKILL.md'), '');
  for (const command of ['agents', 'share']) {
    const result = run([command, 'check', '--json'], dir);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    const blank = json(result).findings.filter(f => f.evidencePath === 'blank/SKILL.md');
    assert.deepEqual(blank.map(f => f.id), ['SKILL_NO_FRONTMATTER']);
  }
  fs.rmSync(path.join(dir, 'blank'), { recursive: true });
  assert.equal(execFileSync('git', ['status', '--porcelain=v1', '-z'], { cwd: dir, encoding: 'utf8' }), before);
});

test('agent resource checks outside Git handle encoded paths and exclude non-resource links', t => {
  const dir = repo({
    ...CLEAN,
    [SKILL_FILE]: skillText(
      '[Bundled](./references/%2E/Guide%20One.md?view=1#part)',
      '[Large binary](assets/large.gif)',
      '[Anchor](#section) [Empty]() [External](https://example.com/references/file.md)',
      '[Network](//example.com/references/file.md) [Other docs](../../../docs/missing.md)',
      '[Directory](references/chapter) [Directory form](assets/missing/)',
      '[Malformed](references/bad%ZZ.md) [Null](references/bad%00.md)',
      '[Escape](references/%2e%2e/%2e%2e/missing.md) [Invalid Markdown](references/two words.md)',
      '<!-- [Hidden](references/comment.md) -->',
      '`[Inline example](references/inline-example.md)`',
      '`Multiline example',
      '[Sample](references/multiline-example.md)`',
      '',
      '    [Indented example](references/indented-example.md)',
      '',
      '- List item',
      '  ```markdown',
      '  [Fenced example](references/fenced-example.md)',
      '  ```',
      '',
      '[Unsafe parent](references/pointer/guide.md)',
      '[Missing',
      'link](references/missing.md)'
    ),
    [SKILL_DIR + '/references/Guide One.md']: 'Bundled\n',
    [SKILL_DIR + '/references/chapter/guide.md']: 'Bundled\n',
    [SKILL_DIR + '/assets/large.gif']: Buffer.alloc(1024 * 1024 + 1)
  }, false);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const refs = path.join(dir, SKILL_DIR, 'references');
  fs.symlinkSync(path.join(refs, 'chapter'), path.join(refs, 'pointer'), 'junction');

  const agents = run(['agents', 'check', '--path', dir, '--json', '--strict'], dir);
  assert.strictEqual(agents.status, 1, agents.stdout + agents.stderr);
  assert.deepStrictEqual(resourceLines(agents), [25, 26]);
  const share = run(['share', 'check', '--path', dir, '--json'], dir);
  assert.deepStrictEqual(resourceLines(share), [25, 26]);
  assert.ok(json(share).findings.some(f => f.id === 'SHARE_NO_GIT'));
  assert.ok(!json(share).findings.some(f => f.id === 'AGENTS_INVENTORY_INCOMPLETE'));
});

test('share and agents checks report the same warning at the filesystem depth limit', t => {
  const atLimit = 'a/b/c/d/e/f/SKILL.md';
  const dir = repo({
    ...CLEAN,
    [atLimit]: '---\nname: f\ndescription: Use this skill for a fixture.\n---\n\n[Guide](references/missing.md)\n',
    'a/b/c/d/e/f/g/SKILL.md': ''
  }, false);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const warnings = [];
  for (const command of ['agents', 'share']) {
    const args = [command, 'check', '--json'];
    const advisory = run(args, dir);
    assert.equal(advisory.status, command === 'share' ? 1 : 0, advisory.stdout + advisory.stderr);
    const strict = run([...args, '--strict'], dir);
    assert.equal(strict.status, 1, strict.stdout + strict.stderr);
    for (const result of [advisory, strict]) {
      const findings = json(result).findings;
      assert.deepEqual(findings.filter(f => f.id.startsWith('SKILL_')).map(f => [f.id, f.evidencePath]), [
        ['SKILL_RESOURCE_UNAVAILABLE', atLimit]
      ]);
      const warning = findings.filter(f => f.id === 'AGENTS_INVENTORY_INCOMPLETE');
      assert.equal(warning.length, 1, result.stdout);
      assert.equal(warning[0].layer, 'governance');
      assert.equal(warning[0].severity, 'warning');
      warnings.push(warning[0]);
    }
  }
  assert.deepEqual(warnings, Array(4).fill(warnings[0]));
});

test('share check: private terms from .git/info or --private-terms block the push; the list itself must stay unpushed', () => {
  const dir = repo({ ...CLEAN, 'docs/setup.md': 'Clone it next to the Acme-Internal-Hub checkout.\n', 'docs/table.md': 'A table of results.\n' });
  try {
    fs.mkdirSync(path.join(dir, '.git', 'info'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.git', 'info', 'repokeel-private-terms'), '# local names\nacme-internal-hub\nab\n');
    const res = run(['share', 'check', '--path', dir, '--json'], dir);
    assert.strictEqual(res.status, 1, res.stdout + res.stderr);
    const hit = json(res).findings.find((f) => f.id === 'SHARE_PRIVATE_TERM');
    assert.ok(hit, res.stdout);
    assert.strictEqual(hit.evidencePath, 'docs/setup.md');
    assert.match(hit.message, /^1 file\(s\)/, 'the two-letter term "ab" (inside "table") is ignored');

    fs.writeFileSync(path.join(dir, 'terms.txt'), 'nothing-here\n');
    const tracked = json(run(['share', 'check', '--path', dir, '--json', '--private-terms', 'terms.txt'], dir)).findings.map((f) => f.id);
    assert.ok(tracked.includes('SHARE_PRIVATE_TERMS_TRACKED'), tracked.join(','));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('i18n: add scaffolds an honest pending file that blocks share check; stamp refuses it; sync links all', () => {
  const dir = repo({ ...CLEAN });
  try {
    assert.strictEqual(run(['i18n', 'add', 'pt-BR', 'ko', '--path', dir], dir).status, 0);
    const pt = fs.readFileSync(path.join(dir, 'README.pt-BR.md'), 'utf8');
    assert.match(pt, /source-sha256=pending/);
    assert.match(fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), /<a href="README\.ko\.md">한국어<\/a>/);
    const share = json(run(['share', 'check', '--path', dir, '--json'], dir)).findings.map((f) => f.id);
    assert.ok(share.includes('I18N_PENDING'), share.join(','));
    assert.strictEqual(run(['i18n', 'stamp', 'pt-BR', '--path', dir], dir).status, 1, 'pending text is not stamped');

    const translated = `# Demo\n\n${'Demo transforma as linhas do seu arquivo em um gráfico, e você pode usar com os dados do seu time também. '.repeat(8)}\n`;
    fs.writeFileSync(path.join(dir, 'README.pt-BR.md'), translated);
    fs.rmSync(path.join(dir, 'README.ko.md'));
    assert.strictEqual(run(['i18n', 'sync', '--path', dir], dir).status, 0);
    assert.strictEqual(run(['i18n', 'stamp', 'pt-BR', '--path', dir], dir).status, 0);
    const check = run(['i18n', 'check', '--path', dir, '--json', '--strict'], dir);
    assert.strictEqual(check.status, 0, check.stdout);
    assert.ok(!fs.readFileSync(path.join(dir, 'README.md'), 'utf8').includes('README.ko.md'), 'sync dropped the deleted language');
    assert.strictEqual(run(['i18n', 'add', 'xx', '--path', dir], dir).status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('identity social --upload-snippet: only for a committed, pushed, valid card', () => {
  const remote = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-remote-'));
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main'], { cwd: remote });
  const png = Buffer.alloc(64);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(png);
  png.writeUInt32BE(1280, 16); png.writeUInt32BE(640, 20);
  const dir = repo({ ...CLEAN });
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: dir, stdio: 'pipe' });
  try {
    assert.strictEqual(run(['identity', 'social', '--upload-snippet', '--path', dir], dir).status, 1, 'no card yet');
    fs.mkdirSync(path.join(dir, 'assets'));
    fs.writeFileSync(path.join(dir, 'assets', 'social-preview.png'), png);
    const uncommitted = run(['identity', 'social', '--upload-snippet', '--path', dir], dir);
    assert.strictEqual(uncommitted.status, 1);
    g('add', '-A'); g('commit', '-qm', 'card');
    g('remote', 'add', 'origin', 'https://github.com/octo-org/demo.git');
    assert.match(run(['identity', 'social', '--upload-snippet', '--path', dir], dir).stdout, /not on the remote yet/);
    g('update-ref', 'refs/remotes/upstream/main', 'HEAD');
    assert.strictEqual(run(['identity', 'social', '--upload-snippet', '--path', dir], dir).status, 1);
    g('remote', 'set-url', '--push', 'origin', remote); g('push', '-q', 'origin', 'main');
    g('update-ref', 'refs/remotes/origin/main', 'HEAD');
    const ok = run(['identity', 'social', '--upload-snippet', '--path', dir], dir);
    assert.strictEqual(ok.status, 0, ok.stdout);
    assert.match(ok.stdout, /raw\.githubusercontent\.com\/octo-org\/demo\/[0-9a-f]{40}\/assets\/social-preview\.png/);
    assert.strictEqual(run(['identity', 'social', '--upload-snippet', '--file', '../x.png', '--path', dir], dir).status, 2);
    fs.writeFileSync(path.join(dir, 'assets', 'social-preview.png'), Buffer.concat([png, Buffer.alloc(8)]));
    assert.match(run(['identity', 'social', '--upload-snippet', '--path', dir], dir).stdout, /uncommitted changes/, 'the pushed file would not match');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(remote, { recursive: true, force: true });
  }
});
