// Electron main process: window, local file protocol and the IPC handlers behind window.adflow.
import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeImage, net, powerSaveBlocker, protocol, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import type { AdflowApi, NewEpisodeInput } from '@shared/api';
import type { Brand, BrandImage } from '@shared/brand';
import { checkScript, formatList } from '@shared/playbookConfig';
import { installTool, runDiagnostics } from './diagnostics';
import { projectEntries, writeZip } from './exportProject';
import { fileUrl, Pipeline } from './pipeline';
import { mcpSetup, mcpState, runMcp, setMcp } from './mcp';
import { COVER_FORMATS, coversToSend, panelHasCover, type CoverVariant } from '@shared/covers';
import { videosInPanel, type DeliveryProgress } from '@shared/finalVideo';
import { allTexts, composeCaptions } from '@shared/adCopy';
import { clearMonitor, errorDetail, monitor, monitorFile, onMonitor, readMonitor } from './monitor';
import type { MonitorEntry } from '@shared/monitor';
import { episodeConfig, loadConfig, playbookOutline } from './playbook';
import { businessTypes, createEpisode, sourceInfos, suggestEpisode } from './sources';
import { brandView, refreshOwnPlaybook, saveBrand, setBrandImage } from './ownPlaybook';
import { cachedTeam, checkTeamConnection, deliverEpisode, fetchTeamEpisode, fetchTeamIdentity, fetchTeamUser, listCovers, listFinalVideos, TEAM_TOKEN_SECRET, uploadCovers, uploadFinalVideo } from './sources/teamAdmin';
import { codexUsage, refreshCodexUsage } from './brain/codexLimits';
import { PROVIDERS, SECRET_LABELS, estimate } from './providers/registry';
import { heygenKey, heygenPrefixes, heygenVoicesAt } from './providers/heygen';
import { apiBalance } from './providers/heygenApi';
import { listVoices, voiceById, voiceSample } from './providers/voices';
import { elevenSubscription } from './providers/elevenlabs';
import { cachedMcpBalances, mcpServers, readMcpBalances } from './providers/mcpUsage';
import { getSecrets, secretStatus, setSecret } from './secrets';
import { GROQ_SECRET, transcribe } from './providers/groq';
import { activePlaybook, getDataDir, initStore, loadSettings, saveSettings } from './store';
import { syncTeamPlaybook, teamPlaybookStatus } from './teamPlaybook';
import { checkForUpdates, downloadUpdate, restartToUpdate, setAutoUpdate, startAutoUpdates, updateState } from './updater';
import { claudeUsage, initClaudeLimits, limitsFetched, needsReading, setRefreshing, showAccount, signedInAccount } from './brain/claudeLimits';
import { probeClaudeLimits } from './brain/claudeCli';
import { fetchClaudeUsage } from './brain/claudeUsageApi';
// Where updates are published (electron-builder's publish config), to link to its releases page.
import { build as pkgBuild } from '../../package.json';

