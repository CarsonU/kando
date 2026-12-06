import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  closestCorners,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, horizontalListSortingStrategy } from '@dnd-kit/sortable';
import type { BoardApi } from '../useBoard';
import { orderCards } from '../cardOrder';
import Column from './Column';
import Card from './Card';

interface BoardProps {
  api: BoardApi;
  sortByDue: boolean;
  filterTagIds: string[];
  searchQuery: string;
  priorityOnly: boolean;
  dueUrgentOnly: boolean;
  untaggedOnly: boolean;
  collapsedColumns: Set<string>;
  onToggleCollapse: (columnId: string) => void;
  onOpenCard: (cardId: string) => void;
}

type ActiveDrag =
  { kind: 'card'; cardId: string; originColumnId: string } | { kind: 'column'; columnId: string };

/**
 * Multi-container Kanban collision strategy: prefer pointerWithin so empty and
 * collapsed columns register immediately, falling back to closestCorners.
 */
const kanbanCollision: CollisionDetection = (args) => {
  // When dragging a column, only collide against other columns.
  if (args.active.data.current?.type === 'column') {
    const colContainers = args.droppableContainers.filter((c) => c.data.current?.type === 'column');
    return closestCorners({ ...args, droppableContainers: colContainers });
  }
  const pointerCollisions = pointerWithin(args);
  if (pointerCollisions.length > 0) return pointerCollisions;
  return closestCorners(args);
};

