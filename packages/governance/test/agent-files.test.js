/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  projectCommands, getLeanAgentsTemplate, getCopilotInstructionsTemplate, lintAgentsMd, lintCopilotInstructions,
  AGENTS_MAX_LINES, AGENTS_MAX_BYTES
} from '../src/agent-files.js';

const ids = (t) => lintAgentsMd(t).map((f) => f.id);
// Built at run time so this file itself holds no home-folder path for `share check` to flag.
const HOME_FIXTURE = ['', 'Users', 'alice', 'code', 'x'].join('/');
const LINUX_FIXTURE = ['', 'home', 'carol', 'p'].join('/');
const WINDOWS_FIXTURE = ['C:', 'Users', 'bob', 'x'].join(String.fromCharCode(92));

test('projectCommands: real scripts only, right package manager', () => {
  assert.deepEqual(projectCommands({ scripts: { test: 'node --test', build: 'tsc' }, packageManager: 'pnpm@10.0.0' }),
    ['pnpm install', 'pnpm build', 'pnpm test']);
  assert.deepEqual(projectCommands({ scripts: { lint: 'eslint .', test: 'x' } }), ['npm install', 'npm test', 'npm run lint']);
  assert.deepEqual(projectCommands({ makeTargets: ['all', 'test', 'deploy'] }), ['make test']);
  assert.deepEqual(projectCommands({}), []);
  assert.deepEqual(projectCommands({ packageManager: 'bun@1', scripts: { test: 'bun test' } }), ['bun install', 'bun run test']);
  assert.deepEqual(projectCommands({ packageManager: 'other@1', scripts: { test: 'runner' } }), []);
  assert.deepEqual(projectCommands({ scripts: { test: 'echo "Error: no test specified" && exit 1', build: [] } }), []);
});

test('lean AGENTS.md: under the line cap, evidence only, passes its own lint', () => {
  const md = getLeanAgentsTemplate({ name: 'demo', description: 'A demo.', scripts: { test: 'vitest' }, dirs: ['src', 'node_modules', '.git', 'docs'], hasDocs: true });
  assert.ok(md.split('\n').length < AGENTS_MAX_LINES);
  assert.match(md, /```bash\nnpm install\nnpm test\n```/);
  assert.match(md, /From `package\.json`/);
  assert.doesNotMatch(md, /## Layout|TODO|`src\/`/);
  assert.doesNotMatch(md, /node_modules|\.git\//);
  assert.deepEqual(lintAgentsMd(md), []);
  const empty = getLeanAgentsTemplate({ name: 'x' });
  assert.match(empty, /No build or test command was detected/);
  assert.ok(ids(empty).includes('AGENTS_NO_COMMANDS'), 'missing command evidence still triggers an audit finding');
});

test('lintAgentsMd: length, byte cap, commands and local paths', () => {
  const long = '# x\n`npm test`\n' + 'rule\n'.repeat(AGENTS_MAX_LINES);
  assert.deepEqual(ids(long), ['AGENTS_TOO_LONG']);
  const huge = '# x\n`npm test`\n' + 'y'.repeat(AGENTS_MAX_BYTES);
  assert.ok(ids(huge).includes('AGENTS_OVER_CAP'));
  assert.deepEqual(ids('# x\nBe nice.\n'), ['AGENTS_NO_COMMANDS']);
  assert.deepEqual(ids('# x\nRun `pnpm test`.\nProject root: ' + HOME_FIXTURE + '\n'), ['AGENTS_LOCAL_PATH']);
  assert.deepEqual(ids('# x\nRun `pnpm test`.\nSee ' + WINDOWS_FIXTURE + '\n'), ['AGENTS_LOCAL_PATH']);
  assert.deepEqual(ids('# x\nRun `cargo test` in /usr/local/bin.\n'), []);
  assert.deepEqual(ids(''), ['AGENTS_EMPTY']);
  assert.deepEqual(ids(null), ['AGENTS_EMPTY']);
});

test('Copilot file points to AGENTS.md and repeats are flagged', () => {
  const agents = getLeanAgentsTemplate({ name: 'demo', scripts: { test: 'x' } });
  const copilot = getCopilotInstructionsTemplate({ name: 'demo' });
  assert.match(copilot, /AGENTS\.md/);
  assert.deepEqual(lintCopilotInstructions(copilot, agents), []);
  const repeated = 'First project-specific instruction for the test runner.\nSecond project-specific instruction for release builds.\nThird project-specific instruction for the formatter.';
  assert.deepEqual(lintCopilotInstructions(repeated, repeated).map((f) => f.id), ['COPILOT_REPEATS_AGENTS']);
  assert.deepEqual(lintCopilotInstructions('Root: ' + LINUX_FIXTURE, '').map((f) => f.id), ['AGENTS_LOCAL_PATH']);
});

test('command evidence respects the language, width and closing marker of a fence', () => {
  const hasCommands = lines => !lintAgentsMd(lines.join('\n')).some(finding => finding.id === 'AGENTS_NO_COMMANDS');
  assert.ok(hasCommands(['````bash', 'make test', '````']));
  assert.ok(hasCommands(['~~~sh', 'make test', '~~~']));
  assert.ok(hasCommands(['> ~~~sh', '> make test', '> ~~~']));
  assert.ok(hasCommands(['1. Build', '', '    ~~~sh', '    make test', '    ~~~']));
  assert.equal(hasCommands(['    ~~~sh', '    make test', '    ~~~']), false);
  assert.equal(hasCommands(['````bash', 'make test', '```']), false);
  assert.equal(hasCommands(['````text', 'ordinary prose', '````']), false);
});
