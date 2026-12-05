/**
 * @fileoverview Real CLI regression tests with fabricated session IDs and an offline gh fixture.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const claudeId = 'session_FabricatedExample';
const taskId = 'task_e_FabricatedExample';
const threadId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const query = 'fabricated-query-value';
const claude = `https://claude.ai/code/${claudeId}?q=${query}`;
const cloud = `https://chatgpt.com/codex/cloud/tasks/${taskId}`;
const legacy = `https://chatgpt.com/codex/tasks/${taskId}`;
const remote = `https://chatgpt.com/remote/${taskId}`;
const thread = `codex://threads/${threadId}`;
const desktopId = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
const desktop = `claude://claude.ai/chat/${desktopId}`;
const chat = `https://claude.ai/chat/${desktopId}`;
const instanceId = 'FabricatedInstance';
const conversationId = 'FabricatedConversation';
const antigravity = `https://antigravity.google.com/r/${instanceId}?p=c%2F${conversationId}`;
const openCodeId = 'ses_fixture.One-2';
const openCode = `opencode://session/${openCodeId}`;
const selfHosted = 'repokeel-fixture.example.test';
const credential = 'fabricated-password';
const serverKey = Buffer.from(`http://${selfHosted}:4096`).toString('base64url');
const directoryKey = Buffer.from('/fixture/synthetic-workspace').toString('base64url');
const openCodeWeb = `http://fixture-user:${credential}@${selfHosted}:4096/server/${serverKey}/session/${openCodeId}`;
const openCodeLegacy = `https://${selfHosted}/${directoryKey}/session/${openCodeId}`;
const agentId = 'bc-cccccccc-dddd-4eee-8fff-aaaaaaaaaaaa';
const grok = `https://cursor.com/agents/${agentId}`;
const copilotId = 'fabricated-copilot-session';
const copilot = `ghapp://sessions/${copilotId}`;
const disclosure = 'AI disclosure: Claude Code helped draft the parser comments.';
const coAuthor = 'Co-authored-by: Ada Example <ada@example.test>';
const signoff = 'Signed-off-by: Ada Example <ada@example.test>';
const diagnosticId = 'PRIVATE_SESSION_LINK';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-publication-check-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const env = {
    PATH: process.env.PATH,
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(root, '.gitconfig'),
    GIT_AUTHOR_NAME: 'Ada Example', GIT_AUTHOR_EMAIL: 'ada@example.test',
    GIT_COMMITTER_NAME: 'Ada Example', GIT_COMMITTER_EMAIL: 'ada@example.test',
    NO_COLOR: '1',
  };
  const run = (args, overrides = {}) => spawnSync(process.execPath, [cli, ...args], {
    cwd: root, env: { ...env, ...overrides }, encoding: 'utf8',
  });
  const git = (...args) => {
    const result = spawnSync('git', args, { cwd: root, env, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  };
  const file = (name, bytes) => {
    const pathname = path.join(root, name);
    fs.writeFileSync(pathname, bytes);
    return pathname;
  };
  return { root, env, run, git, file };
}

function assertPrivate(result) {
  const privateValues = [
    claudeId, taskId, threadId, query, desktopId, instanceId, conversationId, openCodeId,
    credential, selfHosted, serverKey, directoryKey, agentId, copilotId,
    'https://claude.ai/code/', 'https://chatgpt.com/codex/', 'codex://threads/',
    'claude://claude.ai/chat/', 'https://claude.ai/chat/', 'https://antigravity.google.com/r/',
    'opencode://session/', 'https://cursor.com/agents/', 'ghapp://sessions/',
  ];
  for (const value of privateValues) {
    assert.ok(!(result.stdout + result.stderr).includes(value), 'output contains private fixture data');
  }
}

test('commit check reports raw line locations without subject or trailer excerpts', (t) => {
  const { run, file } = fixture(t);
  const msg = file('message', [
    `fixup! ${claude}`, '', `Co-authored-by: ${legacy}`,
    '# ------------------------ >8 ------------------------', `# ${thread}`,
  ].join('\r\n'));
  for (const format of [[], ['--json']]) {
    const result = run(['commit', 'check', '--message-file', msg, '--conventional', '--signoff', ...format]);
    assert.equal(result.status, 1);
    assertPrivate(result);
    assert.match(result.stdout, /Claude Code private session link on line 1/);
    assert.match(result.stdout, /Codex Cloud private session link on line 3/);
    assert.match(result.stdout, /Codex private session link on line 5/);
    assert.doesNotMatch(result.stdout, /COMMIT_WIP|COMMIT_TRAILER_FORMAT|COMMIT_NO_SIGNOFF|fixup!/);
    if (format.length) {
      const [{ subject, findings }] = JSON.parse(result.stdout).commits;
      assert.equal(subject, null);
      assert.deepEqual(findings.map(({ id, provider, line }) => [id, provider, line]), [
        [diagnosticId, 'Claude Code', 1], [diagnosticId, 'Codex Cloud', 3], [diagnosticId, 'Codex', 5],
      ]);
    }
  }
});

test('commit check scans stored comments and suppresses IDs elsewhere in a Git range', (t) => {
  const { run, git, file } = fixture(t);
  git('init', '-q', '--template=');
  git('commit', '--allow-empty', '-m', 'fix: initialize fixture');
  git('commit', '--allow-empty', '--cleanup=verbatim', '-F', file('raw-message', `fix: add fixture\n\n# \x1e[${taskId}](${cloud})\n`));
  git('commit', '--allow-empty', '-m', `fixup! ${taskId}`);
  for (const format of [[], ['--json']]) {
    const result = run(['commit', 'check', '--range', 'HEAD~2..HEAD', ...format]);
    assert.equal(result.status, 1);
    assertPrivate(result);
    assert.match(result.stdout, /Codex Cloud private session link on line 3/);
    if (format.length) assert.deepEqual(JSON.parse(result.stdout).commits.map(({ subject }) => subject), [null, null]);
  }
});

test('commit check rejects a range that would otherwise hide older messages at the limit', (t) => {
  const { root, env, run, git } = fixture(t);
  git('init', '-q', '--template=');
  git('symbolic-ref', 'HEAD', 'refs/heads/fixture');
  const input = Array.from({ length: 201 }, (_, index) => {
    const message = index === 0 ? `fix: ${claude}\n` : `fix: describe change ${index}\n`;
    return `commit refs/heads/fixture\ncommitter Ada Example <ada@example.test> 1234567890 +0000\ndata ${Buffer.byteLength(message)}\n${message}\n`;
  }).join('');
  const imported = spawnSync('git', ['fast-import', '--quiet'], { cwd: root, env, input, encoding: 'utf8' });
  assert.equal(imported.status, 0, imported.stderr);
  const result = run(['commit', 'check', '--range', 'HEAD', '--json']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /200 commits/);
  assertPrivate(result);
  const atLimit = run(['commit', 'check', '--range', 'HEAD~200..HEAD', '--json']);
  assert.equal(atLimit.status, 0, atLimit.stderr);
  assert.equal(JSON.parse(atLimit.stdout).commits.length, 200);
});

test('safe credits, disclosures, public shares and near-match domains pass unchanged', (t) => {
  const { run, file } = fixture(t);
  const publicText = [
    disclosure, 'License: MIT', 'https://claude.ai/share/example', 'https://chatgpt.com/share/example',
    'https://claude.ai/code', `https://claude.ai.example.test/code/${claudeId}`,
    `https://chatgpt.com.example.test/codex/tasks/${taskId}`,
    'https://chatgpt.com/remote/getting-started', 'codex://threads/new',
    'claude://claude.ai/new?q=Example', 'https://claude.ai/chat/getting-started',
    `https://claude.ai.example.test/chat/${desktopId}`,
    'https://antigravity.google/docs/remote-control/',
    `https://antigravity.google.com/r/${instanceId}`,
    `https://antigravity.google.com/r/${instanceId}?preview=c%2F${conversationId}`,
    `https://antigravity.google.com.example.test/r/${instanceId}?p=c%2F${conversationId}`,
    'https://opncd.ai/s/example', 'opencode://new-session?directory=%2Ffixture&prompt=Example',
    `https://example.test/session/${openCodeId}`, `https://example.test/docs/session/${openCodeId}`,
    `https://example.test/server/not+a+key/session/${openCodeId}`,
    `https://example.test/server/a/session/${openCodeId}`,
    `https://example.test/server/YXBp/session/${openCodeId}`,
    `https://example.test/server/${serverKey}/session/documentation`,
    'opencode://session/ses', 'opencode://session/ses_a..b', 'opencode://session/ses_a/extra',
    'opencode://session/ses_a%2Fb', `    opencode://session/ses${'x'.repeat(254)}`,
    'https://cursor.com/agents', 'https://cursor.com/agents/bc-guide',
    `https://cursor.com.example.test/agents/${agentId}`, `${grok}-extra`, `${grok}:docs`,
    'https://cursor.com/link/prompt?text=Example', 'https://cursor.com/link/rule?name=Example',
    'ghapp://session/new?prompt=Example', 'ghapp://sessions/',
    'ghapp://github.com/example/fixture/pull/1',
    'https://github.com/example/fixture/pull/1#copilot-review',
    coAuthor, signoff,
  ].join('\n');
  const commit = `fix: preserve credits\n\n${publicText}\n\n${coAuthor}\n${signoff}\n`;
  const msg = file('message', commit);
  const checked = run(['commit', 'check', '--message-file', msg, '--conventional', '--signoff', '--strict', '--json']);
  assert.equal(checked.status, 0, checked.stderr);
  assert.deepEqual(JSON.parse(checked.stdout).commits[0].findings, []);
  assert.equal(fs.readFileSync(msg, 'utf8'), commit);

  const draft = file('draft.md', publicText);
  const pr = run(['pr', 'check', '--body-file', draft, '--json']);
  assert.equal(pr.status, 0);
  assert.deepEqual(JSON.parse(pr.stdout), { status: 'clean', findings: [] });
  assert.equal(fs.readFileSync(draft, 'utf8'), publicText);

  const formatted = run(['pr', 'format', '--summary', disclosure, '--evidence', publicText, '--json']);
  assert.equal(formatted.status, 0, formatted.stderr);
  assert.ok(JSON.parse(formatted.stdout).markdown.includes(publicText));
});

test('commit and PR checks report new providers once per raw line without private text', (t) => {
  const { run, file } = fixture(t);
  const body = [
    `[Remote control](${antigravity}&q=${query}) <${grok}?q=${query}> ${antigravity}`,
    `[Web]: ${openCodeWeb}#${query} ${openCode} ${openCodeLegacy}`,
    `# ${desktop} ${chat} ${copilot}?q=${query}`,
    `https://antigravity.google.com/r/${instanceId}?view=compact&amp;p=c/${conversationId}`,
    `<opencode://session/ses${'x'.repeat(253)}> ${openCode}`,
    `${openCodeLegacy}.`,
    `<http://[::1]:4096/server/${serverKey}/session/${openCodeId}>`,
    `<${openCode}?q=${query}>`,
    `http://localhost:4096/server/${Buffer.from('sidecar').toString('base64url')}/session/${openCodeId}`,
    `http://localhost:4096/server/${Buffer.from('ssh:fixture').toString('base64url')}/session/${openCodeId}`,
  ].join('\r\n');
  const draft = file('draft.md', body);
  const expected = [
    ['Antigravity', 1], ['Grok Build', 1], ['OpenCode', 2], ['Claude Desktop', 3],
    ['GitHub Copilot', 3], ['Antigravity', 4], ['OpenCode', 5], ['OpenCode', 6],
    ['OpenCode', 7], ['OpenCode', 8], ['OpenCode', 9], ['OpenCode', 10],
  ];
  for (const args of [
    ['commit', 'check', '--message-file', draft],
    ['pr', 'check', '--body-file', draft],
  ]) {
    const result = run([...args, '--json']);
    assert.equal(result.status, 1, result.stderr);
    assertPrivate(result);
    const payload = JSON.parse(result.stdout);
    const findings = payload.findings ?? payload.commits[0].findings;
    assert.deepEqual(findings.map(({ id, provider, line }) => [id, provider, line]),
      expected.map(([provider, line]) => [diagnosticId, provider, line]));
  }
  assert.equal(fs.readFileSync(draft, 'utf8'), body);
});

test('pr check reads Markdown, reports each known URL form and accepts an empty draft', (t) => {
  const { root, run, file } = fixture(t);
  file('draft.md', [
    `[${disclosure}](${claude})`, `<${cloud}>`, `${legacy}.`, `[Remote]: ${remote}#fixture`,
    `\`${thread}\``, `[both](${cloud}) and <${thread}>`,
  ].join('\r\n'));
  for (const format of [[], ['--json']]) {
    const result = run(['pr', 'check', '--body-file=draft.md', '--path', root, ...format]);
    assert.equal(result.status, 1);
    assertPrivate(result);
    assert.match(result.stdout, /Claude Code private session link on line 1/);
    assert.match(result.stdout, /Codex Cloud private session link on line 4/);
    assert.match(result.stdout, /Codex private session link on line 5/);
    if (format.length) {
      const { findings, status } = JSON.parse(result.stdout);
      assert.equal(status, 'blocked');
      assert.deepEqual(findings.map(({ line }) => line), [1, 2, 3, 4, 5, 6, 6]);
    }
  }
  assert.equal(run(['pr', 'check', '--body-file', file('empty.md', '')]).status, 0);
});

test('pr format blocks the generated Markdown before printing or writing it', (t) => {
  const { root, run, file } = fixture(t);
  const output = path.join(root, 'new.md');
  const existing = file('existing.md', 'previous draft\n');
  const diagram = file('diagram.txt', `start -> ${thread}`);
  const cases = [
    ['--summary', `[${disclosure}](${claude})`],
    ['--visual', cloud, '--json'],
    ['--diagram', diagram, '--output', output],
    ['--check-command', `review ${legacy}`, '--output', existing],
    ['--evidence', [antigravity, openCodeLegacy, chat, grok, copilot].join(' '), '--json'],
  ];
  for (const args of cases) {
    const result = run(['pr', 'format', ...args]);
    assert.equal(result.status, 1);
    assertPrivate(result);
    assert.match(result.stdout, /PRIVATE_SESSION_LINK/);
    assert.doesNotMatch(result.stdout, /## Summary|PR description written|"markdown"/);
    if (args[0] === '--evidence') {
      assert.deepEqual(JSON.parse(result.stdout).findings.map(({ provider }) => provider),
        ['Antigravity', 'OpenCode', 'Claude Desktop', 'Grok Build', 'GitHub Copilot']);
    }
  }
  assert.equal(fs.existsSync(output), false);
  assert.equal(fs.readFileSync(existing, 'utf8'), 'previous draft\n');
});

test('publication checks reject invalid, unreadable and oversized inputs without echoing them', (t) => {
  const { root, run, file } = fixture(t);
  const badFiles = [
    root, path.join(root, claudeId), file('malformed', Buffer.from([0xff])),
    file('nul.md', 'before\0after'), file('oversized.md', 'é'.repeat(32769)),
  ];
  const cases = [
    ['commit', 'check', '--range', claude],
    ['commit', 'check', '--message-file='],
    ['pr', 'check'], ['pr', 'check', '--body-file='],
    ['pr', 'check', '--body-file', 'body', '--pr', '27'],
    ['pr', 'check', '--body-file', 'body', '--repo', 'owner/name'],
    ['pr', 'check', '--pr=9\n'],
    ['pr', 'check', '--pr=1e3'],
    ['pr', 'check', '--pr=9007199254740992'],
    ['pr', 'check', '--pr', '27', '--repo', 'https://github.com/owner/name'],
    ['pr', 'check', '--pr', '27', '--repo=owner/name\n'],
    ['pr', 'check', '--pr', '27', '--base', claude],
    ...badFiles.flatMap((name) => [
      ['commit', 'check', '--message-file', name, '--json'],
      ['pr', 'check', '--body-file', name, '--json'],
    ]),
  ];
  for (const args of cases) {
    const result = run(args);
    assert.equal(result.status, 2);
    assertPrivate(result);
    assert.equal(result.stdout, '');
  }
});

test('pr check requests only the description and keeps gh failures private', { skip: process.platform === 'win32' }, (t) => {
  const { root, env, run, file } = fixture(t);
  const fixtureCode = file('fake-gh.cjs', `
const fs = require('node:fs');
fs.writeFileSync(process.env.GH_ARGS_LOG, JSON.stringify(process.argv.slice(2)));
switch (process.env.GH_FIXTURE_MODE) {
  case 'error': process.stderr.write(process.env.GH_FIXTURE_BODY); process.exit(1); break;
  case 'invalid-json': process.stdout.write(process.env.GH_FIXTURE_BODY); break;
  case 'invalid-utf8': process.stdout.write(Buffer.concat([Buffer.from('{"body":"'), Buffer.from([0xff]), Buffer.from('"}')])); break;
  case 'not-a-body': process.stdout.write(JSON.stringify({ body: null })); break;
  case 'oversized': process.stdout.write(JSON.stringify({ body: 'x'.repeat(64 * 1024 + 1) })); break;
  case 'over-buffer': process.stdout.write('x'.repeat(1024 * 1024)); break;
  default: process.stdout.write(JSON.stringify({ body: process.env.GH_FIXTURE_BODY }));
}
`);
  const gh = file('gh', '#!/bin/sh\nexec "$GH_FIXTURE_NODE" "$GH_FIXTURE_CODE" "$@"\n');
  fs.chmodSync(gh, 0o755);
  const log = path.join(root, 'gh-args.json');
  const cliArgs = ['pr', 'check', '--pr', '27', '--repo', 'owner/name', '--json'];
  const overrides = {
    PATH: `${root}${path.delimiter}${env.PATH}`, GH_FIXTURE_NODE: process.execPath,
    GH_FIXTURE_CODE: fixtureCode, GH_ARGS_LOG: log,
  };
  const blocked = run(cliArgs, { ...overrides, GH_FIXTURE_BODY: cloud });
  assert.equal(blocked.status, 1);
  assertPrivate(blocked);
  assert.equal(JSON.parse(blocked.stdout).findings[0].provider, 'Codex Cloud');
  assert.deepEqual(JSON.parse(fs.readFileSync(log, 'utf8')), ['pr', 'view', '27', '--json', 'body', '-R', 'owner/name']);
  assert.equal(run(cliArgs, { ...overrides, GH_FIXTURE_BODY: '' }).status, 0);
  for (const mode of ['error', 'invalid-json', 'invalid-utf8', 'not-a-body', 'oversized', 'over-buffer']) {
    const failed = run(cliArgs, { ...overrides, GH_FIXTURE_MODE: mode, GH_FIXTURE_BODY: cloud });
    assert.equal(failed.status, 2, mode);
    assertPrivate(failed);
    assert.equal(failed.stdout, '');
  }
});
