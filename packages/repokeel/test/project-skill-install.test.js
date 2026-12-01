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
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const script = 'packages/repokeel/scripts/install-skill.js';
const helper = 'packages/repokeel/scripts/install-project-skill.js';
const skill = 'packages/repokeel/SKILL.md';
const cli = 'packages/cli/bin/repokeel.js';
const readmeCheck = 'bin/readme-check.mjs';
const codex = '.agents/skills/repokeel-project/SKILL.md';
const claude = '.claude/skills/repokeel-project/SKILL.md';
const copilot = '.github/skills/repokeel-project/SKILL.md';
const hostDestinations = {
  codex, antigravity: codex, gemini: codex, opencode: codex, hermes: codex, openclaw: codex, shared: codex,
  claude, cursor: '.cursor/skills/repokeel-project/SKILL.md', grok: '.grok/skills/repokeel-project/SKILL.md', copilot
};
const projectArgs = ['--scope', 'project', '--path', '.'];

function fixture(t, { withCli = false, withReadmeCheck = false } = {}) {
  const sandbox = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-project-skill-')));
  t.after(() => fs.rmSync(sandbox, { recursive: true, force: true }));
  const project = path.join(sandbox, 'project with spaces');
  const source = path.join(project, 'tools', 'repokeel');
  const home = path.join(sandbox, 'home');
  const hub = path.join(sandbox, 'ignored-hub');
  for (const entry of ['.agents', '.claude']) fs.mkdirSync(path.join(home, entry), { recursive: true });
  const files = [script, helper, skill, cli, readmeCheck, 'packages/repokeel/package.json'];
  if (withReadmeCheck) files.push('packages/core/src', 'packages/core/package.json',
    'packages/cli/src/commands-readme.js', 'packages/cli/src/colors.js', 'packages/cli/package.json');
  for (const file of files) {
    const target = path.join(source, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.cpSync(path.join(repo, file), target, { recursive: true });
  }
  if (withCli) {
    const workspaceCli = path.join(repo, 'packages', 'cli');
    const projectCli = path.join(source, 'packages', 'cli');
    fs.copyFileSync(path.join(workspaceCli, 'package.json'), path.join(projectCli, 'package.json'));
    fs.cpSync(path.join(workspaceCli, 'src'), path.join(projectCli, 'src'), { recursive: true });
    fs.symlinkSync(path.join(workspaceCli, 'node_modules'), path.join(projectCli, 'node_modules'), 'junction');
  }
  const run = (args, { fullCli = false, checkout = source, nodeArgs = [] } = {}) => {
    const target = path.join(checkout, fullCli ? cli : script);
    const command = fullCli ? ['skill', 'install'] : [];
    return spawnSync(process.execPath, [...nodeArgs, target, ...command, ...args], {
      cwd: project,
      env: { ...process.env, HOME: home, USERPROFILE: home, REPOKEEL_SKILL_HUB: hub, PATH: sandbox },
      encoding: 'utf8'
    });
  };
  const assertHomeUntouched = () => {
    for (const host of ['.agents', '.claude']) assert.deepEqual(fs.readdirSync(path.join(home, host)), []);
    assert.equal(fs.existsSync(hub), false);
  };
  return { sandbox, project, source, home, hub, run, assertHomeUntouched };
}

function output(result) {
  return result.stdout + result.stderr;
}

test('the standalone installer runs through a renamed symlink and stays inert when imported', (t) => {
  const { project, sandbox, source, assertHomeUntouched } = fixture(t);
  const installer = path.join(source, script);
  const alias = path.join(sandbox, 'repo-install-skill.js');
  fs.symlinkSync(installer, alias, 'file');
  const runNode = (args) => spawnSync(process.execPath, args, { cwd: project, encoding: 'utf8' });
  const preview = runNode([alias, '--help']);
  assert.equal(preview.status, 0, output(preview));
  assert.match(preview.stdout, /Usage: repokeel skill install/);

  const importer = `await import(${JSON.stringify(pathToFileURL(installer).href)})`;
  const missingEntry = path.join(sandbox, 'missing', 'install-skill.js');
  const imported = runNode(['--input-type=module', '--eval', importer, missingEntry]);
  assert.equal(imported.status, 0, output(imported));
  assert.equal(output(imported), '');
  assert.deepEqual(fs.readdirSync(project), ['tools']);
  assertHomeUntouched();
});

test('standalone project installer previews, exclusively creates, and keeps both native entries', (t) => {
  const { project, source, run, assertHomeUntouched } = fixture(t, { withReadmeCheck: true });
  for (const file of ['AGENTS.md', 'CLAUDE.md']) fs.writeFileSync(path.join(project, file), `existing ${file}\n`);
  const preview = run(projectArgs);
  assert.equal(preview.status, 0, output(preview));
  for (const file of [codex, claude]) assert.ok(preview.stdout.includes(`create ${file}`));
  assert.deepEqual(fs.readdirSync(project).sort(), ['AGENTS.md', 'CLAUDE.md', 'tools']);

  const write = run([...projectArgs, '--yes']);
  assert.equal(write.status, 0, output(write));
  assert.ok(write.stdout.includes(`created ${codex}`));
  assert.ok(write.stdout.includes(`created ${claude}`));
  const installed = [codex, claude].map((file) => {
    const filename = path.join(project, file);
    const stat = fs.lstatSync(filename);
    assert.ok(stat.isFile());
    const content = fs.readFileSync(filename, 'utf8');
    assert.match(content, /^---\nname: repokeel-project\ndescription: Use when/m);
    assert.match(content, /author: "Marcos de Castro"\n  x_twitter: "@oMarcosdeCastro"/);
    const canonicalLink = content.match(/\[pinned RepoKeel skill\]\(([^)]+)\)/)?.[1];
    assert.equal(canonicalLink, `../../../tools/repokeel/${skill}`);
    assert.equal(path.resolve(path.dirname(filename), canonicalLink), path.join(source, skill));
    const quickCheck = content.indexOf(`node tools/repokeel/${readmeCheck} --path .`);
    const fullAudit = content.indexOf(`node tools/repokeel/${cli} audit --path .`);
    assert.ok(quickCheck >= 0 && fullAudit > quickCheck);
    assert.ok(content.includes(`replace \`repokeel\` with \`node tools/repokeel/${cli}\``));
    assert.ok(!content.includes(project));
    return { filename, content, ino: stat.ino };
  });
  assert.equal(installed[0].content, installed[1].content);
  const command = installed[0].content.match(/`(node tools\/repokeel\/bin\/readme-check\.mjs --path \.)`/)?.[1];
  assert.ok(command);
  fs.writeFileSync(path.join(project, 'README.md'), '# Greeting\n\nThis program prints a greeting.\n');
  const readmeResult = spawnSync(process.execPath, command.split(' ').slice(1), {
    cwd: project, encoding: 'utf8', timeout: 5000, env: { PATH: '', NODE_PATH: '' }
  });
  assert.equal(readmeResult.status, 0, output(readmeResult));
  assert.match(stripVTControlCharacters(readmeResult.stdout), /RepoKeel README Check README\.md/);

  const checkoutContent = installed[1].content.replaceAll('\n', '\r\n');
  fs.writeFileSync(installed[1].filename, checkoutContent);
  const repeat = run([...projectArgs, '--host', 'both', '--yes']);
  assert.equal(repeat.status, 0, output(repeat));
  for (const file of [codex, claude]) assert.ok(repeat.stdout.includes(`unchanged ${file}`));
  for (const { filename, ino } of installed) assert.equal(fs.lstatSync(filename).ino, ino);
  assert.equal(fs.readFileSync(installed[1].filename, 'utf8'), checkoutContent);
  for (const file of ['AGENTS.md', 'CLAUDE.md']) {
    assert.equal(fs.readFileSync(path.join(project, file), 'utf8'), `existing ${file}\n`);
  }
  assertHomeUntouched();
});

