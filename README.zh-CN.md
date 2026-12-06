<!-- repokeel:translation lang=zh-CN source=README.md source-sha256=9ca388a29f36ec64429e65f98d9eb5d19440f1d2b71569445dbe8e9aeacb8325 -->
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel

发布前，找出快速入门中引用缺失脚本的命令，检查文件是否含有私密数据，并通过 CLI 或编程智能体预览修复。**每次仓库审计都包含面向后量子密码迁移的用法清单。**

[快速开始](#快速开始) · [添加到你的项目](docs/project-integration.md) · [GitHub Actions](docs/github-audit.md)

<!-- repokeel:langs -->
<p align="center"><a href="README.md">English</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.de.md">Deutsch</a> · <b>简体中文</b> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>
<!-- /repokeel:langs -->

## 快速开始

使用 Git 和 Node.js 20 或更高版本试运行 README 检查。检查直接读取 README 和软件包清单。

```sh
git clone https://github.com/omarcosdecastro/repokeel.git
cd repokeel
node bin/readme-check.mjs --path examples/quick-start-drift
```

检查会在 `README.md:13` 报出 `README_MISSING_PACKAGE_SCRIPT` 警告。[示例 README](examples/quick-start-drift/README.md#quick-start) 写的是 `npm run dev`。[package.json](examples/quick-start-drift/package.json) 定义的脚本是 `start`。正确的命令是 `npm run start`。

![将 README.md 中的 npm run dev 改为 npm run start，以匹配 package.json 中的脚本。](assets/quick-start-drift.svg)

要检查自己的仓库，请用 `--path` 指定本地检出目录。加上 `--json` 可获得结构化输出，加上 `--strict` 则会在出现警告时使检查失败。

## 在你的项目中使用 RepoKeel

[将 RepoKeel 添加到项目](docs/project-integration.md)，作为位于 `tools/repokeel` 的 Git 子模块。将子模块固定到团队已经审查过的提交，让每个人都能使用同一版本。

如果只需做一次审计，可以在上面克隆的 RepoKeel 目录中使用 **pnpm 10.33.0** 运行完整 CLI。将 `../my-project` 替换为项目的本地检出路径。

```sh
pnpm install --frozen-lockfile
pnpm repokeel audit --path ../my-project
```

### 规划后量子密码迁移

今天被截获的流量可能包含多年后仍然敏感的数据。先检查团队管理的 TLS 和 SSH 配置。默认审计会报告识别到的密码算法用法以及覆盖不完整之处。以下命令列出文件、行号和算法。

```sh
pnpm repokeel pqc check --path ../my-project
```

对于受支持的 NGINX 或 OpenSSH 配置片段，可以使用 `pqc migrate` 预览混合密钥交换方案。写入时需要提供已审阅文件的摘要。上线前请在预发布环境验证实际协商的算法。 [迁移指南与验证命令](packages/repokeel/references/post-quantum.md)

### 配合编程智能体使用

在项目根目录预览技能文件。[选择你的编程助手](docs/project-integration.md#preview-and-install-the-project-skill)，或[将审查交给机器人](docs/project-integration.md#hand-off-a-review-to-a-bot-or-cloud-assistant)。确认预览后，添加 `--yes`。

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js \
  --scope project --path .
```

你也可以直接把 [RepoKeel 技能](packages/repokeel/SKILL.md) 提供给智能体。告诉它项目的检出路径，并提出这样的请求。

> 请在首次公开推送前审计这个本地仓库。列出最多三项优先处理的问题，并附上文件路径。预览修复方案，等我审查后再修改项目文件或发起拉取请求。

### 你可以用它做什么

- [在首次公开推送前检查文件](docs/using-repokeel.md#check-files-before-a-public-push)。`share check` 在工作区、Git 索引和 HEAD 中查找支持识别的敏感信息模式，并遮盖匹配的值。请另行审查更早的提交。
- [预览仓库的修复方案](docs/using-repokeel.md#preview-and-apply-fixes)。在 `.repokeel/preview/` 中查看 README、治理文件和工作流的修改草案。应用方案时，RepoKeel 会保留现有的治理文件，并备份将被替换的文件。
- [准备拉取请求](docs/using-repokeel.md#draft-a-pull-request)。检查提交说明，起草拉取请求描述，记录已执行和跳过的检查。发起拉取请求后，[用 `pr next`](docs/pr-decisions.md)了解等待的原因或下一步该做什么。
- [使用 GitHub Actions 定期审计](docs/github-audit.md)。在拉取请求或定时运行中获取作业摘要。先用[固定到提交且仅有读取权限的示例工作流](examples/workflows/repokeel-audit.yml)在报告模式下运行。

使用 GitHub 的 **Star** 按钮收藏 RepoKeel，下次审查仓库时可以快速找到它。

### 审查安全相关变更

- [对比工作流变更](docs/security-reports.md#compare-committed-workflow-configurations)。`security review` 离线对比两个指定的 Git 修订，查找可变的 Action 引用和范围过宽的写入权限。报告指出新增、仍然存在和不再出现的问题。另见[只读的拉取请求审查工作流](docs/github-audit.md#review-security-changes-in-pull-requests)。
- [读取 SARIF 报告](docs/security-reports.md#review-an-existing-security-report)。`security summarize --file` 在本地读取已有报告，区分结果列表为空与扫描器运行失败。请将原始报告保存在私密位置。
- [用 CodeQL 扫描 JavaScript 或 TypeScript](docs/security-reports.md#scan-javascript-or-typescript-with-codeql)。符合条件的项目可以使用在 GitHub 托管运行器上执行 CodeQL 的可选工作流。RepoKeel 会汇总生成的报告。

审查拉取请求时，记录两个提交的完整 SHA，以及在拟议修订上运行的检查。由人审查发现的问题和修复方案。请在受影响的修订上验证应用代码的问题。

## 文档

[按任务查阅使用指南](docs/using-repokeel.md) · [README 章节和无障碍图示](docs/section-contract.md)

### 架构

CLI 从六个方面审计本地仓库，生成修改方案，并按你的要求应用修改。[软件包架构](docs/architecture.md) · [命令参考](packages/repokeel/references/cli-commands.md)

### 状态与限制

请查看需要验证的提交对应的 CI 运行记录。[版本](package.json) · [CI 结果](https://github.com/omarcosdecastro/repokeel/actions/workflows/ci.yml) · [测试](packages/core/test/)

### 参与贡献

[贡献指南](CONTRIBUTING.md) · [行为准则](CODE_OF_CONDUCT.md) · [报告安全问题](SECURITY.md)

### 许可证

[MIT](LICENSE)。RepoKeel 由 Marcos de Castro 维护。[许可与署名](docs/license-and-credit.md) · [引用 RepoKeel](CITATION.cff)

本页是英文 README（[README.md](README.md)）的翻译。如两者不一致，以英文 README 为准。
