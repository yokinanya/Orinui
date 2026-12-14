import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import {
  DEFAULT_LIVE2D_PREFERENCES,
  type Live2DModelMeta,
  type Live2DPreferences,
} from '@/domain/live2d';
import { parseLive2DZip } from '@/platform/live2d-zip';
import {
  deleteLive2DModel,
  listLive2DModels,
  readLive2DPreferences,
  renameLive2DModel,
  saveLive2DModel,
  updateLive2DPreferences,
} from '@/storage/live2d';

export interface Live2DContextValue {
  readonly ready: boolean;
  readonly preferences: Live2DPreferences;
  readonly models: readonly Live2DModelMeta[];
  readonly error: string | null;
  readonly importZip: (file: File) => Promise<Live2DModelMeta>;
  readonly selectModel: (id: string) => Promise<void>;
  readonly renameModel: (id: string, name: string) => Promise<void>;
  readonly deleteModel: (id: string) => Promise<void>;
  readonly updatePreferences: (patch: Partial<Live2DPreferences>) => Promise<void>;
  readonly resetTransform: () => Promise<void>;
}

const Live2DContext = createContext<Live2DContextValue | null>(null);

export function useLive2D(): Live2DContextValue {
  const value = use(Live2DContext);
  if (!value) throw new Error('useLive2D 必须在 Live2DProvider 内使用');
  return value;
}

export function Live2DProvider({ children }: { readonly children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [preferences, setPreferences] = useState<Live2DPreferences>(DEFAULT_LIVE2D_PREFERENCES);
  const [models, setModels] = useState<Live2DModelMeta[]>([]);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [prefs, list] = await Promise.all([readLive2DPreferences(), listLive2DModels()]);
      setPreferences(prefs);
      setModels(list);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const importZip = useCallback(async (file: File) => {
    const parsed = await parseLive2DZip(file);
    const saved = await saveLive2DModel(parsed);
    setPreferences(saved.preferences);
    setModels(await listLive2DModels());
    setError(null);
    return saved.model;
  }, []);

  const selectModel = useCallback(async (id: string) => {
    const next = await updateLive2DPreferences({ activeModelId: id, enabled: true });
    setPreferences(next);
  }, []);

  const renameModel = useCallback(async (id: string, name: string) => {
    await renameLive2DModel(id, name);
    setModels(await listLive2DModels());
  }, []);

  const deleteModel = useCallback(async (id: string) => {
    const next = await deleteLive2DModel(id);
    setPreferences(next);
    setModels(await listLive2DModels());
  }, []);

  const updatePreferences = useCallback(async (patch: Partial<Live2DPreferences>) => {
    const next = await updateLive2DPreferences(patch);
    setPreferences(next);
  }, []);

  const resetTransform = useCallback(async () => {
    const next = await updateLive2DPreferences({
      x: DEFAULT_LIVE2D_PREFERENCES.x,
      y: DEFAULT_LIVE2D_PREFERENCES.y,
      scale: DEFAULT_LIVE2D_PREFERENCES.scale,
    });
    setPreferences(next);
  }, []);

  const value = useMemo<Live2DContextValue>(() => ({
    ready,
    preferences,
    models,
    error,
    importZip,
    selectModel,
    renameModel,
    deleteModel,
    updatePreferences,
    resetTransform,
  }), [ready, preferences, models, error, importZip, selectModel, renameModel, deleteModel, updatePreferences, resetTransform]);

  return <Live2DContext value={value}>{children}</Live2DContext>;
}
