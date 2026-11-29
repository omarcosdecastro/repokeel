/**
 * @fileoverview RepoKeel One-Shot Task Readiness Scorer
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * @typedef {Object} TaskReadinessInput
 * @property {string} [outcome] - Desired outcome description
 * @property {string | { in?: string[], out?: string[] }} [scope] - Bounded scope definition
 * @property {string} [doneDefinition] - Clear definition of done
 * @property {string[] | number} [openChoices] - Open architectural or functional choices
 * @property {number} [seamsTouched=1] - Number of architectural seams / areas touched
 * @property {boolean} [hasExistingPattern=true] - Whether a similar pattern exists in the repo to copy
 * @property {string[] | number} [openJudgments] - Open unwritten product/taste judgment calls
 * @property {Object} [blastRadius] - High-impact / irreversible risk factors
 * @property {boolean} [blastRadius.touchesAuth=false]
 * @property {boolean} [blastRadius.touchesBilling=false]
 * @property {boolean} [blastRadius.touchesMigrations=false]
 * @property {boolean} [blastRadius.touchesProductionData=false]
 * @property {string[]} [runnableChecks=[]] - Automated test commands covering acceptance
 * @property {string[]} [uncoveredCriteria=[]] - Acceptance criteria lacking automated proof
 */

/**
 * Evaluates a task draft against the SuperPlane 3-axis One-Shot Readiness Rubric:
 * - Clarity (1-3): Outcome, scope, and definition of done decided.
 * - Complexity (1-3): Fits one run with no steering, based on seams and blast radius.
 * - Verifiability (1-3): Runnable automated checks cover acceptance criteria.
 *
 * The headline Confidence score is strictly derived from min(Clarity, Complexity, Verifiability).
 *
 * @param {TaskReadinessInput} task
 * @param {Object} [options={}]
 * @returns {Object}
 */
export function evaluateTaskReadiness(task = {}, options = {}) {
  const openChoicesCount = Array.isArray(task.openChoices)
    ? task.openChoices.length
    : (typeof task.openChoices === 'number' ? task.openChoices : 0);

  const openJudgmentsCount = Array.isArray(task.openJudgments)
    ? task.openJudgments.length
    : (typeof task.openJudgments === 'number' ? task.openJudgments : 0);

  const seamsTouched = typeof task.seamsTouched === 'number' ? task.seamsTouched : 1;
  const hasExistingPattern = task.hasExistingPattern !== false;

  const blastRadius = task.blastRadius || {};
  const hasHighBlastRadius = Boolean(
    blastRadius.touchesAuth ||
    blastRadius.touchesBilling ||
    blastRadius.touchesMigrations ||
    blastRadius.touchesProductionData
  );

  const runnableChecks = Array.isArray(task.runnableChecks) ? task.runnableChecks : [];
  const uncoveredCriteria = Array.isArray(task.uncoveredCriteria) ? task.uncoveredCriteria : [];

  // --- 1. Score Clarity (1-3) ---
  let clarityScore = 3;
  let claritySummary = 'Outcome, scope, and done are decided.';

  if (!task.outcome || task.outcome.trim() === '') {
    clarityScore = 1;
    claritySummary = 'The task does not state what should change.';
  } else if (openChoicesCount > 0 || !task.doneDefinition || !task.scope) {
    clarityScore = 2;
    claritySummary = 'Outcome is clear, but open choices or scope boundaries remain.';
  }

  // --- 2. Score Complexity (1-3) ---
  let complexityScore = 3;
  let complexitySummary = 'Fits one run with contained scope and established patterns.';

  if (hasHighBlastRadius || seamsTouched >= 4) {
    complexityScore = 1;
    complexitySummary = hasHighBlastRadius
      ? 'Touches high blast-radius areas (auth, billing, migrations, or data).'
      : 'Touches too many architectural seams for a single agent run.';
  } else if (seamsTouched >= 2 || openJudgmentsCount > 0 || !hasExistingPattern) {
    complexityScore = 2;
    complexitySummary = openJudgmentsCount > 0
      ? 'Fits one run, but requires steering on open judgment calls.'
      : 'Crosses architectural areas requiring disparate context.';
  }

  // --- 3. Score Verifiability (1-3) ---
  let verifiabilityScore = 3;
  let verifiabilitySummary = 'Available automated checks cover all acceptance criteria.';

  if (runnableChecks.length === 0) {
    verifiabilityScore = 1;
    verifiabilitySummary = 'No available automated checks verify a meaningful part of outcome.';
  } else if (uncoveredCriteria.length > 0) {
    verifiabilityScore = 2;
    verifiabilitySummary = 'Available checks verify only part of the acceptance criteria.';
  }

  // Weakest-link headline confidence
  const confidence = Math.min(clarityScore, complexityScore, verifiabilityScore);

  // Recommended elevation actions
  const recommendedActions = [];
  if (clarityScore < 3) {
    recommendedActions.push('Decide open choices and define explicit done criteria in the plan.');
  }
  if (complexityScore < 3) {
    if (hasHighBlastRadius) {
      recommendedActions.push('Put risky steps behind human approval and keep bounded work for the agent.');
    } else {
      recommendedActions.push('Narrow the task scope so the remaining work touches fewer seams in one run.');
    }
  }
  if (verifiabilityScore < 3) {
    recommendedActions.push('Add a failing automated test or runnable check command before implementation.');
  }

  return {
    clarity: {
      score: clarityScore,
      summary: claritySummary
    },
    complexity: {
      score: complexityScore,
      summary: complexitySummary
    },
    verifiability: {
      score: verifiabilityScore,
      summary: verifiabilitySummary
    },
    confidence,
    readyForPlan: clarityScore >= 2,
    readyForStart: confidence === 3,
    recommendedActions
  };
}
