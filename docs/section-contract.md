<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# Canonical README Section Contract

A high-converting, honest repository homepage follows a predictable 12-section reading order. Omit sections that lack real data; never invent placeholder promises.

## Canonical Order

### 1. Identity Header
- Centered SVG hero (`assets/hero.svg`) + H1 project name + single-sentence blockquote tagline.
- Purpose: Instant visual orientation without rasterizing text into inaccessible images.

### 2. Proof Strip
- Compact SVG strip (`assets/proof-strip.svg`) or verified status shields.
- Rule: Only display signals backed by real repository files (e.g. CI workflow, test suite, license).

### 3. Why / Problem
- Maximum 3 concise bullet points.
- Answers: What concrete engineering friction does this solve? Why does this exist?

### 4. Quick Start
- At most 5 shell commands from zero to first working outcome.
- Executable, tested commands only.

### 5. What It Actually Does
- Concrete proof: real CLI output, code snippet with return value, or factual demonstration.
- No conceptual hand-waving or marketing hype.

### 6. Architecture Map
- Mermaid structural diagram or clean directory tree showing workspace packages and component boundaries.

### 7. Usage
- 2 to 3 core workflows demonstrating common daily developer interactions.

### 8. Configuration Table
- Markdown table detailing options, types, default values, and descriptions.

### 9. Status & Limitations
- Mandatory for credibility.
- Explicitly states what the project does NOT do, supported versions, and platform constraints.

### 10. Documentation Index
- Direct links to deep guides in `docs/`.
- The README is an entrypoint hub, not an exhaustive manual.

### 11. Contributing
- Concise summary pointing to `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md`.

### 12. Security, License & Maintainers
- License type with clickable link to `LICENSE`.
- Link to `SECURITY.md` for private vulnerability disclosures.
- Active maintainer credits.
