import { describe, expect, it } from 'vitest';
import type { EpisodeState } from '@shared/types';
import { STEP_IDS } from '@shared/types';
import { askSystemPrompt, changeBlocked, splitProposal } from './askPrompt';

const episode = {
  title: 'Nadie escucha el audio',
  serie: 'Centros de estética',
  dir: 'C:/episodios/ep01',
  brain: { sessions: { script: 's0', images: 's1' } },
  providers: { brain: 'claude-cli', image: 'codex-cli', video: 'elevenlabs-mcp', voice: 'heygen-voice', music: 'none' },
  steps: Object.fromEntries(STEP_IDS.map((id) => [id, { status: id === 'prep' || id === 'script' ? 'approved' : id === 'images' ? 'review' : 'locked' }])),
} as unknown as EpisodeState;

describe('askSystemPrompt', () => {
  const prompt = askSystemPrompt({ episode, step: 'images', playbookName: 'Robly', playbookText: '§2 Imágenes: una por escena.' });

  it('answers, and only proposes a change for the person to confirm', () => {
    expect(prompt).toContain('chat del episodio');
    expect(prompt).toContain('no puedes cambiar nada');
    expect(prompt).toContain('[[CAMBIO guion]] <el cambio');
    expect(prompt).not.toContain('«Pedir cambios»');
  });

  it('offers every step from any step, and says where it cannot be done now and why', () => {
    const p = askSystemPrompt({ episode, step: 'voice', playbookName: 'Robly', playbookText: '' });
    expect(p).toContain('CUALQUIER paso');
    expect(p).toMatch(/\[\[CAMBIO guion\]\] Guion: [^\n]*en pantalla, qué escena es clip\.\n/);
    expect(p).toMatch(/\[\[CAMBIO render\]\] Render final: .*AHORA NO SE PUEDE: este paso todavía está bloqueado/);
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

describe('changeBlocked', () => {
  const withSession = { ...episode, brain: { sessions: { images: 's1' } } } as unknown as EpisodeState;
  it('allows changes only in the chat steps, unlocked and already generated', () => {
    expect(changeBlocked(withSession, 'images')).toBeUndefined();
    expect(changeBlocked(withSession, 'prep')).toMatch(/Regenerar/);
    expect(changeBlocked(withSession, 'voice')).toMatch(/bloqueado/);
    expect(changeBlocked({ ...withSession, steps: { ...episode.steps, voice: { status: 'review' } } } as unknown as EpisodeState, 'voice')).toBeUndefined();
    expect(changeBlocked(withSession, 'render')).toMatch(/bloqueado/);
    expect(changeBlocked({ ...withSession, brain: { sessions: {} } } as unknown as EpisodeState, 'images')).toMatch(/no se ha generado/);
  });
});

describe('splitProposal', () => {
  it('takes the change lines out of what the person reads, each with its step, in order', () => {
    expect(splitProposal('Cambio la frase y la imagen de la S03.\n[[CAMBIO imágenes]] S03: mostrar un perro.\n[[CAMBIO guion]] S03: decir «perro».', 'render')).toEqual({
      text: 'Cambio la frase y la imagen de la S03.',
      changes: [
        { step: 'script', change: 'S03: decir «perro».' },
        { step: 'images', change: 'S03: mostrar un perro.' },
      ],
    });
  });
  it('without a step it is about the one on screen', () => {
    expect(splitProposal('[[CAMBIO]] Subir los subtítulos.', 'render').changes).toEqual([{ step: 'render', change: 'Subir los subtítulos.' }]);
  });
  it('leaves answers without a change as they are', () => {
    expect(splitProposal('El clip de la S03 no existe porque es real_imagen.', 'script')).toEqual({ text: 'El clip de la S03 no existe porque es real_imagen.', changes: [] });
    expect(splitProposal('Listo.\n[[CAMBIO guion]]   ', 'script')).toEqual({ text: 'Listo.', changes: [] });
  });
});
