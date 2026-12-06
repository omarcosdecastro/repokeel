// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import path from 'node:path';
import { parseArgs } from 'node:util';
import { inspectPqc } from '@repokeel/core';
import { prioritizePqc, formatPriorities } from './pqc-priorities.js';
import { migratePqc } from './pqc-migration.js';

const usage = 'repokeel pqc check [--path DIR] [--json] [--strict]\nrepokeel pqc migrate --file FILE [--path DIR] [--json] [--write --expect-sha256 DIGEST]\nrepokeel pqc prioritize --file ASSESSMENT.json [--path DIR] [--json]';
export async function cmdPqc([command, ...args]) {
  if (['help', '-h', '--help'].includes(command) || args.includes('--help')) {
    console.log(usage);
    return 0;
  }
  try {
    if (!['check', 'migrate', 'prioritize'].includes(command)) throw new Error();
    const options = { path: { type: 'string' }, json: { type: 'boolean' } };
    if (command === 'check') options.strict = { type: 'boolean' };
    else if (command === 'prioritize') options.file = { type: 'string' };
    else Object.assign(options, { file: { type: 'string' }, write: { type: 'boolean' }, 'expect-sha256': { type: 'string' } });
    const { values, tokens } = parseArgs({ args, options, tokens: true });
    if (tokens.some(t => t.kind !== 'option') || new Set(tokens.map(t => t.name)).size !== tokens.length ||
        (values.path !== undefined && (!values.path.trim() || values.path.startsWith('--')))) throw new Error();
    const root = path.resolve(values.path ?? '.');
    if (command === 'prioritize') {
      const result = prioritizePqc(root, values.file);
      console.log(values.json ? JSON.stringify(result, null, 2) : formatPriorities(result));
      return result.status === 'no-input' ? 1 : 0;
    }
    if (command === 'migrate') {
      const digest = values['expect-sha256'];
      if (Boolean(values.write) !== (digest !== undefined) || (values.write && !/^[a-f0-9]{64}$/.test(digest))) throw new Error();
      const result = await migratePqc(root, values.file, digest);
      if (values.json) console.log(JSON.stringify(result, null, 2));
      else {
        console.log(result.status + '  ' + result.file);
        if (result.reason) console.log(result.reason);
        if (result.after) console.log(result.directive, result.before, '->', result.after);
        if (result.status === 'planned') console.log('After checking both peers, apply this preview with --write --expect-sha256 ' + result.sha256);
        if (result.backup) console.log('Original saved to ' + result.backup);
      }
      return result.status === 'manual-review' ? 1 : 0;
    }
    const report = inspectPqc(root);
    if (values.json) console.log(JSON.stringify(report, null, 2));
    else {
      console.log('PQC inventory:', report.status, '| Files scanned:', report.coverage.filesScanned,
        '| Partial coverage:', report.coverage.partial);
      for (const f of report.findings) console.log(JSON.stringify(f.path), f.line, f.kind, f.algorithm, f.classification);
    }
    return values.strict && (report.status === 'review-needed' || report.status === 'inconclusive' ||
      report.status === 'no-signals' || report.coverage.partial) ? 1 : 0;
  } catch (error) {
    let message = 'Check the options and the selected repository input.';
    if (error.message === 'Stale preview.' || error.message === 'Reviewed file changed. Preview the migration again.') {
      message = 'The input changed. Preview it again before applying the migration.';
    } else if (command === 'prioritize') {
      message = 'Expected a readable version 1 assessment with up to 128 distinct aliases and supported fields.';
    }
    if (args.includes('--json')) console.log(JSON.stringify({ status: 'invalid', message }));
    else console.error(message + '\n' + usage);
    return 2;
  }
}
