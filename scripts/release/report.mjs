// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { repo } from './state.mjs';

export function releaseReport(result, githubActions) {
  const listingPending = result.marketplace === 'pending';
  const validationPending = result.validation === 'pending';
  const annotations = [];
  if (githubActions === 'true') {
    if (listingPending) annotations.push('::error::Marketplace listing pending. Confirm the Marketplace checkbox in the release editor, then verify with publish off.');
    if (validationPending) annotations.push('::error::Downstream validation pending. Check RepoKeel release coverage on main in omarcosdecastro/repokeel-codeql-validation. Wait for it to pass, then verify with publish off.');
  }
  const json = JSON.stringify(listingPending
    ? { ...result, editor: 'https://github.com/' + repo + '/releases/edit/' + result.tag }
    : result);
  return { json, annotations, exitCode: listingPending ? 3 : validationPending ? 4 : 0 };
}
