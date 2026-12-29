# Changelog

## Unreleased

- `agents check` and `share check` now show how many skills have each resource status. Read `skillResources.byStatus` in JSON to see how many skills had no supported links, even when the overall status is `complete`.

## 0.22.1

- For v0.22.0 and later, the release verifier now requires a fifth receipt and a successful probe step for pinned map snapshots and workflow configuration ranking.

## 0.22.0

- `map --json --commit ID` repeats a query at a full local commit ID, even after `HEAD` moves.
- Both map formats now rank Windmill and Trigger.dev configuration files above ordinary source files.

## 0.21.1

- The release verifier now requires the Git LFS and telemetry receipt from v0.20.0 and the pipeline privacy receipt from v0.21.0. All required receipts must identify the same validation run and release commit.

## 0.21.0

- `share check` now flags `.dlt/secrets.toml`, `.streamlit/secrets.toml` and `.meltano/meltano.db` with its SQLite sidecars (`-journal`, `-wal`, `-shm`).

## 0.20.0

- `share check` and `preflight` now flag Grafana service account tokens, literal SigNoz ingestion keys and Basic or Bearer credentials in OpenTelemetry exporter headers.
- `share check` now warns when it cannot match a Git LFS pointer to the scanned working file by size and SHA-256.

## 0.19.1

- The release workflow now reports both pending checks when the Marketplace listing and downstream validation need attention. It keeps exit code 3 and explains how to verify without publishing again.

## 0.19.0

- The release verifier now requires both downstream checks for v0.18.0 and later. It rejects receipts from different runs and rechecks the preceding release before each publication write.
- `map --json --match NAME` finds committed files by part of their filename. Combine it with `--focus` to narrow the search before applying the result limit.

## 0.18.0

- `map` and `map --json` now prioritize root CMake and Bazel files. Nested build files rank below the README.
- `share check` now flags PowerShell downloads piped to expression evaluation through `irm` or `Invoke-RestMethod`. It also scans `.psm1` modules and checks PowerShell downloads from movable GitHub refs.
- `security coverage` and the GitHub Action summary now explain why a complete scan can still have findings and what to check for `partial-report`. JSON, Action outputs and exit codes stay the same.

## 0.17.0

