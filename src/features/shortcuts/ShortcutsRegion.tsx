import { useState } from 'react';

import type { Folder } from '@/domain/folder';
import type { LayoutConfig } from '@/domain/layout';
import type { Shortcut } from '@/domain/shortcut';
import { DeleteFolderDialog } from '@/features/folders/DeleteFolderDialog';
import { RenameFolderDialog } from '@/features/folders/FolderDialogs';
import { ShortcutFormDialog } from '@/features/shortcuts/ShortcutFormDialog';
import { HomeGrid } from '@/features/layout/HomeGrid';

/**
 * 快捷方式与文件夹宫格区域。
 *
 * 常态下即可直接拖拽排序或将网站拖入文件夹；点击文件夹进入弹层，右键或悬停菜单进行管理。
 */
interface ShortcutsRegionProps {
  readonly columns: LayoutConfig['columns'];
  readonly onOpenFolder: (folderId: string) => void;
  readonly pendingHomeItem: string | null;
}

type FolderAction = { readonly kind: 'rename' | 'delete'; readonly folder: Folder } | null;

export function ShortcutsRegion({ columns, onOpenFolder, pendingHomeItem }: ShortcutsRegionProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [target, setTarget] = useState<Shortcut | null>(null);
  const [action, setAction] = useState<FolderAction>(null);

  const openCreate = () => {
    setTarget(null);
    setDialogOpen(true);
  };

  const openEdit = (shortcut: Shortcut) => {
    setTarget(shortcut);
    setDialogOpen(true);
  };

  const closeAction = () => setAction(null);

  return (
    <section aria-label="快捷方式" data-layout-alignment="center" className="flex w-full min-w-0 flex-col items-center gap-6">
      <HomeGrid
        columns={columns}
        onAdd={openCreate}
        onEdit={openEdit}
        onOpenFolder={onOpenFolder}
        pendingHomeItem={pendingHomeItem}
        onRenameFolder={(folder) => setAction({ kind: 'rename', folder })}
        onDeleteFolder={(folder) => setAction({ kind: 'delete', folder })}
      />
      <ShortcutFormDialog open={dialogOpen} onOpenChange={setDialogOpen} folderId={null} shortcut={target ?? undefined} />
      {action && action.kind === 'rename'
        && <RenameFolderDialog folder={action.folder} open onOpenChange={(next) => { if (!next) closeAction(); }} />}
      {action && action.kind === 'delete'
        && <DeleteFolderDialog folder={action.folder} open onOpenChange={(next) => { if (!next) closeAction(); }} />}
    </section>
  );
}
