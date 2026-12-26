# Audit your repository with GitHub Actions

Run RepoKeel on pull requests, on demand, or on a schedule in the repository you maintain. Each run produces a job summary. Start in `report` mode to learn which findings apply before introducing a required check.

## Install in a project

If you already have a [RepoKeel checkout](../README.md#quick-start), run the following commands from that checkout. Replace `../my-project` with the target repository. The first command prints the proposed workflow.

```sh
node packages/cli/bin/repokeel.js integrate github --path ../my-project
node packages/cli/bin/repokeel.js integrate github --path ../my-project --write
```

The second command creates `.github/workflows/repokeel-audit.yml` in the target. An identical file can be installed again. When another workflow already occupies that path, the installer reports the conflict and prints the proposal for manual review. Review and commit the workflow through the target project's usual process.

You can also copy the [complete caller workflow](../examples/workflows/repokeel-audit.yml) directly into that location. The consumer needs GitHub Actions and an allowed runner. The Action runs from the pinned RepoKeel source using the runner's JavaScript runtime. It does not require an npm installation in the project under review.

## Choose the audit behavior

| Setting | Default | Effect |
| --- | --- | --- |
| `--mode report` | Yes | Publish findings. A problem running the audit still fails the job. |
| `--mode enforce` | | A warning or error fails the job. Informational findings appear in the summary. |
| `--schedule weekly` | Yes | Request a run on Monday at 04:17 UTC. |
| `--schedule daily` / `--schedule off` | | Request a run at 04:17 UTC each day or omit the scheduled trigger. Pull request and manual triggers remain available. |
| `--stage` | `public` | Choose the expected maturity of the target project. Supported stages are `seed`, `public`, `community` and `governed`. |

To preview a stricter configuration, run `node packages/cli/bin/repokeel.js integrate github --mode enforce --schedule off --path ../my-project`. An existing installation keeps its current settings until its maintainer reviews and applies the change. For a subproject, set the Action step's `path` input to a directory relative to the checkout.

The Action exposes numeric step outputs `score`, `errors`, `warnings` and `infos`. Its job summary identifies RepoKeel and its author. Run the local CLI with the same stage to see individual findings and their evidence directly in the project.

### Publish a verified PR artifact (optional)

The default audit needs only read access. To publish a Markdown diff summary on GitHub.com, use a separate job for trusted same-repository pull requests. Replace `REVIEWED_COMMIT_SHA` with a reviewed full RepoKeel commit that includes `publish-pr-artifact`. Older pins do not support it. The final step requires proof of verification.

```yaml
name: RepoKeel artifact verification
on:
  pull_request:
    branches: [main]
permissions:
  contents: read
jobs:
  report:
    if: github.event.pull_request.head.repo.full_name == github.repository && github.actor != 'dependabot[bot]'
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      contents: read
      pull-requests: write
    concurrency:
      group: repokeel-artifact-${{ github.event.pull_request.number }}
      cancel-in-progress: false
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${{ github.event.pull_request.head.sha }}
          fetch-depth: 0
          persist-credentials: false
      - uses: omarcosdecastro/repokeel@REVIEWED_COMMIT_SHA
        id: audit
        with:
          publish-pr-artifact: 'true'
          github-token: ${{ github.token }}
      - name: Require verified readback
        env:
          RESULT: ${{ steps.audit.outputs.pr-artifact-status }}
        run: test "$RESULT" = verified
```

Use a fresh hosted runner. Do not run PR code, install project dependencies or use a local copy of the Action in this job. Protect workflow changes and restrict who can push branches. The same-repository check does not establish author trust. Never use `pull_request_target` or a personal token here. Keep the regular read-only audit for forks.

The Action compares the event head with the checkout and checks both PR revisions before and after publication. It updates `repokeel-action-diff` with commit IDs and counts for the whole PR, even when the audit uses a subdirectory. It sends no file names, source, scanner reports or logs. Use a full SHA-1 checkout. Missing history, an empty diff or an unsupported event fails the publishing step.

Only a successful readback of the linked commit and exact Markdown sets `pr-artifact-status` to `verified`. A failed enforcement check prevents publication. A failed readback can leave an artifact on the PR. Check the current revisions before retrying. [Find the Artifacts tab and verify a report](using-repokeel.md#verify-the-published-artifact). Select `repokeel-action-diff` for this job.

### What the runner inspects

The Action reads project evidence from the selected directory. For a repository with a RepoKeel codemap, it uses a temporary Git view to check tracked names and commit subjects. Standard SHA-1 checkouts are supported. Linked worktrees and Git object alternates can produce an unsupported-checkout error. The Action limits full-file reads to 32 MiB. A failure to inspect required evidence fails the step in both modes.

The workflow uses a checkout depth of 5,000 to cover the codemap’s 5,000-subject lookup. This can transfer more data than a single-commit checkout. A smaller depth can hide an older subject that supports a codemap alias.

The summary lists at most 30 distinct rules and includes counts for the entire audit. To investigate, run `audit --json` locally. The six-part audit and the separate `share check` command answer different questions. Use `share check` when preparing files for publication.

### Record scanner coverage on the runner

Use the optional `scanner-coverage` input with a reviewed Action revision that supports it. Set the input to the plan path relative to `RUNNER_TEMP`. Keep the [coverage plan and its reports](security-reports.md#record-scanner-coverage) in a private directory under that runner temp area.

Have a trusted step record scanner outcomes and write the plan. A workflow can use `if: ${{ !cancelled() }}` on the recording and audit steps to run them after a scanner step fails. Record `failed` for a scanner failure. Record `no-input` after input discovery confirms there is nothing for that scanner to analyze.

The Action adds a scanner coverage table to the job summary and exposes `scanner-coverage-status` as `complete` or `incomplete`. Incomplete coverage fails the step in `enforce` mode. An invalid plan fails either mode. The table shows public scanner IDs and fixed state and reason codes. Raw reports stay in runner temp.

A passing coverage step can include reports with findings. Keep your scanner’s findings check enabled separately. [Review incomplete reports privately](security-reports.md#can-a-complete-scan-still-have-findings).

When multiple `ran` rows have byte-identical reports, the job summary groups their public scanner IDs. Check the plan for accidental reuse. Independent scans can produce identical reports. The notice leaves `scanner-coverage-status` and enforcement unchanged.

## Operate it on GitHub

- **Scheduling.** GitHub runs scheduled workflows from the default branch. High load can delay or drop a run. Public repositories can have schedules disabled after 60 days without repository activity. The manual trigger also needs the workflow on the default branch. [GitHub workflow events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)
- **Permissions and trust.** The example grants `contents: read`, turns off checkout credential persistence and pins both actions to full commit SHAs. It uses the `pull_request` event. Maintainers can review a new upstream commit before replacing a pin. To generate a proposal for a reviewed RepoKeel revision, pass `--ref` with its full 40-character SHA. [GitHub secure use reference](https://docs.github.com/en/actions/reference/security/secure-use)
- **Organization policy.** Verify that the organization permits the pinned `actions/checkout` and `omarcosdecastro/repokeel` actions. If external actions are disallowed, request review through the organization's normal process or run the CLI in an approved environment. The supplied workflow uses `ubuntu-latest`. Runner compatibility and availability depend on the host. [GitHub enterprise Actions policies](https://docs.github.com/en/enterprise-cloud%40latest/admin/enforcing-policies/enforcing-policies-for-your-enterprise/enforcing-policies-for-github-actions-in-your-enterprise)
- **Usage and cost.** A run belongs to the consuming repository. Standard GitHub-hosted runners are free for public repositories. Private repositories have plan-dependent allowances and may incur charges. The default workflow has a ten-minute job timeout. Review the repository's Actions budget before increasing frequency. [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
- **Permitted use.** The integration checks the repository that opted in. GitHub limits disproportionate workloads and restricts commercial offerings that resell the Actions service. [GitHub additional product terms](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features#actions)

## Review security changes in pull requests

The [workflow security review example](../examples/workflows/repokeel-security-review.yml) runs a separate RepoKeel Action. Copy it to `.github/workflows/` in the project you maintain. It compares the base commit from the pull request event with the prospective merge commit tested by GitHub. A two-commit checkout depth makes the merge commit and its parents available. The job needs Git and read-only contents access.

The workflow runs a version of the auditor pinned to a full commit in the RepoKeel repository. The auditor does not execute scripts from the proposed change. It returns three numeric outputs: `introduced`, `persisting` and `removed`. Inspect the private Git diff to locate the changes. Keep report mode while evaluating a project's existing configuration. Set `strict: 'true'` to fail on newly observed findings. Missing commits, unsupported input and incomplete reads fail the step in either mode.

For [Claude Code Action input checks](security-reports.md#review-a-claude-code-action-step), pin `repokeel/security-review` to a reviewed RepoKeel commit that contains those rules. The example’s older pin predates them. RepoKeel reads workflow settings without invoking Claude or posting PR comments.

Check the [native rule coverage](security-reports.md#compare-committed-workflow-configurations) before making this job a required check. GitHub only provides a test merge commit where it can prepare one. Follow your repository's rules for conflicted pull requests.

## Post-quantum inventory

The candidate Action in this checkout reports static inventory status, file count and coverage in its job summary. Use the full CLI locally for source locations. For a pinned installation, choose a revision containing this feature. [Migration guide](../packages/repokeel/references/post-quantum.md)
