/**
 * @fileoverview RepoKeel Core Diagram Lint — Mermaid blocks and SVG diagrams
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { markdownContainerLine } from '@repokeel/governance';
import { scanFences } from './markdown-gfm.js';

function* mermaidBlocks(content) {
  const { lines, fences } = scanFences(content, undefined, markdownContainerLine);
  for (const fence of fences) {
    if (fence.endLine && fence.info.toLowerCase() === 'mermaid') {
      yield lines.slice(fence.line, fence.endLine - 1).map(line => markdownContainerLine(line, {}).line);
    }
  }
}

export function hasArchitectureDiagram(content) {
  for (const lines of mermaidBlocks(content)) {
    if (lines.some(line => /^\s*(?:flowchart|graph|sequenceDiagram|classDiagram|stateDiagram)\b/i.test(line))) return true;
  }
  return false;
}

/**
 * Lints fenced Mermaid blocks for common syntax errors and keyword collisions.
 * @param {string} content 
 * @returns {Array<{ line: number, rule: string, message: string }>}
 */
export function lintMermaidBlocks(content) {
  const findings = [];
  const RESERVED_WORDS = new Set([
    'note', 'end', 'loop', 'alt', 'opt', 'par', 'and', 'else',
    'activate', 'deactivate', 'class', 'state', 'click', 'link'
  ]);

  for (const lines of mermaidBlocks(content)) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || line.startsWith('%%')) continue;

      // Check bare reserved words as node IDs (e.g., "note[Some text]" or "end --> something")
      const bareNodeMatch = line.match(/^([a-zA-Z0-9_]+)\s*(\[|\(|\{|\-\->|-->)/);
      if (bareNodeMatch) {
        const nodeId = bareNodeMatch[1].toLowerCase();
        if (RESERVED_WORDS.has(nodeId)) {
          findings.push({
            line: i + 2,
            rule: 'RESERVED_KEYWORD_NODE_ID',
            message: `Mermaid node ID '${bareNodeMatch[1]}' collides with reserved keyword '${nodeId}'. Use an alias or rename the node.`
          });
        }
      }

      // Check unquoted parentheses in node labels, e.g. A[calls foo(bar)]
      const labels = [...line.matchAll(/\[([^\[\]]*)\]/g)].map(match => match[1]);
      if (labels.some(label => !label.includes('"') && label.indexOf('(') >= 0 && label.indexOf(')', label.indexOf('(') + 1) >= 0)) {
        findings.push({
          line: i + 2,
          rule: 'UNQUOTED_PARENTHESES_IN_LABEL',
          message: `Label with parentheses must be enclosed in double quotes: ${line}`
        });
      }

      // Check semicolons inside node labels
      if (labels.some(label => label.includes(';'))) {
        findings.push({
          line: i + 2,
          rule: 'SEMICOLON_IN_LABEL',
          message: `Labels must not contain semicolons (;): ${line}`
        });
      }

      // Check edge marker prefix collisions (e.g. node starting with o- or x-)
      if (/^[ox]\-[a-zA-Z0-9_]+/i.test(line)) {
        findings.push({
          line: i + 2,
          rule: 'EDGE_MARKER_COLLISION',
          message: `Node ID cannot start with 'o-' or 'x-' (collides with edge markers): ${line}`
        });
      }
    }
  }

  return findings;
}

/**
 * Extracts attribute value supporting double, single, or unquoted values.
 * Adapted from cathrynlavery/diagram-design PR #484.
 * @param {string} tagStr 
 * @param {string} attrName 
 * @returns {string | null}
 */
export function getSvgAttribute(tagStr, attrName) {
  if (!tagStr) return null;
  const regex = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tagStr.match(regex);
  if (!m) return null;
  return m[1] !== undefined ? m[1] : (m[2] !== undefined ? m[2] : m[3]);
}

/** Only rendered elements can supply a background or extend the diagram geometry. */
function* visibleSvgTags(svgContent) {
  const hidden = [];
  const tags = /<(\/?)([a-zA-Z0-9]+)\b([^<>]*)>/gi;
  for (const [, closing, name, attrs] of svgContent.matchAll(tags)) {
    const tag = name.toLowerCase();
    if (tag === 'defs' || tag === 'style') {
      if (closing && hidden.at(-1) === tag) hidden.pop();
      else if (!closing && !attrs.trimEnd().endsWith('/')) hidden.push(tag);
    } else if (!hidden.length) {
      yield { tag, attrs, closing };
    }
  }
}