test('project host selectors map to five distinct paths and all writes each once', (t) => {
  const { project, source, run, assertHomeUntouched } = fixture(t, { withCli: true });
  const plannedFiles = (result, action) => result.stdout.split('\n')
    .filter((line) => line.startsWith(`  ${action} `)).map((line) => line.slice(action.length + 3));
  for (const [host, destination] of Object.entries(hostDestinations)) {
    const preview = run([...projectArgs, '--host', host]);
    assert.equal(preview.status, 0, `${host}: ${output(preview)}`);
    assert.deepEqual(plannedFiles(preview, 'create'), [destination]);
  }

  const destinations = [...new Set(Object.values(hostDestinations))];
  const args = [...projectArgs, '--host', 'all'];
  const preview = run(args, { fullCli: true });
  assert.equal(preview.status, 0, output(preview));
  assert.deepEqual(plannedFiles(preview, 'create'), destinations);
  assert.deepEqual(fs.readdirSync(project), ['tools']);

  const write = run([...args, '--yes']);
  assert.equal(write.status, 0, output(write));
  assert.deepEqual(plannedFiles(write, 'created'), destinations);
  const sharedContents = fs.readFileSync(path.join(project, codex), 'utf8');
  for (const destination of destinations) {
    const file = path.join(project, destination);
    assert.ok(fs.lstatSync(file).isFile());
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(content, sharedContents);
    const link = content.match(/\[pinned RepoKeel skill\]\(([^)]+)\)/)?.[1];
    assert.equal(path.resolve(path.dirname(file), link), path.join(source, skill));
  }
  assert.deepEqual(fs.readdirSync(project).sort(), ['.agents', '.claude', '.cursor', '.github', '.grok', 'tools']);
  const retry = run([...args, '--yes'], { fullCli: true });
  assert.equal(retry.status, 0, output(retry));
  assert.deepEqual(plannedFiles(retry, 'unchanged'), destinations);
  assertHomeUntouched();
});

