/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { createHash } from 'node:crypto';
import { summarizeSarif } from './security-sarif.js';

const baseline = [
  ['js/incomplete-multi-character-sanitization', 'packages/governance/test/governance.test.js', '1ec517543db2673d:1', '20'],
  ['js/second-order-command-line-injection', 'packages/lifecycle/src/gh-runner.js', '38170d9102f3a67f:1', '27']
];

function optionalIndex(index) {
  return index === undefined || (Number.isSafeInteger(index) && index >= -1);
}

function resolvePack(tool, ref) {
  if (!ref || typeof ref !== 'object' || Array.isArray(ref) || !optionalIndex(ref.index)) return;
  if (!(ref.index >= 0) && ref.name === undefined && ref.guid === undefined) return;
  const packs = tool.extensions?.filter((pack, index) =>
    pack.name === 'codeql/javascript-queries' &&
    (!(ref.index >= 0) || index === ref.index) &&
    (ref.name === undefined || ref.name === pack.name) &&
    (ref.guid === undefined || ref.guid === pack.guid));
  if (packs?.length === 1) return packs[0];
}

function validRule(run, result) {
  const rule = result.rule;
  if (rule !== undefined && (!rule || typeof rule !== 'object' || Array.isArray(rule) ||
      (rule.id !== undefined && rule.id !== result.ruleId))) return false;
  if (!optionalIndex(rule?.index) || !optionalIndex(result.ruleIndex)) return false;
  if (rule?.index >= 0 && result.ruleIndex >= 0 && rule.index !== result.ruleIndex) return false;
  const ref = rule?.toolComponent;
  const component = ref === undefined ? run.tool.driver : resolvePack(run.tool, ref);
  if (!component) return false;
  const index = rule?.index >= 0 ? rule.index : result.ruleIndex;
  if (ref === undefined && !(index >= 0) && rule?.guid === undefined) return true;
  const rules = component.rules;
  if (!Array.isArray(rules)) return false;
  const candidates = index >= 0 ? [rules[index]] : rules.filter(entry => entry.id === result.ruleId);
  return candidates.length === 1 && candidates[0]?.id === result.ruleId &&
    (rule?.guid === undefined || rule.guid === candidates[0].guid);
}

function primaryFile(run, result) {
  if (!Array.isArray(result.locations) || result.locations.length !== 1) return;
  const location = result.locations[0]?.physicalLocation;
  const file = location?.artifactLocation;
  if (!file || (file.uriBaseId !== undefined && file.uriBaseId !== '%SRCROOT%')) return;
  if (!Number.isInteger(location.region?.startLine) || location.region.startLine < 1) return;
  if (file.index !== undefined) {
    if (!Number.isInteger(file.index) || file.index < 0) return;
    const indexed = run.artifacts?.[file.index]?.location;
    if (!indexed || indexed.uri !== file.uri || indexed.uriBaseId !== file.uriBaseId) return;
  }
  return file.uri;
}

const schema = 'repokeel-codeql-js-baseline-v1';

function digest(row) {
  return createHash('sha256').update(JSON.stringify(row)).digest('hex');
}

function relativeFile(uri) {
  if (typeof uri !== 'string' || !uri || /[?#]/.test(uri)) return false;
  const decoded = decodeURIComponent(uri);
  return !/^[a-z][a-z+.-]*:/i.test(decoded) && !/[\\\x00-\x1f\x7f]/.test(decoded) &&
    decoded.split('/').every(part => part && part !== '.' && part !== '..');
}

export function codeqlCandidate(sarif, report = summarizeSarif(sarif)) {
  if (report.status !== 'reported' || report.runs.total !== 1 || report.conversions.total ||
      report.results.withSuppressionRecords || report.results.baselineAbsent ||
      report.results.kinds.fail !== report.results.total || sarif.runs[0].tool.driver.name !== 'CodeQL') {
    throw new Error('Unsupported CodeQL scan.');
  }
  const [run] = sarif.runs;
  const digests = run.results.map(result => {
    const file = primaryFile(run, result);
    const line = result.partialFingerprints?.primaryLocationLineHash;
    const column = result.partialFingerprints?.primaryLocationStartColumnFingerprint;
    if (typeof result.ruleId !== 'string' || !/^js\/[^\s]+$/.test(result.ruleId) || !validRule(run, result) ||
        !relativeFile(file) || typeof line !== 'string' || !/^[0-9a-f]+:[1-9][0-9]*$/.test(line) ||
        typeof column !== 'string' || !/^[0-9]+$/.test(column)) throw new Error('Unsupported CodeQL identity.');
    return digest([result.ruleId, file, line, column]);
  });
  return { schema, digests: digests.sort() };
}

export function matchesReviewedBaseline(candidate, reviewed) {
  if (reviewed?.schema !== schema || Object.keys(reviewed).length !== 2 || !Array.isArray(reviewed.digests) ||
      !reviewed.digests.every(value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value))) {
    throw new Error('Invalid reviewed baseline.');
  }
  const expected = [...reviewed.digests].sort();
  return candidate.digests.length === expected.length && expected.every((value, i) => value === candidate.digests[i]);
}

export function matchesCodeqlBaseline(sarif) {
  try {
    return matchesReviewedBaseline(codeqlCandidate(sarif), { schema, digests: baseline.map(digest) });
  } catch {
    return false;
  }
}
