import { useCallback, useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';

import { BackgroundLayer } from '@/app/BackgroundLayer';
import { BookmarkFeatureProvider } from '@/app/BookmarkFeatureProvider';
import { useBookmarks } from '@/app/bookmark-context';
import { Live2DProvider } from '@/app/Live2DProvider';
import { MotionPlaybackProvider, useMotionPlayback } from '@/app/MotionPlayback';
import { HomeActions } from '@/app/HomeActions';
import { HomeCanvasContextMenu } from '@/app/HomeCanvasContextMenu';
import { useData } from '@/app/data-context';
import { DataProvider } from '@/app/DataProvider';
import { useApplyAppearance, useSystemPrefersDark } from '@/app/theme';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster } from '@/components/ui/toast';
import { TooltipProvider } from '@/components/ui/tooltip';
import { DEFAULT_LAYOUT, visibleSlots } from '@/domain/layout';
import type { HomeWidget } from '@/domain/home';
import { newId } from '@/domain/id';
import { BookmarkFolderHost } from '@/features/bookmarks/BookmarkFolderHost';
import { Live2DLayer } from '@/features/live2d/Live2DLayer';
import { useLocalImage } from '@/hooks/use-local-image';
import { notifyError } from '@/lib/notify';
import { DEFAULT_CALENDAR_CONFIG } from '@/features/layout/CalendarWidget';
import { defaultCountdownConfig } from '@/features/layout/CountdownWidget';
import { DEFAULT_POMODORO_CONFIG } from '@/features/layout/PomodoroWidget';
import { renderHomeLayout } from '@/features/layout/HomeLayout';
import { OperationProvider } from '@/app/operations';

function LoadingState() {
  return (
    <div className="flex w-full flex-col items-center gap-6" aria-busy="true">
      <Skeleton className="h-16 w-48 rounded-2xl" />
      <Skeleton className="h-12 w-full max-w-xl rounded-2xl" />
      <Skeleton className="h-24 w-full rounded-2xl" />
    </div>
  );
}

function LoadingPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6 py-16">
      <div className="w-full max-w-3xl"><LoadingState /></div>
    </main>
  );
}

function DataErrorPage({ error }: { readonly error: string | null }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6 py-16">
      <div className="w-full max-w-xl">
        <Alert variant="destructive">
          <AlertTitle>本地数据无法读取</AlertTitle>
          <AlertDescription>{error ?? '未知错误'}</AlertDescription>
        </Alert>
      </div>
    </main>
  );
}

interface HomePageProps {
  readonly searchInputRef: RefObject<HTMLInputElement | null>;
  readonly openFolder: (folderId: string) => void;
  readonly pendingHomeItem: string | null;
  readonly zenMode: boolean;
  readonly onToggleZenMode: () => void;
  readonly widgetsPinned: boolean;
  readonly onOpenWidgets: () => void;
}

function BackgroundMessages({ photo }: { readonly photo: ReturnType<typeof useLocalImage> }) {
  const motion = useMotionPlayback();
  return (
    <>
      {photo.error && <Alert variant="destructive"><AlertTitle>壁纸无法读取</AlertTitle><AlertDescription>{photo.error}</AlertDescription></Alert>}
      {photo.seedError && <Alert variant="destructive"><AlertTitle>动态配色取色失败</AlertTitle><AlertDescription>{photo.seedError}</AlertDescription></Alert>}
      {photo.readabilityColorError && <Alert variant="destructive"><AlertTitle>壁纸颜色分析失败</AlertTitle><AlertDescription>{photo.readabilityColorError}</AlertDescription></Alert>}
      {motion.error && <Alert variant="destructive"><AlertTitle>动态壁纸播放失败</AlertTitle><AlertDescription>{motion.error}</AlertDescription></Alert>}
      {motion.preferenceError && <Alert variant="destructive"><AlertTitle>动态壁纸偏好无法保存</AlertTitle><AlertDescription>{motion.preferenceError}</AlertDescription></Alert>}
    </>
  );
}

/** 判断双击落点是否在空白壁纸区域（非按钮、输入、卡片、弹窗或 Dock）。 */
const INTERACTIVE_SELECTOR = [
  'button',
  'a[href]',
  'input',
  'textarea',
  'select',
  '[data-home-item]',
  '[data-home-actions]',
  '[data-widget-drawer]',
  '[data-widget-glance-bar]',
  '[data-live2d-stage]',
  '[data-slot="dialog-content"]',
  '[data-slot="sheet-content"]',
  '[role="menu"]',
  '[role="dialog"]',
].join(', ');

