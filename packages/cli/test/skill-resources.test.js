/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { bin, fixture } from './share-fixture.js';

const commands = ['agents', 'share'];
const skill = 'demo/SKILL.md';
const guide = 'demo/references/start.md';
const body = links => `---\nname: demo\ndescription: Use this skill to check demo files.\n---\n\n${links}\n`;
const start = '[Start](references/start.md)';
const emptyCounts = { complete: 0, 'no-links': 0, unavailable: 0, incomplete: 0 };

function project(t) {
  const { root, base, put, git } = fixture(t);
  put(skill, body(start));
  function check(command, { strict = true, json = true } = {}) {
    const args = [bin, command, 'check', ...(strict ? ['--strict'] : []), ...(json ? ['--json'] : [])];
    const { stdout, stderr, status } = spawnSync(process.execPath, args, {
      cwd: root, encoding: 'utf8', timeout: 30000, env: { ...process.env, XDG_CONFIG_HOME: base }
    });
    assert.doesNotMatch(stdout + stderr, /canary/);
    assert.notEqual(status, null, stderr);
    const parsed = json ? JSON.parse(stdout) : {};
    if (json) {
      const { byStatus, skillsSelected } = parsed.skillResources;
      assert.equal(Object.values(byStatus).reduce((sum, n) => sum + n, 0), skillsSelected);
    }
    return { status, stdout, ...parsed };
  }
  return { root, put, git, check };
}

test('both checks follow sibling references once, break cycles and report nested failures at the skill line', t => {
  const { put, check } = project(t);
  put(skill, body(start + '\n' + start));
  put(guide, [
    '\uFEFF---', 'description: [Ignored](canary.md)', '---', '',
    '[Next](chapter/canary%20guide.MD?param#part) [Cycle](./start.md)'
  ].join('\r\n'));
  put('demo/references/chapter/canary guide.MD', [
    '[Cycle](../start.md)',
    '[Missing](../../scripts/canary.py) [Repeat](../../scripts/canary.py)',
    '[Other](../../assets/canary.gif)'
  ].join('\n'));
  for (const command of commands) {
    for (const strict of [true, false]) {
      const result = check(command, { strict });
      assert.equal(result.status, strict ? 1 : 0, result.stdout);
      assert.deepEqual(result.skillResources, {
        status: 'unavailable', skillsSelected: 1, referenceDocumentsRead: 2, linksChecked: 8, unavailable: 3, incomplete: 0,
        byStatus: { ...emptyCounts, unavailable: 1 }
      });
      assert.deepEqual(result.findings.map(f => [f.id, f.evidencePath, f.line, f.severity]),
        [['SKILL_RESOURCE_UNAVAILABLE', skill, 6, 'warning']]);
      assert.deepEqual(result.findings[0].linkLines, [6, 5, 2]);
    }
    const terminal = check(command, { json: false });
    assert.match(terminal.stdout, /Skill resources.*unavailable.*2 references.*8 links.*3 unavailable/);
    assert.match(terminal.stdout, /demo\/SKILL.md:6/);
    assert.match(terminal.stdout, /link lines 6 → 5 → 2/);
  }
});

test('only reachable reference Markdown is parsed and scripts and assets are never executed or followed', t => {
  const { root, put, check } = project(t);
  put(guide, [
    '[Run](../scripts/run) [Picture](../assets/doc.md) [Notes](notes.txt)',
    '[Anchor](#top) [Directory](chapter) [Empty]() [Bad](%ZZ)',
    '[Outside](../../scripts/absent) [Escaped](%2E%2E/%2e%2e/references/absent.md)',
    '[External](https%3A//example.org/x) [Absolute](%2Freferences/x) [Network](%2F%2Fhost/x)',
    '[Windows](C%3A%5Ctemp) [Slash](%5Creferences%5Cexample.md)',
    '<!-- [Comment](hidden.md) -->',
    '`[Inline](example.md)`',
    '```markdown', '[Example](example.md)', '```'
  ].join('\n'));
  for (const file of ['assets/doc.md', 'references/notes.txt', 'references/chapter/unlinked.md']) {
    put('demo/' + file, '[Never read](../scripts/canary)');
  }
  put('demo/scripts/run', '#!/bin/sh\ntouch ran\n');
  fs.chmodSync(path.join(root, 'demo/scripts/run'), 0o755);
  for (const command of commands) {
    const result = check(command);
    assert.equal(result.status, 0, result.stdout);
    assert.deepEqual(result.skillResources, {
      status: 'complete', skillsSelected: 1, referenceDocumentsRead: 1, linksChecked: 4, unavailable: 0, incomplete: 0,
      byStatus: { ...emptyCounts, complete: 1 }
    });
    assert.equal(fs.existsSync(path.join(root, 'ran')), false);
  }
});

