// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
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

function observe(scanner, readReport) {
  if (scanner.status) return { state: scanner.status, reason: 'caller-receipt' };
  if (!scanner.report) return { state: 'incomplete', reason: 'missing-evidence' };

  let log, summary;
  try {
    log = parse(readReport(scanner.report));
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
  const scanners = plan.scanners.map(scanner => ({ id: scanner.id, ...observe(scanner, readReport) }));
  const complete = scanners.some(({ state }) => state === 'ran') &&
    scanners.every(({ state }) => state === 'ran' || state === 'no-input');
  return { status: complete ? 'complete' : 'incomplete', scanners };
}
