/**
 * Compare multisets of literal observations within each repository-relative file.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { readSnapshots, ReviewGap } from './review-git.js';
import { inspectBindings } from './review-bindings.js';

const ruleIds = ['SC_ACTION_UNPINNED', 'WORKFLOW_WRITE_ALL', 'JOB_WRITE_ALL'];
const counts = () => ({ introduced: 0, persisting: 0, removed: 0 });

function observations(files) {
  const rules = Object.fromEntries(ruleIds.map(id => [id, new Map()]));
  for (const file of files) {
    inspectBindings(file.source, file.workflow, (id, value) => {
      const key = file.name + '\0' + value;
      rules[id].set(key, (rules[id].get(key) ?? 0) + 1);
    });
  }
  return rules;
}

export function reviewCommits(dir, base, head) {
  if (![base, head].every(id => typeof id === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(id))
      || base.length !== head.length) return { status: 'invalid', reason: 'invalid_commit_id' };
  base = base.toLowerCase();
  head = head.toLowerCase();
  try {
    const [before, after] = readSnapshots(dir, base, head);
    const left = observations(before);
    const right = observations(after);
    const rules = {};
    const totals = counts();
    for (const id of ruleIds) {
      const tally = counts();
      for (const [key, n] of right[id]) {
        const same = Math.min(n, left[id].get(key) ?? 0);
        tally.persisting += same;
        tally.introduced += n - same;
      }
      for (const [key, n] of left[id]) tally.removed += Math.max(0, n - (right[id].get(key) ?? 0));
      for (const field of Object.keys(totals)) totals[field] += tally[field];
      rules[id] = tally;
    }
    return { status: 'compared', base, head, files: { base: before.length, head: after.length }, totals, rules };
  } catch (err) {
    return { status: 'incomplete', reason: err instanceof ReviewGap ? err.message : 'unreadable_store' };
  }
}
