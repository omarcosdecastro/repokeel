// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import { marketplace, noOverlap, publish, repo, slot } from '../../../scripts/release/state.mjs';
import { review } from '../../../scripts/release/review.mjs';

const previous = 'v1.0.0', tag = 'v1.0.1', sha = 'a'.repeat(40);
const pr = { number: 8, title: 'release', labels: [], base: { ref: 'main' },
  head: { ref: slot(previous), repo: { full_name: repo } }, merged_at: '2026-01-01', merge_commit_sha: sha };

function fixture() {
  const writes = [];
  const tags = { [previous]: 'b'.repeat(40) };
  let latest = previous;
  const hub = {
    pulls: () => [], main: () => sha, tag: t => tags[t] || null,
    latest: () => ({ tag_name: latest, target_commitish: tags[latest], prerelease: false, draft: false }),
    api(path, ...args) {
      if (path === 'commits/' + sha + '/pulls') return [pr];
      assert.deepEqual(args.slice(0, 2), ['-X','POST']);
      writes.push(path);
      if (path === 'git/refs') {
        assert.ok(args.includes('ref=refs/tags/' + tag) && args.includes('sha=' + sha));
        assert.equal(tags[tag], undefined);
        tags[tag] = sha;
      } else {
        assert.equal(path, 'releases');
        assert.ok(args.includes('tag_name=' + tag) && args.includes('target_commitish=' + sha));
        latest = tag;
      }
    }
  };
  const opts = { hub, sha, tag, previous, checks: () => [11,12,13], write: true, listed: async t => t === previous };
  return { opts, writes, tags, hub };
}

test('release tooling branches can keep the version and do not reserve a release', () => {
  for (const branch of ['codex/release-flow', 'release/docs']) {
    review({ previous, candidate: previous, branch });
    noOverlap([{ ...pr, head: { ref: branch } }]);
    assert.throws(() => review({ previous, candidate: tag, branch }), /shared release slot/);
  }
});

test('dedicated and versioned release branches must bump and reserve a release', () => {
  for (const branch of ['release', 'codex/release-v0.13.0', 'codex/release-after-v0.13.1', 'release/1.2.3']) {
    assert.throws(() => review({ previous, candidate: previous, branch }), /must change/);
    assert.throws(() => noOverlap([{ ...pr, head: { ref: branch } }]), /#8/);
  }
  assert.throws(() => noOverlap([{ ...pr, head: { ref: 'other' }, title: 'Prepare RepoKeel v1.2.3' }]), /#8/);
});

test('the legacy drafts cannot coexist and only the current release slot may bump metadata', () => {
  const { hub } = fixture();
  const args = { previous, candidate: tag, number: pr.number, branch: pr.head.ref, hub };
  hub.pulls = () => [pr];
  review(args);
  assert.throws(() => review({ ...args, branch: 'codex/release-v1.0.1' }));
  assert.throws(() => review({ ...args, candidate: 'v0.9.0' }));
  hub.pulls = () => [pr, { ...pr, number: 47, head: { ref: 'codex/release-v0.13.0' }, draft: true }];
  assert.throws(() => review(args), /#47/);
  assert.throws(() => noOverlap([{ ...pr, head: {ref:'other'}, labels:[{name:'release'}] }]));
});

test('no writes on failed checks, main drift, previous listing gap, tag conflict or competing draft', async () => {
  for (const change of [
    f => { f.opts.write = false; },
    f => { f.opts.checks = () => [1,2]; },
    f => { f.opts.checks = () => [1,2,2]; },
    f => { f.hub.pulls = () => [pr]; },
    f => { f.tags[tag] = 'f'.repeat(40); },
    f => { f.opts.listed = async () => false; },
    f => { f.opts.checks = () => { throw new Error('missing proof'); }; },
    f => { f.opts.checks = () => { f.hub.main = () => 'f'.repeat(40); return [1,2,3]; }; },
    f => { f.hub.api = () => [{ ...pr, merged_at: null }]; }
  ]) {
    const f = fixture();
    change(f);
    await assert.rejects(publish(f.opts));
    assert.deepEqual(f.writes, []);
  }
});

test('same-SHA retries resume after tag creation and never republish a pending Marketplace entry', async () => {
  const { opts, writes, tags } = fixture();
  tags[tag] = sha;
  assert.equal((await publish(opts)).marketplace, 'pending');
  assert.equal((await publish(opts)).marketplace, 'pending');
  opts.listed = async () => true;
  assert.equal((await publish({ ...opts, write:false })).marketplace, 'verified');
  assert.deepEqual(writes, ['releases']);
});

test('normal publication pins both writes to the reviewed merge', async () => {
  const { opts, writes } = fixture();
  opts.listed = async () => true;
  assert.equal((await publish(opts)).marketplace, 'verified');
  assert.deepEqual(writes, ['git/refs', 'releases']);
});

test('public Latest alone is insufficient and page format drift fails closed', () => {
  const release = { tagName:tag, isPrerelease:false };
  function page(releases, latestRelease = release) {
    const payload = { loggedIn:false, action:{ownerLogin:'omarcosdecastro',slug:'repokeel-repository-audit'},
      releaseData:{ latestRelease, releases } };
    return '<script data-target="react-app.embeddedData">' + JSON.stringify({payload}) + '</script>';
  }
  assert.equal(marketplace(page([]),tag),false);
  assert.equal(marketplace(page([release]),tag),true);
  assert.equal(marketplace(page([release],{...release,tagName:previous}),tag),false);
  assert.throws(() => marketplace('unavailable',tag));
});
