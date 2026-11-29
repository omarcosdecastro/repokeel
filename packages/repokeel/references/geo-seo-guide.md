<!--
Author: Marcos de Castro · X/Twitter: @oMarcosdeCastro
License: MIT
-->

# Generative Engine Optimization (GEO) & GitHub SEO Guide

This guide establishes the rules and best practices for making any repository managed by RepoKeel maximally discoverable and cited by AI engines (ChatGPT, Claude, Perplexity, Copilot, Gemini) and traditional search engines.

## 1. The llms.txt Standard

Every public repository should maintain an `llms.txt` file at the root:
- Summarizes the project's purpose and problem domain in plain Markdown.
- Lists key capabilities and core documentation links.
- Points to `llms-full.txt` for exhaustive API and architectural specifications.
- Eliminates AI hallucinations by providing authoritative ground truth for crawlers.

## 2. High-Intent GitHub Topics

GitHub search uses topics as primary category filters. Repositories must define 5 to 10 relevant topic tags in `.github/topics.json`:
- Domain tag (e.g. `repository-management`, `developer-tools`)
- Architecture tag (e.g. `cli`, `monorepo`, `library`)
- Integration tag (e.g. `github-actions`, `agent-skills`, `ai-agents`)
- Compliance tag (e.g. `governance`, `open-source`)

## 3. Structured Data (JSON-LD)

Where web documentation or GitHub Pages are deployed, embed Schema.org `SoftwareSourceCode`:
- Name, description, license URL (SPDX), repository URL, and programming language.
