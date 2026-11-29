---
description: "Run RepoKeel Repository Operating System (audit, preflight, scaffolding, and governance)"
---
<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

# RepoKeel Workflow

1. Inspect project evidence and user intent:
   - To audit repository health: run `node ./packages/cli/bin/repokeel.js audit` (or `repokeel audit`).
   - To run pre-flight release gate: run `node ./packages/cli/bin/repokeel.js preflight --stage public`.
   - To scaffold a new repository: run `node ./packages/cli/bin/repokeel.js init --preset library --stage public` and `repokeel apply --preview`.
   - To add multilingual support: run `node ./packages/cli/bin/repokeel.js i18n add <lang>` (e.g. `pt-BR`).
   - To optimize for AI search and crawlers: run `node ./packages/cli/bin/repokeel.js geo --write`.
2. Enforce the 5 Universal Hard Gates (zero secrets, clean git tree, valid license, zero fake badges, zero broken links).
3. Report findings with exact line references and fix hints.
