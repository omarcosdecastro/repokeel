/**
 * @fileoverview Pull Request Merge Risk & Door Reversibility Evaluator
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Implements Warp's 5-dimension weighted merge risk arithmetic rubric,
 * sensitive touch zone detection, and Matt Pocock's visual PR anatomy
 * with one-way vs two-way door danger analysis.
 */

/**
 * 5 Weighted Categories for PR Merge Risk
 */
export const CATEGORIES = [
  { id: 'impact', name: 'Impact', weight: 2.0, description: 'Blast radius, user exposure, and system criticality' },
  { id: 'verification', name: 'Verification', weight: 2.0, description: 'Confidence, test quality, and before/after proof' },
  { id: 'rollback', name: 'Rollback Cost', weight: 1.5, description: 'Reversibility and recovery difficulty (one-way vs two-way door)' },
  { id: 'errorDetection', name: 'Error Detection', weight: 1.0, description: 'Observability, alerting, and fast failure detection' },
  { id: 'alignment', name: 'Alignment', weight: 1.0, description: 'Team awareness, scope bounds, and expected behavior' }
];

export const WEIGHTS = {
  impact: 2.0,
  verification: 2.0,
  rollback: 1.5,
  errorDetection: 1.0,
  alignment: 1.0
};

export const TOTAL_WEIGHT = 7.5;

export const VERDICTS = {
  LOW: { value: 1, symbol: '✅', label: 'Low Risk' },
  MEDIUM: { value: 2, symbol: '👀', label: 'Needs Attention' },
  HIGH: { value: 3, symbol: '⚠️', label: 'High Risk' }
};

export const RISK_LEVELS = {
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high'
};

export const SENSITIVE_PATTERNS = [
  {
    category: 'auth',
    name: 'Authentication & Authorization',
    pattern: /(?:^|\/)(?:auth|session|token|oauth|jwt|login|permission|role|acl|iam|credential|password|auth0|supabase_auth)/i,
    reason: 'Authentication or authorization logic modification'
  },
  {
    category: 'payments',
    name: 'Billing & Payments',
    pattern: /(?:^|\/)(?:payment|stripe|billing|invoice|checkout|subscription|pricing|charge|receipt)/i,
    reason: 'Payment, billing, or subscription logic modification'
  },
  {
    category: 'secrets',
    name: 'Secrets & Keys',
    pattern: /(?:^|\/)(?:secret|private[_-]?key|\.env|vault|cert|\.pem$|\.key$)/i,
    reason: 'Sensitive environment variables or cryptographic keys'
  },
  {
    category: 'migrations',
    name: 'Database & Schemas',
    pattern: /(?:^|\/)(?:migration|migrate|schema|ddl|seed|flyway|alembic|prisma\/schema|\.sql$)/i,
    reason: 'Database schema, migration, or persistence definition'
  },
  {
    category: 'infra',
    name: 'Infrastructure & Workflows',
    pattern: /(?:^|\/)(?:docker|k8s|kubernetes|terraform|cloudformation|\.github\/workflows|helm|deploy|ansible|dockerfile)/i,
    reason: 'Deployment workflow or container infrastructure'
  },
  {
    category: 'dependencies',
    name: 'Core Dependencies',
    pattern: /(?:package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|Gemfile|pom\.xml|requirements\.txt|Cargo\.toml|go\.mod)$/i,
    reason: 'Manifest or lockfile dependency modification'
  }
];

/**
 * Normalizes input verdict to canonical descriptor.
 * @param {number|string|object} raw
 * @returns {{ value: number, symbol: string, label: string }}
 */
export function normalizeVerdict(raw) {
  if (raw && typeof raw === 'object' && raw.value) {
    return normalizeVerdict(raw.value);
  }
  const str = String(raw).trim().toLowerCase();
  if (str === '1' || str === 'low' || str === '✅' || str === 'ok') {
    return VERDICTS.LOW;
  }
  if (str === '3' || str === 'high' || str === '⚠️' || str === 'danger' || str === 'critical') {
    return VERDICTS.HIGH;
  }
  return VERDICTS.MEDIUM;
}

/**
 * Detects sensitive touch zones in changed files.
 * @param {string[]} changedFiles
 * @returns {Array<{ file: string, category: string, name: string, reason: string }>}
 */
export function detectSensitiveTouches(changedFiles = []) {
  if (!Array.isArray(changedFiles)) return [];
  const touches = [];

  for (const file of changedFiles) {
    const cleanPath = String(file || '').replace(/\\/g, '/');
    for (const rule of SENSITIVE_PATTERNS) {
      if (rule.pattern.test(cleanPath)) {
        touches.push({
          file: cleanPath,
          category: rule.category,
          name: rule.name,
          reason: rule.reason
        });
      }
    }
  }

  return touches;
}

