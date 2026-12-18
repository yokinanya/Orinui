import { useMemo } from 'react';
import {
  closestCenter,
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Modifier,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  CalendarHeartIcon,
  CalendarIcon,
  GripVerticalIcon,
  ListTodoIcon,
  PinIcon,
  PinOffIcon,
  PlusIcon,
  SquarePenIcon,
  TimerIcon,
  XIcon,
} from 'lucide-react';

import { useData } from '@/app/data-context';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { EMPTY_HOME, homeKey, reconcileHome, type HomeWidget, type WidgetKind } from '@/domain/home';
import { Widget } from '@/features/layout/Widget';
import { notifyError } from '@/lib/notify';
import { cn } from '@/lib/utils';

const DRAG_DISTANCE = 6;
const restrictToVerticalAxis: Modifier = ({ transform }) => ({ ...transform, x: 0 });

const WIDGET_MENU_ITEMS: readonly { readonly kind: WidgetKind; readonly label: string; readonly Icon: typeof SquarePenIcon }[] = [
  { kind: 'note', label: '便签', Icon: SquarePenIcon },
  { kind: 'todo', label: '待办', Icon: ListTodoIcon },
  { kind: 'countdown', label: '倒数日', Icon: CalendarHeartIcon },
  { kind: 'pomodoro', label: '番茄钟', Icon: TimerIcon },
  { kind: 'calendar', label: '月历', Icon: CalendarIcon },
];

interface WidgetDrawerProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly pinned: boolean;
  readonly onPinnedChange: (pinned: boolean) => void;
  readonly zenMode: boolean;
  readonly onAddWidget: (kind: WidgetKind) => void;
}

function AddWidgetDropdown({ onAddWidget }: { readonly onAddWidget: (kind: WidgetKind) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button type="button" variant="secondary" size="sm" className="shrink-0 gap-1 rounded-full">
            <PlusIcon className="size-3.5" />
            添加
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-36">
        {WIDGET_MENU_ITEMS.map(({ kind, label, Icon }) => (
          <DropdownMenuItem key={kind} onClick={() => onAddWidget(kind)}>
            <Icon />
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * 小组件侧边抽屉（支持一键钉选为右侧常驻浮栏）。
 *
 * - 未钉选：以模态抽屉按需呼出，平时把空间留给壁纸与 Live2D；
 * - 已钉选：以无遮罩半透明浮栏常驻右侧，不影响主页点击；纯赏图模式下自动淡出隐藏。
 */
export function WidgetDrawer({
  open,
  onOpenChange,
  pinned,
  onPinnedChange,
  zenMode,
  onAddWidget,
}: WidgetDrawerProps) {
  const { settings, folders, shortcuts, reorderHomeWidgets } = useData();
  const home = useMemo(
    () => reconcileHome({ home: settings.home ?? EMPTY_HOME, folders, shortcuts }),
    [settings.home, folders, shortcuts],
  );

  const orderedWidgets = useMemo(() => {
    const widgetMap = new Map(home.widgets.map((w) => [homeKey('widget', w.id), w]));
    const result: HomeWidget[] = [];
    for (const placement of home.placements) {
      if (!placement.id.startsWith('widget:')) continue;
      const widget = widgetMap.get(placement.id);
      if (widget) result.push(widget);
    }
    for (const widget of home.widgets) {
      if (!result.some((item) => item.id === widget.id)) result.push(widget);
    }
    return result;
  }, [home.placements, home.widgets]);

  const widgetIds = useMemo(() => orderedWidgets.map((w) => w.id), [orderedWidgets]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: DRAG_DISTANCE } }));

  const handleDragEnd = (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id) return;
    const from = widgetIds.indexOf(String(event.active.id));
    const to = widgetIds.indexOf(String(event.over.id));
    if (from < 0 || to < 0) return;
    void reorderHomeWidgets(arrayMove(widgetIds, from, to)).catch(notifyError);
  };

  const listBody = (
    <div className="settings-panel-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4">
      {orderedWidgets.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border/60 px-4 py-8 text-center">
          <p className="m-0 text-sm text-muted-foreground">还没有添加小组件</p>
          <div className="flex flex-wrap justify-center gap-2">
            {WIDGET_MENU_ITEMS.map(({ kind, label, Icon }) => (
              <Button
                key={kind}
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 rounded-full"
                onClick={() => onAddWidget(kind)}
              >
                <Icon className="size-3.5" />
                {label}
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[restrictToVerticalAxis]}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={widgetIds} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col gap-3">
              {orderedWidgets.map((widget) => (
                <SortableWidgetItem key={widget.id} widget={widget} />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );

  if (pinned) {
    return (
      <aside
        aria-label="小组件常驻栏"
        data-widget-drawer
        data-widget-pinned="true"
        className={cn(
          'orin-surface-panel fixed top-4 right-4 bottom-20 z-30 flex w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border transition-all duration-200 md:top-6 md:right-6 md:bottom-22',
          zenMode && 'pointer-events-none translate-x-4 opacity-0',
        )}
      >
        <header className="flex items-center justify-between gap-2 border-b border-border/45 px-4 py-3.5">
          <div className="min-w-0">
            <h2 className="m-0 text-sm font-medium tracking-tight">小组件</h2>
          </div>
          <div className="flex items-center gap-1">
            <AddWidgetDropdown onAddWidget={onAddWidget} />
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="取消钉选小组件"
                    aria-pressed
                    className="rounded-full text-primary"
                    onClick={() => {
                      onPinnedChange(false);
                      onOpenChange(true);
                    }}
                  >
                    <PinOffIcon className="size-3.5" />
                  </Button>
                }
              />
              <TooltipContent side="bottom">取消钉选</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="收起小组件"
                    className="rounded-full text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      onPinnedChange(false);
                      onOpenChange(false);
                    }}
                  >
                    <XIcon className="size-3.5" />
                  </Button>
                }
              />
              <TooltipContent side="bottom">收起</TooltipContent>
            </Tooltip>
          </div>
        </header>
        {listBody}
      </aside>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="orin-surface-panel flex w-[min(26rem,100vw)] flex-col gap-0 p-0 sm:max-w-[26rem]"
        data-widget-drawer
      >
        <SheetHeader className="flex-row items-center justify-between gap-2 border-b border-border/45 py-4 pr-14 pl-5">
          <div className="min-w-0">
            <SheetTitle className="text-base font-medium">小组件</SheetTitle>
            <SheetDescription className="text-xs">纯本地离线运行，可钉选常驻右侧。</SheetDescription>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="钉选小组件到右侧"
                    aria-pressed={false}
                    className="rounded-full text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      onPinnedChange(true);
                      onOpenChange(false);
                    }}
                  >
                    <PinIcon className="size-3.5" />
                  </Button>
                }
              />
              <TooltipContent side="bottom">钉选常驻右侧</TooltipContent>
            </Tooltip>
            <AddWidgetDropdown onAddWidget={onAddWidget} />
          </div>
        </SheetHeader>

        {listBody}
      </SheetContent>
    </Sheet>
  );
}

function SortableWidgetItem({ widget }: { readonly widget: HomeWidget }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: widget.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-widget-item={widget.id}
      className={cn('min-w-0', isDragging && 'z-20 opacity-70')}
    >
      <Widget
        widget={widget}
        dragHandle={
          <button
            ref={setActivatorNodeRef}
            type="button"
            aria-label="拖动排序小组件"
            title="拖动排序"
            className="cursor-grab touch-none rounded p-0.5 text-muted-foreground/60 hover:text-foreground active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVerticalIcon className="size-3.5" />
          </button>
        }
      />
    </div>
  );
}
