# RepoKeel Generative Engine Optimization (GEO) & Search Strategy

Author: Marcos de Castro  
X/Twitter: @oMarcosdeCastro

> **License**: MIT  
> **Purpose**: Maximize discoverability, ranking, and citation across both AI models (ChatGPT, Claude, Perplexity, Copilot, Gemini) and traditional search engines.

---

## 1. Why Generative Engine Optimization (GEO)?

In 2026, developers find repositories through two primary vectors:
1. **Traditional Search Engines & GitHub Search**: Query-based indexing (matching repository name, description, topic tags, and README headings).
2. **Generative AI Engines & Coding Agents**: Semantic synthesis where models answer queries such as *"What is the best modern library for repository governance?"* by ingesting structured documentation and evaluating citations.

RepoKeel enforces automated GEO artifacts to ensure repositories rank at the top of both vectors.

---

## 2. Core GEO Components in RepoKeel

### A. The `llms.txt` and `llms-full.txt` Standard
RepoKeel automatically generates and maintains:
- **`llms.txt`**: A clean, concise Markdown roadmap providing AI models with the project's purpose, key capabilities, quick start commands, and core documentation links.
- **`llms-full.txt`**: A comprehensive technical context file containing complete architectural specifications and API details for direct model ingestion.

### B. High-Intent GitHub Topics (`.github/topics.json`)
GitHub's internal ranking algorithm uses topics as primary filters. RepoKeel recommends and manages 5–10 high-value tags:
- Domain tags: `repository-management`, `developer-tools`
- Architecture tags: `cli`, `monorepo`, `library`
- Ecosystem tags: `github-actions`, `open-source`, `agent-skills`

### C. Structured Schema (JSON-LD)
Generates `schema.org/SoftwareSourceCode` metadata:
- Maps project name, description, license URL (SPDX), and programming language to structured web data.

---

## 3. CLI Commands

```bash
# Preview generated llms.txt and recommended GitHub Topics
repokeel geo

# Write llms.txt, llms-full.txt, and .github/topics.json to disk
repokeel geo --write
```
