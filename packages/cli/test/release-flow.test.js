// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRepository, marketplace, noOverlap, publish, repo, slot } from '../../../scripts/release/state.mjs';
import { review } from '../../../scripts/release/review.mjs';
import { verifyEvidence } from '../../../scripts/release/evidence.mjs';

const previous = 'v1.0.0', tag = 'v1.0.1', sha = 'a'.repeat(40);
const pr = { number: 8, title: 'release', labels: [], base: { ref: 'main' },
  head: { ref: slot(previous), repo: { full_name: repo } }, merged_at: '2026-01-01', merge_commit_sha: sha };

function fixture() {
  const writes = [];
  const tags = { [previous]: 'b'.repeat(40) };
  let latest = previous;
  const hub = {
    pulls: () => [], main: () => sha, tag: t => tags[t] || null,
    latest: () => ({ id: latest === previous ? 1 : 2, tag_name: latest, target_commitish: tags[latest], prerelease: false, draft: false }),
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
        return hub.latest();
      }
    }
  };
  const opts = { evidence: () => 42, sleep: async () => {}, hub, sha, tag, previous, checks: () => [11,12,13], write: true, listed: async t => t === previous };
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
  for (const invalid of ['', 'unavailable', page([release]) + ' '.repeat(4194304),
    page([release]).replace('omarcosdecastro', 'other'), page([]).replace('repokeel-repository-audit', 'other'),
    page([]).replace('"loggedIn":false', '"loggedIn":true'), page([], null), page([null]),
    page([{ ...release, isPrerelease: 'false' }]), page([], { ...release, tagName: ' ' })]) {
    assert.throws(() => marketplace(invalid, tag));
  }
});

test('only the listing retries until both Latest and history agree', async () => {
  for (const successAt of [1, 2, 4, Infinity]) {
    const { opts, writes } = fixture();
    const waits = [], attempts = [];
    let checks = 0;
    opts.checks = () => { checks++; return [11,12,13]; };
    opts.sleep = async ms => waits.push(ms);
    opts.listed = async (t, attempt) => {
      if (t === previous) return true;
      assert.equal(t, tag);
      attempts.push(attempt);
      return attempt === successAt;
    };
    const result = await publish(opts);
    const count = Math.min(4, successAt);
    assert.equal(result.marketplaceAttempts, count);
    assert.equal(result.marketplace, successAt <= 4 ? 'verified' : 'pending');
    assert.deepEqual(waits, [5000,10000,20000].slice(0, count - 1));
    assert.deepEqual(attempts, [1,2,3,4].slice(0, count));
    assert.equal(checks, 1);
    assert.deepEqual(writes, ['git/refs', 'releases']);
  }
});

test('verification rejects release drift during a read or wait without publishing again', async () => {
  for (const duringRead of [true, false]) {
    for (const change of [
      f => { f.hub.main = () => 'f'.repeat(40); },
      f => { f.tags[tag] = 'f'.repeat(40); },
      f => { const latest = f.hub.latest(); f.hub.latest = () => ({ ...latest, id: 3 }); },
      f => { const latest = f.hub.latest(); f.hub.latest = () => ({ ...latest, tag_name: previous }); }
    ]) {
      const f = fixture();
      await publish({ ...f.opts, listed: async () => true });
      let reads = 0;
      const listed = async () => {
        reads++;
        if (duringRead) change(f);
        return duringRead;
      };
      await assert.rejects(publish({ ...f.opts, write: false, listed, sleep: async () => change(f) }),
        /changed|disagree/);
      assert.equal(reads, 1);
      assert.deepEqual(f.writes, ['git/refs', 'releases']);
    }
  }
});

test('transport and malformed listing failures never trigger a wait', async () => {
  const { opts, writes } = fixture();
  await publish({ ...opts, listed: async () => true });
  let waits = 0;
  for (const listed of [
    async () => { throw new Error('transport'); },
    async () => marketplace('invalid', tag),
    async () => undefined
  ]) {
    await assert.rejects(publish({ ...opts, write: false, listed, sleep: async () => waits++ }),
      /transport|Marketplace/);
  }
  assert.equal(waits, 0);
  assert.deepEqual(writes, ['git/refs', 'releases']);
});

