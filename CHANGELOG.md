# Changelog

## Unreleased

- Pin RepoKeel inside a project and preview or install the project skill for Codex and Claude Code. The installer preserves existing agent instructions. The README links to the project setup and puts the runnable check first.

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

## 0.1.0 (development baseline)

The workspace manifests declare version 0.1.0. This entry documents the source baseline.

- Audit six aspects of a repository and preview proposed README, governance and workflow files.
- Generate repository graphics, maintain translations and check files before sharing.
- Inspect GitHub settings, release metadata, commit messages and pull request state from the CLI.
