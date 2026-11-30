/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * Offsets for inline Markdown links, images and reference images. Pair delimiters once
 * so an unfinished label or destination never causes repeated scans of the remaining text.
 */
export function markdownLinks(text) {
  const labels = [];
  const brackets = [];
  const parens = [];
  const targets = new Map();
  const ends = new Map();
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\') { i++; continue; }
    if (ch === '[') {
      const label = { start: i, image: text[i - 1] === '!' };
      labels.push(label);
      brackets.push(label);
    } else if (ch === ']' && brackets.length) {
      const label = brackets.pop();
      label.close = i;
      ends.set(label.start, i);
    } else if (ch === '(') {
      parens.push({ start: i });
      if (text[i - 1] === ']') {
        let open = i + 1;
        while (open < text.length && /\s/.test(text[open])) open++;
        if (text[open] === '<') {
          let end = open + 1;
          while (end < text.length && !/[<>\r\n]/.test(text[end])) end += text[end] === '\\' ? 2 : 1;
          if (text[end] === '>') i = end;
        }
      }
    } else if (ch === ')' && parens.length) {
      const target = parens.pop();
      target.end = i;
      targets.set(target.start, target);
    } else if ((ch === '"' || ch === "'") && /\s/.test(text[i - 1]) &&
               parens.length && text[parens.at(-1).start - 1] === ']') {
      // A quoted title can itself contain parentheses. Only skip a complete title.
      let end = i + 1;
      while (end < text.length && text[end] !== ch) end += text[end] === '\\' ? 2 : 1;
      if (end >= text.length) continue;
      let after = end + 1;
      while (after < text.length && /\s/.test(text[after])) after++;
      if (text[after] === ')') {
        let start = i;
        while (start > parens.at(-1).start + 1 && /\s/.test(text[start - 1])) start--;
        parens.at(-1).title = start;
        i = after - 1;
      }
    }
  }
  const links = [];
  for (const label of labels) {
    if (label.close === undefined) continue;
    const start = label.close + 1;
    const target = targets.get(start);
    if (target) links.push({ ...label, target, end: target.end + 1 });
    else if (label.image && ends.has(start)) links.push({ ...label, end: ends.get(start) + 1 });
  }
  return links;
}

export function destination(text, target) {
  const raw = text.slice(target.start + 1, target.title ?? target.end).trim();
  return raw.startsWith('<') && raw.endsWith('>') ? raw.slice(1, -1) : raw;
}
