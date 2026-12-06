import { beforeEach, describe, expect, it } from 'vitest';
import { defaultBoard, isValidBoard, loadBoard, normalizeBoard, saveBoard } from './storage';

const mockStorage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (key: string) => mockStorage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      mockStorage.set(key, value);
    },
    removeItem: (key: string) => {
      mockStorage.delete(key);
    },
    clear: () => {
      mockStorage.clear();
    },
  },
  configurable: true,
});

describe('storage', () => {
  beforeEach(() => {
    mockStorage.clear();
  });

  it('normalizeBoard backfills missing tagIds, tags, and cardIds', () => {
    const normalized = normalizeBoard({
      columns: [{ id: 'c1', title: 'Todo', cardIds: undefined as unknown as string[] }],
      cards: {
        k1: { id: 'k1', title: 'Task', tagIds: undefined as unknown as string[] },
      },
    });
    expect(normalized.tags).toEqual({});
    expect(normalized.columns[0].cardIds).toEqual([]);
    expect(normalized.cards.k1.tagIds).toEqual([]);
  });

  it('loadBoard returns defaultBoard when storage is empty or corrupt', () => {
    const initial = loadBoard();
    expect(initial.columns.length).toBeGreaterThan(0);

    mockStorage.set('kanban-board-v1', '{not json');
    const fallback = loadBoard();
    expect(fallback.columns.map((c) => c.title)).toEqual(['To Do', 'In Progress', 'Done']);
  });

  it('saveBoard and loadBoard round-trip a valid board with rich fields', () => {
    const board = defaultBoard();
    board.title = 'Roadmap';
    board.columns[0].title = 'Custom';
    saveBoard(board);
    const loaded = loadBoard();
    expect(loaded.title).toBe('Roadmap');
    expect(loaded.columns[0].title).toBe('Custom');
    expect(isValidBoard(loaded)).toBe(true);
    expect(isValidBoard(null)).toBe(false);
  });
});
