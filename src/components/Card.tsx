import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Card as CardType } from '../types';
import type { BoardApi } from '../useBoard';
import { formatSmartDue, getDueTone, isCompletedColumnTitle, parseISODate } from '../dateUtils';
import { useTodayIso } from '../useTodayIso';
import TagPicker from './TagPicker';
import DatePicker from './DatePicker';

interface CardProps {
  card: CardType;
  columnId: string;
  isDragging: boolean;
  api: BoardApi;
  onDragStart?: (cardId: string, fromColumnId: string) => void;
  onDragEnd?: () => void;
  /** When true the card cannot be dragged (used by the read-only tag view). */
  disableDrag?: boolean;
  /** Optional column name badge shown on the card (used in Tag View). */
  columnLabel?: string;
  /** Open the rich card detail drawer. */
  onOpen?: () => void;
  /** Render as a static floating drag overlay clone. */
  isOverlay?: boolean;
}

export default function Card({
  card,
  columnId,
  isDragging,
  api,
  onDragStart,
  onDragEnd,
  disableDrag = false,
  columnLabel,
  onOpen,
  isOverlay = false,
}: CardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(card.title);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editingDate, setEditingDate] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const todayIso = useTodayIso();
  const today = parseISODate(todayIso);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const moveRef = useRef<HTMLDivElement>(null);

  // Press 'D' while hovering a card to pop open its DatePicker with zero clicks.
  useEffect(() => {
    if (!hovered || isOverlay || editing || editingDate || pickerOpen || moveOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() !== 'd') return;
      const active = document.activeElement as HTMLElement | null;
      const tag = active?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active?.isContentEditable) {
        return;
      }
      if (document.querySelector('.modal-overlay, .drawer-overlay, .date-picker, .tag-picker')) {
        return;
      }
      e.preventDefault();
      setEditingDate(true);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [hovered, isOverlay, editing, editingDate, pickerOpen, moveOpen]);

  useEffect(() => {
    if (!moveOpen) return;
    function onDocMouseDown(e: MouseEvent) {
      if (moveRef.current && !moveRef.current.contains(e.target as Node)) {
        setMoveOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMoveOpen(false);
    }
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [moveOpen]);

  useEffect(() => {
    if (editing) {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.select();
      }
    }
  }, [editing]);

  function startEditing() {
    setDraft(card.title);
    setEditing(true);
  }

  function commit() {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== card.title) api.updateCard(card.id, trimmed);
    setEditing(false);
  }

  function cancel() {
    setDraft(card.title);
    setEditing(false);
  }

  if (editing) {
    return (
      <div className="card card--editing">
        <textarea
          ref={textareaRef}
          className="card__editor"
          value={draft}
          rows={2}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              cancel();
            }
          }}
        />
      </div>
    );
  }

  const cardTags = card.tagIds
    .map((id) => api.state.tags[id])
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const colIndex = api.state.columns.findIndex((c) => c.id === columnId);
  const currentCol = colIndex >= 0 ? api.state.columns[colIndex] : undefined;
  const posInCol = currentCol ? currentCol.cardIds.indexOf(card.id) : -1;
  const isCompletedCol = isCompletedColumnTitle(currentCol?.title ?? columnLabel);

  const checklist = card.checklist ?? [];
  const checkTotal = checklist.length;
  const checkDone = checklist.filter((i) => i.done).length;
  const hasNotes = Boolean(card.description?.trim());
  const hasFooter = Boolean(card.dueDate || checkTotal > 0 || hasNotes || columnLabel);

  function handleCardKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' && !e.altKey && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      if (onOpen) onOpen();
      else startEditing();
      return;
    }
    if (e.key.toLowerCase() === 'e' && !e.altKey && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      startEditing();
      return;
    }
    if (e.key.toLowerCase() === 'd' && !e.altKey && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      setEditingDate(true);
      return;
    }
    if (disableDrag || !e.altKey) return;
    if (e.key === 'ArrowUp' && currentCol && posInCol > 0) {
      e.preventDefault();
      api.moveCard(card.id, currentCol.id, posInCol - 1);
    } else if (
      e.key === 'ArrowDown' &&
      currentCol &&
      posInCol >= 0 &&
      posInCol < currentCol.cardIds.length - 1
    ) {
      e.preventDefault();
      api.moveCard(card.id, currentCol.id, posInCol + 1);
    } else if (e.key === 'ArrowLeft' && colIndex > 0) {
      e.preventDefault();
      const target = api.state.columns[colIndex - 1];
      api.moveCard(card.id, target.id, target.cardIds.length);
    } else if (e.key === 'ArrowRight' && colIndex >= 0 && colIndex < api.state.columns.length - 1) {
      e.preventDefault();
      const target = api.state.columns[colIndex + 1];
      api.moveCard(card.id, target.id, target.cardIds.length);
    }
  }

  return (
    <div
      ref={cardRef}
      className={`card${isDragging ? ' card--dragging' : ''}${
        card.priority ? ' card--priority' : ''
      }${isOverlay ? ' card--overlay' : ''}${
        pickerOpen || editingDate || moveOpen ? ' is-menu-open' : ''
      }`}
      data-card-id={card.id}
      tabIndex={isOverlay ? undefined : 0}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onKeyDown={handleCardKeyDown}
      onClick={(e) => {
        if (isOverlay || pickerOpen || editingDate || moveOpen) return;
        const target = e.target as HTMLElement;
        if (target.closest('button')) return;
        onOpen?.();
      }}
      draggable={
        !disableDrag &&
        !isOverlay &&
        !pickerOpen &&
        !editingDate &&
        !moveOpen &&
        Boolean(onDragStart)
      }
      onDragStart={(e) => {
        if (disableDrag || !onDragStart) return;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', card.id);
        onDragStart(card.id, columnId);
      }}
      onDragEnd={onDragEnd}
    >
      {(cardTags.length > 0 || card.priority) && (
        <div className="card__tags">
          {card.priority && (
            <span className="card__priority-badge" title="Priority">
              !!!
            </span>
          )}
          {cardTags.map((tag) => (
            <span key={tag.id} className="tag-pill" style={{ '--tag': tag.color } as CSSProperties}>
              {tag.name}
            </span>
          ))}
        </div>
      )}

      <div className="card__body">
        <span
          className="card__title"
          onDoubleClick={(e) => {
            e.stopPropagation();
            startEditing();
          }}
        >
          {card.title}
        </span>
      </div>

      {hasFooter && (
        <div className="card__footer">
          {card.dueDate && (
            <button
              type="button"
              className={`due-pill due-pill--${getDueTone(card.dueDate, {
                isCompletedColumn: isCompletedCol,
                now: today,
              })}`}
              title={`Due ${card.dueDate} — click or press D to change`}
              onClick={(e) => {
                e.stopPropagation();
                setEditingDate(true);
              }}
            >
              <CalendarIcon />
              {formatSmartDue(card.dueDate, today)}
            </button>
          )}
          {checkTotal > 0 && (
            <span
              className={`checklist-pill${checkDone === checkTotal ? ' is-complete' : ''}`}
              title={`${checkDone} of ${checkTotal} subtasks completed`}
            >
              <CheckIcon />
              {checkDone}/{checkTotal}
            </span>
          )}
          {hasNotes && (
            <span className="notes-pill" title="Has notes">
              <NotesIcon />
            </span>
          )}
          {columnLabel && <span className="card__column-badge">{columnLabel}</span>}
        </div>
      )}

      {!isOverlay && (
        <div className="card__hover-bar" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="card__action"
            aria-label="Quick edit title"
            title="Quick edit title (E)"
            onClick={startEditing}
          >
            <EditIcon />
          </button>
          <button
            type="button"
            className={`card__action${card.priority ? ' card__action--priority' : ''}`}
            aria-label={card.priority ? 'Remove priority' : 'Mark as priority'}
            aria-pressed={!!card.priority}
            title="Toggle priority"
            onClick={() => api.toggleCardPriority(card.id)}
          >
            <FlagIcon />
          </button>
          <button
            type="button"
            className="card__action"
            aria-label="Edit tags"
            title="Tags"
            onClick={() => setPickerOpen(true)}
          >
            <TagIcon />
          </button>
          <button
            type="button"
            className="card__action"
            aria-label="Set due date"
            title="Due date (D)"
            onClick={() => setEditingDate(true)}
          >
            <CalendarIcon />
          </button>
          <button
            type="button"
            className="card__action"
            aria-label="Move card"
            title="Move to… (Alt+Arrows)"
            onClick={() => setMoveOpen((v) => !v)}
          >
            <MoveIcon />
          </button>
          <button
            type="button"
            className="card__action"
            aria-label="Archive card"
            title="Archive"
            onClick={() => api.archiveCard(card.id)}
          >
            <ArchiveIcon />
          </button>
        </div>
      )}

      {moveOpen && (
        <div
          className="card-move-popover"
          ref={moveRef}
          role="menu"
          aria-label="Move card"
          onClick={(e) => e.stopPropagation()}
        >
          {currentCol && currentCol.cardIds.length > 1 && (
            <div className="card-move-popover__row">
              <button
                type="button"
                className="card-move-popover__step"
                disabled={posInCol <= 0}
                onClick={() => {
                  api.moveCard(card.id, currentCol.id, posInCol - 1);
                  setMoveOpen(false);
                }}
              >
                &uarr; Up
              </button>
              <button
                type="button"
                className="card-move-popover__step"
                disabled={posInCol >= currentCol.cardIds.length - 1}
                onClick={() => {
                  api.moveCard(card.id, currentCol.id, posInCol + 1);
                  setMoveOpen(false);
                }}
              >
                &darr; Down
              </button>
            </div>
          )}
          <div className="card-move-popover__heading">Move to column</div>
          <ul className="card-move-popover__list">
            {api.state.columns.map((col) => (
              <li key={col.id}>
                <button
                  type="button"
                  className={`card-move-popover__option${col.id === columnId ? ' is-current' : ''}`}
                  disabled={col.id === columnId}
                  onClick={() => {
                    api.moveCard(card.id, col.id, col.cardIds.length);
                    setMoveOpen(false);
                  }}
                >
                  {col.title}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {editingDate && (
        <DatePicker
          anchorEl={cardRef.current}
          value={card.dueDate ?? null}
          onSelect={(iso) => api.setCardDueDate(card.id, iso)}
          onClose={() => setEditingDate(false)}
        />
      )}

      {pickerOpen && (
        <TagPicker
          anchorEl={cardRef.current}
          tags={api.state.tags}
          assignedTagIds={card.tagIds}
          onToggle={(tagId) => api.toggleCardTag(card.id, tagId)}
          onCreate={api.createTag}
          onDelete={api.deleteTag}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}

function EditIcon() {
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
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
    </svg>
  );
}

function TagIcon() {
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
      <path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z" />
      <circle cx="7" cy="7" r="1.2" fill="currentColor" stroke="none" />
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

function CalendarIcon() {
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
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  );
}

function NotesIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 6h16M4 12h16M4 18h10" />
    </svg>
  );
}

function MoveIcon() {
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
      <path d="M5 12h14M13 5l7 7-7 7" />
    </svg>
  );
}

function ArchiveIcon() {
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
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8" />
      <path d="M10 12h4" />
    </svg>
  );
}
