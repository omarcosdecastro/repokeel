// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { publishPrArtifact } from './pr-artifact.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { contains, assertAuditComplete, setAuditRoot, refuse } from './checkout.mjs';
import { commandFile } from './command-file.mjs';
import { closeGitView, setGitRoot } from './codemap-git.mjs';

const credit = '[RepoKeel](https://github.com/omarcosdecastro/repokeel) by Marcos de Castro';
const packages = new URL('../packages/', import.meta.url).href;
const modules = new Map([
  ['@repokeel/governance', packages + 'governance/src/index.js'],
  ['node:fs', new URL('./fs-sync.mjs', import.meta.url).href],
  ['node:fs/promises', new URL('./fs-async.mjs', import.meta.url).href],
  ['node:child_process', new URL('./codemap-git.mjs', import.meta.url).href]
]);

function render(findings, score, mode, stage) {
  if (!Number.isInteger(score) || score < 0 || score > 100) throw new Error();
  const counts = { error: 0, warning: 0, info: 0 };
  const byRule = new Map();
  for (const { severity, id } of findings) {
    if (!Object.hasOwn(counts, severity) || !/^[A-Z][A-Z0-9_]{0,79}$/.test(id)) throw new Error();
    counts[severity]++;
    // Core owns rule IDs. Titles and evidence may include private checkout text.
    const key = severity + ' | `' + id + '`';
    byRule.set(key, (byRule.get(key) || 0) + 1);
  }
  const metrics = { score, errors: counts.error, warnings: counts.warning, infos: counts.info };
  const summary = [
    '## RepoKeel repository audit', '',
    `Stage: **${stage}** · Mode: **${mode}** · Score: **${score}/100**`, '',
    `Errors: **${counts.error}** · Warnings: **${counts.warning}** · Informational: **${counts.info}**`, ''
  ];
  if (byRule.size) {
    const order = { error: 0, warning: 1, info: 2 };
    const sorted = [...byRule].sort(([a], [b]) =>
      order[a.split(' ')[0]] - order[b.split(' ')[0]] || a.localeCompare(b));
    summary.push('| Severity | Rule | Count |', '| --- | --- | ---: |');
    for (const [key, count] of sorted.slice(0, 30)) summary.push(`| ${key} | ${count} |`);
    if (sorted.length > 30) summary.push('', `${sorted.length - 30} additional rules omitted.`);
    summary.push('');
  }
  summary.push(`Audited with ${credit}.`, '');
  return { metrics, summary: summary.join('\n') };
}

async function scannerCoverage(input, workspace) {
  const runnerTemp = process.env.RUNNER_TEMP;
  if (!runnerTemp || !path.isAbsolute(runnerTemp)) throw new Error();
  const root = fs.realpathSync.native(runnerTemp);
  if (contains(workspace, root) || contains(root, workspace) || !fs.statSync(root).isDirectory()) throw new Error();
  setAuditRoot(root);
  const { readCheckedBytes } = await import('../packages/core/src/readme-file.js');
  const { coverageGuidance, readScannerCoverage, repeatedReportNotice } = await import('../packages/cli/src/security-coverage.js');
  const coverage = readScannerCoverage(root, input, readCheckedBytes);
  return { ...coverage, notice: repeatedReportNotice(coverage), guidance: coverageGuidance(coverage) };
}

function coverageMarkdown({ status, scanners, notice, guidance }) {
  return [
    '', '## RepoKeel scanner coverage', '',
    `Status: **${status}**`, '',
    '| Scanner | State | Reason |', '| --- | --- | --- |',
    ...scanners.map(({ id, state, reason }) => `| \`${id}\` | ${state} | ${reason} |`), '',
    ...(notice ? [notice, ''] : []),
    guidance, ''
  ].join('\n');
}

