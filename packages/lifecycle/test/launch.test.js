/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { LAUNCH_CHANNELS, getChannels, generateLaunchPlaybook } from '../src/index.js';

test('packages/lifecycle: LAUNCH_CHANNELS contains channel records with valid schemas', () => {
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


test('launch drafts require evidence instead of inventing project facts or acquisition targets', () => {
  const playbook = generateLaunchPlaybook({ name: 'private-project' });
  assert.doesNotMatch(playbook, /1,000|100\/100|100% open source|Zero telemetry|Complete test coverage|00:01|07:00|github\.com\/owner|private DMs|dropping a star/);
  assert.match(playbook, /confirm.*public/i);
  assert.match(playbook, /observed output/i);
  assert.match(playbook, /Drafts only/);
  assert.match(playbook, /No repository URL supplied/);
  assert.doesNotMatch(playbook, /AI & Agent Aggregators/);
});

test('launch preserves supplied metadata and includes only relevant optional AI directory', () => {
  const options = { name: 'mail-tools', description: 'Maintain mail archives.', preset: 'app',
    topics: ['email', 'html'], repoUrl: 'https://example.test/source', homepageUrl: 'https://example.test/docs' };
  const playbook = generateLaunchPlaybook(options);
  for (const value of [options.name, options.description, options.preset, options.repoUrl, options.homepageUrl]) {
    assert.ok(playbook.includes(value));
  }
  assert.doesNotMatch(playbook, /AI & Agent Aggregators/);
  assert.match(generateLaunchPlaybook({ ...options, topics: ['llm'] }), /AI & Agent Aggregators/);
});

test('launch handles empty and unusually long supplied text without inventing facts', () => {
  assert.equal(generateLaunchPlaybook(), generateLaunchPlaybook({}));
  const blank = generateLaunchPlaybook({ name: '', description: '', topics: [], repoUrl: '' });
  assert.match(blank, /my-project/);
  assert.match(blank, /No repository URL supplied/);
  const unusual = 'Draft [not verified] <unknown> '.repeat(2000);
  const output = generateLaunchPlaybook({ name: 'scratch', description: unusual });
  assert.ok(output.includes(unusual));
  assert.doesNotMatch(output, /Zero telemetry|100% open source|Complete test coverage/);
});


test('channel guidance does not prescribe unsupported traffic, timing or project claims', () => {
  const copy = LAUNCH_CHANNELS.map(c => `${c.targetAudience} ${c.submissionTips}`).join('\n');
  assert.doesNotMatch(copy, /million monthly|zero telemetry|00:01|2-4 weeks|consistent stars|high search volume|upvoting competition/i);
});

test('launch drafts omit private URL components, filesystem paths and unknown remote formats', () => {
  const token = 'PRIVATE_FIXTURE_MARKER';
  for (const url of [
    'file:///tmp/' + token, '/Users/' + token + '/repo', 'C:\\' + token + '\\repo', '../' + token,
    'https://user:' + token + '@example.test/org/repo', 'https://example.test/source?key=' + token,
    'https://example.test/docs#' + token, 'git@private.test:' + token, 'ext::' + token,
    'https://localhost/' + token, 'https://127.0.0.1/' + token,
    'https://example.test/project/../' + token, 'https://example.test/%40' + token
  ]) {
    const playbook = generateLaunchPlaybook({ name: 'example', repoUrl: url, homepageUrl: url });
    assert.ok(!playbook.includes(token), url);
    assert.match(playbook, /No repository URL supplied/);
    assert.doesNotMatch(playbook, /Homepage reference supplied/);
  }
  for (const ref of ['git@github.com:sample/tool.git', 'ssh://git@github.com/sample/tool.git']) {
    const text = generateLaunchPlaybook({ repoUrl: ref, homepageUrl: 'https://github.com/sample/tool' });
    assert.match(text, /Repository: https:\/\/github\.com\/sample\/tool\n/);
    assert.doesNotMatch(text, /git@|Homepage reference supplied/);
  }
});
