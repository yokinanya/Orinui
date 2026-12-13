import { useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { CalendarConfig, HomeWidget } from '@/domain/home';
import { cn } from '@/lib/utils';

export const DEFAULT_CALENDAR_CONFIG: CalendarConfig = { weekStartsOn: 1 };

const WEEKDAY_LABELS_MON = ['一', '二', '三', '四', '五', '六', '日'] as const;
const WEEKDAY_LABELS_SUN = ['日', '一', '二', '三', '四', '五', '六'] as const;

function buildMonthCells(year: number, month: number, weekStartsOn: 0 | 1): readonly (number | null)[] {
  const firstDay = new Date(year, month, 1).getDay();
  const offset = (firstDay - weekStartsOn + 7) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = Array.from({ length: offset }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(day);
  return cells;
}

export function CalendarWidget({ widget, onSave }: {
  readonly widget: HomeWidget;
  readonly onSave: (next: HomeWidget) => Promise<void>;
}) {
  const config = widget.calendar ?? DEFAULT_CALENDAR_CONFIG;
  const now = new Date();
  const [view, setView] = useState(() => ({ year: now.getFullYear(), month: now.getMonth() }));
  const today = { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
  const isCurrentMonth = view.year === today.year && view.month === today.month;

  const shiftMonth = (delta: number) => {
    const next = new Date(view.year, view.month + delta, 1);
    setView({ year: next.getFullYear(), month: next.getMonth() });
  };

  const toggleWeekStart = () => {
    const next: 0 | 1 = config.weekStartsOn === 1 ? 0 : 1;
    void onSave({ ...widget, calendar: { weekStartsOn: next } });
  };

  const labels = config.weekStartsOn === 1 ? WEEKDAY_LABELS_MON : WEEKDAY_LABELS_SUN;
  const cells = buildMonthCells(view.year, view.month, config.weekStartsOn);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden">
      <div className="flex items-center justify-between gap-1">
        <button type="button" onClick={() => setView({ year: today.year, month: today.month })}
          className="text-xs font-medium text-foreground tabular-nums hover:text-primary"
          title="回到本月">
          {view.year} 年 {view.month + 1} 月
        </button>
        <div className="flex items-center gap-0.5">
          <Button type="button" size="sm" variant="ghost" className="h-5 px-1.5 text-[10px] text-muted-foreground"
            onClick={toggleWeekStart} title="切换周一/周日起始">
            {config.weekStartsOn === 1 ? '周一' : '周日'}
          </Button>
          <Button type="button" size="icon-xs" variant="ghost" aria-label="上个月" onClick={() => shiftMonth(-1)}>
            <ChevronLeftIcon className="size-3.5" />
          </Button>
          <Button type="button" size="icon-xs" variant="ghost" aria-label="下个月" onClick={() => shiftMonth(1)}>
            <ChevronRightIcon className="size-3.5" />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-y-0.5 text-center text-[10px] text-muted-foreground">
        {labels.map((label) => <span key={label} className="py-0.5">{label}</span>)}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-7 place-items-center gap-y-0.5 text-[11px] tabular-nums">
        {cells.map((day, index) => {
          const isToday = isCurrentMonth && day === today.day;
          return (
            <span key={index} className={cn(
              'grid size-6 place-items-center rounded-full leading-none',
              day === null && 'opacity-0',
              isToday ? 'bg-primary font-semibold text-primary-foreground' : 'text-foreground/85',
            )}>
              {day ?? ''}
            </span>
          );
        })}
      </div>
    </div>
  );
}
