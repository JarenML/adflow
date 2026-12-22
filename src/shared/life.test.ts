import { expect, it } from 'vitest';
import { canHaveLife, lifeFile, lifeOn, lifePrompt, lifeScenes, MAX_LIFE } from './life';
import { imagePromptsSchema } from './schemas';

it('picks at most MAX_LIFE scenes, never clips or archive photos', () => {
  const all = ['S01', 'S02', 'S03', 'S04', 'S05', 'S06'].map((escena) => ({ escena, vida: {} }));
  expect(lifeScenes(all, (s) => s === 'S01')).toEqual(['S02', 'S03', 'S04']);
  expect(lifeScenes([{ escena: 'S01' }, { escena: 'S02', vida: {}, foto_archivo: 'old shop' }], () => false)).toEqual([]);
  expect(MAX_LIFE).toBe(3);
  expect([{}, { life: true }, { life: false }].map(lifeOn)).toEqual([true, true, false]);
});

it('names the second drawing and asks for the arm only when there is a gesture', () => {
  expect(lifeFile('images-9x16/01.png')).toBe('images-9x16/01-vida.png');
  expect(lifePrompt({})).toContain('including both arms');
  expect(lifePrompt({ brazo: 'Her right arm waves.' })).toContain('3) Her right arm waves.');
  expect(canHaveLife('ilustrado')).toBe(true);
  expect(canHaveLife('mascota')).toBe(false);
  expect(canHaveLife(undefined)).toBe(false);
});

it('a badly written «vida» never blocks the images', () => {
  const img = { escena: 'S01', archivo: 'images-9x16/01.png', prompt: 'a long enough prompt here' };
  const read = (vida: unknown) => imagePromptsSchema.parse({ imagenes: [{ ...img, vida }] }).imagenes[0].vida;
  expect(read({ boca: 'smiling', brazo: '' })).toEqual({ boca: 'smiling', brazo: undefined });
  expect(read(true)).toBeUndefined();
});
