/**
 * @fileoverview Invisible characters in files you are about to share. Bidirectional overrides make
 * code display one way and run another (Trojan Source, CVE-2021-42574). Unicode tag characters and
 * the supplementary variation selectors can carry text an AI agent reads but a reviewer cannot see.
 * The character classes are built from code points, so this file holds none of them itself.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

const cls = (id, severity, label, ranges) => ({ id, severity, label, ranges });
export const HIDDEN_CLASSES = [
  cls('bidi', 'error', 'bidirectional override', [[0x202A, 0x202E], [0x2066, 0x2069]]),
  cls('tag', 'error', 'Unicode tag character', [[0xE0000, 0xE007F]]),
  cls('vs-supplement', 'error', 'supplementary variation selector', [[0xE0100, 0xE01EF]]),
  cls('zero-width', 'warning', 'zero-width or direction mark', [[0x200B, 0x200F], [0x2060, 0x2064], [0xFEFF, 0xFEFF], [0x180E, 0x180E]]),
  cls('hangul-filler', 'warning', 'Hangul filler', [[0x115F, 0x1160], [0x3164, 0x3164], [0xFFA0, 0xFFA0]])
];

const PICTO = /\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Emoji_Component}/u;
const NON_LATIN_LETTER = /(?=\p{L})[^\p{Script=Latin}]/u;
const HAN = /\p{Script=Han}/u;
const HANGUL = /\p{Script=Hangul}/u;
const BLACK_FLAG = 0x1F3F4;

function classify(cp) {
  for (const c of HIDDEN_CLASSES) {
    for (const [a, b] of c.ranges) if (cp >= a && cp <= b) return c;
  }
  return null;
}

/**
 * Finds invisible characters, skipping the legitimate uses: a leading byte order mark, joiners
 * inside emoji or non-Latin scripts, subdivision-flag tag sequences, and ideographic variation
 * selectors after a Han character.
 * @param {string} text
 * @returns {Array<{id: string, severity: string, label: string, line: number, codePoint: string}>}
 */
export function findHiddenUnicode(text) {
  const chars = Array.from(String(text || ''));
  const hits = [];
  let line = 1;
  let flagRun = false;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === '\n') { line++; flagRun = false; continue; }
    const cp = ch.codePointAt(0);
    if (cp === BLACK_FLAG) { flagRun = true; continue; }
    const c = classify(cp);
    if (!c) { flagRun = false; continue; }
    const prev = chars[i - 1] || '';
    const next = chars[i + 1] || '';
    if (c.id === 'tag' && flagRun) continue;
    if (cp === 0xFEFF && i === 0) continue;
    if ((cp === 0x200C || cp === 0x200D) && (PICTO.test(prev) || PICTO.test(next) || NON_LATIN_LETTER.test(prev))) continue;
    if ((cp === 0x200E || cp === 0x200F) && (NON_LATIN_LETTER.test(prev) || NON_LATIN_LETTER.test(next))) continue;
    if (c.id === 'vs-supplement' && HAN.test(prev)) continue;
    if (c.id === 'hangul-filler' && (HANGUL.test(prev) || HANGUL.test(next))) continue;
    hits.push({ id: c.id, severity: c.severity, label: c.label, line, codePoint: `U+${cp.toString(16).toUpperCase().padStart(4, '0')}` });
  }
  return hits;
}

/**
 * One finding per file, error when any hit is an error class.
 * @param {string} rel
 * @param {string} text
 * @returns {object[]}
 */
export function scanHiddenUnicode(rel, text) {
  const hits = findHiddenUnicode(text);
  if (!hits.length) return [];
  const severity = hits.some((h) => h.severity === 'error') ? 'error' : 'warning';
  const labels = [...new Set(hits.map((h) => h.label))].join(', ');
  return [{
    id: 'SC_HIDDEN_UNICODE', layer: 'lifecycle', severity, title: 'Invisible characters',
    message: `${hits.length} invisible character(s) (${labels}); first ${hits[0].codePoint} at line ${hits[0].line}. Readers and reviewers cannot see them; compilers and AI agents can.`,
    fixHint: 'Delete them (an editor with "render control characters" on shows where). Keep one only when the language needs it, such as a joiner in Persian text.',
    evidencePath: rel, line: hits[0].line, autoFixable: false
  }];
}
