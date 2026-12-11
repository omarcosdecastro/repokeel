/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { auditRepository, detectProject } from '@repokeel/core';
import { LOCALIZED_HEADINGS } from '@repokeel/content';

async function inspect(t, md) {
  const root = await mkdtemp(path.join(tmpdir(), 'repokeel-outline-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, 'README.md'), md);
  return detectProject(root);
}

const ids = (evidence, preset = 'library') => auditRepository(evidence, 'public', preset).map(f => f.id);

test('audit recognizes localized start sections and existing installation aliases', async t => {
  const evidence = await inspect(t, '# Tool');
  const titles = Object.values(LOCALIZED_HEADINGS).map(locale => locale.quickStart);
  titles.push('Installation', 'Instalação', 'Comece aqui', 'Getting started', '🚀 Quick Start', 'Quick Start (local)');
  for (const title of titles) {
    for (const heading of ['## ' + title, title + '\n---', '<h2>' + title + '</h2>']) {
      const readmeContent = '# Tool\n\n' + heading + '\n\nRun the command.';
      assert.ok(!ids({ ...evidence, readmeContent }).includes('CONTENT_NO_QUICK_START'), heading);
    }
  }
});

test('audit ignores example headings and placeholders, but still reports a missing start', async t => {
  const md = [
    '---\nnote: TODO\n---', 'Real title\n===', 'Mention the Quick Start here.',
    '~~~md\n# Example\n## Quick Start\nTODO\n~~~', '    # Example\n    ## Installation\n    TODO',
    '<!--\n# Example\n## Quick Start\nTODO\n-->', '`TODO`', '<code>TODO</code>',
    '<pre>\n# Example\n## Quick Start\nTODO\n</pre>', '## Notes\n\n~~~md\n# Example\n## Quick Start\nTODO'
  ].join('\n\n');
  const evidence = await inspect(t, md);
  assert.equal(evidence.readmeH1Count, 1);
  const findings = ids(evidence);
  assert.ok(findings.includes('CONTENT_NO_QUICK_START'));
  assert.ok(!findings.includes('CONTENT_MULTIPLE_H1'));
  assert.ok(!findings.includes('CONTENT_PLACEHOLDER_FOUND'));
  assert.ok(!ids(evidence, 'profile').includes('CONTENT_NO_QUICK_START'));
});

test('ATX, HTML and Setext titles and an actual placeholder still count', async t => {
  const evidence = await inspect(t, '# `Tool`\n\n<h1>Other</h1>\n\nAnother\n===\n\n## Usage\n\nTODO');
  assert.equal(evidence.readmeH1Count, 3);
  const findings = ids(evidence);
  assert.ok(findings.includes('CONTENT_MULTIPLE_H1'));
  assert.ok(findings.includes('CONTENT_PLACEHOLDER_FOUND'));
});
