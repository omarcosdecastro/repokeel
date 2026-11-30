<!-- repokeel:translation lang=ja source=README.md source-sha256=f7e4c93d46695c0b8df2798a04c3b31b87b69ec2639133cfff7dc70d1f07b9b7 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
> [!NOTE]
> このページは英語版 README（[README.md](README.md)）の翻訳です。内容が異なる場合は英語版が優先されます。

# RepoKeel

> RepoKeel は GitHub リポジトリを、その中のファイルに基づいて点検します。メンテナーは README、プロジェクトのガイドライン、CI ワークフローの変更案を適用前に確認できます。

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-CN.md">简体中文</a> · <b>日本語</b> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/hero.svg" alt="ファイルの監査から変更案の確認、適用までの流れ" width="100%" />
</div>

## クイックスタート

Node.js 20 以降と pnpm 10.33.0 を使います。ターミナルで、このリポジトリに含まれるサンプルを監査します。

```bash
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
pnpm install --frozen-lockfile
node packages/cli/bin/repokeel.js audit --path examples/demo-lib --json
```

JSON レポートには、6 分野のスコアと検出結果のリスト `findings` が含まれます。対象のファイルを特定できた場合は各項目に示します。

## 目的別の使い方

コマンドは RepoKeel のチェックアウト先で実行します。`REPO` には、対象プロジェクトのローカルチェックアウトの絶対パスを指定します。

| 目的 | 最初の手順 |
| --- | --- |
| ローカルのファイルを変更せずに監査する | `pnpm repokeel audit --path "${REPO:?}"` |
| 修正案を確認する | `pnpm repokeel apply --path "${REPO:?}" --preview` |
| コミットメッセージを確認する | `pnpm repokeel commit check --path "${REPO:?}"` |
| テスト結果をもとにプルリクエストの下書きを作る | [プルリクエストの手順（英語）](docs/using-repokeel.md#draft-a-pull-request) |
| GitHub で毎週監査する | [GitHub 監査の設定（英語）](docs/github-audit.md) |

[タスク別ガイド（英語）](docs/using-repokeel.md)には、コマンドとエージェントへの依頼例があります。

## アーキテクチャ

CLI がプロジェクトのファイルから情報を収集し、プランナーがその情報を基に変更案を作成します。`apply --preview` で `.repokeel/preview/` に下書きを保存します。内容を確認してから `apply --write` を実行すると、対象を更新し、置き換えるファイルのバックアップを作成します。

## 現状と制約

[0.1.0](package.json) · [ライセンス MIT](LICENSE) · [GitHub Actions](.github/workflows/ci.yml) · [テスト](packages/core/test/)

ワークフローファイルの存在は CI が設定されていることを示します。特定のコミットが検査に合格したかどうかは、その実行結果を確認してください。GitHub の設定とプルリクエストを確認するには、対象リポジトリへのアクセス権が必要です。

## ドキュメント

- [CLI コマンドと書き込みの範囲](packages/repokeel/references/cli-commands.md)
- [README の構成とアクセシブルな図表](docs/section-contract.md)
- [エージェント用スキルと利用手順](packages/repokeel/SKILL.md)
- [パッケージの構成](docs/architecture.md)

## コントリビューション

[貢献ガイド](CONTRIBUTING.md) · [行動規範](CODE_OF_CONDUCT.md) · [セキュリティ上の問題を報告する](SECURITY.md)

## ライセンス

[MIT](LICENSE). メンテナーは Marcos de Castro です。

[ライセンスとクレジット（英語）](docs/license-and-credit.md)を参照してください。RepoKeel の引用には [CITATION.cff](CITATION.cff) を使えます。
