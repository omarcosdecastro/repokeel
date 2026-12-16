// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { README_CREDIT_MODES } from '@repokeel/content';
import { STAGE_REQUIREMENTS } from '@repokeel/core';
import { PRESETS } from '@repokeel/presets';

const stages = Object.keys(STAGE_REQUIREMENTS);
const presets = Object.keys(PRESETS);
const limits = Array.from({ length: 10 }, (_, index) => String(index + 1));

function validChoice(parsed, key, choices) {
  const flag = '--' + key;
  const count = parsed.rawArgs?.filter(arg => arg === flag || arg.startsWith(flag + '=')).length ?? 0;
  if (count > 1) {
    console.error(`Specify ${flag} only once.`);
    return false;
  }
  const value = parsed.options[key];
  if (parsed.flags[key] || (value !== undefined && !choices.includes(value))) {
    console.error(`${flag} requires one of: ${choices.join(', ')}.`);
    return false;
  }
  return true;
}

function validCompactMode(parsed) {
  // The generic parser drops duplicate flags and treats an empty value as a positional.
  const args = parsed.rawArgs ?? [];
  const compact = args.filter(arg => /^--?compact/.test(arg));
  if (!compact.length) return true;
  const json = args.filter(arg => /^--?json(?:=|$)/.test(arg));
  if (parsed.command === 'audit' && compact.length === 1 && compact[0] === '--compact' &&
      json.length === 1 && json[0] === '--json' && parsed.flags.compact && parsed.flags.json &&
      !parsed.subcommand && !parsed.positionals.length &&
      Object.keys(parsed.flags).every(key => ['json', 'compact', 'strict'].includes(key)) &&
      Object.keys(parsed.options).every(key => ['path', 'stage', 'preset'].includes(key))) return true;

  console.error('Use --compact once, without a value, with audit --json and without --top.');
  return false;
}

function validAuditArgs(parsed) {
  const args = parsed.rawArgs ?? [];
  const switches = new Set(['--strict', '--json', '--compact']);
  const valuedSwitch = Object.keys(parsed.options).some(key => switches.has('--' + key));
  // Only the raw arguments retain repeated switches and single-dash spellings.
  const validNames = args.every(arg =>
    !arg.startsWith('-') || /^--(?:path|stage|preset|top)(?:=|$)/.test(arg) || switches.delete(arg)
  );
  if (!parsed.subcommand && !parsed.positionals.length && !valuedSwitch && validNames) return true;
  console.error('Use audit with --path, --stage, --preset, --top and single, valueless --strict, --json or --compact flags.');
  return false;
}

export function validProjectOptions(parsed) {
  return validCompactMode(parsed) && validChoice(parsed, 'stage', stages) && validChoice(parsed, 'preset', presets) &&
    (parsed.command !== 'audit' || (validChoice(parsed, 'top', limits) && validAuditArgs(parsed)));
}

export function validPlanOptions(parsed) {
  return validProjectOptions(parsed) &&
    validChoice(parsed, 'pqc-target', ['nginx', 'openssh']) &&
    validChoice(parsed, 'credit', README_CREDIT_MODES);
}

export function previewCommand(plan, parsed) {
  const target = parsed.options['pqc-target'];
  const stage = stages.includes(plan.stage) ? ' --stage ' + plan.stage : '';
  return 'repokeel apply --preset ' + plan.preset + stage + (target ? ' --pqc-target ' + target : '') + ' --preview';
}
