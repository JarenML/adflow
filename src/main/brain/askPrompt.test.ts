import { describe, expect, it } from 'vitest';
import type { EpisodeState } from '@shared/types';
import { STEP_IDS } from '@shared/types';
import { askSystemPrompt } from './askPrompt';

const episode = {
  title: 'Nadie escucha el audio',
  serie: 'Centros de estética',
  dir: 'C:/episodios/ep01',
  providers: { brain: 'claude-cli', image: 'codex-cli', video: 'elevenlabs-mcp', voice: 'heygen-voice', music: 'none' },
  steps: Object.fromEntries(STEP_IDS.map((id) => [id, { status: id === 'prep' || id === 'script' ? 'approved' : id === 'images' ? 'review' : 'locked' }])),
} as unknown as EpisodeState;

describe('askSystemPrompt', () => {
  const prompt = askSystemPrompt({ episode, step: 'images', playbookName: 'Robly', playbookText: '§2 Imágenes: una por escena.' });

  it('says Claude only answers and cannot change anything', () => {
    expect(prompt).toContain('MODO PREGUNTAS');
    expect(prompt).toContain('No puedes cambiar nada');
    expect(prompt).toContain('«Pedir cambios»');
  });

  it('gives the episode as it stands and the step the person is on', () => {
    expect(prompt).toContain('«Nadie escucha el audio» (serie Centros de estética)');
    expect(prompt).toContain('La persona está en el paso: Imágenes.');
    expect(prompt).toContain('- Guion: aprobado');
    expect(prompt).toContain('- Imágenes: esperando revisión');
    expect(prompt).toContain('- Render final: bloqueado');
    expect(prompt).toContain('image: Codex');
    expect(prompt).toContain('§2 Imágenes: una por escena.');
  });
});
