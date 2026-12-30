import { describe, expect, it } from 'vitest';
import { coverInPanel, coverItems, coverPick, coversInRemote, coversToSend, panelHasCover, type CoverCandidate, type CoverState, type RemoteCover } from './covers';

const c = (variant: CoverCandidate['variant'], format: '9x16' | '4x5', hash: string): CoverCandidate => ({ variant, format, file: `${variant}-${format}.jpg`, url: '', hash });
const all = [c('ilustrada', '9x16', 'i9'), c('ilustrada', '4x5', 'i4'), c('A', '9x16', 'a9'), c('A', '4x5', 'a4'), c('B', '9x16', 'b9'), c('B', '4x5', 'b4')];
const r = (version: number, format: '9x16' | '4x5', size: number, isCurrent = false): RemoteCover => ({ id: version * 10 + size, version, format, size, isCurrent, uploadedBy: null, createdAt: '' });

describe('coversToSend', () => {
  it('sends every pending one at once, the chosen last (it becomes the cover)', () => {
    expect(coversToSend(coverItems(all, undefined), 'A').map((i) => i.variant)).toEqual(['ilustrada', 'B', 'A']);
  });
  it('nothing when the chosen is the cover and nothing is pending', () => {
    const state: CoverState = { status: 'review', current: 'A', sent: { A: { version: 2, at: '', hash: 'a9:a4' } } };
    const only = all.filter((x) => x.variant === 'A');
    expect(coversToSend(coverItems(only, state), 'A')).toEqual([]);
    expect(coverInPanel(coverItems(only, state))).toBe(true);
    // Deleted in the panel: it goes again.
    expect(coversToSend(coverItems(only, state), 'A', true).map((i) => i.variant)).toEqual(['A']);
  });
  it('the cover made again is not in the panel any more', () => {
    const state: CoverState = { status: 'review', current: 'A', sent: { A: { version: 2, at: '', hash: 'old' } } };
    expect(coverInPanel(coverItems(all, state))).toBe(false);
  });
});

describe('the cover', () => {
  it('the picked one, else the first to send', () => {
    expect(coverPick(coverItems(all, undefined), 'B')?.variant).toBe('B');
    expect(coverPick(coverItems(all, undefined), null)?.variant).toBe('ilustrada');
    expect(coverPick([], 'B')).toBeUndefined();
  });
  it('the panel has one only with both formats, current', () => {
    expect(panelHasCover([r(1, '9x16', 1, true), r(1, '4x5', 1, true)])).toBe(true);
    expect(panelHasCover([r(1, '9x16', 1, true), r(1, '4x5', 1)])).toBe(false);
  });
});

describe('coversInRemote', () => {
  it('recognises a miniatura the panel has by the size of both formats', () => {
    const items = coverItems(all, undefined);
    const sizes = { A: { '9x16': 100, '4x5': 80 }, B: { '9x16': 101, '4x5': 81 } };
    const remote = [r(1, '9x16', 100), r(1, '4x5', 80), r(2, '9x16', 101, true), r(2, '4x5', 81, true), r(3, '9x16', 100)];
    expect(coversInRemote(items, sizes, remote)).toEqual([
      { variant: 'A', version: 1, isCurrent: false },
      { variant: 'B', version: 2, isCurrent: true },
    ]);
  });
  it('leaves alone what is already recorded', () => {
    const state: CoverState = { status: 'review', current: 'A', sent: { A: { version: 1, at: '', hash: 'a9:a4' } } };
    const remote = [r(1, '9x16', 100, true), r(1, '4x5', 80, true)];
    expect(coversInRemote(coverItems(all, state), { A: { '9x16': 100, '4x5': 80 } }, remote)).toEqual([]);
  });
});

describe('coversInRemote · same sizes', () => {
  it('one panel version is claimed by one miniatura only', () => {
    const sizes = { A: { '9x16': 100, '4x5': 80 }, B: { '9x16': 100, '4x5': 80 } };
    const remote = [r(1, '9x16', 100, true), r(1, '4x5', 80, true)];
    expect(coversInRemote(coverItems(all, undefined), sizes, remote)).toEqual([{ variant: 'A', version: 1, isCurrent: true }]);
  });
});
