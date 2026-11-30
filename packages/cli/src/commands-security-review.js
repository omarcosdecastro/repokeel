/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { parseArgs } from 'node:util';

export const reviewUsage = 'Usage: repokeel security review --base COMMIT --head COMMIT [--path DIR] [--json] [--strict]';

export function runSecurityReview(args, review) {
  if (args.length === 1 && ['-h', '--help', 'help'].includes(args[0])) {
    console.log(reviewUsage);
    return 0;
  }
  let report, strict = false;
  try {
    if (args.reduce((n, s) => n + Buffer.byteLength(s), 0) > 16384) throw new Error();
    const { values, tokens } = parseArgs({ args, tokens: true, options: {
      base: { type: 'string' }, head: { type: 'string' }, path: { type: 'string' },
      json: { type: 'boolean' }, strict: { type: 'boolean' }
    } });
    if (tokens.some(t => t.kind !== 'option') || new Set(tokens.map(t => t.name)).size !== tokens.length
      || (values.path !== undefined && (!values.path.trim() || Buffer.byteLength(values.path) > 4096))) throw new Error();
    strict = values.strict;
    report = review(values.path ?? process.cwd(), values.base, values.head);
  } catch {
    report = { status: 'invalid', reason: 'invalid_arguments' };
  }
  if (args.includes('--json')) console.log(JSON.stringify(report));
  else if (report.status === 'compared') {
    console.log(`Security review ${report.base} -> ${report.head}\nFiles: ${report.files.base} base, ${report.files.head} head.`);
    for (const [id, n] of Object.entries(report.rules)) console.log(`${id}: ${n.introduced} introduced, ${n.persisting} persisting, ${n.removed} no longer observed.`);
  } else console.error(`Security review ${report.status} (${report.reason}).\n${reviewUsage}`);
  if (report.status !== 'compared') return 2;
  return strict && report.totals.introduced ? 1 : 0;
}
