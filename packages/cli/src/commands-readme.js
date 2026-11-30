/**
 * @fileoverview Dependency-free README check command shared by both CLI entrypoints.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { c } from './colors.js';

const sev = (s) => (s === 'error' ? c.red : s === 'warning' ? c.yellow : c.gray);
const wantJson = (p) => Boolean(p.flags?.json || p.options?.json);

export function runReadmeCheck(parsed, targetDir, { readReadmeText, lintReadme, standalone = false }) {
  if (parsed.subcommand !== 'check') {
    console.log('Usage: repokeel readme check [--file README.md] [--lang en|pt|...] [--strict] [--json]');
    return parsed.subcommand ? 2 : 0;
  }
  const file = parsed.options.file || 'README.md';
  let md;
  try { md = readReadmeText(targetDir, file, standalone); } catch (err) {
    const error = `cannot read ${file}: ${err.code || err.message}`;
    if (standalone && wantJson(parsed)) console.log(JSON.stringify({ file, error }));
    else console.error(`${c.red}repokeel readme check: ${error}${c.reset}`);
    return 2;
  }
  const { findings, metrics } = lintReadme(md, { rootDir: targetDir, lang: parsed.options.lang, file });
  if (wantJson(parsed)) {
    console.log(JSON.stringify({ file, metrics, findings }, null, 2));
  } else {
    console.log(`\n${c.cyan}${c.bold}RepoKeel README Check${c.reset} ${file}`);
    const m = metrics;
    const ease = m.fleschReadingEase == null ? '' : `, reading ease ${m.fleschReadingEase}`;
    console.log(`  ${c.gray}${m.words} words, ${m.sentences} sentences, ${m.avgSentenceWords} words per sentence, longest paragraph ${m.longestParagraphWords} words${ease}${c.reset}`);
    for (const f of findings) console.log(`  ${sev(f.severity)}${f.severity.toUpperCase()}${c.reset} ${f.id}: ${f.message} (${f.evidencePath || file})\n    ${c.gray}fix: ${f.fixHint}${c.reset}`);
    if (!findings.length) console.log(`  ${c.green}No findings${c.reset}`);
    console.log('');
  }
  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.filter((f) => f.severity === 'warning').length;
  return errors > 0 || (parsed.flags.strict && warnings > 0) ? 1 : 0;
}
