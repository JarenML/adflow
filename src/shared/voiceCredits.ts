// What a narrator run costs in ElevenLabs credits, and how far a credit limit lets it go.
// eleven_v3 (the model AdFlow uses) charges 1 credit per character sent, tags included.

export const ELEVEN_CREDITS_PER_CHAR = 1;

/** Default limit per run when the episode has none: a full ~45 s video is ~400–600 credits. */
export const DEFAULT_VOICE_CREDIT_LIMIT = 1000;

export function lineCredits(text: string): number {
  return Math.ceil(text.length * ELEVEN_CREDITS_PER_CHAR);
}

/**
 * HeyGen Voice: every request is charged on its own, at least 1 premium credit (1 per started
 * 1,000 characters). Measured: 10 lines of 24–67 characters cost 10 credits (976 → 966).
 */
export const HEYGEN_CHARS_PER_CREDIT = 1000;

/** Premium credits one line costs on HeyGen (one request): at least 1. */
export function heygenLineCredits(text: string): number {
  return Math.max(1, Math.ceil(text.length / HEYGEN_CHARS_PER_CREDIT));
}

/** Default HeyGen limit per run, in premium credits. */
export const DEFAULT_HEYGEN_CREDIT_LIMIT = 2;

export interface HeygenPlan {
  /** Characters of all the lines. */
  chars: number;
  /** Premium credits of all the lines. */
  credits: number;
  /** Premium credits of the lines that fit under the limit. */
  allowedCredits: number;
  /** How many lines fit, in order. */
  fits: number;
}

/** Pure: lines in order while their credits stay within the limit; stops at the first that doesn't. */
export function planHeygenRun(texts: string[], limitCredits: number): HeygenPlan {
  let chars = 0;
  let credits = 0;
  let allowedCredits = 0;
  let fits = 0;
  let stopped = false;
  for (const t of texts) {
    const c = heygenLineCredits(t);
    chars += t.length;
    credits += c;
    if (!stopped && allowedCredits + c <= limitCredits) {
      allowedCredits += c;
      fits++;
    } else stopped = true;
  }
  return { chars, credits, allowedCredits, fits };
}

export interface VoicePlan {
  /** Credits of all the lines. */
  total: number;
  /** Credits of the lines that fit under the limit (in order, stopping at the first that doesn't). */
  allowed: number;
  /** How many lines fit, in order. */
  fits: number;
}

/** Pure: goes line by line and stops at the first one that would pass the limit. */
export function planVoiceRun(texts: string[], limit: number): VoicePlan {
  let allowed = 0;
  let fits = 0;
  let stopped = false;
  let total = 0;
  for (const t of texts) {
    const c = lineCredits(t);
    total += c;
    if (!stopped && allowed + c <= limit) {
      allowed += c;
      fits++;
    } else stopped = true;
  }
  return { total, allowed, fits };
}
