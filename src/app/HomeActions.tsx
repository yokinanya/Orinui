import { useCallback, useEffect, useRef, useState } from 'react';
import { BookmarkIcon, EyeIcon, EyeOffIcon, ImagesIcon, LayoutGridIcon, Settings } from 'lucide-react';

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
import { notifyError } from '@/lib/notify';
import { cn } from '@/lib/utils';

interface HomeActionsProps {
  readonly canAddContent: boolean;
  readonly openFolderId: string | null;
  readonly onOpenFolder: (folderId: string | null) => void;
  readonly onAddWidget: (kind: HomeWidget['kind']) => void;
  readonly widgetsOpen: boolean;
  readonly onWidgetsOpenChange: (open: boolean) => void;
  readonly zenMode: boolean;
  readonly onZenModeChange: (zen: boolean) => void;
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
 * 右下角聚合胶囊 Dock 与主页弹层/抽屉宿主。
 *
 * - 常规态：动态播放控制、添加、小组件抽屉、收藏夹抽屉（开启时）、下一张壁纸（多壁纸时）、纯赏图、任务状态、设置；
 * - 纯赏图态（Zen Mode）：收敛为极低存在感的恢复与赏图控制，不打扰壁纸与未来 Live2D 展示。
 */
export function HomeActions({
  canAddContent,
  openFolderId,
  onOpenFolder,
  onAddWidget,
  widgetsOpen,
  onWidgetsOpenChange,
  zenMode,
  onZenModeChange,
}: HomeActionsProps) {
  const { folders, status, settings, listBackgroundAssets, activateBackgroundAsset } = useData();
  const bookmarks = useBookmarks();
  const [creating, setCreating] = useState(false);
  const [addingWebsite, setAddingWebsite] = useState(false);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [wallpaperCount, setWallpaperCount] = useState(0);
  const [switchingWallpaper, setSwitchingWallpaper] = useState(false);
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

  useEffect(() => {
    if (status !== 'ready') return;
    let active = true;
    void listBackgroundAssets()
      .then((assets) => { if (active) setWallpaperCount(assets.length); })
      .catch(() => { if (active) setWallpaperCount(0); });
    return () => { active = false; };
  }, [status, settings.appearance.background, listBackgroundAssets]);

  const cycleWallpaper = useCallback(async () => {
    if (switchingWallpaper) return;
    setSwitchingWallpaper(true);
    try {
      const assets = await listBackgroundAssets();
      setWallpaperCount(assets.length);
      if (assets.length < 2) return;
      const bg = settings.appearance.background;
      const currentId = bg.kind === 'photo' || bg.kind === 'motion' ? bg.assetId : null;
      const currentIndex = currentId ? assets.findIndex((asset) => asset.id === currentId) : -1;
      const next = assets[(currentIndex + 1) % assets.length];
      if (next) await activateBackgroundAsset(next.id);
    } catch (error) {
      notifyError(error);
    } finally {
      setSwitchingWallpaper(false);
    }
  }, [switchingWallpaper, listBackgroundAssets, settings.appearance.background, activateBackgroundAsset]);

  const closeFolder = () => {
    lastKnownFolderRef.current = null;
    onOpenFolder(null);
  };

  const widgetCount = settings.home?.widgets.length ?? 0;
  const bookmarksEnabled = bookmarks !== null && bookmarks.snapshot.status !== 'disabled';

  const zenButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={zenMode ? '退出纯赏图' : '纯赏图模式'}
      aria-pressed={zenMode}
      onClick={() => onZenModeChange(!zenMode)}
      className="home-readable-control home-readable-focus rounded-full"
    >
      {zenMode ? <EyeIcon /> : <EyeOffIcon />}
    </Button>
  );

  const widgetsButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="打开小组件"
      aria-pressed={widgetsOpen}
      onClick={() => onWidgetsOpenChange(!widgetsOpen)}
      className="home-readable-control home-readable-focus relative rounded-full"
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
      onClick={() => setBookmarksOpen(!bookmarksOpen)}
      className="home-readable-control home-readable-focus rounded-full"
    >
      <BookmarkIcon />
    </Button>
  );

  const nextWallpaperButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      disabled={switchingWallpaper}
      aria-label="切换下一张壁纸"
      onClick={() => void cycleWallpaper()}
      className="home-readable-control home-readable-focus rounded-full"
    >
      <ImagesIcon />
    </Button>
  );

  return (
    <>
      <div
        className={cn(
          'orin-surface-dock fixed right-4 bottom-4 z-40 flex flex-col items-center gap-1 rounded-full p-1.5 transition-opacity duration-200 md:right-6 md:bottom-6',
          zenMode && 'opacity-35 hover:opacity-100 focus-within:opacity-100',
        )}
        data-home-actions
      >
        <MotionPlaybackButton compact />
        {!zenMode && canAddContent && (
          <HomeAddMenu
            onWebsite={() => setAddingWebsite(true)}
            onFolder={() => setCreating(true)}
            onWidget={onAddWidget}
          />
        )}
        {!zenMode && status === 'ready' && (
          <Tooltip>
            <TooltipTrigger render={widgetsButton} />
            <TooltipContent side="left">小组件{widgetCount > 0 ? `（${widgetCount}）` : ''}</TooltipContent>
          </Tooltip>
        )}
        {!zenMode && bookmarksEnabled && (
          <Tooltip>
            <TooltipTrigger render={bookmarksButton} />
            <TooltipContent side="left">浏览器收藏夹</TooltipContent>
          </Tooltip>
        )}
        {wallpaperCount >= 2 && (
          <Tooltip>
            <TooltipTrigger render={nextWallpaperButton} />
            <TooltipContent side="left">下一张壁纸</TooltipContent>
          </Tooltip>
        )}
        {status === 'ready' && (
          <Tooltip>
            <TooltipTrigger render={zenButton} />
            <TooltipContent side="left">{zenMode ? '退出纯赏图（Esc）' : '纯赏图模式'}</TooltipContent>
          </Tooltip>
        )}
        {!zenMode && <OperationCenterButton />}
        {!zenMode && (
          <SettingsPanel
            trigger={
              <Button variant="ghost" size="icon" aria-label="设置" className="home-readable-control home-readable-focus rounded-full">
                <Settings />
              </Button>
            }
          />
        )}
      </div>

      <CreateFolderDialog open={creating && canAddContent} onOpenChange={(next) => { if (!next || !canAddContent) setCreating(false); }} />
      <ShortcutFormDialog open={addingWebsite && canAddContent} onOpenChange={(next) => { if (!next || !canAddContent) setAddingWebsite(false); }} folderId={null} />
      <WidgetDrawer open={widgetsOpen} onOpenChange={onWidgetsOpenChange} onAddWidget={onAddWidget} />
      {bookmarksEnabled && bookmarks && (
        <BookmarkDrawer open={bookmarksOpen} onOpenChange={setBookmarksOpen} bookmarks={bookmarks} />
      )}
      {requested.folder && (
        <FolderDialog key={requested.folder.id} folder={requested.folder} open onOpenChange={(next) => { if (!next) closeFolder(); }} />
      )}
      <MissingFolderDialog open={requested.unresolved && status === 'ready'} onClose={closeFolder} />
    </>
  );
}
