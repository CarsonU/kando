# Kando Improvement Tasks

## 1. Sync, Concurrency & Reliability (High Priority)

- [x] **Retry dirty local edits when reconnecting (`src/useBoard.ts`)**
  - Currently, the 2s poll loop skips execution whenever `dirtyRef.current` is `true`, so edits made while offline are not pushed once the server comes back online until another edit occurs.
  - Check connectivity / flush pending dirty state when the server becomes reachable again.

- [x] **Fix debounce timer cleanup and in-flight save races (`src/useBoard.ts`)**
  - Clear `saveTimer.current` on unmount.
  - Track a monotonic local revision or latest-state ref so an in-flight `PUT` finishing does not clear `dirtyRef.current` if a newer local edit happened while the request was in flight.

- [x] **Add optimistic locking / version conflict handling (`server/index.mjs`, `src/api.ts`, `src/useBoard.ts`)**
  - Currently `PUT /api/board` uses unconditional last-write-wins (`doc.version + 1`), which can silently overwrite edits from another device.
  - Have clients send their known `version` and return `409 Conflict` when it does not match, then handle conflict recovery on the client.

- [x] **Serialize `persist()` writes on the server (`server/index.mjs`)**
  - Currently `persist()` always writes to a single `${DATA_FILE}.tmp` path without locking, so overlapping `PUT /api/board` requests can interleave `writeFile` and `rename`.
  - Queue/serialize `persist()` calls (or use unique temp filenames + serialized write queue).

## 2. Minor Bugs & Edge Cases

- [x] **Use local calendar date in `defaultBoard()` (`src/storage.ts`)**
  - `isoDate()` calls `d.toISOString().slice(0, 10)` (UTC) despite the comment saying local time.
  - Reuse `toISODate` from `src/dateUtils.ts` so default due dates match the user's local calendar day.

- [x] **Decode `readBody` using `Buffer.concat` (`server/index.mjs`)**
  - `data += chunk` decodes UTF-8 chunks individually, which can corrupt multi-byte characters (e.g., emoji) split across chunks.
  - Collect `Buffer` chunks in an array and decode once with `Buffer.concat(chunks).toString('utf8')`.

- [ ] **Normalize & validate server board payloads (`src/storage.ts`, `src/useBoard.ts`, `server/index.mjs`)**
  - Export `normalizeBoard` from `src/storage.ts` and apply it in `applyRemote` (`src/useBoard.ts`) just like `loadBoard()` does.
  - Tighten `isBoard()` in `server/index.mjs` to also validate `tags` and basic card/column structure.

- [ ] **Pause polling when the browser tab is hidden (`src/useBoard.ts`)**
  - Skip polling when `document.visibilityState !== 'visible'` and trigger a sync check when the tab becomes visible again.

## 3. Testing, Tooling & Repo Hygiene

- [ ] **Add frontend unit tests (Vitest)**
  - Cover pure logic modules first: `src/cardOrder.ts`, `src/dateUtils.ts`, and `src/storage.ts` (`normalizeBoard`, `loadBoard`).
  - Add a `"test"` script to `package.json`.

- [ ] **Add backend tests (`server/index.mjs`)**
  - Use Node's built-in `node --test` runner (zero dependencies) to test `/api/health`, `/api/version`, `/api/board` GET/PUT, payload size limits, invalid JSON/shape handling, and persistence across reloads.

- [ ] **Add linting & formatting (`package.json`)**
  - Configure ESLint (with TypeScript & React hooks rules) and/or Prettier so code style and hook dependency issues are caught automatically.

## 4. User Experience & Flow

- [ ] **Add confirmation or Undo toast for destructive card/column actions (`src/components/Card.tsx`, `src/components/Column.tsx`)**
  - Deleting a card (`×`) currently removes it permanently with no confirmation or Undo.
  - "Archive all" in a column header also archives every card immediately without confirmation or Undo.
  - Add an Undo toast (or confirmation prompt) so accidental clicks are recoverable.

- [ ] **Support touch & keyboard card movement (`src/components/Card.tsx`, `src/components/Board.tsx`, `src/components/Column.tsx`)**
  - HTML5 `draggable` does not work on mobile/touch devices and is not keyboard-accessible.
  - Add a "Move to column…" menu on cards (and/or pointer/touch drag + keyboard shortcuts) so cards can be moved without a mouse.

- [ ] **Make card editing discoverable on touch and keyboard (`src/components/Card.tsx`)**
  - Editing currently requires double-clicking the card title (`onDoubleClick`).
  - Add an explicit edit action button (or `Enter` to edit when focused) alongside double-click.

- [ ] **Add text search and quick filters (`src/components/BoardToolbar.tsx`, `src/components/Archive.tsx`)**
  - Add a search input to filter cards by title on the board and in the Archive modal.
  - Consider quick filters for Priority, Overdue/Due soon, and Untagged cards.

- [ ] **Persist view preferences in `localStorage` (`src/App.tsx`)**
  - Persist `viewMode`, `sortByDue`, and `filterTagIds` in `localStorage` (similar to `useCollapsedColumns`) so refreshing doesn't reset the user's active view and filters.

- [ ] **Show column context in Tag View (`src/components/TagColumn.tsx`, `src/components/Card.tsx`)**
  - Display a subtle column badge on cards when viewed in "By tag" mode.
  - Indicate which column new cards will be added to when creating a card from Tag View (currently silently added to `columns[0]`).

- [ ] **Clarify drag behavior when `Sort by due date` is active (`src/components/Column.tsx`)**
  - Reordering cards within a column while `sortByDue` is enabled updates `column.cardIds` but `orderCards()` immediately re-sorts them, making the card snap back.
  - Show a subtle hint or disable intra-column reorder while sorted by due date.

- [ ] **Add bulk actions in Archive (`src/components/Archive.tsx`)**
  - Add "Empty archive" / bulk delete (with confirmation) and/or bulk restore so managing a large archive doesn't require clicking one item at a time.
