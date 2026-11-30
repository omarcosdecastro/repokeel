<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

# Add RepoKeel to a project

Pin RepoKeel in your project to share the same CLI and agent skill with your team. You need Git and Node.js 20 or later.

## Pin the checkout

From your project root, choose a reviewed full commit SHA from the [public RepoKeel repository](https://github.com/omarcosdecastro/repokeel/commits/main/). Use a commit that includes this guide and the project installer.

```sh
REPOKEEL_SHA='replace-with-the-reviewed-full-commit-sha'
git submodule add https://github.com/omarcosdecastro/repokeel.git tools/repokeel &&
git -C tools/repokeel switch --detach "$REPOKEEL_SHA" &&
git add .gitmodules tools/repokeel &&
git diff --cached --submodule=log
```

Git records the exact commit in your project. The installer checks the checkout's location and relies on you to choose the commit. After the pin is committed, teammates can initialize it in an existing clone with `git submodule update --init -- tools/repokeel`. When reviewing a pull request, use the trusted base branch's pinned RepoKeel checkout and instructions.

## Preview and install the project skill

Run both commands from the project root. Review the planned paths before running the second command.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js --scope project --path .
node tools/repokeel/packages/repokeel/scripts/install-skill.js --scope project --path . --yes
```

With `--yes`, the default creates `.agents/skills/repokeel-project/SKILL.md` for Codex and `.claude/skills/repokeel-project/SKILL.md` for Claude Code. Add `--host codex` or `--host claude` to both commands to select one. Each file points to the pinned skill and CLI. Review and commit the generated files you want to share, then open the project in a fresh agent session. Pick `repokeel-project` in Codex or invoke `/repokeel-project` in Claude Code. [Codex skill discovery](https://learn.chatgpt.com/docs/build-skills#where-codex-loads-local-skills) · [Claude Code skill discovery](https://code.claude.com/docs/en/skills#choose-where-skills-load)

The installer works offline with Node.js. It preserves existing files and refuses symlinked source and destination paths inside the project. If the preview reports a conflict, review the existing destination before retrying. If the installer detects a destination path change during installation, it reports an error and keeps any files already published. The host files use relative paths. The installer leaves `AGENTS.md` and `CLAUDE.md` alone.

## Share optional repository instructions

To tell agents when to use RepoKeel, add this short block to your existing project-root `AGENTS.md`.

```md
## RepoKeel

Use the pinned skill at `tools/repokeel/packages/repokeel/SKILL.md` to audit or update repository-facing files.
Run read-only checks from the project root. Preview changes and follow this project's approval rules.
```

Claude Code v2.1.277 and later support direct `AGENTS.md` loading. When that support is available, the default loads `AGENTS.md` if `CLAUDE.md`, `.claude/CLAUDE.md`, and `CLAUDE.local.md` are absent from the working directory and its ancestors. [Claude Code project instructions](https://code.claude.com/docs/en/memory#when-claude-code-reads-agents-md)

To share instructions through a root `CLAUDE.md`, add `@AGENTS.md` on its own line. From `.claude/CLAUDE.md`, use `@../AGENTS.md`. Claude loads the shared file once. [Claude Code imports](https://code.claude.com/docs/en/memory#share-one-file-with-other-coding-tools)

## Run RepoKeel from the same checkout

The standalone README check runs with Node.js alone.

```sh
node tools/repokeel/bin/readme-check.mjs --path .
```

For the full CLI, install the pinned checkout's workspace dependencies with pnpm. Then run the audit from your project root.

```sh
(cd tools/repokeel && pnpm install --frozen-lockfile)
node tools/repokeel/packages/cli/bin/repokeel.js audit --path .
```

The checkout's CLI also accepts `skill install --scope project --path .` with the same options as the standalone installer. See [common RepoKeel tasks](using-repokeel.md) for more examples.
