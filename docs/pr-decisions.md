# Follow a pull request decision

Use `pr next` to find the next step for one pull request. The `--json` output includes the action, the `ruleId` that selected it, and a short explanation. Save a GitHub snapshot if you want to replay the decision without another network request.

```sh
pnpm repokeel pr next --pr 123 --json
pnpm repokeel pr next --input pr.json --json
```

Before making a change on GitHub based on a saved snapshot, rerun `pr next --pr` for the same pull request. A saved `fix-ci` recommendation can become `ready` when CI passes or `stop` when the pull request closes or merges.

The local Python fallback reads the same rules. It takes an existing snapshot. To collect all the fields it needs, use the command in the [PR follow-up reference](../packages/repokeel/references/pr-follow-up-loop.md).

`wait` covers checks still running, a required review or an incomplete snapshot. Read the rule and explanation to distinguish those cases. Fetch a fresh snapshot when GitHub reports an unknown merge state. An explicit empty check list shows that the snapshot contains no checks. A missing or null list leaves check status unknown. `ready` means the follow-up loop found no item to address. Follow the repository's approval and merge rules.

With complete evidence and clear checks, the loop can recommend updating a branch or marking a draft ready before waiting for a required review. GitHub requests code-owner reviews when a draft is marked ready. [Changing the stage of a pull request](https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/changing-the-stage-of-a-pull-request)

## Compare recommendations with human reviews

Run `pr approve --input evidence.json --json` in observe mode. Keep its `receipt` for the commit it evaluated. Record the human review decision and the full commit ID that the human reviewed. For each pull request, keep one row where the two commit IDs match.

```sh
pnpm repokeel pr calibrate --log reviews.jsonl --json
```

Use one JSON object per line. Here is a pretty-printed example of a record.

```json
{
  "receipt": {
    "repo": "example/project",
    "prId": 123,
    "headSha": "0123456789abcdef0123456789abcdef01234567",
    "policyHash": "0123456789abcdef",
    "mode": "observe",
    "policyValid": true,
    "decision": "fast-lane"
  },
  "human": "approved",
  "reviewedHeadSha": "0123456789abcdef0123456789abcdef01234567"
}
```

Use `approved` or `changes-requested` for a concluded review. Keep one policy hash per log. A new policy needs its own observations. The report also counts older rows with only `repokeel` and `human` as diagnostic data. The `paired` section counts distinct pull requests. Identical repeats count once. Conflicting observations, mismatched commits, mixed policies and unbound rows block readiness.

By default, readiness takes 30 matched pull requests, at least 90% agreement and zero false approvals. Include both cases the tool recommended for the fast lane and cases where a human requested changes. Read `blockerCode` for the first unmet condition. Verify the log against the original reviews before using it to change policy. Use a receipt from the current CLI with `policyValid: true`. Reissue older receipts before using them as paired evidence.

## How the rules work

The PR follow-up policy is an ordered table. The first rule whose conditions match determines the outcome. Tests enumerate the supported combinations and run the same GitHub snapshots through the CLI and Python fallback. This design draws on decision-table hit policies and bounded recommendations whose execution remains with the caller. [OMG Decision Model and Notation](https://www.omg.org/spec/DMN/1.6/) · [GoRules decision table](https://github.com/gorules/zen/blob/62cd15985841c5e92cf3a7fda5feda3ba6f31421/core/engine/src/nodes/decision_table/mod.rs) · [Qualixar Jev Decision Layer](https://github.com/qualixar/jev-decision-layer/blob/9356cd1aac3c5ee3f3594aee27fe248e534c56c0/README.md)
