// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { parseArgs } from 'node:util';
import { readCheckedBytes } from '@repokeel/core';
import { coverageGuidance, readScannerCoverage, repeatedReportNotice } from './security-coverage.js';

export const coverageUsage = 'Usage: repokeel security coverage --file PLAN [--path DIR] [--json]';

export function runScannerCoverage(args) {
  if (args.length === 1 && ['--help', '-h', 'help'].includes(args[0])) {
    console.log(coverageUsage);
    return 0;
  }
  let report;
  try {
    const { values, tokens } = parseArgs({ args, tokens: true, options: {
      file: { type: 'string' }, path: { type: 'string' }, json: { type: 'boolean' }
    } });
    if (!values.file || (values.path !== undefined && !values.path.trim()) ||
        tokens.some(token => token.kind !== 'option') || new Set(tokens.map(token => token.name)).size !== tokens.length) {
      throw new Error();
    }
    report = readScannerCoverage(values.path ?? process.cwd(), values.file, readCheckedBytes);
  } catch {
    const error = 'Invalid scanner coverage input. Expected a readable, supported coverage plan within the selected directory.';
    if (args.includes('--json')) console.log(JSON.stringify({ status: 'invalid', error }));
    else console.error(error + '\n' + coverageUsage);
    return 2;
  }

  if (args.includes('--json')) console.log(JSON.stringify(report, null, 2));
  else {
    console.log('Scanner coverage: ' + report.status);
    for (const { id, state, reason } of report.scanners) console.log(`${id}: ${state} (${reason})`);
    const notice = repeatedReportNotice(report);
    if (notice) console.log(notice);
    console.log(coverageGuidance(report));
  }
  return report.status === 'complete' ? 0 : 1;
}
