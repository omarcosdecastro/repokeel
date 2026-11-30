<!-- repokeel:translation lang=zh-CN source=README.md source-sha256=1ed021914bbe4e9ff05f94396a6a199d92c4c10902a4efa1e5d0938cecfc0b21 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel

RepoKeel 是一个用于维护 GitHub 仓库的 CLI 和编程智能体技能。你可以发现 README 中过时的命令，在公开推送前检查文件，或预览智能体为项目提出的修改。

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <b>简体中文</b> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## 看看审计能发现什么

[示例 README](examples/quick-start-drift/README.md#quick-start) 告诉新贡献者运行 `npm run dev`，但 [package.json](examples/quick-start-drift/package.json) 只定义了 `start`。RepoKeel 会在有人运行命令之前标出这一行。把 README 中的命令改为 `npm run start`，就能使用项目实际定义的脚本。

![在 README.md 中，将 npm run dev 改为 npm run start，以匹配 package.json 中的脚本。](assets/quick-start-drift.svg)

## 快速开始

安装 Git 和 Node.js 20 或更高版本后，即可在克隆的仓库中直接尝试 README 检查。此检查无需安装依赖，也不会执行项目脚本。

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

查找位于 `README.md:13` 的 `README_MISSING_PACKAGE_SCRIPT`。检查自己的项目时，将示例路径替换为项目本地检出目录的路径。供脚本使用时，添加 `--json`；如需让警告导致检查失败，添加 `--strict`。

## 分享前审查安全变更

| 检查 | 范围与证据 |
| --- | --- |
| **原生检查：`security review`** | 离线比较两个确切已提交版本之间的 GitHub 工作流和 action 配置，包括权限和不可变的 action 引用。区分新出现、持续存在和不再观察到的问题。[本地审查，以及使用可信固定版本审计器的只读 CI](docs/github-audit.md)。 |
| **导入报告：`security summarize --file`** | 在本地读取已有的 SARIF 报告。空结果列表和扫描器运行失败是不同状态。RepoKeel 不运行扫描器。[读取报告及其执行状态](docs/security-reports.md)。 |
| **应用代码** | GitHub CodeQL 在托管运行器上分析 JavaScript 和 TypeScript，RepoKeel 汇总报告。 [CodeQL 工作流](docs/security-reports.md#scan-javascript-or-typescript-with-codeql). |
| **发布前：`share check`** | 检查工作文件、Git 暂存区和 HEAD 中受支持的私密数据模式及原始安全报告。原始报告应保持私密；自定义文件名和旧提交需要单独审查。[分享检查及限制](docs/using-repokeel.md#check-files-before-a-public-push)。 |

按下文配置完整 CLI 后，在项目中比较上一个提交与 HEAD。将 `../my-project` 替换为项目的本地路径。将 SARIF 文件保存在单独的私密目录中。

```sh
BASE_SHA=$(git -C ../my-project rev-parse HEAD~1)
HEAD_SHA=$(git -C ../my-project rev-parse HEAD)
pnpm repokeel security review --path ../my-project --base "$BASE_SHA" --head "$HEAD_SHA" --json
pnpm repokeel security summarize --path ../private-reports --file audit.sarif --json
pnpm repokeel share check --path ../my-project --strict
```

提交 PR 时，记录两个完整的版本 SHA，以及对确切提议版本运行的检查。由人工审查问题和建议的修复。原生审查读取工作流配置。请在受影响的版本上核实应用代码中的发现。

## 在你的项目中使用 RepoKeel

| 你需要…… | 你会得到什么 |
| --- | --- |
| [为首次公开推送做准备](docs/using-repokeel.md#check-files-before-a-public-push) | 检查工作区、暂存文件和最新提交中是否有私有路径或凭据。报告会遮盖匹配的值。 |
| [建立或修复仓库](docs/using-repokeel.md#preview-and-apply-fixes) | 在 `.repokeel/preview/` 中审阅建议的 README、项目规范和工作流文件。应用计划时，会保留已有的项目规范文件，并备份被替换的文件。 |
| [准备拉取请求](docs/using-repokeel.md#draft-a-pull-request) | 检查提交消息，并起草 PR 正文，列明已运行和已跳过的检查。由你决定何时推送并创建 PR。 |
| [审计拉取请求并执行每周检查](docs/github-audit.md) | 通过仅有仓库读取权限的 GitHub Actions 获取任务摘要。先使用报告模式，团队准备好后再切换到强制执行模式。 |

如需使用完整 CLI，请先安装 **pnpm 10.33.0**。在 RepoKeel 的本地检出目录中，将 `../my-project` 替换为目标项目路径，再执行审计。

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

**正在使用编程智能体？** 将 [RepoKeel 技能](packages/repokeel/SKILL.md)、目标项目的本地检出目录和下面这样的请求交给它。

> 在首次公开推送前审计这个本地检出目录。最多列出三项优先处理的问题，并标明文件路径。预览修复内容，在修改项目文件或创建拉取请求之前，等待我审阅。

点击 GitHub 的 **Star** 按钮收藏 RepoKeel，方便下次审查仓库时使用。

## 架构

CLI 读取项目文件。审计报告涵盖六个方面的问题。规划器准备供审阅的修改，应用器在收到请求后写入这些修改。[软件包架构](docs/architecture.md) · [命令参考](packages/repokeel/references/cli-commands.md)

## 状态与限制

工作流文件说明项目配置了 CI。请查看需要验证的提交所对应的工作流运行结果。[版本](package.json) · [CI 运行结果](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [测试](packages/core/test/)

## 文档

[任务指南](docs/using-repokeel.md) · [README 章节与无障碍图表](docs/section-contract.md) · [GitHub 工作流示例](examples/workflows/repokeel-audit.yml) · [审查安全报告](docs/security-reports.md)

## 参与贡献

[贡献指南](CONTRIBUTING.md) · [行为准则](CODE_OF_CONDUCT.md) · [报告安全问题](SECURITY.md)

## 许可证

[MIT](LICENSE)。由 Marcos de Castro 维护。[许可证与署名](docs/license-and-credit.md) · [引用 RepoKeel](CITATION.cff)

本页是英文 README（[README.md](README.md)）的翻译。如两者不一致，以英文 README 为准。
