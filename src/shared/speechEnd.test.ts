import { describe, expect, it } from 'vitest';
import { speechEnd, speechNote } from './speechEnd';

const RATE = 1000;

/** Audio made of [seconds, amplitude] stretches (a sine, so its level is steady). */
function audio(parts: [number, number][]): Float32Array {
  const out: number[] = [];
  for (const [s, amp] of parts) for (let i = 0; i < s * RATE; i++) out.push(amp * Math.sin(i * 0.7));
  return Float32Array.from(out);
}

describe('speechEnd', () => {
  it('ends where the voice ends, ignoring the quiet room tone after it', () => {
    const a = audio([[0.5, 0.002], [5.85, 0.5], [1.65, 0.004]]);
    expect(speechEnd(a, RATE)).toBeCloseTo(6.35, 1);
  });

  it('a voice up to the last frame ends at the end of the clip', () => {
    expect(speechEnd(audio([[1, 0.002], [7, 0.4]]), RATE)).toBeCloseTo(8, 1);
  });

  it('silence has no speech', () => {
    expect(speechEnd(audio([[8, 0]]), RATE)).toBeNull();
    expect(speechEnd(audio([[8, 0.001]]), RATE)).toBeNull();
  });
});

describe('speechNote', () => {
  it('says until when not to cut', () => {
    expect(speechNote(6.85, 8)).toBe(' · se habla hasta 6.85 s: no cortes el clip antes de 7.10 s');
  });
  it('never asks for more than the clip has', () => {
    expect(speechNote(7.9, 8)).toBe(' · se habla hasta el final del clip: no lo recortes');
  });
  it('no voice', () => {
    expect(speechNote(null, 8)).toBe(' · sin voz');
  });
});
