import { useCallback, useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';

import { BackgroundLayer } from '@/app/BackgroundLayer';
import { BookmarkFeatureProvider } from '@/app/BookmarkFeatureProvider';
import { Live2DProvider } from '@/app/Live2DProvider';
import { MotionPlaybackProvider, useMotionPlayback } from '@/app/MotionPlayback';
import { HomeActions } from '@/app/HomeActions';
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
  '[data-live2d-stage]',
  '[data-slot="dialog-content"]',
  '[data-slot="sheet-content"]',
  '[role="menu"]',
  '[role="dialog"]',
].join(', ');

function HomePage({ searchInputRef, openFolder, pendingHomeItem, zenMode, onToggleZenMode }: HomePageProps) {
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
      className="home-main-centered flex min-h-dvh flex-col px-6 pb-32"
    >
      {renderHomeLayout({
        layout: settings.layout,
        searchInputRef,
        searchWidth: settings.search.width,
        openFolder,
        messages: <BackgroundMessages photo={photo} />,
        restoreContent: () => void updateLayout({ order: [...DEFAULT_LAYOUT.order], hidden: [] }).catch(notifyError),
        pendingHomeItem,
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

function HomeContent() {
  const { status, settings } = useData();
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [widgetsOpen, setWidgetsOpen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const initialFocusHandled = useRef(false);
  const [pendingHomeItem, setPendingHomeItem] = useState<string | null>(null);

  const handleWidgetCreated = useCallback((id: string) => {
    setPendingHomeItem(id);
    setWidgetsOpen(true);
  }, []);
  const addWidget = useAddWidgetAction(handleWidgetCreated);

  useEffect(() => {
    if (status !== 'ready' || initialFocusHandled.current) return;
    initialFocusHandled.current = true;
    if (settings.search.autoFocus && visibleSlots(settings.layout).includes('search')) {
      searchInputRef.current?.focus();
    }
  }, [settings.layout, settings.search.autoFocus, status]);

  useEffect(() => {
    if (!zenMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setZenMode(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zenMode]);

  const canAddContent = status === 'ready' && !settings.layout.hidden.includes('shortcuts');
  const toggleZenMode = useCallback(() => setZenMode((prev) => !prev), []);

  return (
    <>
      <BackgroundLayer />
      <Live2DLayer />
      <HomePage
        searchInputRef={searchInputRef}
        openFolder={setOpenFolderId}
        pendingHomeItem={pendingHomeItem}
        zenMode={zenMode}
        onToggleZenMode={toggleZenMode}
      />
      <HomeActions
        canAddContent={canAddContent}
        onOpenFolder={setOpenFolderId}
        openFolderId={openFolderId}
        onAddWidget={addWidget}
        widgetsOpen={widgetsOpen}
        onWidgetsOpenChange={setWidgetsOpen}
        zenMode={zenMode}
        onZenModeChange={setZenMode}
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
