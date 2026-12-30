// The orchestrator: creates episodes and runs each pipeline step through the work queue.
// Every step ends in "review": the person approves it (or asks for changes) before the next one.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type {
  ActivityEvent,
  ChatChange,
  ClipCandidate,
  ClipItem,
  EpisodeState,
  ImageItem,
  LibraryItem,
  NarrationLine,
  Playbook,
  PipelineAction,
  Publication,
  RenderReport,
  Settings,
  SourceEpisode,
  QueueSnapshot,
  StepId,
  VideoMark,
} from '@shared/types';
import { clampRenders, firstPending, formatMark, STEP_IDS, stepAfterApproval, STEPS } from '@shared/types';
import {
  imagePromptsSchema,
  isClipScene,
  longClipProblems,
  tooManyClipsProblem,
  dialogueProblems,
  sceneKind,
  sceneNarration,
  scriptSchema,
  videoPromptsSchema,
  type Script,
} from '@shared/schemas';
import { BRAIN_FILE_TOOLS, onBrainUsage, runBrain, type BrainEvent } from './brain/claudeCli';
import { addAudio, cropToFeed, extractImage, fitImage, frameAt, hasFeedComposition, hasProject, masterAudio, mediaDuration, montageRhythm, prepareProject, remotionDir, renderVideo, RHYTHM_SHEET, setStamp, videoRumble, writeMaterialList, clipSpeech } from './render';
import { sceneSpans } from '@shared/montageRhythm';
import { clipSpeechProblem } from '@shared/speechEnd';
import { rumbleList } from '@shared/rumble';
import { brandUrl } from '@shared/brand';
import { mentionsRobly, ROBLY_REFERENCE } from '@shared/robly';
import * as P from './brain/prompts';
import { askSystemPrompt, CHAT_RULES_VERSION, changeBlocked, splitProposal } from './brain/askPrompt';
import { episodeSlug, serieSlug } from './playbookParse';
import { episodeConfig, episodeFormat, episodeSkips, episodeStyle, stepContext } from './playbook';
import { getSource } from './sources';
import { branded, brandFor, MASCOT_REFERENCE } from './ownPlaybook';
import { NETWORK_INFO, NETWORKS, composeCaptions, composeComments, fillLinks, hasLinkToken, tooLong } from '@shared/adCopy';
import { ensureTeamPlaybook } from './teamPlaybook';
import { deletesFromPanel, toTeamStatus } from '@shared/progress';
import { adLinkData, adReference, scriptReference } from '@shared/brief';
import { generateWithCodex } from './providers/codexImage';
import { archivePhoto, readCredits, saveCredit } from './providers/commonsPhoto';
import { captureWeb } from './webCapture';
import { canHaveLife, lifeOn, lifeFile, lifePrompt, lifeScenes } from '@shared/life';
import { pageUrl, WEB_DIR, WEB_INFO, type WebPage, type WebPageView } from '@shared/webPage';
import { COVER_FORMATS, COVER_SHAPE, COVER_SIZE, COVER_FRAMES_DIR, COVERS_DIR, COVERS_PLAN, coverFile, coverPlanSchema, coverItems, coverRaw, illustratedFile, STYLE_VARIANT, type CoverCandidate, type CoverItem, type CoverPlan, type CoverState, type CoverStyle, type CoverVariant, type LocalCover, type RemoteCover, coversInRemote } from '@shared/covers';
import { MINIMAL_DIR, MINIMAL_LAYOUT, MINIMAL_PLAN, coverSpec, minimalCoverHtml, minimalFile, minimalPlanProblems, minimalPlanSchema, type MinimalPicture, type MinimalPlan } from '@shared/minimalCover';
import { MID_PLAN, midFile, midPlanProblems, midPlanSchema, midRaw, type MidPlan } from '@shared/midCover';
import { htmlToJpeg } from './htmlStill';
import { FORMAT_LABEL, type VideoFormat } from '@shared/finalVideo';
import { provider, SECRET_LABELS } from './providers/registry';
import { elevenClip, elevenMusic, elevenUsedCredits } from './providers/elevenlabs';
import { audioMusicFile, buildMusicPlan, MUSIC_CLAUDE, MUSIC_ELEVENLABS, MUSIC_FILE, MUSIC_TIMES_FILE, musicAnchors, musicCredits, musicPlanKey, parseMusicTimes } from '@shared/music';
import { beatsByScene, cutsToAlign, describeAnalysis } from '@shared/musicAnalysis';
import { analyzedAlready, analyzeMusic } from './musicAnalyze';
import { runCli } from './proc';
import { DEFAULT_VOICE_CREDIT_LIMIT, heygenLineCredits, lineCredits, planVoiceRun } from '@shared/voiceCredits';
import { downloadClip, mcpClip } from './providers/elevenlabsMcp';
import { CLIP_S, DEFAULT_VIDEO_MODEL, videoModel, videoModelFor } from '@shared/videoModels';
import { heygenSpeech } from './providers/heygen';
import { listVoices, plainText, synthesize } from './providers/voices';

import { spoken } from '@shared/spoken';
import { has25d, INSTALL_25D, make25dClips } from './depth25d';
import { CLIPS_25D_DIR, plan25d, SCRIPT_STYLES, STYLE_NEEDS, styleLabel, type VisualStyle } from '@shared/visualStyles';

const PENDING_STYLES = 'estilos-pendientes.json';
import { WorkQueue } from './queue';
import { errorDetail, monitor } from './monitor';
import type { MonitorArea, MonitorLevel } from '@shared/monitor';
import { checkScript } from '@shared/playbookConfig';
import { AUTO_STEPS, autoBlock, autoCovers, nextAuto, sendsToPanel, type AutoState } from '@shared/auto';
import { changedNarration, isStale, needsTake, parseTakes, TAKES_FILE, type TakeRecord } from '@shared/voiceTakes';
import { keptPieces, REGEN_PIECES, regeneratedSteps, remadePieces, type RegenOptions } from '@shared/regenerate';
import { castVoices, characterLine, isTalkingStyle, overlapProblems, silentProblems } from '@shared/cast';
import { characterPreviewVoice, isPreviewVoice, previewFileName, type PreviewLine } from '@shared/narrationPreview';
import {
  activePlaybook,
  getDataDir,
  listEpisodeDirs,
  loadEpisode,
  loadSettings,
  newEpisodeSteps,
  OWN_PLAYBOOK,
  resolveIn,
  saveEpisode,
  writeJson,
} from './store';

/** The 4:5 render for the feeds sits next to the 9:16 as <slug>-4x5.mp4. */
const FEED_FILE = /-4x5\.mp4$/i;

export interface PipelineEvents {
  episode: (e: EpisodeState) => void;
  activity: (a: ActivityEvent) => void;
  queue: (q: QueueSnapshot) => void;
  pickFile: (title: string, extensions: string[]) => Promise<string | null>;
  /** Moves a folder to the recycle bin. */
  trash: (dir: string) => Promise<void>;
  /** Modo automático: sends what is missing of the video (9:16 and 4:5), the texts and the miniaturas, `variant` last. Not delivered. */
  autoUpload: (id: string, variant: CoverVariant) => Promise<void>;
}

const now = () => new Date().toISOString();

/** What is kept of each deleted episode, one per line, in the data folder. */
const DELETED = 'eliminados.jsonl';

/** API keys saved in Settings (loaded lazily: secrets need Electron's safeStorage). */
function keys(): Record<string, string> {
  try {
    return (require('./secrets') as typeof import('./secrets')).getSecrets();
  } catch {
    return {};
  }
}

/** Why a provider cannot be used now (not connected, key missing), or null. */
export function providerBlock(providerId: string, secrets: Record<string, string>): string | null {
  const p = provider(providerId);
  if (!p?.implemented) return `${p?.name ?? providerId} aún no está disponible en AdFlow.`;
  if (p.secret && !secrets[p.secret]) return `Falta la ${SECRET_LABELS[p.secret] ?? p.secret} en Ajustes → Proveedores.`;
  return null;
}

/** URL the renderer can load for a local file (served by the adflow:// protocol). */
/** A short fingerprint of a file's bytes. */
export function fileHash(abs: string): string {
  return createHash('sha1').update(fs.readFileSync(abs)).digest('hex').slice(0, 16);
}

/**
 * Miniaturas from before each one was sent on its own: Codex's moves to its own file and, if it was
 * already in the panel, it is recorded as sent (its version, as it is now). A choice per format of an
 * earlier version («chosen») goes away: a miniatura is sent whole. True when something changed.
 */
function migrateCovers(e: EpisodeState, dir: string): boolean {
  const c = e.covers as (CoverState & { chosen?: unknown }) | undefined;
  if (!c || c.sent) return false;
  const abs = (rel: string) => path.join(dir, rel);
  const legacy = !c.style; // Codex's was the only one: the miniatura in use was it.
  if (legacy)
    for (const f of COVER_FORMATS)
      if (fs.existsSync(abs(coverFile(f))) && !fs.existsSync(abs(illustratedFile(f)))) {
        fs.mkdirSync(path.dirname(abs(illustratedFile(f))), { recursive: true });
        fs.copyFileSync(abs(coverFile(f)), abs(illustratedFile(f)));
      }
  const files = COVER_FORMATS.map((f) => abs(illustratedFile(f)));
  // Drawn again after the upload: not what the panel has.
  const redrawn = legacy && c.uploaded && COVER_FORMATS.some((f) => fs.existsSync(abs(coverFile(f))) && fs.statSync(abs(coverFile(f))).mtimeMs > Date.parse(c.uploaded!.at));
  const next: CoverState & { chosen?: unknown } = { ...c, style: c.style ?? 'ilustrada', sent: {} };
  delete next.chosen;
  if (c.uploaded && !redrawn && files.every((f) => fs.existsSync(f))) {
    next.sent = { ilustrada: { version: c.uploaded.version, at: c.uploaded.at, hash: files.map(fileHash).join(':') } };
    next.current = 'ilustrada';
  }
  e.covers = next;
  return true;
}

/** A file:// URL that changes with the file, for the pages that compose the miniaturas. */
const versionedUrl = (abs: string) => `${pathToFileURL(abs).href}?v=${Math.round(fs.statSync(abs).mtimeMs)}`;

export function fileUrl(abs: string): string {
  const v = fs.existsSync(abs) ? Math.round(fs.statSync(abs).mtimeMs) : 0;
  return `adflow://file/${encodeURIComponent(pathToFileURL(abs).href)}?v=${v}`;
}

/**
 * The Claude account an episode runs with. If the one it was created with has since been removed, the current default
 * account is used, never silently the system session (an empty config dir).
 */
export function brainAccount(claude: Settings['claude'], accountId: string): Settings['claude']['accounts'][number] | undefined {
  return claude.accounts.find((a) => a.id === accountId) ?? claude.accounts.find((a) => a.id === claude.defaultAccount);
}

function readJsonFile<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

/** Bumped when the speech measure changes, so clips measured before are measured again. */
const SPEECH_CHECK_VERSION = 2;

/** What AdFlow keeps about each clip (.adflow/clips.json). */
interface ClipStateEntry {
  status: ClipItem['status'];
  error?: string;
  flowUrl?: string;
  /** Where its speech ends, measured from the file with this mtime. */
  speech?: { mtime: number; end: number | null; duration: number; v?: number };
}

export class Pipeline {
  readonly queue: WorkQueue;
  private dirs = new Map<string, string>();
  /** Episodes being taken in their source right now («Comenzar con el guion»): true once they are ours. */
  private claiming = new Map<string, Promise<boolean>>();
  /** The question each episode's chat is answering (questions mode), to stop it. */
  private asking = new Map<string, AbortController>();

  /** Actions and automatic runs still going, per episode. */
  private going = new Map<string, number>();
  /** Episodes being deleted: they take no new work and report nothing. */
  private deleting = new Set<string>();

  constructor(private ev: PipelineEvents) {
    // Every Claude run made for an episode (steps, format fixes, clips, voices) lands in its costs.
    onBrainUsage((tag, res) => {
      if (!tag || (!res.tokens && res.costUsd === undefined)) return;
      try {
        this.update(tag.episodeId, (x) =>
          x.costs.push({ at: now(), step: tag.step, provider: 'claude-cli', label: tag.label, usd: res.costUsd, tokens: res.tokens, model: res.model, durationMs: res.durationMs }),
        );
      } catch {
        /* the episode was removed meanwhile */
      }
    });
    const s = loadSettings();
    this.queue = new WorkQueue(s.concurrency, (q) => ev.queue(q));
    for (const dir of listEpisodeDirs()) {
      const e = loadEpisode(dir);
      if (!e) continue;
      this.dirs.set(e.id, dir);
      // A step left "working" by a crash or a closed app goes back to review/ready.
      let changed = false;
      for (const id of STEP_IDS) {
        if (e.steps[id].status === 'working') {
          e.steps[id] = { ...e.steps[id], status: 'error', error: 'Se interrumpió porque AdFlow se cerró.' };
          monitor({ level: 'warn', area: 'paso', step: id, episodeId: e.id, episodeTitle: e.title, message: 'Quedó a medias porque AdFlow se cerró mientras trabajaba.' });
          changed = true;
        }
      }
      // The same for the miniaturas, which are made outside the steps.
      if (e.covers?.status === 'working') {
        e.covers = { ...e.covers, status: 'error', error: 'La creación de las miniaturas se interrumpió porque AdFlow se cerró. Vuelve a crearlas.' };
        changed = true;
      }
      if (migrateCovers(e, dir)) changed = true;
      // Modo automático cut by a closed app: it goes back to the queue, first in line (same queuedAt).
      if (e.auto?.state === 'running') {
        e.auto = { ...e.auto, state: 'queued' };
        changed = true;
      }
      if (changed) saveEpisode(e);
    }
    setTimeout(() => void this.pumpAuto(), 3000);
  }

  // ── Episodes ──────────────────────────────────────────────────────────────────────────────

  /** The episodes of the active source, each linked to its local AdFlow episode when there is one. */
  async library(): Promise<LibraryItem[]> {
    const settings = loadSettings();
    // The team playbook is refreshed now and then; a failed refresh never blocks the list.
    if (settings.episodeSource === 'produccion-redes') await ensureTeamPlaybook().catch(() => undefined);
    const pb = activePlaybook(settings);
    const src = getSource(settings.episodeSource);
    const items = await src.list(pb);
    const locals = this.list();
    const styles = this.pendingStyles();
    const slash = (p: string) => p.replace(/\\/g, '/');
    return items.map((i) => {
      const local =
        locals.find((e) => e.source?.id === src.id && e.source.episodeId === i.id) ??
        // Same episode folder, here or in a repo (episodes made before the playbook came from the admin).
        (i.folder ? locals.find((e) => this.relFolder(e) === i.folder || slash(e.dir).endsWith(`/${i.folder}`)) : undefined) ??
        // Same case and title, made with no source or with another one (e.g. the local files before the admin).
        locals.find((e) => src.shared && e.source?.id !== 'local' && e.source?.id !== src.id && e.caseNumber === i.caseNumber && e.title === i.title);
      // The link follows the active source, so its progress is reported there.
      if (local && (local.source?.id !== src.id || local.source.episodeId !== i.id)) this.update(local.id, (x) => (x.source = { id: src.id, episodeId: i.id }));
      const synced = local && src.shared ? this.syncWithSource(local, i) : local;
      const progress = synced ? toTeamStatus(synced) : undefined;
      const status = i.status === 'publicado' ? 'publicado' : (progress?.status ?? i.status);
      // The latest change, here or in the source (ISO strings compare in time order).
      const updatedAt = [synced?.updatedAt, i.updatedAt].filter(Boolean).sort().pop();
      return { ...i, sourceId: src.id, episodeId: local?.id, visualStyle: local ? local.visualStyle : styles[i.id], progress, status, publication: local?.publication ?? i.publication, createdAt: i.createdAt ?? synced?.createdAt, updatedAt };
    });
  }

  /**
   * Keeps this computer and the team panel in step: Publicado is marked in the panel and read back here;
   * the panel's Terminado means the episode was delivered (maybe from another computer); anything else that differs is reported again (a report that failed once, e.g. a render
   * that broke and was fixed later, is never resent by itself because the local status did not change).
   */
  private syncWithSource(local: EpisodeState, remote: SourceEpisode): EpisodeState {
    if (remote.status === 'publicado' && remote.publication) {
      const same = JSON.stringify(local.publication ?? null) === JSON.stringify(remote.publication);
      return same ? local : this.update(local.id, (x) => (x.publication = remote.publication));
    }
    let e = local;
    if (e.publication) e = this.update(e.id, (x) => (x.publication = undefined));
    // Being made again: the panel keeps the old delivery until the new one.
    if (remote.status === 'terminado' && e.reworking) return e;
    if (remote.status === 'terminado' && (!e.delivered || e.steps.publish.status !== 'approved') && e.steps.prep.status === 'approved') {
      return this.markDelivered(e.id, e.delivered?.version);
    }
    const mine = toTeamStatus(e);
    if (e.source && (mine.status !== remote.status || (mine.status === 'en_produccion' && mine.step !== remote.step))) {
      this.report(e);
    }
    return e;
  }

  private relFolder(e: EpisodeState): string {
    const pb = activePlaybook(loadSettings(), e);
    return path.relative(resolveIn(pb, pb.episodesRoot), e.dir).replace(/\\/g, '/');
  }

  list(): EpisodeState[] {
    return [...this.dirs.values()]
      .map((d) => loadEpisode(d))
      .filter((e): e is EpisodeState => !!e)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  get(id: string): EpisodeState {
    const dir = this.dirs.get(id);
    const e = dir ? loadEpisode(dir) : null;
    if (!e) throw new Error(`No se encontró el episodio ${id}.`);
    return e;
  }

  private update(id: string, fn: (e: EpisodeState) => void): EpisodeState {
    const e = this.get(id);
    const before = JSON.stringify(toTeamStatus(e));
    fn(e);
    saveEpisode(e);
    this.ev.episode(e);
    if (JSON.stringify(toTeamStatus(e)) !== before) this.report(e);
    return e;
  }

  private report(e: EpisodeState): void {
    if (!e.source || this.deleting.has(e.id)) return;
    const settings = loadSettings();
    getSource(e.source.id).report(activePlaybook(settings, e), e.source.episodeId, toTeamStatus(e), settings.userName).catch(() => {});
  }

  private async track<T>(id: string, fn: () => Promise<T>): Promise<T> {
    this.going.set(id, (this.going.get(id) ?? 0) + 1);
    try {
      return await fn();
    } finally {
      const left = this.going.get(id)! - 1;
      if (left) this.going.set(id, left);
      else this.going.delete(id);
    }
  }

  /**
   * Deletes the episode from this computer: stops its work, deletes what it had sent to the panel when it is
   * still in production (first, so a failure there leaves everything as it was) and moves its folder to the
   * recycle bin. Its state and spending are kept in eliminados.jsonl.
   */
  async deleteEpisode(id: string): Promise<void> {
    const fromPanel = deletesFromPanel(this.get(id));
    if (this.deleting.has(id)) throw new Error('Este episodio ya se está eliminando.');
    this.deleting.add(id);
    try {
      if (this.get(id).auto) {
        this.autoStopped.add(id);
        this.setAuto(id, undefined);
      }
      this.asking.get(id)?.abort();
      // Again on each turn: an action of several jobs may queue the next one after a job is stopped.
      for (let i = 0; this.queue.isBusy(id) || this.going.has(id); i++) {
        if (i === 120) throw new Error('No se pudo detener lo que está haciendo el episodio. No se borró nada: espera a que termine y vuelve a intentar.');
        this.queue.cancel(id);
        await new Promise((r) => setTimeout(r, 250));
      }
      const e = this.get(id);
      let panel = '';
      if (fromPanel && e.source) {
        const gone = await getSource(e.source.id).discard?.(activePlaybook(loadSettings(), e), e.source.episodeId);
        panel = gone ? ' También se borraron sus archivos del panel.' : ' Lo que hay en el panel se conserva: solo se elimina desde ahí.';
      }
      // A program just stopped can hold a file for a moment.
      for (let i = 0; ; i++) {
        try {
          await this.ev.trash(e.dir);
          break;
        } catch (err) {
          if (i === 2) throw new Error(`No se pudo borrar la carpeta: un archivo está en uso. Ciérralo en otros programas y vuelve a intentar.${panel} (${String((err as Error)?.message ?? err)})`);
          await new Promise((r) => setTimeout(r, 1000));
        }
      }
      fs.appendFileSync(path.join(getDataDir(), DELETED), `${JSON.stringify(e)}\n`);
      this.log(id, 'info', 'paso', `Eliminado de este equipo: «${e.title}».${panel}`);
      this.dirs.delete(id);
      this.ev.episode(e);
    } finally {
      this.deleting.delete(id);
    }
  }

  /** The kept state of the deleted episodes, but those brought back from the recycle bin. */
  deletedEpisodes(): EpisodeState[] {
    const file = path.join(getDataDir(), DELETED);
    if (!fs.existsSync(file)) return [];
    const here = new Set(this.list().map((e) => e.id + e.createdAt));
    const kept = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as EpisodeState);
    // Deleted, brought back and deleted again: only the last one counts.
    return [...new Map(kept.map((e) => [e.id + e.createdAt, e])).entries()].filter(([k]) => !here.has(k)).map(([, e]) => e);
  }

