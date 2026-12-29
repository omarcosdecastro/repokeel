# Releasing RepoKeel

This procedure is for maintainers of this repository. It does not grant publication rights to the audit Action.

For `prepare`, `publish` and `verify`, use a single fetch URL and a single push URL for `origin`. Both must point to `https://github.com/omarcosdecastro/repokeel` or `git@github.com:omarcosdecastro/repokeel`. The `.git` suffix is optional. If set, `GITHUB_REPOSITORY` must equal `omarcosdecastro/repokeel`.

## Check the codemap before sharing

The release tool renders the expected HTML using the public repository name, `repokeel`. It compares the complete page during preparation, CI review, publication and verification. If the check fails, inspect the root package name, rebuild with `pnpm repokeel codemap build` and review the three files together. Renaming the checkout is unnecessary.

## Prepare one draft

1. Merge the user-facing changes and their notes under `## Unreleased`. Start in a clean, disposable checkout of current `main` with Node 22, pnpm and GitHub CLI authenticated as a maintainer. Use GitHub noreply addresses for the Git author and committer. Run `pnpm install --frozen-lockfile --ignore-scripts`.
2. Choose a higher stable version. For example, `node scripts/release/run.mjs prepare v0.13.2` creates a branch, updates the version fields, promotes the notes, rebuilds the codemap, runs checks, commits, pushes and opens a draft PR. Run it only with approval for those writes.
3. Review the diff and checks. Release branches share one name per previous version, such as `codex/release-after-v0.13.1`. Update the existing draft if one exists. Mark any manually prepared release PR with the `release` label. If the push succeeded but PR creation failed, inspect the reserved branch and open the draft from it.
4. Follow the human approval and rollback rules in AGENTS.md. Merge that PR into `main`. Keep other changes off `main` until publication finishes.

## Publish the merge

Wait for CI, Application security and RepoKeel Actions security on the merge. In Actions, run **RepoKeel release** on `main`, enter the reviewed tag and select **publish**. Alternatively, in a fresh checkout of that merge, run `node scripts/release/run.mjs publish v0.13.2` with the actual version.

The job requires the latest successful push runs for that SHA, both exact identity verdicts and zero CodeQL artifacts. If attempts are mixed, rerun all jobs of the affected workflow. The job never prints raw logs. A tag at a different commit blocks publication. A retry can reuse a matching tag after an interrupted release.

Before each write, the publisher rechecks main, competing release PRs, the candidate tag and the previous release ID, target and tag. These reads are separate from the writes. If a check stops publication after tag creation, inspect the tag and previous release before retrying.

## Confirm the public listing

GitHub may show the release as Latest before it appears in Marketplace history. Both `publish` and `verify` check the public listing immediately. If it is still pending, they wait 5, 10 and 20 seconds before successive reads. Each retry requests a fresh page. The job reports the number of reads in `marketplaceAttempts`. It never repeats tag creation, release creation or workflow checks during these waits.

The job checks `main`, the tag and the latest release ID and target before and after each read. A change stops confirmation. Exit 3 means the listing is still pending after four reads. Open the printed GitHub editor link, confirm the tag and category, select **Publish this Action to the GitHub Marketplace** and save. See [GitHub's publication instructions](https://docs.github.com/en/actions/how-tos/create-and-publish-actions/publish-in-github-marketplace).

Run the workflow again with **publish** cleared, or run `node scripts/release/run.mjs verify v0.13.2`. Expect `marketplace: verified`. The check uses the anonymous listing. A page format change, missing evidence or network failure blocks confirmation. The historical v0.13.1 tag remains on its original PR commit. Its tree matched the merge, and verification reports that exception separately.

## Confirm downstream validation

From v0.16.0, check for both `marketplace: verified` and `validation: verified`. The [test repository](https://github.com/omarcosdecastro/repokeel-codeql-validation/actions/workflows/release-coverage.yml) discovers published releases every three hours. To check sooner, run **RepoKeel release coverage** on its `main` branch. The publisher reads public evidence without requesting write access to the test repository.

The test workflow runs on the test repository's own commit. It checks out the published RepoKeel SHA separately. Each receipt binds the release ID to that full SHA. `validationRun` identifies the test run.

Each row adds one required status to the previous rows. Append the exact release tag, including the leading `v`, to each prefix.

| First stable version | Status prefix | What the test covers |
| --- | --- | --- |
| v0.16.0 | `repokeel/coverage-codemap/` | Scanner coverage and codemap privacy |
| v0.18.0 | `repokeel/release-contract-v18/` | PowerShell downloads, scanner guidance and native build maps |
| v0.20.0 | `repokeel/sharing-v20/` | Git LFS coverage and telemetry credentials |
| v0.21.0 | `repokeel/pipeline-v21/` | Private dlt, Streamlit and Meltano files |
| v0.22.0 | `repokeel/map-snapshot-v22/` | Pinned map snapshots and workflow configuration ranking |

The verifier requires four receipts for v0.21.x and five for v0.22.0 and later. Each required receipt must come from the GitHub Actions bot and identify the same successful run. The verifier checks that each required probe step succeeded and ties each distinct status to the recording step of the current attempt. A missing or pending receipt keeps validation pending. A conflicting identity or a newer failure blocks verification even if an older run passed.

Before writing the tag and again before creating the release, the publisher rechecks the previous release's evidence. If the validation run changes, inspect it and restart the publication check. Keep any matching tag in place.

If the listing is ready and a required receipt is pending, the publisher retries after 10, 20 and 40 seconds. Exit 4 means only downstream validation is pending. When both checks are pending, GitHub Actions reports both and exits with code 3.

Confirm the Marketplace checkbox if needed. Wait for **RepoKeel release coverage** to pass in the test repository, then run **RepoKeel release** with **publish** cleared. Do not republish the release. A mismatch stops verification. Both preparation and publication of the next version require the previous release's evidence.

## Recovery

If a write times out, check the remote tag, release ID and target before retrying. If the release exists at the reviewed SHA, use `verify`. If only the matching tag exists, rerun `publish` from the same merge. Stop on any conflicting target.

If preparation fails, preserve any work you need and start from a clean checkout. Before publication, revert a bad metadata change through review. Never move an existing tag. If main advances during publication or the release is wrong, inspect the published refs and prepare a reviewed correction. Do not publish from an unmerged branch. The workflow cannot prevent direct writes by administrators.
