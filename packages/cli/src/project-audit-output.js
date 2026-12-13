// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { c } from './colors.js';

const rank = { error: 0, warning: 1, info: 2 };

export function compactAudit(report, limit) {
  // Score and strict mode use the complete audit. Keep ties in audit order.
  const findings = limit === undefined
    ? report.findings
    : [...report.findings].sort((a, b) => rank[a.severity] - rank[b.severity]).slice(0, limit);
  const layers = Object.fromEntries(Object.entries(report.layers).map(([id, layer]) => {
    const { findings, ...scores } = layer;
    return [id, { ...scores, totalFindings: findings.length }];
  }));
  const totalFindings = report.findings.length;
  return { ...report, layers, findings, totalFindings, omittedFindings: totalFindings - findings.length };
}

export function printAudit(scorecard, name) {
  const { findings, stage, pqc, totalFindings, omittedFindings } = scorecard;
  if (totalFindings !== undefined) {
    console.log(`${name} · ${stage} · ${scorecard.totalScore}/100 · PQC inventory: ${pqc.status} (static, ${pqc.coverage.partial ? 'partial' : 'bounded'} coverage)`);
    console.log(`Showing ${findings.length} of ${totalFindings} findings (${omittedFindings} omitted).`);
    for (const f of findings) {
      console.log(`[${f.severity.toUpperCase()}] ${f.title} (${f.evidencePath || f.layer})`);
      console.log(`  ${f.message}`);
      if (f.fixHint) console.log(`  Fix: ${f.fixHint}`);
    }
    return;
  }
  console.log(`\n${c.cyan}${c.bold}RepoKeel Repository Scorecard${c.reset} ${c.dim}[${name}]${c.reset}`);
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
  console.log(`Composite Health Score: ${scorecard.totalScore >= 80 ? c.green : scorecard.totalScore >= 50 ? c.yellow : c.red}${c.bold}${scorecard.totalScore}/100${c.reset} (Stage: ${stage.toUpperCase()})\n`);

  console.log(`PQC inventory: ${pqc.status} (static, ${pqc.coverage.partial ? 'partial' : 'bounded'} coverage)\n`);
  for (const layer of Object.values(scorecard.layers)) {
    const color = layer.score >= 80 ? c.green : layer.score >= 50 ? c.yellow : c.red;
    const bar = '█'.repeat(Math.round(layer.score / 10)) + '░'.repeat(10 - Math.round(layer.score / 10));
    console.log(`  ${layer.name.padEnd(20)} [${bar}] ${color}${layer.score.toString().padStart(3)}/100${c.reset}`);
  }

  console.log(`\n${c.bold}Audit Findings (${findings.length}):${c.reset}`);
  if (findings.length === 0) {
    console.log(`  ${c.green}✓ All 6 layers pass without any findings.${c.reset}`);
  } else {
    for (const f of findings) {
      const sevColor = f.severity === 'error' ? c.red : f.severity === 'warning' ? c.yellow : c.dim;
      const icon = f.severity === 'error' ? '✖' : f.severity === 'warning' ? '▲' : 'ℹ';
      console.log(`\n  ${sevColor}${icon} [${f.severity.toUpperCase()}] ${f.title}${c.reset} (${f.layer})`);
      console.log(`    ${f.message}`);
      if (f.fixHint) {
        console.log(`    ${c.cyan}Fix:${c.reset} ${f.fixHint}`);
      }
    }
  }
  console.log('');
}
