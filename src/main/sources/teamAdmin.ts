// Episode source «Producción de redes»: the team's episodes in the robles.ai admin (/admin/social),
// read and updated through its AdFlow API with the person's personal token. Shared with the team:
// taking an episode assigns it, and every change of status is reported. Reports that cannot be sent
// (no connection) wait in an outbox and go out with the next call.
import fs from 'node:fs';
import type { Captions } from '@shared/adCopy';
import https from 'node:https';
import path from 'node:path';
import type { Playbook, SourceEpisode, StepId, TeamProgress, TeamStatus } from '@shared/types';
import { stepLabel } from '@shared/progress';
import { videoContentType, type RemoteVideo, type VideoFormat } from '@shared/finalVideo';
import type { RemoteCover } from '@shared/covers';
import { getDataDir, loadSettings, saveSettings, writeJson } from '../store';
import type { EpisodeSource } from './types';
import type { NewEpisodeBusinessType, NewEpisodeInput, NewEpisodeSuggestion, TeamIdentity, TeamUser } from '@shared/api';

/** What the admin returns for an episode (shared/socialProduction.ts in robles.ai). */
export interface RemoteEpisode {
  id: number;
  businessType: string;
  number: number;
  title: string;
  summary: string;
  caseNumber: number | null;
  solution: string | null;
  folder: string | null;
  status: TeamStatus;
  step: StepId | null;
  assigneeName: string | null;
  publication: { network: string; date: string; url: string | null; utmContent: string | null } | null;
  brief?: string;
  scriptText?: { guion: string; escenas: string | null; at: string; by: string | null } | null;
  /** The kind of video chosen at «Nuevo episodio» (newer admins): a format of the playbook and its options. */
  details?: { before?: string; after?: string; format?: string; options?: Record<string, string> } | null;
  /** Sent by newer admins; older ones leave the library ordered by id. */
  createdAt?: string | null;
  updatedAt?: string | null;
}

/** What GET /api/adflow/playbook returns (PlaybookManifest in robles.ai). */
export interface PlaybookManifest {
  id: string;
  name: string;
  version: string;
  masterPrompt: string;
  configFile: string;
  toolsDir: string;
  files: { path: string; size: number; sha256: string }[];
}

export const TEAM_TOKEN_SECRET = 'team-token';

/** The personal token: ADFLOW_TEAM_TOKEN (tests, scripts) or the encrypted secret saved in Settings. */
function token(): string {
  if (process.env.ADFLOW_TEAM_TOKEN) return process.env.ADFLOW_TEAM_TOKEN;
  // Loaded lazily: secrets need Electron's safeStorage.
  const { getSecrets } = require('../secrets') as typeof import('../secrets');
  return getSecrets()[TEAM_TOKEN_SECRET] ?? '';
}

function baseUrl(): string {
  const url = process.env.ADFLOW_TEAM_URL || loadSettings().team.url;
  if (!url) throw new Error('Falta la dirección del panel de administración en Ajustes → Playbook.');
  return url.replace(/\/+$/, '');
}

export class TeamApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** Pauses before asking again when a read gets no connection (a DNS or Wi-Fi blip lasts a moment). */
const READ_RETRIES_MS = [400, 1200];

/** What really failed: fetch only says «fetch failed» and keeps the reason (ENOTFOUND, ECONNRESET…) in its cause. */
function connectionError(err: unknown): string {
  const e = err as Error & { cause?: { code?: string; message?: string } };
  if (e?.name === 'TimeoutError') return 'no respondió a tiempo';
  return e?.cause?.code || e?.cause?.message || String(e?.message ?? err);
}

/** Only reads are asked again: a write may have arrived even if its answer did not. A timeout already waited enough. */
async function fetchPanel(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const pauses = (init.method ?? 'GET') === 'GET' ? READ_RETRIES_MS : [];
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      if (attempt >= pauses.length || (err as Error)?.name === 'TimeoutError') throw err;
      await new Promise((r) => setTimeout(r, pauses[attempt]));
    }
  }
}

