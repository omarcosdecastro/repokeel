<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

# Using RepoKeel

Choose a task below. Run the commands from the RepoKeel checkout after the [full CLI setup](../README.md#use-repokeel-on-your-project). Set `REPO` to the absolute path of the project you want to inspect or change.

```bash
REPO="/path/to/my-project"
```

You can also give an agent the example request under each task. Point the agent to the [RepoKeel skill](../packages/repokeel/SKILL.md) and name the target checkout.

For a team setup, [add RepoKeel to your project](project-integration.md) and pin the commit you want everyone to use.

## Check a README without installing packages

From the RepoKeel checkout, run the following with Node.js 20 or later.

```sh
node bin/readme-check.mjs --path examples/quick-start-drift --json
```

The [example](../examples/quick-start-drift/README.md#quick-start) refers to `npm run dev`. Its [package.json](../examples/quick-start-drift/package.json) defines `start`. The check reports `README_MISSING_PACKAGE_SCRIPT` at `README.md:13`. On a copy of the example, change that line to `npm run start` and repeat the check. The warning disappears. To use the same check on your project, give `--path` the path to your checkout.

The rule compares literal `npm run NAME` and `pnpm run NAME` examples in shell code blocks under Quick Start or Getting Started headings with the root package scripts. The seven translated Quick Start headings used by RepoKeel also work. The standalone command reads regular README files up to 1 MiB inside the selected checkout. It skips ambiguous shell or workspace contexts and unavailable manifest evidence, including manifests above 256 KiB. The check reads the instructions and manifest. Run a documented command separately when you need to verify what it does.

## Audit a Checkout

> Audit my checkout at /path/to/my-project with RepoKeel. Report the findings by severity and cite the files. Keep the checkout read-only.

```bash
pnpm repokeel audit --path "${REPO:?}" --top 3
pnpm --silent repokeel audit --path "${REPO:?}" --json --compact
```

Choose the view that fits the next step.

| Task | Flags | What to read |
| --- | --- | --- |
| Pick the first fixes | `--top 3` | Up to three findings by severity. Ties keep their original order. Choose 1–10 and add `--json` to read `omittedFindings`. |
| Give an agent the complete list | `--json --compact` | One line of JSON. The top-level `findings` array keeps every entry in audit order. Each layer gives its score and `totalFindings`. |
| Use a reader that expects nested lists | `--json` | The full report includes both `findings` and `layers[id].findings`. |

In compact output, `omittedFindings` is zero. To recover one layer's list, filter `findings` by `finding.layer === id`. Combining `--compact` with `--top` or using it without `--json` returns exit code 2.

The audit reads local files. Every view uses the full audit for scoring and `--strict` exits with code 1 on any warning or error. The JSON report names RepoKeel and its author in `generator`.

For GitHub settings, see the [remote checks](../packages/repokeel/references/cli-commands.md#maintain).

## Find files to read first

For a large Git checkout, start with the [repo map](repo-map-specification.md#explore-a-committed-tree). It lists paths from the last commit without including source text.

```sh
pnpm --silent repokeel map --path "${REPO:?}" --json
```

Choose a directory from the result and repeat with `--focus DIR --limit 5`. If you know part of a filename, add `--match`. For example, this command looks for files such as `router.ts` and `router.test.ts` anywhere under the target.

```sh
pnpm --silent repokeel map --path "${REPO:?}" --json --match router --limit 5
```

Check `coverage.omitted` for matches beyond the limit. A filename alone cannot tell you which symbols a file defines.

## Audit Agent Instructions

Run these from the RepoKeel checkout with `REPO` pointing at the project.

```sh
pnpm --silent repokeel agents inventory --path "${REPO:?}" --json
pnpm --silent repokeel agents check --path "${REPO:?}" --strict --json
```

Use the inventory to locate long instructions, rules and skill resources. It reports paths, roles, sizes and coverage from file metadata. Check which files an assistant loads in its own host.

Git mode covers tracked paths and unignored new files within `--path`. The inventory reports partial coverage if it cannot get regular-file metadata for a listed path. Outside Git it searches up to six nested directories and inspects up to 10,000 entries. Check the `coverage` field before using the result.

Start with one rule that prevents a recurring defect. Add a regression test, schema check or lint to the workflow that owns the rule. Run it on both a passing case and the defect before you shorten the instruction. Keep approval decisions and guidance that depends on judgment. See [the project integration guide](project-integration.md#check-instructions-in-ci) for the CI step.

### Check a skill's linked files

Suppose `SKILL.md` links to `references/setup.md`. That guide links to `../scripts/check.py`. If you omit the script, both `agents check --strict` and `share check --strict` fail. A finding with `"linkLines": [6, 5]` means to open the guide linked on line 6 of `SKILL.md` and check line 5 of that guide. The finding leaves out the link destinations.

Read `skillResources.status` in the JSON report before reporting coverage.

| Status | What it means |
| --- | --- |
| `complete` | The check finished and found the supported linked files. |
| `no-skills` or `no-links` | The selection contained no skills, or the skills had no supported links. |
| `unavailable` | At least one linked file was missing, excluded by Git or unsafe to read. |
| `incomplete` or `unobserved` | A limit or read error interrupted the check, or file selection failed. Inspect the findings before retrying. |

An overall status of `complete` can include skills with no supported links. For example, if one skill has two working links and another has none, both commands report `1 complete` and `1 no-links` under **Skills by status**.

In JSON, `skillResources.byStatus` counts each selected `SKILL.md` once. The four counts add up to `skillsSelected`. The first applicable status wins in this order — `incomplete`, `unavailable`, `complete`, `no-links`. An unreadable skill counts as `incomplete`. A gap in file selection can affect the overall status without adding a skill to the counts. `share check` includes skills from the submodules it inspects.

RepoKeel follows inline links through `.md` guides in `references/` and checks that linked files in `scripts/` and `assets/` exist. It skips examples in code blocks, external URLs and links outside those folders. It never runs a linked script. Test skill selection and behavior separately in the intended assistant.

`linksChecked` counts supported link occurrences. `referenceDocumentsRead` counts each guide once per skill, even in a cycle. Several failures can share one warning. Check `unavailable` for the total. Rerun after each fix to see any remaining failures.

Each skill has a budget of 128 guides, 1 MiB per guide, 4 MiB of guides in total and 4,096 inline links before filtering. If the check exceeds a limit, it reports incomplete coverage and fails in strict mode.

### Compare instruction changes

1. Pick a representative task. Record its probes, score and decision threshold before running it.
2. Use independent copies of the same commit. Vary only the instructions and references under review. Keep the model, tools and dependencies fixed.
3. Run each version in at least three fresh sessions. Record automatically loaded text, observed reads, token use and elapsed time.
4. Give a separate reviewer anonymous diffs and artifacts. Run the same probes for every patch. Apply the decision only to the task and rules the study covered.

## Check Files Before a Public Push

Run this from the RepoKeel checkout, with `REPO` set to the Git project you plan to share.

```sh
pnpm --silent repokeel share check --path "${REPO:?}" --strict --json
```

Look at the reported file, the Git snapshot and the rule. A sensitive value can still be staged after you edit the working copy. Review the staged diff and rerun the check before publishing. The check covers the current working tree, index and HEAD. For earlier commits, see [Check unpublished commits](#check-unpublished-commits). For an initialized first-level submodule, the check also covers its working files, index and pinned commit. If the pin differs or coverage is incomplete, `--strict` fails. [Compare the three commit IDs](project-integration.md#pin-the-checkout) before updating a checkout.

Before sending a branch to GitHub, use [`share push-check`](../packages/repokeel/references/shareable-repo.md#verify-a-push-plan). It checks one exact Git command, push destination and commit offline. Confirm authorization separately. For scanner reports, follow the [private security report review guide](security-reports.md).

### Check unpublished commits

Use this optional redacted Gitleaks check in a trusted full clone of a branch with an already published ancestor. Set `REPO` as above. Set `PUBLISHED_BASE` to a reviewed published ancestor and `PUSH_COMMIT` to the approved full commit ID. Set `REVIEWED_GITLEAKS_CONFIG` to the absolute path of a rules file you control and have reviewed. To include the built-in rules, set `useDefault = true` in the config's `[extend]` section.

```sh
(
  test "$(git -C "${REPO:?}" rev-parse --is-shallow-repository)" = false &&
  base=$(git -C "$REPO" rev-parse --verify --end-of-options "${PUBLISHED_BASE:?}^{commit}") &&
  head=$(git -C "$REPO" rev-parse --verify --end-of-options "${PUSH_COMMIT:?}^{commit}") &&
  test "$head" = "$PUSH_COMMIT" &&
  git -C "$REPO" merge-base --is-ancestor "$base" "$head" &&
  git_dir=$(git -C "$REPO" rev-parse --absolute-git-dir) &&
  gitleaks git --config "${REVIEWED_GITLEAKS_CONFIG:?}" --redact=100 \
    --gitleaks-ignore-path "$git_dir" --ignore-gitleaks-allow \
    --log-opts "$base..$head --diff-merges=first-parent --no-ext-diff --no-textconv" "$git_dir"
)
```

Git selects the commits reachable from `PUSH_COMMIT` that are outside the published base's history. Gitleaks scans their patches. Using the Git metadata directory keeps working-tree ignore rules outside the scan.

Keep diagnostics private and investigate any nonzero exit status. If you find a real exposed credential, revoke or rotate it before considering a history rewrite. [GitHub guidance for removing sensitive data](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)

For a first publication with no published ancestor, or when pushing other refs, use the Git mode to scan the history you actually plan to push. [Gitleaks Git documentation](https://github.com/gitleaks/gitleaks/blob/83d9cd684c87d95d656c1458ef04895a7f1cbd8e/README.md#git)

## Preview and Apply Fixes

> Use RepoKeel on /path/to/my-project. Preview the proposed README and project-file changes, show me what will change, and wait for my approval before applying.

```bash
pnpm repokeel plan --path "${REPO:?}"
pnpm repokeel apply --path "${REPO:?}" --preview
```

Inspect `"$REPO/.repokeel/preview/"` and compare the drafts with existing files. When you approve the changes, run the write with the same options you used for the preview.

```bash
pnpm repokeel apply --path "${REPO:?}" --write
git -C "${REPO:?}" status --short
git -C "${REPO:?}" diff
pnpm repokeel audit --path "${REPO:?}" --top 3
```

RepoKeel keeps existing governance files and backs up files it replaces under `.repokeel/backup/`.

Use `--credit source`, `--credit visible` or `--credit off` with `init`, `plan` and `apply` to choose how a generated README credits RepoKeel. `source` adds an HTML comment by default for a new generated README. `visible` adds a line readers can see. `off` omits generated credit. Existing READMEs keep their current credit state unless you choose an option. Use the same credit option for the preview and write. See [license and credit](license-and-credit.md) and [CITATION.cff](../CITATION.cff).

## Check Commit Messages

> Check the commit messages in /path/to/my-project against its commit rules. Show any fixes before I commit or rewrite history.

Run this from a branch with commits ahead of its upstream, or supply a range such as `--range main..HEAD`. Set `MESSAGE` to a file with the proposed message to check it before committing.

```bash
pnpm repokeel commit check --path "${REPO:?}"
MESSAGE="/path/to/commit-message.txt"
pnpm repokeel commit check --path "${REPO:?}" --message-file "$MESSAGE" --strict
```

RepoKeel checks private session links along with the commit rules. See the [CLI reference](../packages/repokeel/references/cli-commands.md#ship) for supported providers. A privacy finding gives the provider and line number. Keep co-author credits, DCO sign-offs and required AI disclosures when removing a link. Once you've reviewed the staged diff and the message, Git records the commit with `git -C "${REPO:?}" commit -F "$MESSAGE"`.

To check messages as Git records them, preview `pnpm repokeel commit hook --preview --path "${REPO:?}"`. With `--write`, RepoKeel installs into that clone's private hooks directory if the destination is free. The hook uses the Node and CLI paths that installed it. If your workflow manages hooks elsewhere, the preview explains how to run the check manually.

## Draft a Pull Request

> Draft a PR for my branch in /path/to/my-project. Use the actual diff and the checks you ran. Mark skipped checks. Ask before you push or open the PR.

This Bash example uses a feature branch in the same GitHub.com repository as its `main` base. Set `REPO`, `PUSH_REMOTE`, `PUSH_URL`, `PUSH_COMMIT` and `PUSH_REF` from the [reviewed push plan](../packages/repokeel/references/shareable-repo.md#verify-a-push-plan). The example assumes committed README changes. For other changes, run the project's relevant check and supply its command and outcome.

Confirm that the local checkout is clean and its HEAD is the approved `PUSH_COMMIT` before drafting.

```bash
test "$(git -C "${REPO:?}" rev-parse --verify HEAD)" = "${PUSH_COMMIT:?}" &&
  worktree_status=$(git -C "$REPO" status --porcelain) &&
  test -z "$worktree_status"
```

Continue when the local check succeeds. These commands prepare a draft in a local temporary file.

```bash
BASE=main
BODY="$(mktemp)"
pnpm repokeel pr risk --path "${REPO:?}" --base "$BASE"
if pnpm repokeel readme check --path "${REPO:?}" --strict; then
  RESULT=passed
else
  RESULT=failed
fi

pnpm repokeel pr format --path "${REPO:?}" --base "$BASE" \
  --summary "Document how to run the project locally" \
  --why "Give readers a way to try the project from a fresh checkout" \
  --diagram "README -> setup commands -> first local run" \
  --diagram-description "The README points readers to the commands for a first local run." \
  --check-command 'pnpm repokeel readme check --path "${REPO:?}" --strict' \
  --check-result "$RESULT" \
  --limitations "Fresh-checkout setup and startup were skipped." \
  --output "${BODY:?}" &&
  cat "$BODY"
```

Adjust the summary, reason and diagram to match your diff. Use `--evidence` for actual output and `--limitations` for gaps. If a check did not run, report `not-run` or `skipped`. The formatter checks the draft for private session links before displaying or saving it.

Check the commit messages through the approved commit and check the draft body locally.

```bash
test -s "${BODY:?}" &&
  pnpm repokeel commit check --path "${REPO:?}" --range "${BASE:?}..${PUSH_COMMIT:?}" &&
  pnpm repokeel pr check --path "$REPO" --body-file "$BODY"
```

Run the [push plan check](../packages/repokeel/references/shareable-repo.md#verify-a-push-plan) on the exact Bash `push_argv` array defined there. After the local checks pass, the result is `match`, and you have push authorization, run that same array in the same shell.

```bash
"${push_argv[@]}"
```

After the push succeeds, set `PR_REPO` to the reviewed `owner/name` from `PUSH_URL`. Use the authenticated GitHub CLI to read the published branch SHA. Run the final command only after this check succeeds and you have separate authorization to open the PR.

```bash
test -n "${PR_REPO:-}" &&
  published_sha=$(gh api graphql --hostname github.com \
    -f query='query($owner: String!, $name: String!, $ref: String!) {
      repository(owner: $owner, name: $name) { ref(qualifiedName: $ref) { target { oid } } }
    }' \
    -f owner="${PR_REPO%/*}" -f name="${PR_REPO#*/}" -f ref="${PUSH_REF:?}" \
    --jq '.data.repository.ref.target.oid') &&
  test "$published_sha" = "${PUSH_COMMIT:?}"
```

Pass the reviewed repository and branch explicitly. `--head` skips the GitHub CLI's implicit push or fork step. [GitHub CLI `gh pr create` reference](https://cli.github.com/manual/gh_pr_create)

```bash
gh pr create --repo "github.com/${PR_REPO:?}" --draft --base "${BASE:?}" \
  --head "${PUSH_REF#refs/heads/}" --body-file "${BODY:?}"
```

For an existing PR, use `pnpm repokeel pr check --pr 123 --repo owner/name` to check its description. Use `pnpm repokeel pr next --path "${REPO:?}" --pr 123` to print one next action. Use the [PR decision guide](pr-decisions.md) to inspect a rule, replay a snapshot, or compare recommendations with human reviews. A human with write access must approve an agent-authored PR before merge.

## Prepare a GitHub PR artifact

Use `pr artifact` to show reviewers the size of a change without publishing file names or source text. The command prints Markdown and runs offline. It does not run tests, approve the PR or contact GitHub.

From the RepoKeel checkout, set `PR_URL` to the GitHub.com pull request URL and `REPO` to the root of a trusted checkout at the PR head. Both commits and their common history must be available locally. The first command reads the PR from GitHub. The shell saves the draft in a temporary directory.

```bash
revisions=$(gh pr view "${PR_URL:?}" --json baseRefOid,headRefOid --jq '[.baseRefOid,.headRefOid] | join(" ")') &&
  read -r base head <<< "$revisions" &&
  draft=$(mktemp -d) &&
  pnpm --silent repokeel pr artifact --path "${REPO:?}" --base "${base:?}" --head "${head:?}" > "$draft/report.md" &&
  cat "$draft/report.md"
```

Review the commit IDs and counts. The comparison starts at the common ancestor. A rename counts as a deletion and an addition. Keep private scanner reports, logs and credentials out of the artifact.

### Publish the reviewed draft

GitHub's [PR Artifacts preview](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/adding-artifacts-to-a-pull-request) uses a separate GitHub CLI extension. Publishing under the same name updates your artifact. Only run this step with permission to publish or replace it. Use the same shell and PR URL. If either commit changed, regenerate and review the draft.

```bash
current=$(gh pr view "${PR_URL:?}" --json baseRefOid,headRefOid --jq '[.baseRefOid,.headRefOid] | join(" ")') &&
  test "$current" = "${base:?} ${head:?}" &&
  test -s "${draft:?}/report.md" &&
  pnpm --silent repokeel pr artifact --path "${REPO:?}" --base "$base" --head "$head" > "$draft/current.md" &&
  cmp -s "$draft/report.md" "$draft/current.md" &&
  gh pr-artifact publish "$PR_URL" --name repokeel-diff --commit "$head" --body-file "$draft/report.md"
```

### Verify the published artifact

Open **Artifacts** on the PR and select `repokeel-diff`. If the tab is missing even after a successful publish, open your profile menu on GitHub.com. Choose **Feature preview** → **Pull Request Artifacts** → **Enable**, then reload the PR.

Follow GitHub's [associated commit](https://docs.github.com/en/pull-requests/reference/pull-request-artifacts#commit-association) link and compare its SHA with the current PR head. The SHA in the report text alone cannot confirm the association. Check the counts and commit IDs against the reviewed draft. If the base or head changed, regenerate and review the draft before publishing an update.

For an optional read-only check, replace the four uppercase placeholders with the repository owner, repository name, PR number and artifact number. Run this in the same shell with `jq` installed. It checks both PR revisions, the linked commit and the exact report text, including trailing newlines. It prints only a Boolean on success or mismatch.

```bash
(
  set -o pipefail
  current=$(gh pr view "${PR_URL:?}" --json baseRefOid,headRefOid --jq '[.baseRefOid,.headRefOid] | join(" ")') &&
    gh api repos/OWNER/REPO/pulls/NUMBER/artifacts/ARTIFACT_NUMBER |
    jq -e --arg current "$current" --arg base "${base:?}" --arg head "${head:?}" \
      --rawfile report "${draft:?}/report.md" '
        $current == ($base + " " + $head) and
        .artifact.commit_oid == $head and .artifact.body == $report'
)
```

If the preview is unavailable, share the reviewed summary in the PR description with the same approval.

## Run a Recurring GitHub Audit

Print a caller workflow with the default weekly schedule and report mode.

```bash
pnpm --silent repokeel integrate github --path "${REPO:?}"
```

Review the workflow before using `--write` to create `.github/workflows/repokeel-audit.yml` in the project. Use `--schedule daily`, `--schedule weekly` or `--schedule off` to select the schedule. Choose `--mode enforce` if warnings or errors should fail the job. Follow the [GitHub audit setup](github-audit.md) to publish and verify the workflow in GitHub.

For other checks, see the [CLI reference](../packages/repokeel/references/cli-commands.md).
