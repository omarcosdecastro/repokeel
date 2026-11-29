/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { getSkillDefinition } from '../src/index.js';

test('packages/repokeel: skill definition contains required attribution and recipes', async () => {
  const content = await getSkillDefinition();
  assert.ok(content.includes('name: "repokeel"'));
  assert.ok(content.includes('author: "Marcos de Castro"'));
  assert.ok(content.includes('x_twitter: "@oMarcosdeCastro"'));

  // Recipe checks
  assert.ok(content.includes('Recipe 1: Audit Repository (Read-Only)'));
  assert.ok(content.includes('Recipe 2: Redesign README Homepage from Evidence (Preview First)'));
  assert.ok(content.includes('Recipe 3: Scaffold a New Public Library Repo'));
});

test('packages/repokeel: lanes, routing and every relative link resolve', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const content = await getSkillDefinition();
  for (const heading of ['Recipe 4: Maintain After Launch', 'Recipe 5: Release Hygiene', 'Recipe 6: PR Follow-Up Loop', '## Routing', '## Invocation']) {
    assert.ok(content.includes(heading), heading);
  }
  const files = ['SKILL.md', ...fs.readdirSync(path.join(root, 'references')).map((f) => `references/${f}`)];
  for (const file of files) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    for (const [, target] of text.matchAll(/\]\(([^)#\s]+)\)/g)) {
      if (/^[a-z]+:/.test(target)) continue;
      assert.ok(fs.existsSync(path.resolve(root, path.dirname(file), target)), `${file} -> ${target}`);
    }
  }
  for (const cmd of ['release check', 'pr next', 'pr risk', 'preflight', 'codemap', 'deps check', 'gate']) {
    assert.ok(fs.readFileSync(path.join(root, 'references/cli-commands.md'), 'utf8').includes(cmd), cmd);
  }
});

test('packages/repokeel: cli-commands.md lists every command the CLI help prints', async () => {
  const fs = await import('node:fs');
  const { runCli } = await import('../../cli/src/index.js');
  const lines = [];
  const originalLog = console.log;
  console.log = (text) => lines.push(String(text));
  try {
    await runCli(['help']);
  } finally {
    console.log = originalLog;
  }
  const help = lines.join('\n').replace(/\x1b\[[0-9;]*m/g, '');
  const block = help.split('COMMANDS:')[1].split('PRESETS:')[0];
  const commands = block.split('\n').map((l) => l.trim().split(/\s+/)[0]).filter(Boolean);
  assert.ok(commands.length >= 20, `parsed ${commands.length} commands`);
  const doc = fs.readFileSync(new URL('../references/cli-commands.md', import.meta.url), 'utf8');
  for (const cmd of commands) assert.ok(doc.includes(`\`${cmd}`), `cli-commands.md misses ${cmd}`);
});

test('packages/repokeel: installer changes nothing without --yes and never deletes a real directory', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../scripts/install-skill.js');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-home-'));
  const env = { ...process.env, HOME: home };
  delete env.REPOKEEL_SKILL_HUB;
  const run = (...args) => execFileSync(process.execPath, [script, ...args], { env, encoding: 'utf8' });
  try {
    run('--help');
    run();
    assert.deepStrictEqual(fs.readdirSync(home), []);
    run('--yes');
    assert.deepStrictEqual(fs.readdirSync(home), [], 'no tool installed: nothing created, no private hub folder');
    fs.mkdirSync(path.join(home, '.claude'));
    const kept = path.join(home, '.codex', 'skills', 'repokeel');
    fs.mkdirSync(kept, { recursive: true });
    fs.writeFileSync(path.join(kept, 'work.txt'), 'keep me');
    run('--yes');
    assert.strictEqual(fs.readFileSync(path.join(kept, 'work.txt'), 'utf8'), 'keep me');
    const claude = path.join(home, '.claude', 'skills', 'repokeel');
    assert.ok(fs.lstatSync(claude).isSymbolicLink());
    assert.ok(fs.existsSync(path.join(claude, 'SKILL.md')));
    run('--yes');
    assert.ok(fs.existsSync(path.join(claude, 'SKILL.md')));
    assert.ok(!fs.existsSync(path.join(home, '.cursor')), 'a tool that is not installed gets no folder');
    const hub = path.join(home, 'shared-skills');
    execFileSync(process.execPath, [script, '--yes'], { env: { ...env, REPOKEEL_SKILL_HUB: hub }, encoding: 'utf8' });
    assert.ok(fs.lstatSync(path.join(hub, 'repokeel')).isSymbolicLink());
    assert.strictEqual(fs.readlinkSync(claude), path.join(hub, 'repokeel'), 'tools point at the shared link');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
