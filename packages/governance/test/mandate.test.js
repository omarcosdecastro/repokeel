/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { evaluateAdmission, createMandate, ADMISSION_DEFAULTS } from '../src/mandate.js';

test('packages/governance/mandate: ADMISSION_DEFAULTS are frozen and match canonical rules', () => {
  assert.strictEqual(ADMISSION_DEFAULTS.listedUnaddressed, 'inferred');
  assert.strictEqual(ADMISSION_DEFAULTS.unlistedAddressed, 'ignore');
  assert.strictEqual(ADMISSION_DEFAULTS.unlistedUnaddressed, 'ignore');
  assert.ok(Object.isFrozen(ADMISSION_DEFAULTS));
});

test('packages/governance/mandate: evaluateAdmission for listed sender addressing agent is always explicit', () => {
  const trigger = {
    source: 'github',
    scope: 'issues',
    sender: 'alice',
    addressed: 'mention'
  };
  const policy = {
    allowedList: ['alice', 'bob'],
    acceptMode: 'observe'
  };

  const result = evaluateAdmission(trigger, policy);
  assert.strictEqual(result.strength, 'explicit');
  assert.strictEqual(result.admitted, true);
  assert.strictEqual(result.reason, 'listed_sender_addressed');
});

test('packages/governance/mandate: evaluateAdmission for listed sender unaddressed yields inferred candidate', () => {
  const trigger = {
    source: 'github',
    scope: 'issues',
    sender: 'alice',
    addressed: null
  };
  const policy = {
    allowedList: ['alice'],
    acceptMode: 'observe'
  };

  const result = evaluateAdmission(trigger, policy);
  assert.strictEqual(result.strength, 'inferred');
  assert.strictEqual(result.admitted, true);
  assert.strictEqual(result.reason, 'listed_sender_unaddressed');

  // When acceptMode is 'off', inferred candidates are not admitted
  const resultOff = evaluateAdmission(trigger, { ...policy, acceptMode: 'off' });
  assert.strictEqual(resultOff.strength, 'not_admitted');
  assert.strictEqual(resultOff.admitted, false);
});

test('packages/governance/mandate: evaluateAdmission for unlisted sender is ignored by default', () => {
  const trigger = {
    source: 'github',
    scope: 'comments',
    sender: 'stranger',
    addressed: 'mention'
  };
  const policy = {
    allowedList: ['alice'],
    acceptMode: 'auto'
  };

  const result = evaluateAdmission(trigger, policy);
  assert.strictEqual(result.strength, 'not_admitted');
  assert.strictEqual(result.admitted, false);
  assert.strictEqual(result.reason, 'unlisted_sender_ignored');
});

test('packages/governance/mandate: scope admission table override grants explicit to unlisted sender', () => {
  const trigger = {
    source: 'github',
    scope: 'issues',
    sender: 'community-user',
    addressed: 'mention'
  };
  const policy = {
    allowedList: ['maintainer'],
    admission: {
      issues: { unlistedAddressed: 'explicit' }
    }
  };

  const result = evaluateAdmission(trigger, policy);
  assert.strictEqual(result.strength, 'explicit');
  assert.strictEqual(result.admitted, true);
  assert.strictEqual(result.reason, 'scope_admission_granted_explicit');
});

test('packages/governance/mandate: bot admission logic requires botList membership', () => {
  const botTrigger = {
    source: 'github',
    scope: 'pull_requests',
    sender: 'dependabot[bot]',
    isBot: true,
    addressed: 'mention'
  };

  // Not on botList -> rejected
  const resRejected = evaluateAdmission(botTrigger, { botList: [] });
  assert.strictEqual(resRejected.strength, 'not_admitted');
  assert.strictEqual(resRejected.admitted, false);

  // On botList -> inferred candidate
  const resInferred = evaluateAdmission(botTrigger, {
    botList: ['dependabot[bot]'],
    acceptMode: 'auto'
  });
  assert.strictEqual(resInferred.strength, 'inferred');
  assert.strictEqual(resInferred.admitted, true);
  assert.strictEqual(resInferred.reason, 'allowed_bot_inferred_candidate');
});

test('packages/governance/mandate: createMandate generates immutable, frozen mandate object', () => {
  const mandate = createMandate({
    strength: 'explicit',
    policyVersion: '2.1.0',
    scope: 'packages/core/',
    actor: { id: 'alice', source: 'github' },
    matchedRules: ['security_patch_rule'],
    dryRun: false
  });

  assert.strictEqual(mandate.strength, 'explicit');
  assert.strictEqual(mandate.policyVersion, '2.1.0');
  assert.strictEqual(mandate.scope, 'packages/core/');
  assert.strictEqual(mandate.actor.id, 'alice');
  assert.deepStrictEqual(mandate.matchedRules, ['security_patch_rule']);
  assert.strictEqual(mandate.dryRun, false);

  // Immutability checks
  assert.ok(Object.isFrozen(mandate));
  assert.ok(Object.isFrozen(mandate.actor));
  assert.ok(Object.isFrozen(mandate.matchedRules));
  assert.throws(() => {
    mandate.scope = 'forbidden-scope';
  });
});
