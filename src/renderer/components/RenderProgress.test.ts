import { describe, expect, it } from 'vitest';
import type { ActivityEvent } from '@shared/types';
import { renderStages } from './RenderProgress';

const ev = (...texts: string[]): ActivityEvent[] => texts.map((text) => ({ episodeId: 'e', step: 'render', at: '', kind: 'info', text }));
const states = (e: ActivityEvent[], feed = true) => renderStages(e, feed).stages.map((s) => s.state);

describe('renderStages', () => {
  it('starts assembling', () => {
    expect(states(ev('Lee escena.tsx'))).toEqual(['active', 'todo', 'todo', 'todo']);
    expect(renderStages(ev(), true).overall).toBe(6);
  });
  it('follows the 9:16 render percent', () => {
    const r = renderStages(ev('Renderiza el video (1080×1920)', 'Render 40 %'), true);
    expect(r.stages.map((s) => s.state)).toEqual(['done', 'active', 'todo', 'todo']);
    expect(r.stages[1].pct).toBe(40);
    expect(r.overall).toBe(35);
  });
  it('reaches the 4:5 and ends at 100', () => {
    const e = ev('Renderiza el video (1080×1920)', 'Render 100 %', 'Masteriza el audio a −14 LUFS', 'Renderiza el formato 4:5 (1080×1350)', 'Render 4:5 100 %', 'Video final: a.mp4', 'Formato 4:5: b.mp4');
    expect(states(e)).toEqual(['done', 'done', 'done', 'done']);
    expect(renderStages(e, true).overall).toBe(100);
  });
  it('has no 4:5 stage when it is off', () => {
    expect(states(ev('Renderiza el video (1080×1920)'), false)).toEqual(['done', 'active', 'todo']);
  });
});
