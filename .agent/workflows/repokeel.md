---
description: "Audit a repository or prepare a RepoKeel change"
---
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

# RepoKeel Workflow

1. Read `AGENTS.md` for project rules.
2. Run `pnpm repokeel audit --strict` for a read-only audit. For an approved change, use the relevant command in `packages/repokeel/references/cli-commands.md`.
3. Review the result and report source paths, applicable checks and remaining gaps. For release work, use `docs/preflight-gate.md`.
