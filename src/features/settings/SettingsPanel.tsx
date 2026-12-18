import { lazy, Suspense, useEffect, useState, type ReactElement } from 'react';
import { Palette, LayoutGrid, Search, Database, Bookmark, Eye, Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { AboutSidebarFooter } from '@/features/settings/AboutCard';
import { SettingsDragGuardProvider, useSettingsDragGuardValue } from '@/features/settings/settings-drag-guard';
import { SettingsDragCancelBridge } from '@/features/settings/SettingsDragCancelBridge';
import { OperationInlineStatus } from '@/app/operations';
import { cn } from '@/lib/utils';

const AppearancePanel = lazy(() => import('@/features/settings/AppearancePanel').then((m) => ({ default: m.AppearancePanel })));
const BookmarkSettingsPanel = lazy(() => import('@/features/bookmarks/BookmarkSettingsPanel').then((m) => ({ default: m.BookmarkSettingsPanel })));
const DataManagementPanel = lazy(() => import('@/features/settings/DataManagementPanel').then((m) => ({ default: m.DataManagementPanel })));
const LayoutPanel = lazy(() => import('@/features/settings/LayoutPanel').then((m) => ({ default: m.LayoutPanel })));
const Live2DPanel = lazy(() => import('@/features/settings/Live2DPanel').then((m) => ({ default: m.Live2DPanel })));
const SearchSettingsPanel = lazy(() => import('@/features/settings/SearchSettingsPanel').then((m) => ({ default: m.SearchSettingsPanel })));

interface SettingsPanelProps {
  readonly trigger: ReactElement;
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
}

const panelClass = 'settings-panel-scroll col-start-2 row-start-1 min-h-0 min-w-0 overflow-y-auto px-3 pt-4 pb-6 sm:px-6';

function SettingsTabFallback() {
  return (
    <div className="flex flex-col gap-4 py-2" aria-busy="true">
      <Skeleton className="h-28 w-full rounded-2xl" />
      <Skeleton className="h-44 w-full rounded-2xl" />
    </div>
  );
}

/**
 * 设置弹层受控开关。
 *
 * 面板内有壁纸素材库拖拽区。拖拽激活期间关闭弹层会卸载 DndContext，而 dnd-kit 的传感器监听
 * 挂在 document 上、只有 end/cancel 才 detach，残留监听会让之后的无关按键触发旧 onDragEnd 写库。
 * 所以拖拽中拒绝任何关闭请求（Escape、关闭按钮、遮罩、焦点移出），让传感器先收到取消/结束。
 */
export function SettingsPanel({ trigger, open: controlledOpen, onOpenChange }: SettingsPanelProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const [peeking, setPeeking] = useState(false);
  const open = controlledOpen ?? internalOpen;
  if (open && !hasOpened) setHasOpened(true);
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };
  const dragGuard = useSettingsDragGuardValue();
  const handleOpenChange = (next: boolean, details: { cancel(): void }) => {
    if (!next && dragGuard.isDragging()) {
      details.cancel();
      return;
    }
    if (!next) setPeeking(false);
    setOpen(next);
  };

  useEffect(() => {
    document.documentElement.toggleAttribute('data-settings-peeking', peeking && open);
    if (!peeking) return;
    const stop = () => setPeeking(false);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
    return () => {
      document.documentElement.removeAttribute('data-settings-peeking');
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('blur', stop);
    };
  }, [peeking, open]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <Tooltip>
        <TooltipTrigger render={<DialogTrigger render={trigger} />} />
        <TooltipContent side="top">设置</TooltipContent>
      </Tooltip>
      <DialogContent className={cn(
        'settings-panel orin-surface-panel flex h-[min(44rem,calc(100dvh-2rem))] w-[min(76rem,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-none',
        peeking && 'opacity-10 transition-opacity duration-150',
      )}>
        <SettingsDragGuardProvider guard={dragGuard}>
          <SettingsDragCancelBridge />
          <DialogHeader className="flex-row items-center justify-between gap-4 border-b border-border/45 py-4 pr-16 pl-5 sm:pl-7">
            <div className="flex items-center gap-3">
              <DialogTitle className="shrink-0 text-base font-medium tracking-tight">设置</DialogTitle>
              <Button type="button" variant="ghost" size="sm"
                aria-label="按住预览主页" title="按住预览主页效果"
                className="h-7 gap-1.5 rounded-full px-2.5 text-xs text-muted-foreground hover:text-foreground"
                onPointerDown={(event) => { if (event.button === 0) setPeeking(true); }}
                onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); setPeeking(true); } }}
                onKeyUp={() => setPeeking(false)}
                onBlur={() => setPeeking(false)}>
                <Eye className="size-3.5" />
                <span className="hidden sm:inline">按住预览</span>
              </Button>
            </div>
            <OperationInlineStatus />
          </DialogHeader>

          {/* 首次打开后才挂载标签页以保留首屏懒加载；关闭时由 DialogPortal 在退场动画结束后统一卸载，避免内容先消失造成闪烁。 */}
          {hasOpened && (
            <Tabs defaultValue="appearance" orientation="vertical"
              className="grid min-h-0 flex-1 grid-cols-[4.5rem_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-0 sm:grid-cols-[11rem_minmax(0,1fr)]">
              <div className="settings-panel-nav flex min-h-0 flex-col border-r border-border/35 bg-muted/15 px-1.5 pt-3 pb-3 sm:px-3">
                <TabsList className="w-full flex-col items-stretch gap-1 bg-transparent p-0">
                  <TabsTrigger value="appearance" className="h-9 w-full flex-none justify-start px-1.5 text-xs sm:px-3 sm:text-sm"><Palette aria-hidden="true" className="hidden sm:block" />外观</TabsTrigger>
                  <TabsTrigger value="layout" className="h-9 w-full flex-none justify-start px-1.5 text-xs sm:px-3 sm:text-sm"><LayoutGrid aria-hidden="true" className="hidden sm:block" />主页</TabsTrigger>
                  <TabsTrigger value="search" className="h-9 w-full flex-none justify-start px-1.5 text-xs sm:px-3 sm:text-sm"><Search aria-hidden="true" className="hidden sm:block" />搜索</TabsTrigger>
                  <TabsTrigger value="bookmarks" className="h-9 w-full flex-none justify-start px-1.5 text-xs sm:px-3 sm:text-sm"><Bookmark aria-hidden="true" className="hidden sm:block" />收藏夹</TabsTrigger>
                  <TabsTrigger value="live2d" className="h-9 w-full flex-none justify-start px-1.5 text-xs sm:px-3 sm:text-sm"><Sparkles aria-hidden="true" className="hidden sm:block" />Live2D</TabsTrigger>
                  <TabsTrigger value="data" className="h-9 w-full flex-none justify-start px-1.5 text-xs sm:px-3 sm:text-sm"><Database aria-hidden="true" className="hidden sm:block" />数据</TabsTrigger>
                </TabsList>
                <div className="mt-auto border-t border-border/35 pt-2">
                  <AboutSidebarFooter />
                </div>
              </div>
              <TabsContent value="appearance" className={panelClass}>
                <Suspense fallback={<SettingsTabFallback />}><AppearancePanel /></Suspense>
              </TabsContent>
              <TabsContent value="layout" className={panelClass}>
                <Suspense fallback={<SettingsTabFallback />}><LayoutPanel /></Suspense>
              </TabsContent>
              <TabsContent value="search" className={panelClass}>
                <Suspense fallback={<SettingsTabFallback />}><SearchSettingsPanel /></Suspense>
              </TabsContent>
              <TabsContent value="bookmarks" className={panelClass}>
                <Suspense fallback={<SettingsTabFallback />}><BookmarkSettingsPanel /></Suspense>
              </TabsContent>
              <TabsContent value="live2d" className={panelClass}>
                <Suspense fallback={<SettingsTabFallback />}><Live2DPanel /></Suspense>
              </TabsContent>
              <TabsContent value="data" className={panelClass}>
                <Suspense fallback={<SettingsTabFallback />}><DataManagementPanel /></Suspense>
              </TabsContent>
            </Tabs>
          )}
        </SettingsDragGuardProvider>
      </DialogContent>
    </Dialog>
  );
}
