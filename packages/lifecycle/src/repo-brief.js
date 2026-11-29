/**
 * @fileoverview repokeel brief: collect the state of one repository (local git, optional GitHub) for a
 * daily brief. Read-only: no fetch, no checkout, no writes outside .repokeel/briefs/.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Adapted from the dream-queue end-of-day skill (davila7/claude-code-templates): evidence first,
 * at most three priorities, absolute dates, a self-ignoring output folder. RepoKeel adds the git edge
 * cases (unborn or detached HEAD, rebase in progress, no upstream, stale fetch) and treats every
 * title from GitHub as untrusted data.
 */

import fs from 'node:fs';
import path from 'node:path';
import { runGh, runGit, untrustedText } from './gh-runner.js';

const LIMIT = 20;
const DAY = 86400000;

/** The brief date: before 05:00 local time still belongs to the previous day. */
export function briefDate(now = new Date()) {
  const d = new Date(now.getTime());
  if (d.getHours() < 5) d.setDate(d.getDate() - 1);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Parses `git status --porcelain=v2 --branch`. */
export function parseStatusV2(text) {
  const out = { oid: null, head: null, upstream: null, ahead: 0, behind: 0, changed: 0, staged: 0, unmerged: 0, untracked: 0 };
  for (const line of String(text || '').split('\n')) {
    if (line.startsWith('# branch.oid ')) out.oid = line.slice(13);
    else if (line.startsWith('# branch.head ')) out.head = line.slice(14);
    else if (line.startsWith('# branch.upstream ')) out.upstream = line.slice(18);
    else if (line.startsWith('# branch.ab ')) {
      const m = /\+(\d+) -(\d+)/.exec(line);
      if (m) { out.ahead = Number(m[1]); out.behind = Number(m[2]); }
    } else if (line.startsWith('1 ') || line.startsWith('2 ')) {
      const xy = line.slice(2, 4);
      if (xy[0] !== '.') out.staged += 1;
      if (xy[1] !== '.') out.changed += 1;
    } else if (line.startsWith('u ')) out.unmerged += 1;
    else if (line.startsWith('? ')) out.untracked += 1;
  }
  return out;
}

function gitPathExists(root, git, p) {
  const rel = git(['rev-parse', '--git-path', p], root);
  return rel ? fs.existsSync(path.resolve(root, rel)) : false;
}

function gitPathMtime(root, git, p) {
  const rel = git(['rev-parse', '--git-path', p], root);
  try { return rel ? fs.statSync(path.resolve(root, rel)).mtimeMs : null; } catch { return null; }
}

/**
 * Local git facts. `git` defaults to runGit; tests may inject one.
 * @returns {object} facts.git; facts.git.repo is false outside a work tree
 */
export function collectGitFacts(root, opts = {}, git = runGit) {
  if (git(['rev-parse', '--is-inside-work-tree'], root) !== 'true') return { repo: false };
  const status = parseStatusV2(git(['status', '--porcelain=v2', '--branch'], root));
  const unborn = git(['rev-parse', '--verify', '-q', 'HEAD'], root) === null;
  const detached = status.head === '(detached)';
  const op = ['rebase-merge', 'rebase-apply', 'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'BISECT_LOG']
    .find((p) => gitPathExists(root, git, p)) || null;
  const stashes = (git(['stash', 'list', '--format=%gd|%ct|%s'], root) || '').split('\n').filter(Boolean).slice(0, LIMIT).map((l) => {
    const [ref, ct, ...rest] = l.split('|');
    return { ref, ageDays: Math.floor(((opts.now || Date.now()) - Number(ct) * 1000) / DAY), subject: untrustedText(rest.join('|'), 80) };
  });
  const branches = (git(['for-each-ref', '--format=%(refname:short)|%(upstream:short)|%(upstream:track)|%(committerdate:unix)', 'refs/heads'], root) || '')
    .split('\n').filter(Boolean).slice(0, 200).map((l) => {
      const [name, upstream, track, ct] = l.split('|');
      const ahead = /ahead (\d+)/.exec(track || '');
      return { name, upstream: upstream || null, gone: /gone/.test(track || ''), ahead: ahead ? Number(ahead[1]) : 0, ageDays: Math.floor(((opts.now || Date.now()) - Number(ct) * 1000) / DAY) };
    });
  const fetchAt = gitPathMtime(root, git, 'FETCH_HEAD');
  const since = opts.since || '24 hours ago';
  const done = unborn ? [] : (git(['log', `--since=${since}`, '--no-merges', `-n${LIMIT}`, '--format=%h|%s'], root) || '')
    .split('\n').filter(Boolean).map((l) => { const [sha, ...s] = l.split('|'); return { sha, subject: untrustedText(s.join('|'), 90) }; });
  const remote = git(['remote', 'get-url', 'origin'], root);
  return { repo: true, status, unborn, detached, op, stashes, branches, fetchAgeHours: fetchAt ? Math.round(((opts.now || Date.now()) - fetchAt) / 3600000) : null, done, remote, since };
}

const checksState = (rollup) => {
  const list = Array.isArray(rollup) ? rollup : [];
  const states = list.map((c) => String(c.conclusion || c.state || c.status || '').toUpperCase());
  if (states.some((s) => ['FAILURE', 'ERROR', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE'].includes(s))) return 'failing';
  if (states.some((s) => ['PENDING', 'QUEUED', 'IN_PROGRESS', 'WAITING', 'EXPECTED', 'REQUESTED'].includes(s))) return 'pending';
  return list.length ? 'passing' : 'none';
};

/**
 * GitHub facts through gh (20 s timeout per call). Missing gh or no auth gives {available:false}.
 * @returns {object} facts.github
 */
export function collectGithubFacts(root, opts = {}, run = runGh) {
  const call = (args) => run(args, { cwd: root, timeout: 20000 });
  const view = call(['repo', 'view', '--json', 'nameWithOwner,defaultBranchRef']);
  if (!view.ok) return { available: false, reason: view.status };
  const slug = view.data.nameWithOwner;
  const base = view.data.defaultBranchRef?.name || 'main';
  const prFields = 'number,title,isDraft,reviewDecision,statusCheckRollup,mergeable,updatedAt';
  const mine = call(['pr', 'list', '--author', '@me', '--state', 'open', '--limit', String(LIMIT), '--json', prFields]);
  const toReview = call(['pr', 'list', '--search', 'review-requested:@me', '--state', 'open', '--limit', String(LIMIT), '--json', 'number,title,author,updatedAt']);
  const issues = call(['issue', 'list', '--assignee', '@me', '--state', 'open', '--limit', String(LIMIT), '--json', 'number,title,labels,updatedAt']);
  const ci = call(['run', 'list', '--branch', base, '--limit', '1', '--json', 'conclusion,status,workflowName,createdAt']);
  const ms = call(['api', `repos/${slug}/milestones?state=open&per_page=10`]);
  const now = opts.now || Date.now();
  return {
    available: true,
    slug,
    base,
    myPrs: (mine.ok ? mine.data : []).map((p) => ({ number: p.number, title: untrustedText(p.title, 90), draft: p.isDraft, review: p.reviewDecision || null, checks: checksState(p.statusCheckRollup), conflict: p.mergeable === 'CONFLICTING', idleDays: Math.floor((now - Date.parse(p.updatedAt)) / DAY) })),
    reviewRequests: (toReview.ok ? toReview.data : []).map((p) => ({ number: p.number, title: untrustedText(p.title, 90), author: untrustedText(p.author?.login || '', 40), idleDays: Math.floor((now - Date.parse(p.updatedAt)) / DAY) })),
    assigned: (issues.ok ? issues.data : []).map((i) => ({ number: i.number, title: untrustedText(i.title, 90), labels: (i.labels || []).map((l) => untrustedText(l.name, 30)) })),
    ci: ci.ok && ci.data?.[0] ? { conclusion: ci.data[0].conclusion || null, status: ci.data[0].status, workflow: untrustedText(ci.data[0].workflowName, 60) } : null,
    milestones: (ms.ok && Array.isArray(ms.data) ? ms.data : []).filter((m) => m.due_on).map((m) => ({ title: untrustedText(m.title, 60), dueDays: Math.ceil((Date.parse(m.due_on) - now) / DAY), open: m.open_issues })),
    partial: [mine, toReview, issues, ci, ms].filter((r) => !r.ok).map((r) => r.status)
  };
}

/** Reads the newest brief file written on or before `date`, or null. */
export function readLatestBrief(root, date) {
  const dir = path.join(root, '.repokeel', 'briefs');
  let names = [];
  try { names = fs.readdirSync(dir).filter((n) => /^\d{4}-\d{2}-\d{2}\.md$/.test(n) && n.slice(0, 10) <= date).sort(); } catch { return null; }
  const name = names.pop();
  return name ? { date: name.slice(0, 10), text: fs.readFileSync(path.join(dir, name), 'utf8') } : null;
}

/** Writes .repokeel/briefs/<date>.md and a .gitignore of "*" so briefs never get committed. */
export function writeBrief(root, date, markdown) {
  const dir = path.join(root, '.repokeel', 'briefs');
  fs.mkdirSync(dir, { recursive: true });
  const ignore = path.join(dir, '.gitignore');
  if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, '*\n', 'utf8');
  const file = path.join(dir, `${date}.md`);
  fs.writeFileSync(file, markdown, 'utf8');
  return file;
}
