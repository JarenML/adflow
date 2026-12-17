import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { dialogueProblems, longClipProblems, tooManyClipsProblem, sceneDuration, sceneKind, sceneNarration, scriptSchema } from './schemas';
import { checkScript, playbookConfigSchema } from './playbookConfig';
import preset from '../../presets/robles-ai.playbook.json';

describe('scene helpers', () => {
  it('derives kind, duration and narration', () => {
    expect(sceneKind('real_clip')).toBe('real');
    expect(sceneKind('2d_demo')).toBe('2d');
    expect(sceneKind('logo_estudio')).toBe('logo');
    expect(sceneKind('escena_final')).toBe('final');
    expect(sceneDuration({ id: 'a', tipo: 'real_imagen', inicio: 3, fin: 7.5 })).toBe(4.5);
    expect(sceneDuration({ id: 'logo', tipo: 'logo_estudio' })).toBe(2.5);
    expect(sceneNarration({ id: 'a', tipo: 'x', locucion: { quien: 'Narrador', tono: '[warm]', texto: 'Hola' } })?.text).toBe('Hola');
    expect(sceneNarration({ id: 'a', tipo: 'x', locucion: null })).toBeNull();
  });
});

// A finished episode made by hand must pass the same contract AdFlow asks Claude for.
const real = path.resolve(__dirname, '../../../robles.ai/creative/social/inmobiliarias/episodio-01-9-consultas/escenas.json');

describe.skipIf(!fs.existsSync(real))('real episode', () => {
  it('parses and passes the structural checks', () => {
    const parsed = scriptSchema.safeParse(JSON.parse(fs.readFileSync(real, 'utf8')));
    expect(parsed.success).toBe(true);
    const checks = Object.fromEntries(checkScript(parsed.data!, playbookConfigSchema.parse(preset)).map((c) => [c.id, c.ok]));
    expect(checks.hook).toBe(true);
    expect(checks['kind-logo']).toBe(true);
    expect(checks.last).toBe(true);
    expect(checks['count-2d']).toBe(true);
  });
});

describe('longClipProblems', () => {
  const script = (escenas: { id: string; tipo: string; inicio: number; fin: number }[]) => scriptSchema.parse({ escenas });
  it('flags clip scenes longer than 4 s, and only those', () => {
    const p = longClipProblems(
      script([
        { id: 'S01', tipo: 'real_clip', inicio: 0, fin: 4 },
        { id: 'S02', tipo: 'real_clip', inicio: 4, fin: 9.5 },
        { id: 'S03', tipo: 'real_imagen', inicio: 9.5, fin: 16 },
      ]),
    );
    expect(p).toHaveLength(1);
    expect(p[0]).toMatch(/^S02:/);
  });
});

describe('tooManyClipsProblem', () => {
  const script = (tipos: string[]) => scriptSchema.parse({ escenas: tipos.map((tipo, i) => ({ id: `S0${i + 1}`, tipo, inicio: i * 4, fin: i * 4 + 4 })) });
  it('accepts up to 3 clips', () => {
    expect(tooManyClipsProblem(script(['real_clip', 'real_clip', 'real_imagen', 'real_clip', '2d_demo']))).toBeNull();
  });
  it('flags a 4th clip, naming them all and the playbook order', () => {
    const p = tooManyClipsProblem(script(['real_clip', 'real_clip', 'real_imagen', 'real_clip', 'real_clip']));
    expect(p).toMatch(/4 escenas real_clip \(S01, S02, S04, S05\)/);
    expect(p).toMatch(/gancho.*costo.*espejo/);
  });
});

describe('dialogueProblems', () => {
  const scene = (texto: string, fin: number, tipo = 'real_clip') => scriptSchema.parse({ escenas: [{ id: 'S08', tipo, inicio: 0, fin, dialogo: { quien: 'Carlos', texto } }] });
  it('accepts a short line in a full 4 s clip', () => {
    expect(dialogueProblems(scene('¡Rocky ya tiene cita!', 4))).toEqual([]);
  });
  it('flags a line that does not fit and a scene shorter than the clip (the «Rocky tiene ci…» case)', () => {
    const p = dialogueProblems(scene('¡Me contestaron al instante! Rocky tiene cita mañana.', 3.5));
    expect(p[0]).toMatch(/^S08: la frase del personaje tiene 8 palabras/);
    expect(p[1]).toMatch(/^S08: es un clip con diálogo y dura 3.50 s; debe durar 4 s/);
  });
  it('leaves scenes that are not clips alone', () => {
    expect(dialogueProblems(scene('Una frase larga que dice el narrador sobre la imagen fija', 2, 'real_imagen'))).toEqual([]);
  });
});