  patch(id: string, patch: Partial<Pick<EpisodeState, 'providers' | 'voice' | 'cast' | 'voiceCreditLimit' | 'voiceUnlimited' | 'closingVoice' | 'videoConfig' | 'brain' | 'feed45' | 'format' | 'formatOptions' | 'visualStyle' | 'life'>>): EpisodeState {
    // The format decides the script, the steps and the Remotion template: it is fixed once Preparación is approved.
    const e0 = this.get(id);
    const changes = ('format' in patch && patch.format !== e0.format) || ('formatOptions' in patch && JSON.stringify(patch.formatOptions) !== JSON.stringify(e0.formatOptions));
    if (changes && e0.steps.prep.status === 'approved') {
      throw new Error('El formato se elige en Preparación, antes de escribir el guion.');
    }
    const restyled = 'visualStyle' in patch && (patch.visualStyle ?? 'normal') !== (e0.visualStyle ?? 'normal');
    // The script styles (SCRIPT_STYLES) change the script and the images: like the format, fixed after Preparación.
    const scriptStyle = (v?: VisualStyle) => !!v && SCRIPT_STYLES.includes(v);
    if (restyled && e0.steps.prep.status === 'approved' && (scriptStyle(patch.visualStyle) || scriptStyle(e0.visualStyle))) {
      throw new Error(`El estilo ${styleLabel(scriptStyle(patch.visualStyle) ? patch.visualStyle : e0.visualStyle)} cambia el guion y las imágenes: se elige en Preparación.`);
    }
    if ('life' in patch && lifeOn(patch) !== lifeOn(e0) && !['locked', 'ready'].includes(e0.steps.images.status)) {
      throw new Error('«Personajes con vida» se elige antes de crear las imágenes.');
    }
    const out = this.update(id, (e) => Object.assign(e, patch));
    // A montage already made keeps its look until Claude brings the new style in («Renderizar con los cambios»).
    if (restyled)
      this.noteForRender(
        id,
        patch.visualStyle && patch.visualStyle !== 'normal'
          ? `Estilo visual: ${styleLabel(patch.visualStyle)} (cámbialo en todo el montaje según la nota del estilo; quita lo del estilo anterior)`
          : 'Estilo visual: Normal (quita lo del estilo anterior: clips de public/escenas-25d, piezas de src/estilos; las imágenes vuelven a la imagen fija con acercamiento)',
      );
    return out;
  }

  /** What the brain will get about an episode of the active source, before it is created. */
  async sourceBrief(sourceEpisodeId: string): Promise<string> {
    const settings = loadSettings();
    const item = (await this.library()).find((i) => i.id === sourceEpisodeId);
    const raw = await getSource(settings.episodeSource).brief(activePlaybook(settings), sourceEpisodeId);
    return scriptReference(raw, { title: item?.title ?? '', businessType: item?.businessType, solution: item?.solution, summary: item?.summary });
  }

  /**
   * Creates (or opens) the local episode of a source episode. It is not taken in the source yet: the
   * name goes on it when its script starts (owner's decision, Nov 2026), see takeInSource.
   */
  /** The style chosen in «Nuevo episodio / video», kept (on disk) until that episode is opened here. */
  rememberStyle(sourceEpisodeId: string, style: VisualStyle): void {
    writeJson(path.join(getDataDir(), PENDING_STYLES), { ...this.pendingStyles(), [sourceEpisodeId]: style });
  }

  private pendingStyles(): Record<string, VisualStyle> {
    const file = path.join(getDataDir(), PENDING_STYLES);
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  }

  private takeStyle(sourceEpisodeId: string): VisualStyle | undefined {
    const { [sourceEpisodeId]: style, ...rest } = this.pendingStyles();
    if (style) writeJson(path.join(getDataDir(), PENDING_STYLES), rest);
    return style;
  }

  async createFromSource(sourceEpisodeId: string): Promise<EpisodeState> {
    const item = (await this.library()).find((i) => i.id === sourceEpisodeId);
    if (!item) throw new Error('Este episodio ya no está disponible.');
    if (item.episodeId) return this.get(item.episodeId);
    // Started (or finished) on another computer: it is only consulted here, never created again.
    if (getSource(item.sourceId).shared && item.status !== 'pendiente') {
      throw new Error('Este episodio empezó en otro dispositivo: aquí solo puedes consultarlo.');
    }
    const settings = loadSettings();
    const pb = activePlaybook(settings);
    const root = resolveIn(pb, pb.episodesRoot);
    const folder = item.folder ?? `${serieSlug(item.businessType)}/${episodeSlug(item.title)}`;
    const dir = path.join(root, folder);
    fs.mkdirSync(dir, { recursive: true });
    // Someone already approved its script on another computer: start from it.
    if (!fs.existsSync(path.join(dir, 'escenas.json'))) {
      const saved = await getSource(item.sourceId).script?.(pb, item.id).catch(() => null);
      if (saved?.escenas) {
        fs.writeFileSync(path.join(dir, 'guion.md'), saved.guion, 'utf8');
        fs.writeFileSync(path.join(dir, 'escenas.json'), saved.escenas, 'utf8');
      }
    }
    const [serie, slug] = folder.split('/');
    const e: EpisodeState = {
      // Apart from the team's: both may have the same series and title.
      id: pb.id === OWN_PLAYBOOK ? `${OWN_PLAYBOOK}/${folder}` : folder,
      playbookId: pb.id,
      format: item.format,
      formatOptions: item.formatOptions,
      visualStyle: this.takeStyle(item.id),
      source: { id: item.sourceId, episodeId: item.id },
      title: item.title,
      serie,
      slug,
      dir,
      caseNumber: item.caseNumber,
      businessType: item.businessType,
      solution: item.solution,
      createdAt: now(),
      updatedAt: now(),
      current: 'prep',
      steps: newEpisodeSteps(),
      providers: { ...settings.defaults },
      brain: { account: settings.claude.defaultAccount, model: settings.claude.model, sessions: {} },
      closingVoice: 'narrator',
      costs: [],
      versions: {},
    };
    // An episode made by hand that already has its script starts at the script review.
    if (fs.existsSync(path.join(dir, 'escenas.json'))) {
      // It starts in process, so it is taken now: if someone else has it, nothing is created here.
      await getSource(item.sourceId).claim(pb, item.id, settings.userName);
      e.steps.prep = { status: 'approved', updatedAt: now() };
      e.steps.script = { status: 'review', updatedAt: now(), note: 'Se cargó el guion guardado del episodio. Revísalo y apruébalo para continuar.' };
      e.current = 'script';
    }
    this.dirs.set(e.id, dir);
    saveEpisode(e);
    this.ev.episode(e);
    // The admin hears the exact status right away (e.g. waiting for your review at Preparación).
    getSource(item.sourceId).report(pb, item.id, toTeamStatus(e), settings.userName).catch(() => {});
    return e;
  }

  /** Monitoreo: a line in the app-wide log, with the episode's name. */
  private log(id: string, level: MonitorLevel, area: MonitorArea, message: string, step?: StepId, detail?: string) {
    let episodeTitle: string | undefined;
    try {
      episodeTitle = this.get(id).title;
    } catch {
      /* removed meanwhile */
    }
    monitor({ level, area, message, episodeId: id, episodeTitle, step, detail });
  }

  // ── Modo automático ───────────────────────────────────────────────────────────────────────

  /** An automático run is going (only one at a time: renders share the computer). */
  private autoBusy = false;
  /** Episodes asked to stop while running. */
  private autoStopped = new Set<string>();

  private setAuto(id: string, auto: AutoState | undefined) {
    this.update(id, (e) => (e.auto = auto));
  }

  private queueAuto(id: string, coverStyle: AutoState['coverStyle'] = 'ambas', fromScript?: AutoState['fromScript']): void {
    const e = this.get(id);
    if (e.auto?.state === 'queued' || e.auto?.state === 'running') return;
    const blocked = autoBlock(e, this.clipScenes(id).length, !!fromScript);
    if (blocked) {
      this.log(id, 'warn', 'automático', `No se pudo poner en cola: ${blocked}`);
      return void this.setAuto(id, { state: 'error', queuedAt: now(), error: blocked });
    }
    this.log(id, 'info', 'automático', 'Puesto en cola.');
    this.setAuto(id, { state: 'queued', queuedAt: now(), coverStyle, fromScript });
    this.activity(id, e.current, 'info', 'En cola del modo automático: seguirá solo hasta Entrega, lo subirá al panel y esperará tu aprobación.');
    void this.pumpAuto();
  }

  private stopAuto(id: string): void {
    const e = this.get(id);
    this.log(id, 'info', 'automático', e.auto?.state === 'running' ? `Detenido a mano en ${e.auto.step ?? '?'}.` : 'Quitado de la cola.', e.auto?.step);
    if (e.auto?.state === 'running') {
      this.autoStopped.add(id);
      if (e.auto.step) this.queue.cancel(id, e.auto.step);
    }
    this.setAuto(id, undefined);
  }

  private async pumpAuto(): Promise<void> {
    if (this.autoBusy) return;
    this.autoBusy = true;
    try {
      // ponytail: one episode at a time, in queue order; parallel runs would fight for the CPU.
      for (let next = nextAuto(this.list()); next; next = nextAuto(this.list())) await this.track(next.id, () => this.runAuto(next.id));
    } finally {
      this.autoBusy = false;
    }
  }

  /** The scenes of a step whose image or clip is not made yet. */
  private missingFiles(id: string, step: StepId): string[] {
    if (this.get(id).steps[step].skipped) return [];
    return (step === 'images' ? this.images(id) : step === 'videos' ? this.clips(id) : []).filter((x) => !x.exists).map((x) => x.sceneId);
  }

  /** The action that does what a step still lacks (only what is missing: nothing done is made again). */
  private autoAction(id: string, step: (typeof AUTO_STEPS)[number]): PipelineAction | null {
    if (step === 'images') return this.images(id).length ? { step, type: 'generate' } : { step, type: 'prepare' };
    if (step === 'videos') {
      const clips = this.clips(id);
      if (!clips.length) return { step, type: 'generate' };
      const pending = clips.filter((c) => c.status !== 'done').map((c) => c.sceneId);
      return pending.length ? { step, type: 'generate', sceneIds: pending } : null;
    }
    if (step === 'voice') {
      const pending = this.narration(id).filter(needsTake).map((l) => l.id);
      return pending.length ? { step, type: 'generate', lineIds: pending } : null;
    }
    return { step, type: 'build' };
  }

  private async runAuto(id: string): Promise<void> {
    this.autoStopped.delete(id);
    const { queuedAt = now(), coverStyle = 'ambas', fromScript } = this.get(id).auto ?? {};
    const set = (patch: Partial<AutoState>) => this.setAuto(id, { state: 'running', queuedAt, coverStyle, fromScript, ...patch });
    const stopped = () => this.autoStopped.has(id) || this.get(id).auto?.state !== 'running';
    const fail = (step: StepId, error: string, detail?: string) => {
      this.log(id, 'error', 'automático', `Se detuvo: ${error}`, step, detail);
      set({ state: 'error', step, error });
      this.activity(id, step, 'error', `Modo automático detenido: ${error}`);
    };
    try {
      if (fromScript && this.get(id).steps.script.status !== 'approved') {
        set({ step: 'prep' });
        if (this.get(id).steps.prep.status !== 'approved') await this.act(id, { step: 'prep', type: 'approve' });
        if (stopped()) return;
        const prep = this.get(id).steps.prep;
        if (prep.status !== 'approved') return fail('prep', prep.error ?? 'no se pudo tomar el episodio.');
        set({ step: 'script' });
        if (this.get(id).steps.script.status !== 'review') await this.act(id, { step: 'script', type: 'generate' });
        if (stopped()) return;
        const s = this.get(id).steps.script;
        if (s.status !== 'review') return fail('script', s.error ?? 'el guion no se terminó.');
        if (fromScript === 'review') return fail('script', 'el guion está escrito y espera que lo revisen.');
        const { script } = this.script(id);
        const wrong = script ? checkScript(script, episodeConfig(activePlaybook(loadSettings(), this.get(id)), this.get(id))).filter((c) => !c.ok) : [];
        if (!script || wrong.length) return fail('script', `el guion no pasó sus revisiones: ${wrong.map((c) => `${c.label} (${c.detail})`).join('; ') || 'no se pudo leer'}`);
        await this.act(id, { step: 'script', type: 'approve' });
        const blocked = autoBlock(this.get(id), this.clipScenes(id).length);
        if (blocked) return fail('script', blocked);
      }
      for (const step of AUTO_STEPS) {
        if (this.get(id).steps[step].status === 'approved') continue;
        set({ step });
        this.log(id, 'info', 'automático', 'Sigue con este paso.', step);
        if (this.get(id).steps[step].status !== 'review' || this.missingFiles(id, step).length) {
          const action = this.autoAction(id, step);
          if (action) await this.act(id, action);
          // Nothing left to make (a failed clip uploaded by hand): its old error is done with.
          else this.setStatus(id, step, 'review', { error: undefined });
        }
        if (stopped()) return;
        const s = this.get(id).steps[step];
        if (s.status === 'error' || s.status === 'working') return fail(step, s.error ?? 'el paso no terminó.');
        // The same approval as the button, with its checks (takes missing, a render without the changes…).
        await this.act(id, { step, type: 'approve' });
        const after = this.get(id).steps[step];
        if (after.status !== 'approved') return fail(step, after.error ?? 'no se pudo aprobar.');
      }
      // Entrega: the ad texts and the miniatura are made and sent with the video; it is never marked delivered.
      set({ step: 'publish' });
      if (!this.adCopy(id)) {
        await this.act(id, { step: 'publish', type: 'adCopy' });
        if (stopped()) return;
        if (this.get(id).steps.publish.status === 'error') return fail('publish', this.get(id).steps.publish.error ?? 'no se escribieron los textos.');
      }
      for (const style of autoCovers(coverStyle, this.coverItems(id), this.get(id).covers)) {
        await this.act(id, { step: 'publish', type: 'covers', style });
        if (stopped()) return;
        if (this.get(id).covers?.status === 'error') return fail('publish', this.get(id).covers?.error ?? 'no se hicieron las miniaturas.');
      }
      let uploaded = false;
      if (sendsToPanel(this.get(id))) {
        try {
          await this.ev.autoUpload(id, STYLE_VARIANT[!coverStyle || coverStyle === 'ambas' ? 'ilustrada' : coverStyle]);
        } catch (err) {
          return fail('publish', `no se pudo subir al panel: ${String((err as Error)?.message ?? err)}`, errorDetail(err));
        }
        if (stopped()) return;
        uploaded = true;
      }
      set({ state: 'review', step: 'publish', uploaded });
      this.log(id, 'info', 'automático', `Terminó${uploaded ? ' y subió todo al panel' : ''}: espera tu aprobación.`, 'publish');
      this.activity(
        id,
        'publish',
        'info',
        `Modo automático terminado${uploaded ? ': video, textos y miniatura en el panel' : ''}. Revísalo y entrégalo tú.`,
      );
    } catch (err) {
      fail(this.get(id).auto?.step ?? 'images', String((err as Error)?.message ?? err), errorDetail(err));
    }
  }

  // ── Actions ───────────────────────────────────────────────────────────────────────────────

  async act(id: string, a: PipelineAction): Promise<unknown> {
    if (this.deleting.has(id)) throw new Error('Este episodio se está eliminando.');
    return this.track(id, () => this.perform(id, a));
  }

  private async perform(id: string, a: PipelineAction): Promise<unknown> {
    // The chat touches no step: it runs beside whatever the step is doing. A change goes to the step
    // only when the person confirms what Claude proposed.
    if (a.type === 'ask') return this.ask(id, a.step, a.message, a.target);
    if (a.type === 'confirmChange') return this.confirmChange(id, a.accept);
    if (a.type === 'cancelAsk') return void this.asking.get(id)?.abort();
    if (a.type === 'autoQueue') return this.queueAuto(id, a.coverStyle, a.fromScript);
    if (a.type === 'autoStop') return this.stopAuto(id);
    if (a.type === 'applyPending') return this.applyPending(id, a.step);
    if (a.type === 'discardPending') return void this.dropPending(id, a.step, a.at ? [a.at] : undefined);
    // «Comenzar con el guion» sends the approval and the script right after: the script waits until
    // the episode is ours in its source.
    if (a.step === 'script' && this.claiming.has(id)) {
      if (!(await this.claiming.get(id))) return;
    } else if (a.step === 'script' && (a.type === 'generate' || a.type === 'regenerate') && this.get(id).steps.prep.status !== 'approved')
      throw new Error('Primero aprueba Preparación: ahí se toma el episodio y se define qué pasos lleva.');
    switch (a.type) {
      case 'approve':
        if (this.get(id).steps[a.step].pending?.length)
          return void this.activity(id, a.step, 'error', 'Este paso tiene cambios pendientes del chat: aplícalos o descártalos antes de aprobar.');
        if (a.step === 'prep' && this.get(id).source && !this.get(id).reworking && this.get(id).steps.prep.status !== 'approved') {
          const taking = this.takeInSource(id);
          this.claiming.set(id, taking);
          const ok = await taking.finally(() => setTimeout(() => this.claiming.delete(id), 5_000));
          if (!ok) return;
        }
        if (a.step === 'render' && (this.get(id).steps.render.unrendered?.length || this.get(id).steps.render.upstream?.length || this.get(id).steps.render.outdated))
          return void this.setStatus(id, 'render', 'error', { error: 'El video no tiene los últimos cambios (del chat o de otros pasos): pulsa «Renderizar con los cambios» y revísalo antes de aprobar.' });
        if (a.step === 'voice') {
          const pending = this.narration(id).filter(needsTake);
          if (pending.length) return void this.setStatus(id, 'voice', 'error', { error: voiceProblem(pending) });
        }
        if (a.step === 'images' || a.step === 'videos') {
          const absent = this.missingFiles(id, a.step);
          if (absent.length) return void this.setStatus(id, a.step, 'error', { error: `Todavía falta: ${absent.join(', ')}.` });
        }
        return void this.approve(id, a.step);
      case 'reopen':
        return void this.update(id, (e) => {
          e.steps[a.step] = { ...e.steps[a.step], status: 'review' };
          e.current = a.step;
        });
      case 'cancel':
        return this.queue.cancel(id, a.step);
    }
    // A change to the script is a change to the script: it is reviewed again, and so are the steps
    // that depend on a narration line that changed.
    if (a.step === 'script' && a.type === 'feedback') return this.scriptFeedback(id, a.message, a.sceneId);
    // A message to Claude on an approved step keeps it approved (and where the episode was): it runs
    // as working, and if it ends fine the approval comes back instead of «Esperando por ti». The same
    // for «Otra versión» of the ad texts once Entrega is approved (owner's decision, Dec 2026): the
    // newest texts go to the panel and the episode stays delivered.
    const keepsApproval = a.type === 'feedback' || (a.step === 'publish' && a.type === 'adCopy');
    if (keepsApproval && this.get(id).steps[a.step].status === 'approved') {
      const current = this.get(id).current;
      const res = await this.run(id, a);
      if (this.get(id).steps[a.step].status === 'review') {
        this.update(id, (e) => {
          e.steps[a.step] = { ...e.steps[a.step], status: 'approved', updatedAt: now(), error: undefined };
          e.current = current;
        });
      }
      return res;
    }
    return this.run(id, a);
  }

  /** The script files as they are now, to tell whether a change touched them. */
  private scriptFiles(id: string): string {
    const dir = this.get(id).dir;
    return ['guion.md', 'escenas.json'].map((f) => (fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : '')).join('\u0000');
  }

  /**
   * A message to Claude about the script, optionally about one scene (picked on its card). When Claude
   * really changes the script, the script goes back to review (even if it was approved); when a
   * narration line changed, the narrator's voice and the final render, if approved, go back to review
   * too, since their takes and video no longer match. A message that changes nothing keeps everything.
   */
  private async scriptFeedback(id: string, message: string, sceneId?: string): Promise<unknown> {
    const wasApproved = this.get(id).steps.script.status === 'approved';
    const current = this.get(id).current;
    const filesBefore = this.scriptFiles(id);
    const scenesBefore = this.script(id).script?.escenas ?? [];
    const dialoguesBefore = this.dialogues(id);
    const scene = sceneId ? scenesBefore.find((s) => s.id === sceneId) : undefined;
    const res = await this.brainStep(
      id,
      'script',
      P.scriptFeedbackPrompt(message, scene ? { id: scene.id, narration: sceneNarration(scene)?.text } : undefined),
    );
    // Failed or stopped: the step shows that, and nothing downstream changes.
    if (this.get(id).steps.script.status !== 'review') return res;
    if (this.scriptFiles(id) === filesBefore) {
      if (wasApproved)
        this.update(id, (e) => {
          e.steps.script = { ...e.steps.script, status: 'approved', updatedAt: now(), error: undefined };
          e.current = current;
        });
      return res;
    }
    this.noteDialogueChanges(id, dialoguesBefore);
    const changed = changedNarration(scenesBefore, this.script(id).script?.escenas ?? [], this.talking(id));
    if (!changed.length) return res;
    const which = changed.join(', ');
    const reopened: string[] = [];
    this.update(id, (e) => {
      for (const [step, label] of [['voice', 'Voz'], ['render', 'Render final']] as const) {
        if (e.steps[step].status !== 'approved' || e.steps[step].skipped) continue;
        reopened.push(label);
        e.steps[step] = {
          ...e.steps[step],
          status: 'review',
          updatedAt: now(),
          outdated:
            step === 'voice'
              ? `La locución de ${which} cambió en el guion: regenera esa frase y vuelve a aprobar.`
              : `La locución de ${which} cambió en el guion: pulsa «Renderizar con los cambios» y vuelve a aprobar.`,
        };
      }
      e.current = 'script';
    });
    this.activity(
      id,
      'script',
      'info',
      `Cambió la locución de ${which}.${reopened.length ? ` ${reopened.join(' y ')} vuelve${reopened.length > 1 ? 'n' : ''} a revisión.` : ''} Aprueba el guion de nuevo para seguir.`,
    );
    return res;
  }