protocol.registerSchemesAsPrivileged([
  { scheme: 'adflow', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

const MIME: Record<string, string> = {
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};

/**
 * A local file with Range support: net.fetch(file://) ignores the Range header and always answers 200,
 * and without 206 answers Chromium cannot seek in a <video> or <audio> (the timeline does nothing).
 */
function serveFile(file: string, range: string | null): Response {
  let size: number;
  try {
    const st = fs.statSync(file);
    if (!st.isFile()) return new Response('Not found', { status: 404 });
    size = st.size;
  } catch {
    return new Response('Not found', { status: 404 });
  }
  const type = MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
  const body = (start: number, end: number) => Readable.toWeb(fs.createReadStream(file, { start, end })) as ReadableStream;
  const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
  if (!m || (!m[1] && !m[2])) {
    return new Response(size ? body(0, size - 1) : null, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' } });
  }
  let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  return new Response(body(start, end), {
    status: 206,
    headers: { 'Content-Type': type, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes' },
  });
}

let win: BrowserWindow | null = null;
let pipeline: Pipeline;
/**
 * Windows must not sleep while AdFlow works (a render, a generation or an upload cut in half is lost): the
 * computer stays awake while the queue has jobs, an automático run is going or something is being sent to
 * the panel. The screen can still turn off. Idle, Windows sleeps as usual.
 */
const awake = { queue: false, auto: new Set<string>(), uploads: 0 };
let blocker: number | null = null;
let release: NodeJS.Timeout | null = null;
/** The queue empties for a moment between one job and the next: it is let go only after a minute idle. */
const RELEASE_AFTER_MS = 60_000;
function keepAwake(now = false) {
  const busy = awake.queue || awake.auto.size > 0 || awake.uploads > 0;
  if (busy) {
    if (release) clearTimeout(release);
    release = null;
  }
  if (busy && blocker === null) {
    blocker = powerSaveBlocker.start('prevent-app-suspension');
    monitor({ level: 'info', area: 'proceso', message: 'Trabajando: Windows no suspenderá el equipo hasta que termine.' });
  } else if (!busy && blocker !== null && !now) {
    release ??= setTimeout(() => {
      release = null;
      keepAwake(true);
    }, RELEASE_AFTER_MS);
  } else if (!busy && blocker !== null) {
    powerSaveBlocker.stop(blocker);
    blocker = null;
    monitor({ level: 'info', area: 'proceso', message: 'Sin trabajo en curso: Windows puede suspender el equipo otra vez.' });
  }
}
/** Runs `fn` with the computer kept awake. */
async function awakeWhile<T>(fn: () => Promise<T>): Promise<T> {
  awake.uploads++;
  keepAwake();
  try {
    return await fn();
  } finally {
    awake.uploads--;
    keepAwake();
  }
}

/** Modo automático's upload to the panel (set by registerIpc, where the uploads live). */
let autoUpload: (id: string, variant: CoverVariant) => Promise<void> = async () => {};

const broadcast = (channel: string, payload: unknown) => {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(`adflow:event:${channel}`, payload);
};

function createWindow() {
  win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#07080c',
    title: 'AdFlow',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#07080c', symbolColor: '#a1a1aa', height: 40 },
    show: false,
    // Installed copies take the icon of AdFlow.exe; development runs (electron.exe) need it set.
    icon: app.isPackaged ? undefined : path.join(__dirname, '../../build/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: false,
    },
  });
  win.once('ready-to-show', () => win?.show());
  const devUrl = process.env.ADFLOW_DEV_URL;
  const query = process.env.ADFLOW_ROUTE ? `#${process.env.ADFLOW_ROUTE}` : '';
  if (devUrl) void win.loadURL(devUrl + query);
  else void win.loadFile(path.join(__dirname, '../renderer/index.html'), { hash: process.env.ADFLOW_ROUTE });

  // Screenshot mode for automated checks: ADFLOW_SNAPSHOT=<png> captures the window and quits.
  const snap = process.env.ADFLOW_SNAPSHOT;
  if (snap || devUrl) {
    // Renderer errors go to the terminal in development and screenshot runs.
    win.webContents.on('console-message', (e) => {
      const { level, message } = e as unknown as { level: string; message: string };
      if (level === 'error' || level === 'warning') console.log(`[renderer ${level}] ${message}`);
    });
  }
  if (snap) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        // ADFLOW_SNAPSHOT_SCROLL=<px> scrolls the main area first, to check what is below the fold.
        const scroll = Number(process.env.ADFLOW_SNAPSHOT_SCROLL ?? 0);
        if (scroll) {
          await win!.webContents.executeJavaScript(`document.querySelector('main')?.scrollTo(0, ${scroll})`);
          await new Promise((r) => setTimeout(r, 400));
        }
        const img = await win!.webContents.capturePage();
        fs.writeFileSync(snap, img.toPNG());
        app.quit();
      }, Number(process.env.ADFLOW_SNAPSHOT_DELAY ?? 2500));
    });
  }
}

/** The episode an IPC call is about (its first argument is the id), for the log. */
function episodeOf(args: unknown[]): { episodeId?: string; episodeTitle?: string } {
  if (typeof args[0] !== 'string') return {};
  try {
    return { episodeId: args[0], episodeTitle: pipeline.get(args[0]).title };
  } catch {
    return {};
  }
}

/** Calls that only read: their failures are logged as warnings (the screen shows them already). */
const READS = /^(episode|episodes|deletedEpisodes|library|activity|queue|script|images|clips|clipCandidates|narration|voices|voicesAt|voiceById|voiceSample|adCopy|finalVideo|feedVideo|hasProject|renderReport|coversView|finalVideoUploads|claudeUsage|codexUsage|providerUsage|mcpBalances|teamIdentity|teamUser|playbookStatus|monitor\w*)$/;