test('full CLI from the pinned checkout accepts the same flags and real project aliases', (t) => {
  const { sandbox, project, run, assertHomeUntouched } = fixture(t, { withCli: true });
  const alias = path.join(sandbox, 'project-alias');
  fs.symlinkSync(project, alias, 'junction');
  const args = ['--scope=project', `--path=${alias}`, '--host=claude'];
  const preview = run(args, { fullCli: true });
  assert.equal(preview.status, 0, output(preview));
  assert.ok(preview.stdout.includes(`create ${claude}`));
  assert.ok(!preview.stdout.includes(codex));
  assert.equal(fs.existsSync(path.join(project, '.claude')), false);

  const write = run([...args, '--yes'], { fullCli: true });
  assert.equal(write.status, 0, output(write));
  assert.ok(fs.lstatSync(path.join(project, claude)).isFile());
  assert.equal(fs.existsSync(path.join(project, '.agents')), false);
  assertHomeUntouched();
});

test('both project entry points reject invalid flags without falling back to personal installation', (t) => {
  const { project, run, assertHomeUntouched } = fixture(t, { withCli: true });
  const invalid = [
    ['--path', '.'],
    ['--host', 'claude'],
    ['--scope', 'personal'],
    ['--scope', 'project'],
    ['--scope=project', '--path= '],
    ['--scope=project', '--path=line\nbreak'],
    ['--scope=project', `--path=${'a'.repeat(4097)}`],
    [...projectArgs, '--host', 'other'],
    [...projectArgs, '--host='],
    [...projectArgs, '--host=codex,claude'],
    [...projectArgs, '--host=__proto__'],
    [...projectArgs, `--host=${'a'.repeat(4097)}`],
    [...projectArgs, '--host=all', '--host=shared'],
    [...projectArgs, '--path', '.'],
    [...projectArgs, '--unknown'],
    [...projectArgs, '--', 'extra']
  ];
  for (const fullCli of [false, true]) {
    for (const args of invalid) {
      const result = run([...args, '--yes'], { fullCli });
      assert.equal(result.status, 2, `${args.map((arg) => arg.slice(0, 50)).join(' ')}: ${output(result)}`);
      assert.match(result.stderr, /Invalid skill install options/);
    }
    const help = run([...projectArgs, '--yes', '--help'], { fullCli });
    assert.equal(help.status, 0, output(help));
    assert.match(help.stdout, /--scope project --path DIRECTORY/);
    assert.ok(help.stdout.includes([...Object.keys(hostDestinations), 'both', 'all'].join(', ')));
  }
  assert.deepEqual(fs.readdirSync(project), ['tools']);
  assertHomeUntouched();
});

test('legacy personal preview and write through the full CLI still use the shared home links', (t) => {
  const { project, home, hub, run } = fixture(t, { withCli: true });
  const preview = run([], { fullCli: true });
  assert.equal(preview.status, 0, output(preview));
  assert.match(preview.stdout, /Planned links/);
  assert.equal(fs.existsSync(hub), false);
  const result = run(['--yes'], { fullCli: true });
  assert.equal(result.status, 0, output(result));
  assert.equal(fs.readlinkSync(path.join(home, '.agents', 'skills', 'repokeel')), path.join(hub, 'repokeel'));
  assert.equal(fs.readlinkSync(path.join(home, '.claude', 'skills', 'repokeel')), path.join(hub, 'repokeel'));
  assert.ok(fs.lstatSync(path.join(hub, 'repokeel')).isSymbolicLink());
  assert.deepEqual(fs.readdirSync(project), ['tools']);
});

