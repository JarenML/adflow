// HeyGen voices through the HeyGen connector of the person's Claude account (claude.ai → Connectors,
// named "HeyGen"), or a local HeyGen MCP of their Claude Code (heygen.ts picks which; with an API key,
// heygenApi.ts). AdFlow
// cannot call the MCP itself, so Claude does the MCP part with a fixed recipe and writes the result
// to a JSON file that AdFlow reads:
// - the voice catalog (free: listing voices spends nothing), cached for a week;
// - the narration: one create_speech call per line, never repeated, with the real premium balance read
//   after every line; hooks enforce both and stop the run before it passes the credit limit.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { VoiceOption } from '@shared/types';
import { runBrain, type BrainEvent, type BrainUsageTag } from '../brain/claudeCli';
import { saveAudio } from './heygenApi';

/**
 * Tool prefixes of HeyGen: the claude.ai connector named "HeyGen" (shared by everyone who signs in with
 * the same Claude account) and the local MCP named "heygen" (`claude mcp add`).
 */
export const HEYGEN_PREFIXES = ['mcp__claude_ai_HeyGen__', 'mcp__heygen__'] as const;
/** The same HeyGen tool under each prefix, for allowedTools. */
const hg = (tool: string, prefixes: readonly string[]) => prefixes.map((p) => p + tool);
/** A hook matcher (regex) for a HeyGen tool under any prefix. */
export const heygenMatcher = (tool: string) => `^mcp__(claude_ai_HeyGen|heygen)__${tool}$`;
const CATALOG_DAYS = 7;

const SYSTEM = `Eres el operador de voces de AdFlow. Solo usas las herramientas de HeyGen que te permiten y escribes
el archivo de resultado que se te pide. No haces preguntas ni generas nada que no se te pida. Escribe en español.`;

export interface RawVoice {
  voice_id: string;
  name: string;
  language?: string;
  locale?: string;
  gender?: string;
  mode?: string;
  status?: string;
  preview_audio_url?: string;
}

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

function toOption(v: RawVoice, own: boolean): VoiceOption {
  return {
    id: v.voice_id,
    name: own ? `${v.name} · tu voz` : v.name,
    // es-MX keeps the accent visible; the filters read the first two letters.
    language: v.locale || v.language || '',
    gender: v.gender || undefined,
    previewUrl: v.preview_audio_url || undefined,
  };
}

interface HeygenCache {
  at: string;
  public: RawVoice[];
  private: RawVoice[];
  /** Voices added by ID (found with get_voice): kept when the catalog is read again. */
  extra?: RawVoice[];
}

function cacheOptions(c: { public?: RawVoice[]; private?: RawVoice[]; extra?: RawVoice[] }): VoiceOption[] {
  const seen = new Set<string>();
  const out: VoiceOption[] = [];
  const add = (v: RawVoice, own: boolean) => {
    if (seen.has(v.voice_id)) return;
    seen.add(v.voice_id);
    out.push(toOption(v, own));
  };
  (c.extra ?? []).forEach((v) => add(v, false));
  (c.private ?? []).forEach((v) => add(v, true));
  (c.public ?? []).forEach((v) => add(v, false));
  return out;
}

/** The catalog kept on this computer: one for the MCP ways, another for the API key. */
export const catalogFile = (dataDir: string, api: boolean) => path.join(dataDir, api ? 'heygen-voices-api.json' : 'heygen-voices.json');

/** When the kept catalog was read. */
export const voicesAt = (cache: string): string | undefined => readJson<HeygenCache>(cache)?.at;