function HomePage({
  searchInputRef,
  openFolder,
  pendingHomeItem,
  zenMode,
  onToggleZenMode,
  widgetsPinned,
  onOpenWidgets,
}: HomePageProps) {
  const { status, error, settings, updateLayout } = useData();
  const systemPrefersDark = useSystemPrefersDark();
  const background = settings.appearance.background;
  const staticPhoto = useLocalImage(
    background.kind === 'photo' ? background.assetId : null,
    settings.appearance.dynamicColor.enabled,
    background.kind === 'photo',
  );
  const motion = useMotionPlayback();
  const photo = background.kind === 'motion' ? motion.image : staticPhoto;

  useApplyAppearance({
    appearance: settings.appearance,
    systemPrefersDark,
    photoUrl: photo.url,
    photoSeed: photo.seed,
    photoColor: photo.readabilityColor,
  });

  if (status === 'loading') return <LoadingPage />;
  if (status === 'error') return <DataErrorPage error={error} />;

  const handleDoubleClick = (event: MouseEvent<HTMLElement>) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest(INTERACTIVE_SELECTOR) !== null) return;
    onToggleZenMode();
  };

  return (
    <main
      data-layout-style="centered"
      data-zen-mode={zenMode ? 'true' : undefined}
      onDoubleClick={handleDoubleClick}
      className="home-main-centered flex min-h-dvh flex-col px-6 pb-24"
    >
      {renderHomeLayout({
        layout: settings.layout,
        searchInputRef,
        searchWidth: settings.search.width,
        openFolder,
        messages: <BackgroundMessages photo={photo} />,
        restoreContent: () => void updateLayout({ order: [...DEFAULT_LAYOUT.order], hidden: [] }).catch(notifyError),
        pendingHomeItem,
        widgetsPinned,
        onOpenWidgets,
      })}
    </main>
  );
}

function useAddWidgetAction(onCreated: (id: string) => void): (kind: HomeWidget['kind']) => void {
  const { saveWidget } = useData();
  return (kind) => {
    const id = newId();
    const base: HomeWidget = kind === 'countdown'
      ? { id, kind, text: '', items: [], countdown: defaultCountdownConfig() }
      : kind === 'pomodoro'
        ? { id, kind, text: '', items: [], pomodoro: DEFAULT_POMODORO_CONFIG }
        : kind === 'calendar'
          ? { id, kind, text: '', items: [], calendar: DEFAULT_CALENDAR_CONFIG }
          : { id, kind, text: '', items: [] };
    void saveWidget(base).then(() => onCreated(`widget:${id}`)).catch(notifyError);
  };
}

const WIDGETS_PINNED_STORAGE_KEY = 'orinui:widgets-pinned';

