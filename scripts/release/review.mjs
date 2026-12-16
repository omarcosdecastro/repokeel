// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { isReleaseBranch, requireState, noOverlap, slot, stable } from './state.mjs';

export function review({ previous, candidate, branch, number, hub }) {
  requireState(stable.test(previous) && stable.test(candidate), 'Expected stable versions.');
  if (previous === candidate) {
    requireState(!isReleaseBranch(branch), 'Release branch must change the version.');
    return;
  }
  requireState(branch === slot(previous), 'Prepare the release using the shared release slot.');
  const a = previous.slice(1).split('.').map(BigInt);
  const b = candidate.slice(1).split('.').map(BigInt);
  const i = a.findIndex((v, j) => v !== b[j]);
  requireState(b[i] > a[i], 'Version must increase.');
  noOverlap(hub.pulls(), number);
  requireState(hub.latest().tag_name === previous && !hub.tag(candidate), 'Resolve release drift before merge.');
}
