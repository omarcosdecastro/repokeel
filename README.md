<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

# RepoKeel

RepoKeel is a CLI and coding-agent skill for maintaining GitHub repositories. Catch a stale README command, check files before a public push, or preview the changes an agent proposes for your project.

<!-- repokeel:langs -->
<p align="center"><b>English</b> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## See what an audit catches

The [example README](examples/quick-start-drift/README.md#quick-start) tells a new contributor to run `npm run dev`. The [package.json](examples/quick-start-drift/package.json) defines only `start`. RepoKeel flags the line before anyone runs it. Change the README command to `npm run start` to match the manifest.

![In README.md, change npm run dev to npm run start to match the script in package.json.](assets/quick-start-drift.svg)

## Quick Start

With Git and Node.js 20 or later, try the README check directly from a clone. It runs without installing dependencies or executing project scripts.

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

Look for `README_MISSING_PACKAGE_SCRIPT` at `README.md:13`. To check your own project, replace the example path with the path to your checkout. Add `--json` for a script or `--strict` to make a warning fail the check.

## Review security changes before sharing

| Check | Scope and evidence |
| --- | --- |
| **Native: `security review`** | Run offline to compare committed GitHub workflow and action configuration between two exact revisions, including permissions and immutable action references. Report newly observed, persisting and no-longer-observed findings. [Local review and read-only CI with a trusted, pinned auditor](docs/github-audit.md). |
| **Imported: `security summarize --file`** | Read an existing SARIF report locally. An empty result list and a failed scanner run are different states. RepoKeel does not run the scanner. [Read a report and its execution status](docs/security-reports.md). |
| **Application code** | GitHub CodeQL checks JavaScript and TypeScript on a hosted runner. RepoKeel summarizes the report. [CodeQL workflow](docs/security-reports.md#scan-javascript-or-typescript-with-codeql). |
| **Before publishing: `share check`** | Inspect working files, the Git index and HEAD for supported private-data patterns and raw security reports. Keep raw reports private; custom names and older commits need separate review. [Sharing checks and limits](docs/using-repokeel.md#check-files-before-a-public-push). |

After the full CLI setup below, compare the previous commit with HEAD in your project. Replace `../my-project` with its checkout path. Keep the SARIF file in a separate private directory.

```sh
BASE_SHA=$(git -C ../my-project rev-parse HEAD~1)
HEAD_SHA=$(git -C ../my-project rev-parse HEAD)
pnpm repokeel security review --path ../my-project --base "$BASE_SHA" --head "$HEAD_SHA" --json
pnpm repokeel security summarize --path ../private-reports --file audit.sarif --json
pnpm repokeel share check --path ../my-project --strict
```

For a PR, record both full revision SHAs and the checks run on the exact proposed revision. A person reviews the findings and proposed fixes. The native workflow review reads configuration. Verify an application finding on the affected revision.

## Use RepoKeel on your project

| When you need to… | What you get |
| --- | --- |
| [Prepare a first public push](docs/using-repokeel.md#check-files-before-a-public-push) | Check the working tree, staged files and latest commit for private paths or credentials. The report redacts matching values. |
| [Set up or repair a repository](docs/using-repokeel.md#preview-and-apply-fixes) | Inspect proposed README, governance and workflow files in `.repokeel/preview/`. Applying the plan keeps existing governance files and backs up files it replaces. |
| [Prepare a pull request](docs/using-repokeel.md#draft-a-pull-request) | Check commit messages and draft a PR body with the checks you ran and those you skipped. You decide when to push and open it. |
| [Audit pull requests and run weekly checks](docs/github-audit.md) | Get a GitHub Actions job summary with read-only repository permissions. Start in report mode and switch to enforcement when your team is ready. |

For the full CLI, install **pnpm 10.33.0** first. From the RepoKeel checkout, audit your project by replacing `../my-project` with its path.

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

**Working with a coding agent?** Give it the [RepoKeel skill](packages/repokeel/SKILL.md), the target checkout and a request like this one.

> Audit this checkout before its first public push. Show me up to three priority findings with their file paths. Preview the fixes and wait for my review before editing project files or opening a pull request.

Use GitHub’s **Star** button to save RepoKeel for your next repository review.

## Architecture

The CLI reads project files. The audit reports findings across six areas. The planner prepares changes for review, and the applier writes them when requested. [Package architecture](docs/architecture.md) · [Command reference](packages/repokeel/references/cli-commands.md)

## Status & Limitations

A workflow file shows that CI is configured. Check the workflow run for the commit you need to verify. [Version](package.json) · [CI results](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [Tests](packages/core/test/)

## Documentation

[Task guide](docs/using-repokeel.md) · [README sections and accessible visuals](docs/section-contract.md) · [Example GitHub workflow](examples/workflows/repokeel-audit.yml) · [Review a security report](docs/security-reports.md)

## Contributing

[Contribution guide](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Report a security issue](SECURITY.md)

## License

[MIT](LICENSE). Maintained by Marcos de Castro. [License and credit](docs/license-and-credit.md) · [Cite RepoKeel](CITATION.cff)
