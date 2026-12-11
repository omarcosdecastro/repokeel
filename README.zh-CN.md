<!-- repokeel:translation lang=zh-CN source=README.md source-sha256=9d5cee19db0c818ecde2d6c6d236d771cbc38cc931ad1667fa73768570088f4a -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

<img align="right" src="assets/repokeel.svg" width="76" alt="" role="presentation" />

# RepoKeel

**在用户遇到问题之前，先找出安装和配置说明中的错误。** RepoKeel 会对照仓库中的文件检查 README。你可以用 CLI 或编程智能体预览修复方案，也可以在 GitHub Actions 中运行只读审计。

[快速开始](#快速开始) · [主要功能](#主要功能) · [工作原理](#工作原理) · [编程智能体](#编程智能体) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <b>简体中文</b> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## 快速开始

用 Git 和 Node.js 20 或更高版本，试着找出一处文档与代码不一致的地方。检查过程不会安装依赖包，也不会运行示例程序。

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

你应该会看到 `README_MISSING_PACKAGE_SCRIPT`，位置是 `README.md:13`。[示例文档](examples/quick-start-drift/README.md#quick-start)要求运行 `npm run dev`，而[项目清单](examples/quick-start-drift/package.json)定义的脚本是 `start`。把文档中的命令改为 `npm run start`，然后重新检查。

![项目清单定义了 start 脚本。将 README 中的 npm run dev 改为 npm run start。](assets/quick-start-drift.svg)

**检查自己的仓库**时，请将 `examples/quick-start-drift` 替换为仓库路径。添加 `--json` 方便脚本处理结果，添加 `--strict` 则会让检查在出现警告时也判定为失败。

## 主要功能

| 任务 | RepoKeel 提供的信息 |
| --- | --- |
| [改进 README](docs/section-contract.md) | 找出缺失的脚本、含义不清的链接和无障碍问题。预览根据项目文件生成的新布局。 |
| [准备向公开仓库推送代码](docs/using-repokeel.md#check-files-before-a-public-push) | 在工作区文件、已暂存文件和 HEAD 中查找疑似私密数据。用 `share push-check` 核对推送目标和待推送的提交。 |
| [审查安全相关的变更](docs/security-reports.md) | 对比两次提交，查看工作流中新增或消除的风险。[扫描覆盖情况](docs/security-reports.md#record-scanner-coverage)会区分扫描已完成、缺少输入和扫描失败三种情况。 |
| [推进 PR 审查](docs/pr-decisions.md) | `pr next` 会说明审查受阻的原因并建议下一步操作。由人决定是否合并。 |

**每次仓库审计都会检查项目为迁移到后量子密码所做的准备。** 先在代码和配置中查找使用密码技术的迹象，再确认扫描覆盖了哪些文件。用 `pqc check` 查看具体的文件和行号。对于支持的 NGINX 和 OpenSSH 配置，可用 `pqc migrate` 预览启用混合密钥交换的改动。请在预发布环境中验证实际协商出的算法。[迁移指南](packages/repokeel/references/post-quantum.md)

## 工作原理

![审计项目，生成预览，检查草稿，然后应用更改。](assets/review-flow.svg)

1. **审计。** RepoKeel 读取本地仓库的工作副本，从六个方面评分。先查看最严重的问题和相应的修复建议。
2. **预览。** 在 `.repokeel/preview/` 中查看 README、项目治理文件和工作流文件的草稿，并与原文对照。
3. **应用。** 审阅后运行 `apply --write`，RepoKeel 会重新生成方案。它会保留已有的项目治理文件，并在替换其他文件前进行备份。[查看写入规则](docs/using-repokeel.md#preview-and-apply-fixes)

## 在你的项目中使用 RepoKeel

进入克隆的 RepoKeel 目录，用 **pnpm 10.33.0** 运行以下命令。将 `../my-project` 替换为你的项目在本地的路径。

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project --top 3
pnpm repokeel apply --preview --path ../my-project
```

省略 `--top 3` 即可查看完整报告。要定期审查，可[添加只读 GitHub Action](examples/workflows/repokeel-audit.yml)，让它在收到拉取请求时或按计划运行。

## 编程智能体

将 [RepoKeel 技能](packages/repokeel/SKILL.md)和要审查的本地工作副本交给编程助手。你可以先这样提问。

> 请审计这个工作副本。列出优先级最高的三个问题，附上文件路径和修复建议。告诉我你跳过了哪些检查。等我审阅后再编辑文件或创建 PR。

如需与团队共用配置，请先[在项目中固定 RepoKeel 的版本](docs/project-integration.md#pin-the-checkout)。然后在项目根目录中运行以下命令，预览安装结果。

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js --scope project --path .
```

[选择宿主工具](docs/project-integration.md#preview-and-install-the-project-skill)，例如 Codex、Claude Code、Cursor 或 Gemini CLI。核对路径后再添加 `--yes`。[将审查交给机器人](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant) · [智能体参考资料](llms.txt)

## 当前状态与局限

静态检查可能会漏掉运行时才出现的行为。请单独审查[较早的提交](docs/using-repokeel.md#check-unpublished-commits)。原始扫描报告应保密。请查看你所用提交的 [CI 结果](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml)。

[任务指南](docs/using-repokeel.md) · [CLI 参考](packages/repokeel/references/cli-commands.md) · [架构](docs/architecture.md) · [评分规则](docs/scoring.md)

## 参与贡献

[贡献指南](CONTRIBUTING.md) · [行为准则](CODE_OF_CONDUCT.md) · [报告安全问题](SECURITY.md)

如果 RepoKeel 帮你找出了说明中的错误，可以给仓库加星，方便日后查找，也可以[分享能复现问题的示例](CONTRIBUTING.md)。

## 许可证

[MIT](LICENSE)。由 Marcos de Castro 维护。[许可证与署名](docs/license-and-credit.md) · [引用 RepoKeel](CITATION.cff)
