import { useEffect, useState } from 'react';
import { InfoIcon, KeyboardIcon, ShieldCheckIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { getExtensionInfo } from '@/platform/extension';

const SHORTCUT_HINTS = [
  { key: '/', desc: '聚焦主页搜索框' },
  { key: '双击空白处', desc: '进入 / 退出纯赏图模式' },
  { key: 'Esc', desc: '退出纯赏图模式或关闭弹层' },
  { key: '右键空白处', desc: '快速添加内容、切壁纸与开关抽屉' },
] as const;

/**
 * 扩展信息卡片。
 */
export function AboutCard() {
  const info = useExtensionInfo();

  return (
    <Card size="sm" className="rounded-xl">
      <CardHeader>
        <CardTitle>{info.name}</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">版本 {info.version}</CardContent>
    </Card>
  );
}

/**
 * 设置面板左侧栏底部的轻量版本与关于入口。
 *
 * 将原本只有两行字的独立「关于」标签页收拢至此，点击后弹出应用版本、本地隐私原则与常用快捷键速查。
 */
export function AboutSidebarFooter() {
  const info = useExtensionInfo();

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`关于 ${info.name}`}
            className="h-auto w-full justify-start gap-2 rounded-lg px-2 py-2 text-left text-xs text-muted-foreground hover:text-foreground sm:px-3"
          >
            <InfoIcon aria-hidden="true" className="hidden size-3.5 shrink-0 sm:block" />
            <span className="min-w-0 truncate">
              <span className="font-medium text-foreground/85">{info.name}</span>
              <span className="hidden sm:inline"> · {info.version}</span>
            </span>
          </Button>
        }
      />
      <DialogContent className="orin-surface-panel gap-4 rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{info.name}</DialogTitle>
          <DialogDescription>版本 {info.version}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 text-xs text-muted-foreground">
          <div className="flex items-start gap-2 rounded-xl border border-border/50 bg-background/45 p-3">
            <ShieldCheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
            <p className="m-0 leading-relaxed">
              本地优先、无账号、无广告、无追踪。主页渲染仅读取本机数据与素材；同步与图片下载仅在你主动触发时进行。
            </p>
          </div>
          <div className="flex flex-col gap-2 rounded-xl border border-border/50 bg-background/45 p-3">
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <KeyboardIcon aria-hidden="true" className="size-3.5" />
              常用快捷操作
            </div>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {SHORTCUT_HINTS.map((item) => (
                <li key={item.key} className="flex items-center justify-between gap-3">
                  <span>{item.desc}</span>
                  <kbd className="rounded-md border border-border/70 bg-muted/60 px-1.5 py-0.5 font-sans text-[11px] text-foreground">
                    {item.key}
                  </kbd>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** 读取扩展信息；读取失败时显示真实原因，避免整个设置面板崩溃。 */
function useExtensionInfo(): { readonly name: string; readonly version: string } {
  const [state, setState] = useState<{ readonly name: string; readonly version: string } | { readonly error: string } | null>(null);
  useEffect(() => {
    try {
      setState(getExtensionInfo());
    } catch (error) {
      setState({ error: error instanceof Error ? error.message : String(error) });
    }
  }, []);
  if (!state) return { name: 'Orinui', version: '读取中…' };
  return 'error' in state ? { name: 'Orinui', version: state.error } : state;
}