- `security review` and the workflow review Action now flag five [Claude Code Action settings](docs/security-reports.md#review-a-claude-code-action-step) that can widen access or expose tool output. New findings count in strict mode even when the total stays the same.
- The optional agent approval template now pins the approval check to the commit for v1.0.298. The approval code and permissions are unchanged.

## 0.16.2

- `codemap build` uses the root package name or `Repository` for the page title and embedded project label. Rebuild existing maps to remove checkout folder names.
- Release checks now reject a codemap that differs from the page rendered with RepoKeel’s canonical name.

## 0.16.1

- Release verification now checks that the test repository ran the scanner and codemap checks against the exact published commit. A missing receipt blocks the next release. Maintainers can retry verification without republishing. (#64)

## 0.16.0

- `codemap status --json` now returns JSON and exits with code 1 when it cannot read or parse the map. It omits parser diagnostics and filters lock metadata. (#61)
- The `repo` field in `codemap status --json` changed from an absolute path to `.`. If you collect results across projects, store a separate project ID with each result. (#61)

## 0.15.0

- `security triage` classifies an existing finding offline using the reviewer’s assessment of scope, evidence, impact and prior reports. It never authorizes testing or submits a report. (#58)
- The security policy clarifies that fixes target the latest stable release and explains how to report findings privately without sharing raw scanner reports. (#58)

## 0.14.0

- `brief check` marks saved GitHub priorities as `unverified` when it lacks evidence that they cleared. With no saved brief, `--json` returns `prevDate: null` and empty lists. (#56)
- Markdown repository maps list tools recognized from configuration files and root package dependencies. These declarations cannot confirm that a tool ran or that tests passed. (#56)
- `security coverage` and the GitHub Action flag byte-identical reports from scanners marked `ran`. The CLI adds `repeatedReports` to JSON only for matches. Independent scans can produce identical reports, so the notice leaves coverage status, exit codes and enforcement unchanged. (#55)
- The release scripts verify the fetch and push URLs for `origin`. The publisher rechecks `main`, competing release PRs, tags and the previous release before creating a tag or release. (#54)

## 0.13.3

- The release workflow retries a pending Marketplace listing up to three times without republishing the release.

## 0.13.2

- The maintainer release flow checks for competing PRs, verifies CI and both CodeQL verdicts on the merge, and checks public Marketplace history.

## 0.13.1

- `audit` rejects misspelled or repeated flags and values on switches such as `--strict`. It warns when it cannot verify the root `package.json`. (#48)
- `identity social --upload-snippet` prints the upload snippet only when `origin` points to GitHub and a local `origin` tracking ref contains the card’s commit. (#48)
- The RepoKeel skill explains how to verify a specific repository rule on request. (#48)

## 0.13.0

- A separate CodeQL workflow now requires zero findings for GitHub Actions. The JavaScript and TypeScript gate remains unchanged. (#46)

## 0.12.0

- Set `publish-pr-artifact` to `true` to publish a diff summary for trusted same-repository pull requests. The Action checks that the published report matches the draft exactly and that the PR commits are still current. (#44)

## 0.11.1

- The guide explains how to enable GitHub’s Pull Request Artifacts preview and optionally verify a published report against the reviewed draft and current PR commits. (#42)

## 0.11.0

- `pr artifact` compares two commits offline and prints a Markdown summary of the change size without file names or source text. (#41)

## 0.10.0

- `map --json` ranks paths from `HEAD` and reports how many files it shows, omits or excludes. Use `--focus` to select a directory and `--limit` to cap each list. (#40)

## 0.9.0

- `pr calibrate --repo owner/name` measures agreement for one repository. The report counts excluded records and explains when the log has no matching evidence. (#38)
- `audit --json --compact` prints each finding once on a single JSON line. It keeps the full audit order, layer scores and strict exit status. (#37)
- `agents check` and `share check` now follow links through a skill's reference guides. Both commands report how many links they checked and warn when they cannot finish. (#37)

## 0.8.0

- `share check` now checks initialized first-level Git submodules at the recorded commit. Missing, divergent and unsupported checkouts still fail `--strict`. (#36)

## 0.7.0

- `audit --top 3` shows the highest-severity findings and how many remain. The score and strict checks still use the full audit. (#34)
- README previews link to detected examples, commands and project files. `readme check` offers navigation suggestions separately from findings. (#34)
- A failed social card conversion preserves the previous PNG. Python setup and CI drafts require `pyproject.toml` before selecting `uv` from a lockfile. (#34)
- The CLI rejects ambiguous checkout paths, invalid audit and planning options, and conflicting preview and write flags. (#34)
- The English README and its seven translations now include a diagram of the review process. (#34)
- The CLI's `share push-check` checks the literal arguments, effective destination and local commit history for one GitHub HTTPS branch push. It reports a verdict without printing paths, URLs or refs. (#33)

## 0.6.3

- The security reports guide explains how to trace object-level permissions for application records and verify allowed and denied operations with synthetic test cases. (#31)

## 0.6.2

- The CLI's `share check` flags files copied into the repository under the numbered run path documented by Cloudflare's `security-audit-skill`. It omits file names and contents from these findings. (#29)

## 0.6.1

- The PR decisions guide tells maintainers to rerun `pr next --pr` before making a change on GitHub based on saved advice. (#27)

## 0.6.0

- The CLI and GitHub Action audit cryptographic configuration and public-key API signals by default. The Action job summary reports inventory status, files inspected and scan coverage. (#25)
- Plan a post-quantum migration for applicable projects. Use `pqc migrate` to preview or apply a reviewed hybrid TLS or SSH fragment. Use `pqc prioritize` to triage privately supplied asset observations. (#25)

## 0.5.1

- The CLI's `pr next` and its Python fallback give the same scope guidance when review comments need attention. Keep fixes to defects the pull request introduced or worsened. (#23)
- The review follow-up guide explains how to verify findings against the merge base and reviewed head, connect edits to in-scope findings, and record existing issues for follow-up. (#23)

## 0.5.0

- The CLI's `commit check` and `pr check` report private session links in commit messages and pull request descriptions by provider and line. `pr format` checks draft descriptions before printing or writing them. (#21)
- The CLI recognizes supported link formats for Claude Code, Claude Desktop and Claude web chats, Codex threads and cloud tasks, Antigravity Remote Control, OpenCode desktop and self-hosted sessions, Grok Build Cloud Agents, and GitHub Copilot app-local sessions. It reports findings without opening or quoting links and preserves credits, sign-offs, license notices, and required disclosures. (#21)

## 0.4.0

- The CLI adds `security coverage` to check whether expected scanners ran successfully or have a recorded no-input outcome. It reports coverage status and scanner states from a supplied plan. (#19)
- The GitHub Action accepts an optional `scanner-coverage` plan under `RUNNER_TEMP`. It adds a coverage table to the job summary, exposes `scanner-coverage-status`, and fails on incomplete coverage in enforce mode. Raw scanner reports stay on the runner. (#19)

## 0.3.0

- The full CLI adds `agents inventory`. It lists paths, roles, byte sizes and coverage for supported instruction and documentation files using metadata. (#17)
- `agents check --strict` and `share check --strict` fail when agent-file discovery is incomplete or a selected `SKILL.md` is unreadable. The project integration guide shows how to run the full CLI's strict agent check in CI. The root GitHub Action runs the repository audit. (#17)
- `map` reports observed files and configuration signals and marks unverified runtime behavior as unknown. (#17)
- README audits validate `repo://` citations against readable files inside the checkout and check that any line range is positive, ordered and within the file. (#17)
- RepoKeel's own instructions are shorter, and its agent guides show how to turn repeatable rules into executable checks. (#17)

## 0.2.1

- `agents check` and `share check` warn when explicit relative links in `SKILL.md` point to unavailable bundled files under `references/`, `scripts/`, or `assets/`. (#15)

## 0.2.0

- `deps check` reports coverage for each audited manifest, including supported Python requirements files and `pyproject.toml`. It records lockfile presence separately and marks agreement as unchecked. (#6)
- README checks use visible text for presentation and quality signals and resolve links with percent-encoded heading fragments. (#7)
- RepoKeel checks its CodeQL results against the identities of its two reviewed findings. Other JavaScript and TypeScript projects can compare results with their own reviewed baseline. (#8, #9)
- Downstream workflows can require a reviewed CodeQL baseline and fail if it is missing. RepoKeel CI verifies that the reusable workflow's pinned commit is reachable from the public `main` branch. (#10, #11)
- The Pages CMS guide explains how to review edits from an editorial branch before publishing. The sharing guide shows how to scan unpublished Git commits for secrets with redacted output. (#12, #13)

## 0.1.0

- Pin RepoKeel inside a project and preview or install a shared skill or a host-specific entry. The installer preserves existing agent instructions. The README links to the project setup and puts the runnable check first.

- `pr next` reports the matching rule ID with `--json`. Incomplete GitHub evidence prevents a `ready` result. The CLI and Python fallback use the same rule table.
- `pr calibrate` checks distinct observe receipts against human reviews on the same commit. Older label-only logs remain readable for diagnostics.

- The application security workflow runs GitHub CodeQL on JavaScript and TypeScript without building the application. RepoKeel summarizes the runner-local SARIF report.

- Compare two commits for changes in GitHub Actions security findings with `security review`. Teams can run the same check on pull requests using the pinned, read-only security review Action.

- Summarize an existing SARIF 2.1.0 report offline and identify raw scan reports before a public push. Pull request decisions hold when required review evidence is malformed or missing.

- Check a README directly from a clone with `node bin/readme-check.mjs`. The README checker and repository audit can identify a documented package script missing from the root manifest. The homepage links to a runnable example and its one-line correction.
- Preflight reports observable README presentation signals. The existing JSON field `conversionIndex` is available to consumers. Launch templates now ask for project evidence when describing features and results.

- Run RepoKeel on pull requests, on demand or on a schedule through a read-only GitHub Action pinned by commit. Preview or install the caller workflow with `integrate github`.
- Audit JSON identifies its generator. New generated READMEs support source, visible and omitted credit. RepoKeel includes a software citation for Marcos de Castro.
- The commit message hook runs the CLI that installed it in a clone’s private Git hooks directory. Teams with managed hook paths receive manual instructions.

- README audits and previews now distinguish evidence from assumptions about the target project. The example library documents the function it exports.
- Public sharing checks distinguish working files from Git snapshots. Pull request drafts describe which checks the author actually ran.
- The README and seven translations include a runnable example, accessible visual guidance and links to the CLI and agent skill.
- Scaffolds select CI and contribution instructions from the target project. Previous previews remain available for recovery. Documentation previews leave source files untouched.
- Inferred architecture maps distinguish declared dependencies from runtime calls. Map validation checks both the JSON data and the rendered HTML. The CI workflow runs strict audit and sharing checks.

- Audit six aspects of a repository and preview proposed README, governance and workflow files.
- Generate repository graphics, maintain translations and check files before sharing.
- Inspect GitHub settings, release metadata, commit messages and pull request state from the CLI.
