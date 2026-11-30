<!--
Author: Marcos de Castro · X/Twitter: @oMarcosdeCastro
License: MIT
-->

# Visual README Guide

Put the project name and one plain description near the top. Make the quick
start easy to find. Add a visual when it answers a question faster than prose.

| Reader question | Useful form |
|---|---|
| What will I see after setup? | A current screenshot showing the expected result |
| Which step follows a decision or error? | A small Mermaid flow and a nearby explanation of each branch |
| Which option fits my setup? | A table with named columns and comparable values |
| What does this link do? | A visible label, with an icon if it helps recognition |
| What do I need to do first? | A short list in order |

## Images and Icons

- For an informative screenshot, describe what the reader needs from it.
  For an export screenshot, use alt text such as “Export panel with CSV selected”.
- For decoration or information repeated beside the image, use empty alt text.
  Use this only when the surrounding text carries the meaning.
- For a badge or icon that is the entire link, name its action or destination.
  This example uses “Install guide” as the image's alt text. A visible label also works.

  ```markdown
  [![Install guide](https://example.org/images/download.svg)](https://example.org/install)
  ```

- Keep product names and supported status claims accurate in all alt labels.
  For example, name a CI link “Build workflow” when it opens a workflow history.
- Check both GitHub themes. Pair color or an icon with a label for any state the
  reader must distinguish. Use a `<picture>` element for theme-specific assets
  when one image cannot serve both themes. Use the same meaningful `alt` on its
  fallback `<img>`.

[W3C alt-text decision tree](https://www.w3.org/WAI/tutorials/images/decision-tree/) ·
[GitHub formatting syntax and theme images](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax)

## Diagrams

Show the smallest real relationship that matters. Use steps for a straight
procedure. Draw branches or shared inputs when seeing the relationships helps.
Confirm each arrow against the code or the documented interface.

For example, a CSV converter can put this explanation immediately before the
diagram. Valid input produces an SVG. An invalid row stops conversion and
reports its row number.

```mermaid
flowchart LR
  CSV[CSV file] --> Check{Rows valid?}
  Check -->|Yes| SVG[Write SVG]
  Check -->|No| Error[Report row number]
```

For a screenshot or SVG of a complex diagram, use brief alt text and a nearby
explanation or link that explains the full relationships. For Mermaid, include
the text even when the renderer supplies an accessible title. Open the rendered
README and check diagram syntax, labels and readability at a narrow width.

[GitHub Mermaid syntax](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams) ·
[W3C complex images](https://www.w3.org/WAI/tutorials/images/complex/)

## Tables

Use a table for data readers compare across rows or columns. Give each column a
short, meaningful heading and show units where values depend on them. Use words
such as “Supported” and “Unavailable” when a check mark or color alone could
hide the answer. Confirm what each value means when read with its column label.

Use a list for independent options. Split a large comparison by reader task
when visitors need to scroll sideways to match labels with values. In a GFM
cell, escape a literal pipe as `\|`, even inside inline code.

[W3C tables tutorial](https://www.w3.org/WAI/tutorials/tables/) ·
[GitHub Flavored Markdown table syntax](https://github.github.com/gfm/#tables-extension-)

## What To Verify

1. Run `repokeel readme check`. Inspect the lines it reports for missing or
   generic alt labels, image-only links, wide Markdown tables and Mermaid blocks
   without detected nearby prose.
2. Read the text with images hidden. Follow each link from its label. Read each
   diagram explanation as if the diagram were unavailable.
3. Open the rendered README in both themes and a narrow view. Inspect labels,
   contrast, tables, diagrams and the reading order. Try keyboard navigation.

The check inspects Markdown source. It can miss alternate syntax or a weak
explanation. Preview the README to verify rendering and review the meaning.

## RepoKeel Assets

`repokeel identity` can draft a hero, a proof strip from repository evidence,
and an architecture image from repository folders. Use the architecture image
when the folder relationships answer a reader question. Keep an ordinary text
description of the project on the page.

`repokeel identity social` prepares a separate link preview. Confirm that the
card and its claims match the repository before uploading it.
[Social preview instructions](github-settings.md)
