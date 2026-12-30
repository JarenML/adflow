// Render final (steps 8 and 9 of the playbook): the episode's Remotion project. AdFlow prepares it
// (template, standard logo and closing scene, Robly, the episode's images, clips and voices), Claude
// writes the scenes, and AdFlow renders, masters to −14 LUFS and leaves the MP4 in the episode folder.
import fs from 'node:fs';
import path from 'node:path';
import type { Playbook } from '@shared/types';
import { runCli, killTree, startCli } from './proc';
import { createHash } from 'node:crypto';
import os from 'node:os';
import { getDataDir, resolveIn } from './store';
import { STYLES_DIR } from './playbook';
import { brandProject } from './ownPlaybook';
import { STYLE_PACKAGE_VERSIONS } from '@shared/visualStyles';

/** Which kind of video the project is for: its format id and the template folder it starts from. */
export interface ProjectFormat {
  /** Template folder next to the master prompt (default: plantilla-proyecto). */
  template?: string;
  transcribe?: { from: string; to: string }[];
  /** Packages the visual style uses (3D, Cinemático): a project made before they were in the template gets its package.json again. */
  needs?: readonly string[];
  /** The style draws with WebGL (three, light leaks): Chromium uses ANGLE, also for Claude's stills. */
  webgl?: boolean;
  /** «Personajes con vida»: the project gets PersonajeVivo.tsx and its measuring sheet. */
  life?: boolean;
}
import { feedCrop } from '@shared/finalVideo';
import { wavSamples } from '@shared/musicImage';
import { speechEnd, speechNote } from '@shared/speechEnd';
import { findRumble } from '@shared/rumble';
import { frameDiffs, measureRhythm, RHYTHM_FPS, RHYTHM_H, RHYTHM_W, SHEET_EVERY_S, tileGrid, type RhythmReport, type SceneSpan } from '@shared/montageRhythm';
import { readCredits } from './providers/commonsPhoto';
import { WEB_DIR } from '@shared/webPage';
import { encodePng } from './musicAnalyze';
import personajeVivo from './montage/PersonajeVivo.tsx.txt';
import guiaVida from './montage/guia-vida.tsx.txt';

/** The playbook's templates live next to its master prompt (creative/social/playbook/ in robles.ai). */
const templatesDir = (pb: Playbook) => path.dirname(resolveIn(pb, pb.masterPrompt));

export const remotionDir = (episodeDir: string) => path.join(episodeDir, 'remotion');

const isProject = (p: string) => fs.existsSync(path.join(p, 'src', 'Root.tsx')) && fs.existsSync(path.join(p, 'package.json'));

