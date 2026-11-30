import { describe, expect, it } from 'vitest';
import { heygenLineCredits, lineCredits, planHeygenRun, planVoiceRun } from './voiceCredits';

describe('voice credit limit', () => {
  it('one credit per character (eleven_v3)', () => {
    expect(lineCredits('Y vuelven las mismas preguntas.')).toBe(31);
  });

  it('every line fits under a big enough limit', () => {
    expect(planVoiceRun(['a'.repeat(100), 'b'.repeat(50)], 1000)).toEqual({ total: 150, allowed: 150, fits: 2 });
  });

  it('stops at the first line that would pass the limit, never later ones', () => {
    // 100 fits, 80 would make 180 > 150: stops there even though the 20 after it would fit.
    expect(planVoiceRun(['a'.repeat(100), 'b'.repeat(80), 'c'.repeat(20)], 150)).toEqual({ total: 200, allowed: 100, fits: 1 });
  });

  it('a limit exactly at the total lets everything through', () => {
    expect(planVoiceRun(['a'.repeat(60), 'b'.repeat(40)], 100).fits).toBe(2);
  });

  it('HeyGen charges every request: at least 1 premium credit per line', () => {
    expect(heygenLineCredits('Ahí está: doce de marzo.')).toBe(1);
    expect(heygenLineCredits('a'.repeat(1000))).toBe(1);
    expect(heygenLineCredits('a'.repeat(1001))).toBe(2);
  });

  it('HeyGen limit counts credits per line: 10 short lines need 10, a limit of 2 sends 2', () => {
    const lines = Array.from({ length: 10 }, (_, i) => `Frase corta ${i}`);
    expect(planHeygenRun(lines, 2)).toMatchObject({ credits: 10, allowedCredits: 2, fits: 2 });
    expect(planHeygenRun(lines, 10).fits).toBe(10);
    expect(planHeygenRun(['a'.repeat(400)], 0).fits).toBe(0);
  });

  it('a zero limit sends nothing', () => {
    expect(planVoiceRun(['hola'], 0)).toEqual({ total: 4, allowed: 0, fits: 0 });
  });
});
