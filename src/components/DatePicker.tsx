import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  addDaysISO,
  buildCalendarCells,
  nextMondayISO,
  parseISODate,
  toISODate,
} from '../dateUtils';

interface DatePickerProps {
  anchorEl: HTMLElement | null;
  /** Currently selected due date ('YYYY-MM-DD'), or null when unset. */
  value: string | null;
  /** Called with an ISO date to set, or null to clear. */
  onSelect: (iso: string | null) => void;
  onClose: () => void;
}

const WIDTH = 256;
const WEEKDAY_HEADERS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export default function DatePicker({ anchorEl, value, onSelect, onClose }: DatePickerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: -9999, left: -9999 });

  const [today] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });

  const initialFocusDate = value ? parseISODate(value) : today;
  const [viewYear, setViewYear] = useState(() => initialFocusDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => initialFocusDate.getMonth());

  const todayIso = useMemo(() => toISODate(today), [today]);
  const tomorrowIso = useMemo(() => addDaysISO(today, 1), [today]);
  const nextMonIso = useMemo(() => {
    const nm = nextMondayISO(today);
    // On Sunday, tomorrow is already Monday — advance a week so presets stay distinct.
    return nm === tomorrowIso ? addDaysISO(today, 8) : nm;
  }, [today, tomorrowIso]);
  const plusWeekIso = useMemo(() => addDaysISO(today, 7), [today]);

  const choose = useCallback(
    (iso: string | null) => {
      onSelect(iso);
      onClose();
    },
    [onSelect, onClose],
  );

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  // Position the portaled popover next to the anchor element, clamped to viewport.
  useLayoutEffect(() => {
    if (!anchorEl) return;
    const r = anchorEl.getBoundingClientRect();
    const height = rootRef.current?.offsetHeight ?? 310;
    const left = Math.min(Math.max(r.right - WIDTH, 8), window.innerWidth - WIDTH - 8);
    const top =
      r.bottom + 6 + height > window.innerHeight ? Math.max(8, r.top - height - 6) : r.bottom + 6;
    setPos({ top, left });
  }, [anchorEl, viewYear, viewMonth]);

  // Close on outside click; support Escape & single-key presets (T, M, N, W, Backspace).
  useEffect(() => {
    function onDocMouseDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (key === 't') {
        e.preventDefault();
        e.stopPropagation();
        choose(todayIso);
      } else if (key === 'm') {
        e.preventDefault();
        e.stopPropagation();
        choose(tomorrowIso);
      } else if (key === 'n') {
        e.preventDefault();
        e.stopPropagation();
        choose(nextMonIso);
      } else if (key === 'w') {
        e.preventDefault();
        e.stopPropagation();
        choose(plusWeekIso);
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && value) {
        e.preventDefault();
        e.stopPropagation();
        choose(null);
      }
    }
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [onClose, choose, todayIso, tomorrowIso, nextMonIso, plusWeekIso, value]);

  const cells = useMemo(() => buildCalendarCells(viewYear, viewMonth), [viewYear, viewMonth]);

  const monthLabel = useMemo(
    () =>
      new Date(viewYear, viewMonth, 1).toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
      }),
    [viewYear, viewMonth],
  );

  const isCurrentMonth = viewYear === today.getFullYear() && viewMonth === today.getMonth();

  const presets = [
    { label: 'Today', keyHint: 'T', iso: todayIso },
    { label: 'Tomorrow', keyHint: 'M', iso: tomorrowIso },
    {
      label: nextMonIso === addDaysISO(today, 8) ? 'Mon +1w' : 'Next Mon',
      keyHint: 'N',
      iso: nextMonIso,
    },
    { label: '+1 week', keyHint: 'W', iso: plusWeekIso },
  ];

  return createPortal(
    <div
      className="date-picker"
      ref={rootRef}
      style={{ top: pos.top, left: pos.left, width: WIDTH }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="date-picker__presets">
        {presets.map((p) => (
          <button
            key={p.keyHint}
            type="button"
            className={`date-picker__preset${value === p.iso ? ' is-selected' : ''}`}
            onClick={() => choose(p.iso)}
          >
            <span>{p.label}</span>
            <kbd className="date-picker__kbd">{p.keyHint}</kbd>
          </button>
        ))}
      </div>

      <div className="date-picker__cal-header">
        <span className="date-picker__month">{monthLabel}</span>
        <div className="date-picker__nav">
          {!isCurrentMonth && (
            <button
              type="button"
              className="date-picker__today-jump"
              title="Jump to current month"
              onClick={() => {
                setViewYear(today.getFullYear());
                setViewMonth(today.getMonth());
              }}
            >
              Today
            </button>
          )}
          <button
            type="button"
            className="date-picker__nav-btn"
            aria-label="Previous month"
            onClick={() => shiftMonth(-1)}
          >
            &lsaquo;
          </button>
          <button
            type="button"
            className="date-picker__nav-btn"
            aria-label="Next month"
            onClick={() => shiftMonth(1)}
          >
            &rsaquo;
          </button>
        </div>
      </div>

      <div className="date-picker__weekdays" aria-hidden="true">
        {WEEKDAY_HEADERS.map((wd) => (
          <span key={wd}>{wd}</span>
        ))}
      </div>

      <div className="date-picker__grid" role="grid" aria-label={monthLabel}>
        {cells.map((cell) => {
          const isSelected = cell.iso === value;
          const isToday = cell.iso === todayIso;
          const isPast = cell.iso < todayIso;
          return (
            <button
              key={cell.iso}
              type="button"
              className={`date-picker__day${!cell.inMonth ? ' is-outside' : ''}${
                isPast ? ' is-past' : ''
              }${isToday ? ' is-today' : ''}${isSelected ? ' is-selected' : ''}`}
              aria-label={cell.iso}
              aria-pressed={isSelected}
              onClick={() => choose(cell.iso)}
            >
              {cell.day}
            </button>
          );
        })}
      </div>

      <div className="date-picker__footer">
        <span className="date-picker__hint">Click a day or press T / M / N / W</span>
        {value && (
          <button
            type="button"
            className="date-picker__clear"
            title="Clear due date (Backspace)"
            onClick={() => choose(null)}
          >
            Clear
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
