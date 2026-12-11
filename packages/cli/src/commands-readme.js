/**
 * @fileoverview Dependency-free README check command shared by both CLI entrypoints.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { c } from './colors.js';

const sev = (s) => (s === 'error' ? c.red : s === 'warning' ? c.yellow : c.gray);
const wantJson = (p) => Boolean(p.flags?.json || p.options?.json);

export function parseReadmeArgs(args) {
  if (args.reduce((size, arg) => size + Buffer.byteLength(arg), 0) > 16384) {
    throw new Error('arguments exceed 16384 bytes');
  }
  const parsed = { subcommand: 'check', options: {}, flags: {} };
  const seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const [raw, ...valueParts] = args[i].split('=');
    const key = raw === '-h' ? 'help' : raw.startsWith('--') ? raw.slice(2) : '';
    const valueOption = ['path', 'file', 'lang'].includes(key);
    if (!valueOption && !['help', 'strict', 'json'].includes(key)) {
      throw new Error(`unknown argument: ${args[i]}`);
    }
    if (seen.has(key)) throw new Error(`duplicate option: --${key}`);
    seen.add(key);
    if (!valueOption) {
      if (valueParts.length) throw new Error(`--${key} does not take a value`);
      parsed.flags[key] = true;
      continue;
    }
    const value = valueParts.length ? valueParts.join('=') : args[++i];
    if (value === undefined || value.startsWith('--') || value === '-h') {
      throw new Error(`--${key} requires a value`);
    }
    const limit = key === 'lang' ? 64 : 4096;
    if (!value.trim() || value.includes('\0') || Buffer.byteLength(value) > limit) {
      throw new Error(`--${key} requires a nonblank value of at most ${limit} bytes without NUL characters`);
    }
    if (key === 'lang' && !/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(value)) {
      throw new Error('--lang requires a language code such as en or pt-BR');
    }
    parsed.options[key] = value;
  }
  return parsed;
}

export function runReadmeCheck(parsed, targetDir, { readReadmeText, lintReadme, standalone = false }) {
  if (parsed.subcommand !== 'check') {
    console.log('Usage: repokeel readme check [--file README.md] [--lang en|pt|...] [--strict] [--json]');
    return parsed.subcommand ? 2 : 0;
  }
  const file = parsed.options.file || 'README.md';
  let md;
  try { md = readReadmeText(targetDir, file, standalone); } catch (err) {
    const error = `cannot read ${file}: ${err.code || err.message}`;
    if (wantJson(parsed)) {
      const report = JSON.stringify({ file, error });
      if (standalone) console.log(report);
      else console.error(report);
    } else console.error(`${c.red}repokeel readme check: ${error}${c.reset}`);
    return 2;
  }
  const { findings, metrics, suggestions = [] } = lintReadme(md, { rootDir: targetDir, lang: parsed.options.lang, file });
  if (wantJson(parsed)) {
    console.log(JSON.stringify({ file, metrics, findings, suggestions }, null, 2));
  } else {
    console.log(`\n${c.cyan}${c.bold}RepoKeel README Check${c.reset} ${file}`);
    const m = metrics;
    const ease = m.fleschReadingEase == null ? '' : `, reading ease ${m.fleschReadingEase}`;
    console.log(`  ${c.gray}${m.words} words, ${m.sentences} sentences, ${m.avgSentenceWords} words per sentence, longest paragraph ${m.longestParagraphWords} words${ease}${c.reset}`);
    for (const f of findings) console.log(`  ${sev(f.severity)}${f.severity.toUpperCase()}${c.reset} ${f.id}: ${f.message} (${f.evidencePath || file})\n    ${c.gray}fix: ${f.fixHint}${c.reset}`);
    if (!findings.length) console.log(`  ${c.green}No findings${c.reset}`);
    if (suggestions.length) {
      console.log(`  ${c.cyan}Suggestions${c.reset} (advisory)`);
      for (const item of suggestions) {
        console.log(`  ${item.id}: ${item.message} (${item.evidencePath || file})\n    ${c.gray}${item.fixHint}${c.reset}`);
      }
    }
    console.log('');
  }
  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.filter((f) => f.severity === 'warning').length;
  return errors > 0 || (parsed.flags.strict && warnings > 0) ? 1 : 0;
}
