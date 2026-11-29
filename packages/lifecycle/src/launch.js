/**
 * @fileoverview RepoKeel Launch Playbook & Distribution Sequence Generator
 * Generates an actionable, high-converting launch playbook for developer repositories.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { LAUNCH_CHANNELS } from './channels.js';

/**
 * Generates a tailored Launch Playbook Markdown document.
 * @param {Object} options
 * @param {string} options.name
 * @param {string} [options.description]
 * @param {string} [options.preset='library']
 * @param {string[]} [options.topics=[]]
 * @param {string} [options.repoUrl]
 * @param {string} [options.homepageUrl]
 * @returns {string} Markdown content
 */
export function generateLaunchPlaybook(options) {
  const name = options.name || 'my-project';
  const desc = options.description || 'An open source project built for excellence.';
  const preset = options.preset || 'library';
  const topics = options.topics || [];
  const repoUrl = options.repoUrl || `https://github.com/owner/${name}`;
  const homepageUrl = options.homepageUrl || repoUrl;

  const isAiProject = topics.some(t => /ai|llm|agent|gpt|model|bot|ml/i.test(t)) || /ai|agent|llm/i.test(desc);

  // Group channels
  const devChannels = LAUNCH_CHANNELS.filter(c => c.category === 'developer-communities');
  const launchpadChannels = LAUNCH_CHANNELS.filter(c => c.category === 'product-launchpads');
  const dirChannels = LAUNCH_CHANNELS.filter(c => c.category === 'open-source-directories');
  const aiChannels = isAiProject ? LAUNCH_CHANNELS.filter(c => c.category === 'ai-aggregators') : [];
  const indieChannels = LAUNCH_CHANNELS.filter(c => c.category === 'indie-directories');

  return `# ${name} — Launch Playbook & First 1,000 Users Distribution Sequence

> **Objective:** Execute a structured, multi-channel distribution campaign to acquire your first 1,000 active users, contributors, and stars without spamming or triggering platform anti-abuse filters.

---

## 1. The 4-Phase Launch Sequence

Successful developer tools do not launch everywhere simultaneously. Launch in coordinated waves:

\`\`\`text
Phase 0: Polish & Pre-Flight ──> Phase 1: Community Day 1 ──> Phase 2: Launchpads ──> Phase 3: Evergreen Directories
(Private Alpha, 100/100 CPI)    (Show HN, Reddit, Dev.to)      (Product Hunt, BetaList) (AlternativeTo, Awesome Lists)
\`\`\`

### Phase 0: Pre-Flight Polish & Private Alpha (Days -7 to 0)
- [ ] Run \`repokeel preflight\` and confirm **100/100 CPI (Conversion Psychology Index)** and **5/5 Hard Gates**.
- [ ] Ensure README has a single clear H1, SVG hero banner, instant Quick Start (\`<= 5\` commands), and radical transparency section.
- [ ] Share with 5-10 friendly developers in private DMs or developer Slacks/Discords to get unfiltered feedback and fix edge cases before public launch.

### Phase 1: Developer Community Launch (Day 1)
- [ ] **Hacker News (Show HN)**: Submit between 07:00 and 09:00 AM Eastern Time (ET).
- [ ] **Reddit**: Post to r/SideProject and relevant language subreddits (r/webdev, r/opensource, r/node).
- [ ] **DEV.to & Hashnode**: Publish a technical "Why I Built This" deep-dive with code samples and link to the repo.
- [ ] Engage in comments immediately: reply to every comment with humility, technical depth, and zero defensive posture.

### Phase 2: Product Aggregator Launchpads (Day 2–3)
- [ ] **Product Hunt**: Launch at 00:01 AM Pacific Time (PT) on Tuesday or Wednesday.
- [ ] **BetaList & Peerlist**: Submit the project showcase with high-res screenshots and live demo links.
- [ ] **MicroLaunch**: Post to indie developer showcase.

### Phase 3: Evergreen Directories & SEO Compounders (Weeks 2–4)
- [ ] **AlternativeTo**: Submit as an alternative to proprietary or legacy software in your category.
- [ ] **Awesome Lists**: Open PRs against relevant GitHub \`awesome-*\` lists (strictly following their contributing guidelines).
- [ ] **Open Source & Tool Directories**: Submit to SaaSHub, LibHunt, and curated topic lists.
${isAiProject ? '- [ ] **AI Aggregators**: Submit to Futurepedia, There\'s An AI For That (TAAFT), and Toolify.ai.\n' : ''}
---

## 2. Tailored Copywriting & Submission Templates

### A. Hacker News (Show HN) Template
- **Title:** \`Show HN: ${name} – ${desc}\`
- **First Comment:**
\`\`\`markdown
Hey HN,

I built ${name} because [explain the exact pain point or frustration you faced].

Most existing tools either [limitation 1] or [limitation 2]. I wanted something that [core unique benefit, e.g., zero external dependencies / operates 10x faster / runs entirely locally].

Key architectural highlights:
- [Technical feature 1]
- [Technical feature 2]
- [Zero telemetry / Open source under MIT]

Repository: ${repoUrl}
${homepageUrl !== repoUrl ? `Live Demo: ${homepageUrl}\n` : ''}
I would love your thoughts on the architecture, where it breaks, and what you'd like to see added.
\`\`\`

### B. Reddit (r/SideProject) Template
- **Title:** \`I built ${name}, a ${preset} that ${desc.toLowerCase()}\`
- **Post Body:**
\`\`\`markdown
Hey r/SideProject!

Like many of you, I was frustrated with [problem]. Over the past [timeframe], I built **${name}** to solve this.

**What it does:**
${desc}

**Tech Stack:**
- Pure ESM Node.js / TypeScript
- [Key library or design principle]

**What I learned building it:**
[1-2 honest engineering lessons or challenges you solved]

The project is 100% open source: ${repoUrl}

Try it out and let me know what you think! Any feedback or critique is welcome.
\`\`\`

### C. X (Twitter) Launch Thread Formula
\`\`\`text
1/ Hook: Stop struggling with [pain point].
Today I'm open-sourcing ${name}: ${desc}.

Here's why existing solutions fall short and how ${name} fixes it 🧵👇

2/ The Problem: [Explain the friction in 2 sentences].
[Insert video demo or architecture diagram]

3/ How it works: [3 bullet points on key features]

4/ Built with radical transparency:
- Zero telemetry
- Clean architecture
- Complete test coverage

5/ Try it out:
GitHub: ${repoUrl}
⭐ If this saves you time, consider dropping a star!
\`\`\`

---

## 3. Curated Channel Directory

### Developer Communities
| Platform | Target Audience | Cost | Recommended Timing | Link |
| --- | --- | --- | --- | --- |
${devChannels.map(c => `| ${c.name} | ${c.targetAudience} | ${c.cost} | ${c.recommendedStage} | [Submit](${c.submissionUrl}) |`).join('\n')}

### Product Launchpads
| Platform | Target Audience | Cost | Recommended Timing | Link |
| --- | --- | --- | --- | --- |
${launchpadChannels.map(c => `| ${c.name} | ${c.targetAudience} | ${c.cost} | ${c.recommendedStage} | [Submit](${c.submissionUrl}) |`).join('\n')}

### Open Source & Tool Directories
| Platform | Target Audience | Cost | Recommended Timing | Link |
| --- | --- | --- | --- | --- |
${dirChannels.map(c => `| ${c.name} | ${c.targetAudience} | ${c.cost} | ${c.recommendedStage} | [Submit](${c.submissionUrl}) |`).join('\n')}
${aiChannels.length > 0 ? `\n### AI & Agent Aggregators\n| Platform | Target Audience | Cost | Recommended Timing | Link |\n| --- | --- | --- | --- | --- |\n${aiChannels.map(c => `| ${c.name} | ${c.targetAudience} | ${c.cost} | ${c.recommendedStage} | [Submit](${c.submissionUrl}) |`).join('\n')}\n` : ''}
### Indie Directories
| Platform | Target Audience | Cost | Recommended Timing | Link |
| --- | --- | --- | --- | --- |
${indieChannels.map(c => `| ${c.name} | ${c.targetAudience} | ${c.cost} | ${c.recommendedStage} | [Submit](${c.submissionUrl}) |`).join('\n')}

---

## 4. Community Etiquette & Anti-Spam Guidelines

1. **Never Ask for Upvotes**: Requesting upvotes on Reddit, Hacker News, or Product Hunt triggers algorithmic anti-vote rings detection and results in immediate shadowbanning.
2. **Be the First to Admit Limitations**: Community respect comes from honesty. Clearly document what your project *cannot* do yet in your README.
3. **Engage in the Comments**: Answer questions within minutes during the first 3 hours of launching. Technical depth converts skeptical developers into star stargazers and contributors.
4. **Stagger Your Outreach**: Spread evergreen directory submissions across 2-3 weeks to create a steady baseline of incoming backlinks and SEO referral traffic.
`;
}
