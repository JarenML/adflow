import { describe, expect, it } from 'vitest';
import { minimalCoverHtml, minimalPlanProblems, minimalPlanSchema, splitClosing, splitTitle, variantSpecs } from './minimalCover';

const plan = minimalPlanSchema.parse({
  texto: {
    gancho: '¿Se te acabó la vacuna en plena campaña?',
    destacado: 'en plena campaña',
    cierre: 'Pide a tiempo. *Ni te falta ni te sobra.*',
    cta: ['Pruébalo gratis', 'en la web'],
    subtitulo: 'Pronóstico de demanda · demo gratis',
  },
  personas: [
    { imagen: 'imagenes/escena_02.png', cara: { x: 0.3, y: 0.25, ancho: 0.18 } },
    { video: 'clips/persona.mp4', t: 4.5 },
  ],
  pantalla: { imagen: 'imagenes/escena_05.png', recorte: [10, 20, 300, 400] },
});

describe('miniaturas minimalistas', () => {
  it('splits the closing and the highlighted end of a title', () => {
    expect(splitClosing('Pide a tiempo. *Ni te falta ni te sobra.*')).toEqual(['Pide a tiempo.', 'Ni te falta ni te sobra.']);
    expect(splitClosing('Sin asteriscos')).toEqual(['Sin asteriscos', '']);
    expect(splitTitle('¿Se te acabó la vacuna en plena campaña?', 'EN PLENA campaña')).toEqual({ pre: '¿Se te acabó la vacuna', hl: 'en plena campaña?' });
    // The highlight is the whole title: it goes in white.
    expect(splitTitle('Todo destacado', 'Todo destacado')).toEqual({ pre: 'Todo destacado', hl: '' });
  });

  it('makes A with the hook and B with the closing, one picture of the person each', () => {
    const v = variantSpecs(plan);
    expect(v.map((x) => [x.variant, x.title.hl, x.bottom[0], x.persona])).toEqual([
      ['A', 'en plena campaña?', 'Pide a tiempo.', 0],
      ['B', 'Ni te falta ni te sobra.', 'Pruébalo gratis', 1],
    ]);
    // With one picture of the person every variation uses it.
    expect(variantSpecs({ ...plan, personas: [plan.personas[0]] }).every((x) => x.persona === 0)).toBe(true);
  });

  it('rejects a picture without a source, a video without its second, and missing files', () => {
    expect(minimalPlanSchema.safeParse({ ...plan, pantalla: { recorte: [0, 0, 1, 1] } }).success).toBe(false);
    expect(minimalPlanSchema.safeParse({ ...plan, personas: [{ video: 'a.mp4' }] }).success).toBe(false);
    expect(minimalPlanSchema.safeParse({ ...plan, acento: 'cyan' }).success).toBe(false);
    expect(minimalPlanProblems(plan, (f) => f !== 'clips/persona.mp4')).toEqual(['personas[1]: no existe clips/persona.mp4']);
    expect(minimalPlanProblems({ ...plan, texto: { ...plan.texto, destacado: 'otra cosa' } }, () => true)).toHaveLength(1);
  });

  it('builds a page that cannot be broken by the texts', () => {
    const html = minimalCoverHtml({
      format: '4x5',
      spec: { ...variantSpecs(plan)[0], title: { pre: '</script><b>x', hl: '' } },
      subtitle: '',
      accent: '#22D3EE',
      persona: { src: 'file:///a.png', cara: null },
      screen: null,
      sticker: null,
      logo: null,
      brand: 'Marca',
    });
    expect(html).toContain('width:1080px;height:1350px');
    expect(html).not.toContain('</script><b>');
    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });
});
