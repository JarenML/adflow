import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { McpServer } from '@shared/api';
import { heygenInUse } from '@shared/heygen';
import { apiSpeech, apiVoices } from './heygenApi';

const srv = (name: string, status: McpServer['status']): McpServer => ({ name, target: '', status });

describe('which HeyGen connection is used', () => {
  const both = [srv('claude.ai HeyGen', 'connected'), srv('heygen', 'connected')];
  it('the first one, otherwise the other MCP way; the key only when it goes first', () => {
    expect(heygenInUse('connector', both, true)).toBe('connector');
    expect(heygenInUse('mcp', both, true)).toBe('mcp');
    expect(heygenInUse('api', both, true)).toBe('api');
    expect(heygenInUse('api', both, false)).toBe('connector');
    expect(heygenInUse('connector', [srv('claude.ai HeyGen', 'auth'), srv('heygen', 'connected')], true)).toBe('mcp');
    expect(heygenInUse('mcp', [srv('claude.ai HeyGen', 'connected')], true)).toBe('connector');
    expect(heygenInUse('connector', [], true)).toBeUndefined();
    expect(heygenInUse('connector', null, true)).toBeUndefined();
  });
});

describe('HeyGen with the API key', () => {
  afterEach(() => vi.unstubAllGlobals());
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  /** A fake HeyGen: `tts` answers each speech request by its text. */
  const fake = (tts: (text: string) => Response | Error) => {
    const sent: string[] = [];
    let balance = 10;
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      if (url.endsWith('/v3/users/me')) return json(200, { data: { wallet: { remaining_balance: balance, currency: 'usd' } } });
      if (url.endsWith('/tts')) {
        const { text } = JSON.parse(String(init.body)) as { text: string };
        sent.push(text);
        const r = tts(text);
        if (r instanceof Error) throw r;
        if (r.ok) balance -= 1;
        return r;
      }
      return new Response('mp3');
    });
    return sent;
  };
  const speak = (texts: string[]) =>
    apiSpeech('k', { outDir: fs.mkdtempSync(path.join(os.tmpdir(), 'hg-')), voiceId: 'v', gapMs: 0, lines: texts.map((text) => ({ id: text, text })) });

  it('sends each line once, keeps going after a failed one and measures the balance', async () => {
    const sent = fake((t) => (t === 'b' ? new Error('corte') : json(200, { data: { audio_url: 'https://x/a.mp3' } })));
    const r = await speak(['a', 'b', 'c']);
    expect(sent).toEqual(['a', 'b', 'c']);
    expect(Object.keys(r.files)).toEqual(['a', 'c']);
    expect(r.errors.b).toContain('corte');
    expect(r).toMatchObject({ creditsBefore: 10, creditsAfter: 8, apiUnit: 'USD' });
  });

  it('stops at the first refusal of the key or the balance', async () => {
    const sent = fake(() => json(402, { error: { message: 'Insufficient credits' } }));
    const r = await speak(['a', 'b', 'c']);
    expect(sent).toEqual(['a']);
    expect(Object.keys(r.errors)).toEqual(['a', 'b', 'c']);
    expect(r.errors.c).toContain('sin saldo');
  });

  it('reads every page of the catalog and only the ready private voices', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('private')) return json(200, { data: [{ voice_id: 'p1', status: 'ACTIVE' }, { voice_id: 'p2', status: 'PENDING' }] });
      if (url.includes('language=en')) return json(200, { data: [{ voice_id: 'en' }] });
      return url.includes('token=t2') ? json(200, { data: [{ voice_id: 'es2' }], has_more: false }) : json(200, { data: [{ voice_id: 'es1' }], has_more: true, next_token: 't2' });
    });
    const r = await apiVoices('k');
    expect(r.public.map((v) => v.voice_id)).toEqual(['es1', 'es2', 'en']);
    expect(r.private.map((v) => v.voice_id)).toEqual(['p1']);
  });
});
