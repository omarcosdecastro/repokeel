/**
 * @fileoverview Read-only RepoKeel GitHub Actions integration
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

const defaultRef = '19c89d9cf222983f5a659a603594631033d68240';

export function getRepoKeelAuditWorkflow({ mode = 'report', stage = 'public', schedule = 'weekly', ref = defaultRef } = {}) {
  if (!['report', 'enforce'].includes(mode)) throw new Error('--mode must be report or enforce.');
  if (!['seed', 'public', 'community', 'governed'].includes(stage)) throw new Error('--stage must be seed, public, community or governed.');
  if (!['weekly', 'daily', 'off'].includes(schedule)) throw new Error('--schedule must be weekly, daily or off.');
  if (typeof ref !== 'string' || ref.length !== 40 || !/^[0-9a-f]{40}$/i.test(ref)) {
    throw new Error('--ref must be a full 40-character hexadecimal commit SHA.');
  }
  const scheduleYaml = schedule === 'off' ? '' : `  schedule:\n    - cron: '17 4 * * ${schedule === 'weekly' ? '1' : '*'}'\n`;
  return `# RepoKeel by Marcos de Castro — https://github.com/omarcosdecastro/repokeel
name: RepoKeel Health Audit

on:
  pull_request:
  workflow_dispatch:
${scheduleYaml}
permissions:
  contents: read

concurrency:
  group: repokeel-audit-\${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: true

jobs:
  audit:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 5000
          persist-credentials: false
      - name: Audit repository
        uses: omarcosdecastro/repokeel@${ref}
        with:
          mode: ${mode}
          stage: ${stage}
`;
}
