// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { parseArgs } from 'node:util';
import { readCheckedBytes } from '@repokeel/core';

export const triageUsage = 'Usage: repokeel security triage --file RECORD [--path DIR] [--json]';

const priorRecords = {
  unknown: 'unknown', similar: 'duplicate-risk', 'same-open': 'duplicate',
  different: 'distinct', 'verified-return': 'regression'
};
const fields = {
  version: [1],
  scope: ['in-scope', 'out-of-scope', 'unknown', 'conflict'],
  evidence: ['reproduced', 'independent', 'inconclusive', 'refuted'],
  impact: ['demonstrated', 'none', 'unknown'],
  history: Object.keys(priorRecords)
};

function readRecord(args) {
  const { values, tokens } = parseArgs({ args, tokens: true, options: {
    file: { type: 'string' }, path: { type: 'string' }, json: { type: 'boolean' }
  } });
  if (!values.file?.trim() || (values.path !== undefined && !values.path.trim()) ||
      tokens.some(t => t.kind !== 'option') || new Set(tokens.map(t => t.name)).size !== tokens.length) {
    throw new Error('Invalid arguments');
  }
  const bytes = readCheckedBytes(values.path ?? process.cwd(), values.file, 16 * 1024, true);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const record = JSON.parse(text);
  // JSON.parse collapses duplicate keys. Only member separators can contain a colon in this schema.
  const keys = Object.keys(fields);
  if (!record || Object.keys(record).length !== keys.length || text.split(':').length !== keys.length + 1 ||
      keys.some(key => !Object.hasOwn(record, key) || !fields[key].includes(record[key]))) {
    throw new Error('Invalid record');
  }
  return record;
}

function assess({ evidence, impact }) {
  if (evidence === 'inconclusive') return 'inconclusive';
  if (evidence === 'refuted') return impact === 'demonstrated' ? 'inconclusive' : 'refuted';
  if (impact === 'none') return 'informational';
  if (impact === 'unknown') return 'needs-impact';
  return 'supported';
}

const steps = {
  supported: 'human-review', inconclusive: 'clarify-evidence', refuted: 'record-refutation',
  informational: 'record-informational', 'needs-impact': 'document-impact'
};

export function runSecurityTriage(args) {
  if (args.length === 1 && ['--help', '-h', 'help'].includes(args[0])) {
    console.log(triageUsage);
    return 0;
  }
  const json = args.includes('--json');
  let record;
  try {
    record = readRecord(args);
  } catch {
    const error = 'Expected one valid UTF-8 JSON triage record within the selected directory, up to 16 KiB.';
    if (json) console.log(JSON.stringify({ status: 'invalid', authorized: false, error }));
    else console.error(error + '\n' + triageUsage);
    return 2;
  }
  const { scope, history } = record;
  const validity = assess(record);
  const priorRecord = priorRecords[history];
  const supported = scope === 'in-scope' && validity === 'supported';
  let nextStep = scope === 'in-scope' ? steps[validity] : 'stop';
  if (supported && priorRecord === 'duplicate') nextStep = 'link-duplicate';
  const report = { scope, validity, priorRecord, nextStep, authorized: false };
  console.log(json ? JSON.stringify(report, null, 2) :
    Object.entries(report).map(([key, value]) => key + ': ' + value).join('\n'));
  return supported ? 0 : 1;
}
