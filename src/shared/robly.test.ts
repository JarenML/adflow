import { describe, expect, it } from 'vitest';
import { mentionsRobly } from './robly';

describe('mentionsRobly', () => {
  it('finds Robly by name or as the robot, in the prompt or the description', () => {
    expect(mentionsRobly('Michi', 'Michi waves')).toBe(true);
    expect(mentionsRobly('Michi', 'A robot waves')).toBe(false);
    expect(mentionsRobly(undefined, 'A small glossy white robot assistant waves')).toBe(true);
    expect(mentionsRobly(undefined, undefined, 'Patricia le pregunta a Robly')).toBe(true);
    expect(mentionsRobly(undefined, 'ROBLY gives a thumbs up')).toBe(true);
  });

  it('leaves scenes without it alone', () => {
    expect(mentionsRobly(undefined, 'Patricia types at her desk', 'La oficina por la mañana')).toBe(false);
    expect(mentionsRobly(undefined, undefined, '')).toBe(false);
  });
});
