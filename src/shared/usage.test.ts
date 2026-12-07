import { describe, expect, it } from 'vitest';
import type { CostEntry } from './types';
import { episodeUsage, freshTokens } from './usage';

const at = '2026-12-07T10:00:00Z';
const tk = (input: number, output: number, cacheRead = 0, cacheWrite = 0) => ({ input, output, cacheRead, cacheWrite });

describe('episodeUsage', () => {
  const costs: CostEntry[] = [
    { at, step: 'script', provider: 'claude-cli', label: 'Guion', usd: 0.82, tokens: tk(100, 2000, 50_000, 10_000) },
    { at, step: 'images', provider: 'claude-cli', label: 'Prompts', tokens: tk(10, 500, 20_000, 1000) },
    { at, step: 'images', provider: 'codex-cli', label: 'Imagen s1', tokens: tk(8000, 40, 12_000) },
    { at, step: 'images', provider: 'codex-cli', label: 'Imagen s2' }, // from before tokens were recorded
    { at, step: 'videos', provider: 'elevenlabs-mcp', label: 'Clip s1 · 3,640 créditos' }, // old entry: credits only in the label
    { at, step: 'videos', provider: 'elevenlabs-video', label: 'Clip s2 · ≈ 3640 créditos', credits: 3640, estimated: true },
    { at, step: 'voice', provider: 'heygen-voice', label: 'Voz del narrador (HeyGen) · 4 créditos premium', credits: 4 },
  ];
  const u = episodeUsage({ costs });

  it('splits every step by provider, in step order', () => {
    expect(u.bySteps.map((s) => [s.step, s.rows.map((r) => r.provider)])).toEqual([
      ['script', ['claude']],
      ['images', ['claude', 'codex']],
      ['videos', ['elevenlabs']],
      ['voice', ['heygen']],
    ]);
  });

  it('adds up tokens of the calls that reported them, and says how many did', () => {
    const codex = u.bySteps.find((s) => s.step === 'images')!.rows.find((r) => r.provider === 'codex')!;
    expect(codex.t).toMatchObject({ calls: 2, withTokens: 1, tokens: tk(8000, 40, 12_000), credits: null });
  });

  it('adds up credits, reading old labels, and marks estimates', () => {
    const el = u.totals.find((r) => r.provider === 'elevenlabs')!;
    expect(el.t).toMatchObject({ calls: 2, credits: 7280, estimated: true, tokens: null });
    expect(u.totals.find((r) => r.provider === 'heygen')!.t).toMatchObject({ credits: 4, estimated: false });
  });

  it('totals per provider; fresh tokens leave the cache reads out', () => {
    const claude = u.totals.find((r) => r.provider === 'claude')!;
    expect(claude.t.tokens).toEqual(tk(110, 2500, 70_000, 11_000));
    expect(freshTokens(claude.t.tokens)).toBe(110 + 11_000 + 2500);
  });

  it('is empty without costs', () => {
    expect(episodeUsage({ costs: [] })).toEqual({ bySteps: [], totals: [] });
  });
});
