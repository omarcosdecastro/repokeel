/**
 * @fileoverview repokeel brief: turn collected facts into buckets, at most three ranked priorities and
 * a Markdown brief; compare a previous brief with today's state (morning check). Pure functions.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Rank: risk > waiting on you > deadlines > in flight > important. Ties go to the smallest first
 * step. Every priority states what, why now (with the evidence), a first move under 15 minutes and
 * a "done when" test, so tomorrow's check can tell resolved from still open.
 */

export const BUCKETS = ['risk', 'waiting', 'deadline', 'flight', 'important', 'parked', 'done'];
const TITLES = { risk: 'Risk tonight', waiting: 'Waiting on you', deadline: 'Deadlines', flight: 'In flight', important: 'Important, not urgent', parked: 'Parked', done: 'Done' };
const OPS = { 'rebase-merge': 'rebase', 'rebase-apply': 'rebase', MERGE_HEAD: 'merge', CHERRY_PICK_HEAD: 'cherry-pick', REVERT_HEAD: 'revert', BISECT_LOG: 'bisect' };
const URGENT_LABEL = /security|vulnerab|regression|\bp0\b|critical|urgent|incident/i;

const safeKey = (s) => String(s).replace(/[^A-Za-z0-9:#._/-]/g, '_').slice(0, 80);
const shellSafe = (s) => String(s).replace(/["'`$\\]/g, '');
const item = (bucket, key, what, why, first, doneWhen, effort) => ({ bucket, key: safeKey(key), what, why, first, doneWhen, effort });

function gitItems(g, out, notes) {
  if (!g || !g.repo) return;
  const s = g.status;
  const head = s.head && s.head !== '(detached)' ? s.head : null;
  if (g.op) {
    const op = OPS[g.op] || g.op;
    const first = op === 'bisect' ? 'git bisect log, then git bisect reset when done' : `git status, then git ${op} --continue (or --abort)`;
    out.push(item('risk', `git-op:${op}`, `Finish or abort the ${op} in progress`, `Git is mid-${op} (${g.op} exists); new commits now land in a half-finished state.`, first, 'git status shows no operation in progress', 1));
  }
  if (s.unmerged) out.push(item('risk', 'git-conflicts', `Resolve ${s.unmerged} conflicted file(s)`, 'Conflict markers block every commit and build.', 'git diff --name-only --diff-filter=U', 'git status lists no unmerged paths', 2));
  const dirty = s.changed + s.staged + s.untracked;
  if (g.detached && dirty) out.push(item('risk', 'git-detached-dirty', 'Put the work on the detached HEAD onto a branch', 'Changes made on a detached HEAD are easy to lose on the next checkout.', 'git switch -c <branch-name>', 'git status shows a branch name', 1));
  else if (g.detached) notes.push(`HEAD is detached at ${String(s.oid || '').slice(0, 7)}; switch to a branch before new work.`);
  if (g.unborn) out.push(item('flight', 'git-unborn', 'Make the first commit', 'The branch has no commits, so nothing can be pushed, reviewed or released.', 'git add README.md && git commit -m "Initial commit"', 'git log shows one commit', 1));
  if (head && s.ahead > 0) out.push(item('flight', `git-unpushed:${head}`, `Push ${s.ahead} commit(s) on ${head}`, 'Only this disk has them.', 'git push', `git status shows ${head} up to date with its upstream`, 1));
  if (head && !s.upstream && !g.unborn && g.remote) out.push(item('flight', `git-no-upstream:${head}`, `Publish branch ${head}`, 'The branch has no upstream, so no one else can see it.', `git push -u origin ${shellSafe(head)}`, 'git status shows an upstream', 1));
  if (head && s.behind > 0) out.push(item('flight', `git-behind:${head}`, `Bring in ${s.behind} new commit(s) on ${head}`, 'Work on a stale base makes conflicts later.', 'git pull --rebase', 'git status shows 0 behind', 1));
  if (dirty && !g.detached) out.push(item('flight', 'git-dirty', `Commit or stash ${dirty} changed file(s)`, `${s.staged} staged, ${s.changed} modified, ${s.untracked} untracked; uncommitted work has no backup.`, 'git status, then commit one small slice', 'git status is clean', 2));
  const others = (g.branches || []).filter((b) => b.name !== head);
  const gone = others.filter((b) => b.gone);
  if (gone.length) out.push(item('parked', 'git-gone', `Delete ${gone.length} branch(es) whose remote is gone`, `${gone.slice(0, 5).map((b) => b.name).join(', ')}: the remote branch was deleted, usually after a merge.`, `git branch -d ${shellSafe(gone[0].name)}   # -d refuses unmerged work`, 'git branch -vv shows no [gone]', 1));
  const unpushed = others.filter((b) => b.ahead > 0 && !b.gone);
  for (const b of unpushed.slice(0, 5)) {
    out.push(item(b.ageDays > 14 ? 'parked' : 'flight', `git-unpushed:${b.name}`, `Push or drop ${b.ahead} unpushed commit(s) on ${b.name}`, `Last commit ${b.ageDays} day(s) ago; only this disk has them.`, `git push origin ${shellSafe(b.name)}`, `${b.name} is up to date with its upstream`, 1));
  }
  const localOnly = others.filter((b) => !b.upstream && b.ageDays > 30);
  if (localOnly.length) out.push(item('parked', 'git-local-only', `Decide on ${localOnly.length} old local-only branch(es)`, `${localOnly.slice(0, 5).map((b) => b.name).join(', ')} never left this disk.`, 'git log --oneline -3 <branch>', 'each is pushed, merged or deleted', 2));
  if (g.stashes?.length) {
    const newest = g.stashes[0];
    out.push(item(newest.ageDays <= 2 ? 'flight' : 'parked', 'git-stash', `Re-apply or drop ${g.stashes.length} stash(es)`, `Newest: "${newest.subject}" (${newest.ageDays} day(s) old). Stashes are easy to forget.`, 'git stash show -p stash@{0}', 'git stash list is empty or intentional', 2));
  }
  if (g.remote && (g.fetchAgeHours === null || g.fetchAgeHours > 24)) {
    notes.push(`Remote state is ${g.fetchAgeHours === null ? 'unknown (never fetched)' : `${g.fetchAgeHours} h old`}; ahead/behind counts may be wrong. Run git fetch, then repokeel brief again.`);
  }
  for (const c of g.done || []) out.push(item('done', `done:${c.sha}`, `${c.sha} ${c.subject}`, '', '', '', 0));
}

function githubItems(h, out, notes) {
  if (!h || !h.available) {
    notes.push(`GitHub not checked (${h?.reason || 'skipped'}); pull requests, reviews and CI are missing from this brief.`);
    return;
  }
  if (h.partial?.length) notes.push(`Some GitHub calls failed (${[...new Set(h.partial)].join(', ')}); those buckets may be incomplete.`);
  if (h.ci && h.ci.conclusion === 'failure') {
    out.push(item('risk', `gh-ci-red:${h.base}`, `Fix the red ${h.ci.workflow} run on ${h.base}`, `The latest run on ${h.base} failed; every branch cut from it inherits the failure.`, 'gh run view --log-failed', `the next run on ${h.base} passes`, 2));
  }
  for (const p of h.myPrs || []) {
    const ref = `#${p.number} ${p.title}`;
    if (p.checks === 'failing') out.push(item('risk', `gh-pr-red:#${p.number}`, `Fix failing checks on ${ref}`, 'A red pull request gets no review.', `gh pr checks ${p.number}`, `gh pr checks ${p.number} shows all passing`, 2));
    if (p.conflict) out.push(item('risk', `gh-pr-conflict:#${p.number}`, `Resolve merge conflicts on ${ref}`, `It conflicts with ${h.base} and cannot merge.`, `gh pr checkout ${p.number} && git rebase origin/${shellSafe(h.base)}`, 'GitHub shows the branch as mergeable', 3));
    if (p.review === 'CHANGES_REQUESTED') out.push(item('waiting', `gh-pr-changes:#${p.number}`, `Answer the requested changes on ${ref}`, 'The reviewer is waiting on you.', `gh pr view ${p.number} --comments`, 'every review thread has a reply or a fix', 2));
    else if (p.review === 'APPROVED' && p.checks === 'passing' && p.conflict === false && p.draft === false) out.push(item('flight', `gh-pr-ready:#${p.number}`, `${ref} is approved; merge it or ask a maintainer to`, 'Approved work loses value while it waits.', `gh pr view ${p.number}`, `${ref} is merged`, 1));
    else if (p.draft && p.idleDays > 14) out.push(item('parked', `gh-pr-draft:#${p.number}`, `Finish or close draft ${ref}`, `No update for ${p.idleDays} days.`, `gh pr view ${p.number}`, 'the draft is ready or closed', 2));
    else if (!p.draft && p.checks !== 'failing' && p.idleDays >= 3) out.push(item('flight', `gh-pr-idle:#${p.number}`, `Ask for a review on ${ref}`, `No update for ${p.idleDays} days.`, `gh pr view ${p.number} --web   # then mention a reviewer`, 'a reviewer responds', 1));
  }
  for (const p of h.reviewRequests || []) {
    out.push(item('waiting', `gh-review:#${p.number}`, `Review #${p.number} ${p.title} (from ${p.author || 'someone'})`, `Requested ${p.idleDays} day(s) ago; the author is blocked on you.`, `gh pr view ${p.number}   # read the description and the file list first`, 'you approved, commented or asked for changes', 3));
  }
  for (const m of h.milestones || []) {
    if (m.open > 0 && m.dueDays <= 7) {
      const when = m.dueDays < 0 ? `${-m.dueDays} day(s) overdue` : `due in ${m.dueDays} day(s)`;
      out.push(item('deadline', `gh-milestone:${m.title}`, `${m.open} open issue(s) in milestone ${m.title}, ${when}`, 'A dated promise is at risk.', `gh issue list --milestone "${shellSafe(m.title)}"`, 'the milestone has no open issues or a new date', 2));
    }
  }
  for (const i of h.assigned || []) {
    const urgent = i.labels.some((l) => URGENT_LABEL.test(l));
    out.push(item(urgent ? 'risk' : 'important', `gh-issue:#${i.number}`, `Work on #${i.number} ${i.title}`, urgent ? `Labelled ${i.labels.join(', ')}.` : 'Assigned to you.', `gh issue view ${i.number}`, 'a pull request references it, or you unassign yourself', 3));
  }
}

/** All items plus notes about missing or stale data. */
export function buildBriefItems(facts) {
  const out = [];
  const notes = [];
  gitItems(facts.git, out, notes);
  githubItems(facts.github, out, notes);
  const h = facts.github;
  const githubCoverage = h?.available ? { ...h.coverage } : {};
  if (h?.available) {
    const resolved = {};
    for (const p of h.myPrs || []) {
      resolved[`gh-pr-red:#${p.number}`] = p.checks === 'passing';
      resolved[`gh-pr-conflict:#${p.number}`] = p.conflict === false;
      // A PR that stopped being ready is still open, not merged.
      resolved[`gh-pr-ready:#${p.number}`] = false;
    }
    githubCoverage.prResolution = resolved;
    if (h.ci?.status === 'completed' && h.ci.conclusion === 'success') githubCoverage.passingCI = safeKey(`gh-ci-red:${h.base}`);
  }
  return { items: out, notes, githubCoverage };
}

/** Top priorities: buckets risk..important only, ranked, at most `max`. */
export function rankPriorities(items, max = 3) {
  const rank = (b) => BUCKETS.indexOf(b);
  return items.filter((i) => rank(i.bucket) <= rank('important'))
    .sort((a, b) => rank(a.bucket) - rank(b.bucket) || a.effort - b.effort || a.key.localeCompare(b.key))
    .slice(0, max);
}

/** Markdown brief. Item keys live in HTML comments so `repokeel brief check` can match them tomorrow. */
export function renderBrief(date, facts, built, opts = {}) {
  const top = rankPriorities(built.items, opts.max || 3);
  const g = facts.git || {};
  const where = [facts.github?.slug, g.status?.head ? `branch \`${g.status.head}\`` : null].filter(Boolean).join(', ');
  const lines = [`# Repo brief: ${date}`, '<!-- repokeel:brief v1 -->', '', where ? `Repository: ${where}` : '', ''];
  lines.push('## Top priorities', '');
  if (!top.length) lines.push('Nothing urgent. Pick one item from "Important, not urgent", or stop for today.', '');
  top.forEach((p, n) => {
    lines.push(`### ${n + 1}. ${p.what}`, `- Why now: ${p.why}`, `- First move (under 15 min): \`${p.first}\``, `- Done when: ${p.doneWhen}`, `<!-- repokeel:item ${p.key} -->`, '');
  });
  for (const b of BUCKETS) {
    const list = built.items.filter((i) => i.bucket === b);
    if (!list.length) continue;
    const title = b === 'done' ? `${TITLES.done} since ${g.since || 'yesterday'}` : TITLES[b];
    lines.push(`## ${title}`, '', ...list.slice(0, 15).map((i) => `- ${i.what}`), list.length > 15 ? `- and ${list.length - 15} more` : '', '');
  }
  if (built.notes.length) lines.push('## Limits of this brief', '', ...built.notes.map((n) => `- ${n}`), '');
  lines.push(`<!-- repokeel:keys ${built.items.filter((i) => i.bucket !== 'done').map((i) => i.key).join(' ')} -->`, '');
  return lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
}

function canVerifyAbsence(key, coverage) {
  // Legacy callers can supply their own complete item list without a collector.
  if (!key.startsWith('gh-') || coverage === undefined) return true;
  if (key.startsWith('gh-pr-')) return coverage.prResolution?.[key] ?? coverage.myPrs;
  if (key.startsWith('gh-review:')) return coverage.reviewRequests;
  if (key.startsWith('gh-issue:')) return coverage.assigned;
  if (key.startsWith('gh-milestone:')) return coverage.milestones;
  return key === coverage.passingCI;
}

/** Compare priorities without counting missing GitHub evidence as resolution. */
export function compareBrief(prev, built) {
  const topSection = (prev.text.split(/^## Top priorities/m)[1] || '').split(/^## /m)[0];
  const prevKeys = [...topSection.matchAll(/<!-- repokeel:item ([^\s]+) -->/g)].map((m) => m[1]);
  const now = new Map(built.items.map((i) => [i.key, i]));
  const marker = '<!-- repokeel:keys ';
  const keysLine = prev.text.split(/\r?\n/).find(line => line.startsWith(marker) && line.endsWith(' -->'));
  const seen = new Set(keysLine?.slice(marker.length, -4).split(' ').filter(Boolean));
  const resolved = [];
  const unverified = [];
  for (const key of prevKeys) {
    if (now.has(key)) continue;
    if (canVerifyAbsence(key, built.githubCoverage)) resolved.push(key);
    else unverified.push(key);
  }
  return {
    prevDate: prev.date,
    resolved,
    unverified,
    stillOpen: prevKeys.filter((k) => now.has(k)).map((k) => now.get(k)),
    newRisks: built.items.filter((i) => i.bucket === 'risk' && !seen.has(i.key))
  };
}
