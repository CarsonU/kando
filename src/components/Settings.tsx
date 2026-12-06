import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BoardApi } from '../useBoard';
import type { ThemeApi, ThemeMode } from '../useTheme';
import type { Tag } from '../types';
import { ACCENT_PRESETS, DEFAULT_TAG_COLOR, TAG_COLORS } from '../palette';
import { isValidBoard } from '../storage';
import { toISODate } from '../dateUtils';

interface SettingsProps {
  api: BoardApi;
  theme: ThemeApi;
  onClose: () => void;
}

export default function Settings({ api, theme, onClose }: SettingsProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importMsg, setImportMsg] = useState<{ text: string; error?: boolean } | null>(null);

  // Close on Escape.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // How many cards use each tag (shown next to the tag).
  const usage = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const card of Object.values(api.state.cards)) {
      for (const id of card.tagIds) counts[id] = (counts[id] ?? 0) + 1;
    }
    return counts;
  }, [api.state.cards]);

  const tags = Object.values(api.state.tags);

  function handleExport() {
    const slug = (api.state.title || 'kando')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const blob = new Blob([JSON.stringify(api.state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'kando'}-${toISODate(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const candidate =
        parsed && typeof parsed === 'object' && 'board' in parsed && !('columns' in parsed)
          ? (parsed as { board: unknown }).board
          : parsed;
      if (!isValidBoard(candidate)) {
        setImportMsg({ text: 'File does not contain a valid Kando board.', error: true });
        return;
      }
      api.importBoard(candidate);
      setImportMsg({ text: 'Board imported! Use Undo if needed.' });
    } catch {
      setImportMsg({ text: 'Could not parse JSON file.', error: true });
    }
  }

  const modes: { id: ThemeMode; label: string }[] = [
    { id: 'system', label: 'System' },
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' },
  ];

  return createPortal(
    <div
      className="modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal modal--wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        ref={panelRef}
      >
        <header className="modal__header">
          <h2 id="settings-title" className="modal__title">
            Settings
          </h2>
          <button
            type="button"
            className="modal__close"
            aria-label="Close settings"
            onClick={onClose}
          >
            &times;
          </button>
        </header>

        <div className="modal__body settings-body">
          {/* Appearance */}
          <section className="settings-section">
            <h3 className="settings-section__title">Appearance</h3>
            <div className="settings-appearance">
              <div className="settings-row">
                <span className="settings-row__label">Theme</span>
                <div className="toolbar-segmented" role="group" aria-label="Color theme">
                  {modes.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`toolbar-segmented__btn${theme.mode === m.id ? ' is-active' : ''}`}
                      aria-pressed={theme.mode === m.id}
                      onClick={() => theme.setMode(m.id)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings-row">
                <span className="settings-row__label">Accent</span>
                <div className="settings-accents" role="group" aria-label="Accent color">
                  {ACCENT_PRESETS.map((preset) => {
                    const active = theme.accentId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        className={`settings-accent-btn${active ? ' is-selected' : ''}`}
                        aria-pressed={active}
                        title={preset.label}
                        onClick={() => theme.setAccentId(preset.id)}
                      >
                        <span
                          className="settings-accent-btn__dot"
                          style={{ background: preset.light.accent }}
                        />
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Data Export / Import */}
          <section className="settings-section">
            <h3 className="settings-section__title">Backup &amp; Restore</h3>
            <p className="settings-section__hint">
              Download your board as JSON or restore from a previous backup.
            </p>
            <div className="settings-backup-actions">
              <button type="button" className="toolbar-btn" onClick={handleExport}>
                Export JSON
              </button>
              <button
                type="button"
                className="toolbar-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                Import JSON…
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={handleImportFile}
              />
            </div>
            {importMsg && (
              <p
                className={`settings-import-msg${importMsg.error ? ' is-error' : ''}`}
                role="status"
              >
                {importMsg.text}
              </p>
            )}
          </section>

          {/* Tags */}
          <section className="settings-section">
            <h3 className="settings-section__title">Tags</h3>
            <p className="settings-section__hint">
              Rename, recolor, or delete tags. Changes apply to every card that uses them.
            </p>

            {tags.length > 0 ? (
              <ul className="settings-tags">
                {tags.map((tag) => (
                  <SettingsTagRow
                    key={tag.id}
                    tag={tag}
                    count={usage[tag.id] ?? 0}
                    onRename={(name) => api.updateTag(tag.id, { name })}
                    onRecolor={(color) => api.updateTag(tag.id, { color })}
                    onDelete={() => {
                      const n = usage[tag.id] ?? 0;
                      const suffix = n > 0 ? ` It's used on ${n} card${n === 1 ? '' : 's'}.` : '';
                      if (window.confirm(`Delete tag "${tag.name}"?${suffix}`)) {
                        api.deleteTag(tag.id);
                      }
                    }}
                  />
                ))}
              </ul>
            ) : (
              <p className="settings-empty">No tags yet — add one below.</p>
            )}

            <NewTagRow onCreate={(name, color) => api.createTag(name, color)} />
          </section>

          {/* Keyboard Shortcuts */}
          <section className="settings-section">
            <h3 className="settings-section__title">Shortcuts &amp; Smart Input</h3>
            <dl className="settings-shortcuts">
              <div>
                <dt>
                  <kbd className="toolbar-kbd">⌘K</kbd> / <kbd className="toolbar-kbd">Ctrl+K</kbd>
                </dt>
                <dd>Command palette &amp; jump to card</dd>
              </div>
              <div>
                <dt>
                  <kbd className="toolbar-kbd">/</kbd>
                </dt>
                <dd>Focus search bar</dd>
              </div>
              <div>
                <dt>
                  <kbd className="toolbar-kbd">D</kbd> &rarr; <kbd className="toolbar-kbd">T</kbd> /{' '}
                  <kbd className="toolbar-kbd">M</kbd> / <kbd className="toolbar-kbd">W</kbd>
                </dt>
                <dd>Hover/focus card &amp; set due date (Today / Tomorrow / +1w)</dd>
              </div>
              <div>
                <dt>
                  <kbd className="toolbar-kbd">Enter</kbd> / <kbd className="toolbar-kbd">E</kbd>
                </dt>
                <dd>Open card details / quick-edit focused card</dd>
              </div>
              <div>
                <dt>
                  <kbd className="toolbar-kbd">Alt</kbd> + <kbd className="toolbar-kbd">Arrows</kbd>
                </dt>
                <dd>Move focused card across or within columns</dd>
              </div>
              <div>
                <dt>
                  <code>#tag ! @tomorrow</code>
                </dt>
                <dd>Inline tokens when adding a new card</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}

interface SettingsTagRowProps {
  tag: Tag;
  count: number;
  onRename: (name: string) => void;
  onRecolor: (color: string) => void;
  onDelete: () => void;
}

function SettingsTagRow({ tag, count, onRename, onRecolor, onDelete }: SettingsTagRowProps) {
  const [name, setName] = useState(tag.name);

  useEffect(() => {
    setName(tag.name);
  }, [tag.name]);

  function commit() {
    const trimmed = name.trim();
    if (trimmed && trimmed !== tag.name) onRename(trimmed);
    else setName(tag.name);
  }

  return (
    <li className="settings-tag">
      <div className="settings-tag__main">
        <span className="tag-pill settings-tag__pill" style={{ ['--tag' as string]: tag.color }}>
          {name.trim() || tag.name}
        </span>
        <input
          className="settings-tag__name"
          value={name}
          aria-label={`Rename tag ${tag.name}`}
          onChange={(e) => setName(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
              (e.target as HTMLInputElement).blur();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setName(tag.name);
              (e.target as HTMLInputElement).blur();
            }
          }}
        />
        <span
          className="settings-tag__count"
          title={`Used on ${count} card${count === 1 ? '' : 's'}`}
        >
          {count}
        </span>
        <button
          type="button"
          className="settings-tag__delete"
          aria-label={`Delete tag ${tag.name}`}
          title="Delete tag"
          onClick={onDelete}
        >
          &times;
        </button>
      </div>
      <div className="settings-tag__swatches" role="group" aria-label="Tag color">
        {TAG_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            className={`settings-tag__color${c === tag.color ? ' is-selected' : ''}`}
            style={{ background: c }}
            aria-label={`Use color ${c}`}
            aria-pressed={c === tag.color}
            onClick={() => onRecolor(c)}
          />
        ))}
      </div>
    </li>
  );
}

interface NewTagRowProps {
  onCreate: (name: string, color: string) => string | null;
}

function NewTagRow({ onCreate }: NewTagRowProps) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(DEFAULT_TAG_COLOR);

  function submit() {
    if (onCreate(name, color)) setName('');
  }

  return (
    <div className="settings-add">
      <input
        className="settings-add__input"
        placeholder="New tag name…"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submit();
          }
        }}
      />
      <div className="settings-add__swatches" role="group" aria-label="New tag color">
        {TAG_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            className={`settings-tag__color${c === color ? ' is-selected' : ''}`}
            style={{ background: c }}
            aria-label={`Use color ${c}`}
            aria-pressed={c === color}
            onClick={() => setColor(c)}
          />
        ))}
      </div>
      <button
        type="button"
        className="settings-add__button"
        disabled={!name.trim()}
        onClick={submit}
      >
        Add tag
      </button>
    </div>
  );
}
