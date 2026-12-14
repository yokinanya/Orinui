import { useState, type ReactNode } from 'react';
import { Trash2Icon } from 'lucide-react';
import { useData } from '@/app/data-context';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { CalendarWidget } from './CalendarWidget';
import { CountdownWidget } from './CountdownWidget';
import { PomodoroWidget } from './PomodoroWidget';
import { TodoWidget } from './TodoWidget';
import { useWidgetDraft, useUnsavedWarning } from './use-widget-draft';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from '@/components/ui/alert-dialog';
import type { HomeWidget, WidgetKind } from '@/domain/home';
import { notifyError } from '@/lib/notify';

export const WIDGET_LABELS: Record<WidgetKind, string> = {
  note: '便签',
  todo: '待办',
  countdown: '倒数日',
  pomodoro: '番茄钟',
  calendar: '月历',
};

export function Widget({ widget, dragHandle }: {
  readonly widget: HomeWidget;
  readonly dragHandle?: ReactNode;
}) {
  const { saveWidget, deleteWidget } = useData();
  const state = useWidgetDraft(widget, saveWidget);
  const [deleting, setDeleting] = useState(false);
  const [pending, setPending] = useState(false);
  const isDraftWidget = widget.kind === 'note' || widget.kind === 'todo';
  useUnsavedWarning(isDraftWidget && (state.dirty || state.saving || Boolean(state.error)));

  const remove = async () => {
    setPending(true);
    try {
      if (isDraftWidget) await state.draft.flush();
      await deleteWidget(widget.id);
      setDeleting(false);
    } catch (error) {
      notifyError(error);
    } finally {
      setPending(false);
    }
  };

  const label = WIDGET_LABELS[widget.kind];

  return (
    <section
      aria-label={label}
      className="home-widget orin-surface-card group flex min-h-0 flex-col gap-2 rounded-2xl p-3.5 text-card-foreground"
    >
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {dragHandle}
          <span className="text-xs font-medium tracking-wide text-muted-foreground">{label}</span>
        </div>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={`删除${label}`}
          title={`删除${label}`}
          className="text-muted-foreground opacity-60 transition-opacity hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100"
          onPointerDown={isDraftWidget ? state.flush : undefined}
          onClick={() => setDeleting(true)}
        >
          <Trash2Icon className="size-3.5" />
        </Button>
      </header>

      {widget.kind === 'note' ? (
        <Textarea
          aria-label="便签内容"
          placeholder="记下想法…"
          className="min-h-24 flex-1 resize-y border-0 bg-transparent p-0 text-sm leading-relaxed shadow-none focus-visible:ring-0"
          value={state.widget.text}
          onChange={(event) => state.draft.setText(event.target.value)}
          onBlur={state.flush}
        />
      ) : widget.kind === 'todo' ? (
        <TodoWidget widget={state.widget} draft={state.draft} flush={state.flush} />
      ) : widget.kind === 'countdown' ? (
        <CountdownWidget widget={widget} onSave={saveWidget} />
      ) : widget.kind === 'pomodoro' ? (
        <PomodoroWidget widget={widget} onSave={saveWidget} />
      ) : (
        <CalendarWidget widget={widget} onSave={saveWidget} />
      )}

      {isDraftWidget && (
        <div role={state.error ? 'alert' : 'status'} className="min-h-4 text-[11px] text-muted-foreground" aria-live="polite">
          {state.error ? (
            <>
              未保存：{state.error instanceof Error ? state.error.message : String(state.error)}
              <Button variant="ghost" size="sm" className="h-5 px-1.5 text-[11px]" disabled={state.saving} onClick={state.flush}>
                重试
              </Button>
            </>
          ) : state.saving ? '保存中…' : state.dirty ? '未保存' : null}
        </div>
      )}

      <AlertDialog open={deleting} onOpenChange={(open) => { if (!pending) setDeleting(open); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除小组件？</AlertDialogTitle>
            <AlertDialogDescription>此小组件及其中全部内容将被删除，无法撤销；启用同步时也会同步删除。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button variant="outline" disabled={pending} onClick={() => setDeleting(false)}>取消</Button>
            <Button variant="destructive" disabled={pending} onClick={() => void remove()}>确认删除</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
