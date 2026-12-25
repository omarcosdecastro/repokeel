/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectBindings } from '../src/review-bindings.js';
import { ReviewGap } from '../src/review-git.js';

const pinned = 'a'.repeat(40);
const target = 'anthropics/claude-code-action@' + pinned;
function inspect(steps, workflow = true) {
  const observations = [];
  const prefix = workflow ? 'jobs:\n  review:\n    steps:\n' : 'runs:\n  using: composite\n  steps:\n';
  const body = steps.map(line => '    ' + line).join('\n');
  inspectBindings(prefix + body, workflow, (id, subject) => observations.push([id, subject]));
  return observations;
}

function actionWith(...inputs) {
  return ['- uses: ' + target, '  with:', ...inputs.map(input => '    ' + input)];
}

test('Claude inputs follow the action in the same step, independent of key order and ref pinning', () => {
  const inputs = [
    '    "allowed_bots": " * " # all', "    allowed_non_write_users: '*'",
    "    allow_fork_prs: ' TrUe '", '    RESTRICT_UNTRUSTED_PRS: FALSE',
    '    show_full_output: "true"',
  ];
  const ids = ['CLAUDE_ALL_BOTS', 'CLAUDE_ALL_NON_WRITERS', 'CLAUDE_FORK_PRS',
    'CLAUDE_UNRESTRICTED_PRS', 'CLAUDE_FULL_OUTPUT'];
  const expected = ids.map(id => [id, 'review']);
  const first = ['- name: inspect', '  with: # inputs', ...inputs,
    '  if: success()', '  "uses": "ANTHROPICS/Claude-Code-Action@' + pinned + '" # pinned'];
  assert.deepEqual(inspect(first), expected);
  const mutable = 'anthropics/claude-code-action@release/v1';
  assert.deepEqual(inspect(['- uses: ' + mutable, '  with:', ...inputs]),
    [['SC_ACTION_UNPINNED', mutable], ...expected]);
  assert.deepEqual(inspect(first, false).map(([id]) => id), ids);
});

test('exact wildcard and boolean inputs exclude lists, other literals and unset keys', () => {
  assert.deepEqual(inspect(actionWith('allowed_bots: dependabot[bot], renovate[bot]',
    'allowed_non_write_users: "user1, *, user2"', 'allow_fork_prs: false',
    'restrict_untrusted_prs: true', "show_full_output: 'TRUE'")), []);
  for (const value of ["' true '", '"TRUE"', '1', 'yes', "''", 'false']) {
    assert.deepEqual(inspect(actionWith('show_full_output: ' + value)), []);
  }
  for (const value of ['true', 'True', 'TRUE', "'true' # explicit"]) {
    assert.deepEqual(inspect(actionWith('show_full_output: ' + value)), [['CLAUDE_FULL_OUTPUT', 'review']]);
  }
  assert.deepEqual(inspect(['- uses: ' + target]), []);
});

test('other steps, subactions, run scripts and unrelated Claude inputs remain opaque', () => {
  for (const name of ['other/claude-code-action', 'anthropics/claude-code-action/approval',
    'anthropics/claude-code-action-fork', './anthropics/claude-code-action']) {
    assert.deepEqual(inspect(['- with: { allowed_bots: "*" }', '  uses: ' + name + '@' + pinned,
      '- uses: ' + target, '- uses: ' + name + '@' + pinned, '  with:',
      '    allowed_bots: ${{ inputs.bots }}', '    show_full_output: *debug']), []);
  }
  const steps = ['- run: |', '    uses: ' + target, '    with:', '      allowed_bots: "*"',
    ...actionWith('prompt: |-', '  ${{ github.event.issue.body }}', '  uses: ' + target,
      '  allowed_bots: "*"', '  show_full_output: true', 'anthropic_api_key: ${{ secrets.TEST }}',
      'other: *value', 'claude_args: >', '  allow_fork_prs: true', 'allow_fork_prs: false'),
    '  env:', '    restrict_untrusted_prs: false'];
  assert.deepEqual(inspect(steps), []);
});

test('ambiguous Claude inputs stop review regardless of step key order', () => {
  for (const lines of [
    ['with: {allowed_bots: "*"}'], ['with: *shared'], ['with: &shared', '  allowed_bots: "*"'],
    ['with: ${{ inputs.options }}'], ['with:', '  <<: *shared'], ['with:', '  - allowed_bots: "*"'],
    ['with:', '  allowed_bots: *bots'], ['with:', '  allowed_bots: *'], ['with:', '  allowed_bots:'],
    ['with:', '  allowed_bots: "\\x2a"'], ['with:', '  allowed_bots: [bot]'],
    ['with:', '  allowed_non_write_users: ${{ inputs.writers }}'],
    ['with:', '  allow_fork_prs: "${{ inputs.forks }}"'], ['with:', '  show_full_output: |', '    true'],
    ['with:', '  restrict_untrusted_prs: >-', '    false'], ['with:', '  allowed_bots: bot', '    other'],
    ['with:', '  allowed_bots: bot', '  "ALLOWED_BOTS": "*"'],
    ['with:', '  prompt: hello', 'with:', '  allowed_bots: "*"'],
  ]) {
    const fields = lines.map(line => '  ' + line);
    for (const order of [['- uses: ' + target, ...fields], ['- name: test', ...fields, '  uses: ' + target]]) {
      assert.throws(() => inspect(order), err => err instanceof ReviewGap && err.message === 'unsupported_yaml', lines.join('\n'));
    }
  }
});

test('a new step closes the previous observation and a new job changes the subject', () => {
  const steps = actionWith('allowed_bots: "*"');
  const source = ['jobs:', ...['build', 'test'].flatMap(job => ['  ' + job + ':', '    steps:',
    ...[...steps, ...steps].map(line => '      ' + line)])].join('\r\n');
  const observed = [];
  inspectBindings(source, true, (id, job) => observed.push([id, job]));
  assert.deepEqual(observed, ['build', 'build', 'test', 'test'].map(job => ['CLAUDE_ALL_BOTS', job]));
});
