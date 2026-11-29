# RepoKeel Pre-Flight Publication Gate & Star Conversion Engine

Author: Marcos de Castro  
X/Twitter: @oMarcosdeCastro

> **License**: MIT  
> **Purpose**: Non-compensable release gate and star conversion audit for open-source repositories before public release.

---

## 1. Architectural Philosophy

Traditional linters check syntax or presence of files. RepoKeel's Pre-Flight Publication Gate checks **operational integrity**, **supply-chain safety**, and **developer adoption psychology**.

Before a repository is published or released on GitHub, it must pass through two independent evaluation layers:

1. **The 5 Universal Hard Gates (Non-Compensable)**: Absolute requirements that can never be averaged away by high scores in other areas.
2. **The Conversion Psychology Index (CPI / Star Magnet)**: High-impact developer experience signals that determine whether a developer stars and adopts the repository within the first 15–30 seconds.

---

## 2. The 5 Universal Hard Gates

Every repository evaluated by `repokeel preflight` must satisfy all 5 Hard Gates:

| Gate ID | Name | Detection Rule | Failure Impact |
| :--- | :--- | :--- | :--- |
| `HG_SECRETS` | **Zero Secrets & Credentials** | Scans for AWS keys, OpenAI keys, GitHub PATs, private keys, and unignored `.env` files. | Immediate BLOCKED verdict. Prevents disastrous credential leaks. |
| `HG_CLEAN_TREE` | **Clean Working Tree & Git Hygiene** | Scans for OS junk (`.DS_Store`, `Thumbs.db`), loose log dumps, and unignored `node_modules`. | Immediate BLOCKED verdict. Keeps git history clean. |
| `HG_LICENSE` | **License Integrity** | Verifies presence and parsability of an OSI-approved `LICENSE` file. | Immediate BLOCKED verdict. Code cannot be open-source without a license. |
| `HG_EVIDENCE_TRUTH` | **Factual Signals & Zero Orphan Badges** | Proves every badge in README has an active workflow, test suite, or registry entry. | Immediate BLOCKED verdict. Eliminates fake or misleading status claims. |
| `HG_LINK_INTEGRITY` | **Internal Link & Asset Integrity** | Verifies every relative Markdown link and image references a real file on disk. | Immediate BLOCKED verdict. Eliminates 404 dead-ends for users. |

---

## 3. Conversion Psychology Index (CPI)

Developers decide whether to star and adopt a repository within **15–30 seconds**. The CPI evaluates 5 key conversion drivers (0–100 score):

```text
┌─────────────────────────────────────────────────────────────┐
│               CONVERSION PSYCHOLOGY INDEX (CPI)             │
├──────────────────────┬─────────┬────────────────────────────┤
│ Dimension            │ Weight  │ Focus                      │
├──────────────────────┼─────────┼────────────────────────────┤
│ Above-The-Fold       │ 25 pts  │ SVG hero, 1 H1, crisp      │
│                      │         │ 1-line blockquote hook     │
│ Frictionless Value   │ 25 pts  │ Copy-paste Quick Start     │
│                      │         │ with <= 5 shell commands   │
│ Credibility Anchors  │ 20 pts  │ Architecture map + radical │
│                      │         │ transparency on Status     │
│ Social Proof & CTA   │ 15 pts  │ Tasteful star callout for  │
│                      │         │ happy users                │
│ Scannability & Flow  │ 15 pts  │ 200–1500 words, no empty   │
│                      │         │ TODOs or phantom promises  │
└──────────────────────┴─────────┴────────────────────────────┘
```

---

## 4. Publication Verdicts

`repokeel preflight` outputs one of three definitive operational verdicts:

1. **`APPROVED_FOR_PUBLISH`**:
   - All 5 Hard Gates passed.
   - All stage governance files present.
   - CPI score >= 75.
   - Repository is safe to `git push` or tag for public release.
2. **`BLOCKED`** (Exit Code 1):
   - At least one Hard Gate failed, or critical governance files are missing.
   - CLI lists the exact files and lines with fix commands (`repokeel apply`).
3. **`DEFERRED`**:
   - Repository passed local checks, but external release dependencies (e.g. CI execution or package registry release) remain uncorroborated.

---

## 5. CI / GitHub Actions Integration

To enforce publication readiness on Pull Requests or Release tags:

```yaml
name: Pre-Flight Release Gate

on:
  push:
    branches: [ main ]
  pull_request:
    branches: [ main ]

jobs:
  preflight:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm install -g @repokeel/cli
      - run: repokeel preflight --stage public
```
