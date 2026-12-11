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

export function validProjectOptions(parsed) {
  return validChoice(parsed, 'stage', stages) && validChoice(parsed, 'preset', presets) &&
    (parsed.command !== 'audit' || validChoice(parsed, 'top', limits));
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
