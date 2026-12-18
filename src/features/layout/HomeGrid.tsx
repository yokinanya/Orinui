import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

import { useData } from '@/app/data-context';
import { Button } from '@/components/ui/button';
import type { Folder } from '@/domain/folder';
import { EMPTY_HOME, homeKey, reconcileHome } from '@/domain/home';
import type { LayoutConfig } from '@/domain/layout';
import type { Shortcut } from '@/domain/shortcut';
import { FolderActionsButton, FolderContextMenu } from '@/features/folders/FolderActionsMenu';
import { FolderTile } from '@/features/folders/FolderTile';
import { ShortcutActionsButton, ShortcutContextMenu } from '@/features/shortcuts/ShortcutActionsMenu';
import { ShortcutTile } from '@/features/shortcuts/ShortcutTile';
import { notifyError } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { revealHomeItem } from '@/platform/home-focus';

const DRAG_DISTANCE = 8;

const GRID_COLUMN_CLASSES: Record<LayoutConfig['columns'], string> = {
  4: 'mx-auto max-w-[36rem] grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4 sm:gap-x-4 sm:gap-y-5',
  6: 'mx-auto max-w-[52rem] grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 md:grid-cols-6 sm:gap-x-4 sm:gap-y-5',
  8: 'mx-auto grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-5 md:grid-cols-8 sm:gap-x-3 sm:gap-y-5',
};

interface HomeGridProps {
  readonly columns: LayoutConfig['columns'];
  readonly onAdd: () => void;
  readonly onEdit: (shortcut: Shortcut) => void;
  readonly onOpenFolder: (id: string) => void;
  readonly onRenameFolder: (folder: Folder) => void;
  readonly onDeleteFolder: (folder: Folder) => void;
  readonly pendingHomeItem: string | null;
}

function parseFolderId(key: string): string | null {
  return key.startsWith('folder:') ? key.slice('folder:'.length) : null;
}

function parseShortcutId(key: string): string | null {
  return key.startsWith('shortcut:') ? key.slice('shortcut:'.length) : null;
}

/**
 * 居中多列网站与文件夹宫格。
 *
 * - 常态直接支持拖拽排序（移动 >8px 触发，点击正常跳转或打开文件夹）；
 * - 文件夹与网站均可自由排序；
 * - 将网站拖到文件夹中心区域松手即可直接移入该文件夹；
 * - 小组件已解耦至独立抽屉，不与图标宫格混排。
 */
