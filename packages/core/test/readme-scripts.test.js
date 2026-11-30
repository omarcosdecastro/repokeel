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
import { lintReadme } from '../src/readme-quality.js';

const wrap = (body = 'npm run dev', heading = 'Quick Start', lang = 'bash') =>
  `# Tool\n\nTool makes local project files easier to check.\n\n## ${heading}\n\n\`\`\`${lang}\n${body}\n\`\`\`\n`;
const missing = (md, opts) => lintReadme(md, opts).findings.filter(f => f.id === 'README_MISSING_PACKAGE_SCRIPT');
function fixture(t, manifest = { scripts: { test: 'node --test' } }) {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-scripts-'));
  t.after(() => fs.rmSync(rootDir, { recursive: true, force: true }));
  if (manifest !== undefined) fs.writeFileSync(path.join(rootDir, 'package.json'), JSON.stringify(manifest));
  return { rootDir };
}

test('missing root npm script carries a relative file, source line, warning and useful hint', t => {
  const opts = fixture(t);
  assert.deepEqual(missing(wrap(), opts), [{
    id: 'README_MISSING_PACKAGE_SCRIPT', layer: 'content', severity: 'warning',
    title: 'Quick Start references a missing package script',
    message: 'README.md:8: "npm run dev" references script "dev", which is absent from root package.json.',
    fixHint: 'Use a script defined in root package.json, or document the correct package directory for "npm run dev".',
    evidencePath: 'README.md', autoFixable: false
  }]);
  assert.equal(missing(wrap('pnpm run build:docs', 'Getting Started', 'sh'), opts).length, 1);
  assert.equal(missing(wrap('$ npm run dev', 'Quickstart', 'shell'), opts).length, 1);
  assert.equal(missing(wrap('npm ci\n# Start locally\nnpm run dev'), opts)[0].message.startsWith('README.md:10:'), true);
  assert.equal(missing(wrap('npm install\npnpm install\nnpm run dev'), opts).length, 1);
  assert.equal(missing(wrap('npm run dev').replaceAll('```', '~~~~').replaceAll('\n', '\r\n'), opts).length, 1);
});

test('declared scripts need no execution and inherited object properties are not scripts', t => {
  const opts = fixture(t);
  const marker = path.join(opts.rootDir, 'SHOULD_NOT_EXIST');
  fs.writeFileSync(path.join(opts.rootDir, 'package.json'), JSON.stringify({
    scripts: { dev: `touch '${marker}'`, 'build:docs': 'throw new Error()' }
  }));
  assert.deepEqual(missing(wrap('npm run dev\npnpm run build:docs'), opts), []);
  assert.equal(fs.existsSync(marker), false);
  assert.equal(missing(wrap('npm run toString'), opts).length, 1);
  fs.writeFileSync(path.join(opts.rootDir, 'package.json'), '{}');
  assert.equal(missing(wrap(), opts).length, 1);
});

