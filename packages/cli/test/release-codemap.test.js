// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deriveMismatches, renderCodemapHtml, sha256 } from '../../core/src/codemap.js';
import { verifyReleaseMap } from '../../../scripts/release/codemap.mjs';

test('release checks reject checkout labels even with a matching HTML hash', t => {
  const root = mkdtempSync(join(tmpdir(), 'rk-map-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'docs', 'codemap');
  mkdirSync(dir, { recursive: true });
  const map = { nodes: [], edges: [], flows: [], boundaries: [] };
  const lock = { generated_at: '2026-01-01T00:00:00.000Z' };
  const { page } = renderCodemapHtml(map, deriveMismatches(map), lock, 'repokeel');
  writeFileSync(join(dir, 'codemap.json'), JSON.stringify(map));
  function save(html) {
    writeFileSync(join(dir, 'codemap.html'), html);
    writeFileSync(join(dir, 'codemap.lock'), JSON.stringify({
      ...lock, codemap: { html_sha256: sha256(html) }
    }));
  }
  save(page);
  verifyReleaseMap(root);
  const reject = () => assert.throws(() => verifyReleaseMap(root),
    { message: 'Unexpected release codemap. Rebuild with the canonical project name.' });
  for (const bad of [page.replace('<title>repokeel', '<title>PRIVATE'),
    page.replace('"repo": "repokeel"', '"repo": "PRIVATE"'), '']) {
    save(bad);
    reject();
  }
  save(page);
  writeFileSync(join(dir, 'codemap.lock'), 'PRIVATE{');
  reject();
});
