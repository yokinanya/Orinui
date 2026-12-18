import { useEffect, useRef } from 'react';
import { BookmarkIcon, EyeIcon, LayoutGridIcon, Settings } from 'lucide-react';

import { HomeAddMenu } from '@/app/HomeAddMenu';
import { useBookmarks } from '@/app/bookmark-context';
import { useData } from '@/app/data-context';
import { MotionPlaybackButton } from '@/features/appearance/MotionPlaybackButton';
import { OperationCenterButton } from '@/app/operations';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { Folder } from '@/domain/folder';
import type { HomeWidget } from '@/domain/home';
import { BookmarkDrawer } from '@/features/bookmarks/BookmarkDrawer';
import { CreateFolderDialog } from '@/features/folders/CreateFolderDialog';
import { FolderDialog } from '@/features/folders/FolderDialog';
import { WidgetDrawer } from '@/features/layout/WidgetDrawer';
import { SettingsPanel } from '@/features/settings/SettingsPanel';
import { ShortcutFormDialog } from '@/features/shortcuts/ShortcutFormDialog';
import { cn } from '@/lib/utils';

interface HomeActionsProps {
  readonly canAddContent: boolean;
  readonly openFolderId: string | null;
  readonly onOpenFolder: (folderId: string | null) => void;
  readonly onAddWidget: (kind: HomeWidget['kind']) => void;
  readonly widgetsOpen: boolean;
  readonly onWidgetsOpenChange: (open: boolean) => void;
  readonly widgetsPinned: boolean;
  readonly onWidgetsPinnedChange: (pinned: boolean) => void;
  readonly bookmarksOpen: boolean;
  readonly onBookmarksOpenChange: (open: boolean) => void;
  readonly zenMode: boolean;
  readonly onZenModeChange: (zen: boolean) => void;
  readonly settingsOpen: boolean;
  readonly onSettingsOpenChange: (open: boolean) => void;
  readonly creating: boolean;
  readonly onCreatingChange: (open: boolean) => void;
  readonly addingWebsite: boolean;
  readonly onAddingWebsiteChange: (open: boolean) => void;
}

interface OpenFolderState {
  readonly folder: Folder | null;
  readonly live: boolean;
  readonly unresolved: boolean;
}

export function resolveOpenFolder(
  folders: readonly Folder[],
  openFolderId: string | null,
  lastKnown: Folder | null,
): OpenFolderState {
  if (openFolderId === null) return { folder: null, live: false, unresolved: false };
  const live = folders.find((folder) => folder.id === openFolderId);
  if (live) return { folder: live, live: true, unresolved: false };
  if (lastKnown !== null && lastKnown.id === openFolderId) return { folder: lastKnown, live: false, unresolved: false };
  return { folder: null, live: false, unresolved: true };
}

