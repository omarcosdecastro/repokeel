<!-- repokeel:translation lang=ja source=README.md source-sha256=1ed021914bbe4e9ff05f94396a6a199d92c4c10902a4efa1e5d0938cecfc0b21 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel

RepoKeel は、GitHub リポジトリを保守するための CLI とコーディングエージェント用スキルです。README の古いコマンドを見つけたり、公開先へのプッシュ前にファイルを確認したり、エージェントがプロジェクトに提案する変更をプレビューしたりできます。

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <b>日本語</b> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## 監査で見つかる問題の例

[サンプルの README](examples/quick-start-drift/README.md#quick-start) は、新しいコントリビューターに `npm run dev` の実行を案内しています。しかし、[package.json](examples/quick-start-drift/package.json) には `start` しか定義されていません。RepoKeel は、誰かが実行する前に該当行を指摘します。README のコマンドを `npm run start` に変えると、定義されているスクリプトと一致します。

![README.md の npm run dev を npm run start に変更して、package.json のスクリプトに合わせます。](assets/quick-start-drift.svg)

## クイックスタート

Git と Node.js 20 以降があれば、クローンしたリポジトリから直接 README のチェックを試せます。依存関係のインストールも、プロジェクトのスクリプトの実行も不要です。

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

`README.md:13` の `README_MISSING_PACKAGE_SCRIPT` を確認してください。自分のプロジェクトをチェックするには、サンプルのパスをローカルのチェックアウト先に置き換えます。スクリプトで使う場合は `--json` を、警告があればチェックを失敗させる場合は `--strict` を追加します。

## 共有前にセキュリティの変更を確認する

| 確認 | 対象範囲と証拠 |
| --- | --- |
| **組み込み：`security review`** | オフラインで、コミット済みの正確な2つのリビジョン間で、GitHub のワークフローと action の設定を比較します。権限と不変の action 参照も対象です。新規、継続、検出されなくなった指摘を区別します。[ローカル確認と信頼できる固定リビジョンの監査ツールを使う読み取り専用 CI](docs/github-audit.md)。 |
| **インポート：`security summarize --file`** | 既存の SARIF レポートをローカルで読み取ります。空の結果一覧とスキャナーの実行失敗は異なる状態です。RepoKeel はスキャナーを実行しません。[レポートと実行状態の確認](docs/security-reports.md)。 |
| **アプリケーションコード** | GitHub CodeQL がホストされたランナーで JavaScript と TypeScript を解析し、RepoKeel が結果を要約します。 [CodeQL ワークフロー](docs/security-reports.md#scan-javascript-or-typescript-with-codeql). |
| **公開前：`share check`** | 作業ファイル、Git のインデックス、HEAD を、対応する非公開データのパターンと生のセキュリティレポートについて確認します。生のレポートは非公開で保管してください。独自のファイル名と古いコミットは別途確認が必要です。[共有前の確認と制約](docs/using-repokeel.md#check-files-before-a-public-push)。 |

以下の完全な CLI 設定を終えてから、対象プロジェクトで直前のコミットと HEAD を比較します。`../my-project` を対象のローカルパスに置き換えてください。SARIF ファイルは別の非公開ディレクトリに保管してください。

```sh
BASE_SHA=$(git -C ../my-project rev-parse HEAD~1)
HEAD_SHA=$(git -C ../my-project rev-parse HEAD)
pnpm repokeel security review --path ../my-project --base "$BASE_SHA" --head "$HEAD_SHA" --json
pnpm repokeel security summarize --path ../private-reports --file audit.sarif --json
pnpm repokeel share check --path ../my-project --strict
```

PR には両方の完全なリビジョン SHA と、提案した正確なリビジョンで実行した確認を記録します。指摘と修正案は人が確認します。ネイティブのレビューはワークフローの設定を読み取ります。アプリケーションの指摘事項は、対象のリビジョンで確認してください。

## 自分のプロジェクトで使う

| 目的 | 得られる結果 |
| --- | --- |
| [初めて公開先へプッシュする前に確認する](docs/using-repokeel.md#check-files-before-a-public-push) | 作業ツリー、ステージ済みファイル、最新コミットに非公開のパスや認証情報がないか確認します。一致した値はレポート内で伏せられます。 |
| [リポジトリを整備・修復する](docs/using-repokeel.md#preview-and-apply-fixes) | README、プロジェクトの規約、ワークフローの変更案を `.repokeel/preview/` で確認します。プランの適用時には既存の規約ファイルを保持し、置き換えるファイルをバックアップします。 |
| [プルリクエストを準備する](docs/using-repokeel.md#draft-a-pull-request) | コミットメッセージを確認し、実行済み・未実行のチェックを記した PR 本文の下書きを作成します。プッシュと PR 作成のタイミングは自分で決めます。 |
| [プルリクエストの監査と週次チェックを実行する](docs/github-audit.md) | リポジトリへの読み取り専用権限で、GitHub Actions のジョブサマリーを取得します。レポートモードから始め、チームの準備が整ってから強制適用に切り替えます。 |

CLI の全機能を使うには、まず **pnpm 10.33.0** をインストールしてください。RepoKeel のチェックアウト先で `../my-project` を対象プロジェクトのパスに置き換え、監査します。

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

**コーディングエージェントを使っていますか？** [RepoKeel スキル](packages/repokeel/SKILL.md)、対象のチェックアウト先、次のような依頼を渡してください。

> 初めて公開先へプッシュする前に、このチェックアウトを監査してください。優先する指摘を最大三つ、ファイルパスとともに示してください。修正内容をプレビューし、プロジェクトのファイル変更やプルリクエストの作成前に私のレビューを待ってください。

GitHub の **Star** ボタンで RepoKeel を保存しておくと、次のリポジトリレビューで見つけやすくなります。

## アーキテクチャ

CLI はプロジェクトのファイルを読み取ります。監査は六つの分野の指摘を報告します。プランナーがレビュー用の変更案を作り、適用処理が依頼に応じて書き込みます。[パッケージの構成](docs/architecture.md) · [コマンドリファレンス](packages/repokeel/references/cli-commands.md)

## 現状と制約

ワークフローファイルは CI が設定されていることを示します。検証したいコミットのワークフロー実行結果を確認してください。[バージョン](package.json) · [CI の実行結果](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [テスト](packages/core/test/)

## ドキュメント

[タスク別ガイド](docs/using-repokeel.md) · [README の構成とアクセシブルな図表](docs/section-contract.md) · [GitHub ワークフローの例](examples/workflows/repokeel-audit.yml) · [セキュリティレポートの確認](docs/security-reports.md)

## コントリビューション

[貢献ガイド](CONTRIBUTING.md) · [行動規範](CODE_OF_CONDUCT.md) · [セキュリティ上の問題を報告する](SECURITY.md)

## ライセンス

[MIT](LICENSE)。Marcos de Castro が保守しています。[ライセンスとクレジット](docs/license-and-credit.md) · [RepoKeel を引用する](CITATION.cff)

このページは英語版 README（[README.md](README.md)）の翻訳です。内容が異なる場合は英語版が優先されます。
