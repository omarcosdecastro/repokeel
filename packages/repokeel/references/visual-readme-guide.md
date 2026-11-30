<!--
Author: Marcos de Castro · X/Twitter: @oMarcosdeCastro
License: MIT
-->

# Visual README Guide

A visual earns its place when it shows something faster than words: what the tool looks like, how
data flows, or which option to pick. Decoration that states facts the code cannot back is a lie.

## The First Screen

Readers decide in seconds. Above the fold, in this order:

1. The name, and one plain sentence: what it does and for whom.
2. One real visual: a screenshot, a short demo GIF, or a diagram of the main flow.
3. A quick start of at most 5 commands to the first success.
4. At most 8 badges, each backed by a real workflow, registry or license.

`repokeel readme check` flags a first screen without a sentence, badge walls, and images without alt text.

## Which Visual for Which Job

| Job | Use | How on GitHub |
|---|---|---|
| Show the product | Screenshot or GIF under 2 MB (prefer a short MP4 for long demos) | `<img src="docs/screenshot.png" alt="Dashboard showing three charts">` |
| Explain a flow or architecture | Mermaid diagram, rendered by GitHub | a fenced `mermaid` block |
| Compare options or list commands | Table, at most 6 columns | Markdown table |
| Warn or highlight | Alerts: `NOTE`, `TIP`, `IMPORTANT`, `WARNING`, `CAUTION` | `> [!WARNING]` |
| Hide long detail | Collapsed section | `<details><summary>Full config</summary>...</details>` |
| Light and dark theme | `<picture>` with a dark source | see below |
| Link previews on social media | Social preview card, 1280x640 PNG under 1 MB | `repokeel identity social`, then upload in Settings |

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/hero-dark.svg">
  <img alt="tool turns CSV files into charts" src="docs/hero-light.svg">
</picture>
```

```mermaid
flowchart LR
  A[CSV file] --> B[parse] --> C[chart] --> D[PNG or SVG]
```

## Alt Text

- Describe what the image shows, in one short phrase: "Settings page with the export button
  highlighted", not "screenshot".
- Decorative images get `alt=""` and `role="presentation"` so screen readers skip them.
- A diagram's alt text names the flow; the text next to it explains it for everyone.
- Use the [W3C alt-text decision tree](https://www.w3.org/WAI/tutorials/images/decision-tree/) when unsure.

## Icons and Color

- Use icons only beside a text label; an icon alone is a puzzle. Keep one icon set and one size.
- Emoji in headings break anchor links in some renderers and read badly aloud; use few or none.
- Check contrast in both themes. Never put meaning in color alone.

## What RepoKeel Generates

- `repokeel identity`: `hero.svg` (name and tagline), `proof-strip.svg` only from proven facts (license,
  version, CI, tests), and `architecture.svg` only from real top-level folders. `--extras` adds a
  decorative illustration that states no facts.
- `repokeel identity social`: `assets/social-preview.svg` and, when a rasterizer exists
  (`rsvg-convert`, `magick`, `inkscape`, a headless Chromium browser with a throwaway profile, or
  `sips` on macOS), a PNG checked for 2:1 and under 1 MB. A tool whose PNG fails the check is skipped.
  Upload: by hand, or `--upload-snippet` after the push ([github-settings.md](github-settings.md)). GitHub has no API for the
  upload: Settings > General > Social preview > Edit.
- Generated SVGs are starting points. Replace the architecture boxes with the real flow, and add a
  real screenshot: nothing beats showing the thing.

Sources (checked 2026-11-29): [GitHub formatting syntax, alerts and theme images](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax),
[creating diagrams](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams),
[collapsed sections](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/organizing-information-with-collapsed-sections),
[social media preview](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview).
