<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

# RepoKeel

> RepoKeel checks a GitHub repository against its own files. Maintainers can review proposed changes to the README, project guidelines and CI workflows before applying them.

<!-- repokeel:langs -->
<p align="center"><b>English</b> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/hero.svg" alt="Example workflow from auditing files to reviewing and applying changes" width="100%" />
</div>

## Quick Start

Use Node.js 20 or later and pnpm 10.33.0. From a terminal, audit the example included in this repository.

```bash
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
pnpm install --frozen-lockfile
node packages/cli/bin/repokeel.js audit --path examples/demo-lib --json
```

The JSON report contains a score for each of six areas and a `findings` list. Each finding identifies the affected file when available.

## Choose a Task

Run these commands from the RepoKeel checkout. Set `REPO` to the absolute path of your project's local checkout.

| Task | Start here |
| --- | --- |
| Audit your checkout without editing it | `pnpm repokeel audit --path "${REPO:?}"` |
| Review proposed fixes | `pnpm repokeel apply --path "${REPO:?}" --preview` |
| Check commit messages | `pnpm repokeel commit check --path "${REPO:?}"` |
| Draft a pull request from your test results | [Pull request recipe](docs/using-repokeel.md#draft-a-pull-request) |
| Run an audit on GitHub each week | [GitHub audit setup](docs/github-audit.md) |

The [task guide](docs/using-repokeel.md) has commands and example requests you can give an agent.

## Architecture

The CLI reads project files to collect evidence. The planner uses that evidence to prepare changes. `apply --preview` writes drafts under `.repokeel/preview/`. After reviewing them, `apply --write` updates the target and backs up files it replaces.

## Status & Limitations

[0.1.0](package.json) · [License MIT](LICENSE) · [GitHub Actions](.github/workflows/ci.yml) · [Tests](packages/core/test/)

A workflow file shows that CI is configured. To see whether a particular commit passed, open its workflow run. GitHub settings and pull request checks need access to the target repository.

## Documentation

- [CLI commands and write behavior](packages/repokeel/references/cli-commands.md)
- [README sections and accessible visuals](docs/section-contract.md)
- [Agent skill and recipes](packages/repokeel/SKILL.md)
- [Package architecture](docs/architecture.md)

## Contributing

[Contribution guide](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Report a security issue](SECURITY.md)

## License

[MIT](LICENSE). Maintained by Marcos de Castro.

See [license and credit](docs/license-and-credit.md) or cite RepoKeel with [CITATION.cff](CITATION.cff).
