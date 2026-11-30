/**
 * @fileoverview RepoKeel generator identity and optional README attribution
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

export const REPOKEEL_GENERATOR = Object.freeze({
  name: 'RepoKeel',
  author: 'Marcos de Castro',
  url: 'https://github.com/omarcosdecastro/repokeel'
});

const { name, author, url } = REPOKEEL_GENERATOR;
const credit = Object.freeze({
  source: `<!-- repokeel:credit source | Generated with ${name}, a tool by ${author}. ${url} -->`,
  visible: `Generated with [${name}](${url}), a tool by ${author}. <!-- repokeel:credit visible -->`,
  off: ''
});

export const README_CREDIT_MODES = Object.freeze(Object.keys(credit));

export function renderReadmeCredit(mode) {
  return Object.hasOwn(credit, mode) ? credit[mode] : '';
}
