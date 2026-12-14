import type { Database } from '@/storage/db';
import { readSettings } from '@/storage/settings';
import { EMPTY_HOME, firstHomeSpace, homeKey, placeHome, reconcileHome, validateHome, assertHomeDisjoint,
  type HomeData, type HomePlacement, type HomeWidget } from '@/domain/home';
import { fail } from '@/domain/errors';

export async function reconcileStoredHome(db: Database): Promise<void> {
  const settings = await readSettings(db);
  const home = reconcileHome({ home: settings.home ?? EMPTY_HOME,
    folders: await db.folders.toArray(), shortcuts: await db.shortcuts.toArray() });
  if (JSON.stringify(home) !== JSON.stringify(settings.home)) await db.settings.put({ ...settings, home, id: 'app' });
}
export async function changeHome(db: Database, change: (home: HomeData) => HomeData): Promise<void> {
  await db.transaction('rw', [db.settings, db.folders, db.shortcuts], async () => {
    await reconcileStoredHome(db);
    const settings = await readSettings(db);
    const home = validateHome(change(settings.home ?? EMPTY_HOME));
    assertHomeDisjoint(home.placements);
    await db.settings.put({ ...settings, home, id: 'app' });
  });
}
export async function moveHomeItem(db: Database, placement: HomePlacement): Promise<void> {
  await changeHome(db, (home) => {
    if (!home.placements.some(({ id }) => id === placement.id)) fail('主页条目不存在');
    return { ...home, placements: placeHome(home.placements, placement) };
  });
}
export async function changeWidgetHeight(db: Database, id: string, height: number): Promise<void> {
  await changeHome(db, (home) => {
    const placement = home.placements.find(({ id: itemId }) => itemId === homeKey('widget', id));
    if (!placement) fail('主页小组件不存在');
    return { ...home, placements: placeHome(home.placements, { ...placement, height }) };
  });
}
export async function saveWidget(db: Database, widget: HomeWidget): Promise<void> {
  await changeHome(db, (home) => {
    const existing = home.widgets.some(({ id }) => id === widget.id);
    const widgets = existing ? home.widgets.map((item) => item.id === widget.id ? widget : item) : [...home.widgets, widget];
    const placements = existing ? home.placements : [...home.placements,
      firstHomeSpace(home.placements, { id: homeKey('widget', widget.id), height: 3 })];
    return { placements, widgets };
  });
}
export async function deleteWidget(db: Database, id: string): Promise<void> {
  await changeHome(db, (home) => ({ widgets: home.widgets.filter((item) => item.id !== id),
    placements: home.placements.filter((item) => item.id !== homeKey('widget', id)) }));
}
export async function resetHomePositions(db: Database): Promise<void> {
  await changeHome(db, (home) => {
    const sorted = home.placements.toSorted((a, b) => a.row - b.row || a.column - b.column);
    const placements = sorted.reduce<HomePlacement[]>((placed, item) => [...placed,
      firstHomeSpace(placed, { id: item.id, height: item.height })], []);
    return { ...home, placements };
  });
}

/**
 * 按线性顺序重排主页宫格条目（顶层文件夹与主页网站），同时无损保留既有小组件顺序与高度。
 * 底层仍以双列合法格位持久化，确保与 Dexie 16 / ZIP 13 / sync 15 完全兼容。
 */
export async function reorderHomeTiles(db: Database, orderedTileIds: readonly string[]): Promise<void> {
  await changeHome(db, (home) => {
    const currentTiles = home.placements.filter((item) => !item.id.startsWith('widget:'));
    const currentWidgets = home.placements.filter((item) => item.id.startsWith('widget:'));
    const tileSet = new Set(currentTiles.map((item) => item.id));
    const ordered: string[] = [];
    for (const id of orderedTileIds) {
      if (tileSet.has(id) && !ordered.includes(id)) ordered.push(id);
    }
    for (const item of currentTiles) {
      if (!ordered.includes(item.id)) ordered.push(item.id);
    }
    const nextTiles: HomePlacement[] = ordered.map((id, index) => ({
      id,
      row: Math.floor(index / 2),
      column: index % 2,
      height: 1,
    }));
    const widgetStartRow = Math.ceil(nextTiles.length / 2);
    let nextRow = widgetStartRow;
    const nextWidgets: HomePlacement[] = currentWidgets.map((widget) => {
      const placed: HomePlacement = { id: widget.id, column: 0, row: nextRow, height: widget.height };
      nextRow += widget.height;
      return placed;
    });
    return { ...home, placements: [...nextTiles, ...nextWidgets] };
  });
}

/**
 * 按线性顺序重排抽屉中的小组件，不改动主页网站/文件夹顺序。
 */
export async function reorderHomeWidgets(db: Database, orderedWidgetIds: readonly string[]): Promise<void> {
  await changeHome(db, (home) => {
    const currentTiles = home.placements.filter((item) => !item.id.startsWith('widget:'));
    const currentWidgets = home.placements.filter((item) => item.id.startsWith('widget:'));
    const widgetById = new Map(currentWidgets.map((item) => [item.id, item]));
    const ordered: HomePlacement[] = [];
    for (const rawId of orderedWidgetIds) {
      const key = rawId.startsWith('widget:') ? rawId : homeKey('widget', rawId);
      const found = widgetById.get(key);
      if (found && !ordered.some((item) => item.id === key)) ordered.push(found);
    }
    for (const item of currentWidgets) {
      if (!ordered.some((entry) => entry.id === item.id)) ordered.push(item);
    }
    const baseRow = currentTiles.reduce((max, item) => Math.max(max, item.row + item.height), 0);
    let nextRow = baseRow;
    const nextWidgets: HomePlacement[] = ordered.map((widget) => {
      const placed: HomePlacement = { id: widget.id, column: 0, row: nextRow, height: widget.height };
      nextRow += widget.height;
      return placed;
    });
    return { ...home, placements: [...currentTiles, ...nextWidgets] };
  });
}
