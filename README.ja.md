<!-- repokeel:translation lang=ja source=README.md source-sha256=ca4d228c833b6d9d66922a54aa0925bff37be3730ac670e69216ebd37d686b78 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
> [!NOTE]
> このページは英語版 README（[README.md](README.md)）の翻訳です。内容が異なる場合は英語版が優先されます。

<div align="center">
  <img src="assets/hero.svg" alt="RepoKeel：README がコードについて正直であり続けるためのリポジトリ OS" width="100%" />
</div>

# RepoKeel

> リポジトリ・オペレーティングシステム。GitHub リポジトリを作り、整え、裏付け、公開し、育てます。トップページがコードについて嘘をつくことはありません。

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <b>日本語</b> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/proof-strip.svg" alt="ライセンス：MIT、バージョン：0.1.0、CI：GitHub Actions、テスト：あり" />
</div>

## なぜ

- **正直なトップページ**：検証されていない主張、根拠のないバッジ、存在しない機能を README が宣伝するのを防ぎます。
- **6 層の統合**：ばらばらの単機能ツールを、アイデンティティ、コンテンツ、シグナル、ガバナンス、アーキテクチャ、ライフサイクルを扱う 1 つのエンジンに置き換えます。
- **エージェント前提のガバナンス**：AI コーディングアシスタントに、明確な実行範囲、決定的なプレビュー、機械可読な契約を与えます。

## クイックスタート

```bash
git clone https://github.com/omarcosdecastro/repokeel.git && cd repokeel
corepack enable && pnpm install    # Node.js 20+; links the workspace packages
pnpm test
node packages/cli/bin/repokeel.js audit --path /path/to/your/repo
node packages/cli/bin/repokeel.js share check --path /path/to/your/repo   # before a first push
```

## できること

RepoKeel は任意の GitHub リポジトリを 6 つのアーキテクチャ層で評価し、誇張のないスコアと自動の修正計画をすぐに示します。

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

### RepoKeel が参考にした先行事例

- **oil-oil/beautify-github-readme**：README 全体または素材だけを先にプレビューするモデルを取り入れ、純粋な SVG と検索できる Markdown を分けました。
- **RichardLitt/standard-readme**：標準的な 12 セクションの順序と、簡潔なセクション構成を取り入れました。
- **othneildrew/Best-README-Template**：課題の提示からクイックスタートまでの伝わりやすい流れを取り入れました。
- **kefranabg/readme-md-generator**：パッケージのマニフェストと Git の状態から根拠を自動で集める方法を取り入れました。
- **badges/shields**：バッジには実際の出典が必要という基準を定め、根拠のないバッジを禁止しました。
- **joelparkerhenderson/github-special-files-and-paths**：ガバナンスファイルの標準的な置き場所を定めました。
- **cncf/project-template**：コミュニティガバナンスの成熟度の段階（MAINTAINERS、ADOPTERS、CONTRIBUTOR_LADDER）を形づくりました。
- **microsoft/repo-templates**：プロジェクトの種類ごとにテンプレートを再利用する方法を取り入れました。
- **pnpm / turborepo / nx**：モノレポのワークスペース境界、モジュール化されたパッケージ構成、連携したビルドを取り入れました。
- **renovatebot/renovate**：依存関係の自動グループ化と、定期的な lockfile の保守を標準化しました。
- **changesets/changesets**：検証でき、人が書く変更履歴と、連携したセマンティックバージョニングを定めました。

## アーキテクチャ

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

## 使い方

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

| レーン | 用途 | 主なコマンド |
| :--- | :--- | :--- |
| Build | 根拠をもとにリポジトリを作る、または作り直す | `init`, `plan`, `apply`, `identity`, `readme check` |
| Maintain | 変更後もドキュメント、codemap、依存関係を正しく保つ | `docs sync`, `codemap`, `deps check`, `brief` |
| Ship | リリースを出し、プルリクエストを進める（マージはしない） | `release check`, `commit check`, `pr next` |
| Guard | 問題のある公開や弱い設定を止める | `preflight`, `github check`, `gate` |
| Contribute | 他人のリポジトリへのプルリクエストを準備する | `contrib check` |
| Share | ローカルのプロジェクトを公開リポジトリとして安全に送り出す | `share check`, `agents check`, `supply check`, `geo check`, `i18n` |

## 設定

| オプション | 型 | 既定値 | 説明 |
| :--- | :--- | :--- | :--- |
| `--preset` | `string` | `library` | 適用するひな形：`seed`、`library`、`app`、`monorepo`、`profile`、`docs`。 |
| `--stage` | `string` | `public` | 成熟度の段階：`seed`、`public`、`community`、`governed`。 |
| `--preview` | `boolean` | `false` | ファイルを `.repokeel/preview/` に置く安全なプレビューモード。 |
| `--write` | `boolean` | `false` | 計画した変更をワークスペースに直接適用します。 |
| `--json` | `boolean` | `false` | スコアを機械可読な JSON で出力します。 |
| `--path` | `string` | `process.cwd()` | 調べる、または構成するフォルダー。 |

## 状況と制限

- **成熟度**：v0.1.0、活発に開発中です。
- **Node.js**：Node.js >= 20.0.0 が必要です。
- **Web の重さなし**：高速な CLI とエージェント用ツールとしてだけ動きます。v0 は Web UI もクラウドも必要としません。
- **厳格な根拠ルール**：RepoKeel はバッジ、利用者、性能の数字を作り出しません。

## ドキュメント

以下のドキュメントは英語です。

- [アーキテクチャ仕様](docs/architecture.md)：パッケージの分け方、設計の理由、各層の境界。
- [セクション契約の仕様](docs/section-contract.md)：12 の標準セクションのルールと定義。
- [スコアリング方法](docs/scoring.md)：6 層監査の重み、減点、誇張のないスコアモデル。
- [ガバナンスマトリクス](docs/governance-matrix.md)：seed、public、community、governed 各段階の要件。

## コントリビュート

[コントリビューションガイド](CONTRIBUTING.md)と[行動規範](CODE_OF_CONDUCT.md)をお読みください。すべてのプルリクエストで、CI がテストスイート全体と RepoKeel の自己監査を実行します。

## ライセンス

[MIT ライセンス](LICENSE)で公開しています。メンテナーは Marcos de Castro です。
