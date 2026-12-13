import { shortcutDisplayName, type Shortcut } from '@/domain/shortcut';
import type { OpenTarget } from '@/domain/settings';
import { cn } from '@/lib/utils';
import { ShortcutIcon } from '@/features/shortcuts/ShortcutIcon';
import { iconFrameStyle } from '@/features/shortcuts/icon-size-style';

interface ShortcutTileProps {
  shortcut: Shortcut;
  /** 编辑模式下不再导航，格子改为可拖动条目 */
  editing?: boolean;
  showName?: boolean;
  openTarget?: OpenTarget;
  /** 列表单格（侧列留白/看板）或居中图标矩阵（居中沉浸/经典宫格） */
  variant?: 'row' | 'icon';
}

/**
 * 单个网站快捷方式。
 *
 * 非编辑模式使用链接元素而不是脚本导航，键盘与辅助技术可直接识别。
 * 图片图标仅加载本地 Blob，不请求远程网站。
 */
export function ShortcutTile({ shortcut, editing = false, openTarget = 'current-tab', variant = 'row' }: ShortcutTileProps) {
  const isIcon = variant === 'icon';
  const className = cn(
    'home-readable-focus group flex h-20 w-full rounded-2xl transition-all duration-180 outline-none',
    isIcon ? 'flex-col items-center justify-center gap-1.5 px-2 py-1 text-center' : 'flex-row items-center gap-3 p-2 text-left',
    editing
      ? 'orin-surface-control/50 ring-1 ring-glass-border/70'
      : 'hover:bg-[var(--surface-card-hover)]',
  );

  const name = shortcutDisplayName(shortcut);
  const content = (
    <>
      <span
        aria-hidden="true"
        style={iconFrameStyle()}
        className="orin-surface-control home-readable-surface flex shrink-0 items-center justify-center rounded-2xl font-medium text-glass-foreground transition-transform duration-180 group-hover:scale-[1.03]"
      >
        <ShortcutIcon shortcut={shortcut} />
      </span>
      {/* 名称容器必须是零宽基准，长名称才会在格子宽度内省略，而不会把网格列撑宽。 */}
      <span className={cn(
        'home-readable-chip home-readable-muted block min-w-0 truncate text-glass-foreground-muted transition-colors group-hover:text-glass-foreground',
        isIcon ? 'w-full text-xs font-medium' : 'flex-1 text-[15px] font-medium',
      )}>
        {name}
      </span>
    </>
  );

  if (editing) {
    return <div className={className}>{content}</div>;
  }

  return (
    <a href={shortcut.url} className={className} title={name}
      target={openTarget === 'new-tab' ? '_blank' : undefined}
      rel={openTarget === 'new-tab' ? 'noopener noreferrer' : undefined}>
      {content}
    </a>
  );
}
