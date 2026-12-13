import { FolderIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * 网格中的文件夹格子。
 *
 * 视觉规格与网站格子一致：图标方框在上、名称在下，点击打开文件夹弹层。
 * 文件夹不可拖动或重排，这里始终是普通按钮；`data-folder-id` 供层级导航返回时恢复焦点。
 */
export function FolderTile({ folderId, name, editing, variant = 'row', onClick }: {
  readonly folderId: string;
  readonly name: string;
  readonly editing: boolean;
  readonly variant?: 'row' | 'icon';
  readonly onClick: () => void;
}) {
  const isIcon = variant === 'icon';
  const className = cn(
    'home-readable-focus group flex h-20 w-full rounded-2xl transition-all duration-180 outline-none',
    isIcon ? 'flex-col items-center justify-center gap-1.5 px-2 py-1 text-center' : 'flex-row items-center gap-3 p-2 text-left',
    editing ? 'orin-surface-control/50 ring-1 ring-glass-border/70' : 'hover:bg-[var(--surface-card-hover)]',
  );
  return (
    <button data-folder-tile data-folder-id={folderId} type="button" onClick={onClick} title={name} className={className}>
      <span
        aria-hidden="true"
        className="orin-surface-control home-readable-surface flex size-12 shrink-0 items-center justify-center rounded-2xl font-medium text-glass-foreground transition-transform duration-180 group-hover:scale-[1.03]"
      >
        <FolderIcon className="size-5" />
      </span>
      <span className={cn(
        'home-readable-chip home-readable-muted block min-w-0 truncate text-glass-foreground-muted transition-colors group-hover:text-glass-foreground',
        isIcon ? 'w-full text-xs font-medium' : 'flex-1 text-[15px] font-medium',
      )}>
        {name}
      </span>
    </button>
  );
}
