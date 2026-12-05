/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { readFileSync } from 'node:fs';

// The skill carries the shared table so the no-Node fallback can run from a standalone copy.
const policyFile = new URL('../../repokeel/scripts/pr-next-policy.json', import.meta.url);
let policy;

export function matchPrNextRule(facts) {
  policy ??= JSON.parse(readFileSync(policyFile, 'utf8'));
  const { domains, rules } = policy;
  const keys = facts.state === 'open' ? Object.keys(domains) : ['state'];
  if (!keys.every((key) => domains[key].includes(facts[key]))) {
    throw new Error('PR next policy received an invalid normalized fact');
  }
  const rule = rules.find(({ when }) => Object.entries(when).every(([name, value]) => facts[name] === value));
  if (!rule) throw new Error('PR next policy has no rule for the normalized facts');
  const { id, action, reason, guidance } = rule;
  return { id, action, reason, guidance };
}
