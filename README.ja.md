<!-- repokeel:translation lang=ja source=README.md source-sha256=2de54bb0a7303ba59273375cf26a54a239a49baa70fb0547734323f8315a33aa -->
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
