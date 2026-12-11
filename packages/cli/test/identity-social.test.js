/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { cmdIdentitySocial } from '../src/commands-social.js';

// Synthetic header accepted by the card's dimension and size checks.
const header = Buffer.from('89504e470d0a1a0a0000000d494844520000050000000280', 'hex');
const original = Buffer.concat([header, Buffer.from('original')]);

async function render(t, rasterize, { flags = {}, magick } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-social-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const assets = path.join(dir, 'assets');
  const target = path.join(assets, 'social-preview.png');
  fs.mkdirSync(assets);
  fs.writeFileSync(target, original);
  t.mock.method(console, 'log', () => {});
  // PATH alone cannot isolate the absolute browser paths on macOS.
  const mock = t.mock.method(childProcess, 'execFileSync', (tool, args) => {
    if (tool === 'rsvg-convert') return rasterize(args[args.indexOf('-o') + 1], target);
    if (tool === 'magick' && magick) return magick(args.at(-1));
    throw new Error('unavailable');
  });
  syncBuiltinESMExports();
  try {
    const status = await cmdIdentitySocial({ flags, options: {} }, dir);
    assert.deepEqual(fs.readdirSync(assets).sort(), ['social-preview.png', 'social-preview.svg']);
    return { status, png: fs.readFileSync(target) };
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
  }
}

test('identity social keeps the previous PNG when no rasterizer is available', async (t) => {
  const result = await render(t, () => { throw new Error('unavailable'); });
  assert.deepEqual(result, { status: 0, png: original });
});

test('identity social discards output left by a failed rasterizer', async (t) => {
  const result = await render(t, (file) => {
    fs.writeFileSync(file, header);
    throw new Error('failed after writing');
  }, { magick: () => {} }); // Success without output must never reuse a failed attempt.
  assert.deepEqual(result, { status: 0, png: original });
});

for (const [name, data] of [
  ['empty', Buffer.alloc(0)],
  ['malformed', Buffer.from('not a PNG')],
  ['oversized', Buffer.concat([header, Buffer.alloc(1024 * 1024)])]
]) {
  test(`identity social rejects ${name} output and keeps the previous PNG`, async (t) => {
    const result = await render(t, (file) => fs.writeFileSync(file, data));
    assert.deepEqual(result, { status: 1, png: original });
  });
}

test('identity social stages a checked replacement next to the original', async (t) => {
  let duringRender;
  const result = await render(t, (file, target) => {
    fs.writeFileSync(file, header);
    duringRender = {
      original: fs.readFileSync(target),
      sibling: path.dirname(path.dirname(file)) === path.dirname(target)
    };
  });
  assert.deepEqual(duringRender, { original, sibling: true });
  assert.deepEqual(result, { status: 0, png: header });
});

test('identity social --no-png skips rasterization and keeps the previous PNG', async (t) => {
  let attempted = false;
  const result = await render(t, () => { attempted = true; }, { flags: { 'no-png': true } });
  assert.equal(attempted, false);
  assert.deepEqual(result, { status: 0, png: original });
});