function readInitialWidgetsPinned(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(WIDGETS_PINNED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function HomeContent() {
  const { status, settings, listBackgroundAssets, activateBackgroundAsset } = useData();
  const bookmarks = useBookmarks();
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [widgetsOpen, setWidgetsOpen] = useState(false);
  const [widgetsPinned, setWidgetsPinnedState] = useState(readInitialWidgetsPinned);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [addingWebsite, setAddingWebsite] = useState(false);
  const [wallpaperCount, setWallpaperCount] = useState(0);
  const [switchingWallpaper, setSwitchingWallpaper] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const initialFocusHandled = useRef(false);
  const [pendingHomeItem, setPendingHomeItem] = useState<string | null>(null);

  const setWidgetsPinned = useCallback((next: boolean) => {
    setWidgetsPinnedState(next);
    if (next) setBookmarksOpen(false);
    try {
      if (typeof window !== 'undefined') {
        if (next) window.localStorage.setItem(WIDGETS_PINNED_STORAGE_KEY, '1');
        else window.localStorage.removeItem(WIDGETS_PINNED_STORAGE_KEY);
      }
    } catch {
      // 忽略本机存储受限错误，保持当前会话状态可用。
    }
  }, []);

  const handleWidgetsOpenChange = useCallback((next: boolean) => {
    setWidgetsOpen(next);
    if (next) setBookmarksOpen(false);
  }, []);

  const handleBookmarksOpenChange = useCallback((next: boolean) => {
    setBookmarksOpen(next);
    if (next) setWidgetsOpen(false);
  }, []);

  const handleWidgetCreated = useCallback((id: string) => {
    setPendingHomeItem(id);
    if (!widgetsPinned) {
      setBookmarksOpen(false);
      setWidgetsOpen(true);
    }
  }, [widgetsPinned]);
  const addWidget = useAddWidgetAction(handleWidgetCreated);

  useEffect(() => {
    if (status !== 'ready' || initialFocusHandled.current) return;
    initialFocusHandled.current = true;
    if (settings.search.autoFocus && visibleSlots(settings.layout).includes('search')) {
      searchInputRef.current?.focus();
    }
  }, [settings.layout, settings.search.autoFocus, status]);

  useEffect(() => {
    if (status !== 'ready') return;
    let active = true;
    void listBackgroundAssets()
      .then((assets) => { if (active) setWallpaperCount(assets.length); })
      .catch(() => { if (active) setWallpaperCount(0); });
    return () => { active = false; };
  }, [status, settings.appearance.background, listBackgroundAssets]);

  const cycleWallpaper = useCallback(() => {
    if (switchingWallpaper) return;
    setSwitchingWallpaper(true);
    void listBackgroundAssets()
      .then(async (assets) => {
        setWallpaperCount(assets.length);
        if (assets.length < 2) return;
        const bg = settings.appearance.background;
        const currentId = bg.kind === 'photo' || bg.kind === 'motion' ? bg.assetId : null;
        const currentIndex = currentId ? assets.findIndex((asset) => asset.id === currentId) : -1;
        const next = assets[(currentIndex + 1) % assets.length];
        if (next) await activateBackgroundAsset(next.id);
      })
      .catch(notifyError)
      .finally(() => setSwitchingWallpaper(false));
  }, [switchingWallpaper, listBackgroundAssets, settings.appearance.background, activateBackgroundAsset]);

  useEffect(() => {
    if (!zenMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setZenMode(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zenMode]);

  const canAddContent = status === 'ready' && !settings.layout.hidden.includes('shortcuts');
  const bookmarksEnabled = bookmarks !== null && bookmarks.snapshot.status !== 'disabled';
  const toggleZenMode = useCallback(() => setZenMode((prev) => !prev), []);

  return (
    <>
      <BackgroundLayer />
      <Live2DLayer />
      <HomeCanvasContextMenu
        canAddContent={canAddContent}
        zenMode={zenMode}
        widgetsOpen={widgetsOpen || widgetsPinned}
        bookmarksEnabled={bookmarksEnabled}
        bookmarksOpen={bookmarksOpen}
        canCycleWallpaper={wallpaperCount >= 2}
        onAddWebsite={() => setAddingWebsite(true)}
        onCreateFolder={() => setCreatingFolder(true)}
        onAddWidget={addWidget}
        onToggleWidgets={() => {
          if (widgetsPinned) {
            setWidgetsPinned(false);
            setWidgetsOpen(false);
          } else {
            handleWidgetsOpenChange(!widgetsOpen);
          }
        }}
        onToggleBookmarks={() => handleBookmarksOpenChange(!bookmarksOpen)}
        onCycleWallpaper={cycleWallpaper}
        onToggleZenMode={toggleZenMode}
        onOpenSettings={() => setSettingsOpen(true)}
      >
        <HomePage
          searchInputRef={searchInputRef}
          openFolder={setOpenFolderId}
          pendingHomeItem={pendingHomeItem}
          zenMode={zenMode}
          onToggleZenMode={toggleZenMode}
          widgetsPinned={widgetsPinned}
          onOpenWidgets={() => handleWidgetsOpenChange(true)}
        />
      </HomeCanvasContextMenu>
      <HomeActions
        canAddContent={canAddContent}
        onOpenFolder={setOpenFolderId}
        openFolderId={openFolderId}
        onAddWidget={addWidget}
        widgetsOpen={widgetsOpen}
        onWidgetsOpenChange={handleWidgetsOpenChange}
        widgetsPinned={widgetsPinned}
        onWidgetsPinnedChange={setWidgetsPinned}
        bookmarksOpen={bookmarksOpen}
        onBookmarksOpenChange={handleBookmarksOpenChange}
        zenMode={zenMode}
        onZenModeChange={setZenMode}
        settingsOpen={settingsOpen}
        onSettingsOpenChange={setSettingsOpen}
        creating={creatingFolder}
        onCreatingChange={setCreatingFolder}
        addingWebsite={addingWebsite}
        onAddingWebsiteChange={setAddingWebsite}
      />
      {/* 书签搜索结果打开文件夹由这个宿主独立承载。 */}
      <BookmarkFolderHost />
    </>
  );
}

export function App() {
  return (
    <TooltipProvider>
      <Toaster>
        <OperationProvider>
          <DataProvider>
            <BookmarkFeatureProvider>
              <MotionPlaybackProvider>
                <Live2DProvider>
                  <HomeContent />
                </Live2DProvider>
              </MotionPlaybackProvider>
            </BookmarkFeatureProvider>
          </DataProvider>
        </OperationProvider>
      </Toaster>
    </TooltipProvider>
  );
}
