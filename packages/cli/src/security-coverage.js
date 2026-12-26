// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { createHash } from 'node:crypto';
import path from 'node:path';
import { summarizeSarif } from './security-sarif.js';

const MAX_PLAN_BYTES = 64 * 1024;
const MAX_REPORT_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_REPORT_BYTES = 16 * 1024 * 1024;
const MAX_SCANNERS = 32;

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function fields(value, ...keys) {
  return record(value) && Object.keys(value).length === keys.length &&
    keys.every(key => Object.hasOwn(value, key));
}

function relativeFile(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 1024 &&
    !/[\x00-\x1f\x7f\\:]/.test(value) &&
    value.split('/').every(part => part !== '.' && part !== '..' && part.trim());
}

function parse(bytes) {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

function validScanner(scanner) {
  if (!record(scanner) || typeof scanner.id !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(scanner.id)) return false;
  return fields(scanner, 'id') ||
    (fields(scanner, 'id', 'status') && ['no-input', 'failed'].includes(scanner.status)) ||
    (fields(scanner, 'id', 'report', 'driver') && relativeFile(scanner.report) &&
      typeof scanner.driver === 'string' && scanner.driver.length <= 256 &&
      scanner.driver.trim() === scanner.driver && Boolean(scanner.driver) && !/[\x00-\x1f\x7f]/.test(scanner.driver));
}

function observe(scanner, readReport, idsByDigest) {
  if (scanner.status) return { state: scanner.status, reason: 'caller-receipt' };
  if (!scanner.report) return { state: 'incomplete', reason: 'missing-evidence' };

  let bytes, log, summary;
  try {
    bytes = readReport(scanner.report);
    log = parse(bytes);
    summary = summarizeSarif(log);
  } catch {
    return { state: 'incomplete', reason: 'unusable-report' };
  }
  if (log.runs?.some(run => run.tool.driver.name !== scanner.driver)) {
    return { state: 'incomplete', reason: 'driver-mismatch' };
  }
  if (summary.invocations.failed || summary.invocations.errorNotifications) {
    return { state: 'failed', reason: 'scanner-execution-error' };
  }
  if (summary.status !== 'reported') return { state: 'incomplete', reason: 'partial-report' };

  const digest = createHash('sha256').update(bytes).digest('hex');
  if (!idsByDigest.has(digest)) idsByDigest.set(digest, []);
  idsByDigest.get(digest).push(scanner.id);
  return { state: 'ran', reason: 'confirmed-invocations' };
}

export function readScannerCoverage(root, file, readCheckedBytes) {
  if (!relativeFile(file)) throw new Error('Invalid scanner coverage plan.');
  const plan = parse(readCheckedBytes(root, file, MAX_PLAN_BYTES, true));
  if (!fields(plan, 'version', 'scanners') || plan.version !== 1 || !Array.isArray(plan.scanners) ||
      plan.scanners.length === 0 || plan.scanners.length > MAX_SCANNERS || !plan.scanners.every(validScanner) ||
      new Set(plan.scanners.map(scanner => scanner.id)).size !== plan.scanners.length) {
    throw new Error('Invalid scanner coverage plan.');
  }

  const planDir = path.dirname(file);
  let remainingBytes = MAX_TOTAL_REPORT_BYTES;
  function readReport(report) {
    const bytes = readCheckedBytes(root, path.join(planDir, report), Math.min(remainingBytes, MAX_REPORT_BYTES), true);
    remainingBytes -= bytes.length;
    return bytes;
  }
  const idsByDigest = new Map();
  const scanners = plan.scanners.map(scanner => ({ id: scanner.id, ...observe(scanner, readReport, idsByDigest) }));
  const repeatedReports = [...idsByDigest.values()].filter(ids => ids.length > 1);
  const complete = scanners.some(({ state }) => state === 'ran') &&
    scanners.every(({ state }) => state === 'ran' || state === 'no-input');
  const coverage = { status: complete ? 'complete' : 'incomplete', scanners };
  if (repeatedReports.length) coverage.repeatedReports = repeatedReports;
  return coverage;
}

export function coverageGuidance({ scanners }) {
  const guidance = 'Coverage checks execution evidence only. Review any findings privately. Complete coverage does not approve a release.';
  if (!scanners.some(({ reason }) => reason === 'partial-report')) return guidance;
  return guidance + '\n\nFor partial-report, inspect the report privately. Check each run for successful invocations and a results array. Never assume a clean scan.';
}

export function repeatedReportNotice({ repeatedReports }) {
  if (!repeatedReports) return '';
  const groups = repeatedReports.map(ids => `(${ids.join(', ')})`).join(', ');
  return `Check report assignments for ${groups}. Reports within each group match byte for byte. Independent scans can produce identical reports.`;
}
