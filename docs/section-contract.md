<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# README section contract

RepoKeel uses the following reading order when a project has evidence for a section. A reader should be able to identify the project, try it, and find the source for a claim. Keep the project name, commands and result in Markdown so they remain searchable and available when images are hidden.

| Section | Reader's question | What belongs here |
| --- | --- | --- |
| Identity | What does this project do? | Project name, audience and one concrete action. |
| Proof strip | What can I verify? | License file, manifest version or link to a workflow run. A static image can say that tests exist. |
| Why | What problem does it solve? | Up to three examples of actual use. |
| Quick Start | Can I try it? | Up to five commands from a named starting directory. Give the prerequisite and an observable result. |
| What It Does | What does it produce? | A real input and output, a screenshot of the feature or a short code example. |
| Architecture | Where does the work happen? | A flow, table or directory tree tied to real files and symbols. |
| Usage | How do I repeat a task? | Common commands with their effects, especially writes. |
| Configuration | Which options matter? | Supported options, defaults and their effects. |
| Status & Limitations | What should I expect? | Supported runtimes, known limitations and the scope of verification. |
| Documentation | Where is the detail? | Descriptive links to the relevant guides. |
| Contributing | How can I help? | The project's contribution guide and code of conduct, when present. |
| Security, license and maintainers | Who receives a report? What can I reuse? | The actual reporting channel, license file and credited maintainers. |

## Choose a visual by its job

Use a screenshot for a visible result, a diagram for relationships, a table for comparable values and a numbered list for a sequence. Give an icon-only link a name that describes its destination. For a chart or diagram, put its conclusion, steps or data in nearby text. Decorative images that only repeat that text can have an empty `alt`. Label table columns and keep the units visible. Review both light and dark backgrounds when color carries information. [W3C image alternatives](https://www.w3.org/WAI/tutorials/images/) · [W3C tables](https://www.w3.org/WAI/tutorials/tables/) · [GitHub diagram formats](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams)

Use project-owned screenshots or assets with documented reuse rights. Inspect example data and visible account details before sharing an image. Put essential labels in translatable text. Keep paths, commands and example outputs consistent across languages. The [visual guide](../packages/repokeel/references/visual-readme-guide.md) covers image selection and Markdown examples.

## Edit for meaning

Start with the reader's task. Replace a promotional claim with an observed result or omit it. Preserve identifiers, numbers, exceptions and the difference between a supported action and a completed check. When the example uses a specific version, scope the claim to that version. The same discipline applies to commit subjects and pull request summaries. [Google developer documentation style highlights](https://developers.google.com/style/highlights) · [RepoKeel writing guide](../packages/repokeel/references/plain-language-and-persuasion.md)
