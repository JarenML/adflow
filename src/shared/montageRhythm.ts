// Ritmo del montaje: how much of each scene of the rendered video stands still. AdFlow decodes the
// video small and gray (RHYTHM_W × RHYTHM_H at RHYTHM_FPS) and compares each frame with the previous
// one. A scene that is mostly still, or holds still for long, reads as a slide. It only warns: the
// person decides whether Claude fixes it. Pure, so it can be tested without a video.
//
// Calibrated on 8 rendered episodes (Dec 2026): inside a scene the longest hold was 1.5 s at most (the
// 4–5 s holds were the closing template, which is not measured), and the stiller videos had 47–62 % of
// quiet frames against 0–19 % in the livelier ones.
import { sceneDuration, sceneKind, type Scene } from './schemas';
import type { MusicTimes } from './music';

export const RHYTHM_W = 90;
export const RHYTHM_H = 160;
export const RHYTHM_FPS = 12;
/** Mean change between two frames (0–255) below which the picture counts as still. */
export const QUIET_DIFF = 0.5;
/** ponytail: fixed limits from the calibration above; move them to Ajustes if the team wants to tune them. */
export const HOLD_MAX_S = 1.5;
export const SCENE_QUIET_MAX = 0.6;
export const VIDEO_QUIET_MAX = 0.45;
/** Spread of the scene lengths (standard deviation ÷ mean) under which they feel all the same. */
export const LENGTH_CV_MIN = 0.2;
/** One frame of the contact sheet every this many seconds. */
export const SHEET_EVERY_S = 1.5;

export interface SceneSpan {
  id: string;
  start: number;
  end: number;
}

export interface RhythmScene extends SceneSpan {
  /** Share of the scene that stands still (0–1). */
  quiet: number;
  /** Longest still stretch, in seconds. */
  holdS: number;
}

export interface RhythmReport {
  /** Share of quiet frames over the measured scenes (0–1). */
  quiet: number;
  holdS: number;
  holdScene: string | null;
  /** Spread of the scene lengths, null with fewer than 4 scenes. */
  lengthCv: number | null;
  scenes: RhythmScene[];
  /** What to look at, in plain words; empty when the montage is fine. */
  warnings: string[];
}

/**
 * The seconds of every scene but the logo and the closing scene (fixed templates). The montage's own
 * times (tiempos.json, written by Claude while assembling) win when they have one cut per scene;
 * otherwise the script's times.
 */
export function sceneSpans(scenes: Scene[], times: MusicTimes | null): SceneSpan[] {
  let starts: number[];
  let total: number;
  if (times?.cortes && times.cortes.length === scenes.length - 1) {
    starts = [0, ...times.cortes];
    total = times.total_s;
  } else {
    starts = [];
    let t = 0;
    for (const s of scenes) {
      starts.push(typeof s.inicio === 'number' ? s.inicio : t);
      t = (typeof s.inicio === 'number' ? s.inicio : t) + sceneDuration(s);
    }
    total = t;
  }
  return scenes
    .map((s, i) => ({ id: s.id, start: starts[i], end: starts[i + 1] ?? total, kind: sceneKind(s.tipo) }))
    .filter((s) => s.kind !== 'logo' && s.kind !== 'final' && s.end > s.start)
    .map(({ id, start, end }) => ({ id, start, end }));
}

/** Mean absolute change of every frame against the previous one (the first is 0). */
export function frameDiffs(frames: Uint8Array, w = RHYTHM_W, h = RHYTHM_H): Float32Array {
  const size = w * h;
  const n = Math.floor(frames.length / size);
  const out = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    let sum = 0;
    for (let a = (i - 1) * size, b = i * size, k = 0; k < size; k++) sum += Math.abs(frames[a + k] - frames[b + k]);
    out[i] = sum / size;
  }
  return out;
}

const pct = (x: number) => `${Math.round(x * 100)} %`;
const secs = (x: number) => `${x.toFixed(1).replace('.', ',')} s`;

export function measureRhythm(diffs: Float32Array, spans: SceneSpan[], fps = RHYTHM_FPS): RhythmReport {
  const scenes: RhythmScene[] = [];
  let quietFrames = 0;
  let frames = 0;
  for (const s of spans) {
    // From the second frame of the scene: the first one compares with the scene before (the cut).
    const from = Math.ceil(s.start * fps) + 1;
    const to = Math.min(diffs.length, Math.floor(s.end * fps));
    let still = 0;
    let run = 0;
    let best = 0;
    for (let i = from; i < to; i++) {
      if (diffs[i] < QUIET_DIFF) {
        still++;
        best = Math.max(best, ++run);
      } else run = 0;
    }
    const len = Math.max(0, to - from);
    quietFrames += still;
    frames += len;
    scenes.push({ ...s, quiet: len ? still / len : 0, holdS: best / fps });
  }
  const quiet = frames ? quietFrames / frames : 0;
  const longest = scenes.reduce<RhythmScene | null>((a, s) => (!a || s.holdS > a.holdS ? s : a), null);
  const lengths = spans.map((s) => s.end - s.start);
  const mean = lengths.reduce((a, b) => a + b, 0) / (lengths.length || 1);
  const lengthCv = lengths.length >= 4 && mean > 0 ? Math.sqrt(lengths.reduce((a, l) => a + (l - mean) ** 2, 0) / lengths.length) / mean : null;

  const warnings: string[] = [];
  for (const s of scenes) {
    if (s.holdS > HOLD_MAX_S) warnings.push(`${s.id} se queda quieta ${secs(s.holdS)} seguidos`);
    else if (s.quiet > SCENE_QUIET_MAX) warnings.push(`${s.id} casi no se mueve (quieta el ${pct(s.quiet)} del tiempo)`);
  }
  if (quiet > VIDEO_QUIET_MAX) warnings.push(`El video está quieto el ${pct(quiet)} del tiempo (meta: ${pct(VIDEO_QUIET_MAX)} o menos)`);
  if (lengthCv !== null && lengthCv < LENGTH_CV_MIN) warnings.push('Las escenas duran casi lo mismo: se siente como diapositivas');
  return { quiet, holdS: longest?.holdS ?? 0, holdScene: longest && longest.holdS > 0 ? longest.id : null, lengthCv, scenes, warnings };
}

/** RGB tiles (tw × th each, in order) laid out as an RGBA grid of `cols` columns, for the contact sheet. */
export function tileGrid(rgb: Uint8Array, tw: number, th: number, cols: number): { rgba: Uint8Array; width: number; height: number } {
  const n = Math.floor(rgb.length / (tw * th * 3));
  const rows = Math.max(1, Math.ceil(n / cols));
  const width = tw * Math.min(cols, Math.max(1, n));
  const height = th * rows;
  const rgba = new Uint8Array(width * height * 4);
  for (let t = 0; t < n; t++) {
    const ox = (t % cols) * tw;
    const oy = Math.floor(t / cols) * th;
    for (let y = 0; y < th; y++)
      for (let x = 0; x < tw; x++) {
        const src = ((t * th + y) * tw + x) * 3;
        const dst = ((oy + y) * width + ox + x) * 4;
        rgba[dst] = rgb[src];
        rgba[dst + 1] = rgb[src + 1];
        rgba[dst + 2] = rgb[src + 2];
        rgba[dst + 3] = 255;
      }
  }
  return { rgba, width, height };
}