/** The HeyGen catalog, kept for a week; the last one stays when it cannot be read again. */
export async function cachedVoices(cache: string, refresh: boolean | undefined, read: () => Promise<{ public?: RawVoice[]; private?: RawVoice[] }>): Promise<VoiceOption[]> {
  const cached = readJson<HeygenCache>(cache);
  if (cached && !refresh && Date.now() - Date.parse(cached.at) < CATALOG_DAYS * 86_400_000) return cacheOptions(cached);
  try {
    const got = await read();
    const next: HeygenCache = { at: new Date().toISOString(), public: got.public ?? [], private: got.private ?? [], extra: cached?.extra ?? [] };
    fs.writeFileSync(cache, JSON.stringify(next), 'utf8');
    return cacheOptions(next);
  } catch (err) {
    if (cached) return cacheOptions(cached);
    throw err;
  }
}

/**
 * The catalog read by Claude: every public Spanish voice, the 100 best English ones and the workspace's
 * own voices. (All English pages took ~6 minutes; the videos are in Spanish.)
 */
export async function mcpVoices(dataDir: string, prefixes: readonly string[]): Promise<{ public?: RawVoice[]; private?: RawVoice[] }> {
  const work = path.join(dataDir, 'heygen');
  fs.mkdirSync(work, { recursive: true });
  const out = path.join(work, 'voices.json');
  fs.rmSync(out, { force: true });
  const res = await runBrain({
    cwd: work,
    system: SYSTEM,
    prompt: `Las herramientas de HeyGen pueden tardar en cargar: si aún no aparecen, espera con \`sleep 10\` y vuelve a
intentar (hasta 2 minutos). No escribas el resultado hasta terminar.

Arma el catálogo de voces de HeyGen con list_voices (listar no gasta créditos):
1. type "public", language "es", limit 100: todas las páginas (usa next_token hasta que has_more sea false).
2. type "public", language "en", limit 100: solo la primera página (HeyGen las ordena de mejor a peor).
3. type "private": todas las páginas; solo las de status ACTIVE.
Escribe ${out.replace(/\\/g, '/')} con este JSON (copia los campos tal cual vienen, sin inventar):
{"public": [{"voice_id": "…", "name": "…", "language": "es", "locale": "es-MX", "gender": "female", "mode": "instant", "preview_audio_url": "…"}], "private": [ …igual… ]}
Responde en una línea cuántas voces escribiste.`,
    tools: ['Write', 'Bash'],
    allowedTools: [...hg('list_voices', prefixes), 'Bash(sleep:*)'],
    accountMcp: true,
    model: 'sonnet',
    effort: 'low',
  });
  const got = readJson<{ public?: RawVoice[]; private?: RawVoice[] }>(out);
  if (got?.public?.length || got?.private?.length) return got;
  throw new Error(`No se pudo leer el catálogo de HeyGen: ${res.error || res.text || 'sin respuesta'}. Revisa la conexión de HeyGen en Ajustes → Proveedores.`.slice(0, 400));
}

/**
 * One HeyGen voice by its ID (free), for a voice heard on HeyGen's site that is not in the catalog
 * AdFlow keeps. It is saved with the catalog so it stays in the list.
 */
export async function cachedVoice(cache: string, voiceId: string, read: () => Promise<RawVoice>): Promise<VoiceOption> {
  if (!/^[A-Za-z0-9]{16,40}$/.test(voiceId)) throw new Error('Ese ID de voz no es válido.');
  const known = readJson<HeygenCache>(cache);
  const already = known && [...(known.extra ?? []), ...known.private, ...known.public].find((v) => v.voice_id === voiceId);
  if (already) return toOption(already, !!known?.private.some((v) => v.voice_id === voiceId));
  const got = await read();
  if (got.status && got.status !== 'ACTIVE') throw new Error(`Esa voz de HeyGen no está disponible (estado ${got.status}).`);
  const voice: RawVoice = { ...got, voice_id: voiceId };
  const base: HeygenCache = known ?? { at: new Date(0).toISOString(), public: [], private: [] };
  fs.writeFileSync(cache, JSON.stringify({ ...base, extra: [voice, ...(base.extra ?? []).filter((v) => v.voice_id !== voiceId)] }), 'utf8');
  return toOption(voice, false);
}

