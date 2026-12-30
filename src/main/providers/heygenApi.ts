// HeyGen through its API with the person's key (developers.heygen.com, v3): the voice catalog, one voice,
// the balance (all free) and the narration. It bills the API balance, not the plan's premium credits.
import fs from 'node:fs';
import path from 'node:path';
import type { HeygenLine, HeygenSpeechResult, RawVoice } from './heygenMcp';

const API = 'https://api.heygen.com';
/** 30 requests per minute: sending slower than that avoids refused lines. */
const LINE_GAP_MS = 2_100;

/** A refusal that every other line would get too (key, balance, permissions). */
class HeygenError extends Error {
  constructor(
    message: string,
    readonly stops: boolean,
  ) {
    super(message);
  }
}

async function call<T>(key: string, route: string, init: { body?: unknown; signal?: AbortSignal; timeoutMs?: number } = {}): Promise<T> {
  const timeout = AbortSignal.timeout(init.timeoutMs ?? 30_000);
  const res = await fetch(API + route, {
    method: init.body ? 'POST' : 'GET',
    headers: { 'X-Api-Key': key, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
  });
  if (res.ok) return (await res.json()) as T;
  const { error } = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  const hint =
    res.status === 401 ? ' (revisa la clave de API en Ajustes → Proveedores)' : res.status === 402 ? ' (sin saldo en la API: se recarga en platform.heygen.com)' : res.status === 403 ? ' (la clave no tiene permiso)' : '';
  throw new HeygenError(`HeyGen respondió ${res.status}${hint}${error?.message ? ` · ${error.message.slice(0, 200)}` : ''}`, [401, 402, 403].includes(res.status));
}

export interface HeygenBalance {
  /** Undefined when the account pays by use, with no balance. */
  remaining?: number;
  unit: string;
}

export async function apiBalance(key: string): Promise<HeygenBalance> {
  const { data } = await call<{
    data: { wallet?: { remaining_balance?: number; currency?: string } | null; subscription?: { credits?: { premium_credits?: { remaining?: number } } } | null };
  }>(key, '/v3/users/me');
  if (data.wallet) return { remaining: data.wallet.remaining_balance, unit: data.wallet.currency === 'credits' ? 'créditos de API' : 'USD' };
  return { remaining: data.subscription?.credits?.premium_credits?.remaining, unit: data.subscription ? 'créditos premium' : 'USD' };
}

async function list(key: string, query: string, pages: number): Promise<RawVoice[]> {
  const out: RawVoice[] = [];
  let token = '';
  for (let i = 0; i < pages; i++) {
    const r = await call<{ data: RawVoice[]; has_more?: boolean; next_token?: string | null }>(key, `/v3/models/audio/voices?${query}${token && `&token=${encodeURIComponent(token)}`}`);
    out.push(...r.data);
    if (!r.has_more || !r.next_token) break;
    token = r.next_token;
  }
  return out;
}

/** The same catalog as through the MCP: every Spanish voice, the 100 best English ones and the workspace's own. */
export async function apiVoices(key: string): Promise<{ public: RawVoice[]; private: RawVoice[] }> {
  const [es, en, own] = await Promise.all([list(key, 'type=public&language=es&limit=50', 40), list(key, 'type=public&language=en&limit=50', 2), list(key, 'type=private&limit=100', 20)]);
  return { public: [...es, ...en], private: own.filter((v) => v.status === 'ACTIVE') };
}

export const apiVoice = (key: string, voiceId: string) => call<{ data: RawVoice }>(key, `/v3/models/audio/voices/${encodeURIComponent(voiceId)}`).then((r) => r.data);

/**
 * The narration with the key: one request per line, never repeated (a failed one may have been charged).
 * A refusal of the key or the balance stops the run. The balance is read before and after.
 */
export async function apiSpeech(key: string, opts: { outDir: string; voiceId: string; lines: HeygenLine[]; signal?: AbortSignal; gapMs?: number }): Promise<HeygenSpeechResult> {
  const result: HeygenSpeechResult = { files: {}, errors: {} };
  const before = await apiBalance(key).catch(() => undefined);
  fs.mkdirSync(opts.outDir, { recursive: true });
  let stopped = '';
  // ponytail: one line at a time; run a few at once if long narrations feel slow.
  for (const [i, l] of opts.lines.entries()) {
    if (stopped || opts.signal?.aborted) {
      result.errors[l.id] = stopped || 'Cancelado';
      continue;
    }
    const started = Date.now();
    try {
      const { data } = await call<{ data: { audio_url: string } }>(key, '/v3/models/audio/tts', {
        body: { model: 'heygen-voice-1', voice_id: l.voiceId ?? opts.voiceId, text: l.text, language: 'es', output_format: { encoding: 'mp3' } },
        signal: opts.signal,
        timeoutMs: 180_000,
      });
      result.files[l.id] = await saveAudio(data.audio_url, path.join(opts.outDir, `${l.id}.mp3`), opts.signal);
    } catch (err) {
      result.errors[l.id] = String((err as Error)?.message ?? err);
      if (err instanceof HeygenError && err.stops) stopped = result.errors[l.id];
    }
    const wait = (opts.gapMs ?? LINE_GAP_MS) - (Date.now() - started);
    if (i < opts.lines.length - 1 && !stopped && wait > 0) await new Promise((r) => setTimeout(r, wait));
  }
  const after = await apiBalance(key).catch(() => undefined);
  return { ...result, creditsBefore: before?.remaining, creditsAfter: after?.remaining, apiUnit: after?.unit ?? before?.unit ?? 'USD' };
}

export async function saveAudio(url: string, file: string, signal?: AbortSignal): Promise<string> {
  try {
    const r = await fetch(url, { signal });
    if (!r.ok) throw new Error(`descarga ${r.status}`);
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    return file;
  } catch (err) {
    throw new Error(`No se pudo descargar el audio: ${String((err as Error)?.message ?? err)}`);
  }
}
