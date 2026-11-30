/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { matchPrNextRule } from '../src/pr-next-policy.js';
import { decidePrNextStep } from '../src/pr-next.js';

const scripts = new URL('../../repokeel/scripts/', import.meta.url);
const { domains, rules } = JSON.parse(fs.readFileSync(new URL('pr-next-policy.json', scripts), 'utf8'));
const fixture = JSON.parse(fs.readFileSync(new URL('../../repokeel/test/fixtures/pr-next-cases.json', import.meta.url), 'utf8'));
const combinations = Object.entries(domains).reduce(
  (rows, [name, values]) => rows.flatMap((row) => values.map((value) => ({ ...row, [name]: value }))),
  [{}]
);

// Expected behavior deliberately uses no table entries. In particular, a push cap
// only applies while conflict, failing CI, or fresh feedback needs work.
function expected({ state, escalation, atCap, conflict, failedChecks, feedback, checks, review, snapshotComplete, merge }) {
  if (state === 'terminal') return ['pr-terminal', 'stop'];
  if (state === 'unknown') return ['pr-state-unknown', 'wait'];
  if (escalation) return ['sensitive-feedback', 'escalate'];
  if (conflict) return atCap ? ['push-cap-conflict', 'ask-human'] : ['merge-conflict', 'resolve-conflicts'];
  if (failedChecks) return atCap ? ['push-cap-checks', 'ask-human'] : ['checks-failed', 'fix-ci'];
  if (feedback) return atCap ? ['push-cap-feedback', 'ask-human'] : ['feedback-open', 'address-comments'];
  if (checks === 'pending') return ['checks-pending', 'wait'];
  if (review === 'changes-requested') return ['review-changes-requested', 'wait'];
  if (!snapshotComplete) return ['snapshot-incomplete', 'wait'];
  if (checks === 'unknown') return ['checks-unknown', 'wait'];
  if (review === 'unknown') return ['review-unknown', 'wait'];
  if (merge === 'behind') return ['branch-behind', 'update-branch'];
  if (merge === 'draft') return ['draft-ready', 'ready'];
  if (review === 'required') return ['review-required', 'wait'];
  if (merge === 'blocked') return ['branch-blocked', 'wait'];
  if (merge === 'unstable') return ['branch-unstable', 'wait'];
  if (merge === 'unknown') return ['merge-state-unknown', 'wait'];
  assert.equal(merge, 'clear');
  return ['pr-ready', 'ready'];
}

test('pr next table conditions are typed and every rule is reachable at the intended priority', (t) => {
  const ids = new Set();
  for (const rule of rules) {
    assert.match(rule.id, /^[a-z]+(?:-[a-z]+)+$/);
    assert.ok(!ids.has(rule.id), `duplicate rule ${rule.id}`);
    ids.add(rule.id);
    assert.ok(Object.keys(rule.when).length > 0);
    for (const [name, value] of Object.entries(rule.when)) {
      assert.ok(domains[name]?.includes(value), `invalid condition on ${rule.id}`);
    }
    if (Object.hasOwn(rule, 'reason')) assert.ok(typeof rule.reason === 'string' && rule.reason.trim());
  }

  const reached = new Set();
  for (const facts of combinations) {
    const { id, action } = matchPrNextRule(facts);
    assert.deepEqual([id, action], expected(facts), JSON.stringify(facts));
    reached.add(id);
  }
  assert.deepEqual([...reached].sort(), [...ids].sort());
  assert.throws(() => matchPrNextRule({ state: 'open' }), /invalid normalized fact/);
  assert.throws(() => matchPrNextRule({ state: 'invalid' }), /invalid normalized fact/);
  const last = combinations.at(-1);
  assert.throws(() => matchPrNextRule({ ...last, state: 'open', atCap: 1 }), /invalid normalized fact/);
  t.diagnostic(`${combinations.length} normalized inputs, ${reached.size} reachable rules`);
});

test('copied Python policy matches the CLI policy and normalized snapshot decisions', (t) => {
  const havePython = spawnSync('python3', ['--version'], { encoding: 'utf8' });
  if (havePython.error?.code === 'ENOENT') return t.skip('Python 3 is unavailable');
  assert.equal(havePython.status, 0, havePython.stderr);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-next-parity-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const copy = path.join(dir, 'scripts');
  fs.mkdirSync(copy);
  for (const file of ['pr-next-policy.json', 'pr_next_step.py']) {
    fs.copyFileSync(new URL(file, scripts), path.join(copy, file));
  }
  fs.writeFileSync(path.join(dir, 'pr-next-policy.json'), '{}');

  const cases = fixture.cases.map(({ name, pr, bare, omit, opts }) => {
    const snapshot = { ...(bare ? {} : fixture.base), ...pr };
    for (const field of omit || []) delete snapshot[field];
    return { name, snapshot, opts: opts || {} };
  });
  const script = `
import json, runpy, sys
module = runpy.run_path(sys.argv[1])
match_rule, decide = module["match_rule"], module["decide"]
work = json.load(sys.stdin)
pairs = []
for facts in work["facts"]:
    rule = match_rule(facts)
    pairs.append([rule["id"], rule["action"]])
invalid = work["facts"][-1] | {"state": "open", "atCap": 1}
try:
    match_rule(invalid)
except ValueError:
    pass
else:
    raise AssertionError("expected to reject a numeric Boolean fact")
decisions = [
    decide(case["snapshot"], case["opts"].get("me", ""), case["opts"].get("cap", 3),
           case["opts"].get("pushes"), frozenset(case["opts"].get("bots", [])))
    for case in work["cases"]
]
print(json.dumps({"pairs": pairs, "decisions": decisions}))
`;
  const result = spawnSync('python3', ['-B', '-c', script, path.join(copy, 'pr_next_step.py')], {
    cwd: dir, encoding: 'utf8', input: JSON.stringify({ facts: combinations, cases }),
    maxBuffer: 8 * 1024 * 1024, timeout: 20_000
  });
  assert.equal(result.status, 0, result.error?.message || result.stderr);
  const { pairs, decisions } = JSON.parse(result.stdout);
  assert.equal(pairs.length, combinations.length);
  for (const [index, facts] of combinations.entries()) {
    assert.deepEqual(pairs[index], expected(facts), JSON.stringify(facts));
  }
  assert.equal(decisions.length, cases.length);
  for (const [index, { name, snapshot, opts }] of cases.entries()) {
    assert.deepEqual(decisions[index], decidePrNextStep(snapshot, opts), name);
  }
  t.diagnostic(`${pairs.length} rule pairs and ${decisions.length} full decisions match in Python`);
});