export default function Board({
  api,
  sortByDue,
  filterTagIds,
  searchQuery,
  priorityOnly,
  dueUrgentOnly,
  untaggedOnly,
  collapsedColumns,
  onToggleCollapse,
  onOpenCard,
}: BoardProps) {
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
  const [addingColumn, setAddingColumn] = useState(false);
  const [columnDraft, setColumnDraft] = useState('');

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 6 },
    }),
  );

  const columnSortableIds = useMemo(
    () => api.state.columns.map((c) => `col:${c.id}`),
    [api.state.columns],
  );

  function findCardColumnId(cardId: string): string | null {
    const col = api.state.columns.find((c) => c.cardIds.includes(cardId));
    return col ? col.id : null;
  }

  function resolveOverColumnId(over: DragOverEvent['over']): string | null {
    if (!over) return null;
    const data = over.data.current;
    if (data?.type === 'card') {
      return findCardColumnId(data.cardId as string) ?? (data.columnId as string);
    }
    if (data?.type === 'column' || data?.type === 'column-body') {
      return data.columnId as string;
    }
    return null;
  }

  function handleDragStart(event: DragStartEvent) {
    const data = event.active.data.current;
    if (data?.type === 'card') {
      const cardId = data.cardId as string;
      const originColumnId = findCardColumnId(cardId) ?? (data.columnId as string);
      setActiveDrag({ kind: 'card', cardId, originColumnId });
    } else if (data?.type === 'column') {
      setActiveDrag({ kind: 'column', columnId: data.columnId as string });
    }
  }

  function handleDragOver(event: DragOverEvent) {
    if (!activeDrag || activeDrag.kind !== 'card') return;
    const { over } = event;
    if (!over) return;

    const currentColId = findCardColumnId(activeDrag.cardId);
    const overColId = resolveOverColumnId(over);
    if (!currentColId || !overColId || currentColId === overColId) return;

    // Cross-column hover: move the card into the target column immediately so
    // cards in the target column smoothly glide apart to preview the landing spot.
    const targetCol = api.state.columns.find((c) => c.id === overColId);
    if (!targetCol) return;

    if (collapsedColumns.has(overColId)) {
      return; // wait until drop for collapsed columns
    }

    const overData = over.data.current;
    if (overData?.type === 'card') {
      const overCardId = overData.cardId as string;
      const idx = targetCol.cardIds.indexOf(overCardId);
      const insertAt = idx >= 0 ? idx : targetCol.cardIds.length;
      api.moveCard(activeDrag.cardId, overColId, insertAt);
    } else {
      api.moveCard(activeDrag.cardId, overColId, targetCol.cardIds.length);
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const drag = activeDrag;
    setActiveDrag(null);
    if (!drag) return;

    const { over } = event;
    if (!over) return;

    if (drag.kind === 'column') {
      const overColId = resolveOverColumnId(over);
      if (!overColId || overColId === drag.columnId) return;
      const toIndex = api.state.columns.findIndex((c) => c.id === overColId);
      if (toIndex >= 0) {
        api.moveColumn(drag.columnId, toIndex);
      }
      return;
    }

    // Card drop
    const overColId = resolveOverColumnId(over);
    if (!overColId) return;
    const targetCol = api.state.columns.find((c) => c.id === overColId);
    if (!targetCol) return;

    if (collapsedColumns.has(overColId)) {
      api.moveCard(drag.cardId, overColId, targetCol.cardIds.length);
      return;
    }

    if (sortByDue && drag.originColumnId === overColId) {
      return;
    }

    const overData = over.data.current;
    if (overData?.type === 'card' && overData.cardId !== drag.cardId) {
      const overCardId = overData.cardId as string;
      // Order within visible set, then map back to full column.cardIds index.
      const ordered = orderCards(targetCol.cardIds, api.state.cards, { sortByDue });
      const fromVisible = ordered.indexOf(drag.cardId);
      const toVisible = ordered.indexOf(overCardId);
      const nonDraggingOrdered = ordered.filter((id) => id !== drag.cardId);
      const insertVisibleIdx =
        fromVisible !== -1 && fromVisible < toVisible ? toVisible : Math.max(0, toVisible);
      const anchorId = nonDraggingOrdered[insertVisibleIdx] ?? null;
      const fullNonDragging = targetCol.cardIds.filter((id) => id !== drag.cardId);
      const realIndex = anchorId
        ? Math.max(0, fullNonDragging.indexOf(anchorId))
        : fullNonDragging.length;
      api.moveCard(drag.cardId, overColId, realIndex);
    }
  }

  function commitAddColumn() {
    if (columnDraft.trim()) api.addColumn(columnDraft);
    setColumnDraft('');
    setAddingColumn(false);
  }

  const activeCard = activeDrag?.kind === 'card' ? api.state.cards[activeDrag.cardId] : undefined;
  const activeColumn =
    activeDrag?.kind === 'column'
      ? api.state.columns.find((c) => c.id === activeDrag.columnId)
      : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={kanbanCollision}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveDrag(null)}
    >
      <div className="board">
        {api.state.columns.length === 0 && !addingColumn && (
          <div className="board__empty">
            <p className="board__empty-title">Your board has no columns yet</p>
            <p className="board__empty-sub">Add a column to start organizing tasks.</p>
          </div>
        )}
        <SortableContext items={columnSortableIds} strategy={horizontalListSortingStrategy}>
          {api.state.columns.map((column) => (
            <Column
              key={column.id}
              column={column}
              api={api}
              sortByDue={sortByDue}
              filterTagIds={filterTagIds}
              searchQuery={searchQuery}
              priorityOnly={priorityOnly}
              dueUrgentOnly={dueUrgentOnly}
              untaggedOnly={untaggedOnly}
              collapsed={collapsedColumns.has(column.id)}
              onToggleCollapse={onToggleCollapse}
              onOpenCard={onOpenCard}
              activeCardDragOriginColId={
                activeDrag?.kind === 'card' ? activeDrag.originColumnId : null
              }
            />
          ))}
        </SortableContext>

        <div className="board__add-column">
          {addingColumn ? (
            <div className="composer composer--column">
              <input
                autoFocus
                className="composer__input"
                placeholder="Column name…"
                value={columnDraft}
                onChange={(e) => setColumnDraft(e.target.value)}
                onBlur={commitAddColumn}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitAddColumn();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setColumnDraft('');
                    setAddingColumn(false);
                  }
                }}
              />
            </div>
          ) : (
            <button
              type="button"
              className="board__add-column-btn"
              onClick={() => setAddingColumn(true)}
            >
              + Add column
            </button>
          )}
        </div>
      </div>

      <DragOverlay
        dropAnimation={{
          duration: 160,
          easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)',
        }}
      >
        {activeCard ? (
          <div style={{ width: 270 }}>
            <Card
              card={activeCard}
              columnId={activeDrag?.kind === 'card' ? activeDrag.originColumnId : ''}
              isDragging={false}
              api={api}
              isOverlay
              disableDrag
            />
          </div>
        ) : activeColumn ? (
          <div className="column-drag-preview">
            {activeColumn.color && (
              <span className="column__color-dot" style={{ background: activeColumn.color }} />
            )}
            <span className="column-drag-preview__title">{activeColumn.title}</span>
            <span className="column__count">{activeColumn.cardIds.length}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
