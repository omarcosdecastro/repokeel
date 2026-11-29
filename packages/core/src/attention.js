/**
 * @fileoverview RepoKeel Agent Attention Economy & Blocker Escalation
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Checks whether an agent ticket is currently waiting for human intervention.
 *
 * Implements the dsh-superagent waitsForPerson predicate:
 * Returns true if the latest assignment report is 'blocked' or 'failed',
 * and no subsequent human input has been delivered to unblock the worker.
 *
 * @param {Object} ticket
 * @param {Array<Object>} [ticket.assignments]
 * @param {Array<Object>} [ticket.inputs]
 * @returns {boolean}
 */
export function waitsForPerson(ticket) {
  if (!ticket || !Array.isArray(ticket.assignments) || ticket.assignments.length === 0) {
    return false;
  }

  const latest = ticket.assignments[ticket.assignments.length - 1];
  if (!latest || !latest.report) {
    return false;
  }

  const isBlockedOrFailed = ['blocked', 'failed'].includes(latest.report.state);
  if (!isBlockedOrFailed) {
    return false;
  }

  // If any human input arrived after the blocker report, human intervention has been received
  const reportTime = latest.report.at ? new Date(latest.report.at).getTime() : 0;
  const hasLaterHumanInput = Array.isArray(ticket.inputs) && ticket.inputs.some(input => {
    if (!input.human) return false;
    const inputTime = input.at ? new Date(input.at).getTime() : 0;
    return inputTime > reportTime;
  });

  return !hasLaterHumanInput;
}

/**
 * Formats a structured blocker question for human escalation.
 * Following the Attention Economy doctrine: asks one concrete question at a time
 * in structured form with concrete options, rather than burying decisions in rambling prose.
 *
 * @param {Object} attention
 * @param {string} attention.question - Single concrete decision question
 * @param {string[]} [attention.options] - Discrete mutually exclusive choices
 * @param {string} [attention.impact] - Consequence of decision on execution
 * @param {string} [attention.context] - Bounded file:line or component reference
 * @returns {string}
 */
export function formatAttentionBlocker(attention) {
  if (!attention || !attention.question) {
    return '';
  }

  const lines = [`[ATTENTION REQUIRED] ${attention.question}`];

  if (attention.context) {
    lines.push(`Context: ${attention.context}`);
  }

  if (attention.impact) {
    lines.push(`Impact: ${attention.impact}`);
  }

  if (Array.isArray(attention.options) && attention.options.length > 0) {
    lines.push('Options:');
    attention.options.forEach((opt, idx) => {
      lines.push(`  ${idx + 1}. ${opt}`);
    });
  }

  return lines.join('\n');
}

/**
 * Filters a collection of tickets to only those currently requiring human attention.
 * Keeps healthy running, waiting, and completed tickets invisible, ensuring zero attention pollution.
 *
 * @param {Array<Object>} tickets
 * @returns {Array<Object>}
 */
export function filterTicketsWaitingForPerson(tickets) {
  if (!Array.isArray(tickets)) {
    return [];
  }
  return tickets.filter(waitsForPerson);
}
