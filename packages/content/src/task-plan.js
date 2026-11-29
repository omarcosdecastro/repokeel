/**
 * @fileoverview RepoKeel Standardized One-Shot Task Plan & Build Spec Formatter
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * @typedef {Object} TaskPlanInput
 * @property {string} title - Outcome in 8 words or fewer
 * @property {string} goal - Untitled introductory paragraph stating goal
 * @property {string} problem - The problem being solved
 * @property {string} proposedOutcome - Concrete proposed outcome
 * @property {string[]} [constraints=[]] - Boundaries and constraints
 * @property {string} [diagram] - Optional Mermaid diagram markup
 * @property {string | { in?: string[], out?: string[] }} [scope] - Bounded scope
 * @property {string[] | string} [approach] - Step-by-step implementation approach
 * @property {string[] | string} [acceptance] - Automated test commands and acceptance criteria
 * @property {string[] | string} [risks] - Uncertainties, blast radius, or human review gates
 * @property {number} [clarity=3]
 * @property {number} [complexity=3]
 * @property {number} [verifiability=3]
 */

/**
 * Formats a build specification following SuperPlane's one-shot engineering standard.
 *
 * @param {TaskPlanInput} plan
 * @returns {string}
 */
export function formatTaskPlan(plan) {
  if (!plan || !plan.title || !plan.goal) {
    throw new Error('Task plan requires title and goal.');
  }

  const sections = [];

  // Title: # <outcome in 8 words or fewer>
  sections.push(`# ${plan.title.trim()}`);

  // Untitled goal paragraph
  sections.push(plan.goal.trim());

  // Spec summary: ## Problem
  sections.push('## Problem');
  sections.push(plan.problem ? plan.problem.trim() : 'Task problem is not specified.');

  // ## Proposed outcome
  sections.push('## Proposed outcome');
  sections.push(plan.proposedOutcome ? plan.proposedOutcome.trim() : 'Proposed outcome is not specified.');

  // ## Constraints
  sections.push('## Constraints');
  if (Array.isArray(plan.constraints) && plan.constraints.length > 0) {
    sections.push(plan.constraints.map(c => `- ${c}`).join('\n'));
  } else if (typeof plan.constraints === 'string' && plan.constraints.trim() !== '') {
    sections.push(plan.constraints.trim());
  } else {
    sections.push('None declared.');
  }

  // Optional ## Diagram
  if (plan.diagram && plan.diagram.trim() !== '') {
    sections.push('## Diagram');
    sections.push(plan.diagram.trim());
  }

  // Build spec: ## Scope
  sections.push('## Scope');
  if (typeof plan.scope === 'object' && plan.scope !== null) {
    const scopeParts = [];
    if (Array.isArray(plan.scope.in) && plan.scope.in.length > 0) {
      scopeParts.push('**In scope:**\n' + plan.scope.in.map(item => `- ${item}`).join('\n'));
    }
    if (Array.isArray(plan.scope.out) && plan.scope.out.length > 0) {
      scopeParts.push('**Out of scope:**\n' + plan.scope.out.map(item => `- ${item}`).join('\n'));
    }
    sections.push(scopeParts.join('\n\n') || 'Scope is not bounded.');
  } else if (typeof plan.scope === 'string' && plan.scope.trim() !== '') {
    sections.push(plan.scope.trim());
  } else {
    sections.push('Scope is not bounded.');
  }

  // ## Approach
  sections.push('## Approach');
  if (Array.isArray(plan.approach) && plan.approach.length > 0) {
    sections.push(plan.approach.map((step, idx) => `${idx + 1}. ${step}`).join('\n'));
  } else if (typeof plan.approach === 'string' && plan.approach.trim() !== '') {
    sections.push(plan.approach.trim());
  } else {
    sections.push('Implementation approach to be determined by implementer.');
  }

  // ## Acceptance
  sections.push('## Acceptance');
  if (Array.isArray(plan.acceptance) && plan.acceptance.length > 0) {
    sections.push(plan.acceptance.map(item => `- ${item}`).join('\n'));
  } else if (typeof plan.acceptance === 'string' && plan.acceptance.trim() !== '') {
    sections.push(plan.acceptance.trim());
  } else {
    sections.push('Automated tests must pass cleanly.');
  }

  // ## Risks (Required if any score < 3, or if explicitly provided)
  const clarity = typeof plan.clarity === 'number' ? plan.clarity : 3;
  const complexity = typeof plan.complexity === 'number' ? plan.complexity : 3;
  const verifiability = typeof plan.verifiability === 'number' ? plan.verifiability : 3;
  const hasSubScoreRisk = clarity < 3 || complexity < 3 || verifiability < 3;

  if (hasSubScoreRisk || plan.risks) {
    sections.push('## Risks');
    if (Array.isArray(plan.risks) && plan.risks.length > 0) {
      sections.push(plan.risks.map(r => `- ${r}`).join('\n'));
    } else if (typeof plan.risks === 'string' && plan.risks.trim() !== '') {
      sections.push(plan.risks.trim());
    } else {
      const risks = [];
      if (clarity < 3) risks.push('- Clarity is partial: open choices require operator steering.');
      if (complexity < 3) risks.push('- Complexity is elevated: task touches multiple seams or high blast radius.');
      if (verifiability < 3) risks.push('- Verifiability is partial: automated checks do not cover all criteria.');
      sections.push(risks.join('\n'));
    }
  }

  return sections.join('\n\n') + '\n';
}
