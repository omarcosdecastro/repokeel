/**
 * @fileoverview RepoKeel Agent Scope Admission Matrix & Immutable Mandates
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Default admission rules for unaddressed or unlisted repository events.
 * Matching dsh-superagent default semantics:
 * - Unaddressed messages from listed senders become inferred candidates.
 * - Addressed messages from unlisted senders are ignored unless explicit scope admission is configured.
 * - Unaddressed messages from unlisted senders are ignored.
 */
export const ADMISSION_DEFAULTS = Object.freeze({
  listedUnaddressed: 'inferred',
  unlistedAddressed: 'ignore',
  unlistedUnaddressed: 'ignore'
});

/**
 * Evaluates an incoming repository event against the admission matrix.
 *
 * @param {Object} trigger
 * @param {string} trigger.source - e.g. 'github'
 * @param {'issues' | 'pull_requests' | 'comments' | 'ci'} trigger.scope - Receiving scope
 * @param {string} trigger.sender - Author/sender handle or bot login
 * @param {boolean} [trigger.isBot=false] - Whether sender is recognized as a bot
 * @param {'mention' | 'direct' | null} [trigger.addressed=null] - Whether sender addressed the agent
 * @param {Object} [policy={}]
 * @param {string[]} [policy.allowedList=[]] - Allowed human maintainer logins
 * @param {string[]} [policy.botList=[]] - Allowed bot logins (e.g. ['dependabot[bot]'])
 * @param {'off' | 'observe' | 'auto'} [policy.acceptMode='observe'] - Proactive accept mode
 * @param {Record<string, Partial<typeof ADMISSION_DEFAULTS>>} [policy.admission={}] - Scope admission overrides
 * @returns {{ strength: 'explicit' | 'inferred' | 'not_admitted', admitted: boolean, reason: string }}
 */
export function evaluateAdmission(trigger, policy = {}) {
  const allowedList = new Set(policy.allowedList || []);
  const botList = new Set(policy.botList || []);
  const acceptMode = policy.acceptMode || 'observe';
  const scopeAdmission = {
    ...ADMISSION_DEFAULTS,
    ...(policy.admission && policy.admission[trigger.scope] ? policy.admission[trigger.scope] : {})
  };

  // Bot check: bots can produce inferred candidates at most, never explicit requests or stops
  if (trigger.isBot) {
    if (!botList.has(trigger.sender)) {
      return {
        strength: 'not_admitted',
        admitted: false,
        reason: 'bot_not_on_allowed_bot_list'
      };
    }
    if (acceptMode === 'off') {
      return {
        strength: 'not_admitted',
        admitted: false,
        reason: 'proactive_mode_off'
      };
    }
    return {
      strength: 'inferred',
      admitted: true,
      reason: 'allowed_bot_inferred_candidate'
    };
  }

  const isListed = allowedList.has(trigger.sender);

  if (isListed) {
    // A listed sender addressing the agent always makes an explicit request
    if (trigger.addressed === 'mention' || trigger.addressed === 'direct') {
      return {
        strength: 'explicit',
        admitted: true,
        reason: 'listed_sender_addressed'
      };
    }

    // Unaddressed message from listed sender
    const cellChoice = scopeAdmission.listedUnaddressed;
    if (cellChoice === 'ignore') {
      return {
        strength: 'not_admitted',
        admitted: false,
        reason: 'listed_sender_unaddressed_ignored'
      };
    }

    if (acceptMode === 'off') {
      return {
        strength: 'not_admitted',
        admitted: false,
        reason: 'proactive_mode_off'
      };
    }

    return {
      strength: 'inferred',
      admitted: true,
      reason: 'listed_sender_unaddressed'
    };
  }

  // Unlisted human sender
  if (trigger.addressed === 'mention' || trigger.addressed === 'direct') {
    const cellChoice = scopeAdmission.unlistedAddressed;
    if (cellChoice === 'explicit') {
      return {
        strength: 'explicit',
        admitted: true,
        reason: 'scope_admission_granted_explicit'
      };
    }
    if (cellChoice === 'inferred') {
      if (acceptMode === 'off') {
        return {
          strength: 'not_admitted',
          admitted: false,
          reason: 'proactive_mode_off'
        };
      }
      return {
        strength: 'inferred',
        admitted: true,
        reason: 'scope_admission_granted_inferred'
      };
    }
    return {
      strength: 'not_admitted',
      admitted: false,
      reason: 'unlisted_sender_ignored'
    };
  }

  // Unlisted sender, unaddressed
  const unaddressedChoice = scopeAdmission.unlistedUnaddressed;
  if (unaddressedChoice === 'inferred') {
    if (acceptMode === 'off') {
      return {
        strength: 'not_admitted',
        admitted: false,
        reason: 'proactive_mode_off'
      };
    }
    return {
      strength: 'inferred',
      admitted: true,
      reason: 'scope_admission_unlisted_unaddressed'
    };
  }

  return {
    strength: 'not_admitted',
    admitted: false,
    reason: 'unlisted_sender_unaddressed_ignored'
  };
}

/**
 * Creates an immutable, structurally frozen agent execution mandate.
 * Guarantees that agent workers operate within explicit boundaries and cannot self-expand scope.
 *
 * @param {Object} options
 * @param {'explicit' | 'inferred'} options.strength
 * @param {string} [options.policyVersion='1.0.0']
 * @param {string} options.scope - Bounded paths or subsystems (e.g. 'packages/core/', 'docs/')
 * @param {{ id: string, source: string }} options.actor
 * @param {string[]} [options.matchedRules=[]]
 * @param {boolean} [options.dryRun=false] - True when accepted under 'observe' mode
 * @returns {Readonly<Object>}
 */
export function createMandate(options) {
  if (!options || !options.strength || !options.scope || !options.actor) {
    throw new Error('Mandate creation requires strength, scope, and actor.');
  }

  return Object.freeze({
    strength: options.strength,
    policyVersion: options.policyVersion || '1.0.0',
    scope: options.scope,
    actor: Object.freeze({ ...options.actor }),
    matchedRules: Object.freeze([...(options.matchedRules || [])]),
    dryRun: Boolean(options.dryRun),
    createdAt: new Date().toISOString()
  });
}
