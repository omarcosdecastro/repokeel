/**
 * @fileoverview Aggregate the inline fields used by the SARIF summary.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

function requireShape(condition) {
  if (!condition) throw new Error('Unsupported SARIF report.');
}

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function optionalArray(value) {
  if (value === undefined) return [];
  requireShape(Array.isArray(value));
  return value;
}

function checkMessage(message) {
  requireShape(record(message) && (typeof message.text === 'string' || typeof message.id === 'string'));
}

function countResult(result, counts) {
  requireShape(record(result));
  checkMessage(result.message);
  // SARIF 3.27.9 defaults kind to fail. A missing fail level may depend on rule configuration.
  const kind = result.kind === undefined ? 'fail' : result.kind;
  requireShape(typeof kind === 'string' && Object.hasOwn(counts.kinds, kind));
  const level = result.level;
  if (level !== undefined) {
    requireShape(['warning', 'error', 'note', 'none'].includes(level));
    requireShape((kind === 'fail') === (level !== 'none'));
  }
  counts.total++;
  counts.kinds[kind]++;
  counts.explicitLevels[level ?? 'omitted']++;
  if (result.baselineState !== undefined) {
    requireShape(['new', 'unchanged', 'updated', 'absent'].includes(result.baselineState));
    if (result.baselineState === 'absent') counts.baselineAbsent++;
  }
  const suppressions = optionalArray(result.suppressions);
  if (suppressions.length) counts.withSuppressionRecords++;
  for (const item of suppressions) {
    requireShape(record(item) && ['inSource', 'external'].includes(item.kind));
    const status = item.status;
    requireShape(status === undefined || ['accepted', 'underReview', 'rejected'].includes(status));
    counts.suppressionRecords[status ?? 'unspecified']++;
  }
}

function countInvocation(invocation, counts) {
  requireShape(record(invocation));
  const success = invocation.executionSuccessful;
  requireShape(success === undefined || typeof success === 'boolean');
  if (success === undefined) counts.unspecified++;
  else if (success) counts.successful++;
  else counts.failed++;

  for (const key of ['toolConfigurationNotifications', 'toolExecutionNotifications']) {
    for (const notification of optionalArray(invocation[key])) {
      requireShape(record(notification));
      checkMessage(notification.message);
      requireShape(notification.level === undefined || ['error', 'warning', 'note', 'none'].includes(notification.level));
      // OASIS Appendix I: errors in either list can invalidate coverage, even on successful invocation.
      if (notification.level === 'error') counts.errorNotifications++;
      if (notification.level === undefined) counts.notificationsWithoutExplicitLevel++;
    }
  }
}

function toolNamePresent(tool) {
  return record(tool) && record(tool.driver) && typeof tool.driver.name === 'string';
}

function executionGap(counts) {
  return counts.failed || counts.unspecified || counts.errorNotifications || counts.notificationsWithoutExplicitLevel;
}

export function summarizeSarif(log) {
  requireShape(record(log) && log.version === '2.1.0' && (log.runs === null || Array.isArray(log.runs)));
  requireShape(log.inlineExternalProperties === undefined);
  const runs = {
    state: log.runs === null ? 'unavailable' : log.runs.length ? 'listed' : 'empty',
    total: log.runs?.length ?? 0, withoutInvocations: 0,
    missingResults: 0, nullResults: 0, emptyResults: 0
  };
  const invocations = { successful: 0, failed: 0, unspecified: 0, errorNotifications: 0, notificationsWithoutExplicitLevel: 0 };
  const conversions = { total: 0, withoutInvocation: 0, ...invocations };
  const results = {
    total: 0, kinds: { fail: 0, pass: 0, open: 0, review: 0, informational: 0, notApplicable: 0 },
    explicitLevels: { error: 0, warning: 0, note: 0, none: 0, omitted: 0 }, baselineAbsent: 0,
    withSuppressionRecords: 0, suppressionRecords: { accepted: 0, underReview: 0, rejected: 0, unspecified: 0 }
  };
  for (const run of log.runs ?? []) {
    requireShape(record(run) && toolNamePresent(run.tool));
    requireShape(run.externalPropertyFileReferences === undefined);
    const entries = optionalArray(run.invocations);
    if (!entries.length) runs.withoutInvocations++;
    for (const invocation of entries) countInvocation(invocation, invocations);

    if (run.conversion !== undefined) {
      requireShape(record(run.conversion) && toolNamePresent(run.conversion.tool));
      conversions.total++;
      if (run.conversion.invocation === undefined) conversions.withoutInvocation++;
      else countInvocation(run.conversion.invocation, conversions);
    }
    if (run.results === undefined) runs.missingResults++;
    else if (run.results === null) runs.nullResults++;
    else {
      requireShape(Array.isArray(run.results));
      if (!run.results.length) runs.emptyResults++;
      for (const result of run.results) countResult(result, results);
    }
  }
  const partial = !runs.total || runs.withoutInvocations || runs.missingResults || runs.nullResults ||
    executionGap(invocations) || conversions.withoutInvocation || executionGap(conversions);
  return { format: 'SARIF 2.1.0', status: partial ? 'partial' : 'reported', localAnalysis: 'NOT_RUN', runs, invocations, conversions, results };
}
