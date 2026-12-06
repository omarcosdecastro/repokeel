// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { README_CREDIT_MODES } from '@repokeel/content';

export function validPlanOptions(parsed) {
  const target = parsed.options['pqc-target'];
  if (parsed.flags['pqc-target'] || (target !== undefined && !['nginx', 'openssh'].includes(target)) ||
      parsed.rawArgs?.filter(arg => arg === '--pqc-target' || arg.startsWith('--pqc-target=')).length > 1) {
    console.error('--pqc-target requires one choice, nginx or openssh.');
    return false;
  }
  const count = parsed.rawArgs?.filter(arg => arg === '--credit' || arg.startsWith('--credit=')).length ?? 0;
  if (count > 1) {
    console.error('Specify --credit only once.');
    return false;
  }
  const credit = parsed.options.credit;
  if (parsed.flags.credit || (credit !== undefined && !README_CREDIT_MODES.includes(credit))) {
    console.error(`--credit requires one of: ${README_CREDIT_MODES.join(', ')}.`);
    return false;
  }
  return true;
}

export function previewCommand(plan, parsed) {
  const target = parsed.options['pqc-target'];
  const stage = ['seed', 'public', 'community', 'governed'].includes(plan.stage) ? ' --stage ' + plan.stage : '';
  return 'repokeel apply --preset ' + plan.preset + stage + (target ? ' --pqc-target ' + target : '') + ' --preview';
}
