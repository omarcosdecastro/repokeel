<!-- repokeel:translation lang=zh-CN source=README.md source-sha256=2a8d42f867d6825de7cbcfbed31758976c6035d1e79a8de4b94522eaa9c01322 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
> [!NOTE]
> 本页是英文 README（[README.md](README.md)）的翻译。如两者不一致，以英文 README 为准。

# RepoKeel

> RepoKeel 根据 GitHub 仓库自身的文件检查项目。维护者可以先审阅对 README、项目规范和持续集成（CI）工作流的修改建议，再决定是否应用。

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <b>简体中文</b> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

<div align="center">
  <img src="assets/hero.svg" alt="示例流程：检查文件、审阅草稿、应用修改" width="100%" />
</div>

## 快速开始

使用 Node.js 20 或更高版本和 pnpm 10.33.0。在终端中检查仓库自带的示例项目。

```bash
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
pnpm install --frozen-lockfile
node packages/cli/bin/repokeel.js audit --path examples/demo-lib --json
```

JSON 报告给出六个方面的评分，并在 `findings` 中列出检查结果。如果能确定涉及的文件，每条结果都会标明文件。

## 功能

在 RepoKeel 目录中运行这些命令。添加 `--path DIR` 可选择其他项目。

| 选择任务 | 命令 |
| --- | --- |
| 检查项目及其文档 | `pnpm repokeel audit` |
| 检查 README 的链接、图片和可读性 | `pnpm repokeel readme check` |
| 预览建议修改的文件 | `pnpm repokeel apply --preview` |
| 分享前检查哪些信息可能会公开 | `pnpm repokeel share check` |

## 架构

命令行工具读取项目文件并收集依据。规划器据此准备修改。`apply --preview` 将草稿写入 `.repokeel/preview/`。审阅后，运行 `apply --write` 即可更新目标项目并备份被替换的文件。

## 状态与限制

[0.1.0](package.json) · [许可证 MIT](LICENSE) · [GitHub Actions](.github/workflows/ci.yml) · [测试](packages/core/test/)

存在工作流文件说明项目配置了 CI。要确认某次提交是否通过检查，请查看对应的工作流运行结果。检查 GitHub 设置和拉取请求需要目标仓库的访问权限。

## 文档

- [CLI 命令及其写入行为](packages/repokeel/references/cli-commands.md)
- [README 章节和无障碍图表](docs/section-contract.md)
- [智能体技能及使用步骤](packages/repokeel/SKILL.md)
- [软件包架构](docs/architecture.md)

## 参与贡献

[贡献指南](CONTRIBUTING.md) · [行为准则](CODE_OF_CONDUCT.md) · [报告安全问题](SECURITY.md)

## 许可证

[MIT](LICENSE). 项目由 Marcos de Castro 维护。