test('ignored or symlinked nested links never enter the reference queue', t => {
  const { root, put, check } = project(t);
  put('.gitignore', 'ignored.md\n');
  put(guide, '[Ignored](ignored.md) [Link](link.md) [Alias](alias/start.md)');
  put('demo/references/ignored.md', '[Hidden](canary.md)');
  const dir = path.dirname(path.join(root, guide));
  fs.symlinkSync('ignored.md', path.join(dir, 'link.md'), 'file');
  fs.symlinkSync('.', path.join(dir, 'alias'), 'dir');
  for (const command of commands) {
    const result = check(command);
    assert.equal(result.status, 1, result.stdout);
    assert.deepEqual(result.skillResources, {
      status: 'unavailable', skillsSelected: 1, referenceDocumentsRead: 1, linksChecked: 4, unavailable: 3, incomplete: 0,
      byStatus: { ...emptyCounts, unavailable: 1 }
    });
  }
});

test('both checks distinguish no matching resources, no skills and a broken inventory', t => {
  const { root, put, check } = project(t);
  put(skill, body('[External](https://example.org)'));
  for (const command of commands) {
    const result = check(command);
    assert.equal(result.status, 0, result.stdout);
    assert.deepEqual(result.skillResources, {
      status: 'no-links', skillsSelected: 1, referenceDocumentsRead: 0, linksChecked: 0, unavailable: 0, incomplete: 0,
      byStatus: { ...emptyCounts, 'no-links': 1 }
    });
    assert.match(check(command, { json: false }).stdout, /Skill resources.*no-links/);
  }
  fs.unlinkSync(path.join(root, skill));
  for (const command of commands) {
    const { skillResources } = check(command);
    assert.equal(skillResources.status, 'no-skills');
    assert.deepEqual(skillResources.byStatus, emptyCounts);
  }
  put('.git/index', 'malformed');
  for (const command of commands) {
    const result = check(command);
    assert.equal(result.status, 1);
    assert.equal(result.skillResources.status, 'unobserved');
    assert.equal(result.skillResources.incomplete, 1);
    assert.deepEqual(result.skillResources.byStatus, emptyCounts);
  }
});

test('equal link totals distinguish two linked skills from one linked skill in either order', t => {
  const { put, check } = project(t);
  const run = '[Run](scripts/run)\n';
  const totals = {
    status: 'complete', skillsSelected: 2, referenceDocumentsRead: 0, linksChecked: 2, unavailable: 0, incomplete: 0
  };
  put('demo/scripts/run', '');
  put('other/scripts/run', '');
  for (const [first, second, complete] of [[1, 1, 2], [2, 0, 1], [0, 2, 1]]) {
    put(skill, body(run.repeat(first) || 'No links.'));
    put('other/SKILL.md', body(run.repeat(second) || 'No links.').replace('name: demo', 'name: other'));
    for (const command of commands) {
      const result = check(command);
      assert.equal(result.status, 0, result.stdout);
      assert.deepEqual(result.skillResources, {
        ...totals, byStatus: { ...emptyCounts, complete, 'no-links': 2 - complete }
      });
    }
  }
  for (const command of commands) {
    const { stdout } = check(command, { json: false });
    assert.match(stdout, /Skill resources \(complete\): 2 skills, 0 references read, 2 links checked, 0 unavailable, 0 incomplete/);
    assert.match(stdout, /Skills by status: 1 complete, 1 no-links, 0 unavailable, 0 incomplete/);
  }
});

