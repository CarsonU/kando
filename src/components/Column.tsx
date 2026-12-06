import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useDroppable } from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Card as CardType, Column as ColumnType } from '../types';
import type { BoardApi } from '../useBoard';
import { orderCards } from '../cardOrder';
import { toISODate } from '../dateUtils';
import { parseSmartCardInput } from '../smartParse';
import { TAG_COLORS } from '../palette';
import Card from './Card';

interface ColumnProps {
  column: ColumnType;
  api: BoardApi;
  sortByDue: boolean;
  filterTagIds: string[];
  searchQuery: string;
  priorityOnly: boolean;
  dueUrgentOnly: boolean;
  untaggedOnly: boolean;
  collapsed: boolean;
  onToggleCollapse: (columnId: string) => void;
  onOpenCard: (cardId: string) => void;
  activeCardDragOriginColId: string | null;
}

export default function Column({
  column,
  api,
  sortByDue,
  filterTagIds,
  searchQuery,
  priorityOnly,
  dueUrgentOnly,
  untaggedOnly,
  collapsed,
  onToggleCollapse,
  onOpenCard,
  activeCardDragOriginColId,
}: ColumnProps) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState(column.title);
  const [menuOpen, setMenuOpen] = useState(false);

  const addRef = useRef<HTMLTextAreaElement>(null);
  const renameRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const {
    attributes: colAttributes,
    listeners: colListeners,
    setNodeRef: setColNodeRef,
    transform: colTransform,
    transition: colTransition,
    isDragging: isColumnDragging,
  } = useSortable({
    id: `col:${column.id}`,
    data: { type: 'column', columnId: column.id },
  });

  const { setNodeRef: setDropBodyRef, isOver: isBodyOver } = useDroppable({
    id: `col-drop:${column.id}`,
    data: { type: 'column-body', columnId: column.id },
  });

  useEffect(() => {
    if (adding) addRef.current?.focus();
  }, [adding]);

  useEffect(() => {
    if (renaming) {
      renameRef.current?.focus();
      renameRef.current?.select();
    }
  }, [renaming]);

  useEffect(() => {
    if (!menuOpen) return;
    function onDocMouseDown(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const activeTotalCount = useMemo(
    () =>
      column.cardIds.filter((id) => {
        const c = api.state.cards[id];
        return c && !c.archivedAt;
      }).length,
    [column.cardIds, api.state.cards],
  );

  const visibleIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const todayIso = toISODate(new Date());
    let ids = column.cardIds.filter((id) => {
      const c = api.state.cards[id];
      return c && !c.archivedAt;
    });
    if (untaggedOnly && filterTagIds.length > 0) {
      ids = ids.filter((id) => {
        const c = api.state.cards[id];
        return c.tagIds.length === 0 || c.tagIds.some((t) => filterTagIds.includes(t));
      });
    } else if (untaggedOnly) {
      ids = ids.filter((id) => api.state.cards[id].tagIds.length === 0);
    } else if (filterTagIds.length > 0) {
      ids = ids.filter((id) =>
        api.state.cards[id].tagIds.some((t) => filterTagIds.includes(t)),
      );
    }
    if (priorityOnly) {
      ids = ids.filter((id) => Boolean(api.state.cards[id].priority));
    }
    if (dueUrgentOnly) {
      ids = ids.filter((id) => {
        const due = api.state.cards[id].dueDate;
        return Boolean(due && due <= todayIso);
      });
    }
    if (q) {
      ids = ids.filter((id) => {
        const c = api.state.cards[id];
        return (
          c.title.toLowerCase().includes(q) ||
          Boolean(c.description && c.description.toLowerCase().includes(q))
        );
      });
    }
    return orderCards(ids, api.state.cards, { sortByDue });
  }, [
    column.cardIds,
    api.state.cards,
    filterTagIds,
    untaggedOnly,
    priorityOnly,
    dueUrgentOnly,
    searchQuery,
    sortByDue,
  ]);

  const sortableCardIds = useMemo(
    () => visibleIds.map((id) => `card:${id}`),
    [visibleIds],
  );

  const smartPreview = useMemo(
    () => (draft.trim() ? parseSmartCardInput(draft, api.state.tags) : null),
    [draft, api.state.tags],
  );

  function commitAdd() {
    if (draft.trim()) {
      const parsed = parseSmartCardInput(draft, api.state.tags);
      const finalTitle = parsed.title || draft.trim();
      api.addCard(column.id, finalTitle, {
        tagIds: parsed.tagIds,
        dueDate: parsed.dueDate,
        priority: parsed.priority,
      });
      setDraft('');
      addRef.current?.focus();
    } else {
      setAdding(false);
    }
  }

  function commitRename() {
    if (titleDraft.trim() && titleDraft.trim() !== column.title) {
      api.renameColumn(column.id, titleDraft);
    }
    setRenaming(false);
  }

  const isOverWip = Boolean(column.wipLimit && activeTotalCount > column.wipLimit);
  const countLabel = column.wipLimit
    ? `${visibleIds.length}/${column.wipLimit}`
    : `${visibleIds.length}`;

  const colStyle: CSSProperties = {
    transform: CSS.Translate.toString(colTransform),
    transition: colTransition,
    ...(column.color ? ({ '--col-accent': column.color } as CSSProperties) : {}),
  };

  if (collapsed) {
    return (
      <section
        ref={(node) => {
          setColNodeRef(node);
          setDropBodyRef(node);
        }}
        style={colStyle}
        className={`column column--collapsed${isBodyOver ? ' column--drop' : ''}${
          isColumnDragging ? ' column--dragging' : ''
        }${column.color ? ' column--tinted' : ''}`}
        data-column-id={column.id}
      >
        <div
          className="column__grip"
          aria-label="Drag to reorder column"
          title="Drag to reorder"
          {...colAttributes}
          {...colListeners}
        >
          <GripIcon />
        </div>
        <button
          type="button"
          className="column__collapse"
          aria-label="Expand column"
          aria-expanded={false}
          title="Expand column"
          onClick={() => onToggleCollapse(column.id)}
        >
          <ChevronIcon direction="right" />
        </button>
        {column.color && (
          <span className="column__color-dot" style={{ background: column.color }} />
        )}
        <button
          type="button"
          className="column__rail-title"
          title="Expand column"
          onClick={() => onToggleCollapse(column.id)}
        >
          {column.title}
        </button>
        <span className={`column__count${isOverWip ? ' is-over-wip' : ''}`}>
          {countLabel}
        </span>
      </section>
    );
  }

  const hiddenByFilterCount = activeTotalCount - visibleIds.length;

  return (
    <section
      ref={setColNodeRef}
      style={colStyle}
      className={`column${isBodyOver ? ' column--drop' : ''}${
        isColumnDragging ? ' column--dragging' : ''
      }${column.color ? ' column--tinted' : ''}${isOverWip ? ' column--over-wip' : ''}`}
      data-column-id={column.id}
    >
      <header className="column__header">
        <div
          className="column__grip"
          aria-label="Drag to reorder column"
          title="Drag to reorder"
          {...colAttributes}
          {...colListeners}
        >
          <GripIcon />
        </div>
        {column.color && (
          <span className="column__color-dot" style={{ background: column.color }} />
        )}
        {renaming ? (
          <input
            ref={renameRef}
            className="column__title-input"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitRename();
              } else if (e.key === 'Escape') {
                setTitleDraft(column.title);
                setRenaming(false);
              }
            }}
          />
        ) : (
          <button
            type="button"
            className="column__title"
            title="Click to rename column"
            onClick={() => {
              setTitleDraft(column.title);
              setRenaming(true);
            }}
          >
            {column.title}
          </button>
        )}
        <span
          className={`column__count${isOverWip ? ' is-over-wip' : ''}`}
          title={
            isOverWip
              ? `WIP limit exceeded (${activeTotalCount} active cards, limit ${column.wipLimit})`
              : column.wipLimit
                ? `WIP limit: ${column.wipLimit}`
                : undefined
          }
        >
          {countLabel}
        </span>

        <button
          type="button"
          className="column__collapse"
          aria-label="Collapse column"
          aria-expanded={true}
          title="Collapse column"
          onClick={() => onToggleCollapse(column.id)}
        >
          <ChevronIcon direction="left" />
        </button>

        <div className="column__menu-wrap" ref={menuRef}>
          <button
            type="button"
            className="column__menu-btn"
            aria-label="Column options"
            aria-expanded={menuOpen}
            title="Column options"
            onClick={() => setMenuOpen((v) => !v)}
          >
            <DotsIcon />
          </button>

          {menuOpen && (
            <div className="column-menu" role="menu">
              <div className="column-menu__section">
                <div className="column-menu__label">Column color</div>
                <div className="column-menu__swatches">
                  <button
                    type="button"
                    className={`column-menu__swatch column-menu__swatch--none${
                      !column.color ? ' is-selected' : ''
                    }`}
                    aria-label="No color"
                    title="None"
                    onClick={() => api.updateColumnMeta(column.id, { color: null })}
                  />
                  {TAG_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`column-menu__swatch${column.color === c ? ' is-selected' : ''}`}
                      style={{ background: c }}
                      aria-label={`Color ${c}`}
                      onClick={() => api.updateColumnMeta(column.id, { color: c })}
                    />
                  ))}
                </div>
              </div>

              <div className="column-menu__section">
                <div className="column-menu__wip-row">
                  <span className="column-menu__label">WIP limit</span>
                  <div className="column-menu__wip-controls">
                    <button
                      type="button"
                      className="column-menu__step"
                      disabled={!column.wipLimit}
                      onClick={() =>
                        api.updateColumnMeta(column.id, {
                          wipLimit: column.wipLimit && column.wipLimit > 1 ? column.wipLimit - 1 : null,
                        })
                      }
                    >
                      &minus;
                    </button>
                    <span className="column-menu__wip-val">
                      {column.wipLimit ?? 'Off'}
                    </span>
                    <button
                      type="button"
                      className="column-menu__step"
                      onClick={() =>
                        api.updateColumnMeta(column.id, {
                          wipLimit: (column.wipLimit ?? 0) + 1,
                        })
                      }
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="column-menu__actions">
                <button
                  type="button"
                  className="column-menu__item"
                  onClick={() => {
                    setMenuOpen(false);
                    setAdding(true);
                  }}
                >
                  + Add card
                </button>
                {column.cardIds.length > 0 && (
                  <button
                    type="button"
                    className="column-menu__item"
                    onClick={() => {
                      setMenuOpen(false);
                      api.archiveAllInColumn(column.id);
                    }}
                  >
                    Archive all cards ({column.cardIds.length})
                  </button>
                )}
                <button
                  type="button"
                  className="column-menu__item column-menu__item--danger"
                  onClick={() => {
                    setMenuOpen(false);
                    const count = column.cardIds.length;
                    if (
                      count === 0 ||
                      window.confirm(`Delete "${column.title}" and its ${count} card(s)?`)
                    ) {
                      api.deleteColumn(column.id);
                    }
                  }}
                >
                  Delete column
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <div className="column__list" ref={setDropBodyRef}>
        {sortByDue && activeCardDragOriginColId === column.id && (
          <p className="column__sort-hint">Sorted by due date — drag to another column</p>
        )}

        <SortableContext items={sortableCardIds} strategy={verticalListSortingStrategy}>
          {visibleIds.map((cardId) => {
            const card = api.state.cards[cardId];
            if (!card) return null;
            return (
              <SortableCardSlot
                key={cardId}
                card={card}
                columnId={column.id}
                api={api}
                onOpen={() => onOpenCard(cardId)}
              />
            );
          })}
        </SortableContext>

        {visibleIds.length === 0 && hiddenByFilterCount > 0 && (
          <p className="column__empty-filter">
            {hiddenByFilterCount} card{hiddenByFilterCount === 1 ? '' : 's'} hidden by filter
          </p>
        )}
      </div>

      {adding ? (
        <div className="composer">
          <textarea
            ref={addRef}
            className="composer__input"
            placeholder="Card title… (try #tag ! @tomorrow)"
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitAdd}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                commitAdd();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setDraft('');
                setAdding(false);
              }
            }}
          />
          {smartPreview?.hasSmartTokens && (
            <div className="composer__smart-preview">
              {smartPreview.priority && (
                <span className="card__priority-badge">!!! Priority</span>
              )}
              {smartPreview.dueDate && (
                <span className="due-pill due-pill--today">{smartPreview.dueDate}</span>
              )}
              {smartPreview.tagIds.map((tid) => {
                const tag = api.state.tags[tid];
                if (!tag) return null;
                return (
                  <span
                    key={tid}
                    className="tag-pill"
                    style={{ '--tag': tag.color } as CSSProperties}
                  >
                    {tag.name}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <button type="button" className="column__add" onClick={() => setAdding(true)}>
          + Add a card
        </button>
      )}
    </section>
  );
}

function SortableCardSlot({
  card,
  columnId,
  api,
  onOpen,
}: {
  card: CardType;
  columnId: string;
  api: BoardApi;
  onOpen: () => void;
}) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `card:${card.id}`,
    data: { type: 'card', cardId: card.id, columnId },
  });

  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} className="column__slot" {...listeners}>
      <Card
        card={card}
        columnId={columnId}
        isDragging={isDragging}
        api={api}
        onOpen={onOpen}
      />
    </div>
  );
}

function ChevronIcon({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={direction === 'left' ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} />
    </svg>
  );
}

function GripIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="9" cy="6" r="1.6" />
      <circle cx="15" cy="6" r="1.6" />
      <circle cx="9" cy="12" r="1.6" />
      <circle cx="15" cy="12" r="1.6" />
      <circle cx="9" cy="18" r="1.6" />
      <circle cx="15" cy="18" r="1.6" />
    </svg>
  );
}

function DotsIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </svg>
  );
}
