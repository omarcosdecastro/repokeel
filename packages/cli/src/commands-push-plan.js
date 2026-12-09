/**
 * Read-only entry point for checking a literal push plan.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { parseArgs } from 'node:util';
import { verifyPushPlan } from '@repokeel/lifecycle';

const USAGE = `Usage: repokeel share push-check --path DIR --remote NAME --expect-url URL
       --expect-commit OID --expect-ref REF [--json] --
       git -C DIR push --no-follow-tags --recurse-submodules=no -- NAME 'OID^{commit}:REF'`;
const OPTIONS = {
  path: { type: 'string' },
  remote: { type: 'string' },
  'expect-url': { type: 'string' },
  'expect-commit': { type: 'string' },
  'expect-ref': { type: 'string' },
  json: { type: 'boolean' }
};
const EXIT_CODES = { match: 0, blocked: 1, inconclusive: 2 };
const BAD_ARGUMENTS = { status: 'blocked', reason: 'invalid-arguments' };

function printVerdict(verdict, json) {
  if (json) {
    console.log(JSON.stringify({ format: 'repokeel-push-plan-v1', ...verdict }));
  } else {
    console.log(`Push plan status = ${verdict.status}\nReason = ${verdict.reason}`);
    if (verdict.planSha256) console.log(`Plan SHA-256 = ${verdict.planSha256}`);
  }
  return EXIT_CODES[verdict.status];
}

export function cmdPushCheck(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log(USAGE);
    return 0;
  }
  const separator = args.indexOf('--');
  const options = separator === -1 ? args : args.slice(0, separator);
  const json = options.includes('--json');
  if (separator === -1 || options.length > 11 || args.length - separator !== 10 ||
      options.some(arg => Buffer.byteLength(arg) > 8192)) {
    return printVerdict(BAD_ARGUMENTS, json);
  }

  let values, tokens;
  try {
    ({ values, tokens } = parseArgs({ args: options, options: OPTIONS, tokens: true }));
  } catch {
    return printVerdict(BAD_ARGUMENTS, json);
  }
  if (new Set(tokens.map(token => token.name)).size !== tokens.length ||
      Object.keys(OPTIONS).some(key => key !== 'json' && !Object.hasOwn(values, key))) {
    return printVerdict(BAD_ARGUMENTS, json);
  }
  let verdict;
  try {
    verdict = verifyPushPlan({
      root: values.path, remote: values.remote, expectUrl: values['expect-url'],
      expectCommit: values['expect-commit'], expectRef: values['expect-ref']
    }, args.slice(separator + 1));
  } catch {
    verdict = { status: 'inconclusive', reason: 'local-check-unavailable' };
  }
  return printVerdict(verdict, values.json);
}