/**
 * Computes composite merge risk score across 5 weighted dimensions.
 * @param {Record<string, number|string|object>} categoryVerdicts
 * @returns {{
 *   score: number,
 *   weightedSum: number,
 *   totalWeight: number,
 *   level: 'low'|'medium'|'high',
 *   symbol: string,
 *   label: string,
 *   breakdown: Array<{ id: string, name: string, weight: number, value: number, symbol: string, label: string, contribution: number }>
 * }}
 */
export function calculateMergeRisk(categoryVerdicts = {}) {
  let weightedSum = 0;
  const breakdown = [];

  for (const cat of CATEGORIES) {
    const rawVerdict = categoryVerdicts[cat.id];
    const verdict = normalizeVerdict(rawVerdict);
    const contribution = Number((verdict.value * cat.weight).toFixed(2));
    weightedSum += contribution;

    breakdown.push({
      id: cat.id,
      name: cat.name,
      weight: cat.weight,
      value: verdict.value,
      symbol: verdict.symbol,
      label: verdict.label,
      contribution
    });
  }

  const score = Number((weightedSum / TOTAL_WEIGHT).toFixed(2));

  let level = RISK_LEVELS.LOW;
  let symbol = VERDICTS.LOW.symbol;
  let label = 'Low Risk';

  if (score >= 2.25) {
    level = RISK_LEVELS.HIGH;
    symbol = VERDICTS.HIGH.symbol;
    label = 'High Risk';
  } else if (score >= 1.5) {
    level = RISK_LEVELS.MEDIUM;
    symbol = VERDICTS.MEDIUM.symbol;
    label = 'Medium Risk';
  }

  return {
    score,
    weightedSum: Number(weightedSum.toFixed(2)),
    totalWeight: TOTAL_WEIGHT,
    level,
    symbol,
    label,
    breakdown
  };
}

/**
 * Evaluates merge risk from git diff metadata, file paths, and heuristics.
 * @param {object} options
 * @param {string[]} [options.changedFiles]
 * @param {number} [options.additions]
 * @param {number} [options.deletions]
 * @param {boolean} [options.hasTests]
 * @param {boolean} [options.isOneWayDoor]
 * @param {Record<string, any>} [options.overrides]
 * @returns {object}
 */
export function evaluateMergeRiskFromDiff(options = {}) {
  const changedFiles = Array.isArray(options.changedFiles) ? options.changedFiles : [];
  const additions = typeof options.additions === 'number' ? options.additions : 0;
  const deletions = typeof options.deletions === 'number' ? options.deletions : 0;
  const totalLines = additions + deletions;

  const sensitiveTouches = detectSensitiveTouches(changedFiles);

  const hasTestFiles = options.hasTests !== undefined
    ? Boolean(options.hasTests)
    : changedFiles.some(f => /(?:test|spec|__tests__)/i.test(f));

  // Determine blast radius
  let blastRadius = 'Localized';
  if (changedFiles.length > 25 || totalLines > 1500) {
    blastRadius = 'Global';
  } else if (changedFiles.length > 10 || totalLines > 500) {
    blastRadius = 'Subsystem';
  } else if (changedFiles.length > 3 || totalLines > 100) {
    blastRadius = 'Contained';
  }

  // Determine door reversibility
  const hasMigrations = sensitiveTouches.some(t => t.category === 'migrations');
  const isOneWayDoor = options.isOneWayDoor !== undefined
    ? Boolean(options.isOneWayDoor)
    : hasMigrations;

  // Infer default category verdicts
  const inferredVerdicts = {};

  // 1. Impact: sensitive touches and blast radius
  if (sensitiveTouches.length > 0 || blastRadius === 'Global') {
    inferredVerdicts.impact = (sensitiveTouches.length >= 2 || blastRadius === 'Global') ? 3 : 2;
  } else if (blastRadius === 'Subsystem') {
    inferredVerdicts.impact = 2;
  } else {
    inferredVerdicts.impact = 1;
  }

  // 2. Verification: tests present
  if (hasTestFiles) {
    inferredVerdicts.verification = 1;
  } else if (changedFiles.length === 0) {
    inferredVerdicts.verification = 1;
  } else {
    inferredVerdicts.verification = (sensitiveTouches.length > 0 || blastRadius !== 'Localized') ? 3 : 2;
  }

  // 3. Rollback Cost: one-way vs two-way door
  if (isOneWayDoor) {
    inferredVerdicts.rollback = 3;
  } else if (sensitiveTouches.some(t => t.category === 'infra' || t.category === 'dependencies')) {
    inferredVerdicts.rollback = 2;
  } else {
    inferredVerdicts.rollback = 1;
  }

  // 4. Error Detection: observability / test coverage
  inferredVerdicts.errorDetection = hasTestFiles ? 1 : 2;

  // 5. Alignment: localized scope vs broad dispersion
  inferredVerdicts.alignment = (blastRadius === 'Global' || blastRadius === 'Subsystem') ? 2 : 1;

  // Apply overrides if provided
  if (options.overrides && typeof options.overrides === 'object') {
    for (const [key, val] of Object.entries(options.overrides)) {
      if (val !== undefined && val !== null) {
        inferredVerdicts[key] = val;
      }
    }
  }

  const riskResult = calculateMergeRisk(inferredVerdicts);

  return {
    ...riskResult,
    sensitiveTouches,
    isOneWayDoor,
    blastRadius,
    changedFilesCount: changedFiles.length,
    additions,
    deletions,
    totalLines
  };
}

