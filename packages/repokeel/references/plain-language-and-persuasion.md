<!--
Author: Marcos de Castro · X/Twitter: @oMarcosdeCastro
License: MIT
-->

# Plain Language and Honest Persuasion

Help a reader decide whether to use the project and reach the first working
result. Use the reader's terms and the repository's evidence.

## Edit for Meaning

1. Read the opening and the quick start. State what the project does, who
   needs it, the prerequisites and what success looks like.
2. Check the facts against source files, runnable commands or named references.
   Keep conditions, attribution, units and uncertainty beside each claim.
3. Remove sentences that repeat a point or make an unsupported promise.
   Prefer a concrete example. Keep technical terms that carry precise meaning.
4. Read the revision against the original. Preserve code, commands, paths,
   identifiers, quotations and the strength of claims. Keep the author's tone
   where it serves the reader.
5. Run `repokeel readme check`, then read flagged passages in context. Treat
   length and reading ease as editing cues. Use your judgment about clarity.

## Give a developer a way to decide

Lead with the maintenance task the reader recognizes. Show one input, the finding or output it produces and the change that resolves it. Link directly to the example and the evidence. State the prerequisites where the reader chooses how to try it. A useful workflow table tells readers when to use each option and what it reads or writes.

An author who wants a bookmark invitation can place one after the example. Use the platform’s own Star button. Measure visits, clones and stars separately when evaluating a launch. These counts alone cannot tell you which readers adopted the tool or why they starred it. [GitHub stars](https://docs.github.com/en/get-started/exploring-projects-on-github/saving-repositories-with-stars) · [Stack Overflow Developer Survey, knowledge sources and trust](https://survey.stackoverflow.co/2026/knowledge/data)

## Examples

| Before | After | Check first |
|---|---|---|
| “A seamless solution for modern exports.” | “Export a report as CSV or JSON.” | Both formats work in the documented release |
| “The command may cache responses for ten minutes.” | “The command may keep responses in its cache for ten minutes.” | Uncertainty and duration match the source |
| “Click here to get started.” | “Install the CLI.” | The link opens installation instructions |
| “Get a result in seconds.” | “Run `bookmarks export`. The command writes `bookmarks.csv`.” | The command and file match the example |

Show prerequisites and costs before the steps that depend on them. Link any
benchmark to the version, setup and run that produced it. Use testimonials
and adoption claims only with verifiable sources and any required permission.

## Localize the README

- Start from the English `README.md`. Translate headings, visible link labels,
  image alt text, captions, table labels and diagram explanations as well as
  paragraphs. Use terms a reader in that locale recognizes.
- Keep command names, code identifiers and paths intact. Change a link target
  only when you have verified the localized destination. Check in-page links
  after translating headings.
- Match the source's claims, evidence and scope. Preserve uncertainty,
  conditions and quoted material. Review machine-assisted translation and
  disclose it when the project's policy or the intended audience requires it.
- Run `repokeel readme check --file README.pt-BR.md --lang pt-BR` for a Brazilian
  Portuguese README. Open the rendered page to check the switcher, labels and
  examples. Follow [the translation workflow](shareable-repo.md) to stamp, sync
  and check the edition after editing.

RepoKeel computes Flesch reading ease for English prose only, when it finds
at least 30 words. Treat word and sentence counts as estimates. Review quality
and translation fidelity by reading the actual passage.

[Digital.gov plain language guide](https://digital.gov/guides/plain-language/)
