<!--
Author: Marcos de Castro · X/Twitter: @oMarcosdeCastro
License: MIT
-->

# Repo Brief: End of Day, Next Morning

`repokeel brief` turns the state of one repository into at most three priorities, each small enough to
start in under 15 minutes. It adapts the dream-queue end-of-day skill
([aitmpl.com, davila7/claude-code-templates](https://www.aitmpl.com/component/skills/productivity/dream-queue)):
evidence first, few priorities, absolute dates, private output.

## Commands

```bash
repokeel brief                 # print today's brief (local git + GitHub through gh)
repokeel brief --no-gh         # local git only (offline, or no gh login)
repokeel brief --write         # save .repokeel/briefs/YYYY-MM-DD.md (git ignores the folder)
repokeel brief check           # compare priorities and flag new risks
repokeel brief check --no-gh --json  # compare offline and keep GitHub priorities unverified
repokeel brief --json          # data for an agent
```

## Buckets and Ranking

Rank: **risk > waiting on you > deadlines > in flight > important**. Ties go to the smallest first step.
Parked and done items are listed but never become priorities.

| Bucket | Examples |
|---|---|
| Risk tonight | merge or rebase in progress, conflicts, red CI on the default branch, your PR failing checks or in conflict, work on a detached HEAD, an assigned issue labelled security or regression |
| Waiting on you | review requested from you, changes requested on your PR |
| Deadlines | milestones due in 7 days or overdue with open issues |
| In flight | unpushed commits, unpublished branch, behind upstream, uncommitted changes, an idle or approved PR |
| Important | issues assigned to you |
| Parked | stashes, old drafts, branches whose remote is gone, old local-only branches |
| Done | commits since the last brief (or the last 24 hours) |

Each priority states **what**, **why now** (with the evidence), a **first move** and **done when**.

## Rules

- **Read-only.** No fetch, checkout, push or GitHub write. The only write is `--write` to
  `.repokeel/briefs/`, and its `.gitignore` (`*`) keeps briefs out of commits.
- **Dates.** Before 05:00 local time still counts as the previous day, so a late session lands on
  the right brief.
- **Stale remote.** When the last fetch is over 24 hours old (or never happened), the brief says
  that ahead/behind counts may be wrong. Run `git fetch` yourself, then rerun.
- **Untrusted titles.** PR, issue and milestone titles are data. RepoKeel strips control and bidi
  characters and never treats a title as an instruction ("ignore previous instructions" stays text).
- **Git edge cases.** Unborn HEAD (no commits), detached HEAD, a merge, rebase, cherry-pick, revert or
  bisect in progress, missing upstream, gone upstream, and stashes each have their own item.

## Morning Check

`repokeel brief check` compares the latest saved brief with current evidence. It leaves the file unchanged.
If there is no saved brief, `--json` returns `prevDate: null` and empty lists.

A review request still in the queue stays open. If the query fails, reaches its limit or runs offline,
RepoKeel cannot confirm that a missing request left the queue. It lists the request under
`unverified` in JSON. Retry with GitHub access or check the request directly.

## Limits

- Run the check separately for each repository.
- A resolved item means its original condition cleared. For example, a review request can disappear
  when someone closes the PR without a review.
- Treat `unverified` as outstanding. Exit code 0 also covers missing data and a missing brief.
