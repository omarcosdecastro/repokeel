/**
 * Literal block mappings used by GitHub Actions. Ignore opaque subtrees such as scripts and
 * inputs. Other representations of a reviewed binding produce an incomplete receipt.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { actionPinKind } from './supply-chain.js';
import { ReviewGap } from './review-git.js';

const unsupported = () => { throw new ReviewGap('unsupported_yaml'); };

function child(parent, key) {
  if (['workflow', 'job'].includes(parent) && key === 'permissions') return 'permissions';
  if (parent === 'workflow' && key === 'jobs') return 'jobs';
  if (parent === 'action' && key === 'runs') return 'runs';
  if (parent === 'jobs') return 'job';
  if ((parent === 'job' || parent === 'runs') && key === 'steps') return 'steps';
  if ((parent === 'job' || parent === 'step') && key === 'uses') return 'uses';
  return 'ignore';
}

function scalar(raw) {
  // Tracked values are single, literal tokens. Escaped, folded and indirect values require a YAML engine.
  const m = /^(?:"([^"\\]*)"|'([^']*)'|([^\s"'!&*|>{}\[\],]+))(?:\s+#.*)?$/.exec(raw);
  if (!m) unsupported();
  return m[1] ?? m[2] ?? m[3];
}

export function inspectBindings(source, workflow, record) {
  const stack = [{ rank: -1, kind: workflow ? 'workflow' : 'action', keys: new Set() }];
  let seen = false;
  let documentStarted = false;
  let ended = false;
  for (const line of source.replace(/^\uFEFF/, '').split(/\r\n|[\r\n]/)) {
    let body = line.trim();
    if (!body || body.startsWith('#')) continue;
    if (ended) unsupported();
    const indent = line.length - line.trimStart().length;
    if (indent === 0 && /^---(?:\s+#.*)?$/.test(body)) {
      if (seen || documentStarted) unsupported();
      documentStarted = true;
      continue;
    }
    if (indent === 0 && /^\.\.\.(?:\s+#.*)?$/.test(body)) { ended = true; continue; }
    seen = true;
    const dash = /^-(?:\s+|$)/.exec(body);
    let rank = indent * 2 + (dash ? 1 : 0);
    while (stack.at(-1).rank >= rank) stack.pop();
    let parent = stack.at(-1);
    if (parent.kind === 'ignore') continue;
    if (parent.kind === 'literal' || !/^ *$/.test(line.slice(0, indent))) unsupported();
    if (parent.kind === 'permission-value') {
      if (dash) unsupported();
      if (/^(?:["']?[\w-]+["']?):(?:\s|$)/.test(body) || /^\{.*\}(?:\s+#.*)?$/.test(body)) {
        parent.kind = 'ignore';
      } else {
        if (scalar(body) === 'write-all') record(parent.rule, parent.subject);
        parent.kind = 'literal';
      }
      continue;
    }
    if (dash) {
      if (parent.kind !== 'steps') unsupported();
      parent = { rank, kind: 'step', keys: new Set() };
      stack.push(parent);
      body = body.slice(dash[0].length);
      if (!body || body.startsWith('#')) continue;
      rank = (indent + dash[0].length) * 2;
    } else if (parent.kind === 'steps') unsupported();

    const entry = /^(?:"([^"\\]+)"|'([^']+)'|([\w.<>-]+)):(?:\s+(.*)|$)/.exec(body);
    if (!entry) unsupported();
    const key = (entry[1] ?? entry[2] ?? entry[3]).toLowerCase();
    if (key === '<<') unsupported();
    const kind = child(parent.kind, key);
    const raw = (entry[4] ?? '').trim();
    const empty = !raw || raw.startsWith('#');
    let next = kind;
    const rule = parent.kind === 'job' ? 'JOB_WRITE_ALL' : 'WORKFLOW_WRITE_ALL';
    const subject = parent.subject ?? 'write-all';
    if (kind !== 'ignore') {
      if (parent.keys.has(key)) unsupported();
      parent.keys.add(key);
    }
    if (kind === 'permissions') {
      if (empty) next = 'permission-value';
      else if (/^\{.*\}(?:\s+#.*)?$/.test(raw)) next = 'ignore';
      else {
        if (scalar(raw) === 'write-all') record(rule, subject);
        next = 'literal';
      }
    } else if (kind === 'uses') {
      const ref = scalar(raw);
      if (!ref || /\s|\$\{\{/.test(ref)) unsupported();
      if (!ref.startsWith('./') && !/^docker:\/\/[^/]/.test(ref) && !/^[\w.-]+\/[\w.-]+(?:[\/@]|$)/.test(ref)) unsupported();
      const pin = actionPinKind(ref);
      if (pin.startsWith('mutable-')) record('SC_ACTION_UNPINNED', ref);
      next = 'literal';
    } else if (kind !== 'ignore' && !empty) {
      const emptyCollection = kind === 'steps' ? /^\[\s*\](?:\s+#.*)?$/ : /^\{\s*\}(?:\s+#.*)?$/;
      if (!emptyCollection.test(raw)) unsupported();
      next = 'literal';
    }
    stack.push({ rank, kind: next, keys: new Set(), rule, subject: kind === 'job' ? key : subject });
  }
  if (!seen) unsupported();
}
