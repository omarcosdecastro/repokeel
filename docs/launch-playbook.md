<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

# Introducing RepoKeel to your team

Use this example when a maintainer asks what RepoKeel would catch in their project.

> The Quick Start in our example says `npm run dev`, but the project defines only `start`. RepoKeel points to the line a new contributor would copy. Try the check on a checkout before you ask anyone to change the README.

The [example README](../examples/quick-start-drift/README.md#quick-start) and [package manifest](../examples/quick-start-drift/package.json) let a reader verify the claim on GitHub.

## Demonstrate one finding

From a RepoKeel checkout with Node.js 20 or later, run the following.

```sh
node bin/readme-check.mjs --path examples/quick-start-drift --json
```

The report includes this finding. Other JSON fields are omitted here.

```json
{
  "id": "README_MISSING_PACKAGE_SCRIPT",
  "severity": "warning",
  "evidencePath": "README.md"
}
```

The message identifies line 13. On a copy of the example, replace `npm run dev` with `npm run start`, then run the check again. Point the reader to the [first-run instructions](../README.md#quick-start) if they want to try their own repository.

## Choose the next step

| Audience | Show them |
| --- | --- |
| A maintainer preparing a public release | [How to check project files before pushing](using-repokeel.md#check-files-before-a-public-push) |
| A team that reviews changes through pull requests | [A read-only audit they can add to GitHub Actions](github-audit.md) |
| A developer working with a coding agent | [Example requests for an audit, preview or draft PR](using-repokeel.md) |

For a different project, `repokeel launch` previews a launch checklist and draft announcements. Review the audience, the current community rules and each claim before sharing a draft.

## Understand the response

Ask first-time readers what they expected the command to do and what actually happened. A missing prerequisite or an unexpected warning gives the maintainer a concrete problem to fix.

If you track stars or clones, record the revision and observation period. One person can bookmark a project without installing it or use it without a star. GitHub makes recent traffic available to people with push access. [Saving repositories with stars](https://docs.github.com/en/get-started/exploring-projects-on-github/saving-repositories-with-stars) · [Repository traffic](https://docs.github.com/en/repositories/viewing-activity-and-data-for-your-repository/viewing-traffic-to-a-repository)
