/**
 * @fileoverview Shared finding report for the read-only check commands: text or --json output,
 * exit 1 on errors (or on warnings with --strict).
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { c } from './colors.js';

const sev = (s) => (s === 'error' ? c.red : s === 'warning' ? c.yellow : c.gray);
const wantJson = (p) => Boolean(p.flags?.json || p.options?.json);

function linkTrail(lines) {
  if (!lines) return '';
  const shown = lines.length <= 8 ? lines : [...lines.slice(0, 3), '…', ...lines.slice(-3)];
  return ` (link lines ${shown.join(' → ')})`;
}

export function report(parsed, title, findings, extra = {}, summary = '') {
  if (wantJson(parsed)) {
    console.log(JSON.stringify({ ...extra, findings }, null, 2));
  } else {
    console.log(`\n${c.cyan}${c.bold}RepoKeel ${title}${c.reset}`);
    if (summary) console.log(`  ${summary}`);
    for (const f of findings) {
      const where = f.evidencePath ? `${f.evidencePath}${f.line ? `:${f.line}` : ''} ` : '';
      console.log(`  ${sev(f.severity)}${f.severity.toUpperCase()}${c.reset} ${f.id} ${c.gray}${where}${c.reset}${f.message}${linkTrail(f.linkLines)}\n    ${c.gray}fix: ${f.fixHint}${c.reset}`);
    }
    if (!findings.length) console.log(`  ${c.green}clean${c.reset}`);
    console.log('');
  }
  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.filter((f) => f.severity === 'warning').length;
  return errors > 0 || (parsed.flags.strict && warnings > 0) ? 1 : 0;
}
