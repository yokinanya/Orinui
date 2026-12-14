import { FolderIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * 宫格中的文件夹格子。
 *
 * 视觉规格与网站格子保持一致：图标方框在上、名称在下，点击打开文件夹弹层，常态即可拖拽排序。
 */
export function FolderTile({ folderId, name, editing = false, variant = 'icon', onClick }: {
  readonly folderId: string;
  readonly name: string;
  readonly editing?: boolean;
  readonly variant?: 'row' | 'icon';
  readonly onClick: () => void;
}) {
  const isIcon = variant === 'icon';
  const className = cn(
    'home-readable-focus group flex w-full rounded-2xl transition-all duration-180 outline-none select-none',
    isIcon ? 'h-24 flex-col items-center justify-center gap-2 px-2 py-2 text-center' : 'h-20 flex-row items-center gap-3 p-2 text-left',
    editing ? 'orin-surface-control/50 ring-1 ring-glass-border/70' : 'hover:bg-[var(--surface-card-hover)]',
  );
  return (
    <button
      data-folder-tile
      data-folder-id={folderId}
      draggable={false}
      type="button"
      onClick={onClick}
      title={name}
      className={className}
    >
      <span
        aria-hidden="true"
        className="orin-surface-control home-readable-surface flex size-12 shrink-0 items-center justify-center rounded-2xl font-medium text-glass-foreground transition-transform duration-180 group-hover:scale-[1.05]"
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
