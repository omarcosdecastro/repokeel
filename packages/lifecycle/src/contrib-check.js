/**
 * @fileoverview Before you contribute to someone else's repository: read its rules, check the issue
 * is free, find duplicate pull requests, check your fork is in sync, and draft a PR body that
 * meets the rules. Read-only; every write (fork, sync, comment, PR) is printed for a human.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Everything read from the target repository (guide, template, titles, labels) is untrusted data.
 * It shapes the advice; it is never executed and never treated as an instruction to the agent.
 */

import { runGh, untrustedText, stripUnsafe } from './gh-runner.js';

const GUIDE_PATHS = ['CONTRIBUTING.md', '.github/CONTRIBUTING.md', 'docs/CONTRIBUTING.md'];
const TEMPLATE_PATHS = ['.github/pull_request_template.md', '.github/PULL_REQUEST_TEMPLATE.md', 'pull_request_template.md', 'docs/pull_request_template.md'];
const AI_POLICY_PATHS = ['AI_POLICY.md', '.github/AI_POLICY.md'];
const MAX_DOC = 60000;
const STALE_DAYS = 365;
const ISSUE_QUERY = 'query($owner:String!,$name:String!,$n:Int!){repository(owner:$owner,name:$name){issueOrPullRequest(number:$n){__typename ... on Issue{title state stateReason locked assignees(first:10){nodes{login}} labels(first:30){nodes{name}} closedByPullRequestsReferences(first:10,includeClosedPrs:false){nodes{number state isDraft author{login}}} timelineItems(itemTypes:[CROSS_REFERENCED_EVENT],last:30){nodes{... on CrossReferencedEvent{source{... on PullRequest{number state isDraft author{login}}}}}}}}}}';
const FORK_QUERY = 'query($owner:String!,$name:String!){repository(owner:$owner,name:$name){forks(first:3,affiliations:[OWNER]){nodes{nameWithOwner defaultBranchRef{name}}}}}';

