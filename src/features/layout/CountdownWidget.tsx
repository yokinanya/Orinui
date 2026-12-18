import { useState } from 'react';
import { CheckIcon, PencilIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { CountdownConfig, HomeWidget } from '@/domain/home';

function todayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function defaultCountdownConfig(): CountdownConfig {
  const target = new Date();
  target.setDate(target.getDate() + 30);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return { title: '重要日子', targetDate: `${y}-${m}-${d}` };
}

function dayDelta(targetDate: string): number {
  const [ty, tm, td] = targetDate.split('-').map(Number);
  const [ny, nm, nd] = todayIsoLocal().split('-').map(Number);
  const targetUtc = Date.UTC(ty!, tm! - 1, td!);
  const todayUtc = Date.UTC(ny!, nm! - 1, nd!);
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}

export function CountdownWidget({ widget, onSave }: {
  readonly widget: HomeWidget;
  readonly onSave: (next: HomeWidget) => Promise<void>;
}) {
  const config = widget.countdown ?? defaultCountdownConfig();
  const [configuring, setConfiguring] = useState(false);
  const [title, setTitle] = useState(config.title);
  const [targetDate, setTargetDate] = useState(config.targetDate);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const delta = dayDelta(config.targetDate);
  const label = delta > 0 ? '还有' : delta === 0 ? '就是今天' : '已过去';

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave({ ...widget, countdown: { title: title.trim() || '倒数日', targetDate } });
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
        <div className="flex flex-col gap-2">
          <Input aria-label="倒数日名称" value={title} maxLength={80} placeholder="例如：发版日"
            onChange={(event) => setTitle(event.target.value)} className="h-8 text-xs" />
          <Input aria-label="目标日期" type="date" value={targetDate}
            onChange={(event) => setTargetDate(event.target.value)} className="h-8 text-xs tabular-nums" />
          {error && <p role="alert" className="text-[11px] text-destructive">{error}</p>}
        </div>
        <div className="flex justify-end gap-1.5">
          <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs"
            disabled={saving} onClick={() => { setTitle(config.title); setTargetDate(config.targetDate); setError(null); setConfiguring(false); }}>
            取消
          </Button>
          <Button type="button" size="sm" className="h-7 px-2.5 text-xs" disabled={saving} onClick={() => void submit()}>
            <CheckIcon className="size-3.5" />保存
          </Button>
        </div>
      </div>
    );
  }

  const beginEdit = () => {
    setTitle(config.title);
    setTargetDate(config.targetDate);
    setConfiguring(true);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-between gap-1">
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={beginEdit} title={`${config.title || '倒数日'}（点击编辑）`}
          className="min-w-0 truncate text-left text-sm font-medium text-foreground hover:text-primary">
          {config.title || '倒数日'}
        </button>
        <Button type="button" size="icon-xs" variant="ghost" aria-label="编辑倒数日"
          className="shrink-0 text-muted-foreground hover:text-foreground" onClick={beginEdit}>
          <PencilIcon className="size-3.5" />
        </Button>
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-xs text-muted-foreground">{label}</span>
        {delta !== 0 && (
          <>
            <span className="text-3xl font-light tracking-tight text-foreground tabular-nums">{Math.abs(delta)}</span>
            <span className="text-xs text-muted-foreground">天</span>
          </>
        )}
      </div>
      <button type="button" onClick={beginEdit} title="点击修改目标日期"
        className="self-start text-[11px] text-muted-foreground tabular-nums hover:text-foreground">
        {config.targetDate}
      </button>
    </div>
  );
}
