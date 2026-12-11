import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CSSProperties } from 'react';
import type { BoardApi } from '../useBoard';
import { makeId } from '../storage';
import {
  formatSmartDue,
  getDueTone,
  isCompletedColumnTitle,
  parseISODate,
  toISODate,
} from '../dateUtils';
import { useTodayIso } from '../useTodayIso';
import { TAG_COLORS, DEFAULT_TAG_COLOR } from '../palette';
import DatePicker from './DatePicker';

interface CardDetailModalProps {
  cardId: string;
  api: BoardApi;
  onClose: () => void;
}

function extractUrls(text?: string): string[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/[^\s<>()]+/g);
  return matches ? Array.from(new Set(matches)) : [];
}

export default function CardDetailModal({ cardId, api, onClose }: CardDetailModalProps) {
  const card = api.state.cards[cardId];

  const [title, setTitle] = useState(card?.title ?? '');
  const [description, setDescription] = useState(card?.description ?? '');
  const [newItemText, setNewItemText] = useState('');
  const [addingTag, setAddingTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState(DEFAULT_TAG_COLOR);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const todayIso = useTodayIso();

  const titleRef = useRef<HTMLTextAreaElement>(null);
  const dueBtnRef = useRef<HTMLButtonElement>(null);

  // Sync local drafts if card updates externally (e.g. Undo or remote sync).
  useEffect(() => {
    if (card) {
      setTitle(card.title);
      setDescription(card.description ?? '');
    }
  }, [card]);

  // Auto-size title textarea.
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [title]);

  // Close on Escape.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (datePickerOpen) return; // DatePicker handles its own Escape
        if (addingTag) {
          setAddingTag(false);
          return;
        }
        onClose();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, addingTag, datePickerOpen]);

  const currentColumn = useMemo(
    () => api.state.columns.find((col) => col.cardIds.includes(cardId)),
    [api.state.columns, cardId],
  );

  if (!card) return null;

  const checklist = card.checklist ?? [];
  const doneCount = checklist.filter((i) => i.done).length;
  const progressPct = checklist.length > 0 ? Math.round((doneCount / checklist.length) * 100) : 0;
  const urls = extractUrls(description);
  const allTags = Object.values(api.state.tags);

  function commitTitle() {
    const trimmed = title.trim();
    if (trimmed && trimmed !== card.title) {
      api.updateCardDetails(card.id, { title: trimmed });
    } else {
      setTitle(card.title);
    }
  }

  function commitDescription(next: string) {
    setDescription(next);
    api.updateCardDetails(card.id, { description: next });
  }

  function setQuickDue(offsetDays: number | null) {
    if (offsetDays === null) {
      api.setCardDueDate(card.id, null);
      return;
    }
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + offsetDays);
    api.setCardDueDate(card.id, toISODate(d));
  }

  function addChecklistItem() {
    const trimmed = newItemText.trim();
    if (!trimmed) return;
    const next = [...checklist, { id: makeId(), text: trimmed, done: false }];
    api.updateCardDetails(card.id, { checklist: next });
    setNewItemText('');
  }

  function updateChecklistItemText(itemId: string, text: string) {
    const trimmed = text.trim();
    const next = trimmed
      ? checklist.map((i) => (i.id === itemId ? { ...i, text: trimmed } : i))
      : checklist.filter((i) => i.id !== itemId);
    api.updateCardDetails(card.id, { checklist: next });
  }

  function removeChecklistItem(itemId: string) {
    const next = checklist.filter((i) => i.id !== itemId);
    api.updateCardDetails(card.id, { checklist: next });
  }

  function handleCreateTag() {
    const id = api.createTag(newTagName, newTagColor);
    if (id) {
      api.toggleCardTag(card.id, id);
      setNewTagName('');
      setAddingTag(false);
    }
  }

  const today = parseISODate(todayIso);
  const isCompletedCol = isCompletedColumnTitle(currentColumn?.title);
  const dueTone = card.dueDate
    ? getDueTone(card.dueDate, { isCompletedColumn: isCompletedCol, now: today })
    : null;

  return createPortal(
    <div
      className="drawer-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Card details">
        <header className="drawer__header">
          <div className="drawer__header-left">
            {card.archivedAt ? (
              <span className="drawer__archived-pill">Archived</span>
            ) : (
              <select
                className="drawer__column-select"
                aria-label="Column"
                value={currentColumn?.id ?? ''}
                onChange={(e) => {
                  const target = api.state.columns.find((c) => c.id === e.target.value);
                  if (target) api.moveCard(card.id, target.id, target.cardIds.length);
                }}
              >
                {api.state.columns.map((col) => (
                  <option key={col.id} value={col.id}>
                    {col.title}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              className={`drawer__priority-btn${card.priority ? ' is-active' : ''}`}
              aria-pressed={Boolean(card.priority)}
              onClick={() => api.toggleCardPriority(card.id)}
            >
              <FlagIcon />
              {card.priority ? 'Priority' : 'Set priority'}
            </button>
          </div>

          <div className="drawer__header-right">
            {card.archivedAt ? (
              <button
                type="button"
                className="drawer__action-btn"
                onClick={() => api.restoreCard(card.id)}
              >
                Restore
              </button>
            ) : (
              <button
                type="button"
                className="drawer__action-btn"
                title="Archive card"
                onClick={() => {
                  api.archiveCard(card.id);
                  onClose();
                }}
              >
                Archive
              </button>
            )}
            <button
              type="button"
              className="drawer__action-btn drawer__action-btn--danger"
              title="Delete card"
              onClick={() => {
                api.deleteCard(card.id);
                onClose();
              }}
            >
              Delete
            </button>
            <button
              type="button"
              className="modal__close"
              aria-label="Close card details"
              onClick={onClose}
            >
              &times;
            </button>
          </div>
        </header>

        <div className="drawer__body">
          <textarea
            ref={titleRef}
            rows={1}
            className="drawer__title"
            value={title}
            placeholder="Card title…"
            aria-label="Card title"
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                commitTitle();
                (e.target as HTMLTextAreaElement).blur();
              }
            }}
          />

          {/* Metadata section */}
          <div className="drawer__meta">
            <div className="drawer__meta-row">
              <span className="drawer__meta-label">Due date</span>
              <div className="drawer__due-controls">
                <button
                  ref={dueBtnRef}
                  type="button"
                  className={
                    card.dueDate && dueTone ? `due-pill due-pill--${dueTone}` : 'drawer__chip-btn'
                  }
                  onClick={() => setDatePickerOpen((v) => !v)}
                >
                  <CalendarIcon />
                  {card.dueDate
                    ? `${formatSmartDue(card.dueDate, today)} (${card.dueDate})`
                    : 'Pick date…'}
                </button>
                <div className="drawer__quick-dates">
                  <button type="button" className="drawer__chip-btn" onClick={() => setQuickDue(0)}>
                    Today
                  </button>
                  <button type="button" className="drawer__chip-btn" onClick={() => setQuickDue(1)}>
                    Tomorrow
                  </button>
                  <button type="button" className="drawer__chip-btn" onClick={() => setQuickDue(7)}>
                    +1w
                  </button>
                  {card.dueDate && (
                    <button
                      type="button"
                      className="drawer__chip-btn drawer__chip-btn--clear"
                      onClick={() => setQuickDue(null)}
                    >
                      Clear
                    </button>
                  )}
                </div>
                {datePickerOpen && (
                  <DatePicker
                    anchorEl={dueBtnRef.current}
                    value={card.dueDate ?? null}
                    onSelect={(iso) => api.setCardDueDate(card.id, iso)}
                    onClose={() => setDatePickerOpen(false)}
                  />
                )}
              </div>
            </div>

            <div className="drawer__meta-row">
              <span className="drawer__meta-label">Tags</span>
              <div className="drawer__tags">
                {allTags.map((tag) => {
                  const active = card.tagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      className={`drawer__tag-toggle${active ? ' is-active' : ''}`}
                      style={{ '--tag': tag.color } as CSSProperties}
                      aria-pressed={active}
                      onClick={() => api.toggleCardTag(card.id, tag.id)}
                    >
                      <span className="drawer__tag-dot" style={{ background: tag.color }} />
                      {tag.name}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="drawer__chip-btn"
                  onClick={() => setAddingTag((v) => !v)}
                >
                  + New tag
                </button>
              </div>
            </div>

            {addingTag && (
              <div className="drawer__new-tag">
                <input
                  autoFocus
                  className="drawer__new-tag-input"
                  placeholder="Tag name…"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateTag();
                    }
                  }}
                />
                <div className="drawer__new-tag-swatches">
                  {TAG_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`tag-picker__color${c === newTagColor ? ' is-selected' : ''}`}
                      style={{ background: c }}
                      aria-label={`Color ${c}`}
                      onClick={() => setNewTagColor(c)}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  className="tag-picker__add"
                  disabled={!newTagName.trim()}
                  onClick={handleCreateTag}
                >
                  Create & attach
                </button>
              </div>
            )}
          </div>

          {/* Notes / Description */}
          <section className="drawer__section">
            <h3 className="drawer__section-title">Notes</h3>
            <textarea
              className="drawer__notes"
              rows={4}
              placeholder="Add notes, acceptance criteria, or links…"
              value={description}
              onChange={(e) => commitDescription(e.target.value)}
            />
            {urls.length > 0 && (
              <div className="drawer__links">
                {urls.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="drawer__link-pill"
                  >
                    &#8599; {url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 42)}
                  </a>
                ))}
              </div>
            )}
          </section>

          {/* Subtasks / Checklist */}
          <section className="drawer__section">
            <div className="drawer__section-header">
              <h3 className="drawer__section-title">Subtasks</h3>
              {checklist.length > 0 && (
                <span className="drawer__checklist-stat">
                  {doneCount}/{checklist.length} ({progressPct}%)
                </span>
              )}
            </div>

            {checklist.length > 0 && (
              <div className="drawer__progress" aria-hidden="true">
                <div
                  className={`drawer__progress-bar${progressPct === 100 ? ' is-complete' : ''}`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}

            {checklist.length > 0 && (
              <ul className="drawer__checklist">
                {checklist.map((item) => (
                  <li key={item.id} className={`drawer__check-item${item.done ? ' is-done' : ''}`}>
                    <input
                      type="checkbox"
                      className="drawer__checkbox"
                      checked={item.done}
                      onChange={() => api.toggleChecklistItem(card.id, item.id)}
                    />
                    <input
                      className="drawer__check-text"
                      defaultValue={item.text}
                      onBlur={(e) => {
                        if (e.target.value !== item.text) {
                          updateChecklistItemText(item.id, e.target.value);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          (e.target as HTMLInputElement).blur();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="drawer__check-remove"
                      aria-label="Remove subtask"
                      onClick={() => removeChecklistItem(item.id)}
                    >
                      &times;
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="drawer__add-check">
              <input
                className="drawer__add-check-input"
                placeholder="+ Add a subtask and press Enter…"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addChecklistItem();
                  }
                }}
              />
              {newItemText.trim() && (
                <button type="button" className="drawer__chip-btn" onClick={addChecklistItem}>
                  Add
                </button>
              )}
            </div>
          </section>
        </div>
      </aside>
    </div>,
    document.body,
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
