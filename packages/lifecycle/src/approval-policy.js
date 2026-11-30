/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
/** Trusted policy defaults, validation and receipt hashing for PR evaluation. */
import crypto from 'node:crypto';

export const SEVERITY_RANK = Object.freeze({ info: 0, low: 1, medium: 2, high: 3, critical: 4 });

/** Categories that block auto-approval at ANY severity (Example 2: debug endpoint). */
export const HARD_BLOCK_CATEGORIES = Object.freeze([
  'security', 'secrets', 'auth', 'authorization', 'injection', 'path-traversal',
  'command-execution', 'data-loss', 'privacy', 'permissions', 'payments', 'migration', 'migrations'
]);

export const APPROVAL_MODES = Object.freeze(['observe', 'approve']);

export const DEFAULT_APPROVAL_POLICY = Object.freeze({
  name: 'repokeel-low-risk-fast-lane',
  mode: 'observe', // Recommendation only. The caller owns any external action.
  maxFindingSeverity: 'low', // any finding above this holds the PR
  hardBlockCategories: HARD_BLOCK_CATEGORIES,
  scope: Object.freeze({ allowRepos: Object.freeze([]), denyRepos: Object.freeze([]),
    allowAuthors: Object.freeze([]), denyAuthors: Object.freeze([]) }),
  maxMergeRiskScore: 1.49, // strictly LOW band of merge-risk.js
  maxChangedFiles: 10,
  maxChangedLines: 300,
  requireTestsOnHeadSha: true,
  requireIndependentReviewer: true,
  allowDependencyMajorBumps: false
});

export function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function nonblank(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

export function listOf(value, check) {
  return Array.isArray(value) && Array.from(value).every(check);
}

export function rankOf(severity) {
  const key = nonblank(severity) ? severity.trim().toLowerCase() : '';
  return Object.hasOwn(SEVERITY_RANK, key) ? SEVERITY_RANK[key] : Infinity;
}

export function isValidSha(sha) {
  return typeof sha === 'string' && (sha.length === 40 || sha.length === 64) &&
    !/[^a-f0-9]/i.test(sha) && /[1-9a-f]/i.test(sha);
}

export function isValidPolicyHash(hash) {
  return typeof hash === 'string' && /^[0-9a-f]{16}$/.test(hash);
}

// Normalize JSON strings and numbers to one positive GitHub PR number.
export function prNumber(id) {
  if (typeof id === 'string' && (id.length > 16 || !/^[1-9][0-9]*$/.test(id))) return null;
  const number = typeof id === 'string' ? Number(id) : id;
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

export function matchesAny(value, patterns) {
  const v = value.toLowerCase();
  return patterns.some(p => {
    const pat = p.toLowerCase();
    return pat.endsWith('*') ? v.startsWith(pat.slice(0, -1)) : v === pat;
  });
}

/**
 * Deterministic hash of the policy, so every receipt names the exact rules it met.
 * @param {object} policy
 * @returns {string}
 */
export function hashPolicy(policy) {
  const canon = v => Array.isArray(v) ? v.map(canon)
    : (v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v);
  return crypto.createHash('sha256').update(JSON.stringify(canon(policy))).digest('hex').slice(0, 16);
}

/**
 * Merges a partial policy over the defaults and validates it.
 * @param {object} [partial]
 * @returns {{ policy: object, errors: string[] }}
 */
export function resolveApprovalPolicy(partial = {}) {
  const errors = [];
  const src = record(partial) ? partial : {};
  if (!record(partial)) errors.push('Policy must be an object.');
  if (Object.keys(src).some(key => !Object.hasOwn(DEFAULT_APPROVAL_POLICY, key))) errors.push('Unknown policy field.');
  const policy = { ...DEFAULT_APPROVAL_POLICY, ...src, scope: { ...DEFAULT_APPROVAL_POLICY.scope } };
  if (src.scope !== undefined && !record(src.scope)) errors.push('scope must be an object.');
  if (record(src.scope) && Object.keys(src.scope).some(key => !Object.hasOwn(policy.scope, key))) errors.push('Unknown scope field.');
  for (const key of Object.keys(policy.scope)) {
    const patterns = src.scope?.[key];
    if (patterns === undefined) continue;
    if (listOf(patterns, p => nonblank(p) && p === p.trim())) policy.scope[key] = patterns;
    else errors.push(`scope.${key} must be an array of nonblank patterns.`);
  }
  policy.hardBlockCategories = [...HARD_BLOCK_CATEGORIES];
  if (src.hardBlockCategories !== undefined) {
    if (listOf(src.hardBlockCategories, nonblank)) {
      policy.hardBlockCategories = [...new Set([...HARD_BLOCK_CATEGORIES, ...src.hardBlockCategories])];
    } else errors.push('hardBlockCategories must be an array of category names.');
  }
  if (!nonblank(policy.name)) errors.push('Policy name must be a nonblank string.');
  if (!APPROVAL_MODES.includes(policy.mode)) errors.push('Unknown policy mode.');
  if (typeof policy.maxFindingSeverity !== 'string' || !Object.hasOwn(SEVERITY_RANK, policy.maxFindingSeverity)) {
    errors.push('Unknown maximum finding severity.');
  }
  if (!Number.isFinite(policy.maxMergeRiskScore) || policy.maxMergeRiskScore < 0 || policy.maxMergeRiskScore >= 1.5) {
    errors.push('maxMergeRiskScore must be finite, nonnegative and in the Low band (below 1.5).');
  }
  for (const key of ['maxChangedFiles', 'maxChangedLines']) {
    if (!Number.isSafeInteger(policy[key]) || policy[key] < 0) errors.push(`${key} must be a nonnegative integer.`);
  }
  if (policy.requireTestsOnHeadSha !== true || policy.requireIndependentReviewer !== true) {
    errors.push('Passing tests on the head SHA and independent review are mandatory.');
  }
  if (typeof policy.allowDependencyMajorBumps !== 'boolean') errors.push('allowDependencyMajorBumps must be boolean.');
  return { policy, errors };
}
