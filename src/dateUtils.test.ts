import { describe, expect, it } from 'vitest';
import { parseISODate, toISODate } from './dateUtils';

describe('dateUtils', () => {
  it('round-trips local calendar dates without timezone drift', () => {
    const iso = '2026-03-15';
    const parsed = parseISODate(iso);
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(2);
    expect(parsed.getDate()).toBe(15);
    expect(parsed.getHours()).toBe(0);
    expect(toISODate(parsed)).toBe(iso);
  });

  it('zero-pads single-digit months and days', () => {
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
