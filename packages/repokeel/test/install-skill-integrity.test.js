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

const script = fileURLToPath(new URL('../scripts/install-skill.js', import.meta.url));
const official = path.dirname(path.dirname(script));

function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-skill-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const env = { ...process.env, HOME: home };
  delete env.REPOKEEL_SKILL_HUB;
  const install = (hub) => spawnSync(process.execPath, [script, '--yes'], {
    env: hub ? { ...env, REPOKEEL_SKILL_HUB: hub } : env,
    encoding: 'utf8'
  });
  const target = (parent) => {
    fs.mkdirSync(path.join(home, parent), { recursive: true });
    return path.join(home, parent, 'repokeel');
  };
  return { home, target, install };
}

test('skill install preserves private tool and hub links and reports both skips', (t) => {
  const { home, target, install } = fixture(t);
  const hub = target('hub');
  const tool = target('.codex/skills');
  const fresh = target('.claude/skills');
  const privateSource = path.join(home, 'custom');
  fs.mkdirSync(privateSource);
  fs.writeFileSync(path.join(privateSource, 'SKILL.md'), 'custom skill');
  fs.symlinkSync('../custom', hub);
  fs.symlinkSync('../../custom', tool);
  const result = install(path.dirname(hub));
  assert.equal(result.status, 0, result.stderr);
  for (const file of [hub, tool]) {
    assert.ok(result.stderr.includes(file));
    assert.equal(fs.realpathSync(file), fs.realpathSync(privateSource));
  }
  assert.equal(fs.realpathSync(fresh), fs.realpathSync(official));
});

test('skill install can use the tool directory as its hub and keep its link inode', (t) => {
  const { target, install } = fixture(t);
  const hub = target('.agents/skills');
  const tool = target('.codex/skills');
  for (let i = 0; i < 2; i++) {
    const before = fs.existsSync(hub) ? fs.lstatSync(hub).ino : null;
    const result = install(path.dirname(hub));
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.realpathSync(hub), fs.realpathSync(official));
    assert.equal(fs.readlinkSync(tool), hub);
    if (before !== null) assert.equal(fs.lstatSync(hub).ino, before);
  }
});

test('failed migration to a hub leaves the original official link in place', (t) => {
  const { home, target, install } = fixture(t);
  const tool = target('.codex/skills');
  assert.equal(install().status, 0);
  const initial = fs.readlinkSync(tool);
  const hubDir = path.join(home, 'shared');
  const fail = path.join(home, 'fail-rename.mjs');
  fs.writeFileSync(fail, `import fs from 'node:fs/promises';
    fs.rename = async () => { throw new Error('simulated rename failure'); };`);
  const result = spawnSync(process.execPath, ['--import', fail, script, '--yes'], {
    env: { ...process.env, HOME: home, REPOKEEL_SKILL_HUB: hubDir }, encoding: 'utf8'
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Skipped.*simulated rename failure/);
  assert.equal(fs.readlinkSync(tool), initial);
  assert.deepEqual(fs.readdirSync(path.dirname(tool)), ['repokeel']);
});
