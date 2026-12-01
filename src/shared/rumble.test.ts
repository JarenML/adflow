import { describe, expect, it } from 'vitest';
import { findRumble, rumbleList } from './rumble';

const RATE = 8000;

/** Audio made of [seconds, (t) => sample] stretches. */
function audio(parts: [number, (t: number) => number][]): Float32Array {
  const out: number[] = [];
  for (const [s, f] of parts) for (let i = 0; i < s * RATE; i++) out.push(f(i / RATE));
  return Float32Array.from(out);
}
const sine = (hz: number, amp: number) => (t: number) => amp * Math.sin(2 * Math.PI * hz * t);
const silence = () => 0;

describe('findRumble', () => {
  it('hears the 35 Hz boom of the old «hit» effect (0,9 s with a long tail)', () => {
    const boom = (t: number) => Math.sin(2 * Math.PI * 35 * t) * Math.exp(-t / 0.28) * 0.6;
    const spans = findRumble(audio([[1, silence], [0.9, boom], [1, silence]]), RATE);
    expect(spans).toHaveLength(1);
    expect(spans[0][0]).toBeCloseTo(1, 1);
    expect(spans[0][1] - spans[0][0]).toBeGreaterThanOrEqual(0.25);
  });

  it('a voice, a high sound or music with its bass under the rest is not a rumble', () => {
    const mix = (t: number) => sine(220, 0.3)(t) + sine(880, 0.2)(t) + sine(60, 0.05)(t);
    expect(findRumble(audio([[3, mix]]), RATE)).toEqual([]);
    expect(findRumble(audio([[3, sine(1800, 0.5)]]), RATE)).toEqual([]);
  });

  it('a short thud (under 0,25 s) is not a rumble', () => {
    const thud = (t: number) => Math.sin(2 * Math.PI * 40 * t) * 0.6;
    expect(findRumble(audio([[1, silence], [0.15, thud], [1, silence]]), RATE)).toEqual([]);
  });

  it('a quiet low hum (room tone) is not a rumble', () => {
    expect(findRumble(audio([[3, sine(40, 0.01)]]), RATE)).toEqual([]);
  });
});

describe('rumbleList', () => {
  it('lists the seconds the Spanish way', () => {
    expect(rumbleList([[0, 0.45], [4, 4.5]])).toBe('0,00–0,45 s, 4,00–4,50 s');
  });
});