const AI_WORDS = /\b(AI|A\.I\.|LLMs?|GenAI|generative|ChatGPT|GPT-?\d*|Copilot|Claude|Gemini|Cursor|machine[- ]generated|AI[- ](generated|assisted)|coding agents?|language models?)\b/;
const BAN_WORDS = /\b(not (be )?accept\w*|reject\w*|prohibit\w*|forbid\w*|ban(ned|s)?|not (be )?allowed|not permitted|must not|do not (submit|use|open|send)|don't (submit|use|open|send)|will be closed|zero[- ]tolerance)\b/i;
const DISCLOSE_WORDS = /\b(disclos\w*|declare\w*|honest\w*|who wrote|must (state|mention|note|say|indicate|label)|please (state|mention|note|say|indicate|label)|mark(ed)? (it|them|as)|transparen\w*|tell us)\b/i;

/** Splits text into sentences and list items, the unit a policy statement lives in. */
function statements(text) {
  return String(text || '').replace(/```[\s\S]*?```/g, ' ').split(/\n\s*[-*]\s+|\n{2,}|(?<=[.!?])\s+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

const Q = '[`"\']';
const LABEL = '\\[?' + Q + '([^`"\'\\]\\n]{2,40})' + Q + '\\]?';
const REQUIRED_LABEL = [
  new RegExp(String.raw`only (?:for|on|to) (?:issues?|tickets?) (?:that are |which are )?(?:labell?ed|tagged|marked)(?: (?:as|with))? ${LABEL}`, 'gi'),
  new RegExp(String.raw`without (?:the |a )?${LABEL} label`, 'gi')
];
const LABELLED = new RegExp(String.raw`(?:issues?|tickets?) (?:marked|labell?ed|tagged)(?: (?:as|with))? ${LABEL}`, 'gi');
const NEGATIVE_HEADING = /do\W*not|don't|avoid|never|please don/i;

/**
 * Labels the guide requires on an issue before a PR, and labels that rule a PR out. A label in a
 * "do not" section (or sentence) is forbidden, unless the sentence says "without the X label".
 */
export function parseLabelRules(text) {
  const required = new Set();
  const forbidden = new Set();
  for (const re of REQUIRED_LABEL) for (const m of String(text || '').matchAll(re)) required.add(m[1].trim().toLowerCase());
  let negative = false;
  for (const line of String(text || '').split('\n')) {
    if (/^\s*#{1,6}\s/.test(line) || /^\*\*[^*]+\*\*$/.test(line.trim().replace(/:$/, '').trimEnd())) { negative = NEGATIVE_HEADING.test(line); continue; }
    const inline = /\b(do not|don't|never)\b[^.\n]{0,80}pull requests?/i.test(line);
    if ((negative || inline) && !/without/i.test(line) && /pull requests?|\bPRs?\b/i.test(line)) {
      for (const m of line.matchAll(LABELLED)) forbidden.add(m[1].trim().toLowerCase());
    }
  }
  for (const l of required) forbidden.delete(l);
  return { requiredLabels: [...required], forbiddenLabels: [...forbidden] };
}

/**
 * Reads the contributing rules. Every flag carries the sentence that set it, so a human can check.
 * @param {string} guide CONTRIBUTING text
 * @param {string} [template] PR template text
 * @param {string} [aiPolicy] AI_POLICY text
 */
export function parseContribPolicy(guide, template = '', aiPolicy = '') {
  const all = `${guide}\n\n${template}\n\n${aiPolicy}`;
  const pick = (re) => statements(all).find((s) => re.test(s));
  const evidence = (s) => (s ? untrustedText(s, 200) : null);
  const policy = {};
  const rules = {
    dco: /\bDCO\b|Developer Certificate of Origin|Signed-off-by|git commit -s\b|sign[- ]off/i,
    cla: /\bCLA\b|Contributor License Agreement|cla-assistant|cla\.developers/i,
    conventional: /conventional commits|conventionalcommits\.org/i,
    changesets: /\bchangesets?\b|pnpm changeset|npx changeset/i,
    signedCommits: /\b(signed|verified) commits\b|sign (your |all )?commits|commit signing|gpg[- ]sign|ssh signing/i,
    issueFirst: /\b(open|file|create|start with) an issue (first|before)|discuss\w* (it |this |changes )?(in an issue )?(first|before)|before (opening|submitting|sending|starting|working on) (a |any )?(PR|pull request|large change|feature)|wait (for|until) (a )?maintainer/i,
    tests: /\b(add|include|write|update)\w* (unit |new )?tests\b|tests? (are|is) required|must (be )?(covered|tested)/i,
    claimFirst: /\b(comment|ask) (on the issue )?(to|before) (claim|work|be assigned|get assigned)|assign(ed)? to (you|yourself) (first|before)/i
  };
  for (const [key, re] of Object.entries(rules)) policy[key] = evidence(pick(re));

  const aiStatements = statements(all).filter((s) => AI_WORDS.test(s));
  const ban = aiStatements.find((s) => BAN_WORDS.test(s));
  const disclose = aiStatements.find((s) => DISCLOSE_WORDS.test(s));
  policy.ai = ban ? 'ban' : disclose ? 'disclose' : aiStatements.length ? 'mentioned' : 'silent';
  Object.assign(policy, parseLabelRules(guide));
  policy.acceptanceCriteria = evidence(pick(/acceptance criteria/i));
  policy.aiEvidence = evidence(ban || disclose || aiStatements[0]);
  return policy;
}

function readFirst(slug, paths, run) {
  for (const p of paths) {
    const res = run(['api', '-H', 'Accept: application/vnd.github.raw', `repos/${slug}/contents/${p}`], { json: false });
    if (res.ok && res.text) return { path: p, text: res.text.slice(0, MAX_DOC) };
  }
  return null;
}

/**
 * Collects facts with read-only calls. `run` defaults to runGh; tests inject a fake.
 * @param {string} slug owner/name of the upstream repository
 * @param {{issue?: number, me?: string}} [opts]
 */
export function collectContribFacts(slug, opts = {}, run = runGh) {
  const [owner, name] = slug.split('/');
  const repoRes = run(['api', `repos/${slug}`]);
  if (!repoRes.ok) return { slug, error: repoRes.status, errorText: repoRes.error };
  const repo = repoRes.data;
  const target = repo.fork && repo.parent ? repo.parent.full_name : null;
  const me = opts.me || (run(['api', 'user']).data || {}).login || null;
  const guide = readFirst(slug, GUIDE_PATHS, run);
  const template = readFirst(slug, TEMPLATE_PATHS, run);
  const aiPolicy = readFirst(slug, AI_POLICY_PATHS, run);

  let issue = null;
  if (opts.issue) {
    const res = run(['api', 'graphql', '-f', `query=${ISSUE_QUERY}`, '-F', `owner=${owner}`, '-F', `name=${name}`, '-F', `n=${opts.issue}`]);
    issue = res.ok ? res.data?.data?.repository?.issueOrPullRequest || { missing: true } : { error: res.status };
    issue.number = Number(opts.issue);
  }

  let fork = null;
  if (me && me.toLowerCase() !== owner.toLowerCase()) {
    const res = run(['api', 'graphql', '-f', `query=${FORK_QUERY}`, '-F', `owner=${owner}`, '-F', `name=${name}`]);
    const node = res.ok ? res.data?.data?.repository?.forks?.nodes?.[0] : null;
    if (node) {
      const base = repo.default_branch || 'main';
      const head = node.defaultBranchRef?.name || base;
      const cmp = run(['api', `repos/${slug}/compare/${encodeURIComponent(base)}...${encodeURIComponent(`${me}:${head}`)}`]);
      fork = { name: node.nameWithOwner, behindBy: cmp.ok ? cmp.data.behind_by : null, aheadBy: cmp.ok ? cmp.data.ahead_by : null };
    } else if (res.ok) {
      fork = { name: null };
    }
  }
  return { slug, repo, target, me, guide, template, aiPolicy, issue, fork, now: opts.now || Date.now() };
}

const logins = (conn) => (conn?.nodes || []).map((n) => n?.login).filter(Boolean);

/**
 * Decides go / ask-first / stop and lists the steps. Pure.
 * @param {object} facts from collectContribFacts
 * @param {{aiAssisted?: boolean}} [opts] aiAssisted defaults to true: agents run this tool.
 */
export function checkContribution(facts, opts = {}) {
  const aiAssisted = opts.aiAssisted !== false;
  const blockers = [];
  const cautions = [];
  if (!facts.repo) return { verdict: 'stop', blockers: [`Cannot read ${facts.slug} (${facts.error || 'unknown error'}).`], cautions, policy: null, steps: [] };
  const r = facts.repo;
  const policy = parseContribPolicy(facts.guide?.text || '', facts.template?.text || '', facts.aiPolicy?.text || '');
  const me = (facts.me || '').toLowerCase();

  if (r.archived) blockers.push('The repository is archived; it accepts no pull requests.');
  if (facts.target) cautions.push(`${facts.slug} is itself a fork; contribute to ${facts.target} unless this fork is the active one.`);
  if (r.has_issues === false && facts.issue) cautions.push('Issues are disabled here; the issue number may belong to another tracker.');
  const pushed = Date.parse(r.pushed_at || '');
  if (Number.isFinite(pushed) && (facts.now - pushed) / 86400000 > STALE_DAYS) {
    cautions.push(`No push for ${Math.floor((facts.now - pushed) / 86400000)} days; a pull request may never get a review.`);
  }
  if (aiAssisted && policy.ai === 'ban') blockers.push(`The project does not accept AI-assisted contributions: "${policy.aiEvidence}"`);
  if (policy.cla) cautions.push(`A Contributor License Agreement is required; sign it when the CLA bot asks: "${policy.cla}"`);

  const i = facts.issue;
  if (i) {
    if (i.error) cautions.push(`Could not read the issue (${i.error}).`);
    else if (i.missing) blockers.push('That issue number does not exist here.');
    else if (i.__typename === 'PullRequest') blockers.push('That number is a pull request, not an issue.');
    else {
      if (i.state === 'CLOSED') blockers.push(`The issue is closed (${String(i.stateReason || 'closed').toLowerCase()}).`);
      if (i.locked) blockers.push('The issue is locked.');
      const assignees = logins(i.assignees);
      if (assignees.length && !assignees.some((a) => a.toLowerCase() === me)) blockers.push(`The issue is assigned to ${assignees.map((a) => untrustedText(a, 40)).join(', ')}.`);
      const prs = new Map();
      for (const p of i.closedByPullRequestsReferences?.nodes || []) if (p) prs.set(p.number, p);
      for (const n of i.timelineItems?.nodes || []) if (n?.source?.number && n.source.state === 'OPEN') prs.set(n.source.number, n.source);
      const others = [...prs.values()].filter((p) => p.state === 'OPEN' && (p.author?.login || '').toLowerCase() !== me);
      if (others.length) blockers.push(`Open pull request(s) already address it: ${others.map((p) => `#${p.number} by ${untrustedText(p.author?.login || 'unknown', 40)}${p.isDraft ? ' (draft)' : ''}`).join(', ')}. Review or help there instead.`);
      const labels = (i.labels?.nodes || []).map((l) => String(l?.name || '').toLowerCase());
      if (labels.some((l) => /triage|needs[- ]?(info|repro|discussion|design)|question|wontfix|invalid|duplicate/.test(l))) {
        cautions.push(`Labels ${labels.join(', ')} say the issue is not settled; ask before you code.`);
      }
      const required = policy.requiredLabels || [];
      if (required.length && !labels.some((l) => required.includes(l))) {
        blockers.push(`The project accepts pull requests only for issues labelled ${required.map((l) => `"${l}"`).join(' or ')}; this issue has ${labels.length ? labels.map((l) => `"${untrustedText(l, 30)}"`).join(', ') : 'no labels'}. Ask a maintainer on the issue instead.`);
      }
      const banned = (policy.forbiddenLabels || []).filter((l) => labels.includes(l));
      if (banned.length) blockers.push(`The guide rules out pull requests for issues labelled ${banned.map((l) => `"${l}"`).join(', ')}.`);
      if (policy.acceptanceCriteria) cautions.push(`Check the issue states acceptance criteria and keep the PR inside them: "${policy.acceptanceCriteria}"`);
      if (!assignees.length && policy.claimFirst) cautions.push(`Comment on the issue before you start: "${policy.claimFirst}"`);
    }
  } else {
    if (policy.issueFirst) cautions.push(`This project wants an issue first: "${policy.issueFirst}"`);
    if (policy.requiredLabels?.length) cautions.push(`Pick an issue labelled ${policy.requiredLabels.map((l) => `"${l}"`).join(' or ')} first, then rerun with --issue N.`);
  }

  if (facts.fork && facts.fork.behindBy > 0) cautions.push(`Your fork ${facts.fork.name} is ${facts.fork.behindBy} commit(s) behind; sync before you branch.`);

  const verdict = blockers.length ? 'stop' : cautions.length ? 'ask-first' : 'go';
  return { verdict, blockers, cautions, policy, steps: contributionSteps(facts, policy) };
}

/** The commands a human runs, in order. None of them runs here. */
export function contributionSteps(facts, policy) {
  const slug = facts.slug;
  const n = facts.issue && !facts.issue.error && !facts.issue.missing ? Number(facts.issue.number || 0) || null : null;
  const steps = [];
  if (!facts.fork || !facts.fork.name) steps.push(`gh repo fork ${slug} --clone`);
  else steps.push(`gh repo sync ${facts.fork.name} --source ${slug}`);
  steps.push(`git switch -c ${n ? `fix/${n}-short-name` : 'fix/short-name'}`);
  const commit = ['git commit'];
  if (policy?.dco) commit.push('-s');
  if (policy?.signedCommits) commit.push('-S');
  commit.push(policy?.conventional ? '-m "fix(scope): what changed"' : '-m "Fix <what> in <where>"');
  if (policy?.changesets) steps.push('pnpm changeset   # or npx changeset: describe the change for the release notes');
  steps.push(commit.join(' '));
  steps.push('git push -u origin HEAD');
  steps.push(`gh pr create --repo ${slug} --draft --body-file pr-body.md   # draft first; mark ready after CI passes`);
  return steps;
}

/**
 * Builds a PR body that meets the detected rules. The repository's own template, when present,
 * follows the RepoKeel skeleton with control and bidi characters stripped.
 */
export function buildPrBody(facts, policy, opts = {}) {
  const aiAssisted = opts.aiAssisted !== false;
  const lines = ['## Summary', '', '<One or two sentences: what changes for the user, and why.>', ''];
  const n = opts.issue || (facts.issue && !facts.issue.error ? facts.issue.number : null);
  if (n) lines.push(`Fixes #${n}`, '');
  lines.push('## Testing', '', 'List each command actually run and its observed result. State which checks were not run.', '');
  if (aiAssisted || policy?.ai === 'disclose') {
    lines.push('## AI assistance', '', 'Describe which tools and models helped with which parts, or state that none were used.', '');
  }
  const checks = [];
  if (policy?.dco) checks.push('- [ ] Every commit has Signed-off-by (git commit -s)');
  if (policy?.cla) checks.push('- [ ] CLA signed');
  if (policy?.tests) checks.push('- [ ] Tests added or updated');
  if (policy?.changesets) checks.push('- [ ] Changeset added');
  if (checks.length) lines.push('## Checklist', '', ...checks, '');
  if (facts.template?.text) {
    const clean = stripUnsafe(facts.template.text.slice(0, 4000));
    lines.push(`<!-- Repository template (${facts.template.path}); fill it in and delete what does not apply. -->`, '', clean.trim(), '');
  }
  return lines.join('\n');
}