function handle<K extends keyof AdflowApi>(name: K, fn: (...args: any[]) => unknown) {
  ipcMain.handle(`adflow:${name}`, async (_e, ...args) => {
    try {
      return await fn(...args);
    } catch (err) {
      // Every failed call lands in Monitoreo with what was asked, then the screen gets the error as before.
      monitor({
        level: READS.test(name) ? 'warn' : 'error',
        area: 'ipc',
        message: `${name}: ${String((err as Error)?.message ?? err)}`,
        ...episodeOf(args),
        detail: `Argumentos: ${JSON.stringify(args).slice(0, 600)}\n${errorDetail(err)}`,
      });
      throw err;
    }
  });
}

function registerIpc() {
  handle('getSettings', () => loadSettings());
  handle('saveSettings', (s) => {
    const saved = saveSettings(s);
    pipeline.queue.setLimits(saved.concurrency);
    setAutoUpdate(saved.autoUpdate);
    return saved;
  });
  handle('setSecret', (name: string, value: string) => {
    setSecret(name, value);
    return secretStatus();
  });
  handle('secretStatus', () => secretStatus());
  handle('secretLabels', () => SECRET_LABELS);
  handle('transcribe', (audio: Uint8Array, mimeType: string) => transcribe(getSecrets()[GROQ_SECRET] ?? '', audio, mimeType));
  handle('providers', () => PROVIDERS);
  handle('estimate', (id: string, units: number, model?: string) => estimate(id, units, model));
  handle('diagnostics', () => runDiagnostics(loadSettings()));
  handle('installTool', (id: string) => installTool(id));
  handle('playbookOutline', () => playbookOutline(activePlaybook(loadSettings())));
  handle('playbookFormats', () => formatList(loadConfig(activePlaybook(loadSettings())).config));
  handle('playbookConfigOrigin', () => { const c = loadConfig(activePlaybook(loadSettings())); return { origin: c.origin, error: c.error }; });
  handle('episodeSources', () => sourceInfos());
  handle('teamConnect', async (url: string, newToken?: string) => {
    const s = loadSettings();
    // A new token may be another person's: the previous name is forgotten until the panel confirms it.
    saveSettings({ ...s, team: { ...s.team, url: url.trim(), ...(newToken && { userName: undefined }) } });
    if (newToken) setSecret(TEAM_TOKEN_SECRET, newToken.trim());
    try {
      const me = await checkTeamConnection();
      const after = loadSettings();
      saveSettings({ ...after, team: { ...after.team, userName: me.name }, episodeSource: 'produccion-redes' });
      void syncTeamPlaybook();
      return me;
    } finally {
      broadcast('teamConnection', null);
    }
  });
  // One's own playbook: the brand over AdFlow's base.
  handle('brand', () => brandView());
  handle('saveBrand', (brand: Brand) => {
    const first = !brandView().brand;
    saveBrand(brand);
    if (first) saveSettings({ ...loadSettings(), episodeSource: 'local' });
    return brandView();
  });
  handle('useOwnPlaybook', (own: boolean) => {
    saveSettings({ ...loadSettings(), episodeSource: own ? 'local' : 'produccion-redes' });
    return brandView();
  });
  handle('brandImage', async (kind: BrandImage, remove?: boolean) => {
    if (remove) setBrandImage(kind, null);
    else {
      const r = await dialog.showOpenDialog(win!, { title: kind === 'logo' ? 'Elige el logo' : 'Elige la imagen de la mascota', properties: ['openFile'], filters: [{ name: 'Imagen PNG o JPG', extensions: ['png', 'jpg', 'jpeg'] }] });
      if (!r.canceled) {
        const img = nativeImage.createFromPath(r.filePaths[0]);
        if (img.isEmpty()) throw new Error('No se pudo leer esa imagen: usa un PNG o un JPG.');
        setBrandImage(kind, (img.getSize().width > 1600 ? img.resize({ width: 1600, quality: 'best' }) : img).toPNG());
      }
    }
    return brandView();
  });
  handle('playbookStatus', () => teamPlaybookStatus());
  handle('playbookSync', () => syncTeamPlaybook());
  handle('storagePath', () => activePlaybook(loadSettings()).episodesRoot);
  handle('adCopy', (id: string) => pipeline.adCopy(id));
  handle('finalVideo', (id: string) => pipeline.finalVideo(id));
  handle('feedVideo', (id: string) => pipeline.feedVideo(id));
  handle('hasProject', (id: string) => pipeline.hasProject(id));
  handle('cropFeed', (id: string) => pipeline.cropFeed(id));
  // «Enviar al panel» del video final: only episodes of Producción de redes have somewhere to go.
  const teamEpisode = (id: string) => {
    const e = pipeline.get(id);
    return e.source?.id === 'produccion-redes' ? e.source.episodeId : null;
  };
  handle('finalVideoUploads', async (id: string) => {
    const remote = teamEpisode(id);
    if (!remote) return { team: false, storage: false, videos: [] };
    try {
      const r = await listFinalVideos(remote);
      return { team: true, storage: r.storage, videos: r.videos };
    } catch (err) {
      return { team: true, storage: false, videos: [], error: String((err as Error).message ?? err) };
    }
  });
  /** Episodes with something on its way to the panel: they are not deleted meanwhile. */
  const sending: string[] = [];
  async function whileSending<T>(id: string, fn: () => Promise<T>): Promise<T> {
    sending.push(id);
    try {
      return await awakeWhile(fn);
    } finally {
      sending.splice(sending.indexOf(id), 1);
    }
  }
  handle('deleteEpisode', (id: string) => {
    if (sending.includes(id)) throw new Error('Se está enviando al panel: espera a que termine y vuelve a eliminarlo.');
    return pipeline.deleteEpisode(id);
  });
  handle('deletedEpisodes', () => pipeline.deletedEpisodes());
  autoUpload = (id, variant) => whileSending(id, () => sendAll(id, variant));
  const progress = (episodeId: string, part: DeliveryProgress['part'], state: DeliveryProgress['state'], pct?: number) =>
    broadcast('delivery', { episodeId, part, state, pct } satisfies DeliveryProgress);
  // What the panel does not have as it is now, in one go: the video, the texts and the miniaturas. It looks at what the
  // panel really has, never at what AdFlow remembers, and stops with the reason when a part does not arrive.
  async function sendAll(id: string, preferred?: CoverVariant) {
    const remote = teamEpisode(id);
    if (!remote) throw new Error('Este episodio no es de Producción de redes: no hay panel al que enviar.');
    checkDelivery(id);
    progress(id, 'video', 'working');
    // The panel publishes the feeds in 4:5. Turned off in Preparación (or it failed): cut from the 9:16, free.
    await pipeline.ensureFeed(id);
    const video = pipeline.finalVideo(id)!;
    const feed = pipeline.feedVideo(id)!;
    if (!videosInPanel([video, feed], (await listFinalVideos(remote)).videos)) await uploadVideo(id);
    progress(id, 'video', 'done');
    progress(id, 'texts', 'working');
    await pipeline.act(id, { step: 'publish', type: 'sendCaption' });
    const c = pipeline.get(id).caption;
    if (!c?.sentAt) throw new Error(`Los textos no llegaron al panel: ${c?.error ?? c?.pending ?? 'no hay conexión. Vuelve a intentarlo.'}`);
    progress(id, 'texts', 'done');
    progress(id, 'covers', 'working');
    const { covers } = await listCovers(remote);
    pipeline.reconcileCovers(id, covers);
    for (const i of coversToSend(pipeline.coverItems(id), preferred ?? pipeline.get(id).covers?.current, !panelHasCover(covers))) await uploadCover(id, i.variant);
    progress(id, 'covers', 'done');
    monitor({ level: 'info', area: 'panel', step: 'publish', message: 'Video, textos y miniaturas en el panel.', ...episodeOf([id]) });
  }
  /** What has to exist on this computer to deliver, before anything is sent. */
  function checkDelivery(id: string) {
    const e = pipeline.get(id);
    if (e.steps.publish.status === 'working' || e.covers?.status === 'working') throw new Error('Claude todavía está preparando los textos o las miniaturas: espera a que termine.');
    const missing = [
      !pipeline.finalVideo(id) && 'el video final',
      !allTexts(composeCaptions(pipeline.adCopy(id) ?? '')) && 'el texto de alguna red',
      !pipeline.coverItems(id).some((i) => i.complete) && 'una miniatura en 9:16 y 4:5',
    ].filter(Boolean);
    if (missing.length) throw new Error(`Falta ${missing.join(', ')}.`);
  }
  async function uploadVideo(id: string) {
    const remote = teamEpisode(id);
    if (!remote) throw new Error('Este episodio no es de Producción de redes: no hay dónde subir el video final.');
    const video = pipeline.finalVideo(id);
    if (!video) throw new Error('Aún no hay video final (.mp4) en la carpeta del episodio.');
    const dir = pipeline.get(id).dir;
    const feed = pipeline.feedVideo(id);
    if (!feed) throw new Error('Falta el video 4:5 (feed).');
    const files = [{ path: path.join(dir, video.file), format: '9x16' as const }, { path: path.join(dir, feed.file), format: '4x5' as const }];
    let last = 0;
    const videos = await uploadFinalVideo(remote, files, (sent, total) => {
      // About 4 updates per second is plenty for a progress bar.
      if (sent === total || Date.now() - last > 250) {
        last = Date.now();
        progress(id, 'video', 'working', total ? Math.round((sent / total) * 100) : 0);
      }
    });
    // The video is in the bucket; the episode is Terminado only once it is marked delivered.
    monitor({ level: 'info', area: 'panel', step: 'publish', message: `Video final subido (v${videos[0]?.version ?? '?'}, 9:16 y 4:5).`, ...episodeOf([id]) });
    return videos;
  }
  // Entrega's one button (owner's decision, Dec 2026: sending is delivering, not part by part): sends what is missing
  // and the panel, which checks it all is there, makes it Terminado. Without a panel it is only marked.
  handle('deliver', async (id: string, cover?: CoverVariant) => {
    if (sending.includes(id)) throw new Error('Este episodio ya se está enviando.');
    return whileSending(id, async () => {
      const remote = teamEpisode(id);
      if (remote) {
        await sendAll(id, cover);
        progress(id, 'deliver', 'working');
        await deliverEpisode(remote);
        progress(id, 'deliver', 'done');
      } else checkDelivery(id);
      return pipeline.markDelivered(id);
    });
  });
  // «Exportar ZIP»: what the panel would get, in a file to import there by hand (no connection needed).
  handle('exportProject', async (id: string) => {
    const remote = teamEpisode(id);
    const { entries, missing } = projectEntries({
      episode: pipeline.get(id),
      remote: remote ? await fetchTeamEpisode(remote).catch(() => null) : null,
      adCopy: pipeline.adCopy(id),
      video: pipeline.finalVideo(id)?.file ?? null,
      feed: pipeline.feedVideo(id)?.file ?? null,
      covers: pipeline.coverItems(id),
    });
    const r = await dialog.showSaveDialog(win!, {
      title: 'Exportar proyecto',
      defaultPath: path.join(app.getPath('downloads'), `${pipeline.get(id).slug}.zip`),
      filters: [{ name: 'ZIP', extensions: ['zip'] }],
    });
    if (r.canceled || !r.filePath) return null;
    await awakeWhile(() => writeZip(r.filePath, entries));
    shell.showItemInFolder(r.filePath);
    return { file: r.filePath, missing };
  });
  // Miniaturas: the plan, the local images and the cover versions the panel keeps.
  handle('coversView', async (id: string) => {
    const base = { plan: pipeline.coverPlan(id), minimal: pipeline.minimalPlan(id), mid: pipeline.midPlan(id), local: pipeline.covers(id), items: pipeline.coverItems(id) };
    const remote = teamEpisode(id);
    if (!remote) return { ...base, team: false, storage: false, remote: [] };
    try {
      const r = await listCovers(remote);
      // What the panel already has counts as sent, even if it went from another computer.
      if (r.supported) {
        pipeline.reconcileCovers(id, r.covers);
        base.items = pipeline.coverItems(id);
      }
      return { ...base, team: true, storage: r.storage, remote: r.covers, ...(r.supported ? {} : { error: 'El panel de administración aún no recibe miniaturas: actualízalo.' }) };
    } catch (err) {
      return { ...base, team: true, storage: false, remote: [], error: String((err as Error).message ?? err) };
    }
  });
  // One miniatura, both formats, as a new cover version: the panel makes it the current one.
  async function uploadCover(id: string, variant: CoverVariant) {
    const remote = teamEpisode(id);
    if (!remote) throw new Error('Este episodio no es de Producción de redes: no hay dónde subir las miniaturas.');
    const item = pipeline.coverItems(id).find((i) => i.variant === variant);
    if (!item) throw new Error('Esa miniatura no existe: créala primero.');
    if (!item.complete) throw new Error('A esa miniatura le falta uno de los dos formatos: créala de nuevo.');
    const dir = pipeline.get(id).dir;
    const covers = await uploadCovers(remote, COVER_FORMATS.map((format) => ({ path: path.join(dir, item.files[format]!.file), format })));
    pipeline.markCoversUploaded(id, variant, covers[0]?.version ?? 0, item.hash);
    monitor({ level: 'info', area: 'panel', step: 'publish', message: `Miniatura ${variant} subida (p${covers[0]?.version ?? '?'}).`, ...episodeOf([id]) });
    return covers;
  }
  handle('renderReport', (id: string) => pipeline.renderReport(id));
  handle('library', () => pipeline.library());
  // «Nuevo episodio»: registered in the panel or, with one's own playbook, on this computer.
  handle('newEpisodeBusinessTypes', () => businessTypes());
  handle('suggestNewEpisode', (businessType: string, idea: string, format?: string) => suggestEpisode(businessType, idea, format));
  handle('createSourceEpisode', async ({ visualStyle, ...input }: NewEpisodeInput) => {
    const id = await createEpisode(input);
    if (visualStyle && visualStyle !== 'normal') pipeline.rememberStyle(id, visualStyle);
    return id;
  });
  handle('sourceBrief', (id: string) => pipeline.sourceBrief(id));
  handle('episodes', () => pipeline.list());
  handle('episode', (id: string) => pipeline.get(id));
  handle('createEpisode', (sourceEpisodeId: string) => pipeline.createFromSource(sourceEpisodeId));
  handle('patchEpisode', (id: string, patch) => pipeline.patch(id, patch));
  handle('regenerate', (id: string, opts) => pipeline.regenerate(id, opts));
  handle('act', (id: string, action) => {
    // Long actions run in the background; progress arrives as events.
    pipeline.act(id, action).catch((err) => {
      monitor({ level: 'error', area: 'paso', step: action.step, message: `${action.type}: ${String(err?.message ?? err)}`, ...episodeOf([id]), detail: `Acción: ${JSON.stringify(action).slice(0, 600)}\n${errorDetail(err)}` });
      broadcast('activity', { episodeId: id, step: action.step, at: new Date().toISOString(), kind: 'error', text: String(err?.message ?? err) });
    });
  });
  handle('monitorEntries', () => readMonitor());
  handle('monitorClear', () => clearMonitor());
  handle('monitorFile', () => monitorFile());
  // Errors of the window (React, a promise nobody caught), sent by the renderer.
  handle('monitorLog', (e: Pick<MonitorEntry, 'level' | 'message' | 'detail'>) => monitor({ level: e.level, area: 'ventana', message: String(e.message).slice(0, 2000), detail: e.detail?.slice(0, 6000) }));
  handle('activity', (id: string) => pipeline.recentActivity(id));
  handle('queue', () => pipeline.queue.snapshot());
  handle('script', (id: string) => {
    const r = pipeline.script(id);
    return { ...r, checks: r.script ? checkScript(r.script, episodeConfig(activePlaybook(loadSettings()), pipeline.get(id))) : [] };
  });
  handle('images', (id: string) => pipeline.images(id));
  handle('webPage', (id: string) => pipeline.webPage(id));
  handle('captureWeb', (id: string, url: string | null) => pipeline.captureWeb(id, url));
  handle('clips', (id: string) => pipeline.clips(id));
  handle('clipCandidates', (id: string) => pipeline.clipCandidates(id));
  handle('narration', (id: string) => pipeline.narrationForPanel(id));
  handle('voicesAt', (providerId: string) => (providerId === 'heygen-voice' ? heygenVoicesAt(getDataDir()) : undefined));
  handle('voices', (providerId: string, refresh?: boolean) => listVoices(providerId, getSecrets(), { dataDir: getDataDir(), refresh }));
  handle('previewVoice', (id: string, text: string) => pipeline.previewVoice(id, text));
  handle('previewNarration', (id: string, voiceId: string) => pipeline.previewNarration(id, voiceId));
  // The provider's recorded sample of a voice (free): downloaded once, played from disk.
  handle('voiceById', (providerId: string, voiceId: string) => voiceById(providerId, voiceId, getSecrets(), { dataDir: getDataDir() }));
  handle('voiceSample', async (voiceId: string, previewUrl: string) => fileUrl(await voiceSample(getDataDir(), voiceId, previewUrl)));
  handle('openPath', (p: string) => (/^https?:\/\//.test(p) ? shell.openExternal(p) : shell.openPath(p).then(() => undefined)));
  handle('pickFolder', async () => {
    const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  });
  handle('appInfo', () => {
    const { publish } = pkgBuild;
    return {
      version: app.getVersion(),
      packaged: app.isPackaged,
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
      platform: `${process.platform} ${process.arch}`,
      dataDir: app.getPath('userData'),
      releasesUrl: `https://github.com/${publish.owner}/${publish.repo}/releases`,
      ...updateState(),
    };
  });
  handle('restartToUpdate', () => restartToUpdate());
  handle('checkForUpdates', () => checkForUpdates());
  handle('downloadUpdate', () => downloadUpdate());
  handle('claudeUsage', () => claudeUsage());
  handle('codexUsage', () => codexUsage());
  handle('refreshCodexUsage', () => refreshCodexUsage());
  // The team of the connected panel; offline, the last one read from it.
  handle('providerUsage', async () => {
    const key = getSecrets().elevenlabs;
    const elevenlabs = !key
      ? { connected: false }
      : await elevenSubscription(key).then(
          (u) => ({ connected: true, ...u }),
          (e: Error) => ({ connected: true, error: e.message }),
        );
    let heygen = {};
    try {
      heygen = JSON.parse(fs.readFileSync(path.join(getDataDir(), 'heygen-saldo.json'), 'utf8'));
    } catch {
      /* no HeyGen run yet */
    }
    const hgKey = heygenKey();
    const heygenApi = hgKey ? await apiBalance(hgKey).catch((e: Error) => ({ unit: '', error: e.message })) : undefined;
    return { elevenlabs, heygen, heygenApi };
  });
  // AdFlow's own MCP server, for other AIs to create videos here.
  handle('mcpState', () => mcpState());
  handle('mcpEnable', (on: boolean) => setMcp(on, pipeline, app.getVersion()));
  handle('mcpCopy', (client: 'claude' | 'codex' | 'json') => clipboard.writeText(mcpSetup(client)));
  handle('mcpServers', () => mcpServers());
  handle('mcpBalances', () => cachedMcpBalances(getDataDir()));
  handle('refreshMcpBalances', async () => readMcpBalances(getDataDir(), await heygenPrefixes()));
  handle('teamIdentity', async () => {
    if (loadSettings().episodeSource === 'local') {
      const b = brandView();
      return { name: b.brand?.name || 'Mi playbook', logo: b.logo ?? null, own: true };
    }
    return fetchTeamIdentity().catch(() => cachedTeam());
  });
  handle('teamUser', () => fetchTeamUser());
  handle('refreshClaudeUsage', () => refreshClaudeUsage());
  handle('defaults', (cap) => loadSettings().defaults[cap as keyof ReturnType<typeof loadSettings>['defaults']]);
}

/** The config dir of the default Claude account in Settings (undefined = Claude Code's own sign-in). */
function defaultClaudeDir(): string | undefined {
  const { claude } = loadSettings();
  return claude.accounts.find((a) => a.id === claude.defaultAccount)?.configDir || undefined;
}

let refreshingUsage: Promise<ReturnType<typeof claudeUsage>> | null = null;
/**
 * Reads the default account's limits from Anthropic (no usage spent). If Claude Code's sign-in has
 * expired, a minimal Claude request renews it (and reports the limits itself), then it is read again.
 */
function refreshClaudeUsage() {
  refreshingUsage ??= (async () => {
    const configDir = defaultClaudeDir();
    showAccount(configDir);
    setRefreshing(true);
    try {
      let r = await fetchClaudeUsage(configDir);
      if (!r.ok) {
        const cwd = path.join(app.getPath('userData'), 'claude-probe');
        fs.mkdirSync(cwd, { recursive: true });
        await probeClaudeLimits(cwd, configDir);
        r = await fetchClaudeUsage(configDir);
      }
      if (r.ok) limitsFetched(configDir, r.fiveHour, r.sevenDay);
    } finally {
      setRefreshing(false);
      refreshingUsage = null;
    }
    return claudeUsage();
  })();
  return refreshingUsage;
}

/** The same reading, quietly and only from Anthropic: never a Claude request, so it never spends usage. */
async function pollClaudeUsage() {
  if (refreshingUsage) return;
  const configDir = defaultClaudeDir();
  const r = await fetchClaudeUsage(configDir);
  if (r.ok) limitsFetched(configDir, r.fiveHour, r.sevenDay);
}

/**
 * Every 30 s: follow the default account (Claude Code may be signed into another one, or the default
 * may change), read an account once if it has never been read, and every minute read the limits again.
 */
function watchClaudeAccount() {
  let last: string | undefined;
  let ticks = 0;
  const tried = new Set<string>();
  const tick = () => {
    const configDir = defaultClaudeDir();
    showAccount(configDir);
    const key = `${configDir ?? ''}|${signedInAccount(configDir)?.id ?? ''}`;
    if (key !== last) {
      last = key;
      broadcast('claudeUsage', claudeUsage());
    }
    const unread = needsReading();
    if (unread && !tried.has(unread.id)) {
      tried.add(unread.id);
      void refreshClaudeUsage().catch(() => {});
    } else if (ticks++ % 2 === 0) {
      void pollClaudeUsage().catch(() => {});
    }
  };
  tick();
  setInterval(tick, 30_000);
}

app.setName('AdFlow');
if (process.env.ADFLOW_DATA_DIR) app.setPath('userData', process.env.ADFLOW_DATA_DIR);

void app.whenReady().then(() => {
  initStore(app.getPath('userData'));
  onMonitor((e) => broadcast('monitor', e));
  monitor({ level: 'info', area: 'proceso', message: `AdFlow ${app.getVersion()} iniciado.` });
  initClaudeLimits(app.getPath('userData'), (u) => broadcast('claudeUsage', u));
  watchClaudeAccount();

  // adflow://file/<encoded file:// URL> serves local episode files (images, clips, audio).
  protocol.handle('adflow', (req) => {
    const url = new URL(req.url);
    if (url.hostname !== 'file') return new Response('Not found', { status: 404 });
    const target = decodeURIComponent(url.pathname.slice(1));
    if (target.startsWith('file:')) return serveFile(fileURLToPath(target), req.headers.get('range'));
    return net.fetch(target, { headers: req.headers });
  });

  pipeline = new Pipeline({
    episode: (e) => {
      broadcast('episode', e);
      if (e.auto?.state === 'running') awake.auto.add(e.id);
      else awake.auto.delete(e.id);
      keepAwake();
    },
    activity: (a) => broadcast('activity', a),
    queue: (q) => {
      broadcast('queue', q);
      awake.queue = q.jobs.length > 0;
      keepAwake();
    },
    pickFile: async (title, extensions) => {
      const r = await dialog.showOpenDialog(win!, { title, properties: ['openFile'], filters: [{ name: 'Video', extensions }] });
      return r.canceled ? null : r.filePaths[0];
    },
    trash: (dir) => shell.trashItem(dir),
    autoUpload: (id, variant) => autoUpload(id, variant),
  });
  registerIpc();
  refreshOwnPlaybook();
  void runMcp(pipeline, app.getVersion());
  createWindow();
  startAutoUpdates((u) => broadcast('update', u), loadSettings().autoUpdate);
  // The team playbook is refreshed in the background at every start.
  if (loadSettings().episodeSource === 'produccion-redes') void syncTeamPlaybook();
});

app.on('window-all-closed', () => app.quit());

// Whatever nobody caught in the main process goes to Monitoreo instead of being lost.
process.on('uncaughtException', (err) => monitor({ level: 'error', area: 'proceso', message: `Error no controlado: ${err.message}`, detail: errorDetail(err) }));
process.on('unhandledRejection', (err) => monitor({ level: 'error', area: 'proceso', message: `Promesa sin controlar: ${String((err as Error)?.message ?? err)}`, detail: errorDetail(err) }));
