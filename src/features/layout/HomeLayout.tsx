import type { ReactNode, RefObject } from 'react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { LayoutConfig } from '@/domain/layout';
import type { SearchPreferences } from '@/domain/settings';
import { Clock } from '@/features/clock/Clock';
import { SearchField } from '@/features/search/SearchField';
import { ShortcutsRegion } from '@/features/shortcuts/ShortcutsRegion';
import { PAGE_WIDTH_CLASSES, REGION_SPACING_CLASSES, SEARCH_WIDTH_CLASSES } from '@/features/layout/layout-classes';
import { WidgetGlanceBar } from '@/features/layout/WidgetGlanceBar';
import { cn } from '@/lib/utils';

const HOME_STAGE_SLOTS = ['clock', 'search', 'shortcuts'] as const;
type HomeStageSlot = (typeof HOME_STAGE_SLOTS)[number];

export interface HomeLayoutRenderInput {
  readonly layout: LayoutConfig;
  readonly searchInputRef: RefObject<HTMLInputElement | null>;
  readonly searchWidth: SearchPreferences['width'];
  readonly openFolder: (folderId: string) => void;
  readonly messages: ReactNode;
  readonly restoreContent: () => void;
  readonly pendingHomeItem: string | null;
  readonly widgetsPinned: boolean;
  readonly onOpenWidgets: () => void;
}

function AllHiddenMessage({ visible, restoreContent }: {
  readonly visible: readonly HomeStageSlot[];
  readonly restoreContent: () => void;
}) {
  if (visible.length > 0) return null;
  return (
    <Alert className="orin-surface-card max-w-md">
      <AlertTitle>主页内容已隐藏</AlertTitle>
      <AlertDescription>恢复默认布局以显示时钟、搜索和网站宫格。</AlertDescription>
      <Button type="button" className="mt-3" onClick={restoreContent}>恢复主页内容</Button>
    </Alert>
  );
}

/**
 * 唯一居中主舞台：固定按「时钟 → 搜索 → 网站/文件夹宫格」渲染，支持独立显隐。
 *
 * 小组件与浏览器收藏夹已解耦至右侧抽屉，不占用主舞台版面，为壁纸与未来 Live2D 留出充足空间。
 */
export function renderHomeLayout(input: HomeLayoutRenderInput) {
  const visible = HOME_STAGE_SLOTS.filter((slot) => !input.layout.hidden.includes(slot));
  const spacing = REGION_SPACING_CLASSES[input.layout.regionSpacing];
  const widthClass = PAGE_WIDTH_CLASSES[input.layout.pageWidth];

  const showClock = visible.includes('clock');

  return (
    <div
      data-layout-container
      className={cn('home-stage motion-home-enter flex w-full flex-col items-center', spacing, widthClass)}
    >
      {input.messages}
      <AllHiddenMessage visible={visible} restoreContent={input.restoreContent} />
      {!showClock && (
        <WidgetGlanceBar hidden={input.widgetsPinned} onOpenWidgets={input.onOpenWidgets} />
      )}
      {visible.map((slot) => {
        if (slot === 'clock') {
          return (
            <div key={slot} data-layout-region={slot} className="flex w-full flex-col items-center gap-3.5">
              <Clock alignment="center" />
              <WidgetGlanceBar hidden={input.widgetsPinned} onOpenWidgets={input.onOpenWidgets} />
            </div>
          );
        }
        if (slot === 'search') {
          return (
            <div key={slot} data-layout-region={slot} className="w-full">
              <div className={cn('mx-auto w-full', SEARCH_WIDTH_CLASSES[input.searchWidth])}>
                <SearchField inputRef={input.searchInputRef} openFolder={input.openFolder} />
              </div>
            </div>
          );
        }
        return (
          <div key={slot} data-layout-region={slot} className="w-full">
            <ShortcutsRegion
              columns={input.layout.columns}
              onOpenFolder={input.openFolder}
              pendingHomeItem={input.pendingHomeItem}
            />
          </div>
        );
      })}
    </div>
  );
}
