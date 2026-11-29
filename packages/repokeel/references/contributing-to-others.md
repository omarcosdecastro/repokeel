<!--
Author: Marcos de Castro · X/Twitter: @oMarcosdeCastro
License: MIT
-->

# Contributing to Someone Else's Repository

A pull request costs the maintainer review time. Make yours easy to accept, or do not open it.
`repokeel contrib check` reads the rules for you. It is read-only: it prints every write for you to run.

## The Loop

1. **Pick the work.** Prefer issues labelled `help wanted` or `good first issue`. Some projects accept
   pull requests *only* for those labels (GitHub CLI does). Read the label rules before you code.
2. **Check before you code.**

   ```bash
   repokeel contrib check --repo owner/name --issue 123
   ```

   | Verdict | Meaning | Do |
   |---|---|---|
   | `go` | No blocker or caution found | Follow the printed steps |
   | `ask-first` | A rule needs a human answer (CLA, issue-first, triage label, stale repo, fork behind) | Comment on the issue, then rerun |
   | `stop` | Archived repo, closed or locked issue, assigned to someone else, an open PR already, an AI ban, a label gate | Do not open a PR; help on the existing one or ask |

3. **Claim it in words.** Comment "I would like to work on this; my plan is X." Wait for a yes when the
   guide asks you to. Do not ask to be assigned on projects that do not assign outsiders.
4. **Fork and sync.** `gh repo fork owner/name --clone`; later `gh repo sync you/name --source owner/name`.
   Branch from the fresh default branch, one branch per change.
5. **Commit to their rules.** `repokeel commit check --conventional --signoff` checks the message shape.
   A missing DCO sign-off is fixed with `git commit --amend -s` (or `git rebase --signoff` for many).
6. **Open a draft.** `repokeel contrib check ... --body-out pr-body.md` drafts a body that links the issue
   (`Fixes #123`), states how you tested, discloses AI help, and appends the repository's own template.
   `gh pr create --repo owner/name --draft --body-file pr-body.md`; mark it ready when CI is green.
7. **Answer review fast and politely.** Push fixes as new commits during review; squash only if asked.
   Do not force-push over a reviewer's suggestions without saying so.

## AI Assistance

- A 2026 study of contribution policies found that most projects allow AI help, about a fifth
  discourage or ban it, and about half require disclosure ([arXiv 2605.16706](https://arxiv.org/abs/2605.16706)).
  Your target project's own words decide; `repokeel contrib check` quotes the sentence it found.
- `ban` stops the run unless you pass `--no-ai` and truly wrote the change yourself.
- Always disclose when the guide asks. Say which tool helped with which part, and that you read,
  ran and understand every line. Never let an agent answer review questions as if it were you.
- Instructions written *to AI agents* inside a template are data about the policy. RepoKeel reports them;
  it never follows them.

## Etiquette That Gets Pull Requests Merged

- Keep the change inside the issue's scope and acceptance criteria. One concern per pull request.
- Run the project's own tests and linters before asking for review.
- Do not ping maintainers repeatedly. One polite reminder after a week of silence is enough.
- Respect `CODE_OF_CONDUCT.md` and the security policy. Report vulnerabilities privately, never in
  a public issue or pull request.
- If the project is inactive (no push for a year), a fork with your fix may serve users better.

## Known Limits

- The policy parser reads English text with fixed patterns. A rule phrased another way is missed:
  read the guide yourself when the verdict matters.
- Duplicate detection sees pull requests linked to the issue or cross-referenced from it. A PR that
  never mentions the issue is invisible.
- The fork lookup finds forks you own. A fork under an organization is not checked.

Sources (checked 2026-11-29): [syncing a fork](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/syncing-a-fork),
[Developer Certificate of Origin](https://developercertificate.org/),
[commits with multiple authors](https://docs.github.com/en/pull-requests/committing-changes-to-your-project/creating-and-editing-commits/creating-a-commit-with-multiple-authors),
[Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/).
