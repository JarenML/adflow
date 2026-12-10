import { describe, expect, it } from 'vitest';
import { coverItems, coverPlanSchema, coversPending, type CoverCandidate, type CoverState } from './covers';

const c = (variant: CoverCandidate['variant'], format: '9x16' | '4x5', hash: string): CoverCandidate => ({ variant, format, file: `${variant}-${format}.jpg`, url: '', hash });
const all = [c('ilustrada', '9x16', 'i9'), c('ilustrada', '4x5', 'i4'), c('A', '9x16', 'a9'), c('A', '4x5', 'a4'), c('B', '9x16', 'b9'), c('B', '4x5', 'b4')];

describe('miniaturas', () => {
  it('treats each miniatura as its two formats, and asks until every one made is in the panel', () => {
    // Nothing sent: all three are pending.
    expect(coversPending(coverItems(all, undefined)).map((i) => i.variant)).toEqual(['ilustrada', 'A', 'B']);
    // Codex's and A sent (A last: the panel's cover): B is still missing.
    const state: CoverState = {
      status: 'review',
      current: 'A',
      sent: { ilustrada: { version: 1, at: '2026-12-10T10:00:00Z', hash: 'i9:i4' }, A: { version: 2, at: '2026-12-10T11:00:00Z', hash: 'a9:a4' } },
    };
    const items = coverItems(all, state);
    expect(items.map((i) => [i.variant, i.status, i.current])).toEqual([
      ['ilustrada', 'sent', false],
      ['A', 'sent', true],
      ['B', 'new', false],
    ]);
    expect(coversPending(items).map((i) => i.variant)).toEqual(['B']);
    // A made again after sending it: it has to go again.
    expect(coverItems([...all.slice(0, 2), c('A', '9x16', 'a9-new'), c('A', '4x5', 'a4')], state).find((i) => i.variant === 'A')?.status).toBe('changed');
  });

  it('cannot send a miniatura with one format missing', () => {
    const items = coverItems([c('B', '9x16', 'b9')], undefined);
    expect(items[0].complete).toBe(false);
    expect(coversPending(items)).toEqual([]);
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