function MissingFolderDialog({ open, onClose }: { readonly open: boolean; readonly onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>文件夹已不存在</DialogTitle>
          <DialogDescription>它可能已在其他窗口被删除，关闭后主页会显示最新内容。</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end">
          <Button type="button" onClick={onClose}>关闭</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * 右下角精简横向胶囊 Dock 与主页弹层/抽屉宿主。
 *
 * - 常规态仅保留高频与带状态入口（添加、小组件、收藏夹、动态播放、任务中心、设置）；
 *   切换下一张壁纸与进入纯赏图已由画布右键菜单及双击空白处承担，避免按钮重复堆砌；
 * - 纯赏图态（Zen Mode）收敛为极淡的退出恢复按钮，不遮挡壁纸与 Live2D。
 */
export function HomeActions({
  canAddContent,
  openFolderId,
  onOpenFolder,
  onAddWidget,
  widgetsOpen,
  onWidgetsOpenChange,
  widgetsPinned,
  onWidgetsPinnedChange,
  bookmarksOpen,
  onBookmarksOpenChange,
  zenMode,
  onZenModeChange,
  settingsOpen,
  onSettingsOpenChange,
  creating,
  onCreatingChange,
  addingWebsite,
  onAddingWebsiteChange,
}: HomeActionsProps) {
  const { folders, status, settings } = useData();
  const bookmarks = useBookmarks();
  const lastKnownFolderRef = useRef<Folder | null>(null);

  const requested = resolveOpenFolder(folders, openFolderId, lastKnownFolderRef.current);
  useEffect(() => {
    if (openFolderId === null) {
      lastKnownFolderRef.current = null;
      return;
    }
    const live = folders.find((folder) => folder.id === openFolderId);
    if (live) lastKnownFolderRef.current = live;
  }, [folders, openFolderId]);

  const closeFolder = () => {
    lastKnownFolderRef.current = null;
    onOpenFolder(null);
  };

  const widgetCount = settings.home?.widgets.length ?? 0;
  const bookmarksEnabled = bookmarks !== null && bookmarks.snapshot.status !== 'disabled';
  const widgetsActive = widgetsPinned || widgetsOpen;

  const toggleWidgets = () => {
    if (widgetsPinned) {
      onWidgetsPinnedChange(false);
      onWidgetsOpenChange(false);
    } else {
      onWidgetsOpenChange(!widgetsOpen);
    }
  };

  const exitZenButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="退出纯赏图"
      aria-pressed
      onClick={() => onZenModeChange(false)}
      className="home-readable-control home-readable-focus rounded-full"
    >
      <EyeIcon />
    </Button>
  );

  const widgetsButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={widgetsActive ? '收起小组件' : '打开小组件'}
      aria-pressed={widgetsActive}
      onClick={toggleWidgets}
      className={cn(
        'home-readable-control home-readable-focus relative rounded-full',
        widgetsActive && 'text-primary',
      )}
    >
      <LayoutGridIcon />
      {widgetCount > 0 && (
        <span
          aria-hidden="true"
          className="bg-primary text-primary-foreground absolute top-1 right-1 flex size-3.5 items-center justify-center rounded-full text-[9px] font-semibold"
        >
          {widgetCount > 9 ? '9+' : widgetCount}
        </span>
      )}
    </Button>
  );

  const bookmarksButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="打开浏览器收藏夹"
      aria-pressed={bookmarksOpen}
      onClick={() => onBookmarksOpenChange(!bookmarksOpen)}
      className={cn(
        'home-readable-control home-readable-focus rounded-full',
        bookmarksOpen && 'text-primary',
      )}
    >
      <BookmarkIcon />
    </Button>
  );

  const hasContentGroup = !zenMode && (canAddContent || status === 'ready' || bookmarksEnabled);

  return (
    <>
      <div
        className={cn(
          'orin-surface-dock fixed right-4 bottom-4 z-40 flex flex-row items-center gap-1 rounded-full px-1.5 py-1.5 transition-opacity duration-200 md:right-6 md:bottom-6',
          zenMode && 'opacity-35 hover:opacity-100 focus-within:opacity-100',
        )}
        data-home-actions
      >
        {!zenMode && canAddContent && (
          <HomeAddMenu
            onWebsite={() => onAddingWebsiteChange(true)}
            onFolder={() => onCreatingChange(true)}
            onWidget={onAddWidget}
          />
        )}
        {!zenMode && status === 'ready' && (
          <Tooltip>
            <TooltipTrigger render={widgetsButton} />
            <TooltipContent side="top">
              {widgetsPinned ? '小组件（已钉选，点击收起）' : `小组件${widgetCount > 0 ? `（${widgetCount}）` : ''}`}
            </TooltipContent>
          </Tooltip>
        )}
        {!zenMode && bookmarksEnabled && (
          <Tooltip>
            <TooltipTrigger render={bookmarksButton} />
            <TooltipContent side="top">浏览器收藏夹</TooltipContent>
          </Tooltip>
        )}
        {hasContentGroup && <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border/55" />}
        <MotionPlaybackButton compact />
        {zenMode && status === 'ready' && (
          <Tooltip>
            <TooltipTrigger render={exitZenButton} />
            <TooltipContent side="top">退出纯赏图（Esc）</TooltipContent>
          </Tooltip>
        )}
        {!zenMode && <OperationCenterButton />}
        {!zenMode && (
          <SettingsPanel
            open={settingsOpen}
            onOpenChange={onSettingsOpenChange}
            trigger={
              <Button variant="ghost" size="icon" aria-label="设置" className="home-readable-control home-readable-focus rounded-full">
                <Settings />
              </Button>
            }
          />
        )}
      </div>

      <CreateFolderDialog open={creating && canAddContent} onOpenChange={(next) => { if (!next || !canAddContent) onCreatingChange(false); }} />
      <ShortcutFormDialog open={addingWebsite && canAddContent} onOpenChange={(next) => { if (!next || !canAddContent) onAddingWebsiteChange(false); }} folderId={null} />
      <WidgetDrawer
        open={widgetsOpen}
        onOpenChange={onWidgetsOpenChange}
        pinned={widgetsPinned}
        onPinnedChange={onWidgetsPinnedChange}
        zenMode={zenMode}
        onAddWidget={onAddWidget}
      />
      {bookmarksEnabled && bookmarks && (
        <BookmarkDrawer open={bookmarksOpen} onOpenChange={onBookmarksOpenChange} bookmarks={bookmarks} />
      )}
      {requested.folder && (
        <FolderDialog key={requested.folder.id} folder={requested.folder} open onOpenChange={(next) => { if (!next) closeFolder(); }} />
      )}
      <MissingFolderDialog open={requested.unresolved && status === 'ready'} onClose={closeFolder} />
    </>
  );
}
