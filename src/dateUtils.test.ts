import { describe, expect, it } from 'vitest';
import {
  addDaysISO,
  buildCalendarCells,
  formatSmartDue,
  getDueTone,
  isCompletedColumnTitle,
  nextMondayISO,
  parseISODate,
  toISODate,
} from './dateUtils';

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

  it('computes relative dates and next Monday accurately', () => {
    const sun = new Date(2026, 11, 6); // Sun Dec 6, 2026
    expect(addDaysISO(sun, 1)).toBe('2026-12-07');
    expect(nextMondayISO(sun)).toBe('2026-12-07');

    const mon = new Date(2026, 11, 7); // Mon Dec 7 -> next Mon is Dec 14
    expect(nextMondayISO(mon)).toBe('2026-12-14');
  });

  it('formats Yesterday, Today, Tomorrow, and nearby weekdays', () => {
    const now = new Date(2026, 11, 6, 14, 30); // Sun Dec 6, 2026
    expect(formatSmartDue('2026-12-05', now)).toBe('Yesterday');
    expect(formatSmartDue('2026-12-06', now)).toBe('Today');
    expect(formatSmartDue('2026-12-07', now)).toBe('Tomorrow');
    // 4 days out (Thu Dec 10) -> short weekday
    const expectedWeekday = new Date(2026, 11, 10).toLocaleDateString(undefined, {
      weekday: 'short',
    });
    expect(formatSmartDue('2026-12-10', now)).toBe(expectedWeekday);
  });

  it('mutes overdue tone when card is in a Done/Completed column', () => {
    const now = new Date(2026, 11, 6);
    expect(isCompletedColumnTitle('Done')).toBe(true);
    expect(isCompletedColumnTitle('In Progress')).toBe(false);
    expect(getDueTone('2026-12-01', { now, isCompletedColumn: false })).toBe('overdue');
    expect(getDueTone('2026-12-01', { now, isCompletedColumn: true })).toBe('done');
  });

  it('builds a valid 35- or 42-cell Sunday-start calendar grid', () => {
    const cells = buildCalendarCells(2026, 11); // Dec 2026
    expect(cells.length % 7).toBe(0);
    const inMonth = cells.filter((c) => c.inMonth);
    expect(inMonth.length).toBe(31);
    expect(inMonth[0].iso).toBe('2026-12-01');
    expect(inMonth[30].iso).toBe('2026-12-31');
  });
});
