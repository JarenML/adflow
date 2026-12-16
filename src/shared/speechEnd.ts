// Where a clip's speech ends, for MATERIAL.md: Claude cannot hear the clips, so without this it trims a
// talking clip to the times written in escenas.json (before the clip existed) and may cut the character
// mid-word. AdFlow measures the loudness of the clip's audio and tells Claude the last loud moment.

/** Frames of this length are measured (seconds). */
const FRAME_S = 0.05;
/** Loud = within this many dB of the clip's loudest frame (a voice; the room tone of a clip is far below). */
const BELOW_PEAK_DB = 24;
/** …and never quieter than this, whatever the peak (dBFS). */
const FLOOR_DB = -45;
/**
 * …and this far above the clip's own background (its quietest frames): a noisy room or a phone line
 * sits near peak − 24 dB and would read as a voice until the end (S02, Dec 2026: a false «frase cortada»).
 */
const ABOVE_NOISE_DB = 12;

const db = (rms: number) => (rms > 0 ? 20 * Math.log10(rms) : -Infinity);

/**
 * Pure: the second where the last loud stretch of the audio ends (the character's last word), or null
 * when the audio is silent. Seconds from the start of the samples.
 */
export function speechEnd(samples: Float32Array, sampleRate: number): number | null {
  const size = Math.max(1, Math.round(sampleRate * FRAME_S));
  const levels: number[] = [];
  for (let start = 0; start < samples.length; start += size) {
    const end = Math.min(samples.length, start + size);
    let sum = 0;
    for (let i = start; i < end; i++) sum += samples[i] * samples[i];
    levels.push(db(Math.sqrt(sum / (end - start))));
  }
  const peak = Math.max(...levels, -Infinity);
  if (!Number.isFinite(peak) || peak < FLOOR_DB) return null;
  // The background: the level of the quietest tenth of the frames.
  const sorted = levels.filter(Number.isFinite).sort((a, b) => a - b);
  const noise = sorted.length ? sorted[Math.floor(sorted.length * 0.1)] : -Infinity;
  // Never so high that a clip talking all the way through (its quiet tenth is voice too) reads as silent.
  const threshold = Math.min(Math.max(peak - BELOW_PEAK_DB, FLOOR_DB, noise + ABOVE_NOISE_DB), peak - 6);
  for (let i = levels.length - 1; i >= 0; i--) {
    if (levels[i] >= threshold) return Math.min(samples.length, (i + 1) * size) / sampleRate;
  }
  return null;
}

/** Margin after the last word before a cut, so it is not clipped (seconds). */
export const SPEECH_TAIL_S = 0.25;

/** Pure: what MATERIAL.md says after a clip's length about its speech. */
export function speechNote(end: number | null, duration: number | null): string {
  if (end === null) return ' · sin voz';
  if (duration !== null && end >= duration - 0.15) return ' · se habla hasta el final del clip: no lo recortes';
  const cut = duration !== null ? Math.min(duration, end + SPEECH_TAIL_S) : end + SPEECH_TAIL_S;
  return ` · se habla hasta ${end.toFixed(2)} s: no cortes el clip antes de ${cut.toFixed(2)} s`;
}

/** A voice this close to the end of the clip counts as cut (seconds: one measured frame). */
export const CUT_WINDOW_S = 0.05;

/**
 * Pure, paso Videos: a talking clip whose character is still talking when it ends (the line was cut),
 * or null. How long its scene lasts is not judged here: the montage gets where the speech ends
 * (MATERIAL.md) and makes room for it.
 */
export function clipSpeechProblem(end: number | null, duration: number): string | null {
  if (end === null || !duration) return null;
  // Talking in the last frame measured (0.05 s): the clip ended mid-word.
  if (end >= duration - CUT_WINDOW_S) return 'Posible corte: la voz llega al final del clip. Escúchalo.';
  return null;
}
