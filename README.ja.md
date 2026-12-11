<!-- repokeel:translation lang=ja source=README.md source-sha256=9d5cee19db0c818ecde2d6c6d236d771cbc38cc931ad1667fa73768570088f4a -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

<img align="right" src="assets/repokeel.svg" width="76" alt="" role="presentation" />

# RepoKeel

**ユーザーがつまずく前に、セットアップ手順の誤りを見つけましょう。** RepoKeel は README の記述をリポジトリ内のファイルと照合します。CLI やコーディングエージェントで修正案をプレビューできます。GitHub Actions では読み取り専用の監査を実行できます。

[クイックスタート](#クイックスタート) · [主な機能](#主な機能) · [仕組み](#仕組み) · [コーディングエージェント](#コーディングエージェント) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <b>日本語</b> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## クイックスタート

Git と Node.js 20 以降を使って、実際に手順と設定の食い違いを検出してみましょう。チェック中にパッケージをインストールしたり、サンプルを実行したりすることはありません。

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

`README_MISSING_PACKAGE_SCRIPT` が表示され、該当箇所として `README.md:13` が示されるはずです。[サンプルの手順](examples/quick-start-drift/README.md#quick-start)には `npm run dev` とありますが、[マニフェスト](examples/quick-start-drift/package.json)に定義されているのは `start` です。手順のコマンドを `npm run start` に変更し、もう一度チェックしてください。

![マニフェストで定義されているのは start です。README の npm run dev を npm run start に変更します。](assets/quick-start-drift.svg)

**自分のリポジトリで試す**には、`examples/quick-start-drift` をそのリポジトリのパスに置き換えます。スクリプトで結果を扱うには `--json` を、警告が出た場合もチェックを失敗扱いにするには `--strict` を追加します。

## 主な機能

| 目的 | RepoKeel で確認できること |
| --- | --- |
| [README を改善する](docs/section-contract.md) | 未定義のスクリプト、行き先がわかりにくいリンク、アクセシビリティの問題を検出します。プロジェクト内のファイルをもとに新しいレイアウトをプレビューできます。 |
| [公開リポジトリへのプッシュに備える](docs/using-repokeel.md#check-files-before-a-public-push) | 作業ツリー、ステージ済みのファイル、HEAD から非公開データの可能性がある箇所を検出します。`share push-check` でプッシュ先と対象のコミットを確認できます。 |
| [セキュリティに関わる変更をレビューする](docs/security-reports.md) | 2 つのコミットを比較し、ワークフローで新たに生じたリスクと解消したリスクを示します。[スキャンの対象範囲](docs/security-reports.md#record-scanner-coverage)を見ると、実行完了、入力不足、実行失敗を区別できます。 |
| [PR のレビューを進める](docs/pr-decisions.md) | `pr next` がレビューを妨げている原因を説明し、次に取るべき行動を提案します。マージするかどうかは人が決めます。 |

**リポジトリの監査では毎回、耐量子暗号への移行準備状況を調べます。** コードや設定から暗号技術を使っている形跡を探し、スキャンの対象になったファイルを確認します。`pqc check` で該当するファイルと行番号を確認できます。対応する NGINX と OpenSSH の設定では、`pqc migrate` でハイブリッド鍵交換を導入する際の変更をプレビューできます。ステージング環境で、実際の接続時に合意したアルゴリズムを確認してください。[移行ガイド](packages/repokeel/references/post-quantum.md)

## 仕組み

![監査し、プレビューを生成して下書きを確認してから、変更を適用します。](assets/review-flow.svg)

1. **監査。** RepoKeel はチェックアウトしたファイルを読み込み、6 つの観点から採点します。まずは重大度の高い指摘と修正案を確認してください。
2. **プレビュー。** `.repokeel/preview/` にある README、ガバナンス文書、ワークフローファイルの草案を元の内容と比較します。
3. **適用。** レビュー後に `apply --write` を実行すると、RepoKeel は変更計画を作り直します。既存のガバナンス文書は保持し、置き換えるファイルは事前にバックアップします。[書き込み時の動作を確認する](docs/using-repokeel.md#preview-and-apply-fixes)

## 自分のプロジェクトで RepoKeel を使う

RepoKeel をクローンしたディレクトリで **pnpm 10.33.0** を使います。`../my-project` は自分のプロジェクトをチェックアウトした場所のパスに置き換えてください。

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project --top 3
pnpm repokeel apply --preview --path ../my-project
```

レポート全体を表示するには `--top 3` を省略します。継続的にレビューするには、[読み取り専用の GitHub Action を追加](examples/workflows/repokeel-audit.yml)し、プルリクエスト時または定期的に実行するよう設定します。

## コーディングエージェント

アシスタントに [RepoKeel スキル](packages/repokeel/SKILL.md)とレビュー対象の作業コピーを渡します。まずは次のように依頼してみてください。

> この作業コピーを監査してください。優先度の高い指摘を上位 3 件、ファイルのパスと修正案を添えて報告してください。省略したチェックも教えてください。ファイルの編集や PR の作成は、私がレビューするまで待ってください。

チームで設定を共有するには、[プロジェクト内で RepoKeel のバージョンを固定](docs/project-integration.md#pin-the-checkout)します。次に、プロジェクトのルートで以下のコマンドを実行し、インストール内容をプレビューします。

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js --scope project --path .
```

Codex、Claude Code、Cursor、Gemini CLI などから[利用するホストを選びます](docs/project-integration.md#preview-and-install-the-project-skill)。パスを確認してから `--yes` を追加してください。[ボットへの引き継ぎ](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant) · [エージェント向けリファレンス](llms.txt)

## 現状と制約

静的チェックでは実行時の挙動を見落とすことがあります。[過去のコミット](docs/using-repokeel.md#check-unpublished-commits)は別途確認してください。スキャナーの生のレポートは非公開にしてください。使用するコミットの [CI 結果](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml)を確認してください。

[目的別ガイド](docs/using-repokeel.md) · [CLI リファレンス](packages/repokeel/references/cli-commands.md) · [アーキテクチャ](docs/architecture.md) · [採点方法](docs/scoring.md)

## コントリビューション

[貢献ガイド](CONTRIBUTING.md) · [行動規範](CODE_OF_CONDUCT.md) · [セキュリティ上の問題を報告する](SECURITY.md)

RepoKeel で手順の誤りが見つかったら、後で探しやすいようにリポジトリにスターを付けるか、[問題を再現できる例を共有](CONTRIBUTING.md)してください。

## ライセンス

[MIT](LICENSE)。メンテナーは Marcos de Castro です。[ライセンスとクレジット](docs/license-and-credit.md) · [RepoKeel の引用方法](CITATION.cff)
