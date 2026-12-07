// What an episode used, per step and per provider, in the units each provider really counts: tokens for
// Claude Code and Codex (as their CLIs report them), credits for ElevenLabs and HeyGen. No money: the
// subscriptions are not billed per call, so a USD figure would only be a guess.
import type { CostEntry, EpisodeState, StepId } from './types';
import { STEPS } from './types';

export type UsageProvider = 'claude' | 'codex' | 'elevenlabs' | 'heygen' | 'other';

export interface UsageTotals {
  /** Calls recorded (Claude sessions, Codex images, clips, voice runs…). */
  calls: number;
  /** Sum of the tokens of the calls that reported them; null when none did. */
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number } | null;
  /** Calls that reported tokens (fewer than `calls` for runs from before tokens were recorded). */
  withTokens: number;
  credits: number | null;
  /** Some of the credits are AdFlow's estimate, not the provider's reading. */
  estimated: boolean;
}

export interface UsageRow {
  provider: UsageProvider;
  /** The provider as shown («Claude», «Codex», «ElevenLabs»…). */
  name: string;
  t: UsageTotals;
}

export interface EpisodeUsage {
  bySteps: { step: StepId; label: string; rows: UsageRow[] }[];
  /** One row per provider over the whole episode (credits of different providers never add up). */
  totals: UsageRow[];
}

const NAMES: Record<UsageProvider, string> = { claude: 'Claude', codex: 'Codex', elevenlabs: 'ElevenLabs', heygen: 'HeyGen', other: 'Otro' };
const ORDER: UsageProvider[] = ['claude', 'codex', 'elevenlabs', 'heygen', 'other'];

export function usageProvider(id: string): UsageProvider {
  if (id === 'claude-cli') return 'claude';
  if (id === 'codex-cli') return 'codex';
  if (id.startsWith('elevenlabs')) return 'elevenlabs';
  if (id.startsWith('heygen')) return 'heygen';
  return 'other';
}

/** Credits of an entry; older entries only had them in the label («Clip s1 · 3640 créditos»). */
function creditsOf(c: CostEntry): number | undefined {
  if (typeof c.credits === 'number') return c.credits;
  const m = /(\d[\d.,]*)\s*créditos/.exec(c.label);
  if (!m) return undefined;
  const n = Number(m[1].replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
}

export function usageTotals(entries: CostEntry[]): UsageTotals {
  const t: UsageTotals = { calls: entries.length, tokens: null, withTokens: 0, credits: null, estimated: false };
  for (const c of entries) {
    if (c.tokens) {
      const s = t.tokens ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
      t.tokens = {
        input: s.input + c.tokens.input,
        output: s.output + c.tokens.output,
        cacheRead: s.cacheRead + c.tokens.cacheRead,
        cacheWrite: s.cacheWrite + c.tokens.cacheWrite,
      };
      t.withTokens++;
    }
    const cr = creditsOf(c);
    if (cr !== undefined) {
      t.credits = (t.credits ?? 0) + cr;
      // An old label with «≈» was an estimate too.
      if (c.estimated || (c.credits === undefined && c.label.includes('≈'))) t.estimated = true;
    }
  }
  return t;
}

function rows(entries: CostEntry[]): UsageRow[] {
  return ORDER.map((p) => {
    const mine = entries.filter((c) => usageProvider(c.provider) === p);
    return { provider: p, name: NAMES[p], t: usageTotals(mine) };
  }).filter((r) => r.t.calls > 0);
}

export function episodeUsage(e: Pick<EpisodeState, 'costs'>): EpisodeUsage {
  const costs = e.costs ?? [];
  return {
    bySteps: STEPS.map((s) => ({ step: s.id, label: s.label, rows: rows(costs.filter((c) => c.step === s.id)) })).filter((s) => s.rows.length > 0),
    totals: rows(costs),
  };
}

/** New tokens of a total (input + written to the cache + output): what is not a cache read. */
export function freshTokens(t: UsageTotals['tokens']): number {
  return t ? t.input + t.cacheWrite + t.output : 0;
}
