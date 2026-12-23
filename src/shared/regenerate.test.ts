import { describe, expect, it } from 'vitest';
import { keptPieces, regeneratedSteps, remadePieces, toggleKeep } from './regenerate';
import { STEP_IDS, type StepId, type StepState } from './types';

const steps = (over: Partial<Record<StepId, StepState>> = {}) =>
  Object.fromEntries(STEP_IDS.map((id) => [id, over[id] ?? { status: 'approved' }])) as Record<StepId, StepState>;
const status = (s: Record<StepId, StepState>) => STEP_IDS.map((id) => s[id].status);

describe('what can be kept', () => {
  it('nothing made from the script survives without it', () => {
    expect(keptPieces(steps(), ['images', 'voice', 'publish'])).toEqual([]);
    expect(keptPieces(steps(), ['script', 'voice'])).toEqual(['script', 'voice']);
  });
  it('ticking brings what it needs, unticking takes what depends on it', () => {
    expect(toggleKeep(steps(), [], 'videos')).toEqual(['script', 'images', 'videos']);
    expect(toggleKeep(steps(), ['script', 'images', 'videos', 'voice', 'render', 'publish'], 'images')).toEqual(['script', 'voice', 'publish']);
  });
  it('a step the format skips does not get in the way, and one not made cannot be kept', () => {
    const s = steps({ images: { status: 'approved', skipped: true }, videos: { status: 'approved', skipped: true } });
    expect(toggleKeep(s, [], 'render')).toEqual(['script', 'voice', 'render']);
    expect(keptPieces(steps({ voice: { status: 'locked' } }), ['script', 'voice'])).toEqual(['script']);
  });
});

describe('regeneratedSteps', () => {
  it('all again: starts at the script', () => {
    expect(status(regeneratedSteps(steps(), []))).toEqual(['approved', 'ready', 'locked', 'locked', 'locked', 'locked', 'locked']);
  });
  it('keeps the chosen ones approved and starts at the first one missing', () => {
    expect(status(regeneratedSteps(steps(), ['script', 'voice']))).toEqual(['approved', 'approved', 'ready', 'locked', 'approved', 'locked', 'locked']);
  });
  it('kept texts still wait for the new video to be delivered', () => {
    expect(regeneratedSteps(steps(), ['script', 'publish']).publish.status).toBe('locked');
    expect(regeneratedSteps(steps(), ['script', 'images', 'videos', 'voice', 'render']).publish.status).toBe('ready');
  });
  it('a kept step still to approve goes first', () => {
    expect(regeneratedSteps(steps({ script: { status: 'review' } }), ['script']).images.status).toBe('locked');
  });
  it('from Preparación nothing stays, not even the skipped steps', () => {
    expect(status(regeneratedSteps(steps({ videos: { status: 'approved', skipped: true } }), [], true))).toEqual(['review', ...Array(6).fill('locked')]);
  });
  it('remadePieces lists only what exists', () => {
    expect(remadePieces(steps({ render: { status: 'locked' }, publish: { status: 'locked' } }), ['script'])).toEqual(['images', 'videos', 'voice']);
  });
});