/** get_voice through Claude. */
export async function mcpVoice(dataDir: string, voiceId: string, prefixes: readonly string[]): Promise<RawVoice> {
  const work = path.join(dataDir, 'heygen');
  fs.mkdirSync(work, { recursive: true });
  const out = path.join(work, `voice-${voiceId}.json`);
  fs.rmSync(out, { force: true });
  const res = await runBrain({
    cwd: work,
    system: SYSTEM,
    prompt: `Las herramientas de HeyGen pueden tardar en cargar: si aún no aparecen, espera con \`sleep 10\` y vuelve a
intentar (hasta 2 minutos).

Llama una sola vez a get_voice con voiceId "${voiceId}" (no gasta créditos) y escribe ${out.replace(/\\/g, '/')} con este JSON,
copiando los campos tal cual vienen:
{"voice_id": "…", "name": "…", "language": "…", "locale": "…", "gender": "…", "mode": "…", "status": "…", "preview_audio_url": "…"}
Si HeyGen responde que no existe o da error, escribe {"error": "<el mensaje de HeyGen>"}. Responde en una línea qué escribiste.`,
    tools: ['Write', 'Bash'],
    allowedTools: [...hg('get_voice', prefixes), 'Bash(sleep:*)'],
    accountMcp: true,
    model: 'sonnet',
    effort: 'low',
  });
  const got = readJson<RawVoice & { error?: string }>(out);
  if (got?.voice_id) return got;
  throw new Error(`HeyGen no encontró la voz con ese ID: ${got?.error || res.error || res.text || 'sin respuesta'}`.slice(0, 300));
}

/**
 * The guard of a HeyGen run, enforced by Claude Code hooks (Claude cannot skip them):
 * - PostToolUse on get_current_user: records the real premium balance HeyGen returned.
 * - PreToolUse on create_speech: only the texts AdFlow asked for, each at most once; the balance must
 *   have been read after the previous line; and the line is blocked when what the run really spent
 *   (first balance − last balance) plus the next line (the most a line has cost so far, at least 1)
 *   would pass the limit. Without a readable balance nothing is sent.
 */
