/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Ratchet: every hand-written package source, test and manifest carries the two-line
 * attribution the hub linter reads. Fixtures model user repositories and stay exempt.
 */
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packagesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const AUTHOR = /^\s*(?:[#;/*-]+\s*)?author\s*:\s*Marcos de Castro\s*$/im;
const HANDLE = /^\s*(?:[#;/*-]+\s*)?X\/Twitter\s*:\s*@oMarcosdeCastro\s*$/im;

function ownedFiles() {
  const files = [];
  for (const pkg of fs.readdirSync(packagesDir)) {
    const root = path.join(packagesDir, pkg);
    if (!fs.statSync(root).isDirectory()) continue;
    if (fs.existsSync(path.join(root, 'package.json'))) files.push(path.join(root, 'package.json'));
    for (const sub of ['src', 'test']) {
      const dir = path.join(root, sub);
      if (!fs.existsSync(dir)) continue;
      for (const name of fs.readdirSync(dir)) {
        if (name.endsWith('.js')) files.push(path.join(dir, name));
      }
    }
  }
  return files;
}

test('every package source, test and manifest has two-line attribution', () => {
  const files = ownedFiles();
  assert.ok(files.length > 50, `expected the package tree, found ${files.length} files`);
  const missing = files.filter((file) => {
    const text = fs.readFileSync(file, 'utf8');
    if (file.endsWith('.json')) {
      const data = JSON.parse(text);
      return data.author !== 'Marcos de Castro' || data.x_twitter !== '@oMarcosdeCastro';
    }
    const head = text.split('\n').slice(0, 80).join('\n');
    return !AUTHOR.test(head) || !HANDLE.test(head);
  });
  assert.deepStrictEqual(missing.map((file) => path.relative(packagesDir, file)), []);
});
