import type { BoardState, Card } from './types';
import { TAG_COLORS } from './palette';
import { toISODate } from './dateUtils';

const STORAGE_KEY = 'kanban-board-v1';

/** Generate a reasonably unique id (crypto.randomUUID when available). */
export function makeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** ISO 'YYYY-MM-DD' for `daysFromNow` days from today (local time). */
function isoDate(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return toISODate(d);
}

/** The board shown the very first time, before the user has changed anything. */
export function defaultBoard(): BoardState {
  const tagBug = makeId();
  const tagFeature = makeId();
  const tagDesign = makeId();

  const c1 = makeId();
  const c2 = makeId();
  const c3 = makeId();
  const c4 = makeId();

  const cards: Card[] = [
    {
      id: c1,
      title: 'Welcome! Drag cards or columns anywhere — works on touch & mouse.',
      description:
        'Click any card to open its detail drawer, write notes, or track subtasks.',
      checklist: [
        { id: makeId(), text: 'Try dragging a card between columns', done: true },
        { id: makeId(), text: 'Press Cmd+K (or Ctrl+K) to open the Command Palette', done: false },
      ],
      tagIds: [tagFeature],
    },
    {
      id: c2,
      title: 'Use smart tokens when adding cards: #bug ! @tomorrow',
      tagIds: [],
    },
    {
      id: c3,
      title: 'Click a card to add notes, checklists, due dates, or tags.',
      tagIds: [tagDesign],
      dueDate: isoDate(3),
    },
    {
      id: c4,
      title: 'Customize column colors, WIP limits, and themes in Settings.',
      tagIds: [tagBug],
      dueDate: isoDate(-1),
      priority: true,
    },
  ];

  return {
    title: 'Kando',
    columns: [
      { id: makeId(), title: 'To Do', cardIds: [c1, c2, c3], color: TAG_COLORS[5] },
      { id: makeId(), title: 'In Progress', cardIds: [c4], color: TAG_COLORS[2], wipLimit: 3 },
      { id: makeId(), title: 'Done', cardIds: [], color: TAG_COLORS[3] },
    ],
    cards: Object.fromEntries(cards.map((card) => [card.id, card])),
    tags: {
      [tagBug]: { id: tagBug, name: 'Bug', color: TAG_COLORS[0] },
      [tagFeature]: { id: tagFeature, name: 'Feature', color: TAG_COLORS[3] },
      [tagDesign]: { id: tagDesign, name: 'Design', color: TAG_COLORS[6] },
    },
  };
}

/** Basic shape check so a corrupt value falls back to the default board. */
export function isValidBoard(value: unknown): value is Partial<BoardState> {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<BoardState>;
  return Array.isArray(v.columns) && typeof v.cards === 'object' && v.cards !== null;
}

/**
 * Backfill fields added after v1 so older saved boards keep working without a
 * destructive migration: ensure `tags` exists and every card has a `tagIds`
 * array.
 */
export function normalizeBoard(state: Partial<BoardState>): BoardState {
  const rawCards = state.cards ?? {};
  const cards: BoardState['cards'] = {};
  for (const id of Object.keys(rawCards)) {
    const card = rawCards[id];
    if (!card || typeof card !== 'object') continue;
    const normalized: Card = {
      ...card,
      tagIds: Array.isArray(card.tagIds) ? card.tagIds : [],
    };
    if (Array.isArray(card.checklist)) {
      normalized.checklist = card.checklist.filter(
        (item) => item && typeof item.id === 'string' && typeof item.text === 'string',
      );
    }
    cards[id] = normalized;
  }
  const columns = Array.isArray(state.columns)
    ? state.columns.map((col) => ({
        ...col,
        cardIds: Array.isArray(col.cardIds) ? col.cardIds : [],
      }))
    : [];
  const next: BoardState = {
    columns,
    cards,
    tags: state.tags && typeof state.tags === 'object' ? state.tags : {},
  };
  if (typeof state.title === 'string' && state.title.trim()) {
    next.title = state.title.trim();
  }
  return next;
}

export function loadBoard(): BoardState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultBoard();
    const parsed: unknown = JSON.parse(raw);
    return isValidBoard(parsed) ? normalizeBoard(parsed) : defaultBoard();
  } catch {
    return defaultBoard();
  }
}

export function saveBoard(state: BoardState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage may be unavailable (private mode, quota). Fail quietly — the app
    // keeps working in-memory for the session.
  }
}