test('optional context, non-root files and non-instruction examples preserve legacy behavior', t => {
  const opts = fixture(t);
  assert.deepEqual(missing(wrap()), []);
  for (const file of ['docs/README.md', 'packages/app/README.md', '../README.md', '/tmp/README.md', 'EXAMPLE.md']) {
    assert.deepEqual(missing(wrap(), { ...opts, file }), [], file);
  }
  for (const md of [
    '', wrap('npm run dev', 'Examples'), wrap('npm run dev', 'Quick Start', 'text'),
    wrap('npm run dev', 'Quick Start', ''), wrap().replace(/```\n$/, ''),
    '<!--\n' + wrap() + '\n-->', wrap().split('\n').map(line => `> ${line}`).join('\n'),
    '## Quick Start\n\n`npm run dev`\n', wrap().replace('## Quick Start', '## Quick Start\n\n## Examples')
  ]) assert.deepEqual(missing(md, opts), [], md);
});

test('ambiguous compound setup shells, conditionals, flags and workspace scopes are not root evidence', t => {
  const opts = fixture(t);
  const commands = [
    'cd app && npm run dev', 'npm ci && npm run dev', 'cd app\nnpm run dev',
    'npm run dev\ncd app', 'git clone https://example.test/app\nnpm run dev',
    'if true; then\nnpm run dev\nfi', 'npm run dev || true', 'npm run dev # optional',
    'npm --workspace app run dev', 'pnpm --filter app run dev', 'npm run dev --if-present',
    'npm run dev -- --port 3000', 'pnpm -C app run dev', 'npm run "$SCRIPT"',
    'echo "npm run dev"', 'echo sample <<EOF\nnpm run dev\nEOF',
    'function npm() { :; }\nnpm run dev', '# npm run dev', 'npm dev', 'yarn run dev', 'NPM RUN dev',
    'npm run dev\\\n  --if-present'
  ];
  for (const command of commands) assert.deepEqual(missing(wrap(command), opts), [], command);
  assert.deepEqual(missing('## Install\n\n```bash\ncd app\n```\n' + wrap(), opts), []);
  assert.deepEqual(missing(wrap('npm run dev') + '\n```sh\ncd app\n```', opts), []);
  assert.deepEqual(missing(wrap('cd app') + '\n```sh\nnpm run dev\n```', opts), []);
});

test('unreadable, malformed, oversized, symlink and non-file manifests do not support a finding', t => {
  const opts = fixture(t);
  const manifest = path.join(opts.rootDir, 'package.json');
  for (const content of ['', '{', 'null', '[]', '{"scripts":null}', '{"scripts":[]}', '{"scripts":"dev"}', ' '.repeat(256 * 1024 + 1)]) {
    fs.writeFileSync(manifest, content);
    assert.deepEqual(missing(wrap(), opts), [], `content bytes: ${content.length}`);
  }
  fs.unlinkSync(manifest);
  assert.deepEqual(missing(wrap(), opts), []);
  fs.mkdirSync(manifest);
  assert.deepEqual(missing(wrap(), opts), []);
  fs.rmdirSync(manifest);
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-external-'));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  fs.writeFileSync(path.join(outside, 'package.json'), '{}');
  fs.symlinkSync(path.join(outside, 'package.json'), manifest);
  assert.deepEqual(missing(wrap(), opts), []);
});

test('equivalent spellings of the root README report the same package evidence', t => {
  const opts = fixture(t);
  const expected = missing(wrap(), opts);
  for (const file of ['./README.md', path.join(opts.rootDir, 'README.md')]) {
    assert.deepEqual(missing(wrap(), { ...opts, file }), expected);
  }
  const other = path.join(opts.rootDir, 'other.md');
  fs.writeFileSync(other, wrap());
  fs.symlinkSync(other, path.join(opts.rootDir, 'README.md'));
  assert.deepEqual(missing(wrap(), opts), []);
});

test('scripts supplied by the package manager cannot prove a missing command', t => {
  const opts = fixture(t, {});
  for (const cmd of ['npm run env', 'npm run restart']) {
    assert.deepEqual(missing(wrap(cmd), opts), [], cmd);
  }
  assert.equal(missing(wrap('pnpm run dev'), opts).length, 1);
});

test('start needs a declared script or evidence of a possible server.js fallback', t => {
  const opts = fixture(t, {});
  const server = path.join(opts.rootDir, 'server.js');
  const commands = wrap('npm run start\npnpm run start');
  assert.equal(missing(commands, opts).length, 2);
  fs.writeFileSync(server, 'throw new Error("must never run")');
  assert.deepEqual(missing(commands, opts), []);
  fs.unlinkSync(server);
  fs.symlinkSync('absent-target', server);
  assert.deepEqual(missing(commands, opts), []);
  fs.unlinkSync(server);
  const original = fs.lstatSync;
  const inaccessible = t.mock.method(fs, 'lstatSync', (file, ...args) => {
    if (file === server) throw Object.assign(new Error('permission denied'), { code: 'EACCES' });
    return original(file, ...args);
  });
  assert.deepEqual(missing(commands, opts), []);
  inaccessible.mock.restore();
  fs.writeFileSync(path.join(opts.rootDir, 'package.json'), '{"scripts":{"start":"node app.js"}}');
  assert.deepEqual(missing(commands, opts), []);
});

test('ATX and Setext headings delimit Quick Start sections in each project language', t => {
  const opts = fixture(t, {});
  for (const title of ['Quick Start', 'Getting Started', 'Início rápido', 'Démarrage rapide',
    'Inicio rápido', 'Schnellstart', '快速开始', 'クイックスタート', '빠른 시작']) {
    const section = wrap().replace('## Quick Start', title + '\n-----');
    assert.equal(missing(section, opts).length, 1, title);
    assert.equal(missing(wrap('npm run dev', title), opts).length, 1, title);
    const sibling = section + '\nExamples\n--------\n\n```sh\ncd web\nnpm run demo\n```\n';
    assert.deepEqual(missing(sibling, opts), missing(section, opts), title);
  }
  for (const boundary of ['Examples\n====', 'Examples\n----', '## Examples', '##']) {
    assert.deepEqual(missing(wrap().replace('## Quick Start', '## Quick Start\n\n' + boundary), opts), []);
  }
  assert.deepEqual(missing(wrap().replace('## Quick Start', 'Part of this paragraph\nQuick Start\n----'), opts), []);
});

test('console setup and prose selecting another directory make the root manifest inconclusive', t => {
  const opts = fixture(t);
  assert.deepEqual(missing('## Setup\n\n```console\n$ cd web\n```\n\n' + wrap(), opts), []);
  for (const prose of ['Run the command from the `apps/web` directory.', 'Inside the web folder, run:',
    'From `web`, run:', 'Change to the frontend directory before starting.', 'From apps/web, run the command.']) {
    assert.deepEqual(missing(wrap().replace('## Quick Start', '## Quick Start\n\n' + prose), opts), [], prose);
  }
  assert.equal(missing(wrap().replace('## Quick Start', '## Quick Start\n\nFrom the repository root, run:'), opts).length, 1);
  assert.deepEqual(missing(wrap('npm run dev', 'Quick Start', 'console'), opts), []);
});

test('localized directory instructions invalidate root evidence across commands and sections', t => {
  const opts = fixture(t, {});
  fs.mkdirSync(path.join(opts.rootDir, 'app'));
  fs.writeFileSync(path.join(opts.rootDir, 'app/package.json'), '{"scripts":{"dev":"node app.js"}}');
  const cases = [
    ['pt-BR', 'Início rápido', 'Na pasta `app`, execute o seguinte comando.', 'Na raiz do repositório, execute:'],
    ['fr', 'Démarrage rapide', 'Dans le dossier `app`, exécutez la commande.', 'À la racine du projet, exécutez :'],
    ['es', 'Inicio rápido', 'Desde la carpeta `app`, ejecute el comando.', 'Desde la raíz del repositorio, ejecute:'],
    ['de', 'Schnellstart', 'Führen Sie den Befehl im Verzeichnis `app` aus.', 'Im Stammverzeichnis des Projekts ausführen:'],
    ['zh-CN', '快速开始', '在 `app` 目录中运行以下命令。', '在项目根目录下运行：'],
    ['ja', 'クイックスタート', '`app` ディレクトリで次のコマンドを実行します。', 'プロジェクトのルートディレクトリで実行します。'],
    ['ko', '빠른 시작', '`app` 폴더에서 다음 명령을 실행하세요.', '프로젝트 루트 디렉터리에서 실행하세요.']
  ];
  for (const [locale, title, subdir, root] of cases) {
    const options = { ...opts, file: `README.${locale}.md` };
    const section = wrap('npm run dev', title);
    const insert = prose => section.replace('## ' + title, '## ' + title + '\n\n' + prose);
    assert.deepEqual(missing(insert(subdir), options), [], locale);
    assert.deepEqual(missing(insert('### ' + subdir), options), [], locale);
    assert.deepEqual(missing(insert(root + ' ' + subdir), options), [], locale);
    assert.deepEqual(missing('## Setup\n\n' + subdir + '\n\n' + section, options), [], locale);
    assert.equal(missing(insert(root), options).length, 1, locale);
  }
});

test('short descriptor reads complete and an unstable manifest provides no evidence', t => {
  const opts = fixture(t, { scripts: { dev: 'declared' } });
  const original = fs.readSync;
  const chunked = t.mock.method(fs, 'readSync', (fd, bytes, offset, length, pos) =>
    original(fd, bytes, offset, Math.min(3, length), pos));
  assert.deepEqual(missing(wrap(), opts), []);
  assert.equal(missing(wrap('npm run absent'), opts).length, 1);
  assert.ok(chunked.mock.callCount() > 3);
  chunked.mock.restore();
  const manifest = path.join(opts.rootDir, 'package.json');
  fs.writeFileSync(manifest, '{}   ');
  t.mock.method(fs, 'readSync', (fd, bytes, offset, length, pos) => {
    const read = original(fd, bytes, offset, length, pos);
    if (pos === 0) fs.writeFileSync(manifest, '{"scripts":{"dev":"new"}}');
    return read;
  });
  assert.deepEqual(missing(wrap(), opts), []);
});

test('valid JSON in a partial prefix cannot establish a missing script', t => {
  const opts = fixture(t);
  fs.writeFileSync(path.join(opts.rootDir, 'package.json'), '{}   ');
  const original = fs.readSync;
  t.mock.method(fs, 'readSync', (fd, bytes, offset, length, pos) =>
    pos === 0 ? original(fd, bytes, offset, 2, pos) : 0);
  assert.deepEqual(missing(wrap(), opts), []);
});
