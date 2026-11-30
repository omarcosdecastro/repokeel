/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * Normalize blockquote and list prefixes for line-oriented Markdown fence checks.
 */
export function markdownContainerLine(line, state, inFence = false) {
  let depth = 0;
  let match;
  while ((match = /^ {0,3}>[ \t]?/.exec(line))) {
    depth++;
    line = line.slice(match[0].length);
  }
  if (state.depth !== depth) { state.depth = depth; state.indents = []; }
  const indents = state.indents;
  const spaces = /^ */.exec(line)[0].length;
  if (line.trim()) while (indents.length && spaces < indents.at(-1)) indents.pop();
  let indent = indents.at(-1) || 0;
  const content = line.slice(indent);
  const item = !inFence && /^ {0,3}(?:[-*+]|\d{1,9}[.)]) {1,4}(?=\S|$)/.exec(content);
  if (item) {
    indent += item[0].length;
    indents.push(indent);
  }
  return { line: line.slice(indent), depth, indent };
}
