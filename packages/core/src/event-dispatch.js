/**
 * Code / Data Split Event Sanitizer for Autonomous Repository Dispatch
 * Adapted from KKKKhazix/agent-autoloop (MIT, commit ad0384f)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */

export const ALLOWED_EVENT_FIELDS = Object.freeze([
  'id',
  'type',
  'subject',
  'summary',
  'detail',
  'link',
  'hops'
]);

export const DISALLOWED_CONTROL_FIELDS = Object.freeze([
  'cwd',
  'agent',
  'access',
  'exec',
  'bypass',
  'system',
  'cmd',
  'shell'
]);

export const EVENT_TYPE_REGEX = /^[a-z][a-z0-9_.-]{0,63}$/;
export const EVENT_SUBJECT_REGEX = /^[A-Za-z0-9#._:\/@-]*$/;
export const EVENT_LINK_REGEX = /^https?:\/\/[\x21-\x7e]+$/;

const LIMITS = {
  id: 200,
  subject: 100,
  summary: 200,
  detail: 4000,
  link: 500
};

/**
 * Sanitizes an incoming event for autonomous agent dispatch.
 * Enforces the Code / Data split: rejects unauthorized control keys (cwd, agent, access)
 * and restricts subject/link to strict character sets to prevent prompt injection.
 * 
 * @param {unknown} input Raw event object
 * @returns {{ valid: boolean, event?: object, rejectedReason?: string }}
 */
export function sanitizeEventDispatch(input) {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { valid: false, rejectedReason: 'Event must be a JSON object.' };
  }

  const raw = /** @type {Record<string, unknown>} */ (input);
  const keys = Object.keys(raw);

  // Check 1: Disallowed control fields
  for (const field of keys) {
    if (DISALLOWED_CONTROL_FIELDS.includes(field.toLowerCase())) {
      return {
        valid: false,
        rejectedReason: `Event contains disallowed privileged control field '${field}'. Rules decide execution parameters, not events.`
      };
    }
  }

  // Check 2: Unrecognized fields
  for (const field of keys) {
    if (!ALLOWED_EVENT_FIELDS.includes(field)) {
      return {
        valid: false,
        rejectedReason: `Unrecognized event field '${field}'. Allowed fields: ${ALLOWED_EVENT_FIELDS.join(', ')}.`
      };
    }
  }

  // Check 3: Required string fields: id and type
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id) return { valid: false, rejectedReason: 'Missing or empty event id.' };
  if ([...id].length > LIMITS.id) return { valid: false, rejectedReason: `Event id exceeds ${LIMITS.id} characters.` };

  const type = typeof raw.type === 'string' ? raw.type.trim() : '';
  if (!type) return { valid: false, rejectedReason: 'Missing or empty event type.' };
  if (!EVENT_TYPE_REGEX.test(type)) {
    return {
      valid: false,
      rejectedReason: `Invalid event type '${type}'. Type must start with a lowercase letter and contain only [a-z0-9_.-] up to 64 chars.`
    };
  }

  // Check 4: Optional fields
  const subject = typeof raw.subject === 'string' ? raw.subject.trim() : '';
  if ([...subject].length > LIMITS.subject) {
    return { valid: false, rejectedReason: `Event subject exceeds ${LIMITS.subject} characters.` };
  }
  if (subject && !EVENT_SUBJECT_REGEX.test(subject)) {
    return {
      valid: false,
      rejectedReason: `Invalid characters in event subject. Subject is an identifier and may only contain [A-Za-z0-9#._:/@-]. Untrusted natural language belongs in summary or detail.`
    };
  }

  const summary = typeof raw.summary === 'string' ? raw.summary : '';
  if ([...summary].length > LIMITS.summary) {
    return { valid: false, rejectedReason: `Event summary exceeds ${LIMITS.summary} characters.` };
  }

  const detail = typeof raw.detail === 'string' ? raw.detail : '';
  if ([...detail].length > LIMITS.detail) {
    return { valid: false, rejectedReason: `Event detail exceeds ${LIMITS.detail} characters.` };
  }

  const link = typeof raw.link === 'string' ? raw.link.trim() : '';
  if (link) {
    if ([...link].length > LIMITS.link) {
      return { valid: false, rejectedReason: `Event link exceeds ${LIMITS.link} characters.` };
    }
    if (!EVENT_LINK_REGEX.test(link)) {
      return { valid: false, rejectedReason: 'Event link must be a valid ASCII http or https URL.' };
    }
  }

  // Check 5: Hops
  let hops = 0;
  if (raw.hops !== undefined) {
    if (typeof raw.hops !== 'number' || !Number.isSafeInteger(raw.hops) || raw.hops < 0) {
      return { valid: false, rejectedReason: 'Event hops must be a non-negative safe integer.' };
    }
    hops = raw.hops;
  }

  return {
    valid: true,
    event: {
      id,
      type,
      subject,
      summary,
      detail,
      link,
      hops
    }
  };
}
