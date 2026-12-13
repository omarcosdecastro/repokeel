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

Use `--repo owner/name` when deciding whether a particular project has enough review history. For example, if only one of 30 reviews belongs to `example/project`, this command counts one review toward the threshold.

```sh
pnpm --silent repokeel pr calibrate --log reviews.jsonl --repo example/project --json
```

The comparison ignores case. Omit `--repo` to pool repositories that use the same policy. Check the scope before using the result.

| JSON field | Meaning |
| --- | --- |
| `scope` | `repository` for one selected project or `all` for the whole log |
| `repositoryCount` | Distinct repositories with valid observations in scope |
| `excludedRecords` | Valid rows from other repositories, counted before removing duplicates |
| `paired.samples` | Distinct pull requests with matching, consistent review evidence |

If no valid receipt matches the requested project, look for `no-matching-repository` in `blockerCode`. Check the spelling and the log. RepoKeel does not query GitHub to verify that the repository exists. An unreadable log or invalid selector returns exit code 2. For a readable log, check `readyToPromote` even when the command exits with 0.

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

Use `approved` or `changes-requested` for a concluded review. Keep one policy hash per comparison. Identical repeats count once. Conflicting reviews and mixed policies in the selection block readiness. Malformed records, mismatched commits and legacy rows with only `repokeel` and `human` block readiness even when you select a repository.

By default, readiness takes 30 matched pull requests, at least 90% agreement and zero false approvals. Include both cases the tool recommended for the fast lane and cases where a human requested changes. Read `blockerCode` for the first unmet condition. Verify the log against the original reviews before using it to change policy. Use a receipt from the current CLI with `policyValid: true`. Reissue older receipts before using them as paired evidence.

## How the rules work

The repository filter draws on [Hindsight's approach to counting records within a memory bank](https://github.com/hindsightai/hindsight/blob/46cdfe528a594c9635403a9346e24b2a05d8496a/hindsight-api-slim/hindsight_api/engine/memories/pg/counts.py#L136-L154). RepoKeel computes the counts locally from your log.

The PR follow-up policy is an ordered table. The first rule whose conditions match determines the outcome. Tests enumerate the supported combinations and run the same GitHub snapshots through the CLI and Python fallback. This design draws on decision-table hit policies and bounded recommendations whose execution remains with the caller. [OMG Decision Model and Notation](https://www.omg.org/spec/DMN/1.6/) · [GoRules decision table](https://github.com/gorules/zen/blob/62cd15985841c5e92cf3a7fda5feda3ba6f31421/core/engine/src/nodes/decision_table/mod.rs) · [Qualixar Jev Decision Layer](https://github.com/qualixar/jev-decision-layer/blob/9356cd1aac3c5ee3f3594aee27fe248e534c56c0/README.md)