  /** Every action except approve, reopen and cancel. */
  private async run(id: string, a: PipelineAction): Promise<unknown> {
    if (a.step === 'script') {
      if (a.type === 'generate') return this.brainStep(id, 'script', P.scriptPrompt(this.get(id).title, this.formatRules(id)) + this.styleScript(id), { fresh: true });
      if (a.type === 'regenerate') {
        this.archive(id, 'script', ['guion.md', 'escenas.json']);
        return this.brainStep(id, 'script', P.scriptPrompt(this.get(id).title, this.formatRules(id)) + this.styleScript(id), { fresh: true });
      }
    }
    if (a.step === 'images') {
      if (a.type === 'prepare') {
        await this.brainStep(id, 'images', P.imagesPrompt(this.hasLife(id)), { fresh: true, keepWorking: true });
        if (this.get(id).steps.images.status !== 'error') return this.generateImages(id);
        return;
      }
      if (a.type === 'generate') return this.generateImages(id, a.sceneIds);
      if (a.type === 'feedback') {
        const res = await this.brainStep(id, 'images', P.imageFeedbackPrompt(a.sceneId, a.message), { keepWorking: true });
        // Without Claude's change the image would be drawn again as it was.
        if (this.get(id).steps.images.status === 'error') return res;
        const scenes = a.sceneId ? [a.sceneId] : /ESCENAS:\s*([\w,\s]+)/.exec(res ?? '')?.[1].split(',').map((s) => s.trim()).filter(Boolean);
        return this.generateImages(id, scenes?.length ? scenes : undefined);
      }
    }
    if (a.step === 'videos') {
      if (a.type === 'prepare') return this.prepareClips(id);
      if (a.type === 'addClip') return this.addClip(id, a.sceneId);
      if (a.type === 'removeClip') return void this.removeClip(id, a.sceneId);
      if (a.type === 'feedback') {
        const before = this.dialogues(id);
        const res = await this.brainStep(id, 'videos', P.videoFeedbackPrompt(a.sceneId, a.message));
        this.noteDialogueChanges(id, before);
        return res;
      }
      if (a.type === 'import') return this.importClip(id, a.sceneId);
      if (a.type === 'generate') {
        // The prompts are an inner detail of generating: written (for the chosen model) on the first run.
        if (!this.clips(id).length) {
          await this.prepareClips(id, true);
          if (this.get(id).steps.videos.status === 'error' || !this.clips(id).length) return;
        }
        return this.generateClips(id, a.sceneIds?.length ? a.sceneIds : undefined);
      }
    }
    if (a.step === 'voice') {
      if (a.type === 'generate') return this.generateVoices(id, a.lineIds);
    }
    if (a.step === 'render') {
      if (a.type === 'build') return this.safeRender(id, 'build');
      if (a.type === 'feedback') return this.safeRender(id, 'feedback', a.message, a.mark);
      if (a.type === 'rerender') return this.safeRender(id, 'rerender');
    }
    if (a.step === 'publish') {
      if (a.type === 'adCopy' || a.type === 'feedback') {
        const res = await this.brainStep(id, 'publish', a.type === 'adCopy' ? P.adCopyPrompt() : P.adCopyFeedbackPrompt(a.message), {
          fresh: a.type === 'adCopy',
        });
        // AdFlow puts the right links (Claude only writes [ENLACE]). The texts go to the panel with the
        // delivery, like the final video and the miniaturas (owner's decision, Dec 2026).
        if (this.get(id).steps.publish.status !== 'error') await this.fillAdLinks(id);
        return res;
      }
      if (a.type === 'sendCaption') {
        await this.fillAdLinks(id);
        return this.shareCaption(id);
      }
      if (a.type === 'covers') return a.style === 'minimalista' ? this.makeMinimalCovers(id, {}) : this.makeCovers(id, { style: a.style });
      if (a.type === 'coversFeedback')
        return a.style === 'minimalista' ? this.makeMinimalCovers(id, { feedback: a.message, format: a.format }) : this.makeCovers(id, { style: a.style, feedback: a.message, format: a.format });
      if (a.type === 'coversRedraw') return this.makeCovers(id, { style: a.style, redraw: a.format ? [a.format] : COVER_FORMATS });
      if (a.type === 'markPublished') return void this.markPublished(id, a.publication);
      if (a.type === 'unpublish')
        return void this.update(id, (e) => {
          e.publication = undefined;
          e.steps.publish = { ...e.steps.publish, status: 'review', updatedAt: now() };
        });
    }
  }

  /**
   * Takes the episode in its source when its script starts: from here it is En proceso and carries
   * this person's name. False (and the reason on Preparación) when someone else took it first.
   */
  private async takeInSource(id: string): Promise<boolean> {
    const e = this.get(id);
    if (!e.source) return true;
    const settings = loadSettings();
    try {
      await getSource(e.source.id).claim(activePlaybook(settings, e), e.source.episodeId, settings.userName);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.setStatus(id, 'prep', 'error', { error: `No se pudo tomar el episodio: ${msg}` });
      this.activity(id, 'prep', 'error', `No se pudo tomar el episodio: ${msg}`);
      return false;
    }
  }

  private approve(id: string, step: StepId): EpisodeState {
    this.log(id, 'info', 'paso', 'Paso aprobado.', step);
    if (step === 'script') void this.shareScript(id);
    const skip = step === 'prep' ? episodeSkips(activePlaybook(loadSettings(), this.get(id)), this.get(id)) : [];
    // Videos goes in order: the person picks the model first, then asks for the prompts (they are
    // written for that model), then generates. So approving Imágenes prepares nothing by itself.
    return this.update(id, (e) => {
      e.steps[step] = { ...e.steps[step], status: 'approved', updatedAt: now(), error: undefined, outdated: undefined };
      // Steps the episode's format does not use are done from the start.
      for (const s of STEP_IDS) if (skip.includes(s)) e.steps[s] = { status: 'approved', updatedAt: now(), skipped: true, note: 'No aplica en este formato de video.' };
      // The approved steps in between are skipped: the first one still to do comes next.
      // Someone went on by hand from where the automatic mode stopped.
      if (e.auto?.state === 'error') e.auto = undefined;
      const go = stepAfterApproval(e.steps, step);
      if (go && e.steps[go].status === 'locked') e.steps[go] = { status: 'ready', updatedAt: now() };
      if (go) e.current = go;
    });
  }

  /** Keeps the approved script with the team (the admin), so it survives this computer. */
  private async shareScript(id: string): Promise<void> {
    const e = this.get(id);
    const src = e.source ? getSource(e.source.id) : null;
    if (!e.source || !src?.saveScript) return;
    const read = (f: string) => (fs.existsSync(path.join(e.dir, f)) ? fs.readFileSync(path.join(e.dir, f), 'utf8') : null);
    const guion = read('guion.md');
    if (!guion) return;
    try {
      await src.saveScript(activePlaybook(loadSettings(), e), e.source.episodeId, { guion, escenas: read('escenas.json') });
      this.activity(id, 'script', 'info', 'Guion guardado en el panel de administración');
    } catch (err) {
      this.activity(id, 'script', 'error', `No se pudo guardar el guion en el panel de administración: ${String((err as Error)?.message ?? err)}`);
    }
  }

  /**
   * Sends the post texts, one per network (anuncio.md → composeCaptions), to the team's panel:
   * robles.ai publishes each with the video in its network. Without a connection, or while the panel
   * cannot take them yet, they wait and go with the next sync.
   */
  async shareCaption(id: string): Promise<void> {
    const e = this.get(id);
    const src = e.source ? getSource(e.source.id) : null;
    if (!e.source || !src?.saveCaption) return;
    const md = this.adCopy(id);
    const texts = md ? composeCaptions(md) : {};
    const comments = md ? composeComments(md) : {};
    if (!NETWORKS.some((n) => texts[n])) return;
    if (hasLinkToken(texts) || hasLinkToken(comments)) {
      const error = 'Quedó un [ENLACE] sin su enlace: vuelve a intentarlo.';
      this.update(id, (x) => (x.caption = { texts, comments, error }));
      this.activity(id, 'publish', 'error', error);
      return;
    }
    const long = tooLong(texts);
    if (long.length) {
      const error = `Texto demasiado largo para ${long.map((n) => `${NETWORK_INFO[n].label} (máx. ${NETWORK_INFO[n].max})`).join(', ')}. Pide uno más corto.`;
      this.update(id, (x) => (x.caption = { texts, comments, error }));
      this.activity(id, 'publish', 'error', error);
      return;
    }
    try {
      const r = await src.saveCaption(activePlaybook(loadSettings(), e), e.source.episodeId, texts, comments);
      const pending = r === 'outdated' ? 'El panel de administración todavía no recibe estos textos (falta actualizar robles.ai). Se enviarán solos en cuanto lo haga.' : undefined;
      this.update(id, (x) => (x.caption = r === 'sent' ? { texts, comments, sentAt: now() } : { texts, comments, queued: true, pending }));
      this.activity(
        id,
        'publish',
        'info',
        r === 'sent' ? 'Textos del post enviados al panel de administración' : (pending ?? 'Sin conexión: los textos se enviarán al panel al reconectar'),
      );
    } catch (err) {
      const error = String((err as Error)?.message ?? err);
      this.update(id, (x) => (x.caption = { texts, comments, error }));
      this.activity(id, 'publish', 'error', `No se pudieron enviar los textos al panel de administración: ${error}`);
    }
  }

  /**
   * Puts the right robles.ai link of each network in anuncio.md (Claude writes [ENLACE]; any landing
   * link it wrote is replaced too) and lists them in «# Enlaces». Built from the episode, never typed.
   */
  private async fillAdLinks(id: string): Promise<void> {
    const md = this.adCopy(id);
    if (!md) return;
    const e = this.get(id);
    const raw = await this.brief(id).catch(() => '');
    const filled = fillLinks(md, { ...adLinkData(raw, { title: e.title, businessType: e.businessType, solution: e.solution }), ...this.ownWeb(e) });
    if (filled !== md.replace(/\r\n/g, '\n')) fs.writeFileSync(path.join(e.dir, 'anuncio.md'), filled);
  }

  /** The web the links go to, for an episode of one's own playbook (null: it has none). */
  private ownWeb(e: EpisodeState): { web?: string | null } {
    const brand = brandFor(activePlaybook(loadSettings(), e));
    return brand ? { web: brandUrl(brand.web)?.href ?? null } : {};
  }

  /** The brief of the episode as its source tells it (case, characters, phrase…). */
  private async brief(id: string): Promise<string> {
    const e = this.get(id);
    const pb = activePlaybook(loadSettings(), e);
    let source = e.source;
    if (!source) {
      const match = (await this.library()).find((i) => i.episodeId === id);
      source = match ? { id: match.sourceId, episodeId: match.id } : undefined;
    }
    return source ? getSource(source.id).brief(pb, source.episodeId) : '';
  }

  /** The short reference every step gets; Entrega also gets the data of the ad's link. */
  private async briefFor(id: string, step: StepId): Promise<string> {
    const e = this.get(id);
    const raw = await this.brief(id).catch(() => '');
    const ep = { title: e.title, businessType: e.businessType, solution: e.solution };
    const ref = scriptReference(raw, ep);
    return step === 'publish' ? [ref, adReference(raw, ep, this.ownWeb(e).web)].join('\n\n') : ref;
  }

  /** The delivery worked (or the panel already has it Terminado): the episode is Terminado. */
  markDelivered(id: string, version?: number): EpisodeState {
    this.log(id, 'info', 'panel', 'Marcado como entregado.', 'publish');
    return this.update(id, (e) => {
      e.delivered = { version, at: now() };
      e.reworking = undefined;
      e.steps.publish = { ...e.steps.publish, status: 'approved', updatedAt: now(), error: undefined };
      e.current = 'publish';
    });
  }

  private markPublished(id: string, publication: Publication): EpisodeState {
    const user = loadSettings().userName;
    return this.update(id, (e) => {
      e.publication = { ...publication, by: publication.by || user || undefined };
      e.reworking = undefined;
      e.steps.publish = { ...e.steps.publish, status: 'approved', updatedAt: now(), error: undefined };
      e.current = 'publish';
    });
  }

  /** The ad text and link Claude wrote for the publish step. */
  adCopy(id: string): string | null {
    const file = path.join(this.get(id).dir, 'anuncio.md');
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  }

  /** Newest 9:16 MP4 at the top of the episode folder (where the final render goes). */
  finalVideo(id: string): { file: string; url: string; size: number } | null {
    return this.newestMp4(id, (f) => !FEED_FILE.test(f));
  }

  /**
   * The moment flagged on the final video, as Claude gets it: the time, the composition and a PNG of
   * that frame inside the project (out/marca.png), so it sees what the person saw. Without ffmpeg, no PNG.
   */
  private async markForClaude(id: string, project: string, mark: VideoMark) {
    const feed = mark.format === 'feed';
    const video = feed ? this.feedVideo(id) : this.finalVideo(id);
    const label = `${formatMark(mark.at)} del ${feed ? '4:5' : '9:16'}`;
    this.activity(id, 'render', 'info', `Cambio marcado en ${label}`);
    const rel = 'out/marca.png';
    const ok = video ? await frameAt(path.join(this.get(id).dir, video.file), mark.at, path.join(project, rel)).catch(() => false) : false;
    return { label, at: mark.at, composition: feed ? ('Feed' as const) : ('Video' as const), frame: ok ? rel : undefined };
  }

  /** True when the episode has its own Remotion project (episodes made outside AdFlow do not). */
  hasProject(id: string): boolean {
    return hasProject(this.get(id).dir);
  }

  // ── Miniaturas (Entrega) ──────────────────────────────────────────────────────────────────

  /** What Claude planned for the miniaturas (copy and prompts), or null. */
  coverPlan(id: string): CoverPlan | null {
    const r = coverPlanSchema.safeParse(readJsonFile<unknown>(path.join(this.get(id).dir, COVERS_PLAN)));
    return r.success ? r.data : null;
  }

  /** What Claude planned for the «intermedia» (texts and scene prompts), or null. */
  midPlan(id: string): MidPlan | null {
    const r = midPlanSchema.safeParse(readJsonFile<unknown>(path.join(this.get(id).dir, MID_PLAN)));
    return r.success ? r.data : null;
  }

  /** The miniaturas on disk (the fitted JPEG of each format). */
  covers(id: string): LocalCover[] {
    const dir = this.get(id).dir;
    return COVER_FORMATS.flatMap((format) => {
      const abs = path.join(dir, coverFile(format));
      if (!fs.existsSync(abs)) return [];
      const st = fs.statSync(abs);
      return [{ format, file: coverFile(format), url: `${fileUrl(abs)}?v=${Math.round(st.mtimeMs)}`, size: st.size, mtimeMs: st.mtimeMs }];
    });
  }

  /** The playbook's brand images Codex can take as reference (PNG or JPG: the logo and Robly's PNGs, not its SVGs). */
  private coverBrandFiles(id: string): string[] {
    return this.playbookImages(activePlaybook(loadSettings(), this.get(id)), ['public/images/logo.png', 'public/images/logo.jpg', 'public/robly-avatar', 'public/mascota']);
  }

  /** Frames spread over the final video (without its end scene): how its visual style really looks. */
  private async coverFrames(id: string): Promise<string[]> {
    const dir = this.get(id).dir;
    const video = this.finalVideo(id);
    if (!video) return [];
    const file = path.join(dir, video.file);
    const total = (await mediaDuration(remotionDir(dir), file).catch(() => null)) ?? 30;
    const rels = await Promise.all(
      [0.08, 0.18, 0.28, 0.38, 0.48, 0.58, 0.68, 0.78].map(async (p, i) => {
        const rel = `${COVER_FRAMES_DIR}/cuadro-${i + 1}.png`;
        return (await frameAt(file, total * p, path.join(dir, rel)).catch(() => false)) ? rel : null;
      }),
    );
    return rels.filter((r) => r !== null);
  }

  private playbookImages(pb: Playbook, rels: string[]): string[] {
    const root = pb.rootDir;
    if (!root) return [];
    return rels
      .map((rel) => path.join(root, rel))
      .flatMap((abs) => (fs.existsSync(abs) && fs.statSync(abs).isDirectory() ? fs.readdirSync(abs).map((f) => path.join(abs, f)) : [abs]))
      .filter((abs) => /\.(png|jpe?g)$/i.test(abs) && fs.existsSync(abs));
  }

  /**
   * «Crear miniaturas»: Claude writes the copy and one prompt per format (or changes them with the
   * person's message), then Codex draws each and AdFlow fits it to its exact size. «Volver a
   * dibujar» only runs Codex again with the same prompts. The «intermedia» is made the same way, but Codex
   * draws only the scene and AdFlow sets the texts over it. Entrega's own status is not touched.
   */
  private async makeCovers(id: string, opts: { style?: 'ilustrada' | 'intermedia'; feedback?: string; format?: VideoFormat; redraw?: VideoFormat[] }): Promise<void> {
    const mid = opts.style === 'intermedia';
    const planFile = mid ? MID_PLAN : COVERS_PLAN;
    const inEpisode = (rel: string) => path.resolve(this.get(id).dir, rel);
    const setCovers = this.coversStatus(id, opts.style ?? 'ilustrada');
    setCovers({ status: 'working' });
    try {
      if (!opts.redraw) {
        let problem: string | null = null;
        const { style } = episodeStyle(activePlaybook(loadSettings(), this.get(id)), this.get(id));
        const frames = style ? await this.coverFrames(id) : [];
        await this.brainStep(id, 'publish', (mid ? P.midCoversPrompt : P.coversPrompt)({ brandFiles: this.coverBrandFiles(id), style, frames, feedback: opts.feedback, format: opts.format }), {
          side: {
            check: () => {
              const json = readJsonFile<unknown>(inEpisode(planFile));
              if (json === null) return `No se encontró ${planFile} o no es JSON válido.`;
              const r = mid ? midPlanSchema.safeParse(json) : coverPlanSchema.safeParse(json);
              if (r.success && frames.length && !r.data.estilo.some((f) => frames.includes(f))) return `estilo: elige 2 o 3 de los cuadros del video, con su ruta tal cual (${frames[0]}…).`;
              if (!r.success) return r.error.issues.slice(0, 8).map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
              return (mid && midPlanProblems(r.data as MidPlan, (rel) => fs.existsSync(inEpisode(rel))).join('\n')) || null;
            },
            fix: (p) => `${planFile} no cumple el formato que AdFlow necesita:\n${p}\nCorrígelo cambiando lo mínimo.`,
            onDone: (p) => {
              problem = p;
            },
          },
        });
        if (problem) throw new Error(problem);
      }
      const midPlan = mid ? this.midPlan(id) : null;
      const plan = mid ? midPlan : this.coverPlan(id);
      if (!plan) throw new Error('Primero crea las miniaturas: falta el texto y los prompts.');
      const e = this.get(id);
      const formats = opts.redraw ?? (opts.format ? [opts.format] : COVER_FORMATS);
      const failed: string[] = [];
      const [rawFile, outFile, name] = mid ? ([midRaw, midFile, 'intermedia'] as const) : ([coverRaw, illustratedFile, 'miniatura'] as const);
      const title = mid ? 'Miniatura intermedia' : 'Miniatura';
      // The «intermedia»: the texts over Codex's scene.
      const compose = (format: VideoFormat, p: MidPlan) => {
        const { W, H } = MINIMAL_LAYOUT[format];
        const html = minimalCoverHtml({
          format,
          spec: coverSpec(p.texto),
          subtitle: p.texto.subtitulo,
          accent: p.acento,
          persona: { src: versionedUrl(inEpisode(midRaw(format))), cara: null },
          full: true,
          screen: null,
          sticker: null,
          logo: p.logo ? versionedUrl(inEpisode(p.logo)) : null,
          brand: p.marca,
        });
        return htmlToJpeg(html, path.join(e.dir, '.adflow', `miniatura-intermedia-${format}.html`), path.join(e.dir, midFile(format)), W, H);
      };
      await Promise.all(
        formats.map((format) =>
          this.queue.add(id, 'publish', 'image', `${title} ${FORMAT_LABEL[format]}`, async (signal) => {
            const out = path.join(e.dir, outFile(format));
            // The previous one is kept, like the scene images.
            if (fs.existsSync(out)) {
              const vdir = path.join(e.dir, COVERS_DIR, 'variantes');
              fs.mkdirSync(vdir, { recursive: true });
              const n = fs.readdirSync(vdir).filter((f) => f.startsWith(`${name}-${format}_v`)).length + 1;
              fs.copyFileSync(out, path.join(vdir, `${name}-${format}_v${n}.jpg`));
            }
            this.activity(id, 'publish', 'tool', `Codex dibuja la ${title.toLowerCase()} ${FORMAT_LABEL[format]}`);
            const res = await generateWithCodex({ cwd: e.dir, file: rawFile(format), prompt: plan.prompts[format], references: plan.referencias, styleReferences: plan.estilo.map((f) => path.resolve(e.dir, f)), shape: COVER_SHAPE[format], signal });
            const fit = !res.ok ? res : midPlan ? await compose(format, midPlan) : await fitImage(path.join(e.dir, rawFile(format)), out, COVER_SIZE[format].w, COVER_SIZE[format].h, signal);
            if (!fit.ok) {
              failed.push(`${FORMAT_LABEL[format]}: ${fit.error ?? 'falló'}`);
              this.activity(id, 'publish', 'error', `${title} ${FORMAT_LABEL[format]}: ${fit.error ?? 'falló'}`);
              return;
            }
            this.activity(id, 'publish', 'result', `${title} ${FORMAT_LABEL[format]} lista (${COVER_SIZE[format].w}×${COVER_SIZE[format].h})`);
            this.update(id, (x) => x.costs.push({ at: now(), step: 'publish', provider: e.providers.image, label: `${title} ${FORMAT_LABEL[format]}`, tokens: res.tokens }));
          }),
        ),
      );
      setCovers(failed.length ? { status: 'error', error: failed.join(' · ') } : { status: 'review' });
    } catch (err) {
      setCovers({ status: 'error', error: String((err as Error).message ?? err) });
    }
    this.ev.episode(this.get(id));
  }

