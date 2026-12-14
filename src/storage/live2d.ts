import Dexie, { type EntityTable } from 'dexie';

import {
  DEFAULT_LIVE2D_PREFERENCES,
  normalizeLive2DModelName,
  validateLive2DPreferences,
  type Live2DModelMeta,
  type Live2DPreferences,
} from '@/domain/live2d';
import { newId } from '@/domain/id';
import type { ParsedLive2DPackage, StoredLive2DFile } from '@/platform/live2d-zip';

export interface StoredLive2DModel extends Live2DModelMeta {
  readonly files: readonly StoredLive2DFile[];
}

interface Live2DPreferenceRow extends Live2DPreferences {
  readonly id: 'app';
}

export class Live2DDatabase extends Dexie {
  models!: EntityTable<StoredLive2DModel, 'id'>;
  preferences!: EntityTable<Live2DPreferenceRow, 'id'>;

  constructor(name = 'orinui-live2d-local') {
    super(name);
    this.version(1).stores({
      models: 'id, createdAt',
      preferences: 'id',
    });
  }
}

export function createLive2DDatabase(name?: string): Live2DDatabase {
  return new Live2DDatabase(name);
}

/** 仅限本机存储的独立 Live2D 数据库，不参与主库 ZIP 备份或 WebDAV/S3 云端同步。 */
export const live2dDb = createLive2DDatabase();

function toMeta(record: StoredLive2DModel): Live2DModelMeta {
  return {
    id: record.id,
    name: record.name,
    entryPath: record.entryPath,
    fileCount: record.fileCount,
    totalBytes: record.totalBytes,
    createdAt: record.createdAt,
  };
}

export async function readLive2DPreferences(db: Live2DDatabase = live2dDb): Promise<Live2DPreferences> {
  const row = await db.preferences.get('app');
  if (!row) return { ...DEFAULT_LIVE2D_PREFERENCES };
  return validateLive2DPreferences(row);
}

export async function updateLive2DPreferences(
  patch: Partial<Live2DPreferences>,
  db: Live2DDatabase = live2dDb,
): Promise<Live2DPreferences> {
  return db.transaction('rw', db.preferences, async () => {
    const current = await readLive2DPreferences(db);
    const next = validateLive2DPreferences({ ...current, ...patch });
    await db.preferences.put({ ...next, id: 'app' });
    return next;
  });
}

export async function listLive2DModels(db: Live2DDatabase = live2dDb): Promise<Live2DModelMeta[]> {
  const rows = await db.models.orderBy('createdAt').reverse().toArray();
  return rows.map(toMeta);
}

export async function getLive2DModel(id: string, db: Live2DDatabase = live2dDb): Promise<StoredLive2DModel | null> {
  return (await db.models.get(id)) ?? null;
}

export async function saveLive2DModel(
  pkg: ParsedLive2DPackage,
  db: Live2DDatabase = live2dDb,
): Promise<{ readonly model: Live2DModelMeta; readonly preferences: Live2DPreferences }> {
  const record: StoredLive2DModel = {
    id: newId(),
    name: normalizeLive2DModelName(pkg.name),
    entryPath: pkg.entryPath,
    fileCount: pkg.fileCount,
    totalBytes: pkg.totalBytes,
    createdAt: Date.now(),
    files: pkg.files,
  };
  return db.transaction('rw', [db.models, db.preferences], async () => {
    await db.models.put(record);
    const current = await readLive2DPreferences(db);
    const preferences = validateLive2DPreferences({
      ...current,
      enabled: true,
      activeModelId: record.id,
    });
    await db.preferences.put({ ...preferences, id: 'app' });
    return { model: toMeta(record), preferences };
  });
}

export async function renameLive2DModel(
  id: string,
  name: string,
  db: Live2DDatabase = live2dDb,
): Promise<Live2DModelMeta> {
  const normalized = normalizeLive2DModelName(name);
  return db.transaction('rw', db.models, async () => {
    const existing = await db.models.get(id);
    if (!existing) throw new Error('模型不存在');
    const updated: StoredLive2DModel = { ...existing, name: normalized };
    await db.models.put(updated);
    return toMeta(updated);
  });
}

export async function deleteLive2DModel(
  id: string,
  db: Live2DDatabase = live2dDb,
): Promise<Live2DPreferences> {
  return db.transaction('rw', [db.models, db.preferences], async () => {
    await db.models.delete(id);
    const current = await readLive2DPreferences(db);
    const nextStates = { ...current.modelStates };
    delete nextStates[id];
    if (current.activeModelId !== id) {
      const cleaned = validateLive2DPreferences({ ...current, modelStates: nextStates });
      await db.preferences.put({ ...cleaned, id: 'app' });
      return cleaned;
    }
    const remaining = await db.models.orderBy('createdAt').reverse().first();
    const next = validateLive2DPreferences({
      ...current,
      activeModelId: remaining?.id ?? null,
      enabled: remaining ? current.enabled : false,
      modelStates: nextStates,
    });
    await db.preferences.put({ ...next, id: 'app' });
    return next;
  });
}
