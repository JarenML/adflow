import { describe, expect, it } from 'vitest';
import type { EpisodeState, StepId, StepStatus } from './types';
import { STEP_IDS } from './types';
import { describeProgress, describeWatch, toTeamStatus, watchSteps } from './progress';

function ep(statuses: Partial<Record<StepId, StepStatus>>, current: StepId, publication?: EpisodeState['publication'], delivered?: EpisodeState['delivered']) {
  const steps = Object.fromEntries(STEP_IDS.map((id) => [id, { status: statuses[id] ?? 'locked' }])) as EpisodeState['steps'];
  return { steps, current, publication, delivered };
}

describe('toTeamStatus', () => {
  it('maps the pipeline to the four team statuses', () => {
    // Taken but still at Preparación: pending, until Preparación is approved.
    const justTaken = toTeamStatus(ep({ prep: 'review' }, 'prep'));
    expect(justTaken).toMatchObject({ status: 'pendiente', step: 'prep', waitingForYou: true });
    expect(describeProgress(justTaken)).toBe('Pendiente');
    expect(toTeamStatus(ep({ prep: 'approved', script: 'working' }, 'script'))).toMatchObject({ status: 'en_produccion', step: 'script' });
    const working = toTeamStatus(ep({ prep: 'approved', script: 'approved', images: 'review' }, 'images'));
    expect(working).toMatchObject({ status: 'en_produccion', step: 'images', waitingForYou: true });
    expect(describeProgress(working)).toBe('En proceso · Imágenes');
    expect(toTeamStatus(ep({ prep: 'approved', voice: 'error' }, 'voice')).error).toBe(true);
    // Render approved but the final video not uploaded yet: still in process, at Entrega.
    const toDeliver = toTeamStatus(ep({ prep: 'approved', render: 'approved', publish: 'review' }, 'publish'));
    expect(toDeliver).toMatchObject({ status: 'en_produccion', step: 'publish', waitingForYou: true });
    expect(describeProgress(toDeliver)).toBe('En proceso · Entrega');
    expect(toTeamStatus(ep({ prep: 'approved', render: 'approved' }, 'publish', undefined, { version: 1, at: '2026-11-28' })).status).toBe('terminado');
    expect(toTeamStatus(ep({ prep: 'approved', render: 'approved' }, 'publish', { network: 'Meta', date: '2026-11-22' })).status).toBe('publicado');
  });
});

describe('someone else\'s episode', () => {
  const statuses = (steps: EpisodeState['steps']) => STEP_IDS.map((id) => steps[id].status);
  it('shows the steps done, the one in progress and the ones ahead', () => {
    expect(statuses(watchSteps('en_produccion', 'voice'))).toEqual(['approved', 'approved', 'approved', 'approved', 'working', 'locked', 'locked']);
    expect(statuses(watchSteps('terminado'))).toEqual(STEP_IDS.map(() => 'approved'));
    expect(statuses(watchSteps('publicado'))).toEqual(STEP_IDS.map(() => 'approved'));
    expect(statuses(watchSteps('pendiente'))).toEqual(STEP_IDS.map(() => 'locked'));
    expect(statuses(watchSteps('en_produccion'))[0]).toBe('working');
  });

  it('says where it is', () => {
    expect(describeWatch('en_produccion', 'images')).toBe('Va en el paso Imágenes');
    expect(describeWatch('terminado')).toBe('Ya está terminado');
  });
});
