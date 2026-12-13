import { lazy, Suspense, useState, type ReactElement } from 'react';
import { Palette, LayoutGrid, Search, Database, Info, Bookmark } from 'lucide-react';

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
import { SettingsDragGuardProvider, useSettingsDragGuardValue } from '@/features/settings/settings-drag-guard';
import { SettingsDragCancelBridge } from '@/features/settings/SettingsDragCancelBridge';
import { OperationInlineStatus } from '@/app/operations';

const AboutCard = lazy(() => import('@/features/settings/AboutCard').then((m) => ({ default: m.AboutCard })));
const AppearancePanel = lazy(() => import('@/features/settings/AppearancePanel').then((m) => ({ default: m.AppearancePanel })));
const BookmarkSettingsPanel = lazy(() => import('@/features/bookmarks/BookmarkSettingsPanel').then((m) => ({ default: m.BookmarkSettingsPanel })));
const DataManagementPanel = lazy(() => import('@/features/settings/DataManagementPanel').then((m) => ({ default: m.DataManagementPanel })));
const LayoutPanel = lazy(() => import('@/features/settings/LayoutPanel').then((m) => ({ default: m.LayoutPanel })));
const SearchSettingsPanel = lazy(() => import('@/features/settings/SearchSettingsPanel').then((m) => ({ default: m.SearchSettingsPanel })));

interface SettingsPanelProps {
  readonly trigger: ReactElement;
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
 * 面板内有两个 dnd 区域（壁纸素材库、主页区域顺序）。拖拽激活期间关闭弹层会卸载
 * DndContext，而 dnd-kit 的传感器监听挂在 document 上、只有 end/cancel 才 detach，
 * 残留监听会让之后的无关按键触发旧 onDragEnd 写库。所以拖拽中拒绝任何关闭请求
 * （Escape、关闭按钮、遮罩、焦点移出），让传感器先收到它自己的取消/结束；
 * 未拖拽时完全保留原有打开/关闭语义。
 */
export function SettingsPanel({ trigger }: SettingsPanelProps) {
  const [open, setOpen] = useState(false);
  const dragGuard = useSettingsDragGuardValue();
  const handleOpenChange = (next: boolean, details: { cancel(): void }) => {
    if (!next && dragGuard.isDragging()) {
      details.cancel();
      return;
    }
    setOpen(next);
  };
  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <Tooltip>
        <TooltipTrigger render={<DialogTrigger render={trigger} />} />
        <TooltipContent side="left">设置</TooltipContent>
      </Tooltip>
      <DialogContent className="settings-panel orin-surface-panel flex h-[min(44rem,calc(100dvh-2rem))] w-[min(76rem,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-none">
        <SettingsDragGuardProvider guard={dragGuard}>
          <SettingsDragCancelBridge />
          <DialogHeader className="flex-row items-center justify-between gap-4 border-b border-border/45 py-4 pr-16 pl-5 sm:pl-7">
            <DialogTitle className="shrink-0 text-base font-medium tracking-tight">设置</DialogTitle>
            <OperationInlineStatus />
          </DialogHeader>

          {open && (
            <Tabs defaultValue="appearance" orientation="vertical"
              className="grid min-h-0 flex-1 grid-cols-[4.5rem_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-0 sm:grid-cols-[12rem_minmax(0,1fr)]">
              <div className="settings-panel-nav min-h-0 border-r border-border/35 bg-muted/15 px-1.5 pt-3 sm:px-3">
                <TabsList className="w-full flex-col items-stretch gap-1 bg-transparent p-0">
                  <TabsTrigger value="appearance" className="h-9 w-full flex-none justify-start px-1.5 text-xs sm:px-3 sm:text-sm"><Palette aria-hidden="true" className="hidden sm:block" />外观</TabsTrigger>
                  <TabsTrigger value="layout" className="h-9 w-full flex-none justify-start px-1.5 text-xs sm:px-3 sm:text-sm"><LayoutGrid aria-hidden="true" className="hidden sm:block" />布局</TabsTrigger>
                  <TabsTrigger value="bookmarks" className="h-9 w-full flex-none justify-start px-1.5 text-xs sm:px-3 sm:text-sm"><Bookmark aria-hidden="true" className="hidden sm:block" />收藏夹</TabsTrigger>
                  <TabsTrigger value="search" className="h-9 w-full flex-none justify-start px-1.5 text-xs sm:px-3 sm:text-sm"><Search aria-hidden="true" className="hidden sm:block" />搜索</TabsTrigger>
                  <TabsTrigger value="data" className="h-9 w-full flex-none justify-start px-1.5 text-xs sm:px-3 sm:text-sm"><Database aria-hidden="true" className="hidden sm:block" />数据</TabsTrigger>
                  <TabsTrigger value="about" className="h-9 w-full flex-none justify-start px-1.5 text-xs sm:px-3 sm:text-sm"><Info aria-hidden="true" className="hidden sm:block" />关于</TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="appearance" className={panelClass}>
                <Suspense fallback={<SettingsTabFallback />}><AppearancePanel /></Suspense>
              </TabsContent>
              <TabsContent value="layout" className={panelClass}>
                <Suspense fallback={<SettingsTabFallback />}><LayoutPanel /></Suspense>
              </TabsContent>
              <TabsContent value="bookmarks" className={panelClass}>
                <Suspense fallback={<SettingsTabFallback />}><BookmarkSettingsPanel /></Suspense>
              </TabsContent>
              <TabsContent value="about" className={panelClass}>
                <Suspense fallback={<SettingsTabFallback />}><AboutCard /></Suspense>
              </TabsContent>
              <TabsContent value="search" className={panelClass}>
                <Suspense fallback={<SettingsTabFallback />}><SearchSettingsPanel /></Suspense>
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
