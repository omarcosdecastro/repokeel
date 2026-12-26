// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
// Release state belongs to this repository, never to repositories the Action audits.
import { setTimeout as delay } from 'node:timers/promises';

export const repo = 'omarcosdecastro/repokeel';
export const listing = 'https://github.com/marketplace/actions/repokeel-repository-audit';
export const stable = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;
export const slot = previous => 'codex/release-after-' + previous;

export class Stop extends Error {}
export function requireState(condition, message) {
  if (!condition) throw new Stop(message);
}

export function checkRepository(git, owner) {
  requireState(owner === undefined || owner === repo, 'Unexpected GitHub repository.');
  const allowed = ['https://github.com/' + repo, 'git@github.com:' + repo];
  for (const flags of [[], ['--push']]) {
    const url = git('remote', 'get-url', ...flags, '--all', 'origin');
    requireState(allowed.includes(url.replace(/\.git$/, '')), 'Check the origin fetch and push URLs.');
  }
}

export function marketplace(html, tag) {
  requireState(typeof html === 'string' && Buffer.byteLength(html) <= 4194304, 'Marketplace page unavailable.');
  const match = /data-target="react-app.embeddedData">([^<]+)<\/script>/.exec(html);
  requireState(match, 'Marketplace format unavailable.');
  const { loggedIn, action, releaseData } = JSON.parse(match[1])?.payload ?? {};
  const valid = r => typeof r?.tagName === 'string' && !!r.tagName.trim() && typeof r.isPrerelease === 'boolean';
  requireState(loggedIn === false && action?.ownerLogin === 'omarcosdecastro' &&
    action.slug === 'repokeel-repository-audit' && valid(releaseData?.latestRelease) &&
    Array.isArray(releaseData.releases) && releaseData.releases.every(valid),
  'Marketplace identity or history unavailable.');
  return releaseData.latestRelease.tagName === tag && releaseData.latestRelease.isPrerelease === false &&
    releaseData.releases.some(r => r.tagName === tag && r.isPrerelease === false);
}

export function isReleaseBranch(branch) {
  return /^(?:codex\/)?release(?:[-/](?:after-)?v?\d+\.\d+\.\d+\b|$)/i.test(branch);
}

export function noOverlap(pulls, except) {
  requireState(Array.isArray(pulls), 'Open PR inventory unavailable.');
  const other = pulls.find(p => p.number !== except && p.base.ref === 'main' &&
    (isReleaseBranch(p.head.ref) ||
     /^(?:chore:\s*)?(?:prepare\s+)?(?:repokeel\s+)?v?\d+\.\d+\.\d+\b/i.test(p.title) ||
     p.labels.some(label => label.name === 'release')));
  if (other) throw new Stop('Release already in review. Check PR #' + Number(other.number) + '.');
}

export function github(gh) {
  function api(path, ...options) {
    return JSON.parse(gh('api', 'repos/' + repo + '/' + path, ...options));
  }
  return {
    api,
    main: () => api('git/ref/heads/main').object.sha,
    pulls: () => api('pulls?state=open&base=main&per_page=100', '--paginate', '--slurp').flat(),
    latest: () => api('releases/latest'),
    tag(tag) {
      const refs = api('git/matching-refs/tags/' + tag);
      const ref = refs.find(r => r.ref === 'refs/tags/' + tag);
      if (!ref) return null;
      let object = ref.object;
      if (object.type === 'tag') object = api('git/tags/' + object.sha).object;
      requireState(object.type === 'commit' && /^[a-f0-9]{40}$/.test(object.sha), 'Unexpected tag type.');
      return object.sha;
    }
  };
}

// Validate both the release record and the dereferenced tag.
export function validPrevious(tag, sha, latest) {
  requireState(Number.isSafeInteger(latest.id) && latest.id > 0 && stable.test(tag) && latest.tag_name === tag && latest.draft === false &&
    latest.prerelease === false && latest.target_commitish === sha && !!sha,
  'Previous release and tag disagree. Finish the previous release first.');
}

export async function confirmMarketplace({ hub, tag, sha, tagSha = sha, releaseId, listed, sleep = delay }) {
  requireState(Number.isSafeInteger(releaseId) && releaseId > 0, 'Missing release ID.');
  function unchanged() {
    requireState(hub.main() === sha && hub.tag(tag) === tagSha, 'Main or tag changed.');
    const latest = hub.latest();
    validPrevious(tag, tagSha, latest);
    requireState(latest.id === releaseId, 'Release ID changed.');
  }

  let marketplaceAttempts = 0;
  for (const wait of [0, 5000, 10000, 20000]) {
    if (wait) await sleep(wait);
    unchanged();
    const visible = await listed(tag, ++marketplaceAttempts);
    unchanged();
    requireState(typeof visible === 'boolean', 'Marketplace status unavailable.');
    if (visible) return { marketplace: 'verified', marketplaceAttempts };
  }
  return { marketplace: 'pending', marketplaceAttempts };
}

