// A low boom with a long tail (an «impact» effect: a click, then a 35–80 Hz tone pulsing for ~0.9 s)
// rumbles like a «brrr» on a phone speaker, and the montage used to pair it with a camera shake. It must
// never be in an episode (Lo que se dijo en la reunión, 1 Dec 2026: 0 s and 4 s). AdFlow measures the
// render and warns with the seconds where it hears one, so the person can fix it before approving.

/** Frames of this length are measured (seconds). */
const FRAME_S = 0.05;
/** Below this the sound is felt more than heard (Hz). */
const SUB_HZ = 55;
/** A frame rumbles when its sub-bass is this loud (dBFS)… */
const SUB_FLOOR_DB = -30;
/** …and is at most this far below the whole sound (dB): the sub-bass is what you hear. */
const SUB_SHARE_DB = -9;
/** A rumble lasts at least this long (seconds): a kick drum or a short impact does not. */
const MIN_S = 0.25;

const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);

/** Pure: where the audio rumbles, as [start, end] in seconds from the start of the samples. */
export function findRumble(samples: Float32Array, sampleRate: number): [number, number][] {
  // Three one-pole low-pass filters in a row: what is left is the sub-bass.
  const k = 1 - Math.exp((-2 * Math.PI * SUB_HZ) / sampleRate);
  const low = new Float32Array(samples.length);
  let a = 0;
  let b = 0;
  let c = 0;
  for (let i = 0; i < samples.length; i++) {
    a += k * (samples[i] - a);
    b += k * (a - b);
    c += k * (b - c);
    low[i] = c;
  }
  const size = Math.max(1, Math.round(sampleRate * FRAME_S));
  const minFrames = Math.ceil(MIN_S / FRAME_S - 1e-9);
  const out: [number, number][] = [];
  let run = 0;
  const close = (end: number) => {
    if (run >= minFrames) out.push([((end - run) * size) / sampleRate, Math.min(samples.length, end * size) / sampleRate]);
    run = 0;
  };
  const frames = Math.ceil(samples.length / size);
  for (let f = 0; f < frames; f++) {
    const start = f * size;
    const end = Math.min(samples.length, start + size);
    let all = 0;
    let sub = 0;
    for (let i = start; i < end; i++) {
      all += samples[i] * samples[i];
      sub += low[i] * low[i];
    }
    const subDb = db(Math.sqrt(sub / (end - start)));
    const allDb = db(Math.sqrt(all / (end - start)));
    if (subDb >= SUB_FLOOR_DB && subDb - allDb >= SUB_SHARE_DB) run++;
    else close(f);
  }
  close(frames);
  return out;
}

/** Pure: the rumbles as «4,00–4,45 s» for the log and for Claude. */
export function rumbleList(spans: [number, number][]): string {
  const s = (x: number) => x.toFixed(2).replace('.', ',');
  return spans.map(([a, b]) => `${s(a)}–${s(b)} s`).join(', ');
}
