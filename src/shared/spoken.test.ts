import { describe, expect, it } from 'vitest';
import { spoken } from './spoken';

describe('spoken', () => {
  it('spells the brand as the English AI', () => {
    expect(spoken('[shouting] ¡Robles punto a i! ¡Inteligencia artificial que impulsa tu negocio!')).toBe('[shouting] ¡Robles punto ei ai! ¡Inteligencia artificial que impulsa tu negocio!');
    expect(spoken('Pruébalo en Robles.AI hoy')).toBe('Pruébalo en Robles punto ei ai hoy');
    expect(spoken('Con Robles AI, sí')).toBe('Con Robles ei ai, sí');
    expect(spoken('robles punto ai')).toBe('robles punto ei ai');
  });
  it('leaves «IA» and the rest alone', () => {
    expect(spoken('La IA está impulsando el futuro del Perú.')).toBe('La IA está impulsando el futuro del Perú.');
    expect(spoken('Robles punto ei ai')).toBe('Robles punto ei ai');
  });
});