test('each skill takes its worst status even when several links fail or the skill is unreadable', t => {
  const { put, check } = project(t);
  const missing = '[Missing](scripts/canary)\n';
  const invalid = Buffer.from([0xc3, 0x28]);
  const mixed = [start, '[Anchor](#top)', missing.repeat(2), start + '\n' + missing, null];
  const names = ['alpha', 'bravo', 'charlie', 'demo', 'echo'];
  for (const order of [mixed, mixed.toReversed()]) {
    for (const [i, links] of order.entries()) {
      const name = names[i];
      put(name + '/SKILL.md', links == null ? invalid : body(links).replace('name: demo', 'name: ' + name));
      put(name + '/references/start.md', links === start ? '' : invalid);
    }
    for (const command of commands) {
      const result = check(command);
      assert.equal(result.status, 1, result.stdout);
      assert.deepEqual(result.skillResources, {
        status: 'incomplete', skillsSelected: 5, referenceDocumentsRead: 1, linksChecked: 5, unavailable: 3, incomplete: 2,
        byStatus: { complete: 1, 'no-links': 1, unavailable: 1, incomplete: 2 }
      });
      assert.equal(result.findings.filter(f => f.id === 'SKILL_UNAVAILABLE').length, 1);
    }
  }
});

test('blank guides are readable but invalid UTF-8, binary and oversized guides make coverage incomplete', t => {
  const { put, check } = project(t);
  put(guide, '[Blank](blank.md) [Invalid](bad.md) [Binary](raw.md) [Large](large.md)');
  put('demo/references/blank.md', '');
  put('demo/references/bad.md', Buffer.from([0xc3, 0x28]));
  put('demo/references/raw.md', Buffer.from([0]));
  put('demo/references/large.md', Buffer.alloc(1024 * 1024 + 1));
  for (const command of commands) {
    const result = check(command);
    assert.equal(result.status, 1, result.stdout);
    assert.deepEqual(result.skillResources, {
      status: 'incomplete', skillsSelected: 1, referenceDocumentsRead: 2, linksChecked: 5, unavailable: 0, incomplete: 1,
      byStatus: { ...emptyCounts, incomplete: 1 }
    });
    const issues = result.findings.filter(f => f.id.startsWith('SKILL_RESOURCE_'));
    assert.deepEqual(issues.map(f => [f.id, f.evidencePath, f.line]), [['SKILL_RESOURCE_INCOMPLETE', skill, 6]]);
    assert.deepEqual(issues[0].linkLines, [6, 1]);
    assert.match(issues[0].message, /UTF-8/);
    const terminal = check(command, { json: false });
    assert.match(terminal.stdout, /Skill resources \(incomplete\)/);
    assert.doesNotMatch(terminal.stdout, /\bclean\b/);
  }
});

test('a wide guide tree stops at 128 documents and groups nested warnings by originating line', t => {
  const { put, check } = project(t);
  const lines = [];
  for (let i = 0; i < 129; i++) {
    lines.push(`[Guide](references/canary-${i}.md)`);
    put(`demo/references/canary-${i}.md`, '[Broken](../scripts/missing)');
  }
  put(skill, body(lines.join('\n')));
  for (const command of commands) {
    const result = check(command);
    assert.equal(result.status, 1, result.stdout);
    assert.deepEqual(result.skillResources, {
      status: 'incomplete', skillsSelected: 1, referenceDocumentsRead: 128, linksChecked: 257, unavailable: 128, incomplete: 1,
      byStatus: { ...emptyCounts, incomplete: 1 }
    });
    const gaps = result.findings.filter(f => f.id === 'SKILL_RESOURCE_INCOMPLETE');
    assert.equal(gaps.length, 1);
    assert.match(gaps[0].message, /128 linked guides/);
    assert.equal(result.findings.filter(f => f.id === 'SKILL_RESOURCE_UNAVAILABLE').length, 8);
  }
});

