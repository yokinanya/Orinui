import { useEffect, useState } from 'react';
import { CheckIcon, PauseIcon, PlayIcon, RotateCcwIcon, SlidersHorizontalIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { HomeWidget, PomodoroConfig } from '@/domain/home';

export const DEFAULT_POMODORO_CONFIG: PomodoroConfig = { focusMinutes: 25, breakMinutes: 5 };

function formatRemaining(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function PomodoroWidget({ widget, onSave }: {
  readonly widget: HomeWidget;
  readonly onSave: (next: HomeWidget) => Promise<void>;
}) {
  const config = widget.pomodoro ?? DEFAULT_POMODORO_CONFIG;
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [running, setRunning] = useState(false);
  const [remaining, setRemaining] = useState(config.focusMinutes * 60);
  const [configuring, setConfiguring] = useState(false);
  const [focusInput, setFocusInput] = useState(String(config.focusMinutes));
  const [breakInput, setBreakInput] = useState(String(config.breakMinutes));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const totalSeconds = (phase === 'focus' ? config.focusMinutes : config.breakMinutes) * 60;

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const switchPhase = (next: 'focus' | 'break') => {
    setRunning(false);
    setPhase(next);
    setRemaining((next === 'focus' ? config.focusMinutes : config.breakMinutes) * 60);
  };

  const reset = () => {
    setRunning(false);
    setRemaining(totalSeconds);
  };

  const submit = async () => {
    setSaving(true);
    setError(null);
    const focusMinutes = Number.parseInt(focusInput, 10);
    const breakMinutes = Number.parseInt(breakInput, 10);
    try {
      await onSave({ ...widget, pomodoro: { focusMinutes, breakMinutes } });
      setRunning(false);
      setRemaining((phase === 'focus' ? focusMinutes : breakMinutes) * 60);
      setConfiguring(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  if (configuring) {
    return (
      <div className="flex min-h-0 flex-1 flex-col justify-between gap-2">
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
            专注（分）
            <Input aria-label="专注时长" type="number" min={1} max={120} value={focusInput}
              onChange={(event) => setFocusInput(event.target.value)} className="h-8 text-xs tabular-nums" />
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
            休息（分）
            <Input aria-label="休息时长" type="number" min={1} max={60} value={breakInput}
              onChange={(event) => setBreakInput(event.target.value)} className="h-8 text-xs tabular-nums" />
          </label>
        </div>
        {error && <p role="alert" className="text-[11px] text-destructive">{error}</p>}
        <div className="flex justify-end gap-1.5">
          <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs"
            disabled={saving} onClick={() => { setError(null); setConfiguring(false); }}>取消</Button>
          <Button type="button" size="sm" className="h-7 px-2.5 text-xs" disabled={saving} onClick={() => void submit()}>
            <CheckIcon className="size-3.5" />保存
          </Button>
        </div>
      </div>
    );
  }

  const progress = totalSeconds > 0 ? Math.min(100, Math.max(0, ((totalSeconds - remaining) / totalSeconds) * 100)) : 0;
  const finished = remaining === 0;
  const nextPhase = phase === 'focus' ? 'break' : 'focus';

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-between gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button type="button" size="sm" variant={phase === 'focus' ? 'secondary' : 'ghost'}
            className="h-6 rounded-full px-2.5 text-[11px]" onClick={() => switchPhase('focus')}>专注</Button>
          <Button type="button" size="sm" variant={phase === 'break' ? 'secondary' : 'ghost'}
            className="h-6 rounded-full px-2.5 text-[11px]" onClick={() => switchPhase('break')}>休息</Button>
        </div>
        <Button type="button" size="icon-xs" variant="ghost" aria-label="设置番茄钟时长"
          className="text-muted-foreground hover:text-foreground"
          onClick={() => { setFocusInput(String(config.focusMinutes)); setBreakInput(String(config.breakMinutes)); setConfiguring(true); }}>
          <SlidersHorizontalIcon className="size-3.5" />
        </Button>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-3xl font-light tracking-tight text-foreground tabular-nums">{formatRemaining(remaining)}</span>
        <div className="flex items-center gap-1">
          <Button type="button" size="icon-xs" variant={running ? 'secondary' : 'default'}
            aria-label={running ? '暂停计时' : '开始计时'} className="rounded-full"
            onClick={() => { if (remaining === 0) setRemaining(totalSeconds); setRunning((prev) => !prev); }}>
            {running ? <PauseIcon className="size-3.5" /> : <PlayIcon className="size-3.5" />}
          </Button>
          <Button type="button" size="icon-xs" variant="ghost" aria-label="重置计时" className="rounded-full" onClick={reset}>
            <RotateCcwIcon className="size-3.5" />
          </Button>
        </div>
      </div>
      {finished && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-lg bg-primary/10 px-2.5 py-1 text-[11px] text-primary">
          <span>{phase === 'focus' ? '专注完成' : '休息结束'}</span>
          <Button type="button" size="sm" variant="ghost" className="h-5 px-1.5 text-[11px] text-primary hover:text-primary"
            onClick={() => { switchPhase(nextPhase); setRunning(true); }}>
            {phase === 'focus' ? '开始休息' : '开始专注'}
          </Button>
        </div>
      )}
      <div className="h-1 w-full overflow-hidden rounded-full bg-muted/70">
        <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}