export function HomeGrid(props: HomeGridProps) {
  const { settings, folders, shortcuts, reorderHomeTiles, moveShortcutToFolder } = useData();
  const home = useMemo(
    () => reconcileHome({ home: settings.home ?? EMPTY_HOME, folders, shortcuts }),
    [settings.home, folders, shortcuts],
  );
  const tilePlacements = useMemo(
    () => home.placements.filter((item) => !item.id.startsWith('widget:')),
    [home.placements],
  );
  const tileIds = useMemo(() => tilePlacements.map((item) => item.id), [tilePlacements]);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [dropFolderKey, setDropFolderKey] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_DISTANCE } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const folderById = useMemo(
    () => new Map(folders.filter((f) => f.parentId === null).map((f) => [homeKey('folder', f.id), f])),
    [folders],
  );
  const shortcutById = useMemo(
    () => new Map(shortcuts.filter((s) => s.folderId === null).map((s) => [homeKey('shortcut', s.id), s])),
    [shortcuts],
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
    setDropFolderKey(null);
  };

  /**
   * 当拖拽网站经过文件夹时，判断拖拽中心是否落在文件夹中心 56% 区域内：
   * 落在中心区域则高亮为「移入文件夹」目标；落在左右边缘则按常规排序让位。
   */
  const handleDragMove = (event: DragMoveEvent) => {
    const activeKey = String(event.active.id);
    if (!activeKey.startsWith('shortcut:') || !event.over) {
      if (dropFolderKey !== null) setDropFolderKey(null);
      return;
    }
    const overKey = String(event.over.id);
    if (!overKey.startsWith('folder:')) {
      if (dropFolderKey !== null) setDropFolderKey(null);
      return;
    }
    const activeRect = event.active.rect.current.translated;
    const overRect = event.over.rect;
    if (!activeRect || !overRect) {
      setDropFolderKey(overKey);
      return;
    }
    const centerX = activeRect.left + activeRect.width / 2;
    const centerY = activeRect.top + activeRect.height / 2;
    const insetX = overRect.width * 0.22;
    const insetY = overRect.height * 0.15;
    const insideCenter =
      centerX >= overRect.left + insetX &&
      centerX <= overRect.right - insetX &&
      centerY >= overRect.top + insetY &&
      centerY <= overRect.bottom - insetY;
    setDropFolderKey(insideCenter ? overKey : null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const activeKey = String(event.active.id);
    const targetFolderKey = dropFolderKey;
    setActiveId(null);
    setDropFolderKey(null);

    if (targetFolderKey) {
      const sId = parseShortcutId(activeKey);
      const fId = parseFolderId(targetFolderKey);
      if (sId && fId) {
        void moveShortcutToFolder(sId, fId).catch(notifyError);
        return;
      }
    }

    if (!event.over || event.active.id === event.over.id) return;
    const overKey = String(event.over.id);
    const fromIndex = tileIds.indexOf(activeKey);
    const toIndex = tileIds.indexOf(overKey);
    if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return;
    const nextOrder = arrayMove(tileIds, fromIndex, toIndex);
    void reorderHomeTiles(nextOrder).catch(notifyError);
  };

  const handleDragCancel = () => {
    setActiveId(null);
    setDropFolderKey(null);
  };

  if (tileIds.length === 0) {
    return (
      <div data-shortcut-frame className="flex w-full justify-center py-2">
        <Button variant="secondary" data-home-empty className="orin-surface-control rounded-full px-5" onClick={props.onAdd}>
          添加第一个网站
        </Button>
      </div>
    );
  }

  const activeFolder = activeId ? folderById.get(activeId) : undefined;
  const activeShortcut = activeId ? shortcutById.get(activeId) : undefined;

  return (
    <div data-shortcut-frame className="w-full">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragMove={handleDragMove}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
        accessibility={{ screenReaderInstructions: { draggable: '拖动排序，或将网站拖入文件夹。' } }}
      >
        <SortableContext items={tileIds} strategy={rectSortingStrategy}>
          <div
            data-home-grid
            data-grid-columns={props.columns}
            className={cn('home-grid grid w-full', GRID_COLUMN_CLASSES[props.columns])}
          >
            {tileIds.map((id) => {
              const folder = folderById.get(id);
              if (folder) {
                return (
                  <SortableTile
                    key={id}
                    id={id}
                    reveal={props.pendingHomeItem === id}
                    isFolderDropTarget={dropFolderKey === id}
                  >
                    <FolderContextMenu
                      folder={folder}
                      onOpen={props.onOpenFolder}
                      onRename={props.onRenameFolder}
                      onDelete={props.onDeleteFolder}
                    >
                      <div className="group/tile relative">
                        <FolderTile
                          folderId={folder.id}
                          name={folder.name}
                          variant="icon"
                          onClick={() => props.onOpenFolder(folder.id)}
                        />
                        <FolderActionsButton
                          folder={folder}
                          onOpen={props.onOpenFolder}
                          onRename={props.onRenameFolder}
                          onDelete={props.onDeleteFolder}
                          className="absolute top-0.5 right-0.5 opacity-0 transition-opacity group-hover/tile:opacity-100 focus-visible:opacity-100"
                        />
                      </div>
                    </FolderContextMenu>
                  </SortableTile>
                );
              }
              const shortcut = shortcutById.get(id);
              if (!shortcut) return null;
              return (
                <SortableTile key={id} id={id} reveal={props.pendingHomeItem === id} isFolderDropTarget={false}>
                  <ShortcutContextMenu shortcut={shortcut} onEdit={props.onEdit} containerShortcuts={shortcuts} onChanged={() => undefined}>
                    <div className="group/tile relative">
                      <ShortcutTile
                        shortcut={shortcut}
                        variant="icon"
                        showName
                        openTarget={settings.shortcuts.openTarget}
                      />
                      <ShortcutActionsButton
                        shortcut={shortcut}
                        onEdit={props.onEdit}
                        containerShortcuts={shortcuts}
                        onChanged={() => undefined}
                        className="absolute top-0.5 right-0.5 opacity-0 transition-opacity group-hover/tile:opacity-100 focus-visible:opacity-100"
                      />
                    </div>
                  </ShortcutContextMenu>
                </SortableTile>
              );
            })}
          </div>
        </SortableContext>

        {typeof document !== 'undefined' && createPortal(
          <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
            {activeFolder ? (
              <div className="pointer-events-none scale-105 opacity-95">
                <FolderTile folderId={activeFolder.id} name={activeFolder.name} variant="icon" onClick={() => undefined} />
              </div>
            ) : activeShortcut ? (
              <div className="pointer-events-none scale-105 opacity-95">
                <ShortcutTile shortcut={activeShortcut} variant="icon" showName openTarget={settings.shortcuts.openTarget} />
              </div>
            ) : null}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>
    </div>
  );
}

function SortableTile({ id, reveal, isFolderDropTarget, children }: {
  readonly id: string;
  readonly reveal: boolean;
  readonly isFolderDropTarget: boolean;
  readonly children: React.ReactNode;
}) {
  const elementRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (reveal && elementRef.current) revealHomeItem(elementRef.current);
  }, [reveal]);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={(node) => {
        elementRef.current = node;
        setNodeRef(node);
      }}
      data-home-item={id}
      data-dragging={isDragging}
      data-folder-drop-target={isFolderDropTarget || undefined}
      style={style}
      className="relative min-w-0 touch-none"
      {...attributes}
      {...listeners}
    >
      {children}
    </div>
  );
}