  private coversStatus(id: string, style: CoverStyle) {
    return (patch: { status: 'working' | 'review' | 'error'; error?: string }) => {
      if (patch.status === 'error') this.log(id, 'error', 'paso', `Miniaturas (${style}): ${patch.error ?? 'fallaron'}`, 'publish');
      return this.update(id, (x) => {
        x.covers = { ...x.covers, ...patch, style, error: patch.error };
      });
    };
  }

  /** What Claude chose for the minimalist miniaturas, or null. */
  minimalPlan(id: string): MinimalPlan | null {
    const r = minimalPlanSchema.safeParse(readJsonFile<unknown>(path.join(this.get(id).dir, MINIMAL_PLAN)));
    return r.success ? r.data : null;
  }

  /** Every format of every miniatura on disk. The old minimalist B only when it is in the panel. */
  coverCandidates(id: string): CoverCandidate[] {
    const e = this.get(id);
    const abs = (rel: string) => path.join(e.dir, rel);
    const oldB = !!e.covers?.sent?.B;
    return COVER_FORMATS.flatMap((format) => {
      const files: [CoverVariant, string][] = [['ilustrada', illustratedFile(format)], ['intermedia', midFile(format)], ['A', minimalFile(format)]];
      if (oldB) files.push(['B', minimalFile(format, 'B')]);
      return files
        .filter(([, file]) => fs.existsSync(abs(file)))
        .map(([variant, file]) => ({ format, variant, file, url: fileUrl(abs(file)), hash: fileHash(abs(file)) }));
    });
  }

  /** The miniaturas with their two formats and their state with the panel. */
  coverItems(id: string): CoverItem[] {
    return coverItems(this.coverCandidates(id), this.get(id).covers);
  }

  /**
   * Miniaturas minimalistas: Claude writes the texts and picks the episode's pictures
   * (miniaturas/minimalista.json); AdFlow takes the pictures (a second of a clip, a crop), lays out one
   * miniatura per format and renders it. Entrega's own status is not touched.
   */
  private async makeMinimalCovers(id: string, opts: { feedback?: string; format?: VideoFormat }): Promise<void> {
    const setCovers = this.coversStatus(id, 'minimalista');
    setCovers({ status: 'working' });
    const inEpisode = (rel: string) => (path.isAbsolute(rel) ? rel : path.join(this.get(id).dir, rel));
    try {
      let problem: string | null = null;
      await this.brainStep(id, 'publish', P.minimalCoversPrompt({ brandFiles: this.coverBrandFiles(id), feedback: opts.feedback, format: opts.format }), {
        side: {
          check: () => {
            const json = readJsonFile<unknown>(path.join(this.get(id).dir, MINIMAL_PLAN));
            if (json === null) return `No se encontró ${MINIMAL_PLAN} o no es JSON válido.`;
            const r = minimalPlanSchema.safeParse(json);
            if (!r.success) return r.error.issues.slice(0, 8).map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
            const problems = minimalPlanProblems(r.data, (rel) => fs.existsSync(inEpisode(rel)));
            return problems.length ? problems.join('\n') : null;
          },
          fix: (p) => `${MINIMAL_PLAN} no cumple lo que AdFlow necesita:\n${p}\nCorrígelo cambiando lo mínimo.`,
          onDone: (p) => {
            problem = p;
          },
        },
      });
      if (problem) throw new Error(problem);
      const plan = this.minimalPlan(id);
      if (!plan) throw new Error('Falta miniaturas/minimalista.json: Claude no eligió los textos ni las imágenes.');
      const e = this.get(id);

      // The pictures: an image as it is, or taken out of a clip or cut with ffmpeg.
      const material = path.join(e.dir, MINIMAL_DIR, 'material');
      const picture = async (p: MinimalPicture, name: string): Promise<string> => {
        const src = inEpisode((p.imagen ?? p.video)!);
        if (!p.video && !p.recorte) return src;
        const out = path.join(material, `${name}.png`);
        const r = await extractImage(src, out, { t: p.video ? p.t : undefined, crop: p.recorte });
        if (!r.ok) throw new Error(`No se pudo tomar la imagen de ${name}: ${r.error}`);
        return out;
      };
      const person = await picture(plan.personas[0], 'persona-1');
      const screen = plan.pantalla ? await picture(plan.pantalla, 'pantalla') : null;

      const formats = opts.format ? [opts.format] : COVER_FORMATS;
      const failed: string[] = [];
      const page = path.join(e.dir, '.adflow', 'miniatura-minimalista.html');
      for (const format of formats) {
        this.activity(id, 'publish', 'tool', `AdFlow compone la miniatura minimalista ${FORMAT_LABEL[format]}`);
        const { W, H } = MINIMAL_LAYOUT[format];
        const html = minimalCoverHtml({
          format,
          spec: coverSpec(plan.texto),
          subtitle: plan.texto.subtitulo,
          accent: plan.acento,
          persona: { src: versionedUrl(person), cara: plan.personas[0].cara },
          screen: screen ? versionedUrl(screen) : null,
          sticker: plan.sticker ? versionedUrl(inEpisode(plan.sticker)) : null,
          logo: plan.logo ? versionedUrl(inEpisode(plan.logo)) : null,
          brand: plan.marca,
        });
        const r = await htmlToJpeg(html, page, path.join(e.dir, minimalFile(format)), W, H);
        if (!r.ok) {
          failed.push(`${FORMAT_LABEL[format]}: ${r.error}`);
          continue;
        }
        this.activity(id, 'publish', 'result', `Miniatura minimalista ${FORMAT_LABEL[format]} lista`);
      }
      setCovers(failed.length ? { status: 'error', error: failed.join(' · ') } : { status: 'review' });
    } catch (err) {
      setCovers({ status: 'error', error: String((err as Error).message ?? err) });
    }
    this.ev.episode(this.get(id));
  }

  /**
   * The panel recorded this miniatura (both formats) as a new cover version, its current one. Its images
   * are also kept as miniaturas/miniatura-<format>.jpg: the cover the post uses.
   */
  markCoversUploaded(id: string, variant: CoverVariant, version: number, hash: string): EpisodeState {
    const e = this.get(id);
    const item = this.coverItems(id).find((i) => i.variant === variant);
    for (const format of COVER_FORMATS) {
      const f = item?.files[format];
      if (f) fs.copyFileSync(path.join(e.dir, f.file), path.join(e.dir, coverFile(format)));
    }
    const at = now();
    return this.update(id, (x) => {
      x.covers = {
        ...x.covers,
        status: x.covers?.status ?? 'review',
        error: undefined,
        uploaded: { version, at },
        current: variant,
        sent: { ...x.covers?.sent, [variant]: { version, at, hash } },
      };
    });
  }

  /**
   * Miniaturas the panel already has that AdFlow had not recorded (sent from another computer, a lost record):
   * recognised by the size of both formats and recorded as sent, so they never ask to be sent again.
   */
  reconcileCovers(id: string, remote: RemoteCover[]): void {
    const e = this.get(id);
    const items = this.coverItems(id);
    const size = (rel?: string) => (rel && fs.existsSync(path.join(e.dir, rel)) ? fs.statSync(path.join(e.dir, rel)).size : undefined);
    const sizes = Object.fromEntries(items.map((i) => [i.variant, Object.fromEntries(COVER_FORMATS.map((f) => [f, size(i.files[f]?.file)]))]));
    const found = coversInRemote(items, sizes, remote);
    for (const m of found.filter((x) => !x.isCurrent)) {
      const hash = items.find((i) => i.variant === m.variant)!.hash;
      this.update(id, (x) => {
        x.covers = { status: 'review', ...x.covers, sent: { ...x.covers?.sent, [m.variant]: { version: m.version, at: now(), hash } } };
      });
    }
    // The panel's cover last: it is the current one.
    const cur = found.find((x) => x.isCurrent);
    if (cur) this.markCoversUploaded(id, cur.variant, cur.version, items.find((i) => i.variant === cur.variant)!.hash);
  }

  /**
   * «Recortar a 4:5» of an episode made outside AdFlow: cuts the final 9:16 to the window
   * over the safe zone. The 9:16 and the step's status are not touched.
   */
  async cropFeed(id: string): Promise<{ file: string; sizeMB: number }> {
    const e = this.get(id);
    const video = this.finalVideo(id);
    if (!video) throw new Error('Aún no hay video final (.mp4) en la carpeta del episodio.');
    const out = path.join(e.dir, `${e.slug}-4x5.mp4`);
    let r: Awaited<ReturnType<typeof cropToFeed>> = { ok: false, error: 'no se ejecutó' };
    await this.queue.add(id, 'render', 'render', 'Recorte 4:5', async (signal) => {
      this.activity(id, 'render', 'tool', 'Recorta el 9:16 a 4:5 (1080×1350)');
      r = await cropToFeed(path.join(e.dir, video.file), out, signal);
    });
    if (!r.ok) {
      this.activity(id, 'render', 'error', `No se pudo crear el 4:5: ${r.error ?? ''}`);
      throw new Error(`No se pudo crear el 4:5: ${r.error ?? ''}`);
    }
    const feed = { file: path.basename(out), sizeMB: Math.round((fs.statSync(out).size / 1048576) * 10) / 10 };
    const report = this.renderReport(id);
    if (report) writeJson(this.renderReportFile(id), { ...report, feed, feedNote: 'recortado del 9:16' });
    this.activity(id, 'render', 'result', `Formato 4:5 (recortado del 9:16): ${feed.file} · ${feed.sizeMB} MB`);
    this.ev.episode(this.get(id));
    return feed;
  }

  /**
   * The 4:5 for the panel when there is none, or when it is of an older 9:16 (4:5 turned off, or its render failed):
   * cut again. One made outside AdFlow (no project) keeps the files it came with, whatever their dates.
   */
  async ensureFeed(id: string): Promise<void> {
    const video = this.finalVideo(id);
    const feed = this.feedVideo(id);
    const at = (f: { file: string }) => fs.statSync(path.join(this.get(id).dir, f.file)).mtimeMs;
    if (!feed || (video && (this.get(id).feed45 === false || this.hasProject(id)) && at(feed) < at(video))) await this.cropFeed(id);
  }

  /** The 4:5 for the feeds (<slug>-4x5.mp4), when it was rendered. */
  feedVideo(id: string): { file: string; url: string; size: number } | null {
    return this.newestMp4(id, (f) => FEED_FILE.test(f));
  }

  private newestMp4(id: string, keep: (f: string) => boolean): { file: string; url: string; size: number } | null {
    const dir = this.get(id).dir;
    const mp4 = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.mp4') && keep(f)) : [];
    const pick = mp4.map((f) => ({ f, st: fs.statSync(path.join(dir, f)) })).sort((a, b) => b.st.mtimeMs - a.st.mtimeMs)[0];
    return pick ? { file: pick.f, url: fileUrl(path.join(dir, pick.f)), size: pick.st.size } : null;
  }

  private activity(id: string, step: StepId, kind: ActivityEvent['kind'], text: string, mode?: ActivityEvent['mode'], change?: ChatChange, changes?: ActivityEvent['changes']) {
    const a: ActivityEvent = { episodeId: id, step, at: now(), kind, text, ...(mode ? { mode } : {}), ...(change ? { change } : {}), ...(changes ? { changes } : {}) };
    const e = this.get(id);
    fs.appendFileSync(path.join(e.dir, '.adflow', 'activity.jsonl'), `${JSON.stringify(a)}\n`);
    this.ev.activity(a);
    if (kind === 'error') this.log(id, 'error', mode === 'ask' ? 'ventana' : 'paso', text, step, mode === 'ask' ? 'En el chat de Claude.' : undefined);
  }

  recentActivity(id: string, limit = 200): ActivityEvent[] {
    const file = path.join(this.get(id).dir, '.adflow', 'activity.jsonl');
    if (!fs.existsSync(file)) return [];
    const list = fs
      .readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .slice(-limit)
      .map((l) => {
        try {
          return JSON.parse(l) as ActivityEvent;
        } catch {
          return null;
        }
      })
      .filter((a): a is ActivityEvent => !!a);
    // A question left open with nothing answering it now (AdFlow closed meanwhile): close it, so the
    // chat does not wait for an answer that will never come.
    const lastAsk = list.filter((a) => a.mode === 'ask').pop();
    if (lastAsk && lastAsk.kind !== 'result' && lastAsk.kind !== 'error' && lastAsk.kind !== 'proposal' && lastAsk.kind !== 'info' && !this.asking.has(id)) {
      const closed: ActivityEvent = { episodeId: id, step: lastAsk.step, at: now(), kind: 'error', text: 'La respuesta se interrumpió (AdFlow se cerró). Vuelve a preguntar.', mode: 'ask' };
      fs.appendFileSync(file, `${JSON.stringify(closed)}\n`);
      list.push(closed);
    }
    return list;
  }

  private setStatus(id: string, step: StepId, status: EpisodeState['steps'][StepId]['status'], extra: { error?: string; note?: string; outdated?: undefined; unrendered?: undefined; upstream?: string[] } = {}) {
    const before = this.get(id).steps[step].status;
    if (status === 'error') this.log(id, 'error', 'paso', extra.error ?? 'El paso falló sin decir por qué.', step, `Estaba en «${before}».`);
    else if (status === 'working' && before !== 'working') this.log(id, 'info', 'paso', 'Empezó a trabajar.', step);
    else if (status === 'review' && before === 'working') this.log(id, 'info', 'paso', 'Terminó: espera revisión.', step);
    this.update(id, (e) => {
      e.steps[step] = { ...e.steps[step], status, updatedAt: now(), ...extra };
      if (status === 'working' || status === 'review') e.current = step;
    });
  }

  private archive(id: string, step: StepId, files: string[]) {
    const e = this.get(id);
    const v = (e.versions[step] ?? 0) + 1;
    const dest = path.join(e.dir, '.adflow', 'versions', `${step}-v${v}`);
    let any = false;
    for (const f of files) {
      const src = path.join(e.dir, f);
      if (fs.existsSync(src)) {
        fs.mkdirSync(dest, { recursive: true });
        fs.copyFileSync(src, path.join(dest, path.basename(f)));
        any = true;
      }
    }
    if (any) this.update(id, (x) => (x.versions[step] = v));
  }

  /**
   * The chat of the episode. Claude gets only read-only tools, so nothing in the episode can change;
   * it runs outside the queue (a question does not wait for the step's work) and leaves every step's
   * status alone. One session per episode keeps the conversation across steps. When the message asks
   * for a change, Claude proposes it (a CHANGE_MARKER line) and the chat shows «¿Aplicar este cambio?»;
   * only confirmChange sends it to the step.
   */
  private async ask(id: string, step: StepId, message: string, target?: { sceneId?: string; mark?: VideoMark }): Promise<void> {
    if (this.asking.has(id) || !message.trim()) return;
    const controller = new AbortController();
    this.asking.set(id, controller);
    const say = (kind: ActivityEvent['kind'], text: string) => this.activity(id, step, kind, text, 'ask');
    try {
      say('question', message.trim());
      const settings = loadSettings();
      const e = this.get(id);
      const pb = activePlaybook(settings, e);
      const account = brainAccount(settings.claude, e.brain.account);
      let proposal: ReturnType<typeof splitProposal>['changes'] = [];
      // What the person picked on screen (a scene, a moment of the video): Claude has to know it too.
      const about = target?.sceneId
        ? `[La persona eligió la escena ${target.sceneId}]`
        : target?.mark
          ? `[La persona marcó el momento ${formatMark(target.mark.at)} del video${target.mark.format === 'feed' ? ' 4:5' : ''}]`
          : '';
      const run = (sessionId?: string) =>
        runBrain({
          cwd: e.dir,
          tools: ['Read', 'Glob', 'Grep'],
          ...branded(pb, {
          prompt: about ? `${about}\n\n${message.trim()}` : message.trim(),
          system: askSystemPrompt({ episode: e, step, playbookName: pb.name, playbookDir: pb.rootDir, playbookText: stepContext(pb, step, e).text }),
          }),
          systemFile: 'system-prompt-ask.md',
          sessionId,
          model: e.brain.model || settings.claude.model,
          effort: settings.claude.effort,
          addDirs: [...new Set([resolveIn(pb, pb.episodesRoot), pb.rootDir].filter(Boolean))],
          configDir: account?.configDir,
          signal: controller.signal,
          // Only what Claude says and reads: the session's start, «Listo» and errors are said once below.
          onEvent: (b) => {
            if (b.kind === 'tool') say('tool', b.text);
            if (b.kind !== 'text') return;
            const part = splitProposal(b.text, step);
            if (part.changes.length) proposal = part.changes;
            if (part.text) say('text', part.text);
          },
          usageFor: { episodeId: id, step, label: 'Claude · chat' },
        });
      // A conversation made under older chat rules starts over (the chat on screen keeps its history).
      const resume = e.brain.askSessionV === CHAT_RULES_VERSION ? e.brain.askSession : undefined;
      let res = await run(resume);
      // A session that no longer exists (another computer, cleaned up): ask again in a new one.
      if (!res.ok && resume && !controller.signal.aborted) res = await run();
      if (res.sessionId)
        this.update(id, (x) => {
          x.brain.askSession = res.sessionId;
          x.brain.askSessionV = CHAT_RULES_VERSION;
        });
      say(res.ok ? 'result' : 'error', res.ok ? 'Respondido' : res.error ?? 'No se pudo responder.');
      // Last, so the chat can tell it is the change waiting for an answer.
      const changes = res.ok ? proposal.filter((p) => !changeBlocked(this.get(id), p.step)) : [];
      if (!changes.length) return;
      // What was picked on screen belongs to this step's change; the others name their scene.
      const picked = (s: StepId) =>
        s !== step ? {} : s === 'render' ? (target?.mark ? { mark: target.mark } : {}) : ['script', 'images', 'videos'].includes(s) && target?.sceneId ? { sceneId: target.sceneId } : {};
      if (changes.length === 1 && changes[0].step === step && step !== 'voice') {
        const { change } = changes[0];
        return this.activity(id, step, 'proposal', change, 'ask', { message: `${message.trim()}\n\nLo acordado en el chat: ${change}`, ...picked(step) });
      }
      this.activity(id, step, 'proposal', changes.map((c) => `${STEPS.find((s) => s.id === c.step)!.label}: ${c.change}`).join('\n'), 'ask', undefined,
        changes.map((c) => ({ step: c.step, summary: c.change, message: `La persona pidió en el chat: «${message.trim()}»\n\nEn este paso haz solo esto: ${c.change}`, ...picked(c.step) })));
    } catch (err) {
      say('error', String((err as Error)?.message ?? err));
    } finally {
      this.asking.delete(id);
    }
  }

