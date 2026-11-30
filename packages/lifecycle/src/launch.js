/**
 * @fileoverview RepoKeel launch planning and evidence-led submission drafts.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { OWNER_REPO } from './gh-runner.js';
import { LAUNCH_CHANNELS } from './channels.js';

/** Keep only ordinary HTTPS references or the standard GitHub SSH clone spelling. */
export function shareableReference(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\s\\?#]/.test(value)) return null;
  const ssh = /^(?:git@github\.com:|ssh:\/\/git@github\.com\/)([a-z\d-]+\/[a-z\d._-]+)$/i.exec(value);
  if (ssh) {
    const slug = ssh[1].replace(/\.git$/, '');
    return OWNER_REPO.test(slug) && !slug.includes('..') ? 'https://github.com/' + slug : null;
  }
  // Refuse credentials and signed URL components entirely, including encoded delimiters.
  const https = /^https:\/\/([a-z\d.-]+)((?:\/[a-z\d._~/-]*)?)$/i.exec(value);
  if (!https) return null;
  const host = https[1].toLowerCase();
  if (!/^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,63}$/i.test(host) ||
      /(?:^|\.)(?:localhost|local|internal|lan|home|arpa)$/.test(host)) return null;
  const pathname = https[2];
  if (pathname.split('/').some(segment => segment === '.' || segment === '..')) return null;
  return 'https://' + host + pathname;
}

/**
 * Generates a launch planning document. Supplied metadata is author-declared,
 * not evidence of public access, licensing, technical behavior or adoption.
 * @param {Object} options
 * @param {string} options.name
 * @param {string} [options.description]
 * @param {string} [options.preset='library']
 * @param {string[]} [options.topics=[]]
 * @param {string} [options.repoUrl]
 * @param {string} [options.homepageUrl]
 * @returns {string} Markdown content
 */
