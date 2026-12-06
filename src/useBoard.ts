import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardState, Card, ChecklistItem } from './types';
import { loadBoard, makeId, normalizeBoard, saveBoard } from './storage';
import { ConflictError, fetchBoard, fetchVersion, saveBoardRemote } from './api';

export interface AddCardOptions {
  tagIds?: string[];
  dueDate?: string;
  priority?: boolean;
  description?: string;
}

/** Connection state to the persistence server, surfaced in the header. */
export type SyncStatus = 'connecting' | 'synced' | 'saving' | 'offline';

const SAVE_DEBOUNCE_MS = 500;
const POLL_INTERVAL_MS = 2000;

/**
 * Owns the entire board state and exposes typed actions to mutate it.
 *
 * The server is the source of truth: on mount we paint from the localStorage
 * cache (instant), then hydrate from the server. Local changes are cached to
 * localStorage immediately and pushed to the server (debounced). A poll pulls
 * in changes made on other devices. localStorage is only an offline cache — if
 * the server is unreachable the app keeps working locally and re-syncs later.
 */
export function useBoard() {
  const [state, setState] = useState<BoardState>(() => loadBoard());
  const [status, setStatus] = useState<SyncStatus>('connecting');
  const [undoToast, setUndoToast] = useState<{ label: string } | null>(null);
  const undoSnapshotRef = useRef<BoardState | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushUndo = useCallback((label: string, snapshot: BoardState) => {
    undoSnapshotRef.current = snapshot;
    setUndoToast({ label });
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => {
      undoSnapshotRef.current = null;
      setUndoToast(null);
    }, 6000);
  }, []);

  const dismissUndo = useCallback(() => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoSnapshotRef.current = null;
    setUndoToast(null);
  }, []);

  const undo = useCallback(() => {
    const snapshot = undoSnapshotRef.current;
    if (!snapshot) return;
    dismissUndo();
    setState(snapshot);
  }, [dismissUndo]);

  // Sync bookkeeping (refs so they don't trigger renders).
  const versionRef = useRef(-1); // last server version we've seen
  const dirtyRef = useRef(false); // local changes not yet confirmed saved
  const savingRef = useRef(false); // a PUT is in flight
  const hydratedRef = useRef(false); // initial server load has settled
  const skipSaveRef = useRef(false); // next state change came FROM the server
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localRevRef = useRef(0); // incremented on every local edit
  const latestStateRef = useRef(state);
  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  /** Apply a board received from the server without echoing it back as a save. */
  const applyRemote = useCallback((board: BoardState, version: number) => {
    const normalized = normalizeBoard(board);
    skipSaveRef.current = true;
    versionRef.current = version;
    dirtyRef.current = false;
    saveBoard(normalized); // keep the offline cache warm
    setState(normalized);
  }, []);

  /** Push `latestStateRef.current` to the server, guarding against newer in-flight edits. */
  const flushSave = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    const rev = localRevRef.current;
    const payload = latestStateRef.current;
    setStatus((s) => (s === 'offline' ? s : 'saving'));
    try {
      const expected = versionRef.current >= 0 ? versionRef.current : undefined;
      versionRef.current = await saveBoardRemote(payload, expected);
      if (localRevRef.current === rev) {
        dirtyRef.current = false;
        setStatus('synced');
      }
    } catch (err) {
      if (err instanceof ConflictError) {
        if (err.board) applyRemote(err.board, err.version);
        else versionRef.current = err.version;
        setStatus('synced');
      } else {
        setStatus('offline'); // leave dirty set so a later change or poll retries
      }
    } finally {
      savingRef.current = false;
    }
  }, [applyRemote]);

  // Initial hydrate from the server (localStorage has already painted).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { version, board } = await fetchBoard();
        if (cancelled) return;
        if (board) {
          applyRemote(board, version); // server wins on load
        } else {
          // Server has no board yet — seed it from what we have locally.
          try {
            const v = await saveBoardRemote(state, 0);
            if (cancelled) return;
            versionRef.current = v;
          } catch (err) {
            if (cancelled) return;
            if (err instanceof ConflictError && err.board) {
              applyRemote(err.board, err.version);
            } else {
              throw err;
            }
          }
        }
        setStatus('synced');
      } catch {
        if (!cancelled) setStatus('offline');
      } finally {
        hydratedRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
    // Runs once on mount; `state` here is the initial cached/default board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist changes: cache locally right away, then push to the server (debounced).
  useEffect(() => {
    if (skipSaveRef.current) {
      // This change came from applyRemote — don't send it straight back.
      skipSaveRef.current = false;
      return;
    }
    saveBoard(state); // always keep the local cache current
    if (!hydratedRef.current) return; // wait until we know the server's state

    localRevRef.current += 1;
    dirtyRef.current = true;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      void flushSave();
    }, SAVE_DEBOUNCE_MS);
  }, [state, flushSave]);

  // Clear any pending debounce/undo timers on unmount.
  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  // Poll for changes made on other devices and pull them in, or flush
  // pending dirty edits if we were offline and the server is reachable again.
  // Pause polling while the tab is hidden and sync immediately when visible.
  useEffect(() => {
    const pollOnce = async () => {
      if (document.visibilityState !== 'visible') return;
      if (savingRef.current || !hydratedRef.current) return;
      if (dirtyRef.current) {
        // If a debounced save is already scheduled, let it fire on its own.
        if (saveTimer.current) return;
        await flushSave();
        return;
      }
      try {
        const version = await fetchVersion();
        if (version !== versionRef.current) {
          const remote = await fetchBoard();
          if (remote.board && !dirtyRef.current && !savingRef.current) {
            applyRemote(remote.board, remote.version);
          }
        }
        setStatus((s) => (s === 'offline' ? 'synced' : s));
      } catch {
        setStatus('offline');
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void pollOnce();
    };
    const id = setInterval(pollOnce, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [applyRemote, flushSave]);

  const renameBoard = useCallback((title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    setState((prev) => ({ ...prev, title: trimmed }));
  }, []);

  const importBoard = useCallback(
    (incoming: Partial<BoardState>) => {
      const normalized = normalizeBoard(incoming);
      setState((prev) => {
        pushUndo('Imported board backup', prev);
        return normalized;
      });
    },
    [pushUndo],
  );

  const addCard = useCallback(
    (columnId: string, title: string, opts: string[] | AddCardOptions = {}) => {
      const trimmed = title.trim();
      if (!trimmed) return null;
      const options: AddCardOptions = Array.isArray(opts) ? { tagIds: opts } : opts;
      const id = makeId();
      setState((prev) => {
        const card: Card = {
          id,
          title: trimmed,
          tagIds: options.tagIds ? [...options.tagIds] : [],
          createdAt: new Date().toISOString(),
        };
        if (options.dueDate) card.dueDate = options.dueDate;
        if (options.priority) card.priority = true;
        if (options.description?.trim()) card.description = options.description.trim();
        return {
          ...prev,
          cards: { ...prev.cards, [id]: card },
          columns: prev.columns.map((col) =>
            col.id === columnId ? { ...col, cardIds: [...col.cardIds, id] } : col,
          ),
        };
      });
      return id;
    },
    [],
  );

  const updateCard = useCallback((cardId: string, title: string) => {
    const trimmed = title.trim();
    setState((prev) => {
      const existing = prev.cards[cardId];
      if (!existing || !trimmed) return prev;
      return {
        ...prev,
        cards: { ...prev.cards, [cardId]: { ...existing, title: trimmed } },
      };
    });
  }, []);

  const updateCardDetails = useCallback(
    (
      cardId: string,
      patch: {
        title?: string;
        description?: string;
        checklist?: ChecklistItem[];
        dueDate?: string | null;
        priority?: boolean;
      },
    ) => {
      setState((prev) => {
        const existing = prev.cards[cardId];
        if (!existing) return prev;
        const next: Card = { ...existing };
        if (patch.title !== undefined) {
          const trimmed = patch.title.trim();
          if (trimmed) next.title = trimmed;
        }
        if (patch.description !== undefined) {
          if (patch.description.trim()) next.description = patch.description;
          else delete next.description;
        }
        if (patch.checklist !== undefined) {
          if (patch.checklist.length > 0) next.checklist = patch.checklist;
          else delete next.checklist;
        }
        if (patch.dueDate !== undefined) {
          if (patch.dueDate) next.dueDate = patch.dueDate;
          else delete next.dueDate;
        }
        if (patch.priority !== undefined) {
          if (patch.priority) next.priority = true;
          else delete next.priority;
        }
        return { ...prev, cards: { ...prev.cards, [cardId]: next } };
      });
    },
    [],
  );

  const toggleChecklistItem = useCallback((cardId: string, itemId: string) => {
    setState((prev) => {
      const existing = prev.cards[cardId];
      if (!existing?.checklist) return prev;
      const checklist = existing.checklist.map((item) =>
        item.id === itemId ? { ...item, done: !item.done } : item,
      );
      return { ...prev, cards: { ...prev.cards, [cardId]: { ...existing, checklist } } };
    });
  }, []);

  const deleteCard = useCallback(
    (cardId: string) => {
      setState((prev) => {
        if (!prev.cards[cardId]) return prev;
        pushUndo('Card deleted', prev);
        const cards = { ...prev.cards };
        delete cards[cardId];
        return {
          ...prev,
          cards,
          columns: prev.columns.map((col) => ({
            ...col,
            cardIds: col.cardIds.filter((id) => id !== cardId),
          })),
        };
      });
    },
    [pushUndo],
  );

  /**
   * Move a card to `toColumnId` at position `toIndex`. Works both within a
   * column (reorder) and across columns. `toIndex` is clamped to the target
   * length; passing a large number appends.
   */
  const moveCard = useCallback((cardId: string, toColumnId: string, toIndex: number) => {
    setState((prev) => {
      // Remove the card id from wherever it currently lives.
      const columns = prev.columns.map((col) => ({
        ...col,
        cardIds: col.cardIds.filter((id) => id !== cardId),
      }));
      const target = columns.find((col) => col.id === toColumnId);
      if (!target) return prev;
      const index = Math.max(0, Math.min(toIndex, target.cardIds.length));
      target.cardIds = [
        ...target.cardIds.slice(0, index),
        cardId,
        ...target.cardIds.slice(index),
      ];
      return { ...prev, columns };
    });
  }, []);

  /** Move a column to a new index in the row (clamped). */
  const moveColumn = useCallback((columnId: string, toIndex: number) => {
    setState((prev) => {
      const from = prev.columns.findIndex((col) => col.id === columnId);
      if (from === -1) return prev;
      const columns = [...prev.columns];
      const [moved] = columns.splice(from, 1);
      const index = Math.max(0, Math.min(toIndex, columns.length));
      columns.splice(index, 0, moved);
      return { ...prev, columns };
    });
  }, []);

  /** Set or clear (pass null) a card's due date. */
  const setCardDueDate = useCallback((cardId: string, dueDate: string | null) => {
    setState((prev) => {
      const existing = prev.cards[cardId];
      if (!existing) return prev;
      const next = { ...existing };
      if (dueDate) next.dueDate = dueDate;
      else delete next.dueDate;
      return { ...prev, cards: { ...prev.cards, [cardId]: next } };
    });
  }, []);

  /** Create a reusable tag and return its id. */
  const createTag = useCallback((name: string, color: string) => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const id = makeId();
    setState((prev) => ({
      ...prev,
      tags: { ...prev.tags, [id]: { id, name: trimmed, color } },
    }));
    return id;
  }, []);

  /** Rename and/or recolor an existing tag. Empty names are ignored. */
  const updateTag = useCallback(
    (tagId: string, patch: { name?: string; color?: string }) => {
      setState((prev) => {
        const existing = prev.tags[tagId];
        if (!existing) return prev;
        const next = { ...existing };
        if (patch.name !== undefined) {
          const trimmed = patch.name.trim();
          if (!trimmed) return prev; // don't allow blanking a tag name
          next.name = trimmed;
        }
        if (patch.color !== undefined) next.color = patch.color;
        return { ...prev, tags: { ...prev.tags, [tagId]: next } };
      });
    },
    [],
  );

  /** Delete a tag from the palette and remove it from every card. */
  const deleteTag = useCallback((tagId: string) => {
    setState((prev) => {
      const tags = { ...prev.tags };
      delete tags[tagId];
      const cards: typeof prev.cards = {};
      for (const [id, card] of Object.entries(prev.cards)) {
        cards[id] = card.tagIds.includes(tagId)
          ? { ...card, tagIds: card.tagIds.filter((t) => t !== tagId) }
          : card;
      }
      return { ...prev, tags, cards };
    });
  }, []);

  /**
   * Archive a card: take it off the board (remove from its column) but keep it
   * in the cards map, tagged with when and where it was archived so it can be
   * restored later.
   */
  const archiveCard = useCallback((cardId: string) => {
    setState((prev) => {
      const card = prev.cards[cardId];
      if (!card || card.archivedAt) return prev;
      const fromColumn = prev.columns.find((col) => col.cardIds.includes(cardId));
      return {
        ...prev,
        cards: {
          ...prev.cards,
          [cardId]: {
            ...card,
            archivedAt: new Date().toISOString(),
            archivedFrom: fromColumn?.id,
          },
        },
        columns: prev.columns.map((col) =>
          col.cardIds.includes(cardId)
            ? { ...col, cardIds: col.cardIds.filter((id) => id !== cardId) }
            : col,
        ),
      };
    });
  }, []);

  /** Archive every card currently in a column, emptying it. */
  const archiveAllInColumn = useCallback(
    (columnId: string) => {
      setState((prev) => {
        const column = prev.columns.find((col) => col.id === columnId);
        if (!column || column.cardIds.length === 0) return prev;
        const count = column.cardIds.length;
        pushUndo(`Archived ${count} card${count === 1 ? '' : 's'}`, prev);
        const now = new Date().toISOString();
        const cards = { ...prev.cards };
        for (const id of column.cardIds) {
          const card = cards[id];
          if (card) cards[id] = { ...card, archivedAt: now, archivedFrom: columnId };
        }
        return {
          ...prev,
          cards,
          columns: prev.columns.map((col) =>
            col.id === columnId ? { ...col, cardIds: [] } : col,
          ),
        };
      });
    },
    [pushUndo],
  );

  /**
   * Restore an archived card to the board. It returns to the column it was
   * archived from when that still exists, otherwise to the first column.
   */
  const restoreCard = useCallback((cardId: string) => {
    setState((prev) => {
      const card = prev.cards[cardId];
      if (!card || !card.archivedAt) return prev;
      const target =
        prev.columns.find((col) => col.id === card.archivedFrom) ?? prev.columns[0];
      if (!target) return prev; // no columns to restore into
      const { archivedAt: _a, archivedFrom: _f, ...rest } = card;
      return {
        ...prev,
        cards: { ...prev.cards, [cardId]: rest },
        columns: prev.columns.map((col) =>
          col.id === target.id ? { ...col, cardIds: [...col.cardIds, cardId] } : col,
        ),
      };
    });
  }, []);

  /** Restore every archived card back to its original (or first) column. */
  const restoreAllArchived = useCallback(() => {
    setState((prev) => {
      const archivedCards = Object.values(prev.cards).filter((c) => c.archivedAt);
      if (archivedCards.length === 0 || prev.columns.length === 0) return prev;
      const cards = { ...prev.cards };
      const colAdditions = new Map<string, string[]>();
      for (const card of archivedCards) {
        const target =
          prev.columns.find((col) => col.id === card.archivedFrom) ?? prev.columns[0];
        const { archivedAt: _a, archivedFrom: _f, ...rest } = card;
        cards[card.id] = rest;
        const list = colAdditions.get(target.id) ?? [];
        list.push(card.id);
        colAdditions.set(target.id, list);
      }
      return {
        ...prev,
        cards,
        columns: prev.columns.map((col) => {
          const added = colAdditions.get(col.id);
          return added ? { ...col, cardIds: [...col.cardIds, ...added] } : col;
        }),
      };
    });
  }, []);

  /** Permanently delete all archived cards (undoable via toast). */
  const clearArchive = useCallback(() => {
    setState((prev) => {
      const archivedIds = Object.values(prev.cards)
        .filter((c) => c.archivedAt)
        .map((c) => c.id);
      if (archivedIds.length === 0) return prev;
      pushUndo(
        `Emptied archive (${archivedIds.length} card${archivedIds.length === 1 ? '' : 's'})`,
        prev,
      );
      const cards = { ...prev.cards };
      for (const id of archivedIds) delete cards[id];
      return { ...prev, cards };
    });
  }, [pushUndo]);

  /** Flag or unflag a card as priority. */
  const toggleCardPriority = useCallback((cardId: string) => {
    setState((prev) => {
      const card = prev.cards[cardId];
      if (!card) return prev;
      const next = { ...card };
      if (card.priority) delete next.priority;
      else next.priority = true;
      return { ...prev, cards: { ...prev.cards, [cardId]: next } };
    });
  }, []);

  /** Add or remove a tag from a card. */
  const toggleCardTag = useCallback((cardId: string, tagId: string) => {
    setState((prev) => {
      const card = prev.cards[cardId];
      if (!card) return prev;
      const has = card.tagIds.includes(tagId);
      const tagIds = has
        ? card.tagIds.filter((t) => t !== tagId)
        : [...card.tagIds, tagId];
      return { ...prev, cards: { ...prev.cards, [cardId]: { ...card, tagIds } } };
    });
  }, []);

  const addColumn = useCallback((title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      columns: [...prev.columns, { id: makeId(), title: trimmed, cardIds: [] }],
    }));
  }, []);

  const renameColumn = useCallback((columnId: string, title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      columns: prev.columns.map((col) =>
        col.id === columnId ? { ...col, title: trimmed } : col,
      ),
    }));
  }, []);

  const updateColumnMeta = useCallback(
    (
      columnId: string,
      patch: { title?: string; color?: string | null; wipLimit?: number | null },
    ) => {
      setState((prev) => ({
        ...prev,
        columns: prev.columns.map((col) => {
          if (col.id !== columnId) return col;
          const next = { ...col };
          if (patch.title !== undefined) {
            const trimmed = patch.title.trim();
            if (trimmed) next.title = trimmed;
          }
          if (patch.color !== undefined) {
            if (patch.color) next.color = patch.color;
            else delete next.color;
          }
          if (patch.wipLimit !== undefined) {
            if (patch.wipLimit && patch.wipLimit > 0) next.wipLimit = Math.floor(patch.wipLimit);
            else delete next.wipLimit;
          }
          return next;
        }),
      }));
    },
    [],
  );

  const deleteColumn = useCallback(
    (columnId: string) => {
      setState((prev) => {
        const column = prev.columns.find((col) => col.id === columnId);
        if (!column) return prev;
        pushUndo(`Column "${column.title}" deleted`, prev);
        const cards = { ...prev.cards };
        for (const id of column.cardIds) delete cards[id];
        return {
          ...prev,
          cards,
          columns: prev.columns.filter((col) => col.id !== columnId),
        };
      });
    },
    [pushUndo],
  );

  return {
    state,
    status,
    renameBoard,
    importBoard,
    addCard,
    updateCard,
    updateCardDetails,
    toggleChecklistItem,
    deleteCard,
    moveCard,
    setCardDueDate,
    createTag,
    updateTag,
    deleteTag,
    toggleCardTag,
    toggleCardPriority,
    archiveCard,
    archiveAllInColumn,
    restoreCard,
    restoreAllArchived,
    clearArchive,
    addColumn,
    renameColumn,
    updateColumnMeta,
    deleteColumn,
    moveColumn,
    undoToast,
    undo,
    dismissUndo,
  };
}

export type BoardApi = ReturnType<typeof useBoard>;
