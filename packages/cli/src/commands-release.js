/**
 * CLI Command: repokeel release check
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Read-only release hygiene: version vs CHANGELOG.md, migration notes on major bumps, missing tags,
 * pending changesets. Exit 0 clean (or warnings without --strict), 1 errors, 2 usage error.
 */

import { checkRelease, collectReleaseEvidence } from '@repokeel/lifecycle';
import { c } from './colors.js';

const STAGES = new Set(['seed', 'public', 'community', 'governed']);

export function cmdRelease(parsed, targetDir) {
  if (parsed.subcommand !== 'check') {
    console.log('Usage: repokeel release check [--stage seed|public|community|governed] [--strict] [--json]');
    return parsed.subcommand ? 2 : 0;
  }
  const stage = parsed.options?.stage || 'public';
  if (!STAGES.has(stage)) {
    console.error(`${c.red}repokeel release check: unknown stage ${stage}${c.reset}`);
    return 2;
  }
  const evidence = collectReleaseEvidence(targetDir, stage);
  const findings = checkRelease(evidence);
  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.filter((f) => f.severity === 'warning').length;
  const strict = Boolean(parsed.flags?.strict || parsed.options?.strict);
  if (parsed.flags?.json || parsed.options?.json) {
    console.log(JSON.stringify({
      manifests: evidence.manifests.map(({ changelog, ...m }) => m),
      changesets: evidence.changesets.length,
      tags: evidence.tags === null ? null : evidence.tags.length,
      findings
    }, null, 2));
  } else {
    console.log(`\n${c.cyan}${c.bold}RepoKeel Release Check${c.reset} (stage ${stage})`);
    for (const m of evidence.manifests) {
      console.log(`  ${m.private ? c.gray + 'private ' : ''}${m.name || m.path}@${m.version || '?'}${c.reset}  changelog: ${m.changelogPath || 'none'}`);
    }
    for (const f of findings) {
      const color = f.severity === 'error' ? c.red : f.severity === 'warning' ? c.yellow : c.gray;
      console.log(`  ${color}${f.severity.toUpperCase()}${c.reset} ${f.id}: ${f.message}`);
    }
    if (findings.length === 0) console.log(`  ${c.green}clean${c.reset}`);
    console.log('');
  }
  return errors > 0 || (strict && warnings > 0) ? 1 : 0;
}
