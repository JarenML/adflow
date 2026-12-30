import React from 'react';
import { Audio, Sequence, interpolate, staticFile, useVideoConfig } from 'remotion';
import { TAKES, VOICE_BY_SCENE } from './voz';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Sound effects per scene: [file in public/sfx, seconds after the scene starts, volume]. */
export const SFX_BY_SCENE: Record<string, [string, number, number][]> = {
  // s01: [['hit', 0, 0.6], ['pop', 0.2, 0.3]],   (archivos en public/sfx: herramientas/efectos_sintetizados.py)
};

export const SceneSfx: React.FC<{ scene: string }> = ({ scene }) => {
  const { fps } = useVideoConfig();
  return (
    <>
      {(SFX_BY_SCENE[scene] ?? []).map(([file, at, vol], i) => (
        <Sequence key={i} from={Math.round(at * fps)} layout="none">
          <Audio src={staticFile(`sfx/${file}.wav`)} volume={vol} />
        </Sequence>
      ))}
    </>
  );
};

const takeLength = (id: string) => {
  const t = TAKES[id] as { duration?: number; words: { t: number }[] };
  return t.duration ?? t.words[t.words.length - 1].t + 0.6;
};

const ALONE = 0.65; // music with no voice (drop)
const UNDER = 0.16; // music under the voice
// Pista de música del episodio en public/musica/; null = sin música.
export const MUSIC_FILE: string | null = null;

/** The music bed: it goes down under the voice and fades out at the end. */
export const Music: React.FC<{ scenes: { id: string; s: number }[] }> = ({ scenes }) => {
  const { fps, durationInFrames } = useVideoConfig();
  let start = 0;
  const voice: [number, number][] = [];
  for (const sc of scenes) {
    const v = VOICE_BY_SCENE[sc.id];
    if (v) voice.push([start + v.delay, start + v.delay + takeLength(v.take) / (v.rate ?? 1)]);
    start += sc.s;
  }
  const ramp = 0.25;
  const duck = (t: number) => {
    const under = Math.max(0, ...voice.map(([a, b]) => Math.min(interpolate(t, [a - ramp, a], [0, 1], clamp), interpolate(t, [b, b + ramp], [1, 0], clamp))));
    return ALONE - (ALONE - UNDER) * under;
  };
  const end = durationInFrames / fps;
  if (!MUSIC_FILE) return null;
  return <Audio src={staticFile(`musica/${MUSIC_FILE}`)} volume={(f) => duck(f / fps) * interpolate(f / fps, [end - 1.2, end], [1, 0], clamp)} />;
};
