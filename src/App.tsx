import { useCallback, useEffect, useState } from 'react';
import Board from './components/Board';
import TagBoard from './components/TagBoard';
import BoardToolbar, { type ViewMode } from './components/BoardToolbar';
import Settings from './components/Settings';
import Archive from './components/Archive';
import CardDetailModal from './components/CardDetailModal';
import CommandPalette from './components/CommandPalette';
import { useBoard } from './useBoard';
import { useCollapsedColumns } from './useCollapsedColumns';
import { useTheme } from './useTheme';

const VIEW_PREFS_KEY = 'kanban-view-prefs-v1';

interface ViewPrefs {
  viewMode: ViewMode;
  sortByDue: boolean;
  filterTagIds: string[];
  priorityOnly: boolean;
  dueUrgentOnly: boolean;
  untaggedOnly: boolean;
}

function loadViewPrefs(): ViewPrefs {
  try {
    const raw = localStorage.getItem(VIEW_PREFS_KEY);
    if (!raw) {
      return {
        viewMode: 'board',
        sortByDue: false,
        filterTagIds: [],
        priorityOnly: false,
        dueUrgentOnly: false,
        untaggedOnly: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<ViewPrefs>;
    return {
      viewMode: parsed.viewMode === 'tags' ? 'tags' : 'board',
      sortByDue: Boolean(parsed.sortByDue),
      filterTagIds: Array.isArray(parsed.filterTagIds)
        ? parsed.filterTagIds.filter((id): id is string => typeof id === 'string')
        : [],
      priorityOnly: Boolean(parsed.priorityOnly),
      dueUrgentOnly: Boolean(parsed.dueUrgentOnly),
      untaggedOnly: Boolean(parsed.untaggedOnly),
    };
  } catch {
    return {
      viewMode: 'board',
      sortByDue: false,
      filterTagIds: [],
      priorityOnly: false,
      dueUrgentOnly: false,
      untaggedOnly: false,
    };
  }
}

export default function App() {
  const api = useBoard();
  const theme = useTheme();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  // View options (persisted per-device in localStorage).
  const [initialPrefs] = useState(loadViewPrefs);
  const [viewMode, setViewMode] = useState<ViewMode>(initialPrefs.viewMode);
  const [sortByDue, setSortByDue] = useState(initialPrefs.sortByDue);
  const [filterTagIds, setFilterTagIds] = useState<string[]>(initialPrefs.filterTagIds);
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityOnly, setPriorityOnly] = useState(initialPrefs.priorityOnly);
  const [dueUrgentOnly, setDueUrgentOnly] = useState(initialPrefs.dueUrgentOnly);
  const [untaggedOnly, setUntaggedOnly] = useState(initialPrefs.untaggedOnly);

  useEffect(() => {
    try {
      localStorage.setItem(
        VIEW_PREFS_KEY,
        JSON.stringify({
          viewMode,
          sortByDue,
          filterTagIds,
          priorityOnly,
          dueUrgentOnly,
          untaggedOnly,
        }),
      );
    } catch {
      /* ignore write failures (private mode, quota, etc.) */
    }
  }, [viewMode, sortByDue, filterTagIds, priorityOnly, dueUrgentOnly, untaggedOnly]);

  // Keep document.title synchronized with the board title.
  useEffect(() => {
    document.title = api.state.title || 'Kando';
  }, [api.state.title]);

  // Global Cmd+K / Ctrl+K shortcut for Command Palette, and Cmd+Z / Ctrl+Z for Undo toast.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((open) => !open);
      } else if (
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        e.key.toLowerCase() === 'z' &&
        api.undoToast
      ) {
        const el = e.target as HTMLElement | null;
        const tag = el?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || el?.isContentEditable) return;
        e.preventDefault();
        api.undo();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [api]);

  const clearAllFilters = useCallback(() => {
    setFilterTagIds([]);
    setPriorityOnly(false);
    setDueUrgentOnly(false);
    setUntaggedOnly(false);
    setSearchQuery('');
  }, []);

  // Per-device (not synced) collapsed columns, persisted in localStorage.
  const { collapsed: collapsedColumns, toggle: onToggleCollapse } = useCollapsedColumns();

  const allCards = Object.values(api.state.cards);
  const cardCount = allCards.filter((c) => !c.archivedAt).length;
  const archivedCount = allCards.length - cardCount;

  return (
    <div className="app">
      <BoardToolbar
        api={api}
        cardCount={cardCount}
        viewMode={viewMode}
        onViewChange={setViewMode}
        sortByDue={sortByDue}
        onToggleSort={() => setSortByDue((v) => !v)}
        filterTagIds={filterTagIds}
        onFilterChange={setFilterTagIds}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        priorityOnly={priorityOnly}
        onTogglePriorityOnly={() => setPriorityOnly((v) => !v)}
        dueUrgentOnly={dueUrgentOnly}
        onToggleDueUrgentOnly={() => setDueUrgentOnly((v) => !v)}
        untaggedOnly={untaggedOnly}
        onToggleUntaggedOnly={() => setUntaggedOnly((v) => !v)}
        onClearAllFilters={clearAllFilters}
        archivedCount={archivedCount}
        onOpenArchive={() => setArchiveOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenCommandPalette={() => setCommandOpen(true)}
      />
      <main className="app-main">
        {viewMode === 'board' ? (
          <Board
            api={api}
            sortByDue={sortByDue}
            filterTagIds={filterTagIds}
            searchQuery={searchQuery}
            priorityOnly={priorityOnly}
            dueUrgentOnly={dueUrgentOnly}
            untaggedOnly={untaggedOnly}
            collapsedColumns={collapsedColumns}
            onToggleCollapse={onToggleCollapse}
            onOpenCard={setSelectedCardId}
          />
        ) : (
          <TagBoard
            api={api}
            sortByDue={sortByDue}
            searchQuery={searchQuery}
            priorityOnly={priorityOnly}
            dueUrgentOnly={dueUrgentOnly}
            onOpenCard={setSelectedCardId}
          />
        )}
      </main>
      {settingsOpen && (
        <Settings api={api} theme={theme} onClose={() => setSettingsOpen(false)} />
      )}
      {archiveOpen && (
        <Archive
          api={api}
          onClose={() => setArchiveOpen(false)}
          onOpenCard={setSelectedCardId}
        />
      )}
      {commandOpen && (
        <CommandPalette
          api={api}
          theme={theme}
          viewMode={viewMode}
          sortByDue={sortByDue}
          priorityOnly={priorityOnly}
          dueUrgentOnly={dueUrgentOnly}
          onViewChange={setViewMode}
          onToggleSort={() => setSortByDue((v) => !v)}
          onTogglePriorityOnly={() => setPriorityOnly((v) => !v)}
          onToggleDueUrgentOnly={() => setDueUrgentOnly((v) => !v)}
          onClearAllFilters={clearAllFilters}
          onOpenCard={setSelectedCardId}
          onOpenArchive={() => setArchiveOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onClose={() => setCommandOpen(false)}
        />
      )}
      {selectedCardId && api.state.cards[selectedCardId] && (
        <CardDetailModal
          cardId={selectedCardId}
          api={api}
          onClose={() => setSelectedCardId(null)}
        />
      )}
      {api.undoToast && (
        <div className="undo-toast" role="status" aria-live="polite">
          <span className="undo-toast__label">{api.undoToast.label}</span>
          <button type="button" className="undo-toast__btn" onClick={api.undo}>
            Undo
          </button>
          <button
            type="button"
            className="undo-toast__close"
            aria-label="Dismiss"
            onClick={api.dismissUndo}
          >
            &times;
          </button>
        </div>
      )}
    </div>
  );
}
