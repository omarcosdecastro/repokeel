/**
 * Source ranges for README text analysis. This is not an HTML renderer or sanitizer.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

const TAG_NAME = /<(\/?)([A-Za-z][A-Za-z0-9-]*)(?=[\t\n\f\r />])/y;
const ATTRIBUTE = /[\t\n\f\r ]+[A-Za-z_:][A-Za-z0-9_.:-]*/y;
const EQUALS = /[\t\n\f\r ]*=[\t\n\f\r ]*/y;
const UNQUOTED = /[^\t\n\f\r "'=<>`]+/y;
const TAG_END = /[\t\n\f\r ]*(\/?)>/y;

export function isEscaped(text, index) {
  let cursor = index - 1;
  while (text[cursor] === '\\') cursor--;
  return (index - cursor) % 2 === 0;
}

function matchAt(expression, text, index) {
  expression.lastIndex = index;
  return expression.exec(text);
}

/** Skip a Markdown code span only if its opener occurs outside HTML markup. */
export function* htmlTokens(text, codeEnds) {
  const markers = codeEnds?.size ? /<|`+/g : /</g;
  let cursor = 0;
  while (cursor < text.length) {
    markers.lastIndex = cursor;
    const marker = markers.exec(text);
    if (!marker) return;
    const start = marker.index;
    if (marker[0][0] === '`') {
      cursor = codeEnds.get(start) ?? markers.lastIndex;
      continue;
    }
    cursor = start + 1;
    if (isEscaped(text, start)) continue;
    if (text.startsWith('<!--', start)) {
      const close = text.indexOf('-->', start + 4);
      cursor = close === -1 ? text.length : close + 3;
      yield { kind: 'comment', start, end: cursor, closed: close !== -1 };
      continue;
    }
    const name = matchAt(TAG_NAME, text, start);
    if (!name) continue;
    const closing = Boolean(name[1]);
    cursor = start + name[0].length;
    while (cursor < text.length) {
      const end = matchAt(TAG_END, text, cursor);
      if (end) {
        cursor += end[0].length;
        if (!closing || !end[1]) yield { kind: 'tag', name: name[2].toLowerCase(), closing, start, end: cursor };
        break;
      }
      const attr = !closing && matchAt(ATTRIBUTE, text, cursor);
      if (!attr) break;
      cursor += attr[0].length;
      const equals = matchAt(EQUALS, text, cursor);
      if (!equals) continue;
      cursor += equals[0].length;
      const quote = text[cursor];
      if (quote === '"' || quote === "'") {
        const close = text.indexOf(quote, cursor + 1);
        if (close === -1) return;
        cursor = close + 1;
      } else {
        const value = matchAt(UNQUOTED, text, cursor);
        if (!value) break;
        cursor += value[0].length;
      }
    }
  }
}

/** Retain line breaks so lint findings keep their original line numbers. */
export function visibleHtmlText(text, codeEnds, omitHeadings = false) {
  const pieces = [];
  const lineBreaks = source => source.replace(/[^\r\n]+/g, '');
  let cursor = 0;
  let heading = null;
  for (const token of htmlTokens(text, codeEnds)) {
    const before = text.slice(cursor, token.start);
    pieces.push(heading ? lineBreaks(before) : before, lineBreaks(text.slice(token.start, token.end)));
    if (omitHeadings && token.kind === 'tag') {
      if (!token.closing && /^h[1-6]$/.test(token.name)) heading = token.name;
      else if (token.closing && token.name === heading) heading = null;
      if (token.name === 'br') pieces.push(' ');
    }
    cursor = token.end;
  }
  if (!cursor) return text;
  const tail = text.slice(cursor);
  return pieces.join('') + (heading ? lineBreaks(tail) : tail);
}
