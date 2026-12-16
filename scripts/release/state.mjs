// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
// Release state belongs to this repository, never to repositories the Action audits.
export const repo = 'omarcosdecastro/repokeel';
export const listing = 'https://github.com/marketplace/actions/repokeel-repository-audit';
export const stable = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;
export const slot = previous => 'codex/release-after-' + previous;

export class Stop extends Error {}
export function requireState(condition, message) {
  if (!condition) throw new Stop(message);
}

export function marketplace(html, tag) {
  const match = /data-target="react-app.embeddedData">([^<]+)<\/script>/.exec(html);
  requireState(match, 'Marketplace format unavailable.');
  const { loggedIn, action, releaseData } = JSON.parse(match[1]).payload;
  requireState(loggedIn === false && action.ownerLogin === 'omarcosdecastro' &&
    action.slug === 'repokeel-repository-audit' && Array.isArray(releaseData.releases),
  'Marketplace identity or history unavailable.');
  return releaseData.latestRelease?.tagName === tag && releaseData.latestRelease.isPrerelease === false &&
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
  requireState(stable.test(tag) && latest.tag_name === tag && latest.draft === false &&
    latest.prerelease === false && latest.target_commitish === sha && !!sha,
  'Previous release and tag disagree. Finish the previous release first.');
}

// No retries may move a tag, republish a different commit or silently promote an older release.
export async function publish({ hub, tag, sha, previous, checks, listed, write }) {
  const current = () => requireState(hub.main() === sha, 'Main changed. Restart from the current main.');
  current();
  noOverlap(hub.pulls());
  const latest = hub.latest();
  const existing = hub.tag(tag);
  requireState(!existing || existing === sha, 'Tag conflict. Published tags are immutable.');
  if (latest.tag_name !== tag) {
    validPrevious(previous, hub.tag(previous), latest);
    requireState(await listed(previous), 'Previous Marketplace publication is incomplete.');
    requireState(write, 'Release not published.');
    const prs = hub.api('commits/' + sha + '/pulls');
    requireState(prs.some(p => p.merged_at && p.merge_commit_sha === sha && p.base.ref === 'main' &&
      p.head.repo?.full_name === repo && p.head.ref === slot(previous)), 'Expected the merged release PR on main.');
  } else validPrevious(tag, existing, latest);
  const runs = checks(sha);
  requireState(Array.isArray(runs) && runs.length === 3 && new Set(runs).size === 3 &&
    runs.every(n => Number.isSafeInteger(n) && n > 0), 'Incomplete workflow proof.');
  if (latest.tag_name !== tag) {
    noOverlap(hub.pulls());
    current();
    if (!existing) hub.api('git/refs', '-X', 'POST', '-f', 'ref=refs/tags/' + tag, '-f', 'sha=' + sha);
    requireState(hub.tag(tag) === sha && hub.latest().tag_name === previous, 'Release changed. Recheck tag and latest.');
    current();
    hub.api('releases', '-X', 'POST', '-f', 'tag_name=' + tag, '-f', 'target_commitish=' + sha,
      '-f', 'name=RepoKeel ' + tag, '-f', 'make_latest=true',
      '-f', 'body=See the [release notes](https://github.com/' + repo + '/blob/' + tag +
        '/CHANGELOG.md) and [changes](https://github.com/' + repo + '/compare/' + previous + '...' + tag + ').');
  }
  validPrevious(tag, hub.tag(tag), hub.latest());
  const visible = await listed(tag);
  current();
  return { tag, sha, runs, marketplace: visible ? 'verified' : 'pending' };
}
