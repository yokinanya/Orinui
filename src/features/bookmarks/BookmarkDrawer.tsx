import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { BookmarkContextValue } from '@/features/bookmarks/bookmark-view';
import { BookmarkRegion } from '@/features/bookmarks/BookmarkRegion';

interface BookmarkDrawerProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly bookmarks: BookmarkContextValue;
}

/**
 * 浏览器只读收藏夹侧边抽屉：平时不占主页版面，点击右下角 Dock 图标随时查阅。
 */
export function BookmarkDrawer({ open, onOpenChange, bookmarks }: BookmarkDrawerProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="orin-surface-panel flex w-[min(32rem,100vw)] flex-col gap-0 p-0 sm:max-w-[32rem]"
        data-bookmark-drawer
      >
        <SheetHeader className="border-b border-border/45 py-4 pr-14 pl-5">
          <SheetTitle className="text-base font-medium">浏览器收藏夹</SheetTitle>
          <SheetDescription className="text-xs">只读浏览本机浏览器书签，也可在主页搜索框直接检索。</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <BookmarkRegion bookmarks={bookmarks} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
