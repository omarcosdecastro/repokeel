// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { commandFile } from '../action/command-file.mjs';

const auditor = fileURLToPath(new URL('../bin/security-review.mjs', import.meta.url));
const fields = ['introduced', 'persisting', 'removed'];
const { INPUT_BASE: base, INPUT_HEAD: head, INPUT_STRICT: strict = 'false', GITHUB_WORKSPACE: root } = process.env;
const fullSha = value => typeof value === 'string' && value.length === 40 && /^[0-9a-f]+$/.test(value);

let failure = 'Supply full lowercase base and head commit SHAs and true or false for strict.';
let output, summary;
try {
  if (!fullSha(base) || !fullSha(head) || !['true', 'false'].includes(strict)) throw new Error();
  failure = 'The checkout or runner command files are unavailable.';
  if (!root || !path.isAbsolute(root)) throw new Error();
  const workspace = fs.realpathSync.native(root);
  if (fs.realpathSync.native(process.env.GITHUB_OUTPUT) === fs.realpathSync.native(process.env.GITHUB_STEP_SUMMARY)) throw new Error();
  output = commandFile('GITHUB_OUTPUT', workspace);
  summary = commandFile('GITHUB_STEP_SUMMARY', workspace);

  failure = 'Comparison incomplete. Check that both event commits are present and all workflow files are supported.';
  const args = [auditor, '--path', workspace, '--base', base, '--head', head, '--json'];
  if (strict === 'true') args.push('--strict');
  const result = spawnSync(process.execPath, args, {
    cwd: path.dirname(auditor), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMPDIR: process.env.TMPDIR },
    timeout: 120000, maxBuffer: 1024 * 1024
  });
  if (result.error || ![0, 1].includes(result.status)) throw new Error();
  const report = JSON.parse(result.stdout);
  if (report.status !== 'compared' || report.base !== base || report.head !== head) throw new Error();
  if (!fields.every(key => Number.isSafeInteger(report.totals?.[key]) && report.totals[key] >= 0)) throw new Error();
  const { introduced, persisting, removed } = report.totals;
  if (result.status !== Number(strict === 'true' && introduced > 0)) throw new Error();

  failure = 'Could not record the comparison in the runner.';
  const counts = `Introduced: ${introduced}. Persisting: ${persisting}. Removed: ${removed}.`;
  fs.writeFileSync(summary, `## RepoKeel workflow security review\n\n${counts}\n`);
  fs.writeFileSync(output, fields.map(key => `${key}=${report.totals[key]}\n`).join(''));
  console.log(counts);
  process.exitCode = result.status;
} catch {
  console.error('RepoKeel: ' + failure);
  process.exitCode = 2;
} finally {
  if (output !== undefined) fs.closeSync(output);
  if (summary !== undefined) fs.closeSync(summary);
}
