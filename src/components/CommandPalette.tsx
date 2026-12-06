import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BoardApi } from '../useBoard';
import type { ThemeApi } from '../useTheme';
import type { ViewMode } from './BoardToolbar';
import { parseSmartCardInput } from '../smartParse';

interface CommandPaletteProps {
  api: BoardApi;
  theme: ThemeApi;
  viewMode: ViewMode;
  sortByDue: boolean;
  priorityOnly: boolean;
  dueUrgentOnly: boolean;
  onViewChange: (mode: ViewMode) => void;
  onToggleSort: () => void;
  onTogglePriorityOnly: () => void;
  onToggleDueUrgentOnly: () => void;
  onClearAllFilters: () => void;
  onOpenCard: (cardId: string) => void;
  onOpenArchive: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  badgeColor?: string;
  onSelect: () => void;
}

export default function CommandPalette({
  api,
  theme,
  viewMode,
  sortByDue,
  priorityOnly,
  dueUrgentOnly,
  onViewChange,
  onToggleSort,
  onTogglePriorityOnly,
  onToggleDueUrgentOnly,
  onClearAllFilters,
  onOpenCard,
  onOpenArchive,
  onOpenSettings,
  onClose,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const cardColumnTitle = useMemo(() => {
    const map = new Map<string, string>();
    for (const col of api.state.columns) {
      for (const cid of col.cardIds) map.set(cid, col.title);
    }
    return map;
  }, [api.state.columns]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteItem[] = [];

    // 1. Matching cards
    const cards = Object.values(api.state.cards);
    for (const card of cards) {
      const tagNames = card.tagIds
        .map((tid) => api.state.tags[tid]?.name ?? '')
        .join(' ')
        .toLowerCase();
      const hay = `${card.title} ${card.description ?? ''} ${tagNames}`.toLowerCase();
      if (!q || hay.includes(q)) {
        const colName = card.archivedAt
          ? 'Archived'
          : (cardColumnTitle.get(card.id) ?? 'Board');
        list.push({
          id: `card:${card.id}`,
          group: 'Cards',
          label: card.title,
          hint: colName,
          badgeColor: card.priority ? 'var(--accent)' : undefined,
          onSelect: () => {
            onClose();
            onOpenCard(card.id);
          },
        });
      }
    }

    // 2. Quick Capture when query is non-empty
    if (query.trim() && api.state.columns.length > 0) {
      const parsed = parseSmartCardInput(query, api.state.tags);
      const cleanTitle = parsed.title || query.trim();
      for (const col of api.state.columns) {
        list.push({
          id: `create:${col.id}`,
          group: 'Quick Capture',
          label: `Create “${cleanTitle}”`,
          hint: `in ${col.title}`,
          badgeColor: col.color,
          onSelect: () => {
            const newId = api.addCard(col.id, cleanTitle, {
              tagIds: parsed.tagIds,
              dueDate: parsed.dueDate,
              priority: parsed.priority,
            });
            onClose();
            if (newId && (parsed.hasSmartTokens || query.length > 40)) {
              // Keep user on board with card added cleanly
            }
          },
        });
      }
    }

    // 3. Actions & Commands
    const commands: PaletteItem[] = [
      {
        id: 'cmd:view-board',
        group: 'Actions',
        label: 'Switch to Board view',
        hint: viewMode === 'board' ? 'Active' : undefined,
        onSelect: () => {
          onViewChange('board');
          onClose();
        },
      },
      {
        id: 'cmd:view-tags',
        group: 'Actions',
        label: 'Switch to By tag view',
        hint: viewMode === 'tags' ? 'Active' : undefined,
        onSelect: () => {
          onViewChange('tags');
          onClose();
        },
      },
      {
        id: 'cmd:sort-due',
        group: 'Actions',
        label: sortByDue ? 'Disable Sort by due date' : 'Sort cards by due date',
        onSelect: () => {
          onToggleSort();
          onClose();
        },
      },
      {
        id: 'cmd:filter-priority',
        group: 'Actions',
        label: priorityOnly ? 'Clear Priority filter' : 'Filter: Priority cards only',
        onSelect: () => {
          onTogglePriorityOnly();
          onClose();
        },
      },
      {
        id: 'cmd:filter-urgent',
        group: 'Actions',
        label: dueUrgentOnly
          ? 'Clear Overdue / Today filter'
          : 'Filter: Overdue or due today',
        onSelect: () => {
          onToggleDueUrgentOnly();
          onClose();
        },
      },
      {
        id: 'cmd:clear-filters',
        group: 'Actions',
        label: 'Reset all active filters & search',
        onSelect: () => {
          onClearAllFilters();
          onClose();
        },
      },
      {
        id: 'cmd:open-archive',
        group: 'Actions',
        label: 'Open Archive',
        onSelect: () => {
          onClose();
          onOpenArchive();
        },
      },
      {
        id: 'cmd:open-settings',
        group: 'Actions',
        label: 'Open Settings',
        onSelect: () => {
          onClose();
          onOpenSettings();
        },
      },
      {
        id: 'cmd:theme-light',
        group: 'Appearance',
        label: 'Theme: Light mode',
        hint: theme.mode === 'light' ? 'Active' : undefined,
        onSelect: () => {
          theme.setMode('light');
          onClose();
        },
      },
      {
        id: 'cmd:theme-dark',
        group: 'Appearance',
        label: 'Theme: Dark mode',
        hint: theme.mode === 'dark' ? 'Active' : undefined,
        onSelect: () => {
          theme.setMode('dark');
          onClose();
        },
      },
      {
        id: 'cmd:theme-system',
        group: 'Appearance',
        label: 'Theme: Match system',
        hint: theme.mode === 'system' ? 'Active' : undefined,
        onSelect: () => {
          theme.setMode('system');
          onClose();
        },
      },
    ];

    for (const cmd of commands) {
      if (!q || cmd.label.toLowerCase().includes(q) || cmd.group.toLowerCase().includes(q)) {
        list.push(cmd);
      }
    }

    // When no search query is typed, cap initial card list to 8 so actions stay visible.
    if (!q) {
      const cardSlice = list.filter((i) => i.group === 'Cards').slice(0, 6);
      const rest = list.filter((i) => i.group !== 'Cards');
      return [...cardSlice, ...rest];
    }

    return list.slice(0, 30);
  }, [
    query,
    api,
    cardColumnTitle,
    viewMode,
    sortByDue,
    priorityOnly,
    dueUrgentOnly,
    theme,
    onClose,
    onOpenCard,
    onViewChange,
    onToggleSort,
    onTogglePriorityOnly,
    onToggleDueUrgentOnly,
    onClearAllFilters,
    onOpenArchive,
    onOpenSettings,
  ]);

  const clampedIndex = items.length > 0 ? Math.min(activeIndex, items.length - 1) : 0;

  useEffect(() => {
    const activeEl = listRef.current?.querySelector<HTMLElement>(
      `[data-palette-idx="${clampedIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [clampedIndex]);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (items.length > 0) {
        setActiveIndex((clampedIndex + 1) % items.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length > 0) {
        setActiveIndex((clampedIndex - 1 + items.length) % items.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = items[clampedIndex];
      if (target) target.onSelect();
    }
  }

  return createPortal(
    <div
      className="modal-overlay cmd-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="cmd-palette"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onKeyDown={handleKeyDown}
      >
        <div className="cmd-palette__input-row">
          <SearchIcon />
          <input
            ref={inputRef}
            className="cmd-palette__input"
            placeholder="Jump to card, run a command, or type to create a card (#tag ! @tomorrow)…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
          />
          <kbd className="toolbar-kbd">ESC</kbd>
        </div>

        <div className="cmd-palette__list" ref={listRef} role="listbox">
          {items.length === 0 ? (
            <p className="cmd-palette__empty">No matching cards or commands.</p>
          ) : (
            items.map((item, idx) => {
              const prevGroup = idx > 0 ? items[idx - 1].group : null;
              const showGroup = item.group !== prevGroup;
              const isActive = idx === clampedIndex;
              return (
                <div key={item.id}>
                  {showGroup && <div className="cmd-palette__group">{item.group}</div>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    data-palette-idx={idx}
                    className={`cmd-palette__item${isActive ? ' is-active' : ''}`}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.onSelect}
                  >
                    {item.badgeColor && (
                      <span
                        className="cmd-palette__dot"
                        style={{ background: item.badgeColor }}
                      />
                    )}
                    <span className="cmd-palette__label">{item.label}</span>
                    {item.hint && <span className="cmd-palette__hint">{item.hint}</span>}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="cmd-palette__icon">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}
