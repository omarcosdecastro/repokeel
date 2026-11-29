/**
 * Monotonic Hop Circuit Breaker for Autonomous Agent Loops
 * Adapted from KKKKhazix/agent-autoloop (MIT, commit ad0384f)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */

export const MAX_AUTOLOOP_HOPS = 8;

/**
 * Enforces monotonic hop depth progression across agent runs.
 * Prevents emitted events from resetting or forging depth counter.
 * 
 * @param {number} currentHop Current cascade depth (non-negative integer)
 * @param {Array<object>} [emittedEvents=[]] Events emitted by an agent run
 * @returns {{ nextHop: number, events: Array<object & { hops: number }> }}
 */
export function trackHopProgression(currentHop, emittedEvents = []) {
  if (typeof currentHop !== 'number' || !Number.isSafeInteger(currentHop) || currentHop < 0) {
    throw new TypeError(`Invalid currentHop: must be a non-negative safe integer, got ${currentHop}`);
  }

  const nextHop = currentHop + 1;
  const events = (Array.isArray(emittedEvents) ? emittedEvents : []).map(event => {
    if (typeof event !== 'object' || event === null) return event;
    return {
      ...event,
      hops: nextHop // Enforce runtime progression; ignore any forged hops in payload
    };
  });

  return {
    nextHop,
    events
  };
}

/**
 * Evaluates whether an event cascade has exceeded the safe hop threshold.
 * If hops > MAX_AUTOLOOP_HOPS, trips the circuit breaker, halts automated routing,
 * and generates a structured attention blocker for the repository maintainer.
 * 
 * @param {number} hops Current event hop depth
 * @param {object} [context={}] Optional context info (source, type, id)
 * @returns {{ tripped: boolean, routed: boolean, hops: number, maxHops: number, blocker?: { title: string, description: string, options: string[] } }}
 */
export function evaluateCircuitBreaker(hops, context = {}) {
  const currentHops = typeof hops === 'number' && Number.isSafeInteger(hops) && hops >= 0 ? hops : 0;

  if (currentHops > MAX_AUTOLOOP_HOPS) {
    const sourceStr = context.source ? ` from source '${context.source}'` : '';
    const typeStr = context.type ? ` (type: ${context.type})` : '';
    return {
      tripped: true,
      routed: false,
      hops: currentHops,
      maxHops: MAX_AUTOLOOP_HOPS,
      blocker: {
        title: `Autonomous Loop Cascade Ceiling Exceeded (Hop ${currentHops}/${MAX_AUTOLOOP_HOPS})`,
        description: `An autonomous agent cascade${sourceStr}${typeStr} reached ${currentHops} hops, exceeding the hard safety ceiling of ${MAX_AUTOLOOP_HOPS} hops. Automated dispatch was halted to prevent infinite loops and token budget exhaustion.`,
        options: [
          'Acknowledge and reset hop count to 0',
          'Inspect event trace and discard pending cascade',
          'Adjust MAX_AUTOLOOP_HOPS threshold in repository governance'
        ]
      }
    };
  }

  return {
    tripped: false,
    routed: true,
    hops: currentHops,
    maxHops: MAX_AUTOLOOP_HOPS
  };
}
