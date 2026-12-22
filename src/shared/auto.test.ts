import { describe, expect, it } from 'vitest';
import { autoBlock, autoCovers, nextAuto } from './auto';
import { STEP_IDS, type StepId, type StepState } from './types';

const steps = (over: Partial<Record<StepId, StepState>> = {}) =>
  Object.fromEntries(STEP_IDS.map((id) => [id, over[id] ?? { status: 'locked' }])) as Record<StepId, StepState>;
const voice = { provider: 'elevenlabs', voiceId: 'v', voiceName: 'V' };
const videoConfig = { provider: 'elevenlabs-video', model: 'm', durationS: 4, resolution: '1080p' as const };

describe('autoBlock', () => {
  it('needs the script approved', () => {
    expect(autoBlock({ steps: steps({ script: { status: 'review' } }), voice, videoConfig }, 0)).toMatch(/guion/);
  });
  it('does not need the script approved when it starts from the script', () => {
    expect(autoBlock({ steps: steps(), voice, videoConfig }, 0, true)).toBeNull();
    expect(autoBlock({ steps: steps() }, 0, true)).toMatch(/voz/);
  });
  it('needs the voice, unless the format skips it', () => {
    expect(autoBlock({ steps: steps({ script: { status: 'approved' } }) }, 0)).toMatch(/voz/);
    expect(autoBlock({ steps: steps({ script: { status: 'approved' }, voice: { status: 'approved', skipped: true } }) }, 0)).toBeNull();
  });
  it('needs the clip model only when the script has clips', () => {
    const s = steps({ script: { status: 'approved' } });
    expect(autoBlock({ steps: s, voice }, 2)).toMatch(/clips/);
    expect(autoBlock({ steps: s, voice }, 0)).toBeNull();
    expect(autoBlock({ steps: s, voice, videoConfig }, 2)).toBeNull();
  });
  it('needs the 4:5 only when it sends to the panel', () => {
    const s = steps({ script: { status: 'approved' } });
    const source = { id: 'produccion-redes', episodeId: '1' };
    expect(autoBlock({ steps: s, voice, feed45: false, source }, 0)).toMatch(/4:5/);
    expect(autoBlock({ steps: s, voice, feed45: false }, 0)).toBeNull();
    expect(autoBlock({ steps: s, voice, source }, 0)).toBeNull();
  });
  it('not once delivered', () => {
    expect(autoBlock({ steps: steps({ script: { status: 'approved' }, publish: { status: 'approved' } }), voice }, 0)).toMatch(/entregado/);
  });
});

describe('autoCovers', () => {
  const made = (...v: ('ilustrada' | 'intermedia' | 'A' | 'B')[]) => v.map((variant) => ({ variant, complete: true }));
  it('makes the three unless one was picked', () => {
    expect(autoCovers('ambas', [])).toEqual(['minimalista', 'intermedia', 'ilustrada']);
    expect(autoCovers('intermedia', [])).toEqual(['intermedia']);
    expect(autoCovers('minimalista', [])).toEqual(['minimalista']);
    expect(autoCovers('ilustrada', [])).toEqual(['ilustrada']);
  });
  it('makes only what is missing or failed', () => {
    expect(autoCovers('ambas', made('ilustrada'), { status: 'review', style: 'ilustrada' })).toEqual(['minimalista', 'intermedia']);
    // The old B does not count as the minimalist one.
    expect(autoCovers('ambas', made('ilustrada', 'intermedia', 'B'))).toEqual(['minimalista']);
    expect(autoCovers('ambas', made('ilustrada', 'intermedia', 'A'), { status: 'error', style: 'ilustrada' })).toEqual(['ilustrada']);
    expect(autoCovers('ambas', made('ilustrada', 'intermedia', 'A'), { status: 'review', style: 'ilustrada' })).toEqual([]);
  });
});

describe('nextAuto', () => {
  it('takes the queued one queued first', () => {
    const list = [
      { id: 'a', auto: { state: 'queued' as const, queuedAt: '2026-12-21T10:05' } },
      { id: 'b', auto: { state: 'running' as const, queuedAt: '2026-12-21T10:00' } },
      { id: 'c', auto: { state: 'queued' as const, queuedAt: '2026-12-21T10:01' } },
      { id: 'd' },
    ];
    expect(nextAuto(list)?.id).toBe('c');
    expect(nextAuto(list.slice(1, 2).concat(list.slice(3)))).toBeUndefined();
  });
});
