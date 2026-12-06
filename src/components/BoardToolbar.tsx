import { useEffect, useRef, useState } from 'react';
import type { BoardApi, SyncStatus } from '../useBoard';

export type ViewMode = 'board' | 'tags';

const STATUS_LABEL: Record<SyncStatus, string> = {
  connecting: 'Connecting…',
  synced: 'Synced',
  saving: 'Saving…',
  offline: 'Offline',
};

interface BoardToolbarProps {
  api: BoardApi;
  cardCount: number;
  viewMode: ViewMode;
  onViewChange: (mode: ViewMode) => void;
  sortByDue: boolean;
  onToggleSort: () => void;
  filterTagIds: string[];
  onFilterChange: (tagIds: string[]) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  priorityOnly: boolean;
  onTogglePriorityOnly: () => void;
  dueUrgentOnly: boolean;
  onToggleDueUrgentOnly: () => void;
  untaggedOnly: boolean;
  onToggleUntaggedOnly: () => void;
  onClearAllFilters: () => void;
  archivedCount: number;
  onOpenArchive: () => void;
  onOpenSettings: () => void;
  onOpenCommandPalette: () => void;
}

export default function BoardToolbar({
  api,
  cardCount,
  viewMode,
  onViewChange,
  sortByDue,
  onToggleSort,
  filterTagIds,
  onFilterChange,
  searchQuery,
  onSearchChange,
  priorityOnly,
  onTogglePriorityOnly,
  dueUrgentOnly,
  onToggleDueUrgentOnly,
  untaggedOnly,
  onToggleUntaggedOnly,
  onClearAllFilters,
  archivedCount,
  onOpenArchive,
  onOpenSettings,
  onOpenCommandPalette,
}: BoardToolbarProps) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const boardTitle = api.state.title || 'Kando';
  const [titleDraft, setTitleDraft] = useState(boardTitle);

  const filterRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [editingTitle]);

  // Close the filter popover on outside click or Escape.
  useEffect(() => {
    if (!filterOpen) return;
    function onDocMouseDown(e: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setFilterOpen(false);
    }
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [filterOpen]);

  // Focus search with '/' when not already typing in a field.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchRef.current?.focus();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  function commitBoardTitle() {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== boardTitle) {
      api.renameBoard(trimmed);
    }
    setEditingTitle(false);
  }

  const tags = Object.values(api.state.tags);
  const tagFilterCount = viewMode === 'board' ? filterTagIds.length + (untaggedOnly ? 1 : 0) : 0;
  const activeFilterCount = tagFilterCount + (priorityOnly ? 1 : 0) + (dueUrgentOnly ? 1 : 0);
  const hasAnyFilter = activeFilterCount > 0 || searchQuery.trim().length > 0;

  function toggleTag(tagId: string) {
    onFilterChange(
      filterTagIds.includes(tagId)
        ? filterTagIds.filter((id) => id !== tagId)
        : [...filterTagIds, tagId],
    );
  }

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <>
      <header className="topbar">
        <div className="topbar__left">
          <div className="app-header__brand">
            <span className="app-header__mark" aria-hidden="true" />
            {editingTitle ? (
              <input
                ref={titleInputRef}
                className="topbar__title-input"
                value={titleDraft}
                aria-label="Board title"
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitBoardTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitBoardTitle();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setTitleDraft(boardTitle);
                    setEditingTitle(false);
                  }
                }}
              />
            ) : (
              <button
                type="button"
                className="topbar__title-btn"
                title="Click to rename board"
                onClick={() => {
                  setTitleDraft(boardTitle);
                  setEditingTitle(true);
                }}
              >
                {boardTitle}
              </button>
            )}
          </div>

          <span
            className={`sync-pill sync-pill--${api.status}`}
            title={`${api.state.columns.length} columns · ${cardCount} active cards · ${STATUS_LABEL[api.status]}`}
          >
            <span className="sync-pill__dot" aria-hidden="true" />
            <span className="sync-pill__text">{STATUS_LABEL[api.status]}</span>
          </span>

          <div className="topbar__divider" aria-hidden="true" />

          <div className="toolbar-segmented" role="group" aria-label="View">
            <button
              type="button"
              className={`toolbar-segmented__btn${viewMode === 'board' ? ' is-active' : ''}`}
              aria-pressed={viewMode === 'board'}
              onClick={() => onViewChange('board')}
            >
              Board
            </button>
            <button
              type="button"
              className={`toolbar-segmented__btn${viewMode === 'tags' ? ' is-active' : ''}`}
              aria-pressed={viewMode === 'tags'}
              onClick={() => onViewChange('tags')}
            >
              By tag
            </button>
          </div>
        </div>

        <div className="topbar__right">
          <div className="toolbar-search">
            <SearchIcon />
            <input
              ref={searchRef}
              type="search"
              className="toolbar-search__input"
              placeholder="Search…"
              aria-label="Search cards"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  if (searchQuery) {
                    e.preventDefault();
                    onSearchChange('');
                  } else {
                    (e.target as HTMLInputElement).blur();
                  }
                }
              }}
            />
            {searchQuery ? (
              <button
                type="button"
                className="toolbar-search__clear"
                aria-label="Clear search"
                onClick={() => onSearchChange('')}
              >
                &times;
              </button>
            ) : (
              <kbd className="toolbar-kbd" aria-hidden="true">
                /
              </kbd>
            )}
          </div>

          <button
            type="button"
            className={`toolbar-btn${sortByDue ? ' is-active' : ''}`}
            aria-pressed={sortByDue}
            onClick={onToggleSort}
            title="Sort cards by due date (undated last)"
          >
            <SortIcon />
            <span className="toolbar-btn__label">Sort</span>
          </button>

          <div className="toolbar-filter" ref={filterRef}>
            <button
              type="button"
              className={`toolbar-btn${activeFilterCount > 0 ? ' is-active' : ''}`}
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen((v) => !v)}
              title="Filter cards"
            >
              <FilterIcon />
              <span className="toolbar-btn__label">Filter</span>
              {activeFilterCount > 0 && (
                <span className="toolbar-btn__badge">{activeFilterCount}</span>
              )}
            </button>

            {filterOpen && (
              <div className="toolbar-popover" role="menu">
                <div className="toolbar-popover__heading">
                  <span>Quick filters</span>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      className="toolbar-popover__clear"
                      onClick={onClearAllFilters}
                    >
                      Reset
                    </button>
                  )}
                </div>
                <ul className="toolbar-popover__list">
                  <li>
                    <button
                      type="button"
                      className={`toolbar-popover__option${priorityOnly ? ' is-on' : ''}`}
                      onClick={onTogglePriorityOnly}
                    >
                      <FlagIcon />
                      <span className="toolbar-popover__name">Priority only</span>
                      <span className="toolbar-popover__check" aria-hidden="true">
                        {priorityOnly ? '✓' : ''}
                      </span>
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className={`toolbar-popover__option${dueUrgentOnly ? ' is-on' : ''}`}
                      onClick={onToggleDueUrgentOnly}
                    >
                      <ClockIcon />
                      <span className="toolbar-popover__name">Overdue or due today</span>
                      <span className="toolbar-popover__check" aria-hidden="true">
                        {dueUrgentOnly ? '✓' : ''}
                      </span>
                    </button>
                  </li>
                  {viewMode === 'board' && (
                    <li>
                      <button
                        type="button"
                        className={`toolbar-popover__option${untaggedOnly ? ' is-on' : ''}`}
                        onClick={onToggleUntaggedOnly}
                      >
                        <span className="toolbar-popover__swatch toolbar-popover__swatch--empty" />
                        <span className="toolbar-popover__name">Untagged cards</span>
                        <span className="toolbar-popover__check" aria-hidden="true">
                          {untaggedOnly ? '✓' : ''}
                        </span>
                      </button>
                    </li>
                  )}
                </ul>

                {viewMode === 'board' && (
                  <>
                    <div className="toolbar-popover__heading toolbar-popover__heading--spaced">
                      <span>Tags</span>
                    </div>
                    {tags.length > 0 ? (
                      <ul className="toolbar-popover__list">
                        {tags.map((tag) => {
                          const on = filterTagIds.includes(tag.id);
                          return (
                            <li key={tag.id}>
                              <button
                                type="button"
                                className={`toolbar-popover__option${on ? ' is-on' : ''}`}
                                onClick={() => toggleTag(tag.id)}
                              >
                                <span
                                  className="toolbar-popover__swatch"
                                  style={{ background: tag.color }}
                                />
                                <span className="toolbar-popover__name">{tag.name}</span>
                                <span className="toolbar-popover__check" aria-hidden="true">
                                  {on ? '✓' : ''}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="toolbar-popover__empty">No tags yet.</p>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            className="toolbar-btn toolbar-btn--cmd"
            onClick={onOpenCommandPalette}
            title="Command palette (Cmd+K / Ctrl+K)"
            aria-label="Open command palette"
          >
            <CommandIcon />
            <kbd className="toolbar-kbd">{isMac ? '⌘K' : 'Ctrl+K'}</kbd>
          </button>

          <button
            type="button"
            className="toolbar-btn"
            onClick={onOpenArchive}
            title="View archived cards"
            aria-label="Archive"
          >
            <ArchiveIcon />
            <span className="toolbar-btn__label">Archive</span>
            {archivedCount > 0 && <span className="toolbar-btn__badge">{archivedCount}</span>}
          </button>

          <button
            type="button"
            className="toolbar-icon-btn"
            aria-label="Settings"
            title="Settings"
            onClick={onOpenSettings}
          >
            <GearIcon />
          </button>
        </div>
      </header>

      {hasAnyFilter && (
        <div className="filter-bar" role="region" aria-label="Active filters">
          <span className="filter-bar__label">Filtered by:</span>
          {searchQuery.trim() && (
            <button
              type="button"
              className="filter-chip"
              onClick={() => onSearchChange('')}
              title="Remove search filter"
            >
              “{searchQuery.trim()}” <span aria-hidden="true">&times;</span>
            </button>
          )}
          {priorityOnly && (
            <button type="button" className="filter-chip" onClick={onTogglePriorityOnly}>
              Priority <span aria-hidden="true">&times;</span>
            </button>
          )}
          {dueUrgentOnly && (
            <button type="button" className="filter-chip" onClick={onToggleDueUrgentOnly}>
              Overdue / Today <span aria-hidden="true">&times;</span>
            </button>
          )}
          {viewMode === 'board' && untaggedOnly && (
            <button type="button" className="filter-chip" onClick={onToggleUntaggedOnly}>
              Untagged <span aria-hidden="true">&times;</span>
            </button>
          )}
          {viewMode === 'board' &&
            filterTagIds.map((id) => {
              const tag = api.state.tags[id];
              if (!tag) return null;
              return (
                <button
                  key={id}
                  type="button"
                  className="filter-chip"
                  onClick={() => toggleTag(id)}
                >
                  <span
                    className="filter-chip__dot"
                    style={{ background: tag.color }}
                    aria-hidden="true"
                  />
                  {tag.name} <span aria-hidden="true">&times;</span>
                </button>
              );
            })}
          <button type="button" className="filter-bar__clear" onClick={onClearAllFilters}>
            Clear all
          </button>
        </div>
      )}
    </>
  );
}

function SearchIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="toolbar-search__icon"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function SortIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 6h12M3 12h9M3 18h6" />
      <path d="M18 9v9m0 0 3-3m-3 3-3-3" />
    </svg>
  );
}

function FilterIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 4h18l-7 8v6l-4 2v-8L3 4z" />
    </svg>
  );
}

function FlagIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 21V4h13l-2 4 2 4H4" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function CommandIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3z" />
    </svg>
  );
}

function ArchiveIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8" />
      <path d="M10 12h4" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}
