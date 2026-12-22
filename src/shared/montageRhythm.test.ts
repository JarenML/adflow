import { describe, expect, it } from 'vitest';
import { frameDiffs, measureRhythm, RHYTHM_FPS, sceneSpans, tileGrid } from './montageRhythm';
import type { Scene } from './schemas';

const scene = (id: string, tipo: string, inicio: number, fin: number) => ({ id, tipo, inicio, fin }) as Scene;

/** Diffs at 12 fps: `moving` seconds of motion, then `still` seconds of nothing, per scene. */
const diffs = (parts: [number, number][]) => Float32Array.from(parts.flatMap(([v, s]) => Array<number>(Math.round(s * RHYTHM_FPS)).fill(v)));

describe('montage rhythm', () => {
  const script = [scene('S01', '2d_concepto', 0, 3), scene('S02', '2d_concepto', 3, 6), scene('logo', 'logo_estudio', 6, 8.5), scene('final', 'escena_final', 8.5, 14.86)];

  it('leaves out the logo and the closing scene, and prefers the montage times', () => {
    expect(sceneSpans(script, null).map((s) => s.id)).toEqual(['S01', 'S02']);
    const spans = sceneSpans(script, { total_s: 16, cortes: [4, 7, 9.5] });
    expect(spans).toEqual([
      { id: 'S01', start: 0, end: 4 },
      { id: 'S02', start: 4, end: 7 },
    ]);
  });

  it('flags a long hold and a mostly still video, not a lively one', () => {
    const spans = sceneSpans(script, null);
    const lively = measureRhythm(diffs([[3, 6]]), spans);
    expect(lively.warnings).toEqual([]);
    expect(lively.quiet).toBe(0);

    const stiff = measureRhythm(diffs([[3, 1], [0, 2], [3, 3]]), spans);
    expect(stiff.holdScene).toBe('S01');
    expect(stiff.warnings[0]).toMatch(/^S01 se queda quieta 2,0 s/);
  });

  it('measures frame changes and lays tiles out in a grid', () => {
    const f = new Uint8Array(90 * 160 * 2);
    f.fill(10, 90 * 160);
    expect(Array.from(frameDiffs(f))).toEqual([0, 10]);
    const g = tileGrid(new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 255]), 1, 1, 2);
    expect([g.width, g.height]).toEqual([2, 2]);
    expect(Array.from(g.rgba.slice(8, 12))).toEqual([0, 0, 255, 255]);
  });
});
