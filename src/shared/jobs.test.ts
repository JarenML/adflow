import { describe, expect, it } from 'vitest';
import { jobGroup, jobStep } from './jobs';
import { STEP_IDS, type EpisodeState, type StepId, type StepStatus } from './types';

const ep = (over: Partial<Record<StepId, StepStatus>>, rest: Partial<EpisodeState> = {}) =>
  ({ current: 'images', steps: Object.fromEntries(STEP_IDS.map((s) => [s, { status: over[s] ?? (s === 'prep' ? 'approved' : 'locked') }])), ...rest }) as EpisodeState;
const auto = (state: 'queued' | 'running' | 'review' | 'error', step?: StepId) => ({ auto: { state, step, queuedAt: '2026-12-30' } });

describe('jobs', () => {
  it('only what is being made: not started, delivered and published are out', () => {
    expect(jobGroup(ep({ prep: 'ready' }, { current: 'prep' }))).toBeNull();
    expect(jobGroup(ep({}, { delivered: { at: 'x' } }))).toBeNull();
    expect(jobGroup(ep({}, { publication: { network: 'x', date: 'x' } }))).toBeNull();
    expect(jobGroup(ep({ prep: 'ready' }, { current: 'prep', ...auto('queued') }))).toBe('queued');
  });
  it('groups by what it needs now', () => {
    expect(jobGroup(ep({ images: 'working', script: 'review' }))).toBe('working');
    expect(jobGroup(ep({ images: 'error', script: 'review' }))).toBe('error');
    expect(jobGroup(ep({ images: 'review' }))).toBe('review');
    expect(jobGroup(ep({ images: 'ready' }))).toBe('idle');
    // Between two steps, modo automático is still working.
    expect(jobGroup(ep({ images: 'review' }, auto('running', 'images')))).toBe('working');
    expect(jobGroup(ep({ render: 'approved', publish: 'ready' }, auto('review')))).toBe('review');
  });
  it('names the step it is about', () => {
    expect(jobStep(ep({ script: 'approved', images: 'approved', voice: 'error' }), 'error')).toBe('voice');
    expect(jobStep(ep({ images: 'ready' }), 'idle')).toBe('images');
    expect(jobStep(ep({}, auto('error', 'render')), 'error')).toBe('render');
  });
});
