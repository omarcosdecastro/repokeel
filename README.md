<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
<div align="center">
  <img src="assets/hero.svg" alt="RepoKeel, the repository operating system that keeps a README honest about its code" width="100%" />
</div>

# RepoKeel

> Repository Operating System — births, organizes, proves, publishes, and matures GitHub repositories without letting the homepage lie about the code.


<!-- repokeel:langs -->
<p align="center"><b>English</b> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/proof-strip.svg" alt="License: MIT, Version: 0.1.0, CI: GitHub Actions, Tests: included" />
</div>

## Why

- **Homepage Truthfulness**: Prevents READMEs from advertising unverified claims, orphan badges, or fantasy features.
- **6-Layer Orchestration**: Replaces fragmented single-purpose tools with a unified engine covering Identity, Content, Signal, Governance, Architecture, and Lifecycle.
- **Agent-First Governance**: Equips AI pair programmers with strict execution boundaries, deterministic preview staging, and machine-readable contracts.

## Quick Start

```bash
git clone https://github.com/omarcosdecastro/repokeel.git && cd repokeel
corepack enable && pnpm install    # Node.js 20+; links the workspace packages
pnpm test
node packages/cli/bin/repokeel.js audit --path /path/to/your/repo
node packages/cli/bin/repokeel.js share check --path /path/to/your/repo   # before a first push
```

## What It Does

RepoKeel evaluates any GitHub repository against 6 architectural layers and provides instant, non-theatrical scorecards and automated remediation plans:

```text
Composite Health Score: 100/100 (Stage: PUBLIC)

  Identity             [██████████] 100/100
  Content              [██████████] 100/100
  Signal & Trust       [██████████] 100/100
  Governance           [██████████] 100/100
  Architecture         [██████████] 100/100
  Lifecycle            [██████████] 100/100

Audit Findings (0):
  ✓ All 6 layers pass without any findings.
```

### How RepoKeel is Composed from Prior Art

- **oil-oil/beautify-github-readme**: Derived the whole-README vs asset-only preview-first model, separating pure SVG from searchable markdown.
- **RichardLitt/standard-readme**: Extracted the canonical 12-section ordering and section minimalism.
- **othneildrew/Best-README-Template**: Extracted high-converting structural flow from problem framing to quick start.
- **kefranabg/readme-md-generator**: Extracted automated evidence collection from package manifests and Git state.
- **badges/shields**: Established the canon for source-backed badges while banning orphan badges without evidence.
- **joelparkerhenderson/github-special-files-and-paths**: Established the canonical placement for governance files.
- **cncf/project-template**: Formed the maturity ladder for community governance (MAINTAINERS, ADOPTERS, CONTRIBUTOR_LADDER).
- **microsoft/repo-templates**: Extracted projection-family template reuse across project types.
- **pnpm / turborepo / nx**: Extracted monorepo workspace boundaries, modular package maps, and coordinated builds.
- **renovatebot/renovate**: Standardized automated dependency grouping and scheduled lockfile maintenance.
- **changesets/changesets**: Established verifiable, human-curated changelogs and coordinated semantic versioning.

## Architecture

```text
repokeel/
├── packages/
│   ├── cli/          # Executable 'repokeel' binary and terminal interface
│   ├── core/         # Project detector, audit engine, scorecard calculator, planner
│   ├── content/      # 12-section README contract, markdown assembler, jargon filter
│   ├── governance/   # File matrix by stage (seed -> public -> community -> governed)
│   ├── identity/     # Pure SVG hero, proof-strip, and section-rule generators
│   ├── lifecycle/    # GitHub Actions workflows, Renovate, Changesets configs
│   ├── presets/      # Blueprint presets (seed, library, app, monorepo, profile, docs)
│   └── repokeel/     # Agent skill: SKILL.md, references, scripts (folder = skill name)
├── examples/
│   └── demo-lib/     # Reference library generated with RepoKeel at stage 'public'
└── docs/             # Technical specifications (Architecture, Section Contract, Scoring)
```

## Usage

