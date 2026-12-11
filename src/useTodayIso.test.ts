import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatSmartDue, parseISODate } from './dateUtils';
import { getTodayIsoSnapshot, msUntilNextMidnight, subscribeTodayIso } from './useTodayIso';

describe('useTodayIso', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('computes milliseconds until next local midnight with buffer', () => {
    const now = new Date(2026, 11, 10, 23, 59, 0, 0);
    expect(msUntilNextMidnight(now)).toBe(60_100);
  });

  it('notifies subscribers automatically when local midnight passes', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 10, 23, 59, 30, 0));

    const listener = vi.fn();
    const unsubscribe = subscribeTodayIso(listener);

    try {
      expect(getTodayIsoSnapshot()).toBe('2026-12-10');
      expect(formatSmartDue('2026-12-11', parseISODate(getTodayIsoSnapshot()))).toBe('Tomorrow');

      // Advance 29 seconds -> still Dec 10
      vi.advanceTimersByTime(29_000);
      expect(listener).not.toHaveBeenCalled();
      expect(getTodayIsoSnapshot()).toBe('2026-12-10');

      // Advance past midnight (+100ms buffer) -> Dec 11
      vi.advanceTimersByTime(1_200);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(getTodayIsoSnapshot()).toBe('2026-12-11');
      expect(formatSmartDue('2026-12-11', parseISODate(getTodayIsoSnapshot()))).toBe('Today');
    } finally {
      unsubscribe();
    }
  });
});