  /**
   * «Sí, aplicar» / «No» on the change Claude proposed in the chat (the last thing in the conversation).
   * Yes sends it to its step as the step's change request; no leaves everything as it was.
   */
  private async confirmChange(id: string, accept: boolean): Promise<unknown> {
    const last = this.recentActivity(id).filter((a) => a.mode === 'ask').pop();
    if (!last || last.kind !== 'proposal' || !(last.change || last.changes?.length)) return;
    const step = last.step;
    if (!accept) return void this.activity(id, step, 'info', 'No se aplicó el cambio: no se tocó nada.', 'ask');
    if (last.changes?.length) {
      // Another step's, or several: each one waits in its step, where the person applies it.
      const { changes } = last;
      this.update(id, (e) => {
        changes.forEach(({ step: s, ...c }, i) => (e.steps[s] = { ...e.steps[s], pending: [...(e.steps[s].pending ?? []), { ...c, at: `${now()}#${i}` }] }));
      });
      const names = [...new Set(changes.map((c) => STEPS.find((s) => s.id === c.step)!.label))].join(', ');
      return void this.activity(id, step, 'info', `Confirmado: el cambio espera en ${names}. Aplícalo allí con su botón.`, 'ask');
    }
    const e = this.get(id);
    const blocked = changeBlocked(e, step) ?? (e.steps[step].status === 'working' ? 'Claude todavía trabaja en este paso: espera a que termine y vuelve a confirmar.' : undefined);
    if (blocked) throw new Error(blocked.charAt(0).toUpperCase() + blocked.slice(1));
    if (!last.change) return;
    this.activity(id, step, 'info', 'Cambio confirmado: Claude lo aplica en este paso.', 'ask');
    return this.sendChange(id, step, last.change);
  }

  /** A change agreed in the chat, as its step's change request. */
  private async sendChange(id: string, step: StepId, { message, sceneId, mark }: ChatChange): Promise<unknown> {
    if (step === 'render') return this.act(id, { step, type: 'feedback', message, mark });
    if (step === 'publish') return this.act(id, { step, type: 'feedback', message });
    if (step === 'script' || step === 'images' || step === 'videos') return this.act(id, { step, type: 'feedback', message, sceneId });
  }

  private dropPending(id: string, step: StepId, at?: string[]): void {
    this.update(id, (e) => {
      const left = at ? (e.steps[step].pending ?? []).filter((c) => !at.includes(c.at)) : [];
      e.steps[step] = { ...e.steps[step], pending: left.length ? left : undefined };
    });
  }

  /** «Corregir con estos cambios»: the step's pending changes, in one request. They stay if it fails. */
  private async applyPending(id: string, step: StepId): Promise<void> {
    const e = this.get(id);
    const list = e.steps[step].pending ?? [];
    if (!list.length || step === 'voice') return;
    const first = firstPending(e.steps);
    const why = first !== step ? `aplica antes los cambios de ${STEPS.find((s) => s.id === first)!.label}.` : e.steps[step].status === 'working' ? 'este paso todavía está trabajando.' : changeBlocked(e, step);
    if (why) throw new Error(`No se pudo aplicar: ${why}`);
    // One alone keeps the scene or moment it was about.
    await this.sendChange(id, step, list.length === 1 ? list[0] : { message: `Haz todos estos cambios:\n\n${list.map((c, i) => `${i + 1}. ${c.sceneId ? `[Escena ${c.sceneId}] ` : ''}${c.mark ? `[Momento ${formatMark(c.mark.at)} del video] ` : ''}${c.message}`).join('\n\n')}` });
    if (this.get(id).steps[step].status !== 'error') this.dropPending(id, step, list.map((c) => c.at));
  }

  /**
   * «Regenerar»: what is not kept is moved to .adflow/versions/regenerar-N (never deleted) and its steps start
   * over. All or nothing: if a file cannot be moved (open in another program), everything goes back.
   */
  regenerate(id: string, opts: RegenOptions): EpisodeState {
    const e = this.get(id);
    if (e.auto?.state === 'queued' || e.auto?.state === 'running') throw new Error('El episodio está en modo automático: quítalo de la cola antes de regenerar.');
    if (STEP_IDS.some((s) => e.steps[s].status === 'working') || e.covers?.status === 'working') throw new Error('Hay un paso trabajando: espera a que termine o detenlo antes de regenerar.');
    const keep = keptPieces(e.steps, opts.keep);
    const fromPrep = !!opts.fromPrep && !keep.length;
    if (!remadePieces(e.steps, keep).length) throw new Error('No hay nada que hacer de nuevo.');
    const steps = regeneratedSteps(e.steps, keep, fromPrep);
    const newScript = !keep.includes('script');
    if (opts.auto && !fromPrep) {
      const blocked = autoBlock({ ...e, steps }, newScript ? 0 : this.clipScenes(id).length, newScript);
      if (blocked) throw new Error(`No puede seguir en automático. ${blocked}`);
    }
    const gone = REGEN_PIECES.filter((p) => !keep.includes(p.id) && !e.steps[p.id].skipped);
    const files = gone.flatMap((p) => p.files);
    if (gone.some((p) => p.id === 'render')) files.push(...fs.readdirSync(e.dir).filter((f) => /\.mp4$/i.test(f)));
    const versions = path.join(e.dir, '.adflow', 'versions');
    let n = 1;
    while (fs.existsSync(path.join(versions, `regenerar-${n}`))) n++;
    const moved: [string, string][] = [];
    try {
      for (const f of files) {
        const from = path.join(e.dir, f);
        if (!fs.existsSync(from)) continue;
        const to = path.join(versions, `regenerar-${n}`, f);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.renameSync(from, to);
        moved.push([from, to]);
      }
    } catch (err) {
      for (const [from, to] of moved.reverse()) fs.renameSync(to, from);
      throw new Error(`No se cambió nada: un archivo está en uso (${path.basename(String((err as NodeJS.ErrnoException).path ?? ''))}). Ciérralo en otros programas y vuelve a intentar.`);
    }
    const out = this.update(id, (x) => {
      const delivered = !!x.delivered || !!x.publication || x.reworking;
      x.steps = steps;
      x.current = STEP_IDS.find((s) => steps[s].status !== 'approved') ?? 'publish';
      for (const p of gone) delete x.brain.sessions[p.id];
      if (!keep.includes('publish')) x.covers = x.caption = undefined;
      x.auto = undefined;
      x.delivered = undefined;
      x.reworking = delivered || undefined;
    });
    this.activity(id, out.current, 'info', `Regenerar: ${keep.length ? `se conserva ${REGEN_PIECES.filter((p) => keep.includes(p.id)).map((p) => p.label).join(', ')}` : 'todo de nuevo'}. Lo anterior quedó en .adflow/versions/regenerar-${n}.`);
    if (opts.auto && !fromPrep) this.queueAuto(id, 'ambas', newScript ? 'approve' : undefined);
    return this.get(id);
  }

  /** Runs the brain for a step, then validates what it wrote. Returns the brain's final text. */
  private brainStep(
    id: string,
    step: StepId,
    prompt: string,
    opts: {
      fresh?: boolean;
      keepWorking?: boolean;
      /** Where Claude works (default: the episode folder). */
      cwd?: string;
      tools?: string[];
      allowedTools?: string[];
      /**
       * Work that is not the step itself (the miniaturas of Entrega): the step's status and Claude's
       * session for it are left alone; the file is checked with `check` and `onDone` gets the problem.
       */
      side?: { check: () => string | null; fix: (problem: string) => string; onDone: (problem: string | null) => void };
    } = {},
  ): Promise<string | undefined> {
    let output: string | undefined;
    const side = opts.side;
    const validate = () => (side ? side.check() : this.validate(id, step));
    if (!side) this.setStatus(id, step, 'working', { error: undefined });
    this.activity(id, step, 'info', 'En cola para Claude…');
    // A job stopped while it waited never runs, and one that throws ends without saying it: neither may
    // leave the step «working» for good.
    let unfinished: string | null = 'Detenido antes de empezar.';
    const work = async (signal: AbortSignal) => {
        const settings = loadSettings();
        const e = this.get(id);
        const pb = activePlaybook(settings, e);
        const caseBlock = await this.briefFor(id, step);
        const ctx = stepContext(pb, step, e);
        const account = brainAccount(settings.claude, e.brain.account);
        const onEvent = (b: BrainEvent) => this.activity(id, step, b.kind, b.text);
        const run = (p: string, sessionId?: string) =>
          runBrain({
            cwd: opts.cwd ?? e.dir,
            tools: opts.tools,
            allowedTools: opts.allowedTools,
            ...branded(pb, {
            prompt: p,
            system: P.systemPrompt({
              episode: e,
              step,
              playbookName: pb.name,
              playbookText: ctx.text,
              playbookDir: pb.rootDir,
              caseBlock,
            }),
            }),
            sessionId,
            model: e.brain.model || settings.claude.model,
            effort: settings.claude.effort,
            // Other episodes of the series (continuity) and the playbook's files (templates, Robly, texts).
            addDirs: [...new Set([resolveIn(pb, pb.episodesRoot), pb.rootDir, opts.cwd ? e.dir : ''].filter(Boolean))],
            configDir: account?.configDir,
            signal,
            onEvent,
            usageFor: { episodeId: id, step, label: 'Claude Code' },
          });

        const session = opts.fresh || side ? undefined : e.brain.sessions[step];
        let res = await run(prompt, session);
        // The session no longer exists (another computer or account, cleaned up): a new one, which reads the files.
        if (!res.ok && session && !signal.aborted && /no conversation found|resume_target_not_found/i.test(res.error ?? '')) res = await run(prompt);
        if (res.ok) {
          const problem = validate();
          if (problem) {
            this.activity(id, step, 'info', 'Corrigiendo el formato…');
            res = await run(side ? side.fix(problem) : P.scriptFixPrompt(problem), res.sessionId);
          }
        }
        output = res.text;
        const problem = res.ok ? validate() : res.error;
        if (side) return side.onDone(problem ?? null);
        this.update(id, (x) => {
          if (res.sessionId) x.brain.sessions[step] = res.sessionId;
        });
        if (problem) this.setStatus(id, step, 'error', { error: problem });
        else if (!opts.keepWorking) this.setStatus(id, step, 'review', { note: res.text.slice(0, 400) });
    };
    return this.queue
      .add(id, step, 'brain', `Claude · ${step}`, async (signal) => {
        try {
          await work(signal);
          unfinished = null;
        } catch (err) {
          unfinished = String((err as Error)?.message ?? err);
        }
      })
      .then(() => {
        if (unfinished) {
          this.activity(id, step, 'error', unfinished);
          if (side) side.onDone(unfinished);
          else this.setStatus(id, step, 'error', { error: unfinished });
        }
        return output;
      });
  }

  /** The script notes of the episode's visual style: AdFlow's (what its tools need) and the playbook's. */
  private styleScript(id: string): string {
    const web = P.webScriptNote(this.webPage(id));
    const { style, config } = episodeStyle(activePlaybook(loadSettings(), this.get(id)), this.get(id));
    return web + P.styleScriptNote(style) + (config?.scriptNote ? `\n\nEstilo visual ${styleLabel(style)} (manda sobre lo que el formato diga del tipo de escenas): ${config.scriptNote}` : '') + (this.get(id).steps.voice.skipped ? '' : P.voicedScenesNote(isTalkingStyle(style)));
  }

  /** The characters speak with voice takes, also in clips (Caricatura 2D, Cómic). */
  private talking(id: string): boolean {
    return isTalkingStyle(episodeStyle(activePlaybook(loadSettings(), this.get(id)), this.get(id)).style);
  }

  /** The script rules of the episode's format, in place of the Episodio ones (undefined for an Episodio). */
  private formatRules(id: string): string | undefined {
    const f = episodeFormat(activePlaybook(loadSettings(), this.get(id)), this.get(id));
    if (!f) return undefined;
    return f.scriptNote ?? `Este video es formato ${f.label}: sigue las reglas de ese formato en el playbook (tipos de escena, duración y cierre), no las de un episodio.`;
  }

