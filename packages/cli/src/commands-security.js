/**
 * @fileoverview Route offline security commands.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { readCheckedBytes } from '@repokeel/core';
import { reviewCommits } from '@repokeel/lifecycle';
import { coverageUsage, runScannerCoverage } from './commands-security-coverage.js';
import { reviewUsage, runSecurityReview } from './commands-security-review.js';
import { triageUsage, runSecurityTriage } from './commands-security-triage.js';
import { codeqlCandidate, matchesReviewedBaseline } from './codeql-baseline.js';
import { summarizeSarif } from './security-sarif.js';

const usage = 'Usage: repokeel security summarize --file REPORT [--path DIR] [--baseline FILE | --candidate-digests] [--json]';
const limit = 8 * 1024 * 1024;
const exit = { reported: 0, partial: 1, invalid: 2 };

function options(args) {
  const { values, tokens } = parseArgs({ args, tokens: true, options: {
    file: { type: 'string' }, path: { type: 'string' }, json: { type: 'boolean' },
    baseline: { type: 'string' }, 'candidate-digests': { type: 'boolean' }
  } });
  if (!values.file?.trim() || (values.path !== undefined && !values.path.trim()) ||
      (values.baseline !== undefined && (!values.baseline.trim() || values['candidate-digests'])) ||
      tokens.some(token => token.kind !== 'option') || new Set(tokens.map(t => t.name)).size !== tokens.length) {
    throw new Error('Invalid arguments.');
  }
  return values;
}

function formatted(report) {
  const { runs, invocations, conversions, results } = report;
  const { error, warning, note, none, omitted } = results.explicitLevels;
  return [
    `SARIF 2.1.0 • ${report.status} • Local analysis: NOT_RUN`,
    `Runs: ${runs.total} (${runs.state}). Result lists: ${runs.emptyResults} empty, ${runs.missingResults} missing, ${runs.nullResults} null.`,
    `Invocations: ${invocations.successful} successful, ${invocations.failed} failed, ${invocations.unspecified} unspecified. Runs without invocations: ${runs.withoutInvocations}.`,
    `Notifications: ${invocations.errorNotifications} errors, ${invocations.notificationsWithoutExplicitLevel} without an explicit level.`,
    `Conversions: ${conversions.total} declared, ${conversions.withoutInvocation} without invocation. Executions: ${conversions.successful} successful, ${conversions.failed} failed, ${conversions.unspecified} unspecified.`,
    `Converter notifications: ${conversions.errorNotifications} errors, ${conversions.notificationsWithoutExplicitLevel} without an explicit level.`,
    `Result records: ${results.total}. Kind fail: ${results.kinds.fail}. With suppression records: ${results.withSuppressionRecords}. Baseline absent: ${results.baselineAbsent}.`,
    `Explicit levels: ${error} error, ${warning} warning, ${note} note, ${none} none, ${omitted} omitted.`,
    `Input SHA-256: ${report.inputSha256}`
  ].join('\n');
}

function invalid(json, error) {
  if (json) console.log(JSON.stringify({ status: 'invalid', error }));
  else console.error(error);
  return exit.invalid;
}

export function cmdSecurity(args) {
  if (args[0] === 'triage') return runSecurityTriage(args.slice(1));
  if (args[0] === 'coverage') return runScannerCoverage(args.slice(1));
  if (args[0] === 'review') return runSecurityReview(args.slice(1), reviewCommits);
  if (['--help', '-h', 'help'].includes(args.at(-1)) &&
      (args.length === 1 || (args.length === 2 && args[0] === 'summarize'))) {
    console.log(args.length === 1 ? [usage, reviewUsage, coverageUsage, triageUsage].join('\n') : usage);
    return 0;
  }
  const json = args.includes('--json');
  let values;
  try {
    if (args[0] !== 'summarize') return invalid(json, usage);
    values = options(args.slice(1));
  } catch {
    return invalid(json, usage);
  }
  let bytes;
  try {
    bytes = readCheckedBytes(values.path ?? process.cwd(), values.file, limit, true);
  } catch {
    return invalid(json, 'Expected a readable regular report within the selected directory, up to 8 MiB.');
  }
  let report, log;
  try {
    log = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    report = summarizeSarif(log);
  } catch {
    return invalid(json, 'Expected a supported inline SARIF 2.1.0 report in UTF-8 JSON.');
  }
  report.inputSha256 = createHash('sha256').update(bytes).digest('hex');
  if (values.baseline !== undefined || values['candidate-digests']) {
    let candidate;
    try {
      candidate = codeqlCandidate(log, report);
    } catch {
      return invalid(json, 'Expected one complete, supported CodeQL JavaScript/TypeScript run.');
    }
    if (values['candidate-digests']) {
      console.log(JSON.stringify(candidate, null, 2));
      return 0;
    }
    try {
      const data = readCheckedBytes(values.path ?? process.cwd(), values.baseline, limit, true);
      const reviewed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
      report.baseline = matchesReviewedBaseline(candidate, reviewed) ? 'match' : 'mismatch';
    } catch {
      return invalid(json, 'Expected a readable, supported reviewed baseline within the selected directory, up to 8 MiB.');
    }
  }
  const human = () => formatted(report) + (report.baseline ? '\nReviewed baseline: ' + report.baseline : '');
  console.log(json ? JSON.stringify(report, null, 2) : human());
  if (report.baseline === 'mismatch') return 1;
  return exit[report.status];
}