function hasTransformDeclaration(css) {
  const pieces = [];
  let cursor = 0;
  for (;;) {
    const start = css.indexOf('/*', cursor);
    if (start < 0) { pieces.push(css.slice(cursor)); break; }
    pieces.push(css.slice(cursor, start), ' ');
    const end = css.indexOf('*/', start + 2);
    if (end < 0) break;
    cursor = end + 2;
  }
  return pieces.join('').split(';').some(declaration => {
    const colon = declaration.indexOf(':');
    return colon >= 0 && declaration.slice(0, colon).trim().toLowerCase() === 'transform' &&
      declaration.slice(colon + 1).trim().length > 0;
  });
}

/**
 * Lints SVG markup against deterministic house style, safety, and theme-resilience rules.
 * Adapted from bybit-exchange/svg-diagram and cathrynlavery/diagram-design.
 * @param {string} svgContent 
 * @param {string} [filePath] 
 * @returns {Array<{ line: number, rule: string, severity: 'error' | 'warning', message: string, repair?: string }>}
 */
export function lintSvgContent(svgContent, filePath = 'diagram.svg') {
  const findings = [];
  if (!svgContent || typeof svgContent !== 'string') {
    return [{ line: 1, rule: 'SVG_EMPTY', severity: 'error', message: 'SVG content is empty or invalid' }];
  }

  const lines = svgContent.split('\n');

  // 1. Root <svg> element
  const svgTagMatch = svgContent.match(/<svg\b([^>]*)>/i);
  if (!svgTagMatch) {
    return [{ line: 1, rule: 'SVG_ROOT_MISSING', severity: 'error', message: 'No root <svg> element found' }];
  }

  const svgAttrs = svgTagMatch[1];
  const filename = String(filePath).split(/[\\/]/).at(-1);
  const isBrandAsset = /^(logo|icon|badge|brand|avatar|favicon).*\.svg$/i.test(filename) ||
    ['id', 'class'].some(name => /logo|brand|icon|badge/i.test(getSvgAttribute(svgAttrs, name) || ''));
  const rawViewBox = getSvgAttribute(svgAttrs, 'viewBox');
  let viewBoxBox = null;
  if (!rawViewBox) {
    findings.push({
      line: 1,
      rule: 'VIEWBOX_MISSING',
      severity: 'error',
      message: 'Root <svg> element must declare a viewBox attribute.',
      repair: 'Add viewBox="0 0 [width] [height]" to <svg>'
    });
  } else {
    const parts = rawViewBox.trim().split(/[\s,]+/).map(Number);
    if (parts.length !== 4 || parts.some(isNaN)) {
      findings.push({
        line: 1,
        rule: 'VIEWBOX_MALFORMED',
        severity: 'error',
        message: `viewBox="${rawViewBox}" must contain four numbers (minX, minY, width, height).`
      });
    } else {
      viewBoxBox = { minX: parts[0], minY: parts[1], width: parts[2], height: parts[3] };
      if (viewBoxBox.width > 0 && viewBoxBox.height > 0) {
        if (!isBrandAsset && (viewBoxBox.width % 4 !== 0 || viewBoxBox.height % 4 !== 0)) {
          findings.push({
            line: 1,
            rule: 'VIEWBOX_GRID_INDIVISIBLE',
            severity: 'warning',
            message: `viewBox width (${viewBoxBox.width}) or height (${viewBoxBox.height}) is not divisible by 4. Editorial design standards require 4px grid canvas dimensions.`,
            repair: 'Round viewBox width and height to multiples of 4'
          });
        }
      }
    }
  }

  // 2. XML character escaping
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const textMatch = line.match(/<text\b[^>]*>([\s\S]*?)<\/text>/i);
    if (textMatch) {
      const textInner = textMatch[1];
      if (/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(textInner)) {
        findings.push({
          line: i + 1,
          rule: 'XML_UNESCAPED_AMPERSAND',
          severity: 'error',
          message: `Unescaped '&' found inside <text> element. Must be escaped as '&amp;'.`,
          repair: 'Replace & with &amp;'
        });
      }
      if (/[<>]/.test(textInner)) {
        findings.push({
          line: i + 1,
          rule: 'XML_UNESCAPED_ANGLE_BRACKET',
          severity: 'error',
          message: `Unescaped '<' or '>' found inside <text> element. Must be escaped as '&lt;' or '&gt;'.`,
          repair: 'Replace < with &lt; and > with &gt;'
        });
      }
    }
  }

  // 3. Marker elements markerUnits
  const markerRegex = /<marker\b([^>]*)>/gi;
  let mMatch;
  while ((mMatch = markerRegex.exec(svgContent)) !== null) {
    const markerAttrs = mMatch[1];
    const markerUnits = getSvgAttribute(markerAttrs, 'markerUnits');
    if (!markerUnits || markerUnits.toLowerCase() !== 'userspaceonuse') {
      findings.push({
        line: 1,
        rule: 'MARKER_UNITS_MISSING_USERSPACE',
        severity: 'warning',
        message: '<marker> element should specify markerUnits="userSpaceOnUse" to avoid arrowhead ballooning with stroke-width.',
        repair: 'Add markerUnits="userSpaceOnUse" to <marker>'
      });
    }
  }

  // 4. Light background fallback (technical diagrams require card fallback; brand assets/logos are exempt)
  if (!isBrandAsset) {
    for (const { tag, attrs, closing } of visibleSvgTags(svgContent)) {
      if (closing || !/^(rect|circle|ellipse|path|polygon|g|text)$/.test(tag)) continue;
      const fill = getSvgAttribute(attrs, 'fill');
      const width = getSvgAttribute(attrs, 'width');
      if (tag !== 'rect' || (!fill && width !== '100%' && !width)) {
        findings.push({
          line: 1,
          rule: 'LIGHT_BG_FALLBACK_MISSING',
          severity: 'warning',
          message: 'SVG diagram should include a background <rect> canvas card as its first element to guarantee readability on GitHub dark mode.',
          repair: 'Add <rect width="100%" height="100%" fill="#ffffff" rx="8"/> before diagram content'
        });
      }
      break;
    }
  }

  // 5. Font stack
  const hasFontFamily = /font-family|'PingFang SC'|system-ui|sans-serif/i.test(svgContent);
  if (!hasFontFamily && /<text\b/i.test(svgContent)) {
    findings.push({
      line: 1,
      rule: 'FONT_STACK_MISSING',
      severity: 'warning',
      message: 'SVG with text elements should declare a font-family stack in <style> or attributes with system fallbacks.',
      repair: "Add <style>text { font-family: 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', system-ui, sans-serif; }</style>"
    });
  }

  // 6. Box shadows ban (editorial diagram design standard)
  if (/feDropShadow|\bdrop-shadow\b/i.test(svgContent)) {
    findings.push({
      line: 1,
      rule: 'BOX_SHADOW_DISALLOWED',
      severity: 'warning',
      message: 'SVG diagram uses raster box shadows or feDropShadow filter. Editorial design standards prohibit drop shadows; use clean hairline borders instead.',
      repair: 'Remove filter and use stroke="#e2e8f0" stroke-width="1.5"'
    });
  }

  // 7. ViewBox boundary overflow check (adapted from cathrynlavery/diagram-design PR #408)
  if (viewBoxBox && viewBoxBox.width > 0 && viewBoxBox.height > 0) {
    const tolerance = 2.0;
    const maxX = viewBoxBox.minX + viewBoxBox.width + tolerance;
    const maxY = viewBoxBox.minY + viewBoxBox.height + tolerance;
    const minX = viewBoxBox.minX - tolerance;
    const minY = viewBoxBox.minY - tolerance;

    const transformStack = [];
    for (const { tag, attrs, closing } of visibleSvgTags(svgContent)) {
      if (closing) {
        if (tag === 'g' && transformStack.length > 0) {
          transformStack.pop();
        }
        continue;
      }

      if (tag === 'g') {
        const transformAttr = getSvgAttribute(attrs, 'transform') || '';
        const translate = /translate\(([^()]*)\)/i.exec(transformAttr);
        const coordinates = translate?.[1].trim().replace(',', ' ').split(/\s+/);
        const valid = coordinates?.length <= 2 && coordinates.every(value => /^-?[\d.]+$/.test(value));
        const tx = valid ? parseFloat(coordinates[0]) : 0;
        const ty = valid && coordinates.length === 2 ? parseFloat(coordinates[1]) : 0;
        transformStack.push({ tx, ty });
        continue;
      }

      let currentTx = 0;
      let currentTy = 0;
      for (const tr of transformStack) {
        currentTx += tr.tx;
        currentTy += tr.ty;
      }

      const display = getSvgAttribute(attrs, 'display');
      const ariaHidden = getSvgAttribute(attrs, 'aria-hidden');
      if (display === 'none' || ariaHidden === 'true') continue;

      if (tag === 'rect') {
        const rawW = getSvgAttribute(attrs, 'width');
        const rawH = getSvgAttribute(attrs, 'height');
        if (!rawW || !rawH || rawW.includes('%') || rawH.includes('%')) continue;
        const x = parseFloat(getSvgAttribute(attrs, 'x') || '0') + currentTx;
        const y = parseFloat(getSvgAttribute(attrs, 'y') || '0') + currentTy;
        const w = parseFloat(rawW);
        const h = parseFloat(rawH);
        if (isNaN(x) || isNaN(y) || isNaN(w) || isNaN(h) || (w <= 0 && h <= 0)) continue;

        if (x < minX || y < minY || (x + w) > maxX || (y + h) > maxY) {
          findings.push({
            line: 1,
            rule: 'SVG_ELEMENT_OUTSIDE_VIEWBOX',
            severity: 'error',
            message: `<rect> with bounds [x:${x}, y:${y}, w:${w}, h:${h}] paints outside viewBox [${viewBoxBox.minX}, ${viewBoxBox.minY}, ${viewBoxBox.width}, ${viewBoxBox.height}] and will be clipped.`,
            repair: 'Expand viewBox dimensions or reposition the <rect> inside the canvas.'
          });
        }
      } else if (tag === 'circle') {
        const cx = parseFloat(getSvgAttribute(attrs, 'cx') || '0') + currentTx;
        const cy = parseFloat(getSvgAttribute(attrs, 'cy') || '0') + currentTy;
        const r = parseFloat(getSvgAttribute(attrs, 'r') || '0');
        if (isNaN(cx) || isNaN(cy) || isNaN(r) || r <= 0) continue;

        if ((cx - r) < minX || (cy - r) < minY || (cx + r) > maxX || (cy + r) > maxY) {
          findings.push({
            line: 1,
            rule: 'SVG_ELEMENT_OUTSIDE_VIEWBOX',
            severity: 'error',
            message: `<circle> with bounds [cx:${cx}, cy:${cy}, r:${r}] paints outside viewBox and will be clipped.`,
            repair: 'Expand viewBox dimensions or reposition the <circle> inside the canvas.'
          });
        }
      } else if (tag === 'line') {
        const x1 = parseFloat(getSvgAttribute(attrs, 'x1') || '0') + currentTx;
        const y1 = parseFloat(getSvgAttribute(attrs, 'y1') || '0') + currentTy;
        const x2 = parseFloat(getSvgAttribute(attrs, 'x2') || '0') + currentTx;
        const y2 = parseFloat(getSvgAttribute(attrs, 'y2') || '0') + currentTy;
        if (isNaN(x1) || isNaN(y1) || isNaN(x2) || isNaN(y2)) continue;

        if (Math.min(x1, x2) < minX || Math.min(y1, y2) < minY || Math.max(x1, x2) > maxX || Math.max(y1, y2) > maxY) {
          findings.push({
            line: 1,
            rule: 'SVG_ELEMENT_OUTSIDE_VIEWBOX',
            severity: 'error',
            message: `<line> from (${x1},${y1}) to (${x2},${y2}) paints outside viewBox and will be clipped.`,
            repair: 'Expand viewBox dimensions or shorten the line.'
          });
        }
      } else if (tag === 'text') {
        const x = parseFloat(getSvgAttribute(attrs, 'x') || '0') + currentTx;
        const y = parseFloat(getSvgAttribute(attrs, 'y') || '0') + currentTy;
        if (!isNaN(x) && !isNaN(y)) {
          if (x < minX || y < minY || x > maxX || y > maxY) {
            findings.push({
              line: 1,
              rule: 'SVG_ELEMENT_OUTSIDE_VIEWBOX',
              severity: 'error',
              message: `<text> anchor at (${x},${y}) lies outside viewBox and will be clipped.`,
              repair: 'Position text within viewBox boundaries.'
            });
          }
        }
      }
    }
  }

  // 8. Rejection of inline CSS transforms on projected geometry (adapted from cathrynlavery/diagram-design PR #467)
  const styles = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let hasTransform = false;
  for (const match of svgContent.matchAll(styles)) {
    if (hasTransformDeclaration(match[1] ?? match[2])) { hasTransform = true; break; }
  }
  if (hasTransform) {
    findings.push({
      line: 1,
      rule: 'SVG_PROJECTED_CSS_TRANSFORM',
      severity: 'warning',
      message: 'Inline CSS transform property detected on SVG element. Avoid inline style="transform:..."; use native SVG transform attributes or compute projected geometry directly.',
      repair: 'Convert inline CSS transform to native transform attribute or compute projected coordinates directly.'
    });
  }

  return findings;
}
