/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import path from 'node:path';
import { inlineMarkdownLinks } from '@repokeel/core';
import { workingStat } from './share-snapshots.js';

function resourcePath(target) {
  const [urlPath] = target.split(/[?#]/, 1);
  if (!urlPath || /^(?:\/|[a-z][a-z\d+.-]*:)/i.test(urlPath)) return null;
  let local;
  try { local = decodeURIComponent(urlPath); } catch { return null; }
  if (/[\\:\u0000-\u001f\u007f]/.test(local) || /\/(?:\.{1,2})?$/.test(local)) return null;
  const normalized = path.posix.normalize(local);
  return /^(?:references|scripts|assets)\/.+/.test(normalized) ? normalized : null;
}

export function skillResourceFindings(root, skill, text, selected) {
  const body = text.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/,
    frontMatter => frontMatter.replace(/[^\r\n]/g, ''));
  const findings = [];
  const skillDir = path.posix.dirname(skill);
  for (const { target, line } of inlineMarkdownLinks(body)) {
    const resource = resourcePath(target);
    if (!resource) continue;
    const rel = path.posix.join(skillDir, resource);
    const stat = workingStat(root, rel);
    if (stat?.isDirectory() || (stat?.isFile() && (!selected || selected.has(rel)))) continue;
    findings.push({
      id: 'SKILL_RESOURCE_UNAVAILABLE',
      layer: 'governance',
      severity: 'warning',
      title: 'Skill resource unavailable',
      message: 'The linked skill resource is unavailable as a bundled file.',
      fixHint: 'Include a regular file in the skill folder or update the link.',
      evidencePath: skill,
      line,
      autoFixable: false
    });
  }
  return findings;
}
