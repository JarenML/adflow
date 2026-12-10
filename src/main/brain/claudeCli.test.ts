import { describe, expect, it, vi } from 'vitest';

vi.mock('../proc', () => ({ startCli: vi.fn() }));
vi.mock('./claudeLimits', () => ({ limitsReported: vi.fn(), runEnded: vi.fn(), runStarted: vi.fn() }));

import { tokensOf } from './claudeCli';

describe('tokensOf', () => {
  it('adds up every model of the session (modelUsage), as Claude Code reports it', () => {
    const modelUsage = {
      'claude-opus-5-5': { inputTokens: 120, outputTokens: 3400, cacheReadInputTokens: 900_000, cacheCreationInputTokens: 45_000, costUSD: 1.2 },
      'claude-haiku-5-5': { inputTokens: 2, outputTokens: 4, cacheReadInputTokens: 24_783, cacheCreationInputTokens: 12_701 },
    };
    const lastTurn = { input_tokens: 2, output_tokens: 4, cache_read_input_tokens: 24_783, cache_creation_input_tokens: 12_701 };
    expect(tokensOf(lastTurn, modelUsage)).toEqual({ input: 122, output: 3404, cacheRead: 924_783, cacheWrite: 57_701 });
  });

  it('falls back to usage without modelUsage', () => {
    expect(tokensOf({ input_tokens: 5, output_tokens: 6, cache_read_input_tokens: 7, cache_creation_input_tokens: 8 })).toEqual({
      input: 5,
      output: 6,
      cacheRead: 7,
      cacheWrite: 8,
    });
    expect(tokensOf(undefined, {})).toBeUndefined();
  });
});
