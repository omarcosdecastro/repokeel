/**
 * @fileoverview RepoKeel PR follow-up loop: the next step for an open pull request.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Input is `gh pr view N --json author,state,isDraft,mergeable,mergeStateStatus,reviewDecision,
 * statusCheckRollup,commits,reviews,comments`. Order: stop > escalate > ask-human > resolve-conflicts >
 * fix-ci > address-comments > wait > update-branch > ready. "ready" never means merge: branch rules
 * and humans merge. The same decisions live in packages/repokeel/scripts/pr_next_step.py (no-Node
 * fallback); both must pass packages/repokeel/test/fixtures/pr-next-cases.json.
 */

export const PR_NEXT_FIELDS = 'author,state,isDraft,mergeable,mergeStateStatus,reviewDecision,statusCheckRollup,commits,reviews,comments';
export const PR_NEXT_ACTIONS_OK = new Set(['stop', 'wait', 'ready']);

const FAILED = new Set(['FAILURE', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE', 'ERROR']);
const PENDING = new Set(['PENDING', 'QUEUED', 'IN_PROGRESS', 'WAITING', 'REQUESTED', 'EXPECTED']);
const ESCALATE = /\b(security|vulnerab\w*|secret|credential|auth|authn|authz|authentication|authorization|permission|privacy|design|architect\w*|breaking|api contract|data loss|migration)\b/gi;
const BOT_OK = /approval recommended|no (active |open )?(review )?(issues|findings|comments)|\blgtm\b/i;
const BOTS = /\[bot\]$|-bot$|-reviewer$|^(github-actions|dependabot|renovate|codecov|copilot\w*|coderabbit\w*|sourcery-ai|gemini-code-assist|claude|codex)$/i;

const login = (author) => (author && typeof author === 'object' && typeof author.login === 'string' ? author.login : '');
const list = (value) => (Array.isArray(value) ? value.filter((x) => x && typeof x === 'object') : []);
const maxOf = (values) => values.reduce((m, v) => (v > m ? v : m), '');

/** Known bot logins, extra logins, or a body that opens with an HTML marker (machine-posted report). */
export function isBot(author, body = '', extra = new Set()) {
  if (!author || typeof author !== 'object') return false;
  const name = login(author);
  return Boolean(author.is_bot || BOTS.test(name) || extra.has(name) || String(body || '').trimStart().startsWith('<!--'));
}

/**
 * @param {object} pr gh pr view JSON
 * @param {{me?: string, cap?: number, pushes?: number|null, bots?: Iterable<string>}} [opts]
 * @returns {{action: string, reasons: string[]}}
 */
export function decidePrNextStep(pr, opts = {}) {
  const cap = opts.cap ?? 3;
  const bots = new Set(opts.bots || []);
  const state = pr.state;
  if (state === 'MERGED' || state === 'CLOSED') return { action: 'stop', reasons: [`PR is ${state.toLowerCase()}`] };

  const commits = list(pr.commits);
  const lastPush = maxOf(commits.map((c) => c.committedDate || ''));
  const events = [
    ...list(pr.reviews).map((r) => [r.submittedAt || '', r.author, r.body || '', r.state || '']),
    ...list(pr.comments).map((c) => [c.createdAt || '', c.author, c.body || '', 'COMMENTED'])
  ];
  const me = opts.me || login(pr.author); // default: the PR author; their replies are not reviews
  const human = events.filter((e) => e[1] && !isBot(e[1], e[2], bots) && login(e[1]) !== me);

  // Bot reviews (not bot comments) still need answers; only each bot's latest counts; never escalate.
  const latestBot = new Map();
  for (const r of list(pr.reviews)) {
    const when = r.submittedAt || '';
    if (isBot(r.author, r.body, bots) && when > lastPush) {
      const verdict = BOT_OK.test(r.body || '') ? 'APPROVED' : (r.state || '');
      const prev = latestBot.get(login(r.author));
      if (!prev || when >= prev[0]) latestBot.set(login(r.author), [when, verdict]);
    }
  }
  const botReviews = [...latestBot.values()];

  const lastHuman = maxOf(human.map((e) => e[0]));
  const fresh = human.filter((e) => e[0] > lastPush);
  // Without a human event there is no evidence of a stalled loop: the caller passes the count it kept.
  const pushesSinceHuman = opts.pushes ?? (lastHuman ? commits.filter((c) => (c.committedDate || '') > lastHuman).length : 0);

  const raised = new Set();
  for (const e of fresh) for (const m of String(e[2] || '').matchAll(ESCALATE)) raised.add(m[0].toLowerCase());
  if (raised.size) {
    return { action: 'escalate', reasons: [`a reviewer raised ${[...raised].sort().join(', ')}: ask the author, do not patch`] };
  }

  const checks = list(pr.statusCheckRollup);
  const failed = [...new Set(checks
    .filter((c) => FAILED.has(String(c.conclusion || c.state || '').toUpperCase()))
    .map((c) => c.name || c.context || '?'))].sort();
  const pending = checks.filter((c) => PENDING.has(String(c.status || c.state || '').toUpperCase()) && !c.conclusion);
  const conflict = pr.mergeable === 'CONFLICTING' || pr.mergeStateStatus === 'DIRTY';
  const requested = human.filter((e) => e[3] === 'CHANGES_REQUESTED');
  const staleRequest = pr.reviewDecision === 'CHANGES_REQUESTED' && !requested.some((e) => e[0] > lastPush);
  const changes = fresh.some((e) => e[3] !== 'APPROVED') || botReviews.some(([, s]) => s !== 'APPROVED')
    || (pr.reviewDecision === 'CHANGES_REQUESTED' && !staleRequest);

  const todo = conflict ? 'resolve-conflicts' : failed.length ? 'fix-ci' : changes ? 'address-comments' : null;
  if (todo && pushesSinceHuman >= cap) {
    return { action: 'ask-human', reasons: [`${pushesSinceHuman} pushes since the last human event and ${todo} is still open (cap ${cap})`] };
  }
  if (todo === 'resolve-conflicts') return { action: todo, reasons: ['the base branch conflicts with this branch'] };
  if (todo === 'fix-ci') return { action: todo, reasons: [`failing: ${failed.join(', ')}`] };
  if (todo) {
    return {
      action: todo,
      reasons: [fresh.length || botReviews.length
        ? `${fresh.length} human and ${botReviews.length} bot review event(s) after the last push`
        : 'changes requested']
    };
  }
  if (pending.length) return { action: 'wait', reasons: [`${pending.length} check(s) still running`] };
  if (staleRequest) return { action: 'wait', reasons: ['changes were requested before your last push: ask for a re-review'] };
  if (pr.mergeStateStatus === 'BEHIND') return { action: 'update-branch', reasons: ['the branch is behind its base'] };
  const note = pr.isDraft ? 'draft: mark ready only when the user asks'
    : pr.reviewDecision === 'REVIEW_REQUIRED' ? 'waiting for a required review; branch rules and humans merge'
      : 'branch rules and humans merge';
  return { action: 'ready', reasons: [note] };
}
