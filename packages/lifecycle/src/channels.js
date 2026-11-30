/**
 * @fileoverview RepoKeel Curated Launch Channels Directory & Distribution Taxonomy
 * Candidate index adapted from naxiaoduo/1000UserGuide; verify current platform terms before use.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * @typedef {Object} LaunchChannel
 * @property {string} id
 * @property {string} name
 * @property {'developer-communities' | 'product-launchpads' | 'open-source-directories' | 'ai-aggregators' | 'indie-directories'} category
 * @property {string} url
 * @property {string} submissionUrl
 * @property {string} targetAudience
 * @property {'free' | 'freemium' | 'paid'} cost
 * @property {'phase-0' | 'phase-1' | 'phase-2' | 'phase-3'} recommendedStage
 * @property {string} submissionTips
 */

/** @type {LaunchChannel[]} */
export const LAUNCH_CHANNELS = [
  // 1. Developer Communities
  {
    id: 'hacker-news',
    name: 'Hacker News (Show HN)',
    category: 'developer-communities',
    url: 'https://news.ycombinator.com',
    submissionUrl: 'https://news.ycombinator.com/submit',
    targetAudience: 'Global software engineers, founders, and tech enthusiasts',
    cost: 'free',
    recommendedStage: 'phase-1',
    submissionTips: 'Format title as "Show HN: [Name] – [Simple one-line explanation]". Keep top-level comment honest, concise, and technically grounded. Link directly to GitHub or live demo.'
  },
  {
    id: 'reddit-sideproject',
    name: 'Reddit (r/SideProject)',
    category: 'developer-communities',
    url: 'https://www.reddit.com/r/SideProject/',
    submissionUrl: 'https://www.reddit.com/r/SideProject/submit',
    targetAudience: 'Indie builders, creators, and early adopters testing new projects',
    cost: 'free',
    recommendedStage: 'phase-1',
    submissionTips: 'Share personal founder backstory: what problem you had, how you built it, tech stack choices, and invite brutal feedback.'
  },
  {
    id: 'reddit-webdev',
    name: 'Reddit (r/webdev)',
    category: 'developer-communities',
    url: 'https://www.reddit.com/r/webdev/',
    submissionUrl: 'https://www.reddit.com/r/webdev/submit',
    targetAudience: 'Frontend, backend, and full-stack web developers',
    cost: 'free',
    recommendedStage: 'phase-1',
    submissionTips: 'Focus on developer experience, performance, and architecture. Post on Showoff Saturday if applicable by subreddit rules.'
  },
  {
    id: 'reddit-opensource',
    name: 'Reddit (r/opensource)',
    category: 'developer-communities',
    url: 'https://www.reddit.com/r/opensource/',
    submissionUrl: 'https://www.reddit.com/r/opensource/submit',
    targetAudience: 'Open source contributors, maintainers, and privacy-conscious users',
    cost: 'free',
    recommendedStage: 'phase-1',
    submissionTips: 'Describe only verified licensing, hosting and data handling details. Link the evidence and contribution instructions.'
  },
  {
    id: 'dev-to',
    name: 'DEV Community (dev.to)',
    category: 'developer-communities',
    url: 'https://dev.to',
    submissionUrl: 'https://dev.to/new',
    targetAudience: 'Developers reading and writing technical articles',
    cost: 'free',
    recommendedStage: 'phase-1',
    submissionTips: 'Write a tutorial or "Why I built X" article. Use tags like #opensource, #showdev, #javascript. Include code snippets and repository CTA.'
  },
  {
    id: 'lobsters',
    name: 'Lobste.rs',
    category: 'developer-communities',
    url: 'https://lobste.rs',
    submissionUrl: 'https://lobste.rs/stories/new',
    targetAudience: 'Senior systems engineers and computing practitioners',
    cost: 'free',
    recommendedStage: 'phase-1',
    submissionTips: 'Requires existing member invitation. Posts must be strictly technical; avoid promotional marketing language.'
  },
  {
    id: 'v2ex',
    name: 'V2EX (Creative Exchange)',
    category: 'developer-communities',
    url: 'https://v2ex.com',
    submissionUrl: 'https://v2ex.com/new/create',
    targetAudience: 'Chinese and Asia-Pacific software engineers, designers, and indie hackers',
    cost: 'free',
    recommendedStage: 'phase-1',
    submissionTips: 'Post in the /go/create or /go/share nodes. Provide Chinese translation or bilingual summary for highest engagement.'
  },
  {
    id: 'tabnews',
    name: 'TabNews',
    category: 'developer-communities',
    url: 'https://www.tabnews.com.br',
    submissionUrl: 'https://www.tabnews.com.br/publicar',
    targetAudience: 'Brazilian and Portuguese-speaking developer and tech community',
    cost: 'free',
    recommendedStage: 'phase-1',
    submissionTips: 'High-signal technical content in Portuguese. Explain the engineering architecture, lessons learned, and open source repo link.'
  },

  // 2. Product Launchpads
  {
    id: 'product-hunt',
    name: 'Product Hunt',
    category: 'product-launchpads',
    url: 'https://www.producthunt.com',
    submissionUrl: 'https://www.producthunt.com/posts/new',
    targetAudience: 'Global product enthusiasts, investors, early tech adopters, and journalists',
    cost: 'free',
    recommendedStage: 'phase-2',
    submissionTips: 'Check current eligibility and asset requirements. Show an actual demo and describe its limits; schedule when you can answer questions.'
  },
  {
    id: 'betalist',
    name: 'BetaList',
    category: 'product-launchpads',
    url: 'https://betalist.com',
    submissionUrl: 'https://betalist.com/submit',
    targetAudience: 'Early adopters looking to test pre-launch products and beta software',
    cost: 'freemium',
    recommendedStage: 'phase-2',
    submissionTips: 'Check current beta eligibility, review queue and pricing before preparing a submission.'
  },
  {
    id: 'peerlist',
    name: 'Peerlist Project Spotlight',
    category: 'product-launchpads',
    url: 'https://peerlist.io',
    submissionUrl: 'https://peerlist.io/spotlight',
    targetAudience: 'Tech professionals, designers, developers, and product managers',
    cost: 'free',
    recommendedStage: 'phase-2',
    submissionTips: 'Post with clear demo visuals and link to founder Peerlist profiles for credibility.'
  },
  {
    id: 'launching-next',
    name: 'Launching Next',
    category: 'product-launchpads',
    url: 'https://www.launchingnext.com',
    submissionUrl: 'https://www.launchingnext.com/submit/',
    targetAudience: 'Directory showcasing trending startups and indie products',
    cost: 'freemium',
    recommendedStage: 'phase-2',
    submissionTips: 'Provide concise pitch (140 characters) and high-resolution thumbnail.'
  },

  // 3. Open Source Directories
  {
    id: 'alternativeto',
    name: 'AlternativeTo',
    category: 'open-source-directories',
    url: 'https://alternativeto.net',
    submissionUrl: 'https://alternativeto.net/faq/',
    targetAudience: 'Consumers and developers actively seeking alternatives to proprietary software',
    cost: 'free',
    recommendedStage: 'phase-3',
    submissionTips: 'List the commercial or proprietary tools your project replaces or provides an open-source alternative to.'
  },
  {
    id: 'libhunt',
    name: 'LibHunt',
    category: 'open-source-directories',
    url: 'https://www.libhunt.com',
    submissionUrl: 'https://www.libhunt.com',
    targetAudience: 'Developers looking for vetted open source libraries sorted by language/ecosystem',
    cost: 'free',
    recommendedStage: 'phase-3',
    submissionTips: 'Check current listing and indexing criteria. Supply accurate language, category and repository information.'
  },
  {
    id: 'awesome-lists',
    name: 'Curated GitHub Awesome Lists',
    category: 'open-source-directories',
    url: 'https://github.com/sindresorhus/awesome',
    submissionUrl: 'https://github.com/topics/awesome',
    targetAudience: 'Developers browsing curated topical indexes for specific frameworks/languages',
    cost: 'free',
    recommendedStage: 'phase-3',
    submissionTips: 'Find the specific topic awesome list (e.g. awesome-nodejs, awesome-ai). Open a PR adhering strictly to their contributing guidelines.'
  },
  {
    id: 'saashub',
    name: 'SaaSHub',
    category: 'open-source-directories',
    url: 'https://www.saashub.com',
    submissionUrl: 'https://www.saashub.com/submit',
    targetAudience: 'Software directory comparing SaaS and open source tools',
    cost: 'free',
    recommendedStage: 'phase-3',
    submissionTips: 'Tag primary software categories and list open source license to appear in open source filters.'
  },

  // 4. AI Aggregators
  {
    id: 'theres-an-ai-for-that',
    name: "There's An AI For That (TAAFT)",
    category: 'ai-aggregators',
    url: 'https://theresanaiforthat.com',
    submissionUrl: 'https://theresanaiforthat.com/submit/',
    targetAudience: 'People seeking AI tools and autonomous agents',
    cost: 'freemium',
    recommendedStage: 'phase-3',
    submissionTips: 'Consider only when the tool fits the directory criteria. Describe the actual task and confirm current terms.'
  },
  {
    id: 'futurepedia',
    name: 'Futurepedia',
    category: 'ai-aggregators',
    url: 'https://www.futurepedia.io',
    submissionUrl: 'https://www.futurepedia.io/submit-tool',
    targetAudience: 'Professionals and creators discovering generative AI and developer AI tools',
    cost: 'freemium',
    recommendedStage: 'phase-3',
    submissionTips: 'Submit tool with clear pricing label (Free / Open Source) and video demonstration.'
  },
  {
    id: 'toolify-ai',
    name: 'Toolify.ai',
    category: 'ai-aggregators',
    url: 'https://www.toolify.ai',
    submissionUrl: 'https://www.toolify.ai/submit',
    targetAudience: 'People browsing AI tools by task and category',
    cost: 'freemium',
    recommendedStage: 'phase-3',
    submissionTips: 'Highlight API availability, open source status, and primary use cases.'
  },

  // 5. Indie Directories
  {
    id: 'indie-hackers',
    name: 'Indie Hackers',
    category: 'indie-directories',
    url: 'https://www.indiehackers.com',
    submissionUrl: 'https://www.indiehackers.com/products/new',
    targetAudience: 'Bootstrapped founders, solo developers, and revenue-focused builders',
    cost: 'free',
    recommendedStage: 'phase-1',
    submissionTips: 'Check posting rules, then share a reproducible example or a documented engineering lesson if relevant.'
  },
  {
    id: 'microlaunch',
    name: 'MicroLaunch',
    category: 'indie-directories',
    url: 'https://microlaunch.net',
    submissionUrl: 'https://microlaunch.net/submit',
    targetAudience: 'Indie developers and micro-startup community',
    cost: 'free',
    recommendedStage: 'phase-2',
    submissionTips: 'Check current showcase rules, eligibility and pricing. Share an actual product example without coordinating votes.'
  }
];

/**
 * Filters channels by category or recommended stage.
 * @param {Object} [filter]
 * @param {string} [filter.category]
 * @param {string} [filter.stage]
 * @returns {LaunchChannel[]}
 */
export function getChannels(filter = {}) {
  return LAUNCH_CHANNELS.filter(ch => {
    if (filter.category && ch.category !== filter.category) return false;
    if (filter.stage && ch.recommendedStage !== filter.stage) return false;
    return true;
  });
}
