import { describe, expect, it } from 'vitest';
import { parseCodexLimits, parseLiveLimits } from './codexLimits';

const event = (ts: string, primary: object, secondary: object) =>
  JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'token_count', rate_limits: { limit_id: 'codex', primary, secondary } } });

describe('parseCodexLimits', () => {
  it('reads the last limits of a session log by their window', () => {
    const text = [
      JSON.stringify({ timestamp: '2026-11-23T20:00:00Z', type: 'session_meta', payload: {} }),
      event('2026-11-23T20:05:00Z', { used_percent: 40, window_minutes: 300, resets_at: 1795500000 }, { used_percent: 10, window_minutes: 10080, resets_at: 1795900000 }),
      event('2026-11-23T20:10:00Z', { used_percent: 46, window_minutes: 300, resets_at: 1795500968 }, { used_percent: 18, window_minutes: 10080, resets_at: 1795935832 }),
      '{"timestamp":"2026-11-23T20:11:00Z","payload":{"rate_limits":', // cut off while writing
    ].join('\n');
    expect(parseCodexLimits(text)).toEqual({
      fiveHour: { pct: 46, resetsAt: 1795500968000 },
      sevenDay: { pct: 18, resetsAt: 1795935832000 },
      at: '2026-11-23T20:10:00Z',
    });
  });

  it('does not rely on which one Codex calls primary', () => {
    const text = event('2026-11-23T20:10:00Z', { used_percent: 18, window_minutes: 10080, resets_at: 2 }, { used_percent: 46, window_minutes: 300, resets_at: 1 });
    expect(parseCodexLimits(text)).toMatchObject({ fiveHour: { pct: 46 }, sevenDay: { pct: 18 } });
  });

  it('is null without limits', () => {
    expect(parseCodexLimits('{"payload":{}}\n')).toBeNull();
    expect(parseCodexLimits('')).toBeNull();
  });
});

describe('parseLiveLimits', () => {
  it('reads what codex app-server answers to account/rateLimits/read', () => {
    const result = {
      rateLimits: {
        limitId: 'codex',
        primary: { usedPercent: 0, windowDurationMins: 300, resetsAt: 1795938890 },
        secondary: { usedPercent: 18, windowDurationMins: 10080, resetsAt: 1795935833 },
        planType: 'plus',
      },
    };
    expect(parseLiveLimits(result, '2026-11-29T02:00:00Z')).toEqual({
      found: true,
      source: 'live',
      fiveHour: { pct: 0, resetsAt: 1795938890000 },
      sevenDay: { pct: 18, resetsAt: 1795935833000 },
      at: '2026-11-29T02:00:00Z',
      plan: 'plus',
    });
    expect(parseLiveLimits({}, 'x')).toBeNull();
    expect(parseLiveLimits(null, 'x')).toBeNull();
  });
});
