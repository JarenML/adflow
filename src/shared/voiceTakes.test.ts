import { describe, expect, it } from 'vitest';
import { changedNarration, isStale, needsTake, parseTakes } from './voiceTakes';
import type { Scene } from './schemas';

const scene = (id: string, texto: string | null, tipo = 'real_imagen', quien = 'Narrador'): Scene =>
  ({ id, tipo, locucion: texto === null ? null : { quien, texto } }) as Scene;

describe('changed narration', () => {
  const before = [scene('S01', 'Una hora de reunión.'), scene('S02', 'Tres líneas de notas.'), scene('S03', null), scene('S04', 'Hola', 'real_clip', 'Camila')];

  it('names only the scenes whose narrator line changed', () => {
    const after = [scene('S01', ' Una  hora de reunión. '), scene('S02', 'Solo tres líneas.'), scene('S03', null), scene('S04', 'Chau', 'real_clip', 'Camila')];
    expect(changedNarration(before, after)).toEqual(['S02']);
  });

  it('counts a line added or removed, and ignores the logo and the closing', () => {
    const after = [scene('S01', 'Una hora de reunión.'), scene('S03', 'Ahora habla.'), scene('logo', 'x', 'logo_estudio'), scene('fin', 'x', 'final')];
    expect(changedNarration(before, after)).toEqual(['S03', 'S02']);
    expect(changedNarration(before, before)).toEqual([]);
  });
});

describe('voice takes', () => {
  it('marks a take whose text changed in the script', () => {
    expect(isStale('Robly la prepara.', true, 'Robly deja la cita lista.')).toBe(true);
    expect(isStale('Robly la prepara.', true, '  Robly  la prepara. ')).toBe(false);
    // No audio, or an older take with no record: nothing to compare.
    expect(isStale('Robly la prepara.', false, 'Otra cosa')).toBe(false);
    expect(isStale('Robly la prepara.', true, undefined)).toBe(false);
  });

  it('a changed line needs a new take like a line without audio', () => {
    expect(needsTake({ file: 'n01.wav' })).toBe(false);
    expect(needsTake({ file: 'n01.wav', stale: true })).toBe(true);
    expect(needsTake({})).toBe(true);
  });

  it('reads the record and survives a damaged file', () => {
    expect(parseTakes('{"n01":"Hola","n02":3}')).toEqual({ n01: 'Hola' });
    expect(parseTakes('no es json')).toEqual({});
    expect(parseTakes('[1]')).toEqual({});
    expect(parseTakes(null)).toEqual({});
  });
});