async function api<T>(route: string, init: { method?: string; body?: unknown; timeoutMs?: number } = {}): Promise<T> {
  const t = token();
  if (!t) throw new TeamApiError('Falta el token de AdFlow. Genéralo en el panel de administración (Producción de redes → Conectar AdFlow).', 401);
  let res: Response;
  try {
    res = await fetchPanel(`${baseUrl()}/api/adflow${route}`, {
      method: init.method ?? 'GET',
      headers: { Authorization: `Bearer ${t}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    }, init.timeoutMs ?? 15_000);
  } catch (err) {
    throw new TeamApiError(`No se pudo conectar con el panel de administración (${baseUrl()}): ${connectionError(err)}`, 0);
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string; code?: string; by?: string; missing?: string[] };
  if (!res.ok) {
    const msg =
      json.code === 'social_episode_taken'
        ? `Este episodio ya está asignado a ${json.by ?? 'otra persona'}.`
        : json.code === 'social_not_delivered'
          ? `Todavía falta en el panel: ${(json.missing ?? []).map((m) => DELIVERY_MISSING[m] ?? m).join(', ')}.`
        : json.code === 'adflow_unauthorized'
          ? 'El token de AdFlow no es válido o fue revocado.'
          : json.code === 'adflow_forbidden'
            ? 'Tu usuario no tiene acceso a Producción de redes.'
            : json.code && VIDEO_ERRORS[json.code]
              ? VIDEO_ERRORS[json.code]
              : (json.error ?? `El panel de administración respondió con el código ${res.status}.`);
    throw new TeamApiError(msg, res.status, json.code);
  }
  return json as T;
}

const remoteId = (episodeId: string) => Number(episodeId.replace(/^team:/, ''));

/** What the panel says is still missing to mark an episode delivered. */
const DELIVERY_MISSING: Record<string, string> = {
  video_9x16: 'el video final 9:16',
  video_4x5: 'el video final 4:5',
  captions: 'los textos de las redes',
  covers: 'las miniaturas 9:16 y 4:5',
};

/**
 * «Marcar como entregado»: the panel checks the final video (9:16 and 4:5), the texts and the covers
 * are there and makes the episode Terminado, which puts it in its publishing queue.
 */
export async function deliverEpisode(episodeId: string): Promise<void> {
  try {
    await api(`/episodes/${remoteId(episodeId)}/deliver`, { method: 'POST' });
  } catch (err) {
    if (err instanceof TeamApiError && err.status === 404 && err.code !== 'social_episode_not_found') {
      throw new TeamApiError('El panel de administración aún no recibe entregas: actualízalo.', 404);
    }
    throw err;
  }
}

/** What the admin answers when a final video cannot be uploaded (codes of robles.ai's socialRoutes). */
const VIDEO_ERRORS: Record<string, string> = {
  social_video_storage_off: 'El panel de administración todavía no tiene configurado el almacenamiento de videos.',
  social_video_too_big: 'El video es demasiado grande para subirlo.',
  social_video_bad_type: 'Solo se pueden subir videos MP4, MOV o WebM.',
  social_video_bad_key: 'El panel de administración no reconoció la subida.',
  social_video_missing: 'El archivo no llegó al almacenamiento. Vuelve a intentarlo.',
  social_video_storage_error: 'Google Cloud Storage no respondió. Vuelve a intentarlo.',
  social_cover_too_big: 'La miniatura es demasiado grande para subirla.',
  social_cover_bad_type: 'Solo se pueden subir miniaturas JPEG o PNG.',
  social_cover_bad_key: 'El panel de administración no reconoció la subida de la miniatura.',
  social_cover_missing: 'La miniatura no llegó al almacenamiento. Vuelve a intentarlo.',
};

// ── Final video («Enviar al panel» del video final) ────────────────────────────────────────────────────────

/** The versions of the final video the admin keeps, and whether it has a bucket. */
export function listFinalVideos(episodeId: string) {
  return api<{ videos: RemoteVideo[]; storage: boolean }>(`/episodes/${remoteId(episodeId)}/videos`);
}

/** PUTs the file to the signed URL, reporting bytes sent. Content-Length is set, as the URL expects. */
function putFile(url: string, file: string, contentType: string, size: number, onProgress: (sent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: 'PUT', headers: { 'Content-Type': contentType, 'Content-Length': size }, timeout: 120_000 }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () =>
        res.statusCode && res.statusCode < 300
          ? resolve()
          : reject(new TeamApiError(`El almacenamiento rechazó el video (${res.statusCode}). ${/<Message>([^<]+)/.exec(body)?.[1] ?? ''}`.trim(), res.statusCode ?? 0)),
      );
    });
    req.on('timeout', () => req.destroy(new Error('la conexión se quedó sin respuesta')));
    req.on('error', (err) => reject(new TeamApiError(`Se cortó la subida del video: ${err.message}`, 0)));
    let sent = 0;
    const stream = fs.createReadStream(file);
    stream.on('data', (chunk) => {
      sent += chunk.length;
      onProgress(sent);
    });
    stream.on('error', (err) => req.destroy(err));
    stream.pipe(req);
  });
}

/**
 * Uploads the final video in every format it has (9:16 and 4:5) as one version: asks the admin for a
 * signed URL per file (one file, a few minutes), sends each straight to the bucket and tells the admin
 * they are there, which records them together as the current version.
 */
export async function uploadFinalVideo(
  episodeId: string,
  files: { path: string; format: VideoFormat }[],
  onProgress: (sent: number, total: number) => void,
): Promise<RemoteVideo[]> {
  const list = files.map((f) => {
    const contentType = videoContentType(f.path);
    if (!contentType) throw new TeamApiError(VIDEO_ERRORS.social_video_bad_type, 400, 'social_video_bad_type');
    return { ...f, contentType, size: fs.statSync(f.path).size };
  });
  const total = list.reduce((n, f) => n + f.size, 0);
  const id = remoteId(episodeId);
  const target = await api<{ uploads: { format: VideoFormat; uploadUrl: string; objectKey: string; contentType: string }[] }>(`/episodes/${id}/video/upload-url`, {
    method: 'POST',
    body: { files: list.map((f) => ({ format: f.format, size: f.size, contentType: f.contentType })) },
  });
  onProgress(0, total);
  let done = 0;
  for (const f of list) {
    const u = target.uploads.find((x) => x.format === f.format);
    if (!u) throw new TeamApiError('El panel de administración no devolvió dónde subir el video.', 500);
    await putFile(u.uploadUrl, f.path, u.contentType, f.size, (sent) => onProgress(done + sent, total));
    done += f.size;
  }
  const r = await api<{ videos: RemoteVideo[] }>(`/episodes/${id}/video/complete`, {
    method: 'POST',
    body: { objects: list.map((f) => ({ objectKey: target.uploads.find((x) => x.format === f.format)!.objectKey, fileName: path.basename(f.path) })) },
  });
  return r.videos;
}

// ── Miniaturas (covers) ─────────────────────────────────────────────────────────────────────

/** The cover versions the panel keeps. A panel without covers yet answers 404: none, no error. */
export async function listCovers(episodeId: string): Promise<{ covers: RemoteCover[]; storage: boolean; supported: boolean }> {
  try {
    const r = await api<{ covers: RemoteCover[]; storage: boolean }>(`/episodes/${remoteId(episodeId)}/covers`);
    return { ...r, supported: true };
  } catch (err) {
    if (err instanceof TeamApiError && err.status === 404 && err.code !== 'social_episode_not_found') return { covers: [], storage: true, supported: false };
    throw err;
  }
}

/** Uploads the miniaturas (one per format) as one cover version, like the final video. */
export async function uploadCovers(episodeId: string, files: { path: string; format: VideoFormat }[]): Promise<RemoteCover[]> {
  const list = files.map((f) => ({ ...f, contentType: f.path.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg', size: fs.statSync(f.path).size }));
  const id = remoteId(episodeId);
  const target = await api<{ uploads: { format: VideoFormat; uploadUrl: string; objectKey: string; contentType: string }[] }>(`/episodes/${id}/cover/upload-url`, {
    method: 'POST',
    body: { files: list.map((f) => ({ format: f.format, size: f.size, contentType: f.contentType })) },
  });
  for (const f of list) {
    const u = target.uploads.find((x) => x.format === f.format);
    if (!u) throw new TeamApiError('El panel de administración no devolvió dónde subir la miniatura.', 500);
    await putFile(u.uploadUrl, f.path, u.contentType, f.size, () => {});
  }
  const r = await api<{ covers: RemoteCover[] }>(`/episodes/${id}/cover/complete`, {
    method: 'POST',
    body: { objects: list.map((f) => ({ objectKey: target.uploads.find((x) => x.format === f.format)!.objectKey })) },
  });
  return r.covers;
}

export const fetchPlaybookManifest = () => api<PlaybookManifest>('/playbook');

/** One file of the team playbook, as bytes. */
export async function fetchPlaybookFile(rel: string): Promise<Buffer> {
  let res: Response;
  try {
    res = await fetchPanel(`${baseUrl()}/api/adflow/playbook/file?path=${encodeURIComponent(rel)}`, {
      headers: { Authorization: `Bearer ${token()}` },
    }, 60_000);
  } catch (err) {
    throw new TeamApiError(`No se pudo descargar ${rel}: ${connectionError(err)}`, 0);
  }
  if (!res.ok) throw new TeamApiError(`El panel de administración no devolvió ${rel} (${res.status}).`, res.status);
  return Buffer.from(await res.arrayBuffer());
}

/** Limits of the admin (SCRIPT_LIMITS in robles.ai). */
export const SCRIPT_LIMITS = { guion: 40_000, escenas: 55_000 };

// Scripts that could not be sent yet wait here (the latest per episode).
const scriptOutboxFile = () => path.join(getDataDir(), 'team-script-outbox.json');

function readScriptOutbox(): Record<string, { guion: string; escenas: string | null }> {
  try {
    return JSON.parse(fs.readFileSync(scriptOutboxFile(), 'utf8'));
  } catch {
    return {};
  }
}

function sendScript(episodeId: string, s: { guion: string; escenas: string | null }) {
  return api(`/episodes/${remoteId(episodeId)}/script`, { method: 'PUT', body: s });
}

async function flushScripts(): Promise<void> {
  const box = readScriptOutbox();
  if (!Object.keys(box).length) return;
  for (const [id, s] of Object.entries(box)) {
    try {
      await sendScript(id, s);
      delete box[id];
    } catch (err) {
      if (err instanceof TeamApiError && err.status === 0) break;
      delete box[id];
    }
  }
  writeJson(scriptOutboxFile(), box);
}

// Post texts that could not be sent yet wait here (the latest per episode).
const captionOutboxFile = () => path.join(getDataDir(), 'team-caption-outbox.json');

type CaptionPayload = { captions: Captions; comments: Captions };

function readCaptionOutbox(): Record<string, CaptionPayload> {
  try {
    return JSON.parse(fs.readFileSync(captionOutboxFile(), 'utf8'));
  } catch {
    return {};
  }
}

function sendCaption(episodeId: string, payload: CaptionPayload) {
  return api(`/episodes/${remoteId(episodeId)}/caption`, { method: 'PUT', body: payload });
}

/** A panel without the route (robles.ai not updated yet): Express' own 404, with no error code. */
const panelOutdated = (err: unknown) => err instanceof TeamApiError && err.status === 404 && !err.code;

async function flushCaptions(): Promise<void> {
  const box = readCaptionOutbox();
  if (!Object.keys(box).length) return;
  for (const [id, payload] of Object.entries(box)) {
    try {
      // Texts kept by an earlier AdFlow are only the captions.
      await sendCaption(id, 'captions' in payload ? payload : { captions: payload as Captions, comments: {} });
      delete box[id];
    } catch (err) {
      if (err instanceof TeamApiError && err.status === 0) break;
      if (panelOutdated(err)) continue;
      delete box[id];
    }
  }
  writeJson(captionOutboxFile(), box);
}

// ── Outbox: progress that could not be sent yet (only the latest per episode) ─────────────────

const outboxFile = () => path.join(getDataDir(), 'team-outbox.json');

function readOutbox(): Record<string, TeamProgress> {
  try {
    return JSON.parse(fs.readFileSync(outboxFile(), 'utf8'));
  } catch {
    return {};
  }
}

async function flushOutbox(): Promise<void> {
  const box = readOutbox();
  for (const [id, progress] of Object.entries(box)) {
    try {
      await sendProgress(id, progress);
      delete box[id];
    } catch (err) {
      // Connection problems keep it for later; a rejected report (taken, invalid) is dropped.
      if (err instanceof TeamApiError && err.status === 0) break;
      delete box[id];
    }
  }
  writeJson(outboxFile(), box);
}

function sendProgress(episodeId: string, p: TeamProgress) {
  return api(`/episodes/${remoteId(episodeId)}/progress`, {
    method: 'POST',
    body: {
      status: p.status,
      step: p.step ?? null,
      waitingForYou: !!p.waitingForYou,
      error: !!p.error,
      publication: p.publication ? { network: p.publication.network, date: p.publication.date, url: p.publication.url ?? null, utmContent: p.publication.utmContent ?? null } : null,
    },
  });
}

// ── Nuevo episodio ───────────────────────────────────────────────────────────────────────────
// The same form as the panel's «Nuevo episodio» (Producción de redes): the panel creates it as
// Pendiente, numbered inside its type of business, exactly as when it is created there.

const OUTDATED = 'El panel de administración aún no permite crear episodios desde AdFlow: actualízalo.';

/** A panel without these routes answers 404 without a code (or, on a GET, its web page). */
function outdated(err: unknown): never {
  if (err instanceof TeamApiError && err.status === 404 && !err.code) throw new TeamApiError(OUTDATED, 404);
  throw err;
}

/** The types of business of the CRM, as the panel lists them in its form. */
export async function teamBusinessTypes(): Promise<NewEpisodeBusinessType[]> {
  const r = await api<unknown>('/business-types').catch(outdated);
  if (!Array.isArray(r)) throw new TeamApiError(OUTDATED, 404);
  return r as NewEpisodeBusinessType[];
}

const SUGGEST_ERRORS: Record<string, string> = {
  social_suggest_invalid: 'Elige el tipo de negocio.',
  social_suggest_limit: 'Demasiadas propuestas en la última hora. Espera un poco o escríbelo a mano.',
  social_suggest_no_ai: 'El panel de administración no tiene configurada la IA (OpenAI).',
  social_suggest_failed: 'La IA no pudo escribir el episodio. Vuelve a intentarlo.',
};

/** «Proponer con IA»: the panel's AI fills the title, summary, problem and solution. Nothing is saved. */
export async function suggestTeamEpisode(businessType: string, idea: string, format?: string): Promise<NewEpisodeSuggestion> {
  try {
    return await api<NewEpisodeSuggestion>('/episodes/suggest', { method: 'POST', body: { businessType, idea, ...(format && { format }) } });
  } catch (err) {
    if (err instanceof TeamApiError && err.code && SUGGEST_ERRORS[err.code]) throw new TeamApiError(SUGGEST_ERRORS[err.code], err.status, err.code);
    return outdated(err);
  }
}

/** Registers the episode in the panel as Pendiente; returns its id in the library (team:<id>). */
export async function createTeamEpisode(input: NewEpisodeInput): Promise<string> {
  try {
    const r = await api<RemoteEpisode>('/episodes', { method: 'POST', body: input });
    return `team:${r.id}`;
  } catch (err) {
    if (err instanceof TeamApiError && err.code === 'social_invalid_episode') throw new TeamApiError('Revisa el episodio: falta el tipo de negocio o el título.', 400, err.code);
    return outdated(err);
  }
}

/** The episode as the panel has it now. */
export const fetchTeamEpisode = (episodeId: string) => api<RemoteEpisode>(`/episodes/${remoteId(episodeId)}`);

/** Checks the address and token; returns who the token belongs to. */
export async function checkTeamConnection(): Promise<{ name: string; email: string }> {
  return api<{ name: string; email: string }>('/me');
}

/** Who the saved token belongs to, for the sidebar. Never throws: without connection it gives the last name confirmed. */
export async function fetchTeamUser(): Promise<TeamUser | null> {
  const asked = token();
  if (!asked) return null;
  let user: TeamUser;
  try {
    const me = await checkTeamConnection();
    if (!me.name) throw new Error('El panel de administración no dijo de quién es el token.');
    user = { state: 'connected', name: me.name, email: me.email };
  } catch (err) {
    const error = String((err as Error).message ?? err);
    const rejected = err instanceof TeamApiError && (err.status === 401 || err.status === 403);
    user = rejected ? { state: 'rejected', error } : { state: 'offline', name: loadSettings().team.userName, error };
  }
  // The token was changed while the panel answered: that answer is about somebody else.
  if (token() !== asked) return fetchTeamUser();
  const s = loadSettings();
  if (user.state === 'connected' && s.team.userName !== user.name) saveSettings({ ...s, team: { ...s.team, userName: user.name } });
  return user;
}

/** Progress reports on their way to the panel. */
const reports = new Set<Promise<unknown>>();

export const teamAdminSource: EpisodeSource = {
  id: 'produccion-redes',
  name: 'Producción de redes',
  description: 'Episodios del equipo: responsable, paso actual y estado de publicación.',
  implemented: true,
  shared: true,

  async list(): Promise<SourceEpisode[]> {
    await flushOutbox().catch(() => {});
    await flushScripts().catch(() => {});
    await flushCaptions().catch(() => {});
    const rows = await api<RemoteEpisode[]>('/episodes');
    return rows.map((r) => ({
      id: `team:${r.id}`,
      caseNumber: r.caseNumber ?? undefined,
      number: r.number,
      businessType: r.businessType,
      solution: r.solution ?? '',
      title: r.title,
      summary: r.summary,
      folder: r.folder ?? undefined,
      status: r.status,
      stepLabel: r.status === 'en_produccion' && r.step ? stepLabel(r.step) : undefined,
      step: r.step ?? undefined,
      assignee: r.assigneeName ?? undefined,
      format: r.details?.format || undefined,
      formatOptions: r.details?.options ?? undefined,
      publication: r.publication ? { network: r.publication.network, date: r.publication.date, url: r.publication.url ?? undefined, utmContent: r.publication.utmContent ?? undefined } : undefined,
      createdAt: r.createdAt ?? undefined,
      updatedAt: r.updatedAt ?? undefined,
    }));
  },

  async brief(_p: Playbook, episodeId: string): Promise<string> {
    const r = await api<RemoteEpisode>(`/episodes/${remoteId(episodeId)}`);
    // Episodes created in the admin carry only a title and a summary.
    return r.brief?.trim() || r.summary;
  },

  async script(_p, episodeId) {
    const r = await api<RemoteEpisode>(`/episodes/${remoteId(episodeId)}`);
    return r.scriptText ? { guion: r.scriptText.guion, escenas: r.scriptText.escenas } : null;
  },

  async saveScript(_p, episodeId, s) {
    if (s.guion.length > SCRIPT_LIMITS.guion || (s.escenas?.length ?? 0) > SCRIPT_LIMITS.escenas) {
      throw new Error('El guion es demasiado largo para guardarlo en el panel de administración.');
    }
    try {
      await sendScript(episodeId, s);
    } catch (err) {
      if (err instanceof TeamApiError && err.status === 0) {
        writeJson(scriptOutboxFile(), { ...readScriptOutbox(), [episodeId]: s });
        return;
      }
      throw err;
    }
  },

  async saveCaption(_p, episodeId, captions, comments) {
    try {
      await sendCaption(episodeId, { captions, comments });
      const box = readCaptionOutbox();
      if (box[episodeId] !== undefined) {
        delete box[episodeId];
        writeJson(captionOutboxFile(), box);
      }
      return 'sent';
    } catch (err) {
      // No connection, or a panel that does not take texts yet: kept and sent again on each sync.
      if ((err instanceof TeamApiError && err.status === 0) || panelOutdated(err)) {
        writeJson(captionOutboxFile(), { ...readCaptionOutbox(), [episodeId]: { captions, comments } });
        return panelOutdated(err) ? 'outdated' : 'queued';
      }
      throw err;
    }
  },

  async claim(_p, episodeId) {
    await api(`/episodes/${remoteId(episodeId)}/claim`, { method: 'POST' });
  },

  async report(_p, episodeId, progress) {
    const sending = flushOutbox().then(() => sendProgress(episodeId, progress));
    reports.add(sending);
    try {
      await sending;
    } catch (err) {
      if (err instanceof TeamApiError && err.status === 0) {
        writeJson(outboxFile(), { ...readOutbox(), [episodeId]: progress });
        return;
      }
      throw err;
    } finally {
      reports.delete(sending);
    }
  },

  async discard(_p, episodeId) {
    // A report still on its way would put the episode back in production.
    await Promise.allSettled(reports);
    let kept = false;
    try {
      // Deleting big files one by one takes Google a while.
      await api(`/episodes/${remoteId(episodeId)}/discard`, { method: 'POST', timeoutMs: 60_000 });
    } catch (err) {
      if (panelOutdated(err)) throw new TeamApiError('El panel de administración aún no permite eliminar lo sincronizado: actualízalo. No se borró nada.', 404);
      kept = err instanceof TeamApiError && ['social_episode_finished', 'social_episode_taken', 'social_episode_not_found'].includes(err.code ?? '');
      if (!kept) throw err;
    }
    // Nothing of this episode is sent later.
    for (const file of [outboxFile(), scriptOutboxFile(), captionOutboxFile()]) {
      if (!fs.existsSync(file)) continue;
      const { [episodeId]: _gone, ...rest } = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
      writeJson(file, rest);
    }
    return !kept;
  },
};

// ── Team identity ─────────────────────────────────────────────────────────────────────────────
// The team this AdFlow works for: name and logo set in the admin (Producción de redes → Equipo), so
// connecting to another team's panel shows that team. Kept on disk to show it offline too.

interface CachedTeam extends TeamIdentity {
  url: string;
  logoUpdatedAt: string | null;
}

const teamFile = () => path.join(getDataDir(), 'team-identity.json');

function readCachedTeam(): CachedTeam | null {
  try {
    return JSON.parse(fs.readFileSync(teamFile(), 'utf8')) as CachedTeam;
  } catch {
    return null;
  }
}

/** The last team read from this panel (null for another panel or never read). */
export function cachedTeam(): TeamIdentity | null {
  const c = readCachedTeam();
  try {
    return c && c.url === baseUrl() ? { name: c.name, logo: c.logo } : null;
  } catch {
    return null;
  }
}

/** Reads the team from the panel; the logo is downloaded again only when it changed. */
export async function fetchTeamIdentity(): Promise<TeamIdentity> {
  const team = await api<{ name: string; logo: { contentType: string; updatedAt: string | null } }>('/team');
  const url = baseUrl();
  const cache = readCachedTeam();
  let logo = cache && cache.url === url && cache.logoUpdatedAt === team.logo.updatedAt ? cache.logo : null;
  if (!logo) {
    try {
      const res = await fetch(`${url}/api/adflow/team/logo`, { headers: { Authorization: `Bearer ${token()}` }, signal: AbortSignal.timeout(15_000) });
      if (res.ok) {
        const type = (res.headers.get('content-type') ?? team.logo.contentType).split(';')[0].trim();
        logo = `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
      }
    } catch {
      logo = cache && cache.url === url ? cache.logo : null;
    }
  }
  writeJson(teamFile(), { url, name: team.name, logo, logoUpdatedAt: team.logo.updatedAt } satisfies CachedTeam);
  return { name: team.name, logo };
}
