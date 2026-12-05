/**
 * @fileoverview RepoKeel PR follow-up advice from a GitHub CLI snapshot.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { matchPrNextRule } from './pr-next-policy.js';

export const PR_NEXT_FIELDS = 'author,state,isDraft,mergeable,mergeStateStatus,reviewDecision,statusCheckRollup,commits,reviews,comments';
export const PR_NEXT_ACTIONS_OK = new Set(['stop', 'wait', 'ready']);

const FAILED = new Set(['FAILURE', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE']);
const CHECK_RUNNING = new Set(['QUEUED', 'IN_PROGRESS', 'WAITING', 'PENDING', 'REQUESTED']);
const CHECK_PASSED = new Set(['SUCCESS', 'NEUTRAL', 'SKIPPED']);
const SUBMITTED_REVIEWS = new Set(['APPROVED', 'CHANGES_REQUESTED', 'COMMENTED', 'DISMISSED']);
const UTC_TIMESTAMP = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/;
const ESCALATE = /\b(security|vulnerab\w*|secret|credential|auth|authn|authz|authentication|authorization|permission|privacy|design|architect\w*|breaking|api contract|data loss|migration)\b/gi;
const BOT_OK = /approval recommended|no (active |open )?(review )?(issues|findings|comments)|\blgtm\b/i;
const BOTS = /\[bot\]$|-bot$|-reviewer$|^(github-actions|dependabot|renovate|codecov|copilot\w*|coderabbit\w*|sourcery-ai|gemini-code-assist|claude|codex)$/i;

const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const login = (author) => record(author) && typeof author.login === 'string' ? author.login : '';
const validAuthor = (author) => Boolean(login(author).trim())
  && (!Object.hasOwn(author, 'is_bot') || typeof author.is_bot === 'boolean');
const upper = (value) => typeof value === 'string' ? value.toUpperCase() : '';
const maxOf = (values) => values.reduce((m, v) => (v > m ? v : m), '');

/** A caller allowlist or API flag takes precedence over legacy login heuristics. */
export function isBot(author, _body = '', extra = new Set()) {
  if (!record(author)) return false;
  const name = login(author);
  if (extra.has(name)) return true;
  return typeof author.is_bot === 'boolean' ? author.is_bot : BOTS.test(name);
}

function timestamp(value) {
  if (typeof value !== 'string') return '';
  const match = UTC_TIMESTAMP.exec(value);
  if (!match || match[0] !== value || match[1].startsWith('0000')) return '';
  const [, seconds, fraction = ''] = match;
  const epoch = Date.parse(seconds + 'Z');
  if (!Number.isFinite(epoch) || new Date(epoch).toISOString().slice(0, 19) !== seconds) return '';
  // Compare UTC timestamps at the same precision, including those without fractional seconds.
  return seconds + '.' + fraction.padEnd(9, '0');
}

function readFeedback(rows, isReview) {
  // gh can export an empty review or comment collection as null.
  if (rows === null) return { complete: true, events: [] };
  if (!Array.isArray(rows)) return { complete: false, events: [] };
  const events = [];
  let complete = true;
  for (const row of rows) {
    if (isReview && row?.state === 'PENDING') continue;
    const when = timestamp(isReview ? row?.submittedAt : row?.createdAt);
    const state = isReview ? row?.state : 'COMMENTED';
    if (!record(row) || !when || !validAuthor(row.author) || typeof row.body !== 'string'
      || !SUBMITTED_REVIEWS.has(state)) {
      complete = false;
      continue;
    }
    events.push({ when, author: row.author, body: row.body, state });
  }
  return { complete, events };
}

function checkState(check) {
  if (!record(check)) return 'unknown';
  const type = Object.hasOwn(check, '__typename') ? check.__typename
    : Object.hasOwn(check, 'state') ? 'StatusContext' : 'CheckRun';
  if (type === 'StatusContext' && !Object.hasOwn(check, 'status') && !Object.hasOwn(check, 'conclusion')) {
    const state = upper(check.state);
    if (state === 'ERROR' || state === 'FAILURE') return 'failed';
    if (state === 'EXPECTED' || state === 'PENDING') return 'pending';
    return state === 'SUCCESS' ? 'clear' : 'unknown';
  }
  if (type === 'CheckRun' && !Object.hasOwn(check, 'state')) {
    const status = upper(check.status);
    if (CHECK_RUNNING.has(status)) return 'pending';
    if (status !== 'COMPLETED') return 'unknown';
    const conclusion = upper(check.conclusion);
    if (FAILED.has(conclusion)) return 'failed';
    if (CHECK_PASSED.has(conclusion)) return 'clear';
  }
  return 'unknown';
}

function readChecks(rollup) {
  // A null rollup provides no head check observation. An explicit empty list has no checks.
  if (!Array.isArray(rollup)) return { checks: 'unknown', failed: [], pending: 0 };
  const failed = new Set();
  let pending = 0;
  let unknown = false;
  for (const check of rollup) {
    const state = checkState(check);
    if (state === 'failed') {
      const name = [check.name, check.context].find((value) => typeof value === 'string' && value.trim());
      failed.add(name || '?');
    }
    if (state === 'pending') pending += 1;
    if (state === 'unknown') unknown = true;
  }
  return { checks: pending ? 'pending' : unknown ? 'unknown' : 'clear', failed: [...failed].sort(), pending };
}