```bash
# Scaffold a new library repository
repokeel init --preset library --stage public

# Audit repository health with optional JSON output
repokeel audit
repokeel audit --json

# Inspect proposed modifications without modifying disk
repokeel plan

# Preview changes in .repokeel/preview/ before writing
repokeel apply --preview

# Apply changes directly to workspace
repokeel apply --write

# Generate deterministic SVG identity assets
repokeel identity --out ./assets

# Offload bloated README sections into docs/
repokeel docs sync --write

# Check README clarity: plain language, alt text, first screen, badge walls
repokeel readme check

# Make the 1280x640 link-preview card (upload it in Settings > Social preview)
repokeel identity social

# Read-only GitHub settings check: About box, security reporting, rulesets, releases
repokeel github check --repo owner/name

# Before contributing to someone else's repository: rules, AI policy, duplicates, fork sync
repokeel contrib check --repo owner/name --issue 123 --body-out pr-body.md

# Lint commit messages (Conventional Commits and DCO when the repository asks for them)
repokeel commit check

# At most 3 priorities for today from git and GitHub state; next morning: repokeel brief check
repokeel brief --write

# README in other languages: English stays the source; each translation records what it translates
repokeel i18n add --recommended   # pt-BR, fr, es, de, zh-CN, ja, ko, marked not translated yet
repokeel i18n stamp --all         # after translating; then repokeel i18n check

# Before the first push: agent files, SKILL.md, llms.txt, pinned actions, translations,
# invisible characters, private files, home paths, secrets and your private terms
repokeel share check

# Link the RepoKeel skill into the AI tools you have installed (prints the plan without --yes)
repokeel skill install --yes
```

| Lane | Use it to | Main commands |
| :--- | :--- | :--- |
| Build | Start or redesign a repository from evidence | `init`, `plan`, `apply`, `identity`, `readme check` |
| Maintain | Keep docs, codemap and dependencies true after changes | `docs sync`, `codemap`, `deps check`, `brief` |
| Ship | Release and carry pull requests (never merges) | `release check`, `commit check`, `pr next` |
| Guard | Block bad publishes and weak settings | `preflight`, `github check`, `gate` |
| Contribute | Prepare a pull request to someone else's repository | `contrib check` |
| Share | Make a local project safe to push as a public repository | `share check`, `agents check`, `supply check`, `geo check`, `i18n` |

## Configuration

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `--preset` | `string` | `library` | Blueprint to apply: `seed`, `library`, `app`, `monorepo`, `profile`, `docs`. |
| `--stage` | `string` | `public` | Maturity stage: `seed`, `public`, `community`, `governed`. |
| `--preview` | `boolean` | `false` | Safe preview mode staging files into `.repokeel/preview/`. |
| `--write` | `boolean` | `false` | Apply planned changes directly to the workspace. |
| `--json` | `boolean` | `false` | Output machine-readable JSON scorecard. |
| `--path` | `string` | `process.cwd()` | Target directory for inspection or scaffolding. |

## Status & Limitations

- **Release Maturity**: v0.1.0 active development release.
- **Node.js Requirement**: Requires Node.js >= 20.0.0.
- **Zero Web Bloat**: Operates strictly as a fast CLI and agent tool; no web UI or cloud dependency required in v0.
- **Strict Evidence Rule**: RepoKeel refuses to invent badges, adopters, or performance numbers.

## Documentation

- [Architecture Specification](docs/architecture.md) — Package decomposition, design rationale, and layer boundaries.
- [Section Contract Specification](docs/section-contract.md) — Rules and definitions for all 12 canonical sections.
- [Scoring Methodology](docs/scoring.md) — 6-layer audit weights, deductions, and non-theatrical scoring model.
- [Governance Matrix](docs/governance-matrix.md) — Requirements across seed, public, community, and governed stages.

## Contributing

Review our [Contributing Guide](CONTRIBUTING.md) and [Code of Conduct](CODE_OF_CONDUCT.md). All pull requests run the full test suite and RepoKeel self-audit in CI.

## License

Released under the [MIT License](LICENSE). Maintained by Marcos de Castro.