test('a pre-existing entry blocks every planned write and keeps authored text', (t) => {
  for (const [selection, destination] of [[[], claude], [['--host', 'all'], copilot]]) {
    const { project, run, assertHomeUntouched } = fixture(t);
    const existing = path.join(project, destination);
    fs.mkdirSync(path.dirname(existing), { recursive: true });
    fs.writeFileSync(existing, 'Existing skill\n');
    for (const write of [[], ['--yes']]) {
      const result = run([...projectArgs, ...selection, ...write]);
      assert.equal(result.status, 1, output(result));
      assert.ok(result.stdout.includes(`create ${codex}`));
      assert.ok(result.stderr.includes(`conflict ${destination}`));
    }
    assert.equal(fs.readFileSync(existing, 'utf8'), 'Existing skill\n');
    assert.deepEqual(fs.readdirSync(project).sort(), [destination.split('/')[0], 'tools']);
    assertHomeUntouched();
  }
});

test('project install rejects an external installer and symlinked pinned recipe files', (t) => {
  const { project, sandbox, source, run, assertHomeUntouched } = fixture(t);
  const external = run([...projectArgs, '--yes'], { checkout: repo });
  assert.equal(external.status, 1, output(external));
  assert.match(external.stderr, /tools\/repokeel inside the selected project/);

  for (const relative of [skill, readmeCheck, cli]) {
    const file = path.join(source, relative);
    const outside = path.join(sandbox, path.basename(file));
    fs.renameSync(file, outside);
    fs.symlinkSync(outside, file, 'file');
    const symlinked = run([...projectArgs, '--yes']);
    assert.equal(symlinked.status, 1, output(symlinked));
    assert.ok(symlinked.stderr.includes(`Expected a regular file at tools/repokeel/${relative}`));
    fs.unlinkSync(file);
    fs.renameSync(outside, file);
  }
  assert.deepEqual(fs.readdirSync(project), ['tools']);
  assertHomeUntouched();
});

test('project install refuses symlinks at each destination level, including a dangling leaf', (t) => {
  for (const [relative, type] of [
    ['.agents', 'junction'],
    ['.agents/skills', 'junction'],
    ['.agents/skills/repokeel-project', 'junction'],
    [codex, 'file']
  ]) {
    const { project, sandbox, run, assertHomeUntouched } = fixture(t);
    const inside = path.join(project, relative);
    const outside = path.join(sandbox, 'outside');
    fs.mkdirSync(path.dirname(inside), { recursive: true });
    if (type === 'junction') fs.mkdirSync(outside);
    fs.symlinkSync(outside, inside, type);
    const result = run([...projectArgs, '--yes']);
    assert.equal(result.status, 1, output(result));
    assert.ok(result.stderr.includes(`conflict ${codex}`), output(result));
    assert.ok(result.stdout.includes(`create ${claude}`));
    assert.ok(fs.lstatSync(inside).isSymbolicLink());
    assert.equal(fs.existsSync(path.join(project, '.claude')), false);
    if (type === 'junction') assert.deepEqual(fs.readdirSync(outside), []);
    else assert.equal(fs.existsSync(outside), false);
    assertHomeUntouched();
  }
});

test('an interrupted write publishes no partial adapter and can be retried', (t) => {
  const { sandbox, project, run } = fixture(t);
  const preload = path.join(sandbox, 'fail-write.mjs');
  fs.writeFileSync(preload, `import fs from 'node:fs';
    const write = fs.writeFileSync;
    let calls = 0;
    fs.writeFileSync = (file, data) => {
      if (typeof file === 'number' && Buffer.isBuffer(data) && ++calls === 2) {
        write(file, data.subarray(0, 8));
        throw new Error('simulated write failure');
      }
      return write(file, data);
    };`);
  const failed = run([...projectArgs, '--yes'], { nodeArgs: ['--import', preload] });
  assert.equal(failed.status, 1, output(failed));
  assert.match(failed.stderr, /simulated write failure/);
  const first = fs.lstatSync(path.join(project, codex));
  assert.deepEqual(fs.readdirSync(path.dirname(path.join(project, claude))), []);
  const repeat = run([...projectArgs, '--yes']);
  assert.equal(repeat.status, 0, output(repeat));
  assert.equal(fs.lstatSync(path.join(project, codex)).ino, first.ino);
  assert.ok(fs.lstatSync(path.join(project, claude)).isFile());
});