export function generateLaunchPlaybook(options = {}) {
  const name = options.name || 'my-project';
  const desc = options.description || '[Describe the concrete task and intended user.]';
  const preset = options.preset || 'library';
  const topics = options.topics || [];
  const repoUrl = shareableReference(options.repoUrl) || 'No repository URL supplied; add one after confirming public access.';
  const homepageUrl = shareableReference(options.homepageUrl);
  const isAiProject = topics.some(t => /(^|[-_\s])(ai|llm|agents?|gpt|models?|bots?|ml)($|[-_\s])/i.test(t))
    || /\b(ai|agents?|llm)\b/i.test(desc);

  const groups = [
    ['Developer Communities', 'developer-communities'],
    ['Product Launchpads', 'product-launchpads'],
    ['Open Source & Tool Directories', 'open-source-directories'],
    ...(isAiProject ? [['AI & Agent Aggregators', 'ai-aggregators']] : []),
    ['Indie Directories', 'indie-directories']
  ];
  const directory = groups.map(([title, category]) => `### ${title}

| Platform | Intended Audience | Planning Phase | Link |
| --- | --- | --- | --- |
${LAUNCH_CHANNELS.filter(c => c.category === category).map(c => `| ${c.name} | ${c.targetAudience} | ${c.recommendedStage} | [Review](${c.submissionUrl}) |`).join('\n')}`).join('\n\n');

  return `# ${name} — Launch Playbook & Distribution Sequence

> **Objective:** Help a relevant reader understand the project, reproduce one useful example, and decide whether it fits their work.

Drafts only. Review every field before posting. Nothing in this playbook sends messages or establishes that a project is public or ready to release.

## 1. The 4-Phase Launch Sequence

Use these phases as a checklist, not a calendar or an audience-growth forecast.

1. Pre-flight: establish what works and what remains unknown.
2. Community: share one reproducible example where it is welcome.
3. Launchpads: consider a showcase when it helps the intended audience.
4. Directories: maintain a few relevant listings when eligible.

### Phase 0: Pre-Flight Polish & Evidence

- [ ] Confirm which repository, examples and assets are public and authorized to share. Keep private or unknown details out of public drafts.
- [ ] Run the relevant project checks. Record the command, revision, environment, observed output and limitations. A repository score is not evidence of adoption or release readiness.
- [ ] Reproduce the Quick Start from a clean checkout. Show the input, command and expected output; label anything not yet run.
- [ ] Link each technical claim to source, documentation or a reproducible check. State license, stack, telemetry or coverage only when verified.
- [ ] If feedback is needed, use an existing opt-in discussion with a specific technical question. Do not turn the checklist into unsolicited outreach.

### Phase 1: Developer Community Launch

- [ ] Choose one relevant community from the directory. Read its current submission and self-promotion rules before posting.
- [ ] For **Hacker News (Show HN)**, demonstrate something readers can try and describe its limits.
- [ ] For **Reddit**, check the specific community's topic and posting rules. Use the template only where such posts are welcome.
- [ ] For **DEV.to, Hashnode or TabNews**, explain a concrete task with example input and observed output.
- [ ] Answer technical questions when available. Update the project documentation when feedback exposes a gap.

### Phase 2: Product Aggregator Launchpads

- [ ] Consider **Product Hunt, BetaList or Peerlist** only if the audience matches the project.
- [ ] Check current eligibility, pricing, asset requirements and submission terms on the platform itself.
- [ ] Use screenshots or a demo from the actual revision. Identify mock data and unimplemented behavior.
- [ ] Schedule only when you can support readers. No posting time guarantees discovery or adoption.

### Phase 3: Evergreen Directories

- [ ] Consider **AlternativeTo, LibHunt or SaaSHub** when the listing criteria match what the project does.
- [ ] For **Awesome Lists**, read the contribution rules and confirm the project qualifies before proposing an entry. A listed channel is not permission to open a pull request.
${isAiProject ? '- [ ] **AI Aggregators** are optional candidates based on the supplied topics or description. Confirm the actual functionality fits before using them.\n' : ''}- [ ] Record where you submitted, what you claimed and which revision supports it. Update or remove stale claims.

## 2. Tailored Copywriting & Submission Templates

Project description supplied by the author: ${desc}
Project preset supplied to the generator: ${preset}
Repository reference supplied to the generator: ${repoUrl}
${homepageUrl && homepageUrl !== repoUrl ? `Homepage reference supplied to the generator: ${homepageUrl}\n` : ''}
Replace the bracketed fields with verified details, or remove them. Do not publish an unfinished draft. A URL alone does not establish public access.

### A. Hacker News (Show HN) Template

- **Title:** \`Show HN: ${name} – ${desc}\`
- **First Comment draft:**

\`\`\`markdown
${name}: ${desc}

It is intended for [specific reader] who needs to [specific task].

Example input: [small public example]
Command or steps: [reproducible instructions]
Observed output: [actual result, revision and environment]
Evidence: [public source, example or test link]

Current limitation: [known constraint or unverified behavior]
Repository: ${repoUrl}
${homepageUrl && homepageUrl !== repoUrl ? `Documentation or demo: ${homepageUrl}\n` : ''}
Technical question: [one question that this community can help answer]
\`\`\`

### B. Reddit (r/SideProject) Template

- **Title:** \`${name}: ${desc}\`
- **Post Body draft:**

\`\`\`markdown
I maintain ${name}. It is intended for [specific audience and task].

What it does: ${desc}

Here is one example:
- Input and command: [public example and exact steps]
- Observed output: [actual result and tested revision]
- Evidence: [source or reproducible example link]

Known limitation: [constraint]
Engineering detail: [one source-backed design choice and its tradeoff]
Repository: ${repoUrl}

Question: [specific technical feedback request]
\`\`\`

Use the first-person sentence only if it describes your role accurately.

### C. X (Twitter) Launch Thread Formula

\`\`\`text
1/ ${name}: ${desc}
For [intended reader] working on [specific task].

2/ Example: [input and exact command or steps]
Observed output: [actual result, tested revision and environment]
[Link to the reproducible example]

3/ Tradeoff: [one design choice with a source link]
Known limitation: [constraint or unverified behavior]

4/ Source and instructions: ${repoUrl}
\`\`\`

Shorten the draft if one post is enough. Omit claims about speed, coverage, privacy, licensing, adoption or competing tools unless the evidence supports them.

## 3. Curated Channel Directory

This is a candidate index, not a recommendation to submit everywhere. Phase labels organize planning; they do not prescribe dates. Links, eligibility and pricing can change. Check each platform before use. Audience descriptions are broad categories, not traffic or reach estimates.

${directory}

## 4. Community Etiquette & Anti-Spam Guidelines

1. Follow the current community rules. Do not request votes or coordinate engagement.
2. Share evidence and limitations. Disclose your relationship to the project and any required AI assistance.
3. Use consent-based discussions. Do not send bulk DMs or repeat the same pitch across unrelated communities.
4. Evaluate useful outcomes: whether readers reproduce the example, identify a gap or explain a relevant use case. Do not promise users, contributors, stars or rankings.
`;
}
