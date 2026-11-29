# Copilot instructions for RepoKeel

The project rules, commands and layout live in `AGENTS.md` at the repository root. Copilot loads that file too, so this file does not repeat it.

Copilot-specific notes:

- In code review, check that `pnpm test` covers the change and that generated text (README, SVG, `llms.txt`, `AGENTS.md`) states only what the repository proves.
- Keep every `uses:` in `.github/workflows/` pinned to a full commit SHA with the version as a comment.
