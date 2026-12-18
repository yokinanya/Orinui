import {
  BookmarkIcon,
  CalendarHeartIcon,
  CalendarIcon,
  EyeIcon,
  EyeOffIcon,
  FolderPlusIcon,
  GlobeIcon,
  ImagesIcon,
  LayoutGridIcon,
  ListTodoIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SettingsIcon,
  SquarePenIcon,
  TimerIcon,
} from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';

import { useMotionPlayback } from '@/app/MotionPlayback';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import type { HomeWidget } from '@/domain/home';

const CANVAS_CONTEXT_IGNORE_SELECTOR = [
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '[data-home-item]',
  '[data-home-actions]',
  '[data-widget-drawer]',
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[role="menu"]',
  'form[role="search"]',
].join(', ');

/** 在输入控件、已有卡片/菜单或弹层内右键时不拦截，保留原生复制粘贴与子级右键菜单。 */
export function shouldIgnoreCanvasContextMenu(target: EventTarget | null): boolean {
  if (!target || typeof (target as { closest?: unknown }).closest !== 'function') return false;
  return (target as Element).closest(CANVAS_CONTEXT_IGNORE_SELECTOR) !== null;
}

export interface HomeCanvasContextMenuProps {
  readonly canAddContent: boolean;
  readonly zenMode: boolean;
  readonly widgetsOpen: boolean;
  readonly bookmarksEnabled: boolean;
  readonly bookmarksOpen: boolean;
  readonly canCycleWallpaper: boolean;
  readonly onAddWebsite: () => void;
  readonly onCreateFolder: () => void;
  readonly onAddWidget: (kind: HomeWidget['kind']) => void;
  readonly onToggleWidgets: () => void;
  readonly onToggleBookmarks: () => void;
  readonly onCycleWallpaper: () => void;
  readonly onToggleZenMode: () => void;
  readonly onOpenSettings: () => void;
  readonly children: ReactNode;
}

export function HomeCanvasContextMenu({
  canAddContent,
  zenMode,
  widgetsOpen,
  bookmarksEnabled,
  bookmarksOpen,
  canCycleWallpaper,
  onAddWebsite,
  onCreateFolder,
  onAddWidget,
  onToggleWidgets,
  onToggleBookmarks,
  onCycleWallpaper,
  onToggleZenMode,
  onOpenSettings,
  children,
}: HomeCanvasContextMenuProps) {
  const motion = useMotionPlayback();

  const handleTriggerContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    if (shouldIgnoreCanvasContextMenu(event.target)) {
      (event as MouseEvent<HTMLDivElement> & { preventBaseUIHandler?: () => void }).preventBaseUIHandler?.();
    }
  };

  return (
    <ContextMenu onOpenChange={(next, details) => {
      if (next && shouldIgnoreCanvasContextMenu(details.event?.target ?? null)) details.cancel();
    }}>
      <ContextMenuTrigger onContextMenu={handleTriggerContextMenu} className="select-auto">
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent className="orin-surface-panel w-52">
        {canAddContent && (
          <>
            <ContextMenuGroup>
              <ContextMenuItem onClick={onAddWebsite}><GlobeIcon />添加网站</ContextMenuItem>
              <ContextMenuItem onClick={onCreateFolder}><FolderPlusIcon />新建文件夹</ContextMenuItem>
              <ContextMenuSub>
                <ContextMenuSubTrigger><PlusIcon />添加小组件</ContextMenuSubTrigger>
                <ContextMenuSubContent className="orin-surface-panel w-40">
                  <ContextMenuItem onClick={() => onAddWidget('note')}><SquarePenIcon />便签</ContextMenuItem>
                  <ContextMenuItem onClick={() => onAddWidget('todo')}><ListTodoIcon />待办</ContextMenuItem>
                  <ContextMenuItem onClick={() => onAddWidget('countdown')}><CalendarHeartIcon />倒数日</ContextMenuItem>
                  <ContextMenuItem onClick={() => onAddWidget('pomodoro')}><TimerIcon />番茄钟</ContextMenuItem>
                  <ContextMenuItem onClick={() => onAddWidget('calendar')}><CalendarIcon />迷你月历</ContextMenuItem>
                </ContextMenuSubContent>
              </ContextMenuSub>
            </ContextMenuGroup>
            <ContextMenuSeparator />
          </>
        )}
        <ContextMenuGroup>
          <ContextMenuItem onClick={onToggleWidgets}>
            <LayoutGridIcon />
            {widgetsOpen ? '收起小组件' : '打开小组件'}
          </ContextMenuItem>
          {bookmarksEnabled && (
            <ContextMenuItem onClick={onToggleBookmarks}>
              <BookmarkIcon />
              {bookmarksOpen ? '收起浏览器收藏夹' : '打开浏览器收藏夹'}
            </ContextMenuItem>
          )}
          {canCycleWallpaper && (
            <ContextMenuItem onClick={onCycleWallpaper}>
              <ImagesIcon />
              切换下一张壁纸
            </ContextMenuItem>
          )}
          <ContextMenuItem onClick={onToggleZenMode}>
            {zenMode ? <EyeIcon /> : <EyeOffIcon />}
            {zenMode ? '退出纯赏图模式' : '进入纯赏图模式'}
          </ContextMenuItem>
          {motion.active && (
            <ContextMenuItem onClick={motion.toggle}>
              {motion.requested ? <PauseIcon /> : <PlayIcon />}
              {motion.requested ? '暂停动态壁纸' : '播放动态壁纸'}
            </ContextMenuItem>
          )}
        </ContextMenuGroup>
        <ContextMenuSeparator />
        <ContextMenuGroup>
          <ContextMenuItem onClick={onOpenSettings}><SettingsIcon />设置</ContextMenuItem>
        </ContextMenuGroup>
      </ContextMenuContent>
    </ContextMenu>
  );
}
