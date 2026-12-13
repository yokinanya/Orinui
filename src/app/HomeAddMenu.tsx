import { CalendarHeartIcon, CalendarIcon, FolderPlusIcon, GlobeIcon, ListTodoIcon, PlusIcon, SquarePenIcon, TimerIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { HomeWidget } from '@/domain/home';

export function HomeAddMenu({ onWebsite, onFolder, onWidget }: {
  readonly onWebsite: () => void;
  readonly onFolder: () => void;
  readonly onWidget: (kind: HomeWidget['kind']) => void;
}) {
  return <DropdownMenu>
    <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" aria-label="添加"
      title="添加" className="home-readable-control home-readable-focus rounded-full" />}><PlusIcon /></DropdownMenuTrigger>
    <DropdownMenuContent align="end" side="top" className="w-44">
      <DropdownMenuGroup>
        <DropdownMenuItem onClick={onWebsite}><GlobeIcon />添加网站</DropdownMenuItem>
        <DropdownMenuItem onClick={onFolder}><FolderPlusIcon />新建文件夹</DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem onClick={() => onWidget('note')}><SquarePenIcon />添加便签</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onWidget('todo')}><ListTodoIcon />添加待办</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onWidget('countdown')}><CalendarHeartIcon />添加倒数日</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onWidget('pomodoro')}><TimerIcon />添加番茄钟</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onWidget('calendar')}><CalendarIcon />添加月历</DropdownMenuItem>
      </DropdownMenuGroup>
    </DropdownMenuContent>
  </DropdownMenu>;
}
