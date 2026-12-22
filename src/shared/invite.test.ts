import { describe, expect, it } from 'vitest';
import preset from '../../presets/robles-ai.playbook.json';
import { invitePattern } from './invite';

const OLD = 'pru[eé]ba[^"]{0,60}robles punto';
const ok = (text: string) => new RegExp(invitePattern(OLD), 'i').test(JSON.stringify([{ locucion: { texto: text } }]).toLowerCase());

describe('invitePattern', () => {
  it('takes an invitation to know more or to try a demo', () => {
    for (const t of ['¿Quieres conocer más? Únete a Robles punto ei ai.', 'Encuentra más información en Robles.AI.', 'Prueba la demo de transcripción en robles punto ei ai.', 'Si quieres verlo en tu negocio, conversemos: Robles punto ei ai.']) expect(ok(t), t).toBe(true);
  });
  it('the sign-off alone is not an invitation', () => {
    expect(ok('¡Robles punto a i! ¡Inteligencia artificial que impulsa tu negocio!')).toBe(false);
  });
  it('leaves the other checks alone, and the preset has the new one', () => {
    expect(invitePattern('coment')).toBe('coment');
    expect(JSON.stringify(preset)).not.toContain(JSON.stringify(OLD).slice(1, -1));
    expect(JSON.stringify(preset)).toContain(JSON.stringify(invitePattern(OLD)).slice(1, -1));
  });
});
