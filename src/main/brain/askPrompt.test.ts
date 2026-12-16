import { describe, expect, it } from 'vitest';
import type { EpisodeState } from '@shared/types';
import { STEP_IDS } from '@shared/types';
import { askSystemPrompt, CHANGE_MARKER, changeBlocked, splitProposal } from './askPrompt';

const episode = {
  title: 'Nadie escucha el audio',
  serie: 'Centros de estética',
  dir: 'C:/episodios/ep01',
  providers: { brain: 'claude-cli', image: 'codex-cli', video: 'elevenlabs-mcp', voice: 'heygen-voice', music: 'none' },
  steps: Object.fromEntries(STEP_IDS.map((id) => [id, { status: id === 'prep' || id === 'script' ? 'approved' : id === 'images' ? 'review' : 'locked' }])),
} as unknown as EpisodeState;

describe('askSystemPrompt', () => {
  const prompt = askSystemPrompt({ episode, step: 'images', playbookName: 'Robly', playbookText: '§2 Imágenes: una por escena.' });

  it('answers, and only proposes a change for the person to confirm', () => {
    expect(prompt).toContain('chat del episodio');
    expect(prompt).toContain('no puedes cambiar nada');
    expect(prompt).toContain(`${CHANGE_MARKER} <el cambio`);
    expect(prompt).toContain('«Sí, aplicar»');
    expect(prompt).not.toContain('«Pedir cambios»');
  });

  it('tells Claude when this step cannot take changes, and then never to propose one', () => {
    const p = askSystemPrompt({ episode, step: 'voice', playbookName: 'Robly', playbookText: '', changeBlocked: 'los cambios por chat están en Guion.' });
    expect(p).toContain('Ahora NO se pueden aplicar cambios desde el chat en este paso: los cambios por chat están en Guion.');
    expect(p).not.toContain(`${CHANGE_MARKER} <el cambio`);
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
    expect(changeBlocked(withSession, 'voice')).toMatch(/Guion, Imágenes/);
    expect(changeBlocked(withSession, 'render')).toMatch(/bloqueado/);
    expect(changeBlocked({ ...withSession, brain: { sessions: {} } } as unknown as EpisodeState, 'images')).toMatch(/no se ha generado/);
  });
});

describe('splitProposal', () => {
  it('takes the change line out of what the person reads', () => {
    expect(splitProposal(`Subo los subtítulos 40 px en la S03; el resto queda igual.\n${CHANGE_MARKER} Subir los subtítulos de la S03 40 px.`)).toEqual({
      text: 'Subo los subtítulos 40 px en la S03; el resto queda igual.',
      change: 'Subir los subtítulos de la S03 40 px.',
    });
  });
  it('leaves answers without a change as they are', () => {
    expect(splitProposal('El clip de la S03 no existe porque es real_imagen.')).toEqual({ text: 'El clip de la S03 no existe porque es real_imagen.' });
    expect(splitProposal(`Listo.\n${CHANGE_MARKER}   `)).toEqual({ text: 'Listo.' });
  });
});
