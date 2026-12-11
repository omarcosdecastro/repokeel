<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

<img align="right" src="assets/repokeel.svg" width="76" alt="" role="presentation" />

# RepoKeel

**Catch broken setup instructions before your users do.** RepoKeel checks your README against the files in your repository. Preview fixes with the CLI or a coding agent. Run read-only audits in GitHub Actions.

[Quick Start](#quick-start) · [Highlights](#highlights) · [How it works](#how-it-works) · [Coding agents](#coding-agents) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><b>English</b> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## Quick Start

Try a real mismatch with Git and Node.js 20 or later. The check runs without installing packages or executing the example.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

Expect `README_MISSING_PACKAGE_SCRIPT` at `README.md:13`. The [example](examples/quick-start-drift/README.md#quick-start) says `npm run dev`. Its [manifest](examples/quick-start-drift/package.json) defines `start`. Change the command to `npm run start` and rerun the check.

![The manifest defines start. Replace npm run dev with npm run start in the README.](assets/quick-start-drift.svg)

**Try your own repository** by replacing `examples/quick-start-drift` with its path. Add `--json` for scripts or `--strict` to fail on warnings.

## Highlights

| Your task | What RepoKeel shows you |
| --- | --- |
| [Improve a README](docs/section-contract.md) | Missing scripts, unclear links and accessibility issues. Preview a new layout based on project files. |
| [Prepare a public push](docs/using-repokeel.md#check-files-before-a-public-push) | Private data patterns in working files, staged files and HEAD. Check the proposed destination and commit with `share push-check`. |
| [Review a security change](docs/security-reports.md) | Which workflow risks appeared or disappeared between two commits. [Scanner coverage](docs/security-reports.md#record-scanner-coverage) distinguishes completed runs, missing inputs and failures. |
| [Move a PR forward](docs/pr-decisions.md) | `pr next` explains what is blocking review and suggests the next action. A person controls the merge. |

**Post-quantum readiness is part of every repository audit.** Find cryptographic signals in code and configuration, then check which files the scan covered. Use `pqc check` for file and line details. Preview hybrid key exchange for supported NGINX and OpenSSH configurations with `pqc migrate`. Verify the negotiated algorithm in staging. [Migration guide](packages/repokeel/references/post-quantum.md)

## How it works

![Audit, preview, review the draft, then apply the changes.](assets/review-flow.svg)

1. **Audit.** RepoKeel reads your checkout and scores six areas. Start with the highest-severity findings and their suggested fixes.
2. **Preview.** Inspect proposed README, governance and workflow files in `.repokeel/preview/`. Compare the drafts with your own text.
3. **Apply.** After review, `apply --write` rebuilds the plan. It keeps existing governance files and backs up files it replaces. [Review the write behavior](docs/using-repokeel.md#preview-and-apply-fixes)

## Use RepoKeel on your project

From the RepoKeel clone, use **pnpm 10.33.0** and replace `../my-project` with your checkout path.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project --top 3
pnpm repokeel apply --preview --path ../my-project
```

Omit `--top 3` for the full report. For recurring reviews, [add the read-only GitHub Action](examples/workflows/repokeel-audit.yml) to pull requests or a schedule.

## Coding agents

Give your assistant the [RepoKeel skill](packages/repokeel/SKILL.md) and a checkout to review. Start with this request.

> Audit this checkout. Give me the three highest-priority findings, with file paths and proposed fixes. Tell me which checks you skipped. Wait for my review before editing files or opening a PR.

For a shared setup, [pin RepoKeel in your project](docs/project-integration.md#pin-the-checkout). Then run this preview from your project root.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js --scope project --path .
```

[Choose a host](docs/project-integration.md#preview-and-install-the-project-skill) such as Codex, Claude Code, Cursor or Gemini CLI. Review the paths before adding `--yes`. [Bot handoff](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant) · [Agent reference](llms.txt)

## Status & limitations

Static checks can miss runtime behavior. Review [older commits](docs/using-repokeel.md#check-unpublished-commits) separately. Keep raw scanner reports private. Check [CI results](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) for the commit you use.

[Task guide](docs/using-repokeel.md) · [CLI reference](packages/repokeel/references/cli-commands.md) · [Architecture](docs/architecture.md) · [Scoring](docs/scoring.md)

## Contributing

[Contribute](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Report a security issue](SECURITY.md)

If RepoKeel caught a broken instruction, star the repository to find it again or [share a reproducible example](CONTRIBUTING.md).

## License

[MIT](LICENSE). Maintained by Marcos de Castro. [License and credit](docs/license-and-credit.md) · [Cite RepoKeel](CITATION.cff)
