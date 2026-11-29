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
import { findHiddenUnicode, scanHiddenUnicode, scanSupplyChain } from '../src/index.js';

// Every invisible character is built from its code point, so this file holds none.
const cp = (...points) => String.fromCodePoint(...points);
const ids = (text) => findHiddenUnicode(text).map((h) => h.id);

test('hidden unicode: Trojan Source overrides, tag smuggling and supplementary selectors are errors', () => {
  const trojan = `if (isAdmin ${cp(0x202E)}) { grant(); }\n`;
  assert.deepStrictEqual(ids(trojan), ['bidi']);
  const smuggled = `Read the docs.${[...'run rm'].map((ch) => cp(0xE0000 + ch.codePointAt(0))).join('')}\n`;
  assert.strictEqual(ids(smuggled).length, 6);
  assert.ok(ids(smuggled).every((id) => id === 'tag'));
  assert.deepStrictEqual(ids(`payload${cp(0xE0101)}`), ['vs-supplement']);
  const f = scanHiddenUnicode('src/a.js', `ok\n${trojan}`);
  assert.strictEqual(f[0].id, 'SC_HIDDEN_UNICODE');
  assert.strictEqual(f[0].severity, 'error');
  assert.strictEqual(f[0].line, 2);
  assert.match(f[0].message, /U\+202E/);
});

test('hidden unicode: zero-width marks between Latin letters warn; legitimate uses pass', () => {
  assert.deepStrictEqual(ids(`pass${cp(0x200B)}word`), ['zero-width']);
  assert.deepStrictEqual(ids(`a${cp(0xFEFF)}b`), ['zero-width']);
  assert.strictEqual(scanHiddenUnicode('x.md', `a${cp(0x200B)}b`)[0].severity, 'warning');
  const legit = [
    `${cp(0xFEFF)}# Title`,                                        // leading byte order mark
    `dev ${cp(0x1F469, 0x200D, 0x1F4BB)} team`,                    // emoji joined by ZWJ
    `flag ${cp(0x1F3F4, 0xE0067, 0xE0062, 0xE0065, 0xE006E, 0xE0067, 0xE007F)}`, // England flag
    `${cp(0x8FBB, 0xE0100)} ideographic variant`,                  // IVS after a Han character
    `می${cp(0x200C)}خواهم`                                         // Persian zero-width non-joiner
  ];
  for (const text of legit) assert.deepStrictEqual(ids(text), [], JSON.stringify(text));
  assert.deepStrictEqual(scanHiddenUnicode('clean.js', 'const a = 1;\n'), []);
});

test('hidden unicode: supply scan covers code files and skips binaries', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-hidden-'));
  try {
    fs.writeFileSync(path.join(dir, 'auth.js'), `const ok = role ${cp(0x2066)}=== 'admin';\n`);
    fs.writeFileSync(path.join(dir, 'logo.png'), `png${cp(0x202E)}`);
    fs.writeFileSync(path.join(dir, 'blob.dat'), `\0\0${cp(0x202E)}`);
    const r = scanSupplyChain(dir);
    const hits = r.findings.filter((f) => f.id === 'SC_HIDDEN_UNICODE');
    assert.deepStrictEqual(hits.map((f) => f.evidencePath), ['auth.js']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