export const GUARD_SCRIPT = `const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const [allowedFile, usedDir, limitArg] = process.argv.slice(2);
const stateFile = path.join(usedDir, 'state.json');
const readState = () => { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return { lines: 0, maxCost: 0, checked: false }; } };
const writeState = (s) => { fs.mkdirSync(usedDir, { recursive: true }); fs.writeFileSync(stateFile, JSON.stringify(s)); };
const block = (why) => { process.stderr.write(why); process.exit(2); };

// premium_credits.remaining, wherever it sits in the tool response (objects, JSON text, content blocks).
function remaining(x, depth = 0) {
  if (depth > 8 || x == null) return undefined;
  if (typeof x === 'string') {
    const t = x.trim();
    if (t.startsWith('{') || t.startsWith('[')) { try { return remaining(JSON.parse(t), depth + 1); } catch {} }
    const m = /"premium_credits"\\s*:\\s*\\{[^}]*?"remaining"\\s*:\\s*(-?\\d+(?:\\.\\d+)?)/.exec(t);
    return m ? Number(m[1]) : undefined;
  }
  if (Array.isArray(x)) { for (const v of x) { const r = remaining(v, depth + 1); if (r !== undefined) return r; } return undefined; }
  if (typeof x === 'object') {
    const pc = x.premium_credits;
    if (pc && typeof pc === 'object' && typeof pc.remaining === 'number') return pc.remaining;
    for (const v of Object.values(x)) { const r = remaining(v, depth + 1); if (r !== undefined) return r; }
  }
  return undefined;
}

let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  let ev = {};
  try { ev = JSON.parse(raw); } catch {}
  const tool = String(ev.tool_name || '');
  const limit = Number(limitArg);

  if (ev.hook_event_name === 'PostToolUse') {
    if (!/get_current_user$/.test(tool)) process.exit(0);
    const bal = remaining(ev.tool_response);
    if (bal === undefined) process.exit(0);
    const s = readState();
    if (s.before === undefined) s.before = bal;
    else if (!s.checked && s.lines > 0) s.maxCost = Math.max(s.maxCost, s.current - bal);
    s.current = bal;
    s.checked = true;
    writeState(s);
    process.exit(0);
  }

  if (!/create_speech(_without_player)?$/.test(tool)) process.exit(0);
  const text = String((ev.tool_input || {}).text || '');
  const hash = crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);
  const allowed = JSON.parse(fs.readFileSync(allowedFile, 'utf8'));
  if (!allowed.includes(hash)) block('Bloqueado por AdFlow: ese texto no es una de las frases pedidas. Usa el texto exacto.');
  const marker = path.join(usedDir, hash + '.used');
  if (fs.existsSync(marker)) block('Bloqueado por AdFlow: esta frase ya tuvo su único intento. No se reintenta: anota el error en el resultado.');
  const s = readState();
  if (limitArg === 'none') {
    // Sin límite: still one attempt per line; the balance reads only log what was spent.
    s.lines += 1;
    s.checked = false;
    writeState(s);
    fs.writeFileSync(marker, new Date().toISOString());
    process.exit(0);
  }
  if (s.before === undefined) block('Bloqueado por AdFlow: primero llama a get_current_user para leer los créditos premium.');
  if (!s.checked) block('Bloqueado por AdFlow: llama a get_current_user antes de la siguiente frase, para medir lo que gastó la anterior.');
  const spent = s.before - s.current;
  const next = Math.max(1, s.maxCost);
  if (!Number.isFinite(limit) || spent + next > limit) {
    s.limitReached = true;
    writeState(s);
    block('Bloqueado por AdFlow: límite de ' + limitArg + ' crédito(s) premium. Esta ejecución ya gastó ' + spent + ' y la siguiente frase cuesta ~' + next + '. Detente: no generes más frases; en las que faltan anota el error "límite de créditos".');
  }
  s.lines += 1;
  s.checked = false;
  writeState(s);
  fs.writeFileSync(marker, new Date().toISOString());
  process.exit(0);
});
`;

const textHash = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 16);

export interface HeygenLine {
  id: string;
  text: string;
  /** Another voice than the run's (a character's line). */
  voiceId?: string;
}

export interface HeygenSpeechResult {
  /** Saved audio per line id. */
  files: Record<string, string>;
  errors: Record<string, string>;
  creditsBefore?: number;
  creditsAfter?: number;
  /** With the API key: what its balance is counted in (it is not the plan's premium credits). */
  apiUnit?: string;
  error?: string;
}

