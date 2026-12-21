import { describe, expect, it } from 'vitest';
import { filterMonitor, monitorText, trimLines, type MonitorEntry } from './monitor';

const e = (at: string, level: MonitorEntry['level'], message: string, more: Partial<MonitorEntry> = {}): MonitorEntry => ({ at, level, area: 'paso', message, ...more });
const list = [e('1', 'info', 'Empezó', { episodeId: 'a' }), e('2', 'error', 'Codex falló', { episodeId: 'a', detail: 'timeout 60s' }), e('3', 'error', 'Sin red', { episodeId: 'b' })];

describe('monitor', () => {
  it('filters by level, episode and text (in the detail too), newest first', () => {
    expect(filterMonitor(list, { level: 'error' }).map((x) => x.at)).toEqual(['3', '2']);
    expect(filterMonitor(list, { episodeId: 'a' }).map((x) => x.at)).toEqual(['2', '1']);
    expect(filterMonitor(list, { query: 'TIMEOUT' }).map((x) => x.at)).toEqual(['2']);
    expect(filterMonitor(list, { level: 'all' })).toHaveLength(3);
  });
  it('copies as text with where it happened', () => {
    expect(monitorText(e('t', 'error', 'falló', { episodeTitle: 'Ep 1', step: 'render', detail: 'stack' }))).toBe('[t] ERROR Paso · Ep 1 · render\nfalló\nstack');
  });
  it('keeps the newest half once past the limit', () => {
    expect(trimLines(['1', '2', '3', '4', '5'], 4)).toEqual(['4', '5']);
    expect(trimLines(['1', '2'], 4)).toEqual(['1', '2']);
  });
});
