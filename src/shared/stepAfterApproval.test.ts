import { describe, expect, it } from 'vitest';
import { STEP_IDS, stepAfterApproval, type StepId, type StepState } from './types';

const steps = (over: Partial<Record<StepId, StepState>> = {}) =>
  Object.fromEntries(STEP_IDS.map((id) => [id, over[id] ?? { status: 'approved' }])) as Record<StepId, StepState>;

describe('stepAfterApproval', () => {
  it('goes to the next step when it is still to do', () => {
    expect(stepAfterApproval(steps({ images: { status: 'ready' } }), 'script')).toBe('images');
    expect(stepAfterApproval(steps({ images: { status: 'locked' }, videos: { status: 'locked' } }), 'script')).toBe('images');
  });

  it('skips the approved steps in between (a changed narrator line: Imágenes and Videos stay approved)', () => {
    const s = steps({ script: { status: 'review' }, voice: { status: 'review' }, render: { status: 'review' } });
    expect(stepAfterApproval(s, 'script')).toBe('voice');
    expect(stepAfterApproval(s, 'voice')).toBe('render');
    expect(stepAfterApproval(steps({ videos: { status: 'error' } }), 'script')).toBe('videos');
  });

  it('goes to the next step when every later step is approved', () => {
    expect(stepAfterApproval(steps(), 'script')).toBe('images');
  });

  it('nothing after the last step', () => {
    expect(stepAfterApproval(steps(), 'publish')).toBeUndefined();
  });
});
