# Kando Improvement Tasks

## 1. Sync, Concurrency & Reliability (High Priority)

- [x] **Retry dirty local edits when reconnecting (`src/useBoard.ts`)**
- [x] **Fix debounce timer cleanup and in-flight save races (`src/useBoard.ts`)**
- [x] **Add optimistic locking / version conflict handling (`server/index.mjs`, `src/api.ts`, `src/useBoard.ts`)**
- [x] **Serialize `persist()` writes on the server (`server/index.mjs`)**

## 2. Minor Bugs & Edge Cases

- [x] **Use local calendar date in `defaultBoard()` (`src/storage.ts`)**
- [x] **Decode `readBody` using `Buffer.concat` (`server/index.mjs`)**
- [x] **Normalize & validate server board payloads (`src/storage.ts`, `src/useBoard.ts`, `server/index.mjs`)**
- [x] **Pause polling when the browser tab is hidden (`src/useBoard.ts`)**

## 3. Testing, Tooling & Repo Hygiene

- [x] **Add frontend unit tests (Vitest)**
- [x] **Add backend tests (`server/index.mjs`)**
- [x] **Add linting & formatting (`package.json`)**

## 4. User Experience & Flow

- [x] **Add confirmation or Undo toast for destructive card/column actions (`src/components/Card.tsx`, `src/components/Column.tsx`)**
- [x] **Support touch & keyboard card movement (`src/components/Card.tsx`, `src/components/Board.tsx`, `src/components/Column.tsx`)**
- [x] **Make card editing discoverable on touch and keyboard (`src/components/Card.tsx`)**
- [x] **Add text search and quick filters (`src/components/BoardToolbar.tsx`, `src/components/Archive.tsx`)**
- [x] **Persist view preferences in `localStorage` (`src/App.tsx`)**
- [x] **Show column context in Tag View (`src/components/TagColumn.tsx`, `src/components/Card.tsx`)**
- [x] **Clarify drag behavior when `Sort by due date` is active (`src/components/Column.tsx`)**
- [x] **Add bulk actions in Archive (`src/components/Archive.tsx`)**

## 5. UI Refresh & Polish

- [x] **Declutter card surface & add floating hover action pill (`src/components/Card.tsx`, `src/styles.css`)**
- [x] **Add rich Card Detail slide-over drawer with notes, subtask checklists & clickable links (`src/components/CardDetailModal.tsx`)**
- [x] **Replace native HTML5 drag-and-drop with physics-based pointer & touch DnD (`@dnd-kit` in `src/components/Board.tsx`, `src/components/Column.tsx`)**
- [x] **Consolidate into a single sleek top bar with inline-editable board title, active filter chip strip & mobile scroll-snap (`src/components/BoardToolbar.tsx`, `src/styles.css`)**
- [x] **Add `Cmd+K` / `Ctrl+K` Command Palette with card jump, inline quick capture & theme switching (`src/components/CommandPalette.tsx`)**
- [x] **Add smart inline composer tokens (`#tag`, `!`, `@today`/`@tomorrow`/`@+3d`) with live token preview (`src/smartParse.ts`, `src/components/Column.tsx`)**
- [x] **Add column accent colors, WIP limits & streamlined column menu (`src/components/Column.tsx`)**
- [x] **Add Light / Dark / System theme switcher, accent color presets, JSON backup export/import & shortcuts guide (`src/useTheme.ts`, `src/components/Settings.tsx`)**
