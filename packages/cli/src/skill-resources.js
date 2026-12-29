/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import path from 'node:path';
import { inlineMarkdownLinks } from '@repokeel/core';
import { MAX_BYTES, workingStat, workingText } from './share-snapshots.js';

// Each skill gets its own limits, even when several skills share one checkout.
const MAX_REFERENCES = 128;
const MAX_REFERENCE_BYTES = 4 * MAX_BYTES;
const MAX_LINKS = 4096;
const MAX_NESTED_WARNINGS = 8;

function linkCounts() {
  return { referenceDocumentsRead: 0, linksChecked: 0, unavailable: 0, incomplete: 0 };
}

export function skillResourceCounts() {
  return {
    observed: false, skillsSelected: 0, ...linkCounts(),
    byStatus: { complete: 0, 'no-links': 0, unavailable: 0, incomplete: 0 }
  };
}

export function skillResourceStatus(counts) {
  if (!counts.observed) return 'unobserved';
  if (counts.incomplete) return 'incomplete';
  if (counts.unavailable) return 'unavailable';
  if (!counts.skillsSelected) return 'no-skills';
  return counts.linksChecked ? 'complete' : 'no-links';
}

function resourcePath(dir, target) {
  const [urlPath] = target.split(/[?#]/, 1);
  if (!urlPath) return null;
  let local;
  try { local = decodeURIComponent(urlPath); } catch { return null; }
  if (/^\/|[\\:\u0000-\u001f\u007f]/.test(local) || /(?:^|\/)(?:\.{1,2})?$/.test(local)) return null;
  // Resolve against the linking document, keeping the skill root as the boundary.
  const normalized = path.posix.join(dir, local);
  return /^(?:references|scripts|assets)\/.+/.test(normalized) ? normalized : null;
}

function markdownBody(text) {
  return text.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/,
    frontMatter => {
      // A guide can start with thematic breaks surrounding ordinary Markdown.
      const lines = frontMatter.trim().split(/\r?\n/).slice(1, -1);
      let mapping = false;
      let sequenceAllowed = false;
      for (const line of lines) {
        if (/^\s*(?:#|$)/.test(line)) continue;
        if (mapping && /^\s/.test(line)) continue;
        if (sequenceAllowed && /^-(?:\s|$)/.test(line)) continue;
        if (!/^[\w.-]+:(?:\s|$)/.test(line)) return frontMatter;
        // YAML allows list items at the key's indentation when it has no inline value.
        sequenceAllowed = /^[\w.-]+:\s*(?:#.*)?$/.test(line);
        mapping = true;
      }
      return mapping ? frontMatter.replace(/[^\r\n]/g, '') : frontMatter;
    });
}

// Build a trail only for emitted findings. At most MAX_REFERENCES guides can precede a link.
function location(skill, doc, line) {
  if (!doc.via) return { evidencePath: skill, line };
  const linkLines = [line];
  for (let step = doc.via; step; step = step.previous) linkLines.push(step.line);
  return { evidencePath: skill, line: doc.origin, linkLines: linkLines.reverse() };
}

export function skillResourceFindings(root, skill, text, selected, totals = skillResourceCounts()) {
  // Classify this skill alone, even when a limit ends its scan early.
  const counts = linkCounts();
  const findings = scanLinks(root, skill, text, selected, counts);
  const status = skillResourceStatus({ observed: true, skillsSelected: 1, ...counts });
  totals.byStatus[status]++;
  for (const [key, count] of Object.entries(counts)) totals[key] += count;
  return findings;
}

function scanLinks(root, skill, text, selected, counts) {
  const findings = [];
  const skillDir = path.posix.dirname(skill);
  const queue = [{ dir: '.', text }];
  const checked = new Map();
  const warned = new Set();
  let references = 0;
  let bytes = 0;
  let links = 0;
  let incomplete = false;

  function gap(doc, line, message) {
    if (incomplete) return;
    incomplete = true;
    counts.incomplete++;
    findings.push({
      id: 'SKILL_RESOURCE_INCOMPLETE', layer: 'governance', severity: 'warning',
      title: 'Skill resource check incomplete', message,
      fixHint: 'Review the linked guides and check their encoding, size and number of links.',
      ...location(skill, doc, line), autoFixable: false
    });
  }

  // The first route to a guide owns its diagnostics. Never print nested names or text.
  for (const doc of queue) {
    for (const { target, line } of inlineMarkdownLinks(markdownBody(doc.text))) {
      const origin = doc.origin ?? line;
      if (++links > MAX_LINKS) {
        gap(doc, line, `This skill exceeds the limit of ${MAX_LINKS} inline links.`);
        return findings;
      }
      const resource = resourcePath(doc.dir, target);
      if (!resource) continue;
      const rel = path.posix.join(skillDir, resource);
      const first = !checked.has(rel);
      if (first) checked.set(rel, workingStat(root, rel));
      const stat = checked.get(rel);
      if (stat?.isDirectory()) continue;
      counts.linksChecked++;
      if (!stat?.isFile() || (selected && !selected.has(rel))) {
        counts.unavailable++;
        if (doc.origin) {
          if (warned.has(origin) || warned.size >= MAX_NESTED_WARNINGS) continue;
          warned.add(origin);
        }
        findings.push({
          id: 'SKILL_RESOURCE_UNAVAILABLE', layer: 'governance', severity: 'warning',
          title: 'Skill resource unavailable',
          message: doc.origin ? 'A linked guide points to an unavailable bundled file.'
            : 'The linked skill resource is unavailable as a bundled file.',
          fixHint: 'Include a regular file in the skill folder or update the link.',
          ...location(skill, doc, line), autoFixable: false
        });
        continue;
      }
      if (!first || !/^references\/.+\.md$/i.test(resource)) continue;
      if (++references > MAX_REFERENCES) {
        gap(doc, line, `This skill exceeds the limit of ${MAX_REFERENCES} linked guides.`);
        continue;
      }
      if (stat.size > MAX_BYTES || bytes + stat.size > MAX_REFERENCE_BYTES) {
        gap(doc, line, stat.size > MAX_BYTES ? 'A linked guide exceeds 1 MiB.' : 'The linked guides exceed 4 MiB in total.');
        continue;
      }
      bytes += stat.size;
      const guide = workingText(root, rel);
      if (guide == null) {
        gap(doc, line, 'A linked guide could not be read as UTF-8.');
        continue;
      }
      counts.referenceDocumentsRead++;
      queue.push({ dir: path.posix.dirname(resource), text: guide, origin, via: { line, previous: doc.via } });
    }
  }
  return findings;
}
