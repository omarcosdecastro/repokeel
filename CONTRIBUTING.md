<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# Contributing to RepoKeel

Thank you for your interest in improving RepoKeel (Repository Operating System).

## Code of Conduct
All contributors and participants agree to abide by our [Code of Conduct](CODE_OF_CONDUCT.md).

## Local Development Workflow
1. Fork and clone the repository.
2. Ensure you have Node.js >= 20 and pnpm installed.
3. Install dependencies:
   ```bash
   pnpm install
   ```
4. Run the unit test suite:
   ```bash
   pnpm test
   ```
5. Run the RepoKeel self-audit:
   ```bash
   node ./packages/cli/bin/repokeel.js audit
   ```
6. Submit a pull request adhering to Conventional Commits.

## Maintainers

Use the [release procedure](docs/releasing.md) to prepare one version at a time. Publish only after the release PR merges and the checks on `main` pass.
