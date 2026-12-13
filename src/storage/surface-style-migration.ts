import type { Transaction } from 'dexie';

import { DEFAULT_SURFACE_STYLE, validateAppearance } from '@/domain/appearance';
import { validateSettings } from '@/domain/settings';
import type { SettingsRow } from '@/storage/db';
import type { SyncEntityRecordRow, SyncRecordRow, SyncStateRow } from '@/storage/sync/types';

function withDefaultSurfaceStyle(appearance: unknown): Record<string, unknown> {
  if (typeof appearance !== 'object' || appearance === null || Array.isArray(appearance)) return {};
  const record = appearance as Record<string, unknown>;
  return Object.hasOwn(record, 'surfaceStyle') ? record : { ...record, surfaceStyle: DEFAULT_SURFACE_STYLE };
}

/**
 * Dexie 16：为外观设置补齐表面材质字段 `surfaceStyle: 'glass'`。
 *
 * 升级在单一读写事务中执行：临时暂停同步捕获，保留同步身份、逻辑时钟与不可导出密钥，
 * 失败整笔回滚，绝不清空本地数据。
 */
export async function migrateSurfaceStyle(transaction: Transaction): Promise<void> {
  const stateTable = transaction.table('sync_state');
  const settingsTable = transaction.table('settings');
  const recordsTable = transaction.table('sync_records');
  const state = (await stateTable.get('app')) as SyncStateRow | undefined;
  const settings = (await settingsTable.get('app')) as SettingsRow | undefined;
  if (state) await stateTable.put({ ...state, suspended: true });
  if (settings) {
    const upgraded = validateSettings({
      ...settings,
      appearance: withDefaultSurfaceStyle(settings.appearance),
    });
    await settingsTable.put({ id: 'app', ...upgraded });
  }
  const settingsRecord = (await recordsTable.get('settings:app')) as SyncRecordRow | undefined;
  if (settingsRecord?.kind === 'settings') {
    const entity = settingsRecord as Extract<SyncEntityRecordRow, { kind: 'settings' }>;
    const appearanceValue = validateAppearance(withDefaultSurfaceStyle(entity.value.appearance.value));
    await recordsTable.put({
      ...entity,
      value: {
        ...entity.value,
        appearance: { ...entity.value.appearance, value: appearanceValue },
      },
    });
  }
  if (state) await stateTable.put(state);
}
