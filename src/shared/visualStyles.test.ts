import { expect, test } from 'vitest';
import { plan25d } from './visualStyles';
import type { Scene } from './schemas';

const scene = (id: string, tipo: string, extra: Partial<Scene> & Record<string, unknown> = {}) => ({ id, tipo, inicio: 0, fin: 3, ...extra }) as Scene;

test('one clip per real image, moves rotate and the last pulls back', () => {
  const plan = plan25d([
    scene('S01', 'real_clip', { imagen: 'images-9x16/01.png' }),
    scene('S02', 'real_imagen', { imagen: 'images-9x16/02.png' }),
    scene('S03', '2d_demo'),
    scene('S04', 'real_imagen', { imagen: 'images-9x16/04.png', fin: 6 }),
    scene('S05', 'real_imagen', { imagen: 'images-9x16/05.png' }),
  ]);
  expect(plan.map((c) => [c.sceneId, c.move, c.seconds])).toEqual([
    ['S02', 'empuje', 4.5],
    ['S04', 'paneo', 7.5],
    ['S05', 'alejar', 4.5],
  ]);
});

test('the script can pick the move; an unknown one falls back', () => {
  const plan = plan25d([
    scene('S01', 'real_imagen', { imagen: 'a.png', movimiento_25d: 'orbita' }),
    scene('S02', 'real_imagen', { imagen: 'b.png', movimiento_25d: 'volar' }),
  ]);
  expect(plan.map((c) => c.move)).toEqual(['orbita', 'alejar']);
});

test('short scenes still get at least 4 s', () => {
  expect(plan25d([scene('S01', 'real_imagen', { imagen: 'a.png', fin: 1 })])[0].seconds).toBe(4);
});

test('styleApplies / formatSkips: a chosen option replaces the format list; no images means no style', async () => {
  const { formatSkips, formatList, playbookConfigSchema } = await import('./playbookConfig');
  const { styleApplies } = await import('./visualStyles');
  const fs = await import('node:fs');
  const cfg = playbookConfigSchema.parse(JSON.parse(fs.readFileSync('presets/robles-ai.playbook.json', 'utf8')));
  const list = formatList(cfg);
  const f = (id: string) => list.find((x) => x.id === id);
  expect(styleApplies(formatSkips(f('episodio')))).toBe(true);
  expect(styleApplies(formatSkips(f('isometrico')))).toBe(false);
  expect(styleApplies(formatSkips(f('presentador')))).toBe(false);
  const info = f('informativo')!;
  const conImagenes = info.options[0].choices.find((c) => !c.skipSteps?.includes('images'))!;
  expect(styleApplies(formatSkips(info, { [info.options[0].id]: conImagenes.id }))).toBe(true);
});
