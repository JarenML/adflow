import os from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false } }));
const { checkTeamConnection, createTeamEpisode } = await import('./teamAdmin');

/** Fails the first `failures` calls with the error, then answers; returns how many calls were made. */
function flaky(failures: number, error: () => Error) {
  const seen = { calls: 0 };
  vi.stubGlobal('fetch', async () => {
    if (++seen.calls <= failures) throw error();
    return new Response(JSON.stringify({ name: 'Ana', email: 'ana@panel.test' }), { status: 200 });
  });
  return seen;
}
const dnsDown = () => new TypeError('fetch failed', { cause: Object.assign(new Error('getaddrinfo ENOTFOUND panel.test'), { code: 'ENOTFOUND' }) });

beforeEach(() => {
  vi.useFakeTimers();
  process.env.ADFLOW_TEAM_URL = 'https://panel.test/';
  process.env.ADFLOW_TEAM_TOKEN = 'adflow_x';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Connection with the panel', () => {
  it('asks again when a read hits a momentary connection failure', async () => {
    const seen = flaky(2, dnsDown);
    const r = checkTeamConnection();
    await vi.runAllTimersAsync();
    expect((await r).name).toBe('Ana');
    expect(seen.calls).toBe(3);
  });

  it('gives up after the retries and says what failed', async () => {
    const seen = flaky(Infinity, dnsDown);
    const r = expect(checkTeamConnection()).rejects.toMatchObject({ status: 0, message: expect.stringContaining('ENOTFOUND') });
    await vi.runAllTimersAsync();
    await r;
    expect(seen.calls).toBe(3);
  });

  it('never repeats a write: it could create the episode twice', async () => {
    const seen = flaky(1, dnsDown);
    const input = { businessType: 'X', title: 't', summary: '', details: { before: '', after: '' } };
    await expect(createTeamEpisode(input)).rejects.toMatchObject({ status: 0 });
    expect(seen.calls).toBe(1);
  });

  it('does not wait again after a timeout', async () => {
    const seen = flaky(1, () => new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
    await expect(checkTeamConnection()).rejects.toThrow(/no respondió a tiempo/);
    expect(seen.calls).toBe(1);
  });
});
