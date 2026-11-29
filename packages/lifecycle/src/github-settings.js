/**
 * @fileoverview Read-only check of a GitHub repository's public-facing settings: About box, social
 * preview, community files, security reporting, branch and tag rules, release immutability.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Facts come from the REST and GraphQL APIs through an injected runner. A null field or an
 * HTTP 403/404 means "not visible with this token", never "off": GitHub hides admin-only
 * settings (security_and_analysis, delete_branch_on_merge, immutable-releases) from other users.
 * Fix commands are printed for a human to run; nothing here writes.
 */

import { runGh } from './gh-runner.js';

const STAGE_RANK = { seed: 0, public: 1, community: 2, governed: 3 };
const GRAPHQL = 'query($owner:String!,$name:String!){repository(owner:$owner,name:$name){usesCustomOpenGraphImage openGraphImageUrl isSecurityPolicyEnabled hasDiscussionsEnabled}}';

const known = (r) => (r && r.ok ? r.data : undefined);
const hidden = (r) => r && (r.status === 'forbidden' || r.status === 'not-found' || r.status === 'auth');

/**
 * Collects facts with read-only calls. `run` defaults to runGh; tests inject a fake.
 * @returns {object} facts; a field is undefined when the call failed or was hidden
 */
export function collectGithubSettings(slug, run = runGh) {
  const [owner, name] = slug.split('/');
  const repoRes = run(['api', `repos/${slug}`]);
  const repo = known(repoRes);
  if (!repo) return { slug, error: repoRes.status, errorText: repoRes.error };
  const branch = repo.default_branch || 'main';
  const gql = known(run(['api', 'graphql', '-f', `query=${GRAPHQL}`, '-F', `owner=${owner}`, '-F', `name=${name}`]));
  const community = known(run(['api', `repos/${slug}/community/profile`]));
  const pvrRes = run(['api', `repos/${slug}/private-vulnerability-reporting`]);
  const rulesRes = run(['api', `repos/${slug}/rules/branches/${encodeURIComponent(branch)}`]);
  const branchRes = run(['api', `repos/${slug}/branches/${encodeURIComponent(branch)}`]);
  const rulesetsRes = run(['api', `repos/${slug}/rulesets?includes_parents=true`]);
  const releasesRes = run(['api', `repos/${slug}/releases?per_page=5`]);
  return {
    slug,
    repo,
    branch,
    graph: gql?.data?.repository,
    community,
    privateReporting: known(pvrRes)?.enabled,
    privateReportingHidden: hidden(pvrRes),
    branchRules: Array.isArray(known(rulesRes)) ? known(rulesRes) : undefined,
    // Classic protection: anyone can see the flag; only admins can read what it enforces.
    classicProtected: known(branchRes)?.protected,
    rulesets: Array.isArray(known(rulesetsRes)) ? known(rulesetsRes) : undefined,
    releases: Array.isArray(known(releasesRes)) ? known(releasesRes) : undefined
  };
}

function finding(id, severity, message, fix, minStage = 'seed') {
  return { id, severity, message, fix, minStage };
}

/**
 * Turns facts into findings. Each finding names a fix a human runs (gh command or Settings path).
 * @param {object} facts from collectGithubSettings
 * @param {{stage?: string}} [opts]
 */