function copyDir(a: string, b: string, keep: (e: fs.Dirent, rel: string) => boolean = () => true, rel = ''): void {
  fs.mkdirSync(b, { recursive: true });
  for (const e of fs.readdirSync(a, { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (!keep(e, r)) continue;
    if (e.isDirectory()) copyDir(path.join(a, e.name), path.join(b, e.name), keep, r);
    else fs.copyFileSync(path.join(a, e.name), path.join(b, e.name));
  }
}

/** Which template a project was made from (written when it is created; older projects: the playbook's). */
const TEMPLATE_MARK = '.adflow-template';
const DEFAULT_TEMPLATE = 'plantilla-proyecto';
function projectTemplate(project: string): string {
  try {
    return fs.readFileSync(path.join(project, TEMPLATE_MARK), 'utf8').trim() || DEFAULT_TEMPLATE;
  } catch {
    return DEFAULT_TEMPLATE;
  }
}

/**
 * The newest Remotion project of another episode made from the same template (same series first), or
 * that template. A Presentador never starts from an Episodio's project.
 */
function projectSource(pb: Playbook, episodeDir: string, serie: string, fmt: ProjectFormat = {}): { dir: string; label: string } {
  const root = resolveIn(pb, pb.episodesRoot);
  const found: { p: string; same: boolean; t: number }[] = [];
  if (fs.existsSync(root)) {
    for (const s of fs.readdirSync(root, { withFileTypes: true })) {
      if (!s.isDirectory()) continue;
      for (const e of fs.readdirSync(path.join(root, s.name), { withFileTypes: true })) {
        const p = path.join(root, s.name, e.name, 'remotion');
        if (!e.isDirectory() || path.join(root, s.name, e.name) === episodeDir || !isProject(p)) continue;
        if (projectTemplate(p) !== (fmt.template ?? DEFAULT_TEMPLATE)) continue;
        found.push({ p, same: s.name === serie, t: fs.statSync(path.join(p, 'src', 'Root.tsx')).mtimeMs });
      }
    }
  }
  found.sort((a, b) => Number(b.same) - Number(a.same) || b.t - a.t);
  if (found[0]) return { dir: found[0].p, label: `el proyecto de ${path.basename(path.dirname(found[0].p))}` };
  return { dir: path.join(templatesDir(pb), fmt.template ?? DEFAULT_TEMPLATE), label: fmt.template ? `la plantilla ${fmt.template}` : 'la plantilla del playbook' };
}

const MEDIA = /\.(png|jpe?g|webp|mp4|mov|webm|wav|mp3)$/i;

/** Copies what changes on every episode (and every re-render): its images, clips, voices and music. */
function syncMaterial(episodeDir: string, project: string): void {
  const pub = path.join(project, 'public');
  const pairs: [string, string][] = [
    ['images-9x16', 'escenas'],
    ['video', 'clips'],
    ['voces', 'voz'],
    ['musica', 'musica'],
    ['video-25d', 'escenas-25d'],
    [WEB_DIR, WEB_DIR],
  ];
  for (const [from, to] of pairs) {
    const src = path.join(episodeDir, from);
    if (!fs.existsSync(src)) continue;
    fs.mkdirSync(path.join(pub, to), { recursive: true });
    for (const f of fs.readdirSync(src)) {
      if (!MEDIA.test(f)) continue;
      const a = path.join(src, f);
      const b = path.join(pub, to, f);
      if (!fs.existsSync(b) || fs.statSync(b).mtimeMs < fs.statSync(a).mtimeMs) fs.copyFileSync(a, b);
    }
  }
}

/**
 * Remotion is installed once per set of versions (the hash of package-lock.json) in AdFlow's storage
 * and every episode project links to it, so only the first episode waits for the install.
 */
async function linkRuntime(project: string, log: (text: string) => void, signal?: AbortSignal): Promise<void> {
  const lockFile = ['package-lock.json', 'package.json'].map((f) => path.join(project, f)).find((f) => fs.existsSync(f))!;
  const key = createHash('sha256').update(fs.readFileSync(lockFile)).digest('hex').slice(0, 12);
  const runtime = path.join(getDataDir(), 'remotion', key);
  if (!fs.existsSync(path.join(runtime, 'node_modules', 'remotion'))) {
    log('Instala Remotion (solo la primera vez)');
    fs.mkdirSync(runtime, { recursive: true });
    for (const f of ['package.json', 'package-lock.json']) if (fs.existsSync(path.join(project, f))) fs.copyFileSync(path.join(project, f), path.join(runtime, f));
    const lock = fs.existsSync(path.join(runtime, 'package-lock.json'));
    const r = await runCli('npm', [lock ? 'ci' : 'install', '--no-audit', '--no-fund'], { cwd: runtime, timeoutMs: 15 * 60_000, signal });
    if (r.code !== 0) throw new Error(`npm ${lock ? 'ci' : 'install'} falló: ${(r.stderr || r.stdout).trim().slice(-600)}`);
  }
  const link = path.join(project, 'node_modules');
  const target = path.join(runtime, 'node_modules');
  let current: string | null = null;
  try {
    current = fs.realpathSync(link);
  } catch {
    /* no link yet */
  }
  if (current && path.resolve(current) === path.resolve(target)) return;
  // A link to other versions is removed without touching what it points to; a real folder left by an
  // older install is deleted.
  const st = fs.lstatSync(link, { throwIfNoEntry: false });
  if (st?.isSymbolicLink()) fs.rmdirSync(link);
  else if (st) fs.rmSync(link, { recursive: true, force: true });
  fs.symlinkSync(target, link, 'junction');
}

export interface PrepareResult {
  dir: string;
  /** Where the code came from (template or another episode), when it was created now. */
  createdFrom?: string;
}

const STAMP = /(?:\/\*\*[^\r\n]*\*\/\r?\n)?export const Recreacion: React\.FC = \(\) => \(\r?\n[\s\S]*?\r?\n\);\r?\n/;

/**
 * The stamp at the top left of every scene but the last (`Recreacion` in common.tsx) shows the
 * episode's business type (owner's decision, Dec 2026; it used to say «Recreación»), a bit bigger than
 * before. Rewritten on every render, so projects copied from another episode get their own text too.
 * Returns false when common.tsx has no stamp this can recognize (then it is left as it is).
 */
export function setStamp(project: string, text: string): boolean {
  const file = path.join(project, 'src', 'common.tsx');
  if (!fs.existsSync(file)) return false;
  const code = fs.readFileSync(file, 'utf8');
  if (!STAMP.test(code)) return false;
  // Projects made before the 4:5 have no useSafeTop: there the stamp keeps its fixed place.
  const top = /export const useSafeTop\b/.test(code) ? 'useSafeTop(172, 32)' : '172';
  const stamp = [
    "/** The stamp with the episode's business type: small, top left, y ≈ 180 at 720. Written by AdFlow on every render. */",
    'export const Recreacion: React.FC = () => (',
    `  <div style={{ position: 'absolute', left: 28, top: ${top}, padding: '7px 13px', borderRadius: 7, background: 'rgba(11,21,48,0.55)', color: 'rgba(255,255,255,0.85)', fontFamily: FONT, fontSize: 15, fontWeight: 600, letterSpacing: 1 }}>`,
    `    {${JSON.stringify(text)}}`,
    '  </div>',
    ');',
    '',
  ].join('\n');
  const next = code.replace(STAMP, () => stamp);
  if (next !== code) fs.writeFileSync(file, next, 'utf8');
  return true;
}

/** Creates (once) and updates the episode's Remotion project. Installs its packages the first time. */
/** Word timings of the episode's own recordings (the Presentador's avatar video), redone when the recording is newer. */
async function transcribeFor(pb: Playbook, episodeDir: string, project: string, jobs: { from: string; to: string }[], log: (text: string) => void, signal?: AbortSignal): Promise<void> {
  const tool = path.join(resolveIn(pb, pb.toolsDir), 'tiempos_palabras.py');
  for (const j of jobs) {
    const from = path.join(episodeDir, j.from);
    const to = path.join(project, 'public', j.to);
    if (!fs.existsSync(from) || (fs.existsSync(to) && fs.statSync(to).mtimeMs >= fs.statSync(from).mtimeMs)) continue;
    log(`Tiempos por palabra de ${j.from}`);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    const r = await runCli('python', [tool, from, to], { timeoutMs: 10 * 60_000, shell: false, signal });
    if (r.code !== 0) throw new Error(`No se pudieron sacar los tiempos por palabra de ${j.from} (¿falta faster-whisper? pip install faster-whisper): ${r.stderr.slice(-300)}`);
  }
}

export async function prepareProject(
  pb: Playbook,
  episodeDir: string,
  serie: string,
  log: (text: string) => void,
  signal?: AbortSignal,
  stamp?: string,
  fmt: ProjectFormat = {},
): Promise<PrepareResult> {
  const dest = remotionDir(episodeDir);
  let createdFrom: string | undefined;
  let sourceSfx: string | undefined;
  if (!isProject(dest)) {
    const src = projectSource(pb, episodeDir, serie, fmt);
    sourceSfx = path.join(src.dir, 'public', 'sfx');
    if (!isProject(src.dir)) throw new Error('No se encontró la plantilla de Remotion en el playbook. Actualízalo desde Ajustes.');
    log(`Crea el proyecto Remotion desde ${src.label}`);
    fs.mkdirSync(dest, { recursive: true });
    for (const f of ['package.json', 'package-lock.json', 'tsconfig.json']) {
      if (fs.existsSync(path.join(src.dir, f))) fs.copyFileSync(path.join(src.dir, f), path.join(dest, f));
    }
    // src/vida has the marks measured on the other episode's drawings.
    copyDir(path.join(src.dir, 'src'), path.join(dest, 'src'), (_, rel) => rel !== 'vida');
    // Another episode's code without its material. Its sound effects are not carried over either: each
    // new project gets the playbook's current ones (an old «hit» rumbled like a phone vibrating).
    if (fs.existsSync(path.join(src.dir, 'public'))) {
      copyDir(path.join(src.dir, 'public'), path.join(dest, 'public'), (e, rel) => {
        const top = rel.split('/')[0];
        return !['clips', 'voz', 'musica', 'escenas', 'escenas-25d', 'sfx', WEB_DIR].includes(top) && !(e.isFile() && /^escena_\d+\./i.test(e.name));
      });
    }
    const pkgFile = path.join(dest, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
    pkg.name = `${serie}-${path.basename(episodeDir)}`.toLowerCase().replace(/[^a-z0-9-]/g, '-');
    fs.writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
    fs.writeFileSync(path.join(dest, TEMPLATE_MARK), fmt.template ?? DEFAULT_TEMPLATE);
    createdFrom = src.label;
  }

  // The standard logo and closing scene, and the official Robly: always the playbook's version.
  const social = templatesDir(pb);
  for (const [dir, files] of [
    ['plantilla-logo', ['EscenaLogo.tsx', 'PuenteLogo.tsx']],
    ['plantilla-final', ['EscenaFinal.tsx']],
  ] as const) {
    const from = path.join(social, dir);
    if (!fs.existsSync(from)) continue;
    copyDir(from, path.join(dest, 'public', dir), (e) => e.isDirectory() || /\.(wav|svg|json|png)$/i.test(e.name));
    for (const f of files) if (fs.existsSync(path.join(from, f))) fs.copyFileSync(path.join(from, f), path.join(dest, 'src', f));
  }
  const robly = resolveIn(pb, 'public/robly-avatar');
  if (fs.existsSync(robly)) for (const f of fs.readdirSync(robly).filter((x) => x.endsWith('.svg'))) fs.copyFileSync(path.join(robly, f), path.join(dest, 'public', f));
  for (const d of ['clips', 'voz', 'musica', 'sfx', 'escenas', 'escenas-25d']) fs.mkdirSync(path.join(dest, 'public', d), { recursive: true });

  // Synthesized sound effects, if the project has none (needs Python; optional).
  const sfx = path.join(dest, 'public', 'sfx');
  const tool = path.join(resolveIn(pb, pb.toolsDir), 'efectos_sintetizados.py');
  if (!fs.readdirSync(sfx).some((f) => f.endsWith('.wav')) && fs.existsSync(tool)) {
    log('Sintetiza los efectos de sonido');
    const r = await runCli('python', [tool, sfx], { timeoutMs: 120_000, shell: false, signal });
    if (r.code !== 0) log('No se pudieron generar los efectos de sonido porque falta Python. El video se renderizará sin ellos.');
  }
  // Without Python, the other episode's effects are better than none (all but its old «hit»).
  if (sourceSfx && fs.existsSync(sourceSfx) && !fs.readdirSync(sfx).some((f) => f.endsWith('.wav'))) {
    for (const f of fs.readdirSync(sourceSfx)) if (f.endsWith('.wav') && f !== 'hit.wav') fs.copyFileSync(path.join(sourceSfx, f), path.join(sfx, f));
  }

  // The visual styles' pieces (src/estilos/): AdFlow's, with the playbook's over them, and the packages they use.
  const template = path.join(social, fmt.template ?? DEFAULT_TEMPLATE);
  if (!fmt.template) copyDir(path.join(STYLES_DIR, 'piezas'), path.join(dest, 'src', 'estilos'));
  if (fs.existsSync(path.join(template, 'src', 'estilos'))) copyDir(path.join(template, 'src', 'estilos'), path.join(dest, 'src', 'estilos'));
  const deps = (f: string) => ({ ...JSON.parse(fs.readFileSync(f, 'utf8')).dependencies });
  const lacks = () => (fmt.needs ?? []).filter((n) => !(n in deps(path.join(dest, 'package.json'))));
  if (lacks().some((n) => n in deps(path.join(template, 'package.json')))) {
    log('Agrega al proyecto los paquetes del estilo visual');
    const pkg = { ...JSON.parse(fs.readFileSync(path.join(template, 'package.json'), 'utf8')), name: JSON.parse(fs.readFileSync(path.join(dest, 'package.json'), 'utf8')).name };
    fs.writeFileSync(path.join(dest, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
    if (fs.existsSync(path.join(template, 'package-lock.json'))) fs.copyFileSync(path.join(template, 'package-lock.json'), path.join(dest, 'package-lock.json'));
  }
  // What the template does not bring either: only the project's package files change; linkRuntime installs them.
  const extra = lacks();
  if (extra.length) {
    log(`Agrega al proyecto los paquetes del estilo visual: ${extra.join(', ')}`);
    const remotion = deps(path.join(dest, 'package.json')).remotion;
    const r = await runCli('npm', ['install', '--package-lock-only', '--save-exact', '--ignore-scripts', '--no-audit', '--no-fund', ...extra.map((n) => `${n}@${STYLE_PACKAGE_VERSIONS[n] ?? remotion}`)], { cwd: dest, timeoutMs: 3 * 60_000, signal });
    if (r.code !== 0) throw new Error(`No se pudieron agregar los paquetes del estilo visual: ${(r.stderr || r.stdout).trim().slice(-400)}`);
  }
  // A piece of another style whose package this project does not have would only break its type check.
  const pieces = path.join(dest, 'src', 'estilos');
  const have = deps(path.join(dest, 'package.json'));
  const absent = Object.keys(STYLE_PACKAGE_VERSIONS).filter((n) => !(n in have));
  if (absent.length && fs.existsSync(pieces)) {
    for (const f of fs.readdirSync(pieces).filter((x) => x.endsWith('.tsx'))) {
      const code = fs.readFileSync(path.join(pieces, f), 'utf8');
      if (absent.some((n) => code.includes(`from '${n}'`))) fs.rmSync(path.join(pieces, f));
    }
  }
  if (fmt.life) {
    fs.mkdirSync(path.join(dest, 'src', 'vida'), { recursive: true });
    fs.writeFileSync(path.join(dest, 'src', 'PersonajeVivo.tsx'), personajeVivo);
    fs.writeFileSync(path.join(dest, 'src', 'guia-vida.tsx'), guiaVida);
  }
  if (fmt.webgl) fs.writeFileSync(path.join(dest, 'remotion.config.ts'), "import { Config } from '@remotion/cli/config';\n\nConfig.setChromiumOpenGlRenderer('angle');\n");

  brandProject(pb, dest);
  syncMaterial(episodeDir, dest);
  if (stamp?.trim() && !setStamp(dest, stamp.trim())) log('No se encontró el sello en common.tsx: el video conserva el que tenía.');
  await transcribeFor(pb, episodeDir, dest, fmt.transcribe ?? [], log, signal);

  await linkRuntime(dest, log, signal);
  return { dir: dest, createdFrom };
}

/** Length of a media file in seconds (Remotion's own ffprobe, so nothing else is needed). */
export async function mediaDuration(project: string, file: string): Promise<number | null> {
  const r = await runCli('npx', ['remotion', 'ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], {
    cwd: project,
    timeoutMs: 60_000,
  });
  const n = Number.parseFloat(r.stdout.trim());
  return Number.isFinite(n) ? n : null;
}

/**
 * Where a clip's speech ends (see shared/speechEnd.ts): null when it has no sound, undefined when it
 * could not be measured (then MATERIAL.md says nothing about it).
 */
async function clipSpeechEnd(project: string, file: string): Promise<number | null | undefined> {
  const rate = 8000;
  const tmp = path.join(os.tmpdir(), `adflow-voz-${process.pid}-${Date.now()}.wav`);
  try {
    const r = await runCli('npx', ['remotion', 'ffmpeg', '-y', '-loglevel', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(rate), '-c:a', 'pcm_s16le', tmp], {
      cwd: project,
      timeoutMs: 60_000,
    });
    if (r.code !== 0 || !fs.existsSync(tmp)) return /does not contain any stream|matches no streams/i.test(`${r.stderr}${r.stdout}`) ? null : undefined;
    const samples = wavSamples(fs.readFileSync(tmp));
    return samples ? speechEnd(samples, rate) : undefined;
  } catch {
    return undefined;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/**
 * Paso Videos: where a clip's speech ends, measured as soon as the clip exists (before any Remotion project
 * of the episode). It decodes with Remotion's ffmpeg from any Remotion install AdFlow already has (the
 * episode's or a shared runtime) or, failing that, the ffmpeg on the PATH. undefined: could not measure.
 */
export async function clipSpeech(file: string, episodeDir: string): Promise<{ end: number | null; duration: number } | undefined> {
  const rate = 8000;
  const runtimes = path.join(getDataDir(), 'remotion');
  const cwds = [path.join(episodeDir, 'remotion'), ...(fs.existsSync(runtimes) ? fs.readdirSync(runtimes).map((d) => path.join(runtimes, d)) : [])].filter((d) =>
    fs.existsSync(path.join(d, 'node_modules', 'remotion')),
  );
  const decoder: [string, string[], string | undefined] = cwds.length ? ['npx', ['remotion', 'ffmpeg'], cwds[0]] : ['ffmpeg', [], undefined];
  const tmp = path.join(os.tmpdir(), `adflow-clip-${process.pid}-${Date.now()}.wav`);
  try {
    const r = await runCli(decoder[0], [...decoder[1], '-y', '-loglevel', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(rate), '-c:a', 'pcm_s16le', tmp], {
      cwd: decoder[2],
      timeoutMs: 60_000,
    });
    if (r.code !== 0 || !fs.existsSync(tmp)) return /does not contain any stream|matches no streams/i.test(`${r.stderr}${r.stdout}`) ? { end: null, duration: 0 } : undefined;
    const samples = wavSamples(fs.readFileSync(tmp));
    return samples ? { end: speechEnd(samples, rate), duration: samples.length / rate } : undefined;
  } catch {
    return undefined;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/**
 * Where a rendered video rumbles (see shared/rumble.ts): seconds of the composition, [] when it is
 * clean, null when it could not be measured.
 */
export async function videoRumble(project: string, video: string, signal?: AbortSignal): Promise<[number, number][] | null> {
  const rate = 8000;
  const tmp = path.join(os.tmpdir(), `adflow-graves-${process.pid}-${Date.now()}.wav`);
  try {
    const r = await runCli('npx', ['remotion', 'ffmpeg', '-y', '-loglevel', 'error', '-i', video, '-vn', '-ac', '1', '-ar', String(rate), '-c:a', 'pcm_s16le', tmp], {
      cwd: project,
      timeoutMs: 5 * 60_000,
      signal,
    });
    if (r.code !== 0 || !fs.existsSync(tmp)) return null;
    const samples = wavSamples(fs.readFileSync(tmp));
    return samples ? findRumble(samples, rate) : null;
  } catch {
    return null;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/** Where the contact sheet of the last render is left, inside the project (Claude opens it from there). */
export const RHYTHM_SHEET = 'out/ritmo.png';
const SHEET_TILE = [144, 256] as const;
const SHEET_COLS = 6;

/**
 * Ritmo del montaje (shared/montageRhythm.ts) of a rendered video, and its contact sheet: one frame
 * every SHEET_EVERY_S seconds in a grid, at <project>/out/ritmo.png. Null when it could not be measured.
 * Remotion's ffmpeg has no analysis filters, so it only decodes raw frames and the measuring is done here.
 */
export async function montageRhythm(project: string, video: string, spans: SceneSpan[], signal?: AbortSignal): Promise<{ report: RhythmReport; sheet: string | null } | null> {
  const raw = path.join(project, 'out', 'ritmo.raw');
  const ff = (args: string[]) =>
    runCli('npx', ['remotion', 'ffmpeg', '-y', '-loglevel', 'error', '-i', video, ...args, '-c:v', 'rawvideo', '-f', 'image2pipe', raw], { cwd: project, timeoutMs: 5 * 60_000, signal });
  const read = () => {
    const b = fs.existsSync(raw) ? fs.readFileSync(raw) : null;
    fs.rmSync(raw, { force: true });
    return b;
  };
  try {
    fs.mkdirSync(path.dirname(raw), { recursive: true });
    if ((await ff(['-vf', `scale=${RHYTHM_W}:${RHYTHM_H}`, '-r', String(RHYTHM_FPS), '-pix_fmt', 'gray'])).code !== 0) return null;
    const gray = read();
    if (!gray?.length) return null;
    const report = measureRhythm(frameDiffs(gray), spans);
    let sheet: string | null = path.join(project, RHYTHM_SHEET);
    const [tw, th] = SHEET_TILE;
    const ok = (await ff(['-vf', `scale=${tw}:${th}`, '-r', (1 / SHEET_EVERY_S).toFixed(4), '-pix_fmt', 'rgb24'])).code === 0;
    const rgb = ok ? read() : null;
    if (rgb?.length) {
      const g = tileGrid(rgb, tw, th, SHEET_COLS);
      fs.writeFileSync(sheet, encodePng(g.rgba, g.width, g.height));
    } else sheet = null;
    return { report, sheet };
  } catch {
    fs.rmSync(raw, { force: true });
    return null;
  }
}

/** What Claude gets to know about the material: files and lengths, written next to the project. */
export async function writeMaterialList(project: string): Promise<string> {
  const pub = path.join(project, 'public');
  const lines: string[] = [];
  for (const [dir, label] of [
    ['escenas', 'Imágenes de las escenas'],
    ['clips', 'Clips'],
    ['voz', 'Voces (narrador y personajes)'],
    ['musica', 'Música'],
  ] as const) {
    const abs = path.join(pub, dir);
    const files = fs.existsSync(abs) ? fs.readdirSync(abs).filter((f) => MEDIA.test(f)).sort() : [];
    lines.push(`## ${label} (public/${dir}/)`);
    if (!files.length) lines.push('- (ninguno)');
    for (const f of files) {
      const d = /\.(png|jpe?g|webp)$/i.test(f) ? null : await mediaDuration(project, path.join(abs, f));
      // Clips: also until when the character speaks, so a scene never cuts them mid-word.
      const end = dir === 'clips' ? await clipSpeechEnd(project, path.join(abs, f)) : undefined;
      lines.push(`- ${dir}/${f}${d !== null ? ` · ${d.toFixed(2)} s` : ''}${end !== undefined ? speechNote(end, d) : ''}`);
    }
    if (dir === 'clips' && files.length)
      lines.push(
        '',
        'Lo que dice cada clip lo midió AdFlow en su audio. Una escena con clip dura como mínimo hasta ese',
        'punto (empieza el clip desde su inicio); si no cabe en los tiempos de escenas.json, alarga la escena y',
        'corre las siguientes en lugar de cortar al personaje a media palabra.',
      );
    lines.push('');
  }
  const episode = path.dirname(project);
  const web = path.join(pub, WEB_DIR);
  const shots = fs.existsSync(web) ? fs.readdirSync(web).filter((f) => MEDIA.test(f)).sort() : [];
  if (shots.length) lines.push(`## Capturas reales de la página web (public/${WEB_DIR}/, vista de celular de 1080×1920)`, ...shots.map((f) => `- ${WEB_DIR}/${f}`), '');
  const credits = Object.entries(readCredits(episode));
  if (credits.length)
    lines.push('## Fotos de archivo reales (conservan su proporción; su crédito va pequeño junto a la foto)', ...credits.map(([f, c]) => `- escenas/${path.basename(f)} · ${c.width}×${c.height} · «${c.title}» · ${c.author} · ${c.license}`), '');
  const text = `# Material del episodio\n\nUsa estos archivos con staticFile('<carpeta>/<archivo>').\n\n${lines.join('\n')}`;
  fs.writeFileSync(path.join(project, 'MATERIAL.md'), text, 'utf8');
  return text;
}

/**
 * Renders the composition "Video" (the template's render script). Reports progress as it goes.
 * `parallel` is how many renders the queue lets run at once: with more than one, each gets an equal
 * share of the CPU threads (Remotion alone takes half of them per render, and two would fight).
 */
/**
 * True when the episode has its own Remotion project made from the playbook template (with the
 * composition «Video» AdFlow renders). Episodes made outside AdFlow have none, or one of their own
 * (e.g. «VideoA»/«VideoB»), and AdFlow never prepares or renders those: their 4:5 is a crop.
 */
export const hasProject = (episodeDir: string) => {
  const dir = remotionDir(episodeDir);
  if (!isProject(dir)) return false;
  return /id=["'`]Video["'`]/.test(fs.readFileSync(path.join(dir, 'src', 'Root.tsx'), 'utf8'));
};

/** A folder where Remotion is installed, to borrow its ffmpeg (null: none yet, use the system's). */
function remotionRuntime(): string | null {
  const base = path.join(getDataDir(), 'remotion');
  if (!fs.existsSync(base)) return null;
  const dir = fs.readdirSync(base).map((d) => path.join(base, d)).find((d) => fs.existsSync(path.join(d, 'node_modules', 'remotion')));
  return dir ?? null;
}

/**
 * The 4:5 of an episode made outside AdFlow (no Remotion project to render it from): the 9:16 cut to
 * the window over the safe zone, with its sound as it is.
 */
export async function cropToFeed(video: string, out: string, signal?: AbortSignal): Promise<{ ok: boolean; error?: string }> {
  const runtime = remotionRuntime();
  const tool = (name: 'ffmpeg' | 'ffprobe', args: string[]) =>
    runtime ? runCli('npx', ['remotion', name, ...args], { cwd: runtime, timeoutMs: 15 * 60_000, signal }) : runCli(name, args, { timeoutMs: 15 * 60_000, signal });
  const probe = await tool('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', video]);
  const [width, height] = probe.stdout.trim().split(',').map(Number);
  if (!width || !height) return { ok: false, error: 'no se pudo leer el tamaño del video (falta ffmpeg)' };
  if (height / width < 1.5) return { ok: false, error: 'el video no es vertical 9:16' };
  const c = feedCrop(width, height);
  const r = await tool('ffmpeg', ['-y', '-i', video, '-vf', `crop=${c.w}:${c.h}:0:${c.y}`, '-c:v', 'libx264', '-crf', '19', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', out]);
  return r.code === 0 && fs.existsSync(out) ? { ok: true } : { ok: false, error: (r.stderr || r.stdout).trim().split('\n').pop()?.slice(0, 200) || 'ffmpeg falló' };
}

/**
 * A cover at its exact size as a JPEG: scaled to cover the frame and cut at the center (the playbook
 * keeps text and logo inside the central 85 %, so a slightly different shape from Codex loses nothing).
 */
export async function fitImage(input: string, out: string, width: number, height: number, signal?: AbortSignal): Promise<{ ok: boolean; error?: string }> {
  const runtime = remotionRuntime();
  const args = ['-y', '-loglevel', 'error', '-i', input, '-vf', `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`, '-frames:v', '1', '-q:v', '2', out];
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.rmSync(out, { force: true });
  const r = await (runtime ? runCli('npx', ['remotion', 'ffmpeg', ...args], { cwd: runtime, timeoutMs: 60_000, signal }) : runCli('ffmpeg', args, { timeoutMs: 60_000, signal }));
  return fs.existsSync(out) ? { ok: true } : { ok: false, error: (r.stderr || r.stdout).trim().split('\n').pop()?.slice(0, 200) || 'ffmpeg falló' };
}

/** One frame of a video as a PNG (the moment the person flagged), for Claude to look at. */
export async function frameAt(video: string, seconds: number, out: string, signal?: AbortSignal): Promise<boolean> {
  const runtime = remotionRuntime();
  const args = ['-y', '-loglevel', 'error', '-ss', seconds.toFixed(2), '-i', video, '-frames:v', '1', out];
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.rmSync(out, { force: true });
  await (runtime ? runCli('npx', ['remotion', 'ffmpeg', ...args], { cwd: runtime, timeoutMs: 60_000, signal }) : runCli('ffmpeg', args, { timeoutMs: 60_000, signal }));
  return fs.existsSync(out);
}

/** An image as a PNG: a second of a video (t) or an image, cut to [x, y, width, height] if given. */
export async function extractImage(
  input: string,
  out: string,
  opts: { t?: number; crop?: [number, number, number, number] },
  signal?: AbortSignal,
): Promise<{ ok: boolean; error?: string }> {
  const runtime = remotionRuntime();
  const crop = opts.crop?.map((n) => Math.round(n));
  const args = [
    '-y',
    '-loglevel',
    'error',
    ...(opts.t !== undefined ? ['-ss', opts.t.toFixed(2)] : []),
    '-i',
    input,
    ...(crop ? ['-vf', `crop=${crop[2]}:${crop[3]}:${crop[0]}:${crop[1]}`] : []),
    '-frames:v',
    '1',
    out,
  ];
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.rmSync(out, { force: true });
  const r = await (runtime ? runCli('npx', ['remotion', 'ffmpeg', ...args], { cwd: runtime, timeoutMs: 60_000, signal }) : runCli('ffmpeg', args, { timeoutMs: 60_000, signal }));
  return fs.existsSync(out) ? { ok: true } : { ok: false, error: (r.stderr || r.stdout).trim().split('\n').pop()?.slice(0, 200) || 'ffmpeg falló' };
}

/** The 4:5 for the feeds lives in the same project as the composition «Feed» (playbook template). */
export const hasFeedComposition = (project: string) => {
  const root = path.join(project, 'src', 'Root.tsx');
  return fs.existsSync(root) && /id=["'`]Feed["'`]/.test(fs.readFileSync(root, 'utf8'));
};

export function renderVideo(
  project: string,
  onProgress: (pct: number) => void,
  signal?: AbortSignal,
  parallel = 1,
  opts: { composition?: string; out?: string; muted?: boolean } = {},
): Promise<{ ok: boolean; file: string; error?: string }> {
  const rel = opts.out ?? 'out/video.mp4';
  const out = path.join(project, rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const args = ['remotion', 'render', 'src/index.ts', opts.composition ?? 'Video', rel, '--scale=1.5', '--crf=19'];
  if (opts.muted) args.push('--muted');
  if (parallel > 1) args.push(`--concurrency=${Math.max(1, Math.floor(os.availableParallelism() / parallel))}`);
  return new Promise((resolve) => {
    const child = startCli('npx', args, { cwd: project });
    let tail = '';
    let last = -10;
    const onData = (d: Buffer) => {
      const s = String(d);
      tail = (tail + s).slice(-4000);
      const m = /Rendered (\d+)\/(\d+)/g;
      let x: RegExpExecArray | null;
      while ((x = m.exec(s))) {
        const pct = Math.round((Number(x[1]) / Number(x[2])) * 100);
        if (pct >= last + 10) {
          last = pct;
          onProgress(pct);
        }
      }
    };
    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);
    const abort = () => killTree(child);
    signal?.addEventListener('abort', abort);
    child.on('close', (code) => {
      signal?.removeEventListener('abort', abort);
      const ok = code === 0 && fs.existsSync(out);
      resolve({ ok, file: out, error: ok ? undefined : tail.trim().split('\n').slice(-25).join('\n') || `Remotion terminó con código ${code}` });
    });
  });
}

/** Puts the (already mastered) audio of one video on another: the 4:5 takes the 9:16's sound. */
export async function addAudio(project: string, video: string, audioFrom: string, out: string, signal?: AbortSignal): Promise<boolean> {
  const r = await runCli(
    'npx',
    ['remotion', 'ffmpeg', '-y', '-i', video, '-i', audioFrom, '-map', '0:v', '-map', '1:a', '-c', 'copy', '-shortest', '-movflags', '+faststart', out],
    { cwd: project, timeoutMs: 10 * 60_000, signal },
  );
  return r.code === 0 && fs.existsSync(out);
}

/** Brings the mix to −14 LUFS with the playbook's tool and puts it back on the video. Needs Python. */
export async function masterAudio(pb: Playbook, project: string, video: string, out: string, signal?: AbortSignal): Promise<{ ok: boolean; note?: string }> {
  const tool = path.join(resolveIn(pb, pb.toolsDir), 'master_lufs.py');
  if (!fs.existsSync(tool)) return { ok: false, note: 'sin herramienta de masterización en el playbook' };
  const tmp = path.join(project, 'out');
  const raw = path.join(tmp, 'mezcla.wav');
  const mastered = path.join(tmp, 'mezcla-master.wav');
  const ff = (args: string[]) => runCli('npx', ['remotion', 'ffmpeg', '-y', ...args], { cwd: project, timeoutMs: 10 * 60_000, signal });
  if ((await ff(['-i', video, '-vn', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', raw])).code !== 0) return { ok: false, note: 'no se pudo extraer el audio' };
  const py = await runCli('python', [tool, raw, mastered], { timeoutMs: 10 * 60_000, shell: false, signal });
  if (py.code !== 0) return { ok: false, note: 'falta Python para masterizar' };
  const join = await ff(['-i', video, '-i', mastered, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out]);
  return join.code === 0 ? { ok: true } : { ok: false, note: 'no se pudo unir el audio masterizado' };
}