let failure = 'Invalid audit input. Check mode, stage and workspace-relative path.';
let output, summary;
try {
  const publish = process.env['INPUT_PUBLISH-PR-ARTIFACT'] ?? 'false';
  if (!['true', 'false'].includes(publish)) throw new Error();
  const mode = process.env.INPUT_MODE ?? 'report';
  const stage = process.env.INPUT_STAGE ?? 'public';
  const input = process.env.INPUT_PATH ?? '.';
  if (!['report', 'enforce'].includes(mode) || !['seed', 'public', 'community', 'governed'].includes(stage)) throw new Error();
  if (input.length > 4096 || !input.trim() || /[\x00-\x1f\x7f]/.test(input) || /^[A-Za-z]:/.test(input) ||
      path.win32.isAbsolute(input) || input.split(/[\\/]/).includes('..')) throw new Error();
  if (!process.env.GITHUB_WORKSPACE || !path.isAbsolute(process.env.GITHUB_WORKSPACE)) throw new Error();
  const workspace = fs.realpathSync.native(process.env.GITHUB_WORKSPACE);
  const target = fs.realpathSync.native(path.resolve(workspace, input));
  if (!contains(workspace, target) || !fs.statSync(target).isDirectory()) throw new Error();
  setAuditRoot(target);
  setGitRoot(workspace, target);

  failure = 'Runner output or job-summary file is unavailable.';
  const outputPath = fs.realpathSync.native(process.env.GITHUB_OUTPUT);
  const summaryPath = fs.realpathSync.native(process.env.GITHUB_STEP_SUMMARY);
  if (outputPath === summaryPath) throw new Error();
  output = commandFile('GITHUB_OUTPUT', workspace);
  summary = commandFile('GITHUB_STEP_SUMMARY', workspace);

  failure = 'Audit could not complete. Check that repository evidence uses readable, bounded files inside the audit directory and a standard Git checkout.';
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL?.startsWith(packages)) {
        if (modules.has(specifier)) return { url: modules.get(specifier), shortCircuit: true };
        if (!['node:path', 'node:crypto'].includes(specifier)) {
          if (!specifier.startsWith('./') || !new URL(specifier, context.parentURL).href.startsWith(packages)) throw new Error();
        }
      }
      return nextResolve(specifier, context);
    }
  });
  const { detectProject } = await import('../packages/core/src/detector.js');
  const { auditRepository } = await import('../packages/core/src/auditor.js');
  const { scoreRepository } = await import('../packages/core/src/scorer.js');
  const evidence = await detectProject(target, { onUncheckedLink: refuse });
  const findings = auditRepository(evidence, stage);
  assertAuditComplete();
  const { metrics, summary: markdown } = render(findings, scoreRepository(findings, stage).totalScore, mode, stage);
  const { status, coverage: pqcCoverage } = evidence.pqc;
  if (!['no-signals', 'review-needed', 'signals-found', 'inconclusive'].includes(status) ||
      !Number.isSafeInteger(pqcCoverage.filesScanned)) throw new Error();
  const pqcSummary = `\nPQC inventory: **${status}** · Files inspected: ${pqcCoverage.filesScanned} · Coverage: ${pqcCoverage.partial ? 'partial' : 'bounded static scan'}.\n`;
  let coverage;
  const plan = process.env['INPUT_SCANNER-COVERAGE'];
  if (plan) {
    failure = 'Invalid scanner coverage input. Expected a readable, supported coverage plan within RUNNER_TEMP.';
    coverage = await scannerCoverage(plan, workspace);
  }

  failure = 'Could not record the audit result in the runner.';
  fs.writeFileSync(summary, markdown + pqcSummary + (coverage ? coverageMarkdown(coverage) : ''));
  const entries = { ...metrics };
  if (coverage) entries['scanner-coverage-status'] = coverage.status;
  fs.writeFileSync(output, Object.entries(entries).map(([key, value]) => key + '=' + value + '\n').join(''));
  console.log(`RepoKeel score ${metrics.score}/100, ${metrics.errors} errors, ${metrics.warnings} warnings, ${metrics.infos} informational.`);
  if (mode === 'enforce' && (metrics.errors || metrics.warnings || coverage?.status === 'incomplete')) process.exitCode = 1;
  else if (publish === 'true') {
    failure = 'PR artifact publication or verification failed.';
    const status = await publishPrArtifact({ cwd: workspace });
    fs.writeFileSync(output, 'pr-artifact-status=' + status + '\n');
  }
} catch {
  console.error('RepoKeel: ' + failure);
  process.exitCode = 2;
} finally {
  try {
    if (output !== undefined) fs.closeSync(output);
    if (summary !== undefined) fs.closeSync(summary);
    closeGitView();
  } catch {
    console.error('RepoKeel: Could not close runner files or remove temporary Git metadata.');
    process.exitCode = 2;
  }
}
