/**
 * Autonomous Agent Receipt Protocol (agent-autoloop block)
 * Adapted from KKKKhazix/agent-autoloop (MIT, commit ad0384f)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */

export const AGENT_RECEIPT_BLOCK_REGEX = /```agent-autoloop[ \t]*\r?\n([\s\S]*?)```/g;

/**
 * Parses an agent receipt from a final message string.
 * Extracts the ```agent-autoloop code block and parses its JSON structure.
 * 
 * @param {string} text Raw message text
 * @returns {{ hasReceipt: boolean, receipt: { ask?: any[], notice?: any[], resolve?: any[], later?: any[], events?: any[] } | null, error?: string }}
 */
export function parseAgentReceipt(text) {
  if (!text || typeof text !== 'string') {
    return { hasReceipt: false, receipt: null };
  }

  // Reset regex state
  AGENT_RECEIPT_BLOCK_REGEX.lastIndex = 0;
  const match = AGENT_RECEIPT_BLOCK_REGEX.exec(text);

  if (!match) {
    return { hasReceipt: false, receipt: null };
  }

  const jsonStr = match[1].trim();
  if (!jsonStr) {
    return { hasReceipt: true, receipt: null, error: 'Empty agent-autoloop receipt block.' };
  }

  try {
    const parsed = JSON.parse(jsonStr);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { hasReceipt: true, receipt: null, error: 'Receipt must be a JSON object.' };
    }

    const receipt = {};
    if (Array.isArray(parsed.ask)) receipt.ask = parsed.ask;
    if (Array.isArray(parsed.notice)) receipt.notice = parsed.notice;
    if (Array.isArray(parsed.resolve)) receipt.resolve = parsed.resolve;
    if (Array.isArray(parsed.later)) receipt.later = parsed.later;
    if (Array.isArray(parsed.events)) receipt.events = parsed.events;

    return { hasReceipt: true, receipt };
  } catch (err) {
    return { hasReceipt: true, receipt: null, error: `Malformed receipt JSON: ${err.message}` };
  }
}

/**
 * Formats a structured receipt object into a canonical markdown code block.
 * 
 * @param {{ ask?: any[], notice?: any[], resolve?: any[], later?: any[], events?: any[] }} receipt
 * @returns {string} Formatted markdown block
 */
export function formatAgentReceipt(receipt) {
  if (!receipt || typeof receipt !== 'object') {
    return '';
  }

  const clean = {};
  if (receipt.ask && receipt.ask.length > 0) clean.ask = receipt.ask;
  if (receipt.notice && receipt.notice.length > 0) clean.notice = receipt.notice;
  if (receipt.resolve && receipt.resolve.length > 0) clean.resolve = receipt.resolve;
  if (receipt.later && receipt.later.length > 0) clean.later = receipt.later;
  if (receipt.events && receipt.events.length > 0) clean.events = receipt.events;

  if (Object.keys(clean).length === 0) {
    return '';
  }

  return '```agent-autoloop\n' + JSON.stringify(clean, null, 2) + '\n```';
}

/**
 * Extracts the single first-line conclusion from an agent message,
 * stripping away any ```agent-autoloop receipt blocks.
 * 
 * @param {string} text Raw message text
 * @returns {string} The first non-empty conclusion line
 */
export function extractFinalConclusion(text) {
  if (!text || typeof text !== 'string') return '';

  const withoutBlock = text.replace(AGENT_RECEIPT_BLOCK_REGEX, '').trim();
  const lines = withoutBlock.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) return '';

  // Clean common markdown decorations (bullets, bold, headings)
  return lines[0].replace(/^[#>*\-\s]+/, '').replace(/\*\*/g, '').trim();
}
