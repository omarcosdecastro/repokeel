/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAgentReceipt,
  formatAgentReceipt,
  extractFinalConclusion
} from '../src/agent-receipt.js';

test('parseAgentReceipt extracts complete receipt structure', () => {
  const message = `
Investigation complete. All tests are passing.

\`\`\`agent-autoloop
{
  "ask": [
    {
      "key": "deploy_target",
      "title": "Select deployment environment",
      "text": "Staging passed all checks.",
      "options": ["production", "canary"]
    }
  ],
  "notice": [
    {
      "title": "Build succeeded",
      "text": "Artifacts published to registry."
    }
  ],
  "resolve": [
    { "card": 42, "reason": "Fixed in commit 1234abc" }
  ],
  "later": [
    { "key": "health_check", "at": "2026-11-05T10:00:00Z" }
  ],
  "events": [
    { "id": "ev-1", "type": "deploy.done", "hops": 0 }
  ]
}
\`\`\`
  `;

  const parsed = parseAgentReceipt(message);
  assert.equal(parsed.hasReceipt, true);
  assert.ok(parsed.receipt);
  assert.equal(parsed.receipt.ask?.length, 1);
  assert.equal(parsed.receipt.ask?.[0].key, 'deploy_target');
  assert.equal(parsed.receipt.notice?.length, 1);
  assert.equal(parsed.receipt.resolve?.length, 1);
  assert.equal(parsed.receipt.later?.length, 1);
  assert.equal(parsed.receipt.events?.length, 1);
});

test('parseAgentReceipt handles messages without receipts', () => {
  const message = 'Just a regular conclusion without an agent-autoloop block.';
  const parsed = parseAgentReceipt(message);
  assert.equal(parsed.hasReceipt, false);
  assert.equal(parsed.receipt, null);
});

test('parseAgentReceipt flags malformed JSON', () => {
  const message = `
Done.
\`\`\`agent-autoloop
{ not json }
\`\`\`
  `;
  const parsed = parseAgentReceipt(message);
  assert.equal(parsed.hasReceipt, true);
  assert.equal(parsed.receipt, null);
  assert.ok(parsed.error?.includes('Malformed receipt JSON'));
});

test('formatAgentReceipt produces valid code block', () => {
  const receipt = {
    ask: [{ key: 'q1', title: 'Continue?', options: ['Yes', 'No'] }],
    resolve: [{ card: 10, reason: 'Done' }]
  };

  const formatted = formatAgentReceipt(receipt);
  assert.ok(formatted.startsWith('```agent-autoloop\n'));
  assert.ok(formatted.endsWith('\n```'));

  const reparsed = parseAgentReceipt(formatted);
  assert.equal(reparsed.hasReceipt, true);
  assert.equal(reparsed.receipt?.ask?.length, 1);
  assert.equal(reparsed.receipt?.resolve?.length, 1);
});

test('extractFinalConclusion extracts first non-empty line without receipt', () => {
  const message = `
# Round Complete: All 5 checks verified.

Details of the run...

\`\`\`agent-autoloop
{
  "notice": [{ "title": "Done", "text": "All clear." }]
}
\`\`\`
  `;

  const conclusion = extractFinalConclusion(message);
  assert.equal(conclusion, 'Round Complete: All 5 checks verified.');
});
