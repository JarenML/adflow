import { describe, expect, it } from 'vitest';
import { coverPlanSchema, coversPending, type LocalCover } from './covers';

const cover = (format: '9x16' | '4x5', mtimeMs: number): LocalCover => ({ format, file: `miniaturas/miniatura-${format}.jpg`, url: '', size: 1, mtimeMs });

describe('miniaturas', () => {
  it('asks for an upload until the images in the panel are the ones on disk', () => {
    const at = Date.parse('2026-12-03T15:00:00Z');
    expect(coversPending([], undefined)).toBe(false);
    expect(coversPending([cover('9x16', at)], undefined)).toBe(true);
    expect(coversPending([cover('9x16', at - 1000), cover('4x5', at - 500)], { status: 'review', uploaded: { version: 2, at: new Date(at).toISOString() } })).toBe(false);
    // Drawn again after uploading.
    expect(coversPending([cover('9x16', at + 1000)], { status: 'review', uploaded: { version: 2, at: new Date(at).toISOString() } })).toBe(true);
  });

  it('needs the copy and a prompt for each format', () => {
    const plan = {
      texto: { gancho: '¿Tu clínica no contesta?', destacado: ['no contesta'], beneficios: ['Responde al instante', 'Agenda citas', 'Tú decides'], cierre: 'Tu clínica atiende sola' },
      referencias: ['imagenes/escena_01.png'],
      prompts: { '9x16': 'A vertical social media cover poster '.repeat(3), '4x5': 'A 4:5 social media cover poster '.repeat(3) },
    };
    expect(coverPlanSchema.safeParse(plan).success).toBe(true);
    expect(coverPlanSchema.safeParse({ ...plan, prompts: { '9x16': plan.prompts['9x16'] } }).success).toBe(false);
    expect(coverPlanSchema.safeParse({ ...plan, texto: { ...plan.texto, beneficios: ['Solo uno'] } }).success).toBe(false);
  });
});
