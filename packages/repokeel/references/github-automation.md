<!--
Author: Marcos de Castro · X/Twitter: @oMarcosdeCastro
License: MIT
-->

# GitHub Automation & Safety Protocol

This guide defines how RepoKeel and AI agents safely automate GitHub repository operations.

## 1. Authentication Priority Order

1. **GitHub CLI (`gh`)**:
   - Primary and safest mechanism for developer workstations.
   - Leverages browser-based OAuth (`gh auth login`) without storing static tokens in repository files.
   - Verifiable via `gh auth status`.
2. **Environment Variable Tokens (`GH_TOKEN` or `GITHUB_TOKEN`)**:
   - Secondary mechanism for headless servers and CI/CD pipelines.
   - Must never be written to disk or committed to Git.
3. **Local Git Credential Helper**:
   - Standard SSH agent or HTTPS keychain for standard `git push`.

## 2. Inviolable Safety Guardrail

> [!IMPORTANT]
> **Commit/Push Authorization**: An AI agent must **never** execute `git commit` or `git push` without explicit user instruction or explicit `--yes` confirmation.
