import { withBuiltinStyles } from './builtinStyles';
import { expect, test } from 'vitest';
import { plan25d, STYLE_GROUPS, VISUAL_STYLES } from './visualStyles';
import type { Scene } from './schemas';

const scene = (id: string, tipo: string, extra: Partial<Scene> & Record<string, unknown> = {}) => ({ id, tipo, inicio: 0, fin: 3, ...extra }) as Scene;

test('every style is in exactly one group of the picker', () => {
  expect(STYLE_GROUPS.flatMap((g) => g.styles).sort()).toEqual(VISUAL_STYLES.map((s) => s.id).sort());
});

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

test('stylesFor / forFormat: which styles a format can use and what a style adds', async () => {
  const { formatShape, formatList, forFormat, skippedSteps, playbookConfigSchema } = await import('./playbookConfig');
  const { stylesFor } = await import('./visualStyles');
  const fs = await import('node:fs');
  const cfg = withBuiltinStyles(playbookConfigSchema.parse(JSON.parse(fs.readFileSync('presets/robles-ai.playbook.json', 'utf8'))));
  const list = formatList(cfg);
  const f = (id: string) => list.find((x) => x.id === id);
  expect(stylesFor(formatShape(f('episodio')))).toEqual(['normal', 'cine']);
  expect(stylesFor(formatShape(f('presentador')))).toEqual(['normal']);
  // Informativo «Solo 2D» has no images: Isométrico draws, Cinemático is a look over any montage, Caricatura 3D, Cómic and Afiche bring their own images.
  expect(stylesFor(formatShape(f('informativo')))).toEqual(['normal', 'cine', 'iso', 'caricatura', 'ilustrado', 'minimal', 'palitos', 'desarme', 'mapa', 'realista', 'mascota', 'pixel', 'pizarra', 'comic', 'afiche', 'caricatura2d', 'tinta', 'terminal', 'plano', 'silueta', 'recortes', 'manguera', 'lowpoly', 'voxel', 'linograbado', 'risografia', 'escenario', 'maniqui', 'mural']);
  // Caricatura 3D brings its own images to a «Solo 2D»: only the clips stay skipped.
  expect(skippedSteps(cfg, 'informativo', {}, 'caricatura')).toEqual(['videos']);
  expect(skippedSteps(cfg, 'informativo', {}, 'comic')).toEqual(['videos']);
  expect(skippedSteps(cfg, 'informativo', {}, 'mural')).toEqual(['videos']);
  expect(skippedSteps(cfg, 'informativo', {}, 'caricatura2d')).toEqual([]);
  // After Preparación only the montage styles stay; none if the script was written for Isométrico.
  expect(stylesFor({}, { locked: true })).toEqual(['normal', '25d', '3d', 'cine']);
  expect(stylesFor({}, { locked: true, current: 'iso' })).toEqual([]);
  // Isométrico adds its section and drops images and videos in a video format…
  const iso = forFormat(cfg, 'informativo', { visual: 'mixto' }, 'iso');
  expect(iso.sections.script).toContain('estilo:15');
  expect(iso.script.kindCount.logo).toEqual([0, 0]);
  expect(skippedSteps(cfg, 'informativo', { visual: 'mixto' }, 'iso')).toEqual(['images', 'videos']);
  // …but the Episodio only takes Normal and Cinemático for now: Isométrico changes nothing there.
  expect(forFormat(cfg, 'episodio', {}, 'iso')).toEqual(forFormat(cfg, 'episodio'));
  expect(skippedSteps(cfg, 'episodio', {}, 'iso')).toEqual([]);
  // A style the format cannot use changes nothing.
  expect(forFormat(cfg, 'presentador', {}, 'caricatura')).toEqual(forFormat(cfg, 'presentador'));
});

test('styleUses says the same as the playbook: the tags match the steps each style really runs', async () => {
  const { formatShape, formatList, skippedSteps, playbookConfigSchema } = await import('./playbookConfig');
  const { stylesFor, styleUses } = await import('./visualStyles');
  const fs = await import('node:fs');
  const cfg = withBuiltinStyles(playbookConfigSchema.parse(JSON.parse(fs.readFileSync('presets/robles-ai.playbook.json', 'utf8'))));
  const uses = (id: string, options: Record<string, string>, style: (typeof VISUAL_STYLES)[number]['id']) =>
    styleUses(style, formatShape(formatList(cfg).find((f) => f.id === id), options)).map((u) => u.id);
  const cases: [string, Record<string, string>][] = [['episodio', {}], ['ranking', {}], ['reto', { quien: 'demo' }], ['informativo', { visual: 'solo-2d' }], ['informativo', { visual: 'mixto' }]];
  for (const [id, options] of cases) {
    for (const style of stylesFor(formatShape(formatList(cfg).find((f) => f.id === id), options))) {
      const skipped = skippedSteps(cfg, id, options, style);
      const got = uses(id, options, style);
      const at = `${id} ${JSON.stringify(options)} ${style}`;
      expect(got.includes('images'), at).toBe(!skipped.includes('images'));
      if (skipped.includes('videos')) expect(got, at).not.toContain('clips');
      if (cfg.styles[style]?.needsSteps?.includes('videos')) expect(got, at).toContain('clips');
    }
  }
  expect(uses('informativo', { visual: 'solo-2d' }, 'normal')).toEqual(['claude']);
  expect(uses('informativo', { visual: 'mixto' }, 'normal')).toEqual(['images', 'clips']);
  expect(uses('informativo', { visual: 'mixto' }, 'comic')).toEqual(['images']);
});
