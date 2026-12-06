<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

# RepoKeel

Before a public push, find Quick Start commands that point to missing scripts, check files for private data, and preview fixes with the CLI or a coding agent. **Every repository audit includes a post-quantum cryptography inventory.**

[Quick Start](#quick-start) · [Add to your project](docs/project-integration.md) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><b>English</b> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## Quick Start

Try the README check with Git and Node.js 20 or later. The check reads the README and package manifest directly.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

Expect a `README_MISSING_PACKAGE_SCRIPT` warning at `README.md:13`. The [example README](examples/quick-start-drift/README.md#quick-start) says `npm run dev`. Its [package.json](examples/quick-start-drift/package.json) defines `start`. The fix is `npm run start`.

![Replace npm run dev with npm run start in README.md to match package.json.](assets/quick-start-drift.svg)

To check your own repository, pass its checkout path to `--path`. Add `--json` for structured output or `--strict` to make a warning fail the check.

## Use RepoKeel on your project

[Add RepoKeel to your project](docs/project-integration.md) as a Git submodule at `tools/repokeel`. Pin it to a commit your team has reviewed so everyone can run the same version.

For a one-off audit, run the full CLI from the RepoKeel clone above with **pnpm 10.33.0**. Replace `../my-project` with your project's checkout path.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

### Plan a post-quantum migration

Traffic captured today could still contain sensitive data years from now. Start with the TLS and SSH settings your team controls. The default audit reports which cryptographic signals it found and where coverage was incomplete. This command lists the files, lines and algorithms.

```sh
pnpm repokeel pqc check --path ../my-project
```

For a supported NGINX or OpenSSH configuration fragment, preview a hybrid key exchange with `pqc migrate`. A write requires the digest of the file you reviewed. Verify the negotiated algorithm in staging before rollout. [Migration guide and verification commands](packages/repokeel/references/post-quantum.md)

### Use with a coding agent

From your project root, preview the skill files. [Choose your coding assistant](docs/project-integration.md#preview-and-install-the-project-skill), or [hand off a review to a bot](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant). Add `--yes` after reviewing the preview.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js \
  --scope project --path .
```

You can also give an agent the [RepoKeel skill](packages/repokeel/SKILL.md) directly. Name the project checkout and give the agent a request like this.

> Audit this checkout before its first public push. Show me up to three priority findings with their file paths. Preview the fixes and wait for my review before editing project files or opening a pull request.

### What you can do

- [Check files before your first public push](docs/using-repokeel.md#check-files-before-a-public-push). `share check` inspects the working tree, index, and HEAD for supported private-data patterns and redacts matches. Review older commits separately.
- [Preview repository fixes](docs/using-repokeel.md#preview-and-apply-fixes). Review proposed README, governance, and workflow files in `.repokeel/preview/`. Applying the plan preserves existing governance files and backs up files it replaces.
- [Prepare a pull request](docs/using-repokeel.md#draft-a-pull-request). Check commit messages and draft a PR body that records which checks ran and which were skipped. Once the PR is open, [use `pr next`](docs/pr-decisions.md) to see why it's waiting or what to do next.
- [Run recurring audits in GitHub Actions](docs/github-audit.md). Get a job summary on pull requests or on a schedule. Start in report mode with the [pinned, read-only example workflow](examples/workflows/repokeel-audit.yml).

Use GitHub's **Star** button to save RepoKeel for your next repository review.

### Review security changes

- [Compare workflow changes](docs/security-reports.md#compare-committed-workflow-configurations). `security review` compares two exact Git revisions offline for mutable action references and broad write permissions. It reports new, persisting, and removed findings. See the [read-only PR workflow](docs/github-audit.md#review-security-changes-in-pull-requests).
- [Read a SARIF report](docs/security-reports.md#review-an-existing-security-report). `security summarize --file` reads an existing report locally and distinguishes an empty result list from a scanner failure. Keep raw reports private.
- [Scan JavaScript or TypeScript with CodeQL](docs/security-reports.md#scan-javascript-or-typescript-with-codeql). An optional workflow runs CodeQL on a GitHub-hosted runner for eligible projects. RepoKeel summarizes the resulting report.

For a PR, record both full commit SHAs and the checks run on the proposed revision. A person reviews the findings and proposed fixes. Verify application findings on the affected revision.

## Documentation

[Task guide](docs/using-repokeel.md) · [README sections and accessible visuals](docs/section-contract.md)

### Architecture

The CLI audits a checkout across six areas, plans changes, and applies them on request. [Package architecture](docs/architecture.md) · [Command reference](packages/repokeel/references/cli-commands.md)

### Status & Limitations

Check the CI run for the commit you need to verify. [Version](package.json) · [CI results](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [Tests](packages/core/test/)

### Contributing

[Contribution guide](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Report a security issue](SECURITY.md)

### License

[MIT](LICENSE). Maintained by Marcos de Castro. [License and credit](docs/license-and-credit.md) · [Cite RepoKeel](CITATION.cff)