export function checkGithubSettings(facts, opts = {}) {
  const stage = STAGE_RANK[opts.stage] ?? STAGE_RANK.public;
  const out = [];
  const r = facts.repo;
  const slug = facts.slug;
  if (!r) return [finding('GH_REPO_UNREADABLE', 'error', `Cannot read ${slug} (${facts.error || 'unknown error'}).`, 'Check the name, then gh auth status.')];

  if (r.archived) out.push(finding('GH_ARCHIVED', 'info', 'The repository is archived (read-only).', `Unarchive only if you will maintain it: gh repo unarchive ${slug}`));
  if (r.fork) out.push(finding('GH_IS_FORK', 'info', `This is a fork of ${r.parent?.full_name || 'another repository'}; search shows the parent first.`, 'Send fixes upstream; detach the fork (GitHub Support) only if it is now its own project.'));

  // About box: what people see before they open the README.
  if (!r.description) out.push(finding('GH_NO_DESCRIPTION', 'error', 'No description; search results and link cards show nothing.', `gh repo edit ${slug} --description "<what it does, for whom, in one line>"`));
  else if (r.description.length > 160) out.push(finding('GH_LONG_DESCRIPTION', 'warning', `Description is ${r.description.length} characters; cards cut it near 160.`, 'Shorten it to one plain sentence.'));
  const topics = Array.isArray(r.topics) ? r.topics : [];
  if (topics.length === 0) out.push(finding('GH_NO_TOPICS', 'warning', 'No topics; the repository is missing from topic pages and filters.', `gh repo edit ${slug} --add-topic <topic> (up to 20; run repokeel geo for ideas)`));
  else if (topics.length < 3) out.push(finding('GH_FEW_TOPICS', 'info', `Only ${topics.length} topic(s).`, 'Add the language, the problem domain and the main framework as topics.'));
  if (!r.homepage) out.push(finding('GH_NO_HOMEPAGE', 'info', 'No website link in the About box.', `gh repo edit ${slug} --homepage <docs or demo URL>`, 'public'));
  if (!r.license || !r.license.spdx_id || r.license.spdx_id === 'NOASSERTION') {
    out.push(finding('GH_NO_LICENSE', r.private ? 'info' : 'error', 'GitHub detects no license, so nobody may legally reuse the code.', 'Add a LICENSE file from https://choosealicense.com (GitHub must detect it; keep the text unmodified).'));
  }

  // Social preview: GitHub has no API to upload it, so the fix is manual.
  if (facts.graph && facts.graph.usesCustomOpenGraphImage === false) {
    out.push(finding('GH_NO_SOCIAL_PREVIEW', 'warning', 'Links to this repository show the generic GitHub card.', 'repokeel identity social, then Settings > General > Social preview > Upload (1280x640 PNG, under 1 MB).', 'public'));
  }

  // Community files, as GitHub counts them.
  const files = facts.community?.files;
  if (files) {
    const missing = [];
    if (!files.readme) missing.push('README');
    if (!files.contributing) missing.push('CONTRIBUTING');
    if (!files.code_of_conduct && !files.code_of_conduct_file) missing.push('CODE_OF_CONDUCT');
    if (!files.issue_template) missing.push('issue templates');
    if (!files.pull_request_template) missing.push('PR template');
    // 100% means GitHub counts every file; issue forms (YAML) can leave issue_template null anyway.
    if (missing.length && facts.community.health_percentage !== 100) {
      out.push(finding('GH_COMMUNITY_GAPS', stage >= STAGE_RANK.community ? 'warning' : 'info',
        `Community profile ${facts.community.health_percentage ?? '?'}%; missing: ${missing.join(', ')}.`, 'repokeel plan --stage community shows the files RepoKeel can write.', 'public'));
    }
  }

  // Security: a private channel for reports, and a policy that says how to use it.
  if (facts.graph && facts.graph.isSecurityPolicyEnabled === false) {
    out.push(finding('GH_NO_SECURITY_POLICY', 'warning', 'No SECURITY.md, so reporters do not know where to send a vulnerability.', 'Add SECURITY.md (repokeel plan --stage public writes one).', 'public'));
  }
  if (facts.privateReporting === false) {
    out.push(finding('GH_NO_PRIVATE_REPORTING', 'warning', 'Private vulnerability reporting is off; reporters may open a public issue instead.', `gh api -X PUT repos/${slug}/private-vulnerability-reporting (needs admin)`, 'public'));
  }
  const sa = r.security_and_analysis;
  if (sa) {
    if (sa.secret_scanning?.status === 'disabled') out.push(finding('GH_SECRET_SCANNING_OFF', 'warning', 'Secret scanning is off.', 'Settings > Code security > Secret scanning > Enable.', 'public'));
    if (sa.secret_scanning_push_protection?.status === 'disabled') out.push(finding('GH_PUSH_PROTECTION_OFF', 'warning', 'Push protection is off, so a leaked token can reach the default branch.', 'Settings > Code security > Push protection > Enable.', 'public'));
    if (sa.dependabot_security_updates?.status === 'disabled') out.push(finding('GH_DEPENDABOT_UPDATES_OFF', 'info', 'Dependabot security updates are off.', 'Settings > Code security > Dependabot security updates > Enable.', 'public'));
  }

  // Default branch: rules apply to everyone, classic protection to admins only via settings.
  if (Array.isArray(facts.branchRules)) {
    const types = new Set(facts.branchRules.map((x) => x.type));
    if (!types.has('pull_request') && facts.classicProtected !== true && stage >= STAGE_RANK.community) {
      out.push(finding('GH_NO_PR_RULE', 'warning', `Anyone with write access can push straight to ${facts.branch}.`, `Add a branch ruleset on ${facts.branch} that requires a pull request (Settings > Rules > Rulesets).`, 'community'));
    }
    if (!types.has('non_fast_forward') && !types.has('deletion') && facts.classicProtected !== true && stage >= STAGE_RANK.community) {
      out.push(finding('GH_BRANCH_REWRITABLE', 'info', `${facts.branch} has no ruleset blocking force-push or deletion.`, 'Add "Block force pushes" and "Restrict deletions" to the branch ruleset.', 'community'));
    }
    if (!types.has('required_status_checks') && facts.classicProtected !== true && stage >= STAGE_RANK.governed) {
      out.push(finding('GH_NO_REQUIRED_CHECKS', 'warning', 'No status check is required before merge.', 'Require the CI job in the branch ruleset.', 'governed'));
    }
  }

  // Releases: immutable releases (GA 2025-10-28) stop a tag or asset from changing after publish.
  const published = (facts.releases || []).filter((x) => !x.draft);
  if (published.length) {
    const latest = published[0];
    if (latest.immutable === false) {
      out.push(finding('GH_RELEASE_MUTABLE', stage >= STAGE_RANK.governed ? 'warning' : 'info', `Release ${latest.tag_name} is mutable: its tag and assets can be replaced after people download them.`, 'Settings > General > Releases > Enable release immutability; check with gh release verify <tag>.', 'public'));
    }
    const tagRuleset = (facts.rulesets || []).some((x) => x.target === 'tag' && x.enforcement === 'active');
    if (facts.rulesets && !tagRuleset && stage >= STAGE_RANK.governed) {
      out.push(finding('GH_TAGS_UNPROTECTED', 'info', 'No active tag ruleset is visible; a version tag may be moved or deleted.', 'Add a tag ruleset for v* that restricts updates and deletions.', 'governed'));
    }
  }

  if (r.has_discussions === false && stage >= STAGE_RANK.community) {
    out.push(finding('GH_NO_DISCUSSIONS', 'info', 'Discussions are off, so questions arrive as issues.', `gh repo edit ${slug} --enable-discussions`, 'community'));
  }
  if (r.delete_branch_on_merge === false) {
    out.push(finding('GH_KEEP_MERGED_BRANCHES', 'info', 'Merged branches stay behind and pile up.', `gh repo edit ${slug} --delete-branch-on-merge`, 'public'));
  }
  return out.filter((x) => STAGE_RANK[x.minStage] <= stage || x.severity === 'error');
}

/** Lists the settings this token could not see, so the report never reads hidden as off. */
export function unknownSettings(facts) {
  const r = facts.repo || {};
  const out = [];
  if (r.security_and_analysis == null) out.push('secret scanning and push protection (admin only)');
  if (r.delete_branch_on_merge == null) out.push('delete branch on merge (admin only)');
  if (facts.privateReporting === undefined) out.push('private vulnerability reporting');
  if (!facts.graph) out.push('social preview and security policy (GraphQL failed)');
  if (!facts.branchRules) out.push(`rules on ${facts.branch || 'the default branch'}`);
  if (facts.classicProtected === true) out.push(`what classic protection on ${facts.branch} enforces (admin only; rulesets are visible, classic rules are not)`);
  return out;
}
