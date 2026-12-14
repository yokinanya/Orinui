import { zipSync, strToU8 } from 'fflate';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { DEFAULT_LIVE2D_PREFERENCES, validateLive2DPreferences } from '@/domain/live2d';
import { buildLive2DFileList, enrichModelJsonWithDiscoveredAssets, parseLive2DZip } from '@/platform/live2d-zip';
import {
  createLive2DDatabase,
  deleteLive2DModel,
  getLive2DModel,
  listLive2DModels,
  readLive2DPreferences,
  renameLive2DModel,
  saveLive2DModel,
  updateLive2DPreferences,
  type Live2DDatabase,
} from '@/storage/live2d';

let db: Live2DDatabase;

beforeEach(() => {
  db = createLive2DDatabase(`live2d-test-${crypto.randomUUID()}`);
});

afterEach(async () => {
  db.close();
  await db.delete();
});

function makeZipFile(name: string, entries: Record<string, Uint8Array>): File {
  const bytes = zipSync(entries);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy], name, { type: 'application/zip' });
}

const VALID_MODEL_JSON = JSON.stringify({
  Version: 3,
  FileReferences: {
    Moc: 'hiyori.moc3',
    Textures: ['textures/texture_00.png'],
  },
});

it('parses a valid Cubism 4 zip, ignores macOS metadata, and builds webkitRelativePath files', async () => {
  const zip = makeZipFile('Hiyori.zip', {
    '__MACOSX/._hiyori.model3.json': strToU8('junk'),
    'hiyori/hiyori.model3.json': strToU8(VALID_MODEL_JSON),
    'hiyori/hiyori.moc3': new Uint8Array([1, 2, 3, 4]),
    'hiyori/textures/texture_00.png': new Uint8Array([137, 80, 78, 71]),
  });

  const parsed = await parseLive2DZip(zip);
  expect(parsed.name).toBe('Hiyori');
  expect(parsed.entryPath).toBe('hiyori/hiyori.model3.json');
  expect(parsed.fileCount).toBe(3);

  const fileList = buildLive2DFileList(parsed.files);
  expect(fileList.map((f) => f.webkitRelativePath).sort()).toEqual([
    'hiyori/hiyori.moc3',
    'hiyori/hiyori.model3.json',
    'hiyori/textures/texture_00.png',
  ]);
});

it('rejects invalid zips, missing model3.json, missing moc3, and unsafe paths', async () => {
  await expect(parseLive2DZip(new File(['abc'], 'bad.png'))).rejects.toThrow(/\.zip/);

  const noEntry = makeZipFile('empty-model.zip', { 'readme.txt': strToU8('hello') });
  await expect(parseLive2DZip(noEntry)).rejects.toThrow(/model3\.json/);

  const missingMoc = makeZipFile('no-moc.zip', {
    'hiyori.model3.json': strToU8(VALID_MODEL_JSON),
    'textures/texture_00.png': new Uint8Array([1]),
  });
  await expect(parseLive2DZip(missingMoc)).rejects.toThrow(/hiyori\.moc3/);

  const traversal = makeZipFile('evil.zip', {
    '../evil.model3.json': strToU8(VALID_MODEL_JSON),
  });
  await expect(parseLive2DZip(traversal)).rejects.toThrow(/不安全/);
});

it('persists models and preferences locally and falls back cleanly on delete', async () => {
  expect(await readLive2DPreferences(db)).toEqual(DEFAULT_LIVE2D_PREFERENCES);

  const zip1 = makeZipFile('ModelA.zip', {
    'a/a.model3.json': strToU8(VALID_MODEL_JSON),
    'a/hiyori.moc3': new Uint8Array([1]),
    'a/textures/texture_00.png': new Uint8Array([2]),
  });
  const saved1 = await saveLive2DModel(await parseLive2DZip(zip1), db);
  expect(saved1.preferences.enabled).toBe(true);
  expect(saved1.preferences.activeModelId).toBe(saved1.model.id);

  await renameLive2DModel(saved1.model.id, '看板娘 A', db);
  expect((await listLive2DModels(db))[0]?.name).toBe('看板娘 A');
  expect((await getLive2DModel(saved1.model.id, db))?.files).toHaveLength(3);

  const updated = await updateLive2DPreferences({
    x: 0.25,
    y: 0.9,
    scale: 1.4,
    locked: true,
    modelStates: {
      [saved1.model.id]: {
        activeExpressions: [0, 2],
        loopMotion: { group: 'Actions', index: 1 },
      },
    },
  }, db);
  expect(updated).toMatchObject({ x: 0.25, y: 0.9, scale: 1.4, locked: true });
  expect(updated.modelStates[saved1.model.id]).toEqual({
    activeExpressions: [0, 2],
    loopMotion: { group: 'Actions', index: 1 },
  });

  const afterDelete = await deleteLive2DModel(saved1.model.id, db);
  expect(afterDelete.enabled).toBe(false);
  expect(afterDelete.activeModelId).toBeNull();
  expect(afterDelete.modelStates[saved1.model.id]).toBeUndefined();
  expect(await listLive2DModels(db)).toHaveLength(0);
});

it('validates and clamps Live2D preferences', () => {
  const clamped = validateLive2DPreferences({
    ...DEFAULT_LIVE2D_PREFERENCES,
    x: 2.5,
    y: -1,
    scale: 99,
  });
  expect(clamped.x).toBe(0.98);
  expect(clamped.y).toBe(0.02);
  expect(clamped.scale).toBe(6);
  expect(() => validateLive2DPreferences({ ...DEFAULT_LIVE2D_PREFERENCES, enabled: 'yes' })).toThrow();
});

it('auto-discovers undeclared exp3/motion3 files and reads VTube Studio hotkey labels', async () => {
  const zip = makeZipFile('VtsModel.zip', {
    'vts/yokina.model3.json': strToU8(VALID_MODEL_JSON),
    'vts/hiyori.moc3': new Uint8Array([1, 2]),
    'vts/textures/texture_00.png': new Uint8Array([3, 4]),
    'vts/blush.exp3.json': strToU8('{"Type":"Live2D Expression"}'),
    'vts/wave.motion3.json': strToU8('{"Version":3}'),
    'vts/yokina.vtube.json': strToU8(JSON.stringify({
      Hotkeys: [
        { Name: '害羞脸红', File: 'blush.exp3.json' },
        { Name: '挥手打招呼', File: 'wave.motion3.json' },
      ],
    })),
  });
  const parsed = await parseLive2DZip(zip);
  const { json, hotkeyLabels } = await enrichModelJsonWithDiscoveredAssets(
    JSON.parse(VALID_MODEL_JSON) as Record<string, unknown>,
    parsed.entryPath,
    parsed.files,
  );
  const refs = json.FileReferences as {
    Expressions?: { Name: string; File: string }[];
    Motions?: { Actions?: { Name: string; File: string }[] };
  };
  expect(refs.Expressions).toEqual([{ Name: '害羞脸红', File: 'blush.exp3.json' }]);
  expect(refs.Motions?.Actions).toEqual([{ Name: '挥手打招呼', File: 'wave.motion3.json' }]);
  expect(hotkeyLabels.get('blush.exp3.json')).toBe('害羞脸红');
});