test('release checkout requires canonical fetch, push and Actions repository identities', () => {
  const url = 'https://github.com/' + repo;
  const remote = (fetch, push) => (...args) => {
    assert.deepEqual(args.slice(-2), ['--all', 'origin']);
    return args.includes('--push') ? push : fetch;
  };
  checkRepository(remote(url, url), repo);
  checkRepository(remote(url + '.git', 'git@github.com:' + repo + '.git'));
  for (const invalid of ['', 'https://github.com/fork/repokeel', url + '-other', url + '\n' + url, 'a'.repeat(8192)]) {
    assert.throws(() => checkRepository(remote(invalid, url)), /origin/);
    assert.throws(() => checkRepository(remote(url, invalid)), /origin/);
    assert.throws(() => checkRepository(remote(url, url), invalid), /repository/);
  }
});

test('only explicit boolean true permits publication', async () => {
  for (const write of [undefined, null, false, 'true', 'false', 1, {}]) {
    const f = fixture();
    await assert.rejects(publish({ ...f.opts, write }), /not published/);
    assert.deepEqual(f.writes, []);
  }
});

test('drift after workflow proof or tag creation blocks the next write', async () => {
  for (const afterTag of [false, true]) {
    for (const change of [
      f => { f.hub.pulls = () => [pr]; },
      f => { f.hub.main = () => 'd'.repeat(40); },
      f => { f.tags[tag] = 'd'.repeat(40); },
      f => { f.tags[previous] = 'd'.repeat(40); },
      ...[{ id: 3 }, { id: null }, { target_commitish: sha }, { draft: true }, { prerelease: true }].map(
        patch => f => { const prior = f.hub.latest(); f.hub.latest = () => ({ ...prior, ...patch }); })
    ]) {
      const f = fixture();
      const api = f.hub.api;
      f.hub.api = (path, ...args) => {
        const result = api(path, ...args);
        if (afterTag && path === 'git/refs') change(f);
        return result;
      };
      if (!afterTag) f.opts.checks = () => { change(f); return [1,2,3]; };
      await assert.rejects(publish(f.opts), /changed|disagree|#8/);
      assert.deepEqual(f.writes, afterTag ? ['git/refs'] : []);
    }
  }
});

test('combined validation binds both generations and never republishes while waiting', async () => {
  const { opts, writes } = fixture();
  const seen = [];
  opts.listed = async () => true;
  opts.evidence = target => {
    seen.push(target);
    return target.tag === previous ? 41 : null;
  };
  const result = await publish(opts);
  assert.equal(result.validation, 'pending');
  assert.equal(result.validationAttempts, 4);
  assert.deepEqual(seen, [...Array(3).fill({ tag: previous, sha: 'b'.repeat(40), releaseId: 1 }),
    ...Array(4).fill({ tag, sha, releaseId: 2 })]);
  assert.equal((await publish(opts)).validation, 'pending');
  const verified = await publish({ ...opts, write: false, evidence: () => 42 });
  assert.equal(verified.validation, 'verified');
  assert.equal(verified.validationRun, 42);
  assert.deepEqual(writes, ['git/refs', 'releases']);
});

test('each missing receipt blocks publication and keeps an existing release pending', async () => {
  const contexts = ['coverage-codemap', 'release-contract-v18', 'sharing-v20', 'pipeline-v21', 'map-snapshot-v22'];
  for (const missing of contexts) {
    const { opts, writes, tags } = fixture();
    const waits = [];
    opts.sleep = async ms => waits.push(ms);
    opts.listed = async () => true;
    opts.evidence = target => verifyEvidence(target, (command, route) => {
      assert.equal(command, 'api');
      assert.ok(route.endsWith('/statuses?per_page=100'));
      const partial = contexts.filter(context => context !== missing);
      return JSON.stringify([partial.map((context, i) => ({
        context: 'repokeel/' + context + '/' + target.tag, id: partial.length - i, state: 'success',
        creator: { login: 'github-actions[bot]', type: 'Bot', id: 41898282 },
        description: target.releaseId + '@' + target.sha, created_at: '2026-12-24T14:25:53Z',
        target_url: 'https://github.com/omarcosdecastro/repokeel-codeql-validation/actions/runs/42'
      }))]);
    });
    await assert.rejects(publish(opts), /Previous release validation is pending/, missing);
    assert.deepEqual(writes, []);
    assert.deepEqual(waits, []);

    tags[tag] = sha;
    await assert.rejects(publish(opts), /Previous release validation is pending/, missing);
    assert.deepEqual(writes, []);
    assert.equal(tags[tag], sha);

    opts.hub.latest = () => ({ id: 2, tag_name: tag, target_commitish: sha, prerelease: false, draft: false });
    const result = await publish({ ...opts, write: false });
    assert.equal(result.validation, 'pending');
    assert.equal(result.validationRun, undefined);
    assert.deepEqual(waits, [10000, 20000, 40000]);
    assert.deepEqual(writes, []);
  }
});

test('missing or invalid prior evidence blocks writes and keeps API errors private', async () => {
  for (const evidence of [undefined, () => null, () => false, () => 0, () => '42',
    () => { throw new Error('PRIVATE'); }]) {
    const { opts, writes } = fixture();
    await assert.rejects(publish({ ...opts, evidence }), /downstream|validation is pending/);
    assert.deepEqual(writes, []);
  }
});

test('a valid external receipt cannot hide release drift during verification', async () => {
  for (const change of [
    f => { f.hub.main = () => 'c'.repeat(40); },
    f => { f.tags[tag] = 'd'.repeat(40); },
    f => { const latest = f.hub.latest(); f.hub.latest = () => ({ ...latest, id: 4 }); }
  ]) {
    const f = fixture();
    f.opts.listed = async () => true;
    await publish(f.opts);
    await assert.rejects(publish({ ...f.opts, write: false, evidence: () => {
      change(f);
      return 42;
    }}), /changed|disagree/);
    assert.deepEqual(f.writes, ['git/refs', 'releases']);
  }
});

test('one bounded read loop covers delayed validation and stops on identity errors', async () => {
  const { opts, writes } = fixture();
  const waits = [];
  opts.sleep = async ms => waits.push(ms);
  opts.listed = async () => true;
  opts.evidence = target => target.tag === previous || waits.length === 2 ? 53 : null;
  const result = await publish(opts);
  assert.equal(result.validationRun, 53);
  assert.deepEqual(waits, [10000, 20000]);
  await assert.rejects(publish({ ...opts, write: false, evidence: () => {
    throw new Error('PRIVATE');
  }}), /Cannot verify downstream/);
  assert.equal(waits.length, 2);
  assert.deepEqual(writes, ['git/refs', 'releases']);
});

test('recheck the previous validation run before each write, including tag recovery', async () => {
  for (const stage of ['before-tag', 'after-tag', 'existing-tag']) {
    for (const replacement of [null, 77, 'failed']) {
      const { opts, writes, tags } = fixture();
      if (stage === 'existing-tag') tags[tag] = sha;
      let changed = false;
      opts.checks = () => { changed = stage !== 'after-tag'; return [1, 2, 3]; };
      opts.evidence = target => {
        if (target.tag !== previous || (!changed && !writes.length)) return 42;
        if (replacement === 'failed') throw new Error('PRIVATE');
        return replacement;
      };
      await assert.rejects(publish(opts), /validation is pending|Cannot verify downstream|validation run changed/);
      assert.deepEqual(writes, stage === 'after-tag' ? ['git/refs'] : []);
      assert.equal(tags[tag], stage === 'before-tag' ? undefined : sha);
      // A retry uses the same tag, and the false start never published a release.
      await publish({ ...opts, evidence: () => 77 });
      assert.deepEqual(writes, stage === 'existing-tag' ? ['releases'] : ['git/refs', 'releases']);
    }
  }
});

test('a lost write response reconciles remote state on restart without repeating a mutation', async () => {
  for (const interrupted of ['git/refs', 'releases']) {
    for (const drift of [false, true]) {
      const { opts, hub, writes, tags } = fixture();
      const api = hub.api;
      opts.listed = async () => true;
      hub.api = (path, ...args) => {
        const result = api(path, ...args);
        if (path === interrupted) throw new Error('Simulated lost response');
        return result;
      };
      await assert.rejects(publish(opts), /Simulated lost response/);
      const committed = interrupted === 'git/refs' ? ['git/refs'] : ['git/refs', 'releases'];
      assert.deepEqual(writes, committed);
      hub.api = api;
      if (drift) {
        tags[tag] = 'd'.repeat(40);
        await assert.rejects(publish(opts), /Tag conflict/);
        assert.deepEqual(writes, committed);
      } else {
        const resumed = await publish(opts);
        assert.equal(resumed.validation, 'verified');
        assert.equal(resumed.sha, sha);
        assert.deepEqual(writes, ['git/refs', 'releases']);
      }
    }
  }
});
