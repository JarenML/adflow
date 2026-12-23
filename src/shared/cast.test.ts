import { describe, expect, it } from 'vitest';
import { castVoices, characterLine, overlapProblems, silentProblems } from './cast';
import type { Scene, Script } from './schemas';
import { changedNarration } from './voiceTakes';

const scene = (o: Record<string, unknown>) => ({ inicio: 0, fin: 4, tipo: 'real_imagen', ...o }) as unknown as Scene;
const script = (...escenas: Scene[]) => ({ escenas }) as Script;

describe('characterLine', () => {
  const line = { quien: 'Diego', texto: 'Sirve hasta para vender llantas.' };
  it('voices a balloon, and a clip only in the talking styles', () => {
    expect(characterLine(scene({ id: 'S03', dialogo: { ...line, voz: 'hombre' } }), false)).toEqual({ who: 'Diego', text: line.texto, gender: 'male' });
    expect(characterLine(scene({ id: 'S02', tipo: 'real_clip', dialogo: line }), false)).toBeNull();
    expect(characterLine(scene({ id: 'S02', tipo: 'real_clip', dialogo: line }), true)?.who).toBe('Diego');
  });
  it('reads the gender of an older script in the description', () => {
    const people = { Marisol: '45-year-old woman, red headband', Diego: '22-year-old man' };
    expect(characterLine(scene({ id: 'S', dialogo: { quien: 'Marisol', texto: 'Hola' } }), true, people)?.gender).toBe('female');
    expect(characterLine(scene({ id: 'S', dialogo: { quien: 'Diego', texto: 'Hola' } }), true, people)?.gender).toBe('male');
    expect(characterLine(scene({ id: 'S', dialogo: { quien: 'Patricia', texto: 'Hola' } }), true, { Patricia: 'Patricia, 36, the accountant' })?.gender).toBe('female');
    expect(characterLine(scene({ id: 'S', dialogo: { quien: 'Carmen', texto: 'Hola' } }), true)?.gender).toBeUndefined();
  });
});

describe('silentProblems', () => {
  it('flags a scene with no voice, but not a beat, the logo or the closing', () => {
    const p = silentProblems(
      script(
        scene({ id: 'S01', locucion: { quien: 'Narrador', texto: 'Hola' } }),
        scene({ id: 'S02', dialogo: { quien: 'Ana', texto: 'Hola' } }),
        scene({ id: 'S03', texto_pantalla: ['Grito: «¡¿LLANTAS?!»'] }),
        scene({ id: 'S04', fin: 1.2 }),
        scene({ id: 'S05', locucion: { quien: 'Ana', texto: 'Hola' } }),
        scene({ id: 'logo', tipo: 'logo_estudio' }),
        scene({ id: 'final', tipo: 'escena_final' }),
      ),
    );
    expect(p.map((x) => x.slice(0, 3))).toEqual(['S03', 'S05']);
  });
});

it('overlapProblems: the narrator and a character need room for both, and never share a clip', () => {
  const both = (id: string, fin: number, tipo = 'real_imagen') =>
    scene({ id, fin, tipo, locucion: { quien: 'Narrador', texto: '[serious] Es como un empleado nuevo: sin detalles, adivina.' }, dialogo: { quien: 'Diego', texto: '¿No era para una boda?' } });
  const p = overlapProblems(script(both('S01', 4), both('S02', 6), both('S03', 4, 'real_clip'), scene({ id: 'S04', dialogo: { quien: 'Diego', texto: 'Hola' } })));
  expect(p.map((x) => x.slice(0, 3))).toEqual(['S01', 'S03']);
});

describe('castVoices', () => {
  const v = (id: string, gender?: string, language = 'es') => ({ id, name: id, gender, language });
  const narrator = { provider: 'heygen-voice', voiceId: 'alonso', voiceName: 'Alonso' };
  const voices = [v('clon'), v('rocio', 'female'), v('alonso', 'male'), v('john', 'male', 'en'), v('emiliano', 'male'), v('paola', 'female')];
  const ids = (c: ReturnType<typeof castVoices>) => Object.values(c).map((x) => x.voiceId);

  it('gives each one a Spanish voice of their gender, never the narrator’s nor a repeated one', () => {
    expect(ids(castVoices([{ who: 'Marisol', gender: 'female' }, { who: 'Diego', gender: 'male' }, { who: 'Carmen', gender: 'female' }], voices, narrator))).toEqual(['rocio', 'emiliano', 'paola']);
  });
  it('keeps what was chosen, unless the narrator now has that voice or the provider changed', () => {
    const who = [{ who: 'Marisol', gender: 'female' as const }];
    const saved = { Marisol: { ...narrator, voiceId: 'paola' } };
    expect(ids(castVoices(who, voices, narrator, saved))).toEqual(['paola']);
    expect(ids(castVoices(who, voices, { ...narrator, voiceId: 'paola' }, saved))).toEqual(['rocio']);
    expect(ids(castVoices(who, voices, { ...narrator, provider: 'edge-tts' }, saved))).toEqual(['rocio']);
  });
  it('falls back to the narrator without a voice list', () => {
    expect(castVoices([{ who: 'Ana' }], [], narrator).Ana).toEqual(narrator);
  });
});

it('a changed balloon line counts as changed narration', () => {
  const s = (texto: string) => [scene({ id: 'S03', dialogo: { quien: 'Diego', texto } })];
  expect(changedNarration(s('Uno'), s('Dos'))).toEqual(['S03']);
});