/** Generates the lines with HeyGen (one call each, never repeated) and saves them as MP3 in outDir. */
export async function heygenSpeech(opts: {
  dir: string;
  outDir: string;
  voiceId: string;
  lines: HeygenLine[];
  /** Premium credits this run may spend at most, measured on the real balance after every line (Infinity: no limit). */
  creditLimit: number;
  prefixes: readonly string[];
  configDir?: string;
  signal?: AbortSignal;
  onEvent?: (e: BrainEvent) => void;
  usageFor?: BrainUsageTag;
}): Promise<HeygenSpeechResult> {
  const adflow = path.join(opts.dir, '.adflow');
  const run = path.join(adflow, `heygen-${Date.now()}`);
  fs.mkdirSync(run, { recursive: true });
  const allowedFile = path.join(run, 'allowed.json');
  fs.writeFileSync(allowedFile, JSON.stringify(opts.lines.map((l) => textHash(l.text))));
  const script = path.join(adflow, 'heygen-guard.cjs');
  fs.writeFileSync(script, GUARD_SCRIPT, 'utf8');
  const resultFile = path.join(run, 'result.json');
  const q = (p: string) => `"${p.replace(/\\/g, '/')}"`;
  const guardCmd = `node ${q(script)} ${q(allowedFile)} ${q(path.join(run, 'used'))} ${Number.isFinite(opts.creditLimit) ? Math.max(0, Math.floor(opts.creditLimit)) : 'none'}`;

  const res = await runBrain({
    cwd: run,
    system: SYSTEM,
    prompt: `Las herramientas de HeyGen pueden tardar en cargar: si aún no aparecen, espera con \`sleep 10\` y vuelve a
intentar (hasta 2 minutos). No escribas el resultado hasta terminar.

Genera las voces con HeyGen, una sola vez por frase.

Frases, cada una con su voz (usa el texto exacto, sin cambiar una letra):
${opts.lines.map((l) => `- ${l.id} · voiceId "${l.voiceId ?? opts.voiceId}": ${JSON.stringify(l.text)}`).join('\n')}

Receta:
1. get_current_user: anota subscription.credits.premium_credits.remaining como credits_before.
2. Para cada frase, en orden:
   a. Una sola llamada a create_speech_without_player con el voiceId de esa frase, text (exacto), language "es"
      y outputFormat {"encoding": "mp3"}. Cada llamada gasta cuota: NUNCA la repitas, ni si falla; si falla,
      anota el error de esa frase y sigue con la siguiente.
   b. get_current_user otra vez (AdFlow mide así lo gastado; sin esta consulta no deja pasar la siguiente frase).
   Si AdFlow bloquea una frase por el límite de créditos, detente: no intentes más frases y anota en las que
   faltan el error "límite de créditos".
3. credits_after es el último saldo que leíste.
4. Escribe ${resultFile.replace(/\\/g, '/')}:
{"credits_before": 1014, "credits_after": 1010, "lines": [{"id": "n01", "audio_url": "url del audio", "error": null}]}
No descargues los audios: AdFlow lo hace. Responde en una línea qué pasó.`,
    tools: ['Write', 'Bash'],
    allowedTools: [...hg('create_speech_without_player', opts.prefixes), ...hg('get_current_user', opts.prefixes), 'Bash(sleep:*)'],
    accountMcp: true,
    model: 'sonnet',
    effort: 'low',
    configDir: opts.configDir,
    signal: opts.signal,
    onEvent: opts.onEvent,
    usageFor: opts.usageFor,
    settings: {
      hooks: {
        PreToolUse: [{ matcher: heygenMatcher('.*'), hooks: [{ type: 'command', command: guardCmd }] }],
        PostToolUse: [{ matcher: heygenMatcher('get_current_user'), hooks: [{ type: 'command', command: guardCmd }] }],
      },
    },
  });

  const out = readJson<{ credits_before?: number; credits_after?: number; lines?: { id: string; audio_url?: string | null; error?: string | null }[] }>(resultFile);
  // The guard's own record of the balance beats what Claude wrote: it is what HeyGen returned.
  const guard = readJson<{ before?: number; current?: number }>(path.join(run, 'used', 'state.json'));
  const result: HeygenSpeechResult = {
    files: {},
    errors: {},
    creditsBefore: guard?.before ?? out?.credits_before,
    creditsAfter: guard?.current ?? out?.credits_after,
  };
  if (!out) {
    result.error = `${res.error || res.text || 'Claude no devolvió un resultado.'}`.slice(0, 400);
    return result;
  }
  fs.mkdirSync(opts.outDir, { recursive: true });
  for (const l of out.lines ?? []) {
    if (!opts.lines.some((x) => x.id === l.id)) continue;
    if (!l.audio_url) {
      result.errors[l.id] = l.error || 'Sin audio';
      continue;
    }
    try {
      result.files[l.id] = await saveAudio(l.audio_url, path.join(opts.outDir, `${l.id}.mp3`), opts.signal);
    } catch (err) {
      result.errors[l.id] = (err as Error).message;
    }
  }
  return result;
}
