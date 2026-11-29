/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { LAUNCH_CHANNELS, getChannels, generateLaunchPlaybook } from '../src/index.js';

test('packages/lifecycle: LAUNCH_CHANNELS contains verified channels and valid schemas', () => {
  assert.ok(LAUNCH_CHANNELS.length >= 15, 'Should have at least 15 curated channels');
  
  const ids = new Set();
  const validCategories = new Set([
    'developer-communities',
    'product-launchpads',
    'open-source-directories',
    'ai-aggregators',
    'indie-directories'
  ]);

  for (const ch of LAUNCH_CHANNELS) {
    assert.ok(ch.id, 'Channel must have an id');
    assert.ok(!ids.has(ch.id), `Channel id '${ch.id}' must be unique`);
    ids.add(ch.id);

    assert.ok(validCategories.has(ch.category), `Invalid category '${ch.category}' on channel ${ch.id}`);
    assert.ok(ch.url.startsWith('http'), `Invalid url on channel ${ch.id}`);
    assert.ok(ch.submissionUrl.startsWith('http'), `Invalid submissionUrl on channel ${ch.id}`);
    assert.ok(ch.targetAudience.length > 5, `Channel ${ch.id} targetAudience too short`);
    assert.ok(ch.submissionTips.length > 10, `Channel ${ch.id} submissionTips too short`);
  }
});

test('packages/lifecycle: getChannels filters by category and stage correctly', () => {
  const devChannels = getChannels({ category: 'developer-communities' });
  assert.ok(devChannels.length > 0);
  assert.ok(devChannels.every(c => c.category === 'developer-communities'));

  const phase1Channels = getChannels({ stage: 'phase-1' });
  assert.ok(phase1Channels.length > 0);
  assert.ok(phase1Channels.every(c => c.recommendedStage === 'phase-1'));
});

test('packages/lifecycle: generateLaunchPlaybook outputs complete 4-phase rollout and templates', () => {
  const playbook = generateLaunchPlaybook({
    name: 'repokeel',
    description: 'Repository Operating System',
    preset: 'library',
    topics: ['agent', 'developer-tools', 'ai', 'github'],
    repoUrl: 'https://github.com/owner/repokeel'
  });

  // Phases
  assert.ok(playbook.includes('## 1. The 4-Phase Launch Sequence'));
  assert.ok(playbook.includes('Phase 0: Pre-Flight Polish'));
  assert.ok(playbook.includes('Phase 1: Developer Community Launch'));
  assert.ok(playbook.includes('Phase 2: Product Aggregator Launchpads'));
  assert.ok(playbook.includes('Phase 3: Evergreen Directories'));

  // Copywriting Templates
  assert.ok(playbook.includes('Show HN: repokeel – Repository Operating System'));
  assert.ok(playbook.includes('r/SideProject'));
  assert.ok(playbook.includes('X (Twitter) Launch Thread Formula'));

  // AI channels included when topics include AI/agent
  assert.ok(playbook.includes('AI & Agent Aggregators'));
  assert.ok(playbook.includes("There's An AI For That"));

  // Channel tables
  assert.ok(playbook.includes('Hacker News (Show HN)'));
  assert.ok(playbook.includes('Product Hunt'));
  assert.ok(playbook.includes('AlternativeTo'));
});
