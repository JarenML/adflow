import { describe, expect, it } from 'vitest';
import { formatMark } from './types';

describe('formatMark', () => {
  it('shows minutes, seconds and tenths', () => {
    expect(formatMark(0)).toBe('0:00.0');
    expect(formatMark(30.25)).toBe('0:30.3');
    expect(formatMark(7.04)).toBe('0:07.0');
    expect(formatMark(75.5)).toBe('1:15.5');
  });

  it('never shows 60 seconds', () => {
    expect(formatMark(59.97)).toBe('1:00.0');
  });
});