/**
 * Formats a canonical PR body following Matt Pocock's visual anatomy
 * and Warp's merge danger evaluation rubric.
 * @param {object} options
 * @returns {string}
 */
export function formatPrBody(options = {}) {
  const summaryText = options.summary || 'Summary of changes.';
  const diagram = options.diagram || null;
  const evidenceTier = options.evidenceTier || 'A-Tier (Automated Test Execution)';
  const evidenceLog = options.evidenceLog || 'All automated unit and regression tests pass.';
  const diffEvaluation = evaluateMergeRiskFromDiff(options);

  const doorLabel = diffEvaluation.isOneWayDoor
    ? '🚪⚠️ One-Way Door (Irreversible / Migration / High Cost Rollback)'
    : '🚪✅ Two-Way Door (Easily Reversible / Contained)';

  const lines = [];

  // 1. Summary
  lines.push('## Summary');
  lines.push('');
  if (diagram) {
    lines.push('```text');
    lines.push(diagram.trim());
    lines.push('```');
    lines.push('');
  }
  lines.push(summaryText.trim());
  lines.push('');

  // 2. Evidence
  lines.push('## Evidence');
  lines.push('');
  lines.push(`### Evidence Grade: ${evidenceTier}`);
  lines.push('');
  if (options.evidenceBeforeAfter) {
    lines.push('| Before | After |');
    lines.push('| --- | --- |');
    lines.push(`| ${options.evidenceBeforeAfter.before} | ${options.evidenceBeforeAfter.after} |`);
    lines.push('');
  }
  if (evidenceLog) {
    if (evidenceLog.includes('\n') || evidenceLog.startsWith('✔') || evidenceLog.startsWith('PASS')) {
      lines.push('```text');
      lines.push(evidenceLog.trim());
      lines.push('```');
    } else {
      lines.push(evidenceLog.trim());
    }
    lines.push('');
  }

  // 3. Merge Danger
  lines.push('## Merge Danger');
  lines.push('');
  lines.push(`- **Reversibility**: ${doorLabel}`);
  lines.push(`- **Blast Radius**: **${diffEvaluation.blastRadius}** (${diffEvaluation.changedFilesCount} files changed, +${diffEvaluation.additions} -${diffEvaluation.deletions} lines)`);
  lines.push(`- **Composite Merge Risk**: ${diffEvaluation.symbol} **${diffEvaluation.label}** (Score: **${diffEvaluation.score}** / 3.00)`);
  lines.push('');

  if (diffEvaluation.sensitiveTouches.length > 0) {
    lines.push(`### Sensitive Touches (${diffEvaluation.sensitiveTouches.length})`);
    lines.push('');
    lines.push('| File | Category | Impact Reason |');
    lines.push('| --- | --- | --- |');
    for (const touch of diffEvaluation.sensitiveTouches) {
      lines.push(`| \`${touch.file}\` | **${touch.name}** | ${touch.reason} |`);
    }
    lines.push('');
  }

  lines.push('### Risk Dimension Breakdown');
  lines.push('');
  lines.push('| Dimension | Weight | Verdict | Contribution |');
  lines.push('| --- | ---: | --- | ---: |');
  for (const b of diffEvaluation.breakdown) {
    lines.push(`| ${b.name} | ${b.weight.toFixed(1)}x | ${b.symbol} ${b.label} | ${b.contribution.toFixed(2)} |`);
  }
  lines.push(`| **Total / Composite** | **${TOTAL_WEIGHT.toFixed(1)}x** | **${diffEvaluation.symbol} ${diffEvaluation.label}** | **${diffEvaluation.score.toFixed(2)} / 3.00** |`);
  lines.push('');

  return lines.join('\n');
}
