/** Local (not UTC) parse of a 'YYYY-MM-DD' string into a Date at local midnight. */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Format a Date to 'YYYY-MM-DD' using its local (not UTC) calendar day. */
export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Add `days` to `base` at local midnight and return 'YYYY-MM-DD'. */
export function addDaysISO(base: Date, days: number): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  return toISODate(d);
}

/** Return the ISO date of the upcoming Monday after `base`. */
export function nextMondayISO(base: Date): string {
  const day = base.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = (1 - day + 7) % 7 || 7;
  return addDaysISO(base, diff);
}

/** Heuristic for finished columns so completed tasks don't show red overdue alerts. */
export function isCompletedColumnTitle(title?: string): boolean {
  if (!title) return false;
  return /^(done|completed?|finished|shipped|closed)$/i.test(title.trim());
}

export type DueTone = 'overdue' | 'today' | 'upcoming' | 'done';

export function getDueTone(
  iso: string,
  opts: { isCompletedColumn?: boolean; now?: Date } = {},
): DueTone {
  if (opts.isCompletedColumn) return 'done';
  const now = opts.now ?? new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const due = parseISODate(iso);
  if (due.getTime() < today.getTime()) return 'overdue';
  if (due.getTime() === today.getTime()) return 'today';
  return 'upcoming';
}

/**
 * Human-friendly due date label:
 * - Yesterday / Today / Tomorrow
 * - Short weekday (e.g. 'Fri') when 2–5 days out
 * - 'Dec 18' (or 'Jan 5, 2027' if another year) otherwise
 */
export function formatSmartDue(iso: string, now: Date = new Date()): string {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const due = parseISODate(iso);
  const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000);

  if (diffDays === -1) return 'Yesterday';
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays >= 2 && diffDays <= 5) {
    return due.toLocaleDateString(undefined, { weekday: 'short' });
  }
  if (due.getFullYear() !== today.getFullYear()) {
    return due.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return due.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export interface CalendarCell {
  iso: string;
  day: number;
  inMonth: boolean;
}

/**
 * Build a Sunday-start calendar grid (35 or 42 cells) for `(year, monthIndex)`.
 */
export function buildCalendarCells(year: number, monthIndex: number): CalendarCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startDow = firstOfMonth.getDay(); // 0..6
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalSlots = startDow + daysInMonth <= 35 ? 35 : 42;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalSlots; i++) {
    const d = new Date(year, monthIndex, 1 - startDow + i);
    cells.push({
      iso: toISODate(d),
      day: d.getDate(),
      inMonth: d.getMonth() === monthIndex,
    });
  }
  return cells;
}
