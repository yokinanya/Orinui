import { useMemo } from 'react';
import {
  CalendarHeartIcon,
  CalendarIcon,
  ListTodoIcon,
  SquarePenIcon,
  TimerIcon,
} from 'lucide-react';

import { useData } from '@/app/data-context';
import { EMPTY_HOME, homeKey, reconcileHome, type HomeWidget } from '@/domain/home';
import { DEFAULT_POMODORO_CONFIG } from '@/features/layout/PomodoroWidget';

const MAX_GLANCE_ITEMS = 4;

function todayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function countdownDelta(targetDate: string): number {
  const [ty, tm, td] = targetDate.split('-').map(Number);
  const [ny, nm, nd] = todayIsoLocal().split('-').map(Number);
  const targetUtc = Date.UTC(ty!, tm! - 1, td!);
  const todayUtc = Date.UTC(ny!, nm! - 1, nd!);
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}

function truncateText(text: string, maxLength: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength)}…`;
}

function widgetSummary(widget: HomeWidget): { readonly label: string; readonly Icon: typeof SquarePenIcon } {
  switch (widget.kind) {
    case 'countdown': {
      const title = truncateText(widget.countdown?.title || '倒数日', 10);
      const targetDate = widget.countdown?.targetDate;
      if (!targetDate) return { label: title, Icon: CalendarHeartIcon };
      const delta = countdownDelta(targetDate);
      const suffix = delta > 0 ? `还有 ${delta} 天` : delta === 0 ? '就是今天' : `已过 ${Math.abs(delta)} 天`;
      return { label: `${title} · ${suffix}`, Icon: CalendarHeartIcon };
    }
    case 'todo': {
      const remaining = widget.items.filter((item) => !item.completed).length;
      const total = widget.items.length;
      const label = total === 0 ? '待办' : remaining > 0 ? `待办 · ${remaining} 项未完成` : '待办 · 已全部完成';
      return { label, Icon: ListTodoIcon };
    }
    case 'note': {
      const firstLine = widget.text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find((line) => line.length > 0);
      return {
        label: firstLine ? truncateText(firstLine, 14) : '便签',
        Icon: SquarePenIcon,
      };
    }
    case 'pomodoro': {
      const mins = widget.pomodoro?.focusMinutes ?? DEFAULT_POMODORO_CONFIG.focusMinutes;
      return { label: `番茄钟 · ${mins}m`, Icon: TimerIcon };
    }
    case 'calendar': {
      const now = new Date();
      return { label: `${now.getMonth() + 1}月${now.getDate()}日`, Icon: CalendarIcon };
    }
  }
}

/**
 * 主页小组件极简摘要胶囊条（Glance Bar）。
 *
 * 当用户添加了小组件且抽屉未钉选常驻时，以极轻量毛玻璃胶囊呈现核心信息（倒数日天数、未完成待办数、便签首行等），
 * 点击任意胶囊即可呼出完整小组件抽屉；纯赏图模式下随主舞台一并淡出。
 */
export function WidgetGlanceBar({ hidden = false, onOpenWidgets }: {
  readonly hidden?: boolean;
  readonly onOpenWidgets: () => void;
}) {
  const { settings, folders, shortcuts } = useData();
  const orderedWidgets = useMemo(() => {
    const home = reconcileHome({ home: settings.home ?? EMPTY_HOME, folders, shortcuts });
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
  }, [settings.home, folders, shortcuts]);

  if (hidden || orderedWidgets.length === 0) return null;

  const visible = orderedWidgets.slice(0, MAX_GLANCE_ITEMS);
  const overflow = orderedWidgets.length - visible.length;

  return (
    <div
      data-widget-glance-bar
      className="flex flex-wrap items-center justify-center gap-2"
      aria-label="小组件摘要"
    >
      {visible.map((widget) => {
        const { label, Icon } = widgetSummary(widget);
        return (
          <button
            key={widget.id}
            type="button"
            onClick={onOpenWidgets}
            className="orin-surface-control home-readable-surface home-readable-focus inline-flex max-w-56 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-glass-foreground/90 transition-all duration-180 hover:scale-[1.02] hover:text-glass-foreground"
          >
            <Icon aria-hidden="true" className="size-3.5 shrink-0 opacity-75" />
            <span className="truncate">{label}</span>
          </button>
        );
      })}
      {overflow > 0 && (
        <button
          type="button"
          onClick={onOpenWidgets}
          aria-label={`查看全部 ${orderedWidgets.length} 个小组件`}
          className="orin-surface-control home-readable-surface home-readable-focus inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium text-glass-foreground/80 transition-all duration-180 hover:scale-[1.02] hover:text-glass-foreground"
        >
          +{overflow}
        </button>
      )}
    </div>
  );
}
