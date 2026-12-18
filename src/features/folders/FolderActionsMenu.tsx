import { openContextMenuFromKeyboard } from '@/features/folders/menu-keyboard';
import { FolderOpenIcon, MoreHorizontalIcon, PencilIcon, Trash2Icon } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from '@/components/ui/context-menu';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { Folder } from '@/domain/folder';
import { cn } from '@/lib/utils';

interface FolderMenuProps {
  readonly folder: Folder;
  readonly onOpen: (folderId: string) => void;
  readonly onRename: (folder: Folder) => void;
  readonly onDelete: (folder: Folder) => void;
}

function FolderMenuItems({ folder, onOpen, onRename, onDelete }: FolderMenuProps) {
  return (
    <>
      <ContextMenuItem onClick={() => onOpen(folder.id)}><FolderOpenIcon />打开文件夹</ContextMenuItem>
      <ContextMenuItem onClick={() => onRename(folder)}><PencilIcon />重命名</ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem variant="destructive" onClick={() => onDelete(folder)}><Trash2Icon />删除文件夹</ContextMenuItem>
    </>
  );
}

/**
 * 文件夹操作菜单。
 *
 * 自有文件夹可任意嵌套，但不可移动、不可改父、不可重排：这里只保留打开、重命名与删除。
 * 删除只提升直接子项，深层子树和网站标识都保留，由删除确认说明范围。
 */
export function FolderContextMenu({ folder, onOpen, onRename, onDelete, children }: FolderMenuProps & {
  readonly children: ReactNode;
}) {
  return (
    <ContextMenu>
      <ContextMenuTrigger className="block w-full" onKeyDown={openContextMenuFromKeyboard}>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        <FolderMenuItems folder={folder} onOpen={onOpen} onRename={onRename} onDelete={onDelete} />
      </ContextMenuContent>
    </ContextMenu>
  );
}

/** 顶层文件夹悬停/键盘快捷操作按钮，与网站格子的操作入口保持一致。 */
export function FolderActionsButton({ folder, onOpen, onRename, onDelete, className }: FolderMenuProps & {
  readonly className?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={cn(className, 'home-readable-control home-readable-focus')}
            aria-label={`${folder.name} 的操作`}
          />
        }
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <FolderMenuItems folder={folder} onOpen={onOpen} onRename={onRename} onDelete={onDelete} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
