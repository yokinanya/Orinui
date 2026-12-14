import { shortcutDisplayName, type Shortcut } from '@/domain/shortcut';
import type { OpenTarget } from '@/domain/settings';
import { cn } from '@/lib/utils';
import { ShortcutIcon } from '@/features/shortcuts/ShortcutIcon';
import { iconFrameStyle } from '@/features/shortcuts/icon-size-style';

interface ShortcutTileProps {
  shortcut: Shortcut;
  editing?: boolean;
  showName?: boolean;
  openTarget?: OpenTarget;
  variant?: 'row' | 'icon';
}

/**
 * 单个网站快捷方式。
 *
 * 使用原生链接元素，同时关闭浏览器原生拖拽（draggable=false）以避免拦截宫格排序拖拽。
 */
export function ShortcutTile({ shortcut, editing = false, openTarget = 'current-tab', variant = 'icon' }: ShortcutTileProps) {
  const isIcon = variant === 'icon';
  const className = cn(
    'home-readable-focus group flex w-full rounded-2xl transition-all duration-180 outline-none select-none',
    isIcon ? 'h-24 flex-col items-center justify-center gap-2 px-2 py-2 text-center' : 'h-20 flex-row items-center gap-3 p-2 text-left',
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
        className="orin-surface-control home-readable-surface flex shrink-0 items-center justify-center rounded-2xl font-medium text-glass-foreground transition-transform duration-180 group-hover:scale-[1.05]"
      >
        <ShortcutIcon shortcut={shortcut} />
      </span>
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
    <a
      href={shortcut.url}
      draggable={false}
      className={className}
      title={name}
      target={openTarget === 'new-tab' ? '_blank' : undefined}
      rel={openTarget === 'new-tab' ? 'noopener noreferrer' : undefined}
    >
      {content}
    </a>
  );
}