  /** Checks the file a step must produce. Returns a problem description or null. */
  private validate(id: string, step: StepId): string | null {
    const dir = this.get(id).dir;
    const check = (file: string, schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } } }) => {
      const json = readJsonFile<unknown>(path.join(dir, file));
      if (json === null) return `No se encontró ${file} o no es JSON válido.`;
      const r = schema.safeParse(json);
      return r.success ? null : r.error!.issues.slice(0, 8).map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    };
    if (step === 'script') {
      const bad = check('escenas.json', scriptSchema);
      if (bad) return bad;
      const script = scriptSchema.parse(readJsonFile<unknown>(path.join(dir, 'escenas.json')));
      const problems = [
        ...longClipProblems(script),
        // A talking style's lines are takes of Voz: the clip's own speech limits do not apply.
        ...(this.talking(id) ? [] : dialogueProblems(script)),
        tooManyClipsProblem(script),
        ...(this.get(id).steps.voice.skipped ? [] : [...silentProblems(script), ...overlapProblems(script)]),
      ].filter(Boolean);
      return problems.length ? problems.join('\n') : null;
    }
    if (step === 'images') return check('prompts_imagenes.json', imagePromptsSchema);
    if (step === 'videos') return check('prompts_video.json', videoPromptsSchema);
    if (step === 'publish') return fs.existsSync(path.join(dir, 'anuncio.md')) ? null : 'No se encontró anuncio.md.';
    return null;
  }

  // ── Script ────────────────────────────────────────────────────────────────────────────────

  script(id: string): { script: Script | null; guion: string | null; error?: string } {
    const dir = this.get(id).dir;
    const guion = fs.existsSync(path.join(dir, 'guion.md')) ? fs.readFileSync(path.join(dir, 'guion.md'), 'utf8') : null;
    const json = readJsonFile<unknown>(path.join(dir, 'escenas.json'));
    if (!json) return { script: null, guion };
    const r = scriptSchema.safeParse(json);
    return r.success ? { script: r.data, guion } : { script: null, guion, error: r.error.issues[0]?.message };
  }

  // ── Images ────────────────────────────────────────────────────────────────────────────────

  private imageStateFile(id: string) {
    return path.join(this.get(id).dir, '.adflow', 'images.json');
  }

  private imageState(id: string): Record<string, { status: ImageItem['status']; error?: string }> {
    return readJsonFile(this.imageStateFile(id)) ?? {};
  }

  private setImageState(id: string, sceneId: string, s: { status: ImageItem['status']; error?: string }) {
    const all = this.imageState(id);
    all[sceneId] = s;
    writeJson(this.imageStateFile(id), all);
    this.ev.episode(this.get(id));
  }

  /** «Personajes con vida» is on and the episode's style can have it. */
  private hasLife(id: string): boolean {
    const e = this.get(id);
    return lifeOn(e) && canHaveLife(episodeStyle(activePlaybook(loadSettings(), e), e).style);
  }

  images(id: string): ImageItem[] {
    const e = this.get(id);
    const prompts = readJsonFile<unknown>(path.join(e.dir, 'prompts_imagenes.json'));
    const parsed = imagePromptsSchema.safeParse(prompts);
    if (!parsed.success) return [];
    const scenes = new Map((this.script(id).script?.escenas ?? []).map((s) => [s.id, s]));
    const state = this.imageState(id);
    const credits = readCredits(e.dir);
    // A "working" with no job in the queue (stopped, or AdFlow was closed) is not working anymore.
    const busy = this.queue.isBusy(id, 'images');
    const alive = this.hasLife(id) ? lifeScenes(parsed.data.imagenes, (s) => !!scenes.get(s) && isClipScene(scenes.get(s)!)) : [];
    return parsed.data.imagenes.map((img) => {
      const abs = path.join(e.dir, img.archivo);
      const exists = fs.existsSync(abs);
      const st = state[img.escena];
      const scene = scenes.get(img.escena);
      return {
        sceneId: img.escena,
        file: img.archivo,
        prompt: img.prompt,
        references: img.referencias,
        exists,
        url: exists ? fileUrl(abs) : undefined,
        status: st?.status === 'working' && busy ? 'working' : st?.status === 'error' ? 'error' : exists ? 'done' : 'pending',
        error: st?.error,
        description: scene?.descripcion,
        narration: scene ? sceneNarration(scene)?.text : undefined,
        clip: scene ? isClipScene(scene) : false,
        archiveQuery: img.foto_archivo,
        credit: exists ? credits[img.archivo] : undefined,
        life: alive.includes(img.escena) ? { url: exists && fs.existsSync(path.join(e.dir, lifeFile(img.archivo))) ? fileUrl(path.join(e.dir, lifeFile(img.archivo))) : undefined } : undefined,
      };
    });
  }

  /** The real screenshots of «Tu página web», or null. */
  webPage(id: string): WebPageView | null {
    const dir = this.get(id).dir;
    const info = readJsonFile<WebPage>(path.join(dir, WEB_DIR, WEB_INFO));
    return info && { ...info, shots: info.shots.map((s) => ({ ...s, src: `${fileUrl(path.join(dir, s.file))}?v=${Date.parse(info.at)}` })) };
  }

  /** Captures a public page for the video (null removes it). Before the script, which is written with it. */
  async captureWeb(id: string, typed: string | null): Promise<WebPageView | null> {
    const e = this.get(id);
    if (e.steps.prep.status === 'approved') throw new Error('La página web se captura en Preparación, antes de escribir el guion.');
    if (typed === null) {
      fs.rmSync(path.join(e.dir, WEB_DIR), { recursive: true, force: true });
      return null;
    }
    const url = pageUrl(typed);
    if (!url) throw new Error('Escribe la dirección de una página web, por ejemplo robles.ai.');
    await captureWeb(e.dir, url);
    return this.webPage(id);
  }

  private async generateImages(id: string, only?: string[]): Promise<void> {
    const e = this.get(id);
    const prov = e.providers.image;
    const info = provider(prov);
    if (!info?.implemented) {
      this.setStatus(id, 'images', 'error', { error: `${info?.name ?? prov} aún no está disponible en AdFlow.` });
      return;
    }
    const list = this.images(id).filter((i) => (only ? only.includes(i.sceneId) : !i.exists || i.status === 'error' || (i.life && !i.life.url)));
    if (!list.length) {
      this.setStatus(id, 'images', 'review');
      return;
    }
    this.setStatus(id, 'images', 'working', { error: undefined });
    // Where Robly appears, Codex also gets the official one (if the playbook has its PNG), or the format's own Robly.
    const pbk = activePlaybook(loadSettings(), e);
    const robly = this.playbookImages(pbk, [brandFor(pbk) ? MASCOT_REFERENCE : episodeStyle(pbk, e).config?.roblyReference ?? episodeFormat(pbk, e)?.roblyReference ?? ROBLY_REFERENCE])[0];
    // Generate in order: an image may use an earlier one as reference.
    const waitFor = new Map<string, Promise<void>>();
    // «Detener» also stops the images that were waiting for another one, which are not in the queue yet.
    let stopped = false;
    const jobs = list.map((img) => {
      const deps = img.references.map((r) => waitFor.get(r)).filter(Boolean) as Promise<void>[];
      this.setImageState(id, img.sceneId, { status: 'working' });
      const job = Promise.all(deps).then(async () => {
        if (stopped) return;
        let ran = false;
        await this.queue.add(id, 'images', 'image', `Imagen ${img.sceneId}`, async (signal) => {
          ran = true;
          signal.addEventListener('abort', () => (stopped = true));
          const abs = path.join(e.dir, img.file);
          // Only its second drawing is missing: the approved image stays as it is.
          if (!only && img.exists && img.status !== 'error') {
            await this.drawLife(id, img, signal);
            return this.setImageState(id, img.sceneId, { status: 'done' });
          }
          if (fs.existsSync(abs)) {
            const vdir = path.join(path.dirname(abs), 'variantes');
            fs.mkdirSync(vdir, { recursive: true });
            const base = path.basename(abs, '.png');
            const n = fs.readdirSync(vdir).filter((f) => f.startsWith(`${base}_v`)).length + 1;
            fs.copyFileSync(abs, path.join(vdir, `${base}_v${n}.png`));
          }
          if (img.archiveQuery) {
            // A real photo of public domain; if there is none (or no connection), the prompt is drawn.
            this.activity(id, 'images', 'tool', `Busca una foto de archivo: ${img.archiveQuery}`);
            const photo = await archivePhoto(e.dir, img.file, img.archiveQuery, signal).catch((err) => {
              if (signal.aborted) throw err;
              return String((err as Error)?.message ?? err);
            });
            if (photo && typeof photo !== 'string') {
              this.setImageState(id, img.sceneId, { status: 'done' });
              this.noteForRender(id, `Imagen nueva de ${img.sceneId}`);
              return this.activity(id, 'images', 'result', `${img.sceneId} lista: «${photo.title}» (${photo.license})`);
            }
            this.activity(id, 'images', 'info', `${img.sceneId}: ${photo ?? 'no hay una foto libre para esa búsqueda'}; se dibuja con su prompt.`);
          }
          this.activity(id, 'images', 'tool', `Codex genera ${img.file}`);
          const res = await generateWithCodex({ cwd: e.dir, file: img.file, prompt: img.prompt, references: img.references, roblyReference: robly && mentionsRobly(brandFor(pbk)?.mascotName, img.prompt, img.description) ? robly : undefined, mascot: brandFor(pbk) ? brandFor(pbk)?.mascotName || 'mascot' : undefined, signal });
          if (res.ok) {
            saveCredit(e.dir, img.file, undefined);
            // The old second drawing no longer matches the new image.
            fs.rmSync(path.join(e.dir, lifeFile(img.file)), { force: true });
            await this.drawLife(id, img, signal);
          }
          this.setImageState(id, img.sceneId, res.ok ? { status: 'done' } : { status: 'error', error: res.error });
          if (res.ok) this.noteForRender(id, `Imagen nueva de ${img.sceneId}`);
          this.activity(id, 'images', res.ok ? 'result' : 'error', res.ok ? `${img.sceneId} lista` : `${img.sceneId}: ${res.error}`);
          // A failed image still used Codex: its tokens are recorded too.
          if (res.ok || res.tokens) this.update(id, (x) => x.costs.push({ at: now(), step: 'images', provider: prov, label: `Imagen ${img.sceneId}${res.ok ? '' : ' (falló)'}`, tokens: res.tokens }));
        });
        if (!ran) stopped = true;
      });
      waitFor.set(img.file, job);
      return job;
    });
    await Promise.all(jobs);
    const failed = this.images(id).filter((i) => i.status === 'error').length;
    this.setStatus(id, 'images', failed ? 'error' : 'review', failed ? { error: `${failed} imagen(es) fallaron` } : {});
  }

  /** The second drawing of a scene with «vida». If it fails, the scene stays as a still image. */
  private async drawLife(id: string, img: ImageItem, signal: AbortSignal): Promise<void> {
    if (!img.life) return;
    const e = this.get(id);
    const ask = imagePromptsSchema.safeParse(readJsonFile<unknown>(path.join(e.dir, 'prompts_imagenes.json'))).data?.imagenes.find((i) => i.escena === img.sceneId)?.vida;
    const file = lifeFile(img.file);
    this.activity(id, 'images', 'tool', `Codex dibuja lo que se mueve en ${img.sceneId} (${file})`);
    const res = await generateWithCodex({ cwd: e.dir, file, prompt: lifePrompt(ask ?? {}), references: [img.file], signal });
    if (res.ok || res.tokens) this.update(id, (x) => x.costs.push({ at: now(), step: 'images', provider: e.providers.image, label: `Imagen ${img.sceneId} con vida${res.ok ? '' : ' (falló)'}`, tokens: res.tokens }));
    if (res.ok) this.noteForRender(id, `Segundo dibujo de ${img.sceneId} (personaje con vida): vuelve a medir sus marcas`);
    else this.activity(id, 'images', 'error', `${img.sceneId}: no salió su segundo dibujo, así que esa escena queda quieta. ${res.error ?? ''}`.trim());
  }

  // ── Videos ────────────────────────────────────────────────────────────────────────────────

  // The script decides which scenes are clips (tipo real_clip). Videos takes exactly those; the
  // brain only writes their prompts. Adding or removing a clip changes the scene's tipo in the script.

  /** Clip scenes of the script that have an image (the clip's first frame), in script order. */
  private clipScenes(id: string): P.ClipScene[] {
    const talking = this.talking(id);
    return (this.script(id).script?.escenas ?? [])
      .filter((s) => isClipScene(s) && !!s.imagen)
      .map((s) => {
        const d = (s as { dialogo?: { texto?: string } | null }).dialogo;
        return { id: s.id, image: s.imagen!, [talking ? 'acted' : 'dialogue']: d?.texto?.trim() || undefined };
      });
  }

  /** Real scenes that stay as an image: they could become a clip. */
  clipCandidates(id: string): ClipCandidate[] {
    const dir = this.get(id).dir;
    return (this.script(id).script?.escenas ?? [])
      .filter((s) => sceneKind(s.tipo) === 'real' && !isClipScene(s) && !!s.imagen)
      .map((s) => {
        const abs = path.join(dir, s.imagen!);
        return { sceneId: s.id, image: s.imagen!, imageUrl: fs.existsSync(abs) ? fileUrl(abs) : undefined, description: s.descripcion };
      });
  }

  private videoPromptsFile = (id: string) => path.join(this.get(id).dir, 'prompts_video.json');

  /** Keeps prompts_video.json to exactly the clip scenes of the script. Returns the ones without a prompt. */
  private syncClipList(id: string): string[] {
    const wanted = this.clipScenes(id).map((s) => s.id);
    const file = this.videoPromptsFile(id);
    const json = readJsonFile<{ clips?: { escena: string }[] }>(file);
    if (!json || !Array.isArray(json.clips)) return wanted;
    const kept = json.clips.filter((c) => wanted.includes(c.escena));
    if (kept.length !== json.clips.length) writeJson(file, { ...json, clips: kept });
    this.update(id, () => {});
    return wanted.filter((w) => !kept.some((c) => c.escena === w));
  }

  /** The video model the episode's clips use (Videos → Configuración). */
  private clipModel(id: string) {
    const e = this.get(id);
    return videoModelFor(e.videoConfig?.provider ?? e.providers.video, e.videoConfig?.model ?? DEFAULT_VIDEO_MODEL);
  }

  /** Writes the prompts of the script's clip scenes (no clips: an empty list, nothing to generate). */
  private async prepareClips(id: string, thenGenerate = false): Promise<void> {
    const scenes = this.clipScenes(id);
    if (!scenes.length) {
      writeJson(this.videoPromptsFile(id), { clips: [] });
      this.activity(id, 'videos', 'info', 'El guion no tiene escenas con clip; todas se mostrarán como imagen con movimiento.');
      this.setStatus(id, 'videos', 'review', { error: undefined, note: 'El guion no lleva clips de video.' });
      return;
    }
    const model = this.clipModel(id).label;
    this.activity(id, 'videos', 'info', `Clips del guion: ${scenes.map((s) => s.id).join(', ')}. Claude está escribiendo sus prompts para ${model}.`);
    await this.brainStep(id, 'videos', P.videosPrompt(scenes, model), { fresh: true, keepWorking: thenGenerate });
    const missing = this.syncClipList(id);
    if (missing.length) this.setStatus(id, 'videos', 'error', { error: `Falta el prompt de ${missing.join(', ')}` });
  }

  /** Changes a scene's tipo in escenas.json (clip ↔ image). */
  private setSceneClip(id: string, sceneId: string, clip: boolean): void {
    const file = path.join(this.get(id).dir, 'escenas.json');
    const json = readJsonFile<{ escenas?: { id: string; tipo: string; motor?: string }[] }>(file);
    const scene = json?.escenas?.find((s) => s.id === sceneId);
    if (!json || !scene) throw new Error(`No se encontró la escena ${sceneId} en el guion.`);
    scene.tipo = clip ? 'real_clip' : 'real_imagen';
    scene.motor = clip ? 'Veo 3.1 Fast 4 s' : 'Remotion: imagen con push-in';
    writeJson(file, json);
  }

  private async addClip(id: string, sceneId: string): Promise<void> {
    this.setSceneClip(id, sceneId, true);
    this.activity(id, 'videos', 'info', `${sceneId} ahora es un clip. Claude está escribiendo su prompt.`);
    const scene = this.clipScenes(id).find((s) => s.id === sceneId);
    if (!scene) return;
    if (!fs.existsSync(this.videoPromptsFile(id))) writeJson(this.videoPromptsFile(id), { clips: [] });
    await this.brainStep(id, 'videos', P.videoAddPrompt(scene), { fresh: true });
    const missing = this.syncClipList(id);
    if (missing.length) this.setStatus(id, 'videos', 'error', { error: `Falta el prompt de ${missing.join(', ')}` });
  }

  private removeClip(id: string, sceneId: string): void {
    this.setSceneClip(id, sceneId, false);
    this.syncClipList(id);
    const state = this.clipState(id);
    delete state[sceneId];
    writeJson(this.clipStateFile(id), state);
    this.activity(id, 'videos', 'info', `${sceneId} ahora es una imagen con movimiento. Su clip anterior, si lo había, se conserva en la carpeta video/.`);
    this.update(id, () => {});
  }

  private clipStateFile(id: string) {
    return path.join(this.get(id).dir, '.adflow', 'clips.json');
  }

  private clipState(id: string): Record<string, ClipStateEntry> {
    return readJsonFile(this.clipStateFile(id)) ?? {};
  }

  private setClipState(id: string, sceneId: string, s: { status: ClipItem['status']; error?: string; flowUrl?: string }) {
    const all = this.clipState(id);
    all[sceneId] = { flowUrl: all[sceneId]?.flowUrl, ...s };
    writeJson(this.clipStateFile(id), all);
    if (s.status === 'done') this.noteForRender(id, `Clip nuevo de ${sceneId}`);
    this.ev.episode(this.get(id));
  }

  /** Clips being measured now (see measureClip). */
  private measuring = new Set<string>();

  /**
   * Paso Videos: measures where a talking clip's speech ends, once per file (its mtime), and warns in the
   * chat when the line is cut. Runs in the background; the clip list shows the result.
   */
  private async measureClip(id: string, sceneId: string, file: string, mtime: number): Promise<void> {
    const key = `${id}:${sceneId}:${mtime}`;
    if (this.measuring.has(key)) return;
    this.measuring.add(key);
    try {
      const r = await clipSpeech(file, this.get(id).dir);
      if (!r) return;
      const all = this.clipState(id);
      all[sceneId] = { ...all[sceneId], status: all[sceneId]?.status ?? 'done', speech: { mtime, end: r.end, duration: r.duration, v: SPEECH_CHECK_VERSION } };
      writeJson(this.clipStateFile(id), all);
      const problem = clipSpeechProblem(r.end, r.duration);
      if (problem) this.activity(id, 'videos', 'info', `${sceneId}: ${problem}`);
      this.ev.episode(this.get(id));
    } finally {
      this.measuring.delete(key);
    }
  }

  clips(id: string): ClipItem[] {
    const e = this.get(id);
    const parsed = videoPromptsSchema.safeParse(readJsonFile(path.join(e.dir, 'prompts_video.json')));
    if (!parsed.success) return [];
    const state = this.clipState(id);
    // A "working" left by a closed app (no job in the queue) is not working anymore.
    const busy = this.queue.isBusy(id, 'videos');
    return parsed.data.clips.map((c) => {
      const abs = path.join(e.dir, c.archivo);
      const img = path.join(e.dir, c.imagen);
      const st = state[c.escena];
      const exists = fs.existsSync(abs);
      // A talking clip is checked once per file: a new take (other mtime) is measured again.
      let speechProblem: string | undefined;
      if (exists && c.audio && st?.status !== 'working' && st?.status !== 'error') {
        const mtime = Math.round(fs.statSync(abs).mtimeMs);
        if (st?.speech?.mtime === mtime && st.speech.v === SPEECH_CHECK_VERSION) speechProblem = clipSpeechProblem(st.speech.end, st.speech.duration) ?? undefined;
        else void this.measureClip(id, c.escena, abs, mtime);
      }
      return {
        status: st?.status === 'working' && busy ? 'working' : st?.status === 'error' ? 'error' : exists ? 'done' : 'pending',
        error: st?.status === 'error' ? st.error : undefined,
        flowUrl: st?.flowUrl,
        speechProblem,
        sceneId: c.escena,
        image: c.imagen,
        imageUrl: fs.existsSync(img) ? fileUrl(img) : undefined,
        prompt: c.prompt,
        audio: c.audio,
        durationS: c.duracion_s,
        file: c.archivo,
        exists: fs.existsSync(abs),
        url: fs.existsSync(abs) ? fileUrl(abs) : undefined,
      };
    });
  }

  private async importClip(id: string, sceneId: string): Promise<void> {
    const clip = this.clips(id).find((c) => c.sceneId === sceneId);
    if (!clip) return;
    const src = await this.ev.pickFile(`Clip de ${sceneId}`, ['mp4', 'mov', 'webm']);
    if (!src) return;
    const dest = path.join(this.get(id).dir, clip.file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
    this.setClipState(id, sceneId, { status: 'done' });
    this.activity(id, 'videos', 'result', `Clip de ${sceneId} importado`);
    this.update(id, () => {});
  }

  /** Generates the clips with the episode's video provider (ElevenLabs API or MCP), one queue job per clip. */
  private async generateClips(id: string, sceneIds?: string[]): Promise<void> {
    const e = this.get(id);
    // Every clip lasts CLIP_S (the script is written for it), whatever an older episode saved.
    const saved = { provider: e.providers.video, model: DEFAULT_VIDEO_MODEL, resolution: '1080p' as const, ...e.videoConfig, durationS: CLIP_S };
    // A model the provider does not offer (Lite through the API) falls back to the default.
    const cfg = { ...saved, model: videoModelFor(saved.provider, saved.model).id };
    const generates = cfg.provider === 'elevenlabs-video' || cfg.provider === 'elevenlabs-mcp';
    const blocked = generates ? providerBlock(cfg.provider, keys()) : 'Este proveedor no permite generar desde AdFlow. Sube el clip manualmente.';
    if (blocked) {
      this.setStatus(id, 'videos', 'error', { error: blocked });
      return;
    }
    // One attempt per image: an image already being generated is never sent again.
    const clips = this.clips(id).filter((c) => (!sceneIds?.length || sceneIds.includes(c.sceneId)) && c.status !== 'working');
    if (!clips.length) return;
    this.setStatus(id, 'videos', 'working', { error: undefined });
    for (const c of clips) this.setClipState(id, c.sceneId, { status: 'working' });
    const failed: string[] = [];
    const archive = (c: ClipItem) => {
      const abs = path.join(e.dir, c.file);
      if (!fs.existsSync(abs)) return;
      const vdir = path.join(path.dirname(abs), 'variantes');
      fs.mkdirSync(vdir, { recursive: true });
      const base = path.basename(abs, path.extname(abs));
      const n = fs.readdirSync(vdir).filter((f) => f.startsWith(`${base}_v`)).length + 1;
      fs.renameSync(abs, path.join(vdir, `${base}_v${n}${path.extname(abs)}`));
    };

    if (cfg.provider === 'elevenlabs-mcp') {
      const settings = loadSettings();
      const account = brainAccount(settings.claude, e.brain.account);
      await Promise.all(
        clips.map((c) =>
          this.queue.add(id, 'videos', 'clip', `Clip ${c.sceneId} (MCP)`, async (signal) => {
            this.activity(id, 'videos', 'tool', `Generando el clip ${c.sceneId} con ElevenLabs (${videoModel(cfg.model).label})`);
            const res = await mcpClip({
              dir: e.dir,
              sceneId: c.sceneId,
              image: c.image,
              file: c.file,
              prompt: c.prompt,
              videoModel: cfg.model,
              durationS: cfg.durationS,
              resolution: cfg.resolution,
              audio: c.audio,
              flowName: `${e.title} · ${c.sceneId}`,
              configDir: account?.configDir,
              signal,
              onEvent: (b) => this.activity(id, 'videos', b.kind, `${c.sceneId} · ${b.text}`),
              usageFor: { episodeId: id, step: 'videos', label: `Claude · clip ${c.sceneId}` },
            });
            try {
              if (!res.ok || !res.contentUrl) throw new Error(res.error ?? 'El clip no se generó.');
              archive(c);
              await downloadClip(res.contentUrl, path.join(e.dir, c.file), signal);
              this.setClipState(id, c.sceneId, { status: 'done', flowUrl: res.flowUrl });
              this.update(id, (x) =>
                x.costs.push({ at: now(), step: 'videos', provider: 'elevenlabs-mcp', label: `Clip ${c.sceneId}${res.credits ? ` · ${Math.round(res.credits)} créditos` : ''}`, credits: res.credits ? Math.round(res.credits) : undefined }),
              );
              this.activity(id, 'videos', 'result', `Clip ${c.sceneId} listo${res.credits ? ` (${Math.round(res.credits)} créditos)` : ''}`);
            } catch (err) {
              failed.push(c.sceneId);
              const msg = String((err as Error)?.message ?? err);
              this.setClipState(id, c.sceneId, { status: 'error', error: msg, flowUrl: res.flowUrl });
              this.activity(id, 'videos', 'error', `${c.sceneId}: ${msg}`);
            }
          }),
        ),
      );
      this.setStatus(id, 'videos', failed.length ? 'error' : 'review', failed.length ? { error: `No se generó: ${failed.join(', ')}` } : {});
      return;
    }

    await Promise.all(
      clips.map((c) =>
        this.queue.add(id, 'videos', 'clip', `Clip ${c.sceneId}`, async (signal) => {
          this.activity(id, 'videos', 'tool', `Generando el clip ${c.sceneId} con ElevenLabs`);
          try {
            await elevenClip({
              key: keys().elevenlabs,
              image: path.join(e.dir, c.image),
              prompt: c.prompt,
              model: cfg.model,
              durationS: cfg.durationS,
              resolution: cfg.resolution,
              audio: c.audio,
              outFile: path.join(e.dir, c.file),
              signal,
              onStatus: (s) => this.activity(id, 'videos', 'info', `${c.sceneId}: ${s}`),
            });
            this.setClipState(id, c.sceneId, { status: 'done' });
            // The API does not return what a clip cost: AdFlow's estimate for the model and duration.
            const est = Math.round(videoModel(cfg.model).creditsPerSecond * cfg.durationS);
            this.update(id, (x) => x.costs.push({ at: now(), step: 'videos', provider: 'elevenlabs-video', label: `Clip ${c.sceneId} · ≈ ${est} créditos`, credits: est, estimated: true }));
            this.activity(id, 'videos', 'result', `Clip ${c.sceneId} listo`);
          } catch (err) {
            failed.push(c.sceneId);
            const msg = String((err as Error)?.message ?? err);
            this.setClipState(id, c.sceneId, { status: 'error', error: msg });
            this.activity(id, 'videos', 'error', `${c.sceneId}: ${msg}`);
          }
        }),
      ),
    );
    this.setStatus(id, 'videos', failed.length ? 'error' : 'review', failed.length ? { error: `No se generó: ${failed.join(', ')}` } : {});
  }

  // ── Render final ───────────────────────────────────────────────────────────────────────────

  private renderReportFile = (id: string) => path.join(this.get(id).dir, '.adflow', 'render.json');

  /** What each character says in the script, by scene (escenas.json «dialogo»). */
  private dialogues(id: string): Record<string, string> {
    const out: Record<string, string> = {};
    for (const s of this.script(id).script?.escenas ?? []) {
      const t = (s as { dialogo?: { texto?: string } | null }).dialogo?.texto?.trim();
      if (t) out[s.id] = t;
    }
    return out;
  }

  private noteDialogueChanges(id: string, before: Record<string, string>): void {
    const after = this.dialogues(id);
    for (const sceneId of new Set([...Object.keys(before), ...Object.keys(after)]))
      if (before[sceneId] !== after[sceneId]) this.noteForRender(id, after[sceneId] ? `Frase nueva de ${sceneId}: «${after[sceneId]}»` : `${sceneId} ya no tiene frase de personaje`);
  }

  /**
   * Something the final video uses changed after it was rendered: Render final lists it, goes back to
   * review if it was approved, and the next «Renderizar con los cambios» has Claude bring it in.
   */
  private noteForRender(id: string, change: string): void {
    if (!this.renderReport(id)) return;
    let added = false;
    this.update(id, (e) => {
      const r = e.steps.render;
      if (r.upstream?.includes(change)) return;
      added = true;
      e.steps.render = { ...r, upstream: [...(r.upstream ?? []), change], status: r.status === 'approved' ? 'review' : r.status };
    });
    if (added) this.activity(id, 'render', 'info', `${change}: el video final aún no lo tiene. Pulsa «Renderizar con los cambios» en Render final.`);
  }

  renderReport(id: string): RenderReport | null {
    return readJsonFile<RenderReport>(this.renderReportFile(id));
  }

  /**
   * build: prepares the Remotion project, Claude assembles it, AdFlow renders.
   * feedback: Claude applies a change on the same project, then it renders again.
   * rerender: renders the project as it is (after editing it by hand, or new voices or clips).
   */
  /** buildRender, and whatever it throws (a file open in another program…) ends the step with its reason. */
  private async safeRender(...args: Parameters<Pipeline['buildRender']>): Promise<void> {
    try {
      await this.buildRender(...args);
    } catch (err) {
      const error = String((err as Error)?.message ?? err);
      this.activity(args[0], 'render', 'error', error);
      this.setStatus(args[0], 'render', 'error', { error });
    }
  }

  private async buildRender(id: string, mode: 'build' | 'feedback' | 'rerender', message?: string, mark?: VideoMark): Promise<void> {
    const e = this.get(id);
    const pb = activePlaybook(loadSettings(), e);
    const log = (t: string, kind: ActivityEvent['kind'] = 'tool') => this.activity(id, 'render', kind, t);
    const fail = (error: string) => {
      log(error, 'error');
      this.setStatus(id, 'render', 'error', { error: error.split(/\r?\n/)[0].slice(0, 300) });
    };
    // An episode made outside AdFlow has no Remotion project of its own (never borrow another
    // episode's): «Recortar a 4:5» only cuts its 9:16 to 4:5, and a change would mean assembling
    // it again from scratch. Its 9:16 and status stay as they are.
    if (mode !== 'build' && !hasProject(e.dir)) {
      if (mode === 'rerender') {
        await this.cropFeed(id).catch(() => {});
        return;
      }
      log('Este episodio se armó fuera de AdFlow y no tiene su proyecto de Remotion: para cambiarlo habría que rehacer el montaje.', 'error');
      return;
    }
    // An old take (the script changed after it) or a missing one never reaches the video.
    // A format without a narrator step (Presentador: the avatar video carries the voice) has no takes.
    const pending = e.steps.voice.skipped ? [] : this.narration(id).filter(needsTake);
    if (pending.length) return fail(`${voiceProblem(pending)} Revisa la Voz del narrador antes de renderizar.`);
    const format = episodeFormat(pb, e);
    const absent = (format?.requiredFiles ?? []).filter((f) => !fs.existsSync(path.join(e.dir, f.path)));
    if (absent.length) return fail(absent.map((f) => f.missing).join(' '));
    this.setStatus(id, 'render', 'working', { error: undefined });

    // 0. The 2.5D style: a clip with depth per real image, before the project copies the material.
    const { style, config: styleConfig } = episodeStyle(pb, e);
    if (!style && e.visualStyle && e.visualStyle !== 'normal') log(`Estilo ${styleLabel(e.visualStyle)}: este tipo de video no lo admite, así que sale con su propio estilo.`, 'info');
    let clips25d: string[] = [];
    if (style === '25d') {
      const plan = plan25d(this.script(id).script?.escenas ?? []);
      if (!plan.length) log('Estilo 2.5D: este video no tiene escenas con imagen real, queda como el normal.', 'info');
      else if (!has25d()) log(`Estilo 2.5D: esta PC no tiene DepthFlow instalado, el video sale con el estilo normal. Para instalarlo (GPU NVIDIA y uv): ${INSTALL_25D}`, 'error');
      else
        await this.queue.add(id, 'render', 'render', 'Clips 2.5D', async (signal) => {
          const r = await make25dClips(e.dir, plan, (t) => log(t), signal);
          clips25d = plan.map((c) => c.sceneId).filter((s) => !r.failed.includes(s) && fs.existsSync(path.join(e.dir, CLIPS_25D_DIR, `${s}.mp4`)));
          if (r.made) log(`${r.made} clip(s) 2.5D listos`, 'result');
        });
    }

    // 1. The project, with the episode's latest images, clips and voices.
    const alive = !format?.template ? this.images(id).filter((i) => i.life?.url) : [];
    let project = '';
    let material = '';
    let problem = '';
    await this.queue.add(id, 'render', 'render', 'Proyecto Remotion', async (signal) => {
      try {
        // The stamp («Recreación» + business type) belongs to the Episodio template only.
        const needs = style && !format?.template ? STYLE_NEEDS[style] : undefined;
        const r = await prepareProject(pb, e.dir, e.serie, (t) => log(t), signal, format ? undefined : e.businessType, { template: format?.template, transcribe: format?.transcribe, needs: needs?.packages, webgl: needs?.webgl || alive.length > 0, life: alive.length > 0 });
        project = r.dir;
        material = await writeMaterialList(r.dir);
      } catch (err) {
        problem = String((err as Error)?.message ?? err);
      }
    });
    if (problem || !project) return fail(problem || 'No se pudo preparar el proyecto Remotion.');

    // 2. Claude assembles (or changes) the scenes. It may check single frames and types.
    const brain = (prompt: string, fresh = false) =>
      this.brainStep(id, 'render', prompt, {
        fresh,
        keepWorking: true,
        cwd: project,
        tools: [...BRAIN_FILE_TOOLS, 'Bash'],
        allowedTools: ['Bash(npx remotion still:*)', 'Bash(npx remotion compositions:*)', 'Bash(npx tsc:*)'],
      });
    const music = await this.renderMusic(e.providers.music);
    // The 3D and Cinemático pieces live in the Episodio template (plantilla-proyecto) only.
    const styled = !format?.template || style === '25d';
    if (!styled && style && style !== 'normal') log(`Estilo ${styleLabel(style)}: este tipo de video usa su propia plantilla y todavía no lo tiene; sale con su estilo de siempre.`, 'info');
    const styleNote = (styled ? P.styleRenderNote(style, clips25d) + (styleConfig?.renderNote ? `\n\nEstilo visual ${styleLabel(style)} (manda sobre lo que el formato diga del montaje de las escenas): ${styleConfig.renderNote}` : '') + P.lifeRenderNote(alive.map((i) => ({ scene: i.sceneId, file: path.basename(i.file) }))) : '') + (e.steps.voice.skipped ? '' : P.castRenderNote(this.narration(id)));
    if (mode === 'build') await brain(P.renderPrompt(material, music, e.feed45 !== false, format?.renderNote) + (this.webPage(id) ? P.WEB_RENDER_NOTE : '') + styleNote, !e.brain.sessions.render);
    if (mode === 'feedback' && message) {
      // A change asked in the chat only edits the project: the person renders when they want to see it
      // («Renderizar con los cambios»), maybe after asking for more changes.
      await brain(P.renderFeedbackPrompt(message, music, mark && (await this.markForClaude(id, project, mark))));
      if (this.get(id).steps.render.status === 'error') return;
      const what = `${mark ? `${formatMark(mark.at)}${mark.format === 'feed' ? ' (4:5)' : ''} · ` : ''}${message.replace(/\s+/g, ' ').trim().slice(0, 140)}`;
      this.update(id, (x) => {
        x.steps.render = { ...x.steps.render, status: 'review', updatedAt: now(), error: undefined, unrendered: [...(x.steps.render.unrendered ?? []), what] };
        x.current = 'render';
      });
      log('Cambio aplicado en el proyecto. El video aún no lo tiene: pulsa «Renderizar con los cambios» cuando quieras verlo.', 'result');
      return;
    }
    if (this.get(id).steps.render.status === 'error') return;

    // 2a. What changed in other steps since the last render (a new clip, a character's new line): Claude
    // brings it into the project before rendering, so nobody has to know what to ask for.
    // A fresh build takes everything as it is now; a change made while rendering waits for the next one.
    const upstreamAtStart = this.get(id).steps.render.upstream ?? [];
    const upstream = mode === 'build' ? [] : upstreamAtStart;
    if (upstream.length) {
      log(`Claude pone en el montaje lo que cambió: ${upstream.join(' · ')}`, 'info');
      await brain(P.renderUpstreamPrompt(upstream, music) + styleNote);
      if (this.get(id).steps.render.status === 'error') return;
    }

    // 2b. The music chosen in Preparación is enough: if the assembled project does not have it yet
    // (it was made before choosing it, or the choice changed), Claude adds it here, also on a re-render.
    if (this.musicMissing(e, project, music)) {
      log(music.kind === 'none' ? 'Quita la música del montaje (elegiste «Sin música»)' : 'El montaje aún no tiene la música elegida: Claude la agrega', 'info');
      await brain(P.musicAddPrompt(music));
      if (this.get(id).steps.render.status === 'error') return;
    }

    // 2c. The music, now that the timeline exists (ElevenLabs Music or the script Claude wrote).
    const musicProblem = await this.ensureMusic(id, project, (fix) => brain(P.musicFixPrompt(fix)));
    if (musicProblem) return fail(musicProblem);

    // 2d. AdFlow «listens» to a new track and Claude lines the cuts up with its beat (once per track).
    await this.alignToMusic(id, project, (p) => brain(p));
    if (this.get(id).steps.render.status === 'error') return;

    // 3. Render; one fix by Claude if it fails.
    let stopped = false;
    const render = async () => {
      stopped = true;
      let res: Awaited<ReturnType<typeof renderVideo>> = { ok: false, file: '', error: 'No se ejecutó el render.' };
      await this.queue.add(id, 'render', 'render', 'Render del video', async (signal) => {
        // Again here: Claude edits the code after the project is prepared.
        if (!format && e.businessType?.trim()) setStamp(project, e.businessType.trim());
        log('Renderiza el video (1080×1920)');
        res = await renderVideo(project, (pct) => log(`Render ${pct} %`, 'info'), signal, clampRenders(loadSettings().concurrency.render)).finally(() => (stopped = signal.aborted));
      });
      return res;
    };
    let res = await render();
    if (stopped) return fail('Detenido: el video no se renderizó.');
    // A plain re-render does not ask Claude to fix it, unless it carries changes Claude made in the chat.
    if (!res.ok && (mode !== 'rerender' || this.get(id).steps.render.unrendered?.length || upstream.length)) {
      log('El render falló. Claude está corrigiendo el error', 'info');
      await brain(P.renderFixPrompt(res.error ?? ''));
      if (this.get(id).steps.render.status === 'error') return;
      res = await render();
      if (stopped) return fail('Detenido: el video no se renderizó.');
    }
    if (!res.ok) return fail(`El render falló: ${res.error ?? ''}`);

    // 3b. AdFlow listens for booms that rumble like a phone vibrating (shared/rumble.ts). It only warns:
    // nothing is changed or rendered again on its own; the person decides.
    let rumbleNote: string | undefined;
    const rumble = await videoRumble(project, res.file);
    if (rumble?.length) {
      rumbleNote = `Retumbe grave en ${rumbleList(rumble)}`;
      log(`Se oye un retumbe grave (un golpe con graves profundos y cola larga) en ${rumbleList(rumble)}: quítalo antes de aprobar`, 'error');
    }

    // 3c. Ritmo del montaje (shared/montageRhythm.ts): how much of each scene stands still, with a
    // contact sheet. It only warns, like the rumble: the person may ask Claude to fix it from Render.
    const rhythm = await this.measureRhythm(id, project, res.file);
    if (rhythm?.warnings.length) log(`Ritmo del montaje: ${rhythm.warnings.join(' · ')}`, 'info');

    // 4. Master to −14 LUFS and leave the final MP4 in the episode folder.
    const final = path.join(e.dir, `${e.slug}.mp4`);
    let mastered = false;
    let saved = false;
    let note: string | undefined;
    await this.queue.add(id, 'render', 'render', 'Masterización', async (signal) => {
      log('Masteriza el audio a −14 LUFS');
      // Written apart and copied when it is whole: stopping halfway never leaves a cut video in the episode.
      const master = path.join(project, 'out', 'master.mp4');
      const m = await masterAudio(pb, project, res.file, master, signal);
      if (signal.aborted) return;
      mastered = m.ok;
      if (!m.ok) note = `Sin masterizar (${m.note})`;
      fs.copyFileSync(m.ok ? master : res.file, final);
      saved = true;
    });
    if (!saved) return fail('El video se renderizó, pero no se guardó: se detuvo, o el video anterior está abierto en otro programa. Ciérralo y vuelve a renderizar.');
    const durationS = await mediaDuration(project, final);
    const mb = (f: string) => Math.round((fs.statSync(f).size / 1048576) * 10) / 10;

    // 5. The 4:5 for the feeds (unless it was turned off in Preparación): same timeline, same audio.
    let feed: RenderReport['feed'] = null;
    let feedNote: string | undefined;
    if (this.get(id).feed45 !== false) {
      const r = await this.renderFeed(id, project, final, mode, (p) => brain(p), (t, k) => log(t, k));
      if (r.file) feed = { file: path.basename(r.file), sizeMB: mb(r.file) };
      feedNote = r.note;
    }

    const report: RenderReport = { at: now(), file: path.basename(final), durationS, sizeMB: mb(final), mastered, note: [note, rumbleNote].filter(Boolean).join(' · ') || undefined, feed, feedNote, rhythm };
    writeJson(this.renderReportFile(id), report);
    log(`Video final: ${report.file} · ${durationS?.toFixed(1) ?? '?'} s · ${report.sizeMB} MB${note ? ` · ${note}` : ''}`, 'result');
    if (feed) log(`Formato 4:5: ${feed.file} · ${feed.sizeMB} MB`, 'result');
    else if (feedNote) log(`Sin formato 4:5: ${feedNote}`, 'info');
    // Rendered with every line's take up to date: the «la locución de … cambió» notice is done with.
    const voiceUpToDate = !this.narration(id).some(needsTake);
    // The changes asked in the chat are in this video now.
    this.setStatus(id, 'render', 'review', { note: `Listo: ${report.file}${feed ? ' + 4:5' : ''}`, unrendered: undefined, upstream: (this.get(id).steps.render.upstream ?? []).filter((c) => !upstreamAtStart.includes(c)), ...(voiceUpToDate ? { outdated: undefined } : {}) });
  }

  /**
   * The 4:5: Claude adds the «Feed» composition if the project predates it (also on «Renderizar de
   * nuevo», so older episodes end up like the new ones), AdFlow renders it muted and puts the 9:16's
   * mastered sound on it. A failure never touches the 9:16.
   */
  private async renderFeed(
    id: string,
    project: string,
    final: string,
    mode: string,
    brain: (prompt: string) => Promise<unknown>,
    log: (text: string, kind?: ActivityEvent['kind']) => void,
  ): Promise<{ file?: string; note?: string }> {
    const e = this.get(id);
    let added = false;
    if (!hasFeedComposition(project)) {
      log('El proyecto se armó antes del formato 4:5: Claude lo agrega', 'info');
      const pb = activePlaybook(loadSettings());
      await brain(P.feedAddPrompt(path.join(path.dirname(resolveIn(pb, pb.masterPrompt)), 'plantilla-proyecto', 'src')));
      if (!hasFeedComposition(project)) return { note: 'no se pudo agregar la composición «Feed» al proyecto' };
      added = true;
    }
    let stopped = false;
    const render = async () => {
      stopped = true;
      let res: Awaited<ReturnType<typeof renderVideo>> = { ok: false, file: '', error: 'No se ejecutó el render.' };
      await this.queue.add(id, 'render', 'render', 'Render 4:5', async (signal) => {
        log('Renderiza el formato 4:5 (1080×1350)');
        res = await renderVideo(project, (pct) => log(`Render 4:5 ${pct} %`, 'info'), signal, clampRenders(loadSettings().concurrency.render), {
          composition: 'Feed',
          out: 'out/feed.mp4',
          muted: true,
        }).finally(() => (stopped = signal.aborted));
      });
      return res;
    };
    let res = await render();
    // A plain re-render never asks Claude for fixes, except for the 4:5 it has just added.
    if (!res.ok && !stopped && (mode !== 'rerender' || added)) {
      log('El render 4:5 falló. Claude está corrigiendo el error', 'info');
      await brain(P.renderFixPrompt(res.error ?? '', 'Feed'));
      res = await render();
    }
    if (!res.ok) return { note: `el render 4:5 falló (${(res.error ?? '').split('\n').pop()?.slice(0, 200) ?? ''})` };
    const out = path.join(e.dir, `${e.slug}-4x5.mp4`);
    let joined = false;
    await this.queue.add(id, 'render', 'render', 'Audio del 4:5', async (signal) => {
      const whole = path.join(project, 'out', 'feed-audio.mp4');
      if (!(await addAudio(project, res.file, final, whole, signal)) || signal.aborted) return;
      fs.copyFileSync(whole, out);
      joined = true;
    });
    return joined ? { file: out } : { note: 'no se pudo poner el audio al formato 4:5' };
  }

  /**
   * Measures the episode's track against the timeline (tempo, beats, drop) and asks Claude to put the
   * whole picture on its beat: the cuts and, inside each scene, camera moves, page-demo clicks and
   * zooms, pop-ins and 2D transitions. Only for a track not measured yet, so a re-render with the same
   * music does not ask again. Never blocks the render.
   */
  private async alignToMusic(id: string, project: string, brain: (prompt: string) => Promise<unknown>): Promise<void> {
    const e = this.get(id);
    const providerId = e.providers.music;
    if (providerId !== MUSIC_ELEVENLABS && providerId !== MUSIC_CLAUDE) return;
    const log = (t: string, kind: ActivityEvent['kind'] = 'tool') => this.activity(id, 'render', kind, t);
    const file = path.join(e.dir, 'musica', MUSIC_FILE[providerId]);
    const timesFile = path.join(project, MUSIC_TIMES_FILE);
    const times = parseMusicTimes(fs.existsSync(timesFile) ? fs.readFileSync(timesFile, 'utf8') : null);
    if (!fs.existsSync(file) || !times || analyzedAlready(file)) return;
    let report: Awaited<ReturnType<typeof analyzeMusic>> = null;
    await this.queue.add(id, 'render', 'render', 'Análisis de la música', async (signal) => {
      log('Analiza la música: tempo, golpes y drop contra los cortes del video');
      report = await analyzeMusic(project, file, times, providerId === MUSIC_ELEVENLABS ? buildMusicPlan(times).bpm : undefined, signal);
    });
    const r = report as Awaited<ReturnType<typeof analyzeMusic>>;
    if (!r) return log('No se pudo analizar la música; el video se renderiza igual.', 'info');
    log(describeAnalysis(r.analysis), 'info');
    for (const w of r.analysis.warnings) log(w, 'info');
    const toMove = cutsToAlign(r.analysis);
    log(
      `Claude pone el video al ritmo de la música: ${toMove.length ? `${toMove.length === 1 ? '1 corte' : `${toMove.length} cortes`} y ` : ''}los acercamientos, clics, apariciones y transiciones de cada escena (el logo y la escena final no se mueven)`,
      'info',
    );
    const before = musicAnchors(times).map((a) => a.t);
    await brain(P.musicAlignPrompt(describeAnalysis(r.analysis), beatsByScene(r.analysis, times), r.image ? path.relative(project, r.image).replace(/\\/g, '/') : null));
    // The anchors must not move (they decide the music): if Claude moved one, say so.
    const after = parseMusicTimes(fs.existsSync(timesFile) ? fs.readFileSync(timesFile, 'utf8') : null);
    const moved = after ? musicAnchors(after).some((a, i) => Math.abs(a.t - (before[i] ?? a.t)) > 0.02) : false;
    if (moved) log('Ojo: al ajustar los cortes se movió el logo, el drop o la escena final; la música ya no calza con ellos. Pídele a Claude que los deje como estaban.', 'error');
  }

  /** The Ritmo del montaje of a render, as the report keeps it. Null when it could not be measured; never throws. */
  private async measureRhythm(id: string, project: string, video: string): Promise<RenderReport['rhythm']> {
    const scenes = this.script(id).script?.escenas ?? [];
    const timesFile = path.join(project, MUSIC_TIMES_FILE);
    const times = parseMusicTimes(fs.existsSync(timesFile) ? fs.readFileSync(timesFile, 'utf8') : null);
    const spans = sceneSpans(scenes, times);
    if (!spans.length) return null;
    this.activity(id, 'render', 'tool', 'Mide el ritmo del montaje: cuánto se queda quieta cada escena');
    const r = await montageRhythm(project, video, spans).catch(() => null);
    if (!r) return null;
    const { report, sheet } = r;
    return {
      quietPct: Math.round(report.quiet * 100),
      holdS: Math.round(report.holdS * 10) / 10,
      holdScene: report.holdScene,
      warnings: report.warnings,
      ask: report.warnings.length ? P.rhythmFixMessage(report.warnings, sheet ? RHYTHM_SHEET : null) : null,
      sheetUrl: sheet ? fileUrl(sheet) : null,
    };
  }

  /** True when the assembled project does not match the music chosen in Preparación. */
  private musicMissing(e: EpisodeState, project: string, music: P.RenderMusic): boolean {
    const audioFile = path.join(project, 'src', 'audio.tsx');
    const audio = fs.existsSync(audioFile) ? fs.readFileSync(audioFile, 'utf8') : '';
    const playing = audioMusicFile(audio);
    const uses = (f: string) => playing === f;
    if (music.kind === 'none') return playing !== null;
    if (music.kind === 'elevenlabs') return !uses(MUSIC_FILE[MUSIC_ELEVENLABS]) || !fs.existsSync(path.join(project, MUSIC_TIMES_FILE));
    return !uses(MUSIC_FILE[MUSIC_CLAUDE]) || !fs.existsSync(path.join(e.dir, 'musica', 'componer.py'));
  }

  /** What the render prompt says about the music of this episode. */
  private async renderMusic(providerId: string): Promise<P.RenderMusic> {
    if (providerId === MUSIC_ELEVENLABS) return { kind: 'elevenlabs' };
    if (providerId !== MUSIC_CLAUDE) return { kind: 'none' };
    const r = await runCli('python', ['-c', 'import numpy'], { timeoutMs: 30_000, shell: false });
    return { kind: 'claude', numpy: r.code === 0 };
  }

  /**
   * Makes the episode's music after Claude assembled the video, and puts it in the Remotion project.
   * ElevenLabs Music follows the timeline Claude wrote (public/musica/tiempos.json); the same plan
   * reuses the track already made, so a re-render costs nothing. «Claude compone» runs the script
   * Claude wrote (../musica/componer.py), with one fix by Claude if it fails. Returns a problem, if any.
   */
  private async ensureMusic(id: string, project: string, fix: (error: string) => Promise<unknown>): Promise<string | null> {
    const e = this.get(id);
    const providerId = e.providers.music;
    if (providerId !== MUSIC_ELEVENLABS && providerId !== MUSIC_CLAUDE) return null;
    const log = (t: string, kind: ActivityEvent['kind'] = 'tool') => this.activity(id, 'render', kind, t);
    const dir = path.join(e.dir, 'musica');
    const file = path.join(dir, MUSIC_FILE[providerId]);
    const toProject = () => {
      const pub = path.join(project, 'public', 'musica');
      fs.mkdirSync(pub, { recursive: true });
      fs.copyFileSync(file, path.join(pub, path.basename(file)));
    };

    if (providerId === MUSIC_ELEVENLABS) {
      const blocked = providerBlock(providerId, keys());
      if (blocked) return blocked;
      const timesFile = path.join(project, MUSIC_TIMES_FILE);
      const times = parseMusicTimes(fs.existsSync(timesFile) ? fs.readFileSync(timesFile, 'utf8') : null);
      if (!times) return 'Claude no dejó los tiempos de la música (public/musica/tiempos.json). Pídele en el chat de Render final que los escriba y vuelve a renderizar.';
      const { plan, totalMs, bpm } = buildMusicPlan(times);
      const planFile = path.join(dir, 'plan.json');
      const previous = fs.existsSync(planFile) ? fs.readFileSync(planFile, 'utf8') : null;
      if (fs.existsSync(file) && previous !== null && previous === musicPlanKey(plan)) {
        log('Música: el montaje no cambió, se reutiliza la pista de ElevenLabs (sin créditos)', 'info');
        toProject();
        return null;
      }
      const credits = musicCredits(totalMs);
      const key = keys().elevenlabs;
      let problem: string | null = null;
      await this.queue.add(id, 'render', 'render', 'Música (ElevenLabs)', async (signal) => {
        log(`Genera la música con ElevenLabs Music: ${(totalMs / 1000).toFixed(1)} s a ${bpm} BPM en ${plan.chunks.length} secciones (${plan.chunks.map((s) => s.text.replace(/[[\]]/g, '')).join(' · ')}), ≈ ${credits} créditos`);
        const before = await elevenUsedCredits(key).catch(() => null);
        try {
          await elevenMusic(key, plan, file, signal);
        } catch (err) {
          problem = String((err as Error)?.message ?? err);
          return;
        }
        fs.writeFileSync(planFile, musicPlanKey(plan));
        const after = await elevenUsedCredits(key).catch(() => null);
        const real = before !== null && after !== null ? after - before : null;
        log(`Música lista: ${path.basename(file)}${real !== null ? ` · ElevenLabs registra ${real} créditos` : ''}`, 'result');
        this.update(id, (x) => x.costs.push({ at: now(), step: 'render', provider: MUSIC_ELEVENLABS, label: `Música · ${real ?? credits} créditos`, credits: real ?? credits, estimated: real === null }));
      });
      if (problem) return problem;
      toProject();
      return null;
    }

    // «Claude» (it composes the music): the script Claude wrote while assembling.
    const script = path.join(dir, 'componer.py');
    if (!fs.existsSync(script)) return 'Claude no escribió la música (../musica/componer.py). Pídele en el chat de Render final que la componga y vuelve a renderizar.';
    const compose = async () => {
      let r: { code: number | null; stdout: string; stderr: string } = { code: -1, stdout: '', stderr: '' };
      await this.queue.add(id, 'render', 'render', 'Música (Claude)', async (signal) => {
        log('Genera la música que compuso Claude (python musica/componer.py)');
        fs.rmSync(file, { force: true });
        r = await runCli('python', [script], { cwd: project, timeoutMs: 10 * 60_000, shell: false, signal });
      });
      return r.code === 0 && fs.existsSync(file) ? null : (r.stderr || r.stdout || 'El script no escribió musica/musica.wav.').trim().split(/\r?\n/).slice(-20).join('\n');
    };
    let error = await compose();
    if (error) {
      log('La música falló. Claude está corrigiendo el script', 'info');
      await fix(error);
      error = await compose();
    }
    if (error) return `La música de Claude falló: ${error.split(/\r?\n/).pop()}`;
    log(`Música lista: musica/${path.basename(file)}`, 'result');
    toProject();
    return null;
  }

  // ── Voice ─────────────────────────────────────────────────────────────────────────────────

  narration(id: string): NarrationLine[] {
    const e = this.get(id);
    const script = this.script(id).script;
    const scenes = script?.escenas ?? [];
    const talking = this.talking(id);
    const takes = this.readTakes(id);
    const lines: NarrationLine[] = [];
    let n = 0;
    const add = (lineId: string, sceneId: string, l: Pick<NarrationLine, 'who' | 'tone' | 'text' | 'character' | 'gender'>) => {
      const file = ['wav', 'mp3'].map((ext) => path.join(e.dir, 'voces', `${lineId}.${ext}`)).find((f) => fs.existsSync(f));
      // A take is compared with what the voice was given: a take of «punto a i» (before the voice spelled
      // the brand «ei ai») is out of date even though the playbook's text did not change.
      const stale = isStale(spoken(l.text), !!file, takes[lineId]);
      lines.push({
        id: lineId,
        sceneId,
        ...l,
        file,
        url: file ? fileUrl(file) : undefined,
        takenAt: file ? fs.statSync(file).mtime.toISOString() : undefined,
        ...(stale ? { stale, recordedText: takes[lineId] } : {}),
      });
    };
    const closing = episodeConfig(activePlaybook(loadSettings(), e), e).closingLine;
    for (const s of scenes) {
      const kind = sceneKind(s.tipo);
      if (kind === 'logo') continue;
      // The end scene says the playbook's fixed closing line, in the narrator's voice (take «cierre»).
      const l = kind === 'final' ? (closing ? { who: 'Narrador', tone: '', text: e.voice?.provider === 'elevenlabs' ? closing : plainText(closing) } : sceneNarration(s)) : sceneNarration(s);
      if (l && /narrador/i.test(l.who)) add(kind === 'final' ? 'cierre' : `n${String(++n).padStart(2, '0')}`, s.id, l);
      // A character's take is named after its scene, so the narrator's numbers never shift.
      const c = characterLine(s, talking, script?.bloque_personajes);
      if (c) add(`p-${s.id.replace(/[^\w-]/g, '')}`, s.id, { ...c, tone: '', character: true });
    }
    return lines;
  }

  /**
   * The narrator lines, for the Voz panel. Also drops Voz's «la locución de … cambió» notice once no line
   * is missing or stale (the changed line was already made again), so it does not stay until approval.
   */
  narrationForPanel(id: string): NarrationLine[] {
    const lines = this.narration(id);
    if (this.get(id).steps.voice.outdated && !lines.some(needsTake)) this.update(id, (e) => void (e.steps.voice.outdated = undefined));
    return lines;
  }

  /** What each take says (`voces/textos.json`), to notice when the script changed after it. */
  private readTakes(id: string): TakeRecord {
    const f = path.join(this.get(id).dir, 'voces', TAKES_FILE);
    return parseTakes(fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null);
  }

  /** Records the text a new take says. */
  private recordTake(id: string, lineId: string, text: string): void {
    const dir = path.join(this.get(id).dir, 'voces');
    fs.mkdirSync(dir, { recursive: true });
    const takes = { ...this.readTakes(id), [lineId]: text };
    fs.writeFileSync(path.join(dir, TAKES_FILE), `${JSON.stringify(takes, null, 2)}\n`);
    // Lets the Voz panel show each take as it lands, not only when the whole run ends.
    this.ev.episode(this.get(id));
  }

  async previewVoice(id: string, text: string): Promise<{ url?: string; error?: string }> {
    const e = this.get(id);
    if (!e.voice) return { error: 'Elige una voz para continuar.' };
    const blocked = providerBlock(e.voice.provider, keys());
    if (blocked) return { error: blocked };
    if (e.voice.provider === 'heygen-voice') {
      // One line with HeyGen (one call, never repeated).
      const r = await heygenSpeech({ dir: e.dir, outDir: path.join(e.dir, '.adflow', 'preview'), voiceId: e.voice.voiceId, lines: [{ id: `muestra-${Date.now()}`, text: spoken(text) }], creditLimit: heygenLineCredits(text) });
      const file = Object.values(r.files)[0];
      return file ? { url: fileUrl(file) } : { error: Object.values(r.errors)[0] ?? r.error ?? 'HeyGen no devolvió audio.' };
    }
    const out = path.join(e.dir, '.adflow', 'preview', `muestra-${Date.now()}.wav`);
    const res = await synthesize(e.voice.provider, e.voice.voiceId, spoken(text), out, keys());
    return res.ok ? { url: fileUrl(res.file) } : { error: res.error };
  }

  /**
   * «Escuchar la narración» (Guion): every narrator line said by a free Edge TTS voice, only as a test.
   * The audio goes to .adflow/preview/narracion/ (never voces/), so it is never taken as a real take nor
   * reaches the video, and it is cached by voice and text: after a script change only the changed lines
   * are made again. It never uses a paid provider.
   */
  async previewNarration(id: string, voiceId: string): Promise<{ lines: PreviewLine[]; error?: string; missingEdge?: boolean }> {
    if (!isPreviewVoice(voiceId)) return { lines: [], error: 'Voz de prueba no válida.' };
    const e = this.get(id);
    const dir = path.join(e.dir, '.adflow', 'preview', 'narracion');
    const sha1 = (s: string) => createHash('sha1').update(s).digest('hex');
    const script = this.narration(id);
    const lines = script.map((l): PreviewLine => ({ sceneId: l.sceneId, text: l.text }));
    const voices = script.map((l) => (l.character ? characterPreviewVoice(voiceId, l.gender) : voiceId));
    if (!lines.length) return { lines, error: 'El guion no tiene frases del narrador.' };
    // Edge TTS (or Python) missing: say so once, with the way to install it, instead of failing per line.
    const notInstalled = (reason = '') => /No module named edge_tts|not recognized|no se reconoce|ENOENT/i.test(reason);
    let missingEdge = false;
    let next = 0;
    const worker = async () => {
      while (next < lines.length && !missingEdge) {
        const voice = voices[next];
        const line = lines[next++];
        const out = path.join(dir, previewFileName(voice, line.text, sha1));
        if (!fs.existsSync(out)) {
          const res = await synthesize('edge-tts', voice, spoken(line.text), out);
          if (!res.ok) {
            line.error = res.error;
            if (notInstalled(res.error)) missingEdge = true;
            continue;
          }
        }
        line.url = fileUrl(out);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (missingEdge) return { lines, missingEdge, error: 'Edge TTS no está instalado en esta PC. Instálalo una vez desde Ajustes → Diagnóstico.' };
    const failed = lines.filter((l) => !l.url);
    if (failed.length < lines.length) return { lines };
    return { lines, error: failed[0]?.error?.split(/\r?\n/).pop()?.slice(0, 300) || 'Edge TTS no devolvió audio.' };
  }

  /** The voice of each line: the narrator's, or the character's own (picked here the first time and saved). */
  private async lineVoices(id: string, lines: NarrationLine[]): Promise<(l: NarrationLine) => string> {
    const e = this.get(id);
    const narrator = e.voice!;
    const people = [...new Map(this.narration(id).filter((l) => l.character).map((l) => [l.who, { who: l.who, gender: l.gender }])).values()];
    if (!lines.some((l) => l.character)) return () => narrator.voiceId;
    const voices = await listVoices(narrator.provider, keys(), { dataDir: getDataDir() }).catch((err) => {
      this.activity(id, 'voice', 'error', `No se pudo leer la lista de voces para los personajes: ${String((err as Error)?.message ?? err)}`);
      return [];
    });
    const cast = castVoices(people, voices, narrator, e.cast);
    // The narrator's voice as a last resort is not a choice: next time it looks for one again.
    this.update(id, (x) => void (x.cast = Object.fromEntries(Object.entries(cast).filter(([, v]) => v.voiceId !== narrator.voiceId))));
    this.activity(id, 'voice', 'info', `Voces de los personajes: ${people.map((p) => `${p.who} → ${cast[p.who].voiceName}`).join(' · ')}`);
    return (l) => (l.character ? cast[l.who].voiceId : narrator.voiceId);
  }

  /** New takes on a video already rendered: the next render brings them in (a character's, with Claude; the narrator's, by itself). */
  private noteCharacterTakes(id: string, lines: NarrationLine[]): void {
    const done = new Set(this.narration(id).filter((l) => !needsTake(l)).map((l) => l.id));
    for (const l of lines) if (l.character && done.has(l.id)) this.noteForRender(id, `Voz de ${l.who} en ${l.sceneId}: «${l.text}»`);
    if (lines.some((l) => !l.character && done.has(l.id)) && this.renderReport(id) && this.hasProject(id))
      this.update(id, (e) => {
        const r = e.steps.render;
        e.steps.render = { ...r, outdated: r.outdated ?? 'La voz del narrador es nueva: pulsa «Renderizar con los cambios» y vuelve a aprobar.', status: r.status === 'approved' ? 'review' : r.status };
      });
  }

  /** The narration with HeyGen (its MCP or the API key, as set in Ajustes): one call per line, credits measured. */
  private async generateHeygenVoices(id: string, lineIds?: string[]): Promise<void> {
    const e = this.get(id);
    const lines = this.narration(id).filter((l) => !lineIds?.length || lineIds.includes(l.id));
    if (!lines.length) return;
    this.setStatus(id, 'voice', 'working', { error: undefined });
    const voiceOf = await this.lineVoices(id, lines);
    let failed = 0;
    await this.queue.add(id, 'voice', 'voice', `Voces HeyGen (${lines.length})`, async (signal) => {
      this.activity(id, 'voice', 'tool', `Generando ${lines.length} frase(s) con HeyGen (una solicitud por frase)`);
      const r = await heygenSpeech({
        dir: e.dir,
        outDir: path.join(e.dir, 'voces', '.heygen'),
        voiceId: e.voice!.voiceId,
        lines: lines.map((l) => ({ id: l.id, text: spoken(l.text), voiceId: voiceOf(l) })),
        creditLimit: Infinity,
        signal,
        onEvent: (b) => this.activity(id, 'voice', b.kind, b.text),
        usageFor: { episodeId: id, step: 'voice', label: 'Claude · voz (HeyGen)' },
      });
      if (r.error) this.activity(id, 'voice', 'error', r.error);
      for (const l of lines) {
        const file = r.files[l.id];
        if (file) {
          // A new take replaces the old one in either format.
          for (const ext of ['wav', 'mp3']) fs.rmSync(path.join(e.dir, 'voces', `${l.id}.${ext}`), { force: true });
          fs.renameSync(file, path.join(e.dir, 'voces', `${l.id}.mp3`));
          this.recordTake(id, l.id, spoken(l.text));
        } else {
          failed++;
          this.activity(id, 'voice', 'error', `${l.id}: ${r.errors[l.id] ?? 'sin audio'}`);
        }
      }
      const spent = r.creditsBefore != null && r.creditsAfter != null ? r.creditsBefore - r.creditsAfter : null;
      const amount = spent !== null ? Number(spent.toFixed(4)) : null;
      // The only way to know HeyGen's balance without a Claude run: kept for the Uso view.
      if (r.creditsAfter != null && !r.apiUnit) writeJson(path.join(getDataDir(), 'heygen-saldo.json'), { remaining: r.creditsAfter, at: now() });
      this.activity(
        id,
        'voice',
        'result',
        `HeyGen: ${lines.length - failed} de ${lines.length} frases${spent !== null ? ` · ${r.apiUnit ? `saldo de la API en ${r.apiUnit}` : 'créditos premium'} ${r.creditsBefore} → ${r.creditsAfter} (gastó ${amount})` : ''}.`,
      );
      this.update(id, (x) => x.costs.push({ at: now(), step: 'voice', provider: 'heygen-voice', label: r.apiUnit ? `Voz del narrador (HeyGen con clave de API)${spent !== null ? ` · ${r.apiUnit} ${amount}` : ''}` : `Voz del narrador (HeyGen)${spent !== null ? ` · ${spent} créditos premium` : ''}`, credits: r.apiUnit ? undefined : (spent ?? undefined) }));
    });
    this.noteCharacterTakes(id, lines);
    const missing = this.narration(id).filter(needsTake).length;
    this.setStatus(id, 'voice', missing ? 'error' : 'review', missing ? { error: `${missing} frase(s) sin audio o con el texto cambiado` } : { outdated: undefined });
  }

  private async generateVoices(id: string, lineIds?: string[]): Promise<void> {
    const e = this.get(id);
    if (!e.voice) {
      this.setStatus(id, 'voice', 'error', { error: 'Elige una voz para continuar.' });
      return;
    }
    const blocked = providerBlock(e.voice.provider, keys());
    if (blocked) {
      this.setStatus(id, 'voice', 'error', { error: blocked });
      return;
    }
    if (e.voice.provider === 'heygen-voice') return this.generateHeygenVoices(id, lineIds);
    const lines = this.narration(id).filter((l) => !lineIds?.length || lineIds.includes(l.id));
    // ElevenLabs charges per character: the run never passes the episode's credit limit. Each line is
    // checked before it is sent; the first one that would pass the limit stops the run (it and the
    // ones after keep their previous take).
    // The plan is made before anything is sent (in line order), so lines generated in parallel
    // can never pass the limit. A failed call may still be charged: every sent line counts.
    const paid = e.voice.provider === 'elevenlabs';
    const limit = e.voiceUnlimited ? Infinity : (e.voiceCreditLimit ?? DEFAULT_VOICE_CREDIT_LIMIT);
    const plan = paid ? planVoiceRun(lines.map((l) => l.text), limit) : { total: 0, allowed: 0, fits: lines.length };
    const toSend = lines.slice(0, plan.fits);
    const stoppedAt: string | null = plan.fits < lines.length ? lines[plan.fits].id : null;
    this.setStatus(id, 'voice', 'working', { error: undefined });
    const voiceOf = await this.lineVoices(id, toSend);
    const key = keys().elevenlabs;
    const before = paid && key ? await elevenUsedCredits(key).catch(() => null) : null;
    if (paid) {
      this.activity(id, 'voice', 'info', `${Number.isFinite(limit) ? `Límite de esta ejecución: ${limit.toLocaleString('es-PE')} créditos` : 'Sin límite de créditos'} (estimado de todas las frases: ${plan.total.toLocaleString('es-PE')}).`);
      if (stoppedAt) {
        const cost = lineCredits(lines[plan.fits].text);
        this.activity(id, 'voice', 'error', `Se detuvo en ${stoppedAt}: costaría ${cost} créditos y superaría el límite (${plan.allowed + cost} de ${limit}).`);
      }
    }
    // One queue job per line: the episode's voice limit decides how many go at the same time.
    let spent = 0;
    await Promise.all(
      toSend.map((l) =>
        this.queue.add(id, 'voice', 'voice', `Voz ${l.id}`, async (signal) => {
          if (signal.aborted) return;
          this.activity(id, 'voice', 'tool', `Genera ${l.id}${paid ? ` · ${lineCredits(l.text)} créditos` : ''}`);
          if (paid) spent += lineCredits(l.text);
          const res = await synthesize(e.voice!.provider, voiceOf(l), spoken(l.text), path.join(e.dir, 'voces', '.nuevo', `${l.id}.wav`), keys());
          if (res.ok) {
            // Only a take that exists replaces the old one, in either format.
            for (const ext of ['wav', 'mp3']) fs.rmSync(path.join(e.dir, 'voces', `${l.id}.${ext}`), { force: true });
            fs.renameSync(res.file, path.join(e.dir, 'voces', `${l.id}${path.extname(res.file)}`));
            this.recordTake(id, l.id, spoken(l.text));
          } else this.activity(id, 'voice', 'error', `${l.id}: ${res.error}`);
        }),
      ),
    );
    if (paid && spent) {
      const after = key && before !== null ? await elevenUsedCredits(key).catch(() => null) : null;
      const real = before !== null && after !== null ? after - before : null;
      this.activity(id, 'voice', 'result', `Consumido en esta ejecución: ≈ ${spent.toLocaleString('es-PE')} créditos${real !== null ? ` (ElevenLabs registra ${real.toLocaleString('es-PE')})` : ''} de un límite de ${limit.toLocaleString('es-PE')}.`);
      this.update(id, (x) => x.costs.push({ at: now(), step: 'voice', provider: 'elevenlabs', label: `Voz del narrador · ${real ?? spent} créditos`, credits: real ?? spent, estimated: real === null }));
    }
    this.noteCharacterTakes(id, lines);
    const missing = this.narration(id).filter(needsTake).length;
    if (stoppedAt) {
      this.setStatus(id, 'voice', 'error', { error: `Límite de ${limit.toLocaleString('es-PE')} créditos: se detuvo en ${stoppedAt}. Aumenta el límite y vuelve a generar para completar.` });
      return;
    }
    // Nothing missing: the «la locución de … cambió» notice is done with.
    this.setStatus(id, 'voice', missing ? 'error' : 'review', missing ? { error: `${missing} frase(s) sin audio o con el texto cambiado` } : { outdated: undefined });
  }
}

/** The voice lines that stop an approval or a render, in a sentence. */
function voiceProblem(lines: NarrationLine[]): string {
  const changed = lines.filter((l) => l.stale).map((l) => l.id);
  const missing = lines.filter((l) => !l.file).map((l) => l.id);
  return [
    changed.length && `El texto cambió en el guion: ${changed.join(', ')}. Vuelve a generar su audio.`,
    missing.length && `Sin audio: ${missing.join(', ')}.`,
  ]
    .filter(Boolean)
    .join(' ');
}
