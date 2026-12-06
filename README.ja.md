<!-- repokeel:translation lang=ja source=README.md source-sha256=9ca388a29f36ec64429e65f98d9eb5d19440f1d2b71569445dbe8e9aeacb8325 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel

公開前に、クイックスタートで存在しないスクリプトを呼んでいる箇所や、ファイル内の非公開データを検出し、CLI やコーディングエージェントで修正案を確認できます。**すべてのリポジトリ監査に、耐量子暗号への移行に向けた暗号利用状況の調査が含まれます。**

[クイックスタート](#クイックスタート) · [プロジェクトに追加](docs/project-integration.md) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <b>日本語</b> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## クイックスタート

Git と Node.js 20 以降があれば、README チェックを試せます。README とパッケージマニフェストを直接読み取るチェックです。

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

`README.md:13` に対して `README_MISSING_PACKAGE_SCRIPT` の警告が出ます。[サンプルの README](examples/quick-start-drift/README.md#quick-start) には `npm run dev` と書かれています。[package.json](examples/quick-start-drift/package.json) に定義されているスクリプトは `start` です。正しいコマンドは `npm run start` です。

![package.json のスクリプトに合わせて、README.md の npm run dev を npm run start に置き換える。](assets/quick-start-drift.svg)

自分のリポジトリを調べるには、チェックアウト先のパスを `--path` で指定します。`--json` で構造化された出力を得られます。`--strict` を指定すると、警告が出た場合にチェックが失敗します。

## 自分のプロジェクトで使う

[RepoKeel をプロジェクトに追加](docs/project-integration.md)するには、`tools/repokeel` に Git サブモジュールとして配置します。チームが確認したコミットに固定すると、全員が同じバージョンを使えます。

一度だけ監査するなら、上で作成した RepoKeel のクローンから **pnpm 10.33.0** で CLI の全機能を使えます。`../my-project` はプロジェクトのチェックアウト先に置き換えてください。

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

### 耐量子暗号への移行を計画する

今日記録された通信には、数年後も機密性を保つべき情報が含まれることがあります。まずチームが管理する TLS と SSH の設定を確認します。標準の監査は検出した暗号の利用箇所と調査範囲の不足を報告します。ファイル、行番号、アルゴリズムを確認するには次のコマンドを実行します。

```sh
pnpm repokeel pqc check --path ../my-project
```

対応する NGINX または OpenSSH の設定断片では、`pqc migrate` でハイブリッド鍵交換への変更をプレビューできます。書き込みには確認済みファイルのハッシュが必要です。展開前にステージング環境で実際に合意されたアルゴリズムを検証してください。 [移行ガイドと検証コマンド](packages/repokeel/references/post-quantum.md)

### コーディングエージェントと使う

プロジェクトのルートでスキルファイルをプレビューします。[コーディングアシスタントを選ぶ](docs/project-integration.md#preview-and-install-the-project-skill)ことも、[ボットにレビューを依頼する](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant)こともできます。プレビューを確認したら `--yes` を付けます。

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js \
  --scope project --path .
```

[RepoKeel スキル](packages/repokeel/SKILL.md)を直接エージェントに渡すこともできます。プロジェクトのチェックアウト先を指定し、たとえば次のように依頼します。

> このチェックアウトを初めて公開リポジトリにプッシュする前に監査してください。優先度の高い指摘を最大3件、ファイルパス付きで示してください。修正案をプレビューし、私が確認するまで、プロジェクトのファイル編集やプルリクエストの作成は待ってください。

### できること

- [初めて公開リポジトリにプッシュする前にファイルを確認する](docs/using-repokeel.md#check-files-before-a-public-push)。`share check` は作業ツリー、インデックス、HEAD から、対応するパターンに一致する機密データを探します。検出した値は出力時に伏せられます。過去のコミットは別途確認してください。
- [リポジトリの修正案をプレビューする](docs/using-repokeel.md#preview-and-apply-fixes)。`.repokeel/preview/` で README、ガバナンス関連ファイル、ワークフローの案を確認できます。プランの適用時は既存のガバナンス関連ファイルを保持し、置き換えるファイルをバックアップします。
- [プルリクエストを準備する](docs/using-repokeel.md#draft-a-pull-request)。コミットメッセージを確認し、実行したチェックと見送ったチェックを記載した PR の説明を下書きします。PR の作成後は、[`pr next`](docs/pr-decisions.md) で待機中の理由や次の作業を確認できます。
- [GitHub Actions で継続的に監査する](docs/github-audit.md)。プルリクエストや定期実行のジョブ概要を確認できます。まずは[コミットに固定された読み取り専用のサンプルワークフロー](examples/workflows/repokeel-audit.yml)をレポートモードで使ってみてください。

GitHub の **Star** ボタンで RepoKeel を保存しておくと、次のリポジトリレビューで見つけやすくなります。

### セキュリティに関わる変更を確認する

- [ワークフローの変更を比較する](docs/security-reports.md#compare-committed-workflow-configurations)。`security review` は指定した2つの Git リビジョンをオフラインで比較し、変更可能なアクション参照や広範な書き込み権限を検出します。新たに検出した指摘、残っている指摘、今回見つからなくなった指摘を区別します。[読み取り専用の PR レビューワークフロー](docs/github-audit.md#review-security-changes-in-pull-requests)も利用できます。
- [SARIF レポートを読む](docs/security-reports.md#review-an-existing-security-report)。`security summarize --file` は既存のレポートをローカルで読み込み、結果の一覧が空の場合とスキャンに失敗した場合を区別します。元のレポートは非公開の場所に保管してください。
- [CodeQL で JavaScript または TypeScript をスキャンする](docs/security-reports.md#scan-javascript-or-typescript-with-codeql)。要件を満たすプロジェクトでは、オプションのワークフローを使って GitHub ホステッド ランナーで CodeQL を実行できます。RepoKeel が結果のレポートを要約します。

PR では、両方のコミットの完全な SHA と、提案されたリビジョンで実行したチェックを記録してください。指摘と修正案は人がレビューします。アプリケーションの指摘は、影響を受けるリビジョンで確認してください。

## ドキュメント

[作業別ガイド](docs/using-repokeel.md) · [README の構成とアクセシブルな図](docs/section-contract.md)

### アーキテクチャ

CLI はチェックアウトを6つの領域で監査し、変更を計画して、指示に応じて適用します。[パッケージの構成](docs/architecture.md) · [コマンドリファレンス](packages/repokeel/references/cli-commands.md)

### 状況と制限

確認したいコミットに対応する CI の実行結果を参照してください。[バージョン](package.json) · [CI の結果](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [テスト](packages/core/test/)

### コントリビューション

[コントリビューションガイド](CONTRIBUTING.md) · [行動規範](CODE_OF_CONDUCT.md) · [セキュリティ問題を報告する](SECURITY.md)

### ライセンス

[MIT](LICENSE)。RepoKeel は Marcos de Castro がメンテナンスしています。[ライセンスとクレジット](docs/license-and-credit.md) · [RepoKeel を引用する](CITATION.cff)

このページは英語版 README（[README.md](README.md)）の翻訳です。内容が異なる場合は英語版が優先されます。
