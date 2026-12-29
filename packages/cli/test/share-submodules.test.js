/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fixture, term, token } from './share-fixture.js';

function withSubmodule(t) {
  const fixtureData = fixture(t);
  const { base, root, git, put, run } = fixtureData;
  const rel = 'tools/module';
  const source = path.join(base, 'source');
  git('init', '-q', '-b', 'main', source);
  fs.writeFileSync(path.join(source, 'data.txt'), 'public');
  fs.writeFileSync(path.join(source, '.gitignore'), 'build/\n');
  git('-C', source, 'add', '.');
  git('-C', source, 'commit', '-qm', 'child');
  git('-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', '--', source, rel);
  // Keep the public manifest portable. The scan must never contact the remote.
  put('.gitmodules', '[submodule "tools/module"]\n path = tools/module\n url = https://example.invalid/module.git\n');
  git('add', '.');
  git('commit', '-qm', 'parent');
  return {
    ...fixtureData, rel, child: (...args) => git('-C', rel, ...args),
    moduleRoot: path.join(root, rel), check: () => run(['--strict'])
  };
}

test('share checks a pinned submodule locally without running child config or following ignored links', t => {
  const { child, check, rel, put, moduleRoot, base } = withSubmodule(t);
  put(rel + '/build/private.txt', token);
  put(rel + '/demo/SKILL.md', '---\nname: demo\ndescription: Use this skill to check files.\n---\n[Guide](references/start.md)\n');
  put(rel + '/demo/references/start.md', '[Script](../scripts/tool)');
  put(rel + '/demo/scripts/tool', '');
  const marker = path.join(base, 'ran');
  child('config', 'core.fsmonitor', 'touch "' + marker + '"');
  child('config', 'core.worktree', base);
  const result = check();
  assert.equal(result.status, 0, result.stdout);
  assert.deepEqual(JSON.parse(result.stdout).skillResources, {
    status: 'complete', skillsSelected: 1, referenceDocumentsRead: 1, linksChecked: 2, unavailable: 0, incomplete: 0,
    byStatus: { complete: 1, 'no-links': 0, unavailable: 0, incomplete: 0 }
  });
  put('demo/SKILL.md', '---\nname: demo\ndescription: Use this skill to check files.\n---\nNo links.\n');
  const combined = check();
  assert.equal(combined.status, 0, combined.stdout);
  assert.deepEqual(JSON.parse(combined.stdout).skillResources, {
    status: 'complete', skillsSelected: 2, referenceDocumentsRead: 1, linksChecked: 2, unavailable: 0, incomplete: 0,
    byStatus: { complete: 1, 'no-links': 1, unavailable: 0, incomplete: 0 }
  });
  assert.equal(fs.existsSync(marker), false);
  assert.equal(fs.readFileSync(path.join(moduleRoot, 'data.txt'), 'utf8'), 'public');
});

test('share checks pinned and staged child versions, private terms and untracked working files', t => {
  const { child, check, rel, put, git } = withSubmodule(t);
  put('.git/info/repokeel-private-terms', term);
  put(rel + '/data.txt', term);
  child('commit', '-qam', 'private snapshot');
  git('commit', '-qam', 'pin child');
  put(rel + '/data.txt', token);
  child('add', 'data.txt');
  put(rel + '/data.txt', 'public');
  put(rel + '/.gitignore', '*\n');
  put(rel + '/instructions.md', 'Use `npx unrelated-tool`');
  put(rel + '/skills/test/SKILL.md', 'invalid skill');
  const result = check();
  assert.equal(result.status, 1);
  assert.match(result.find('SHARE_SECRET').message, /index/);
  assert.equal(result.find('SHARE_SECRET').evidencePath, rel + '/data.txt');
  assert.match(result.find('SHARE_PRIVATE_TERM').message, /HEAD/);
  assert.ok(result.find('SC_NPX_UNPINNED'));
  assert.ok(result.findings.some(f => f.id.startsWith('SKILL_')));
  assert.ok(!result.stdout.includes(token) && !result.stdout.includes(term));
});

test('share fails closed for divergent gitlinks, uninitialized checkouts and redirected metadata', t => {
  const { child, check, git, rel, put, moduleRoot, base } = withSubmodule(t);
  function incomplete() {
    const result = check();
    assert.equal(result.status, 1);
    assert.ok(result.find('SHARE_SCAN_INCOMPLETE'), result.stdout);
    const { skillResources } = JSON.parse(result.stdout);
    assert.equal(skillResources.status, 'incomplete');
    assert.equal(skillResources.skillsSelected, 0);
    assert.deepEqual(skillResources.byStatus, { complete: 0, 'no-links': 0, unavailable: 0, incomplete: 0 });
  }
  put(rel + '/data.txt', 'another version');
  child('commit', '-qam', 'new child');
  incomplete();
  git('add', rel);
  incomplete();
  git('commit', '-qm', 'pin update');
  const pointer = fs.readFileSync(path.join(moduleRoot, '.git'), 'utf8');
  put(rel + '/.git', pointer.replace('gitdir: ', 'gitdir: missing/../'));
  incomplete();
  put(rel + '/.git', 'gitdir: ' + path.join(base, 'source', '.git') + '\n');
  incomplete();
  fs.rmSync(moduleRoot, { recursive: true });
  fs.mkdirSync(moduleRoot);
  incomplete();
  fs.rmdirSync(moduleRoot);
  fs.symlinkSync(path.join(base, 'source'), moduleRoot, 'dir');
  incomplete();
});

test('share never treats nested gitlinks or a redirected object store as reviewed', t => {
  const { child, check, rel, put } = withSubmodule(t);
  const oid = child('rev-parse', 'HEAD').toString().trim();
  child('update-index', '--add', '--cacheinfo', '160000,' + oid + ',nested');
  const nested = check();
  assert.equal(nested.status, 1);
  assert.equal(nested.find('SHARE_SCAN_INCOMPLETE')?.evidencePath, rel + '/nested');
  child('reset', '-q', 'HEAD', '--', 'nested');
  put('.git/modules/' + rel + '/objects/info/alternates', 'untrusted\n');
  assert.ok(check().find('SHARE_SCAN_INCOMPLETE'));
});

test('share checks the verified child private list and full paths, refusing malformed lists', t => {
  const { check, rel, put } = withSubmodule(t);
  const list = '.git/modules/' + rel + '/info/repokeel-private-terms';
  put(list, term);
  put(rel + '/other.txt', term);
  put('.git/info/repokeel-private-terms', 'module/data.txt');
  const result = check();
  assert.equal(result.status, 1);
  assert.match(result.find('SHARE_PRIVATE_TERM').message, /^2 file/);
  assert.ok(!result.stdout.includes(term) && !result.stdout.includes('module/data.txt'));
  put(list, Buffer.from([255]));
  const invalid = check();
  assert.equal(invalid.status, 1);
  assert.ok(invalid.find('SHARE_PRIVATE_TERMS_UNREADABLE'));
  assert.ok(!invalid.stdout.includes(term));
});