function mergeState(pr) {
  if (pr.mergeStateStatus === 'BLOCKED') return 'blocked';
  if (pr.mergeStateStatus === 'UNSTABLE') return 'unstable';
  if (pr.mergeable !== 'MERGEABLE') return 'unknown';
  if (pr.mergeStateStatus === 'BEHIND') return 'behind';
  if (pr.mergeStateStatus === 'DRAFT') return pr.isDraft === true ? 'draft' : 'unknown';
  if (pr.mergeStateStatus === 'CLEAN' || pr.mergeStateStatus === 'HAS_HOOKS') return pr.isDraft === true ? 'draft' : 'clear';
  return 'unknown';
}

function reviewState(decision) {
  if (decision === 'CHANGES_REQUESTED') return 'changes-requested';
  if (decision === 'REVIEW_REQUIRED') return 'required';
  if (decision === '' || decision === null || decision === 'APPROVED') return 'clear';
  return 'unknown';
}

function collectFacts(pr, opts) {
  const commits = Array.isArray(pr.commits) ? pr.commits.map((commit) => timestamp(commit?.committedDate)) : [];
  const lastPush = commits.length && commits.every(Boolean) ? maxOf(commits) : '';
  const reviews = readFeedback(pr.reviews, true);
  const comments = readFeedback(pr.comments, false);
  const me = opts.me?.trim() || (validAuthor(pr.author) ? login(pr.author) : '');
  const bots = new Set(opts.bots || []);
  const human = [...reviews.events, ...comments.events]
    .filter((event) => me && login(event.author) !== me && !isBot(event.author, event.body, bots));
  const fresh = human.filter((event) => lastPush && event.when > lastPush);
  const lastHuman = maxOf(human.map(({ when }) => when));
  const pushes = opts.pushes ?? (lastHuman && lastPush ? commits.filter((when) => when > lastHuman).length : 0);
  const cap = opts.cap ?? 3;
  const raised = new Set();
  for (const { body } of fresh) {
    for (const match of body.matchAll(ESCALATE)) raised.add(match[0].toLowerCase());
  }

  // Only the latest post-push review counts per bot. Bot comments do not reset the push count.
  const latestBot = new Map();
  for (const { when, author, body, state } of reviews.events) {
    if (!lastPush || when <= lastPush || !isBot(author, body, bots)) continue;
    const name = login(author);
    const prev = latestBot.get(name);
    if (!prev || when >= prev.when) {
      const verdict = state === 'COMMENTED' && BOT_OK.test(body) ? 'APPROVED' : state;
      latestBot.set(name, { when, state: verdict });
    }
  }
  const { checks, failed, pending } = readChecks(pr.statusCheckRollup);
  const facts = {
    state: 'open',
    escalation: raised.size > 0,
    atCap: pushes >= cap,
    conflict: pr.mergeable === 'CONFLICTING' || pr.mergeStateStatus === 'DIRTY',
    failedChecks: failed.length > 0,
    feedback: fresh.some(({ state }) => state !== 'APPROVED') || [...latestBot.values()].some(({ state }) => state !== 'APPROVED'),
    checks,
    review: reviewState(pr.reviewDecision),
    snapshotComplete: Boolean(me && lastPush && reviews.complete && comments.complete)
      && typeof pr.isDraft === 'boolean'
      && ['mergeable', 'mergeStateStatus', 'reviewDecision', 'statusCheckRollup'].every((field) => Object.hasOwn(pr, field)),
    merge: mergeState(pr)
  };
  return { facts, fresh, latestBot, raised, failed, pending, pushes, cap };
}

/**
 * @param {object} pr gh pr view JSON
 * @param {{me?: string, cap?: number, pushes?: number|null, bots?: Iterable<string>}} [opts]
 * @returns {{action: string, reasons: string[], ruleId: string}}
 */
export function decidePrNextStep(pr, opts = {}) {
  const state = pr?.state;
  if (state !== 'OPEN') {
    const terminal = state === 'MERGED' || state === 'CLOSED';
    const rule = matchPrNextRule({ state: terminal ? 'terminal' : 'unknown' });
    return { action: rule.action, reasons: [rule.reason ?? `PR is ${state.toLowerCase()}`], ruleId: rule.id };
  }

  const { facts, fresh, latestBot, raised, failed, pending, pushes, cap } = collectFacts(pr, opts);
  const rule = matchPrNextRule(facts);
  let reason = rule.reason;
  if (reason === undefined) {
    switch (rule.action) {
      case 'escalate': reason = `a reviewer raised ${[...raised].sort().join(', ')}. Ask the author before patching.`; break;
      case 'ask-human': {
        const problem = matchPrNextRule({ ...facts, atCap: false }).action;
        reason = `${pushes} pushes since the last human event and ${problem} is still open (cap ${cap})`;
        break;
      }
      case 'fix-ci': reason = `failing checks include ${failed.join(', ')}`; break;
      case 'address-comments': reason = `${fresh.length} human and ${latestBot.size} bot review event(s) after the last push`; break;
      case 'wait': reason = `${pending} check(s) still running`; break;
      default: throw new Error(`PR next policy is missing a reason for ${rule.id}`);
    }
  }
  const reasons = [reason];
  if (rule.guidance) reasons.push(rule.guidance);
  return { action: rule.action, reasons, ruleId: rule.id };
}