// The combined scanner and codemap contract starts at v0.16.0.
export function releaseEvidence(tag, sha, releaseId, evidence) {
  requireState(stable.test(tag) && tag.length <= 65 && /^[a-f0-9]{40}$/.test(sha) &&
    Number.isSafeInteger(releaseId) && releaseId > 0, 'Invalid validation target.');
  const [major, minor] = tag.slice(1).split('.').map(BigInt);
  if (major === 0n && minor < 16n) return { validation: 'not-applicable' };
  let run;
  try {
    run = evidence({ tag, sha, releaseId });
  } catch {
    throw new Stop('Cannot verify downstream release evidence. Check the validation workflow and release identity.');
  }
  if (run === null) return { validation: 'pending' };
  requireState(Number.isSafeInteger(run) && run > 0, 'Invalid downstream run.');
  return { validation: 'verified', validationRun: run };
}

export function requirePreviousEvidence(latest, evidence) {
  const proof = releaseEvidence(latest.tag_name, latest.target_commitish, latest.id, evidence);
  requireState(proof.validation !== 'pending', 'Previous release validation is pending.');
  return proof.validationRun;
}

// No retries may move a tag, republish a different commit or silently promote an older release.
export async function publish({ hub, tag, sha, previous, checks, listed, write, sleep, evidence }) {
  const current = () => requireState(hub.main() === sha, 'Main changed. Restart from the current main.');
  current();
  noOverlap(hub.pulls());
  const latest = hub.latest();
  const previousTarget = latest.target_commitish;
  let releaseId = latest.id;
  let previousRun;
  const existing = hub.tag(tag);
  requireState(!existing || existing === sha, 'Tag conflict. Published tags are immutable.');
  if (latest.tag_name !== tag) {
    validPrevious(previous, hub.tag(previous), latest);
    requireState(await listed(previous), 'Previous Marketplace publication is incomplete.');
    requireState(write === true, 'Release not published.');
    previousRun = requirePreviousEvidence(latest, evidence);
    const prs = hub.api('commits/' + sha + '/pulls');
    requireState(prs.some(p => p.merged_at && p.merge_commit_sha === sha && p.base.ref === 'main' &&
      p.head.repo?.full_name === repo && p.head.ref === slot(previous)), 'Expected the merged release PR on main.');
  } else validPrevious(tag, existing, latest);
  const runs = checks(sha);
  requireState(Array.isArray(runs) && runs.length === 3 && new Set(runs).size === 3 &&
    runs.every(n => Number.isSafeInteger(n) && n > 0), 'Incomplete workflow proof.');
  if (latest.tag_name !== tag) {
    function beforeWrite(expectedTag) {
      // The checks and the tag write can outlive a downstream rerun.
      requireState(requirePreviousEvidence(latest, evidence) === previousRun,
        'Previous validation run changed. Verify again before publishing.');
      noOverlap(hub.pulls());
      const prior = hub.latest();
      validPrevious(previous, hub.tag(previous), prior);
      requireState(prior.id === releaseId && prior.target_commitish === previousTarget,
        'Previous release changed.');
      requireState(hub.tag(tag) === expectedTag, 'Candidate tag changed.');
      current();
    }
    if (existing === null) {
      beforeWrite(null);
      hub.api('git/refs', '-X', 'POST', '-f', 'ref=refs/tags/' + tag, '-f', 'sha=' + sha);
    }
    beforeWrite(sha);
    const created = hub.api('releases', '-X', 'POST', '-f', 'tag_name=' + tag, '-f', 'target_commitish=' + sha,
      '-f', 'name=RepoKeel ' + tag, '-f', 'make_latest=true',
      '-f', 'body=See the [release notes](https://github.com/' + repo + '/blob/' + tag +
        '/CHANGELOG.md) and [changes](https://github.com/' + repo + '/compare/' + previous + '...' + tag + ').');
    releaseId = created.id;
  }
  const result = await confirmMarketplace({ hub, tag, sha, releaseId, listed, sleep });
  // Give a running probe time to finish. Never wait on the editor or repeat writes.
  const waits = result.marketplace === 'verified' ? [0, 10000, 20000, 40000] : [0];
  let proof, validationAttempts = 0;
  for (const wait of waits) {
    if (wait) await (sleep ?? delay)(wait);
    proof = releaseEvidence(tag, sha, releaseId, evidence);
    validationAttempts++;
    const final = hub.latest();
    validPrevious(tag, hub.tag(tag), final);
    requireState(final.id === releaseId && final.target_commitish === sha, 'Release changed during validation.');
    current();
    if (proof.validation !== 'pending') break;
  }
  return { tag, sha, runs, ...result, ...proof, validationAttempts };
}
