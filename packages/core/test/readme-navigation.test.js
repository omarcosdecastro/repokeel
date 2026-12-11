/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { lintReadme, scoreRepository } from '@repokeel/core';

const words = n => 'guide '.repeat(n).trim();
const chapter = (name, size) => `## ${name}\n\n${words(size)}.\n\n`;
const guide = (count, size) => Array.from({ length: count }, (_, i) => chapter('Part ' + i, size)).join('');
const ids = md => lintReadme(md).suggestions.map(s => s.id);

test('navigation guidance is advisory and limited to long, many-section documents', () => {
  const md = guide(5, 80) + chapter('End', 1);
  const { suggestions, findings } = lintReadme(md, { file: 'docs/README.fr.md' });
  assert.deepEqual(suggestions.map(s => s.id), ['README_SECTION_NAVIGATION']);
  const [suggestion] = suggestions;
  assert.equal(suggestion.evidencePath, 'docs/README.fr.md');
  assert.equal(suggestion.severity, 'info');
  assert.equal(suggestion.autoFixable, false);
  assert.match(suggestion.message, /6 .*401/);
  assert.ok(!findings.some(f => f.id === suggestion.id));
  const withLinks = lintReadme('[Part 1](#part-1)\n\n' + md);
  assert.deepEqual(withLinks.suggestions, []);
  assert.equal(scoreRepository(findings).layers.content.score, scoreRepository(withLinks.findings).layers.content.score);
  assert.deepEqual(ids(guide(5, 80) + '## End\n'), []);
  assert.deepEqual(ids(guide(5, 90)), []);
  assert.deepEqual(ids(guide(6, 10)), []);
});

test('opening links use real section destinations, including HTML and percent-encoded fragments', () => {
  const md = chapter('Visão geral', 70) + guide(5, 70);
  for (const link of ['<p><a href="#visão-geral">Resumo</a></p>', '[Resumo](#vis%C3%A3o-geral)']) {
    assert.deepEqual(ids(link + '\n\n' + md), []);
  }
  for (const example of ['[Link](#missing)', '[Link](#%xx)', '![img](#part-1)', '`[Go](#part-1)`',
    '    [Go](#part-1)', '<!-- [Go](#part-1) -->', '~~~md\n[Go](#part-1)\n~~~']) {
    assert.deepEqual(ids(example + '\n\n' + md), ['README_SECTION_NAVIGATION']);
  }
  assert.deepEqual(ids(md + '[Go](#part-1)'), ['README_SECTION_NAVIGATION']);
  assert.deepEqual(ids('\n'.repeat(40) + '[Go](#part-1)\n\n' + md), ['README_SECTION_NAVIGATION']);
  assert.deepEqual(ids('\n'.repeat(39) + '[Go](#part-1)\n\n' + md), []);
});

test('a late start needs substantial preceding prose and no direct opening link', () => {
  const md = guide(3, 67) + chapter('Início Rápido', 10);
  assert.deepEqual(ids(md), ['README_QUICK_START_BURIED']);
  assert.deepEqual(ids('[Resumo](#part-1)\n\n' + md), ['README_QUICK_START_BURIED']);
  assert.deepEqual(ids('[Comece](#início-rápido)\n\n' + md), []);
  assert.deepEqual(ids(guide(2, 120) + chapter('Quick Start', 5)), []);
  assert.deepEqual(ids(guide(2, 75) + chapter('Other', 50) + chapter('Quick Start', 5)), []);
  assert.deepEqual(ids(guide(3, 70) + chapter('Overview', 5)), []);
});

test('the first start section includes its subsections and stops at its next peer', () => {
  for (const heading of ['## Getting Started', '## 🚀 Quick Start', 'Démarrage rapide\n---',
    '<h2>Inicio Rápido</h2>', '## Schnellstart', '## 快速开始', '## クイックスタート', '## 빠른 시작']) {
    const start = `# Tool\n\n${heading}\n\n${words(250)}\n\n`;
    assert.deepEqual(ids(start + chapter('Next', 320)), []);
    const { suggestions } = lintReadme(start + '### Details\n\nMore.\n\n' + chapter('Next', 320));
    assert.deepEqual(suggestions.map(s => s.id), ['README_QUICK_START_LENGTH']);
    assert.match(suggestions[0].message, /line 3.*251/);
  }
});

test('code, comments and malformed samples do not create advice', () => {
  const example = chapter('Quick Start', 251);
  for (const md of ['', null, '~~~md\n' + example, '<!--\n' + example + '-->', '    ## Quick Start\n\n' + words(260),
    '## Quick Start\n\n    ' + words(260), '## Quick Start\n\n`' + words(260) + '`',
    '## Quick Start\n\n<pre>\n' + words(260) + '\n</pre>', '## Quick Start\n\n~~~sh\n' + words(260) + '\n~~~',
    '## Quick Start\n\n' + '[!['.repeat(300) + '\n\n~~~text\n' + words(50000)]) {
    assert.deepEqual(ids(md), []);
  }
});
