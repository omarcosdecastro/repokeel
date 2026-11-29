<!-- repokeel:translation lang=zh-CN source=README.md source-sha256=ca4d228c833b6d9d66922a54aa0925bff37be3730ac670e69216ebd37d686b78 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
> [!NOTE]
> 本页是英文 README（[README.md](README.md)）的翻译。如两者不一致，以英文 README 为准。

<div align="center">
  <img src="assets/hero.svg" alt="RepoKeel：让 README 如实反映代码的仓库操作系统" width="100%" />
</div>

# RepoKeel

> 仓库操作系统：创建、整理、验证、发布并持续完善 GitHub 仓库，绝不让主页对代码说谎。

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <b>简体中文</b> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/proof-strip.svg" alt="许可证：MIT，版本：0.1.0，CI：GitHub Actions，测试：已包含" />
</div>

## 为什么选择

- **主页如实**：防止 README 宣传未经验证的说法、没有来源的徽章或并不存在的功能。
- **六层统一编排**：用一个引擎取代零散的单一用途工具，覆盖身份、内容、信号、治理、架构和生命周期。
- **面向智能体的治理**：为 AI 编程助手提供严格的执行边界、确定性的预览暂存和机器可读的约定。

## 快速开始

```bash
git clone https://github.com/omarcosdecastro/repokeel.git && cd repokeel
corepack enable && pnpm install    # Node.js 20+; links the workspace packages
pnpm test
node packages/cli/bin/repokeel.js audit --path /path/to/your/repo
node packages/cli/bin/repokeel.js share check --path /path/to/your/repo   # before a first push
```

## 功能介绍

RepoKeel 从 6 个架构层面评估任意 GitHub 仓库，立即给出不夸张的评分和自动修复计划：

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

### RepoKeel 借鉴的已有成果

- **oil-oil/beautify-github-readme**：借鉴了“先预览”的模式（整个 README 或仅资源文件），并把纯 SVG 与可搜索的 Markdown 分开。
- **RichardLitt/standard-readme**：借鉴了标准的 12 节顺序和每节精简的写法。
- **othneildrew/Best-README-Template**：借鉴了从问题陈述到快速开始的高效结构。
- **kefranabg/readme-md-generator**：借鉴了从包清单和 Git 状态中自动收集证据的方法。
- **badges/shields**：确立了徽章必须有真实来源的原则，禁止没有证据的孤立徽章。
- **joelparkerhenderson/github-special-files-and-paths**：确立了治理文件的标准位置。
- **cncf/project-template**：形成了社区治理的成熟度阶梯（MAINTAINERS、ADOPTERS、CONTRIBUTOR_LADDER）。
- **microsoft/repo-templates**：借鉴了按项目类别复用模板的做法。
- **pnpm / turborepo / nx**：借鉴了 monorepo 的工作区边界、模块化包结构和协调构建。
- **renovatebot/renovate**：统一了依赖的自动分组和定期维护 lockfile 的方式。
- **changesets/changesets**：确立了可验证、由人撰写的变更日志和协调的语义化版本。

## 架构设计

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

## 使用指南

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

| 场景 | 用途 | 主要命令 |
| :--- | :--- | :--- |
| Build | 依据证据新建或重新设计仓库 | `init`, `plan`, `apply`, `identity`, `readme check` |
| Maintain | 改动之后保持文档、codemap 和依赖准确 | `docs sync`, `codemap`, `deps check`, `brief` |
| Ship | 发布版本并推进 pull request（从不合并） | `release check`, `commit check`, `pr next` |
| Guard | 拦截有问题的发布和薄弱的设置 | `preflight`, `github check`, `gate` |
| Contribute | 为他人的仓库准备 pull request | `contrib check` |
| Share | 让本地项目可以安全地发布为公开仓库 | `share check`, `agents check`, `supply check`, `geo check`, `i18n` |

## 配置选项

| 选项 | 类型 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| `--preset` | `string` | `library` | 要应用的模板：`seed`、`library`、`app`、`monorepo`、`profile`、`docs`。 |
| `--stage` | `string` | `public` | 成熟度阶段：`seed`、`public`、`community`、`governed`。 |
| `--preview` | `boolean` | `false` | 安全预览模式，把文件写入 `.repokeel/preview/`。 |
| `--write` | `boolean` | `false` | 直接在工作区中应用计划的更改。 |
| `--json` | `boolean` | `false` | 以机器可读的 JSON 输出评分。 |
| `--path` | `string` | `process.cwd()` | 要检查或搭建的目录。 |

## 状态与局限性

- **成熟度**：v0.1.0，正在积极开发。
- **Node.js 要求**：需要 Node.js >= 20.0.0。
- **没有网页负担**：只作为快速的命令行工具和智能体工具运行；v0 不需要网页界面或云服务。
- **严格的证据规则**：RepoKeel 拒绝编造徽章、用户或性能数据。

## 文档索引

以下文档为英文。

- [架构规范](docs/architecture.md)：包的拆分、设计理由和各层边界。
- [章节约定规范](docs/section-contract.md)：12 个标准章节的规则和定义。
- [评分方法](docs/scoring.md)：六层审计的权重、扣分规则和不夸张的评分模型。
- [治理矩阵](docs/governance-matrix.md)：seed、public、community 和 governed 各阶段的要求。

## 贡献指南

请阅读[贡献指南](CONTRIBUTING.md)和[行为准则](CODE_OF_CONDUCT.md)。每个 pull request 都会在 CI 中运行完整的测试套件和 RepoKeel 自我审计。

## 开源协议

基于 [MIT 许可证](LICENSE)发布。由 Marcos de Castro 维护。
