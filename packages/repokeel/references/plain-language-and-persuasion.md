<!--
Author: Marcos de Castro · X/Twitter: @oMarcosdeCastro
License: MIT
-->

# Plain Language and Honest Persuasion

Most visitors skim a README for under a minute, many in a second language. Write so a tired
beginner can act on it. Persuade with clarity and proof, never with pressure.

## Plain-Language Rules

1. Lead with the answer: what it does, for whom, in one sentence.
2. One idea per sentence; aim for 20 words or fewer. `repokeel readme check` warns above an average of 25.
3. Active voice, and say who does what: "Run `make`", not "The build may be run".
4. Use the reader's words. Define a new term once, then reuse the same word.
5. Short paragraphs (under 120 words), headings that say what the section answers.
6. Concrete over abstract: a command, a number, an example output.
7. Cut filler: "simply", "just", "easily", "powerful", "seamless", "blazing fast" without a benchmark.

Readability scores are hints, not goals. RepoKeel reports Flesch reading ease only for English text of
30 words or more; long technical names lower it without hurting clarity.

## How People Read a README

- They scan headings and the first words of lines (the F-pattern). Put key words first.
- They copy the first code block they see. Make it the install command, and make it work.
- They judge trust from small signals: a recent commit, a real screenshot, a license, a changelog.
- They leave at the first confusing step. Every quick-start step must work on a clean machine.

## Ethical Persuasion

Use what helps a reader decide well:

| Principle | Honest use | Never |
|---|---|---|
| Clarity | Say exactly what it does and does not do | Vague promises ("revolutionary") |
| Proof | A benchmark with its command, a real user quote with a link | Invented numbers, adopters or testimonials |
| Low friction | Copy-paste quick start, sensible defaults | Hiding required sign-ups or costs |
| Social proof | Real stars, downloads or adopters the reader can verify | Bought stars, fake counters |
| Scarcity and urgency | None needed for open source | "Only today", countdowns |
| Reciprocity | Free docs, examples, templates | Guilt prompts for stars |

The reader should be able to check every claim. RepoKeel's Never-Rule 1 makes this a hard rule.

## Write for a Wider Audience

- Add a translated README (`README.pt-BR.md`, and so on) next to the English one, behind a language
  switcher; mark machine translation as such.
- Avoid idioms and culture-bound jokes; they do not translate.
- State prerequisites (OS, runtime version) before the first command.
- Show expected output after each important command so readers know it worked.

Sources (checked 2026-11-29): [digital.gov plain language guide](https://digital.gov/guides/plain-language/),
[community profiles](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/about-community-profiles-for-public-repositories).