test('the inline link limit covers repeated and out-of-scope links without a false clean result', t => {
  const { put, check } = project(t);
  put(guide, '[Cycle](start.md) [Skip](#anchor)\n'.repeat(2048));
  for (const command of commands) {
    const result = check(command);
    assert.equal(result.status, 1, result.stdout);
    assert.deepEqual(result.skillResources, {
      status: 'incomplete', skillsSelected: 1, referenceDocumentsRead: 1, linksChecked: 2049, unavailable: 0, incomplete: 1,
      byStatus: { ...emptyCounts, incomplete: 1 }
    });
    assert.deepEqual(result.findings.map(f => [f.id, f.line]), [['SKILL_RESOURCE_INCOMPLETE', 6]]);
    assert.match(result.findings[0].message, /4096 inline links/);
  }
});

test('each skill has a separate 4 MiB reference budget', t => {
  const { put, check } = project(t);
  const lines = [];
  for (let i = 0; i < 5; i++) {
    lines.push(`[Guide](references/${i}.md)`);
    put(`demo/references/${i}.md`, 'A short line.  \n'.repeat(65536));
  }
  put(skill, body(lines.join('\n')));
  put('other/SKILL.md', body(start).replace('name: demo', 'name: other'));
  put('other/references/start.md', 'Done.');
  for (const command of commands) {
    const result = check(command);
    assert.equal(result.status, 1, result.stdout);
    assert.deepEqual(result.skillResources, {
      status: 'incomplete', skillsSelected: 2, referenceDocumentsRead: 5, linksChecked: 6, unavailable: 0, incomplete: 1,
      byStatus: { ...emptyCounts, complete: 1, incomplete: 1 }
    });
    assert.deepEqual(result.findings.map(f => [f.id, f.line]), [['SKILL_RESOURCE_INCOMPLETE', 10]]);
    assert.match(result.findings[0].message, /4 MiB in total/);
  }
});

test('direct links retain their skill line without an indirect trail', t => {
  const { check } = project(t);
  for (const command of commands) {
    const result = check(command);
    assert.equal(result.status, 1, result.stdout);
    const [finding] = result.findings;
    assert.equal(finding.id, 'SKILL_RESOURCE_UNAVAILABLE');
    assert.equal(finding.line, 6);
    assert.equal(finding.evidencePath, skill);
    assert.ok(!('linkLines' in finding));
  }
});

test('a deep chain keeps all line numbers within the document cap and abbreviates the terminal trail', t => {
  const { put, check } = project(t);
  put(guide, '[Next](0.md)');
  for (let i = 0; i < 127; i++) {
    put(`demo/references/${i}.md`, '\n'.repeat(i + 1) + `[Next](${i + 1}.md)`);
  }
  for (const command of commands) {
    const result = check(command);
    assert.equal(result.status, 1, result.stdout);
    assert.equal(result.skillResources.referenceDocumentsRead, 128);
    const [finding] = result.findings;
    assert.equal(finding.id, 'SKILL_RESOURCE_UNAVAILABLE');
    assert.deepEqual(finding.linkLines, [6, ...Array.from({ length: 128 }, (_, i) => i + 1)]);
    assert.match(check(command, { json: false }).stdout, /link lines 6 → 1 → 2 → … → 126 → 127 → 128/);
  }
});

test('front matter accepts indented and unindented sequences and preserves body lines', t => {
  const { put, check } = project(t);
  for (const indent of ['  ', '']) {
    put(skill, [
      '---', 'name: demo', 'tags:', indent + '- demo', 'description: "[Ref](references/missing.md)"',
      '---', '# Body', '[Run](scripts/missing.py)'
    ].join('\n'));
    const result = check('agents');
    assert.equal(result.status, 1);
    assert.deepEqual(result.findings.map(f => [f.id, f.line]), [['SKILL_RESOURCE_UNAVAILABLE', 8]]);
  }
});

test('a Markdown list after ordinary text between thematic breaks remains visible', t => {
  const { put, check } = project(t);
  put(guide, ['---', 'Note: try this', '- [Run](../scripts/missing.py)', '---'].join('\n'));
  assert.deepEqual(check('agents').findings[0].linkLines, [6, 3]);
});

test('leading thematic breaks in a guide retain links and source line numbers', t => {
  const { put, check } = project(t);
  put(guide, ['\uFEFF---', '', '# Before setup', '', '[Run](../scripts/missing.py)', '', '---'].join('\r\n'));
  const result = check('agents');
  assert.equal(result.status, 1);
  assert.deepEqual(result.findings[0].linkLines, [6, 5]);
});
