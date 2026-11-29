/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { getPreset, listPresets, getAgentToolkitInvariants } from '../src/index.js';

test('packages/presets: enumerates all 7 canonical presets', () => {
  const presets = listPresets();
  assert.strictEqual(presets.length, 7);
  const names = presets.map(p => p.name);
  assert.ok(names.includes('seed'));
  assert.ok(names.includes('library'));
  assert.ok(names.includes('app'));
  assert.ok(names.includes('monorepo'));
  assert.ok(names.includes('profile'));
  assert.ok(names.includes('docs'));
  assert.ok(names.includes('agent-toolkit'));
});

test('packages/presets: agent-toolkit preset and systems alias', () => {
  const agentToolkit = getPreset('agent-toolkit');
  assert.strictEqual(agentToolkit.name, 'agent-toolkit');
  assert.strictEqual(agentToolkit.defaultStage, 'public');
  assert.ok(Array.isArray(agentToolkit.agentInvariants));
  assert.ok(agentToolkit.agentInvariants.length >= 5);

  const systemsAlias = getPreset('systems');
  assert.strictEqual(systemsAlias.name, 'agent-toolkit');

  const invariants = getAgentToolkitInvariants();
  assert.ok(invariants.length >= 5);
  assert.ok(invariants.some(inv => inv.includes('Single-owner workspace contract')));
});

test('packages/presets: profile widget isolation rule', () => {
  const profilePreset = getPreset('profile');
  assert.strictEqual(profilePreset.allowProfileWidgets, true);

  const libraryPreset = getPreset('library');
  assert.strictEqual(libraryPreset.allowProfileWidgets, false);

  const appPreset = getPreset('app');
  assert.strictEqual(appPreset.allowProfileWidgets, false);
});

test('packages/presets: default quickstart and why bullets', () => {
  const lib = getPreset('library');
  const qs = lib.defaultQuickStart('my-lib');
  assert.ok(qs.some(cmd => cmd.includes('npm install my-lib')));
  assert.ok(lib.defaultWhy.length <= 3);
});

test('packages/presets: app preset incorporates animation performance invariants', () => {
  const app = getPreset('app');
  assert.ok(Array.isArray(app.performanceInvariants));
  assert.ok(app.performanceInvariants.length >= 6);
  assert.ok(app.performanceInvariants.some(rule => rule.includes('transform and opacity')));
});
