import { useRef, useState, type ChangeEvent } from 'react';
import { CheckIcon, RotateCcwIcon, Trash2Icon, UploadIcon } from 'lucide-react';

import { useLive2D } from '@/app/Live2DProvider';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { LIVE2D_LIMITS } from '@/domain/live2d';
import { SettingsSection } from '@/features/settings/SettingsSection';
import { SettingsSwitchField } from '@/features/settings/SettingsSwitchField';
import { notifyError } from '@/lib/notify';
import { cn } from '@/lib/utils';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * 独立的本地 Live2D 设置标签页（左列模型管理，右列互动与位置）。
 *
 * 支持导入本地 Cubism 3/4/5 .zip 模型包、切换/删除模型，以及调节缩放、视线跟随、点击互动与锁定位置。
 */
export function Live2DPanel() {
  const {
    preferences,
    models,
    error,
    importZip,
    selectModel,
    deleteModel,
    updatePreferences,
    resetTransform,
  } = useLive2D();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImporting(true);
    setLocalError(null);
    try {
      await importZip(file);
    } catch (cause) {
      setLocalError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setImporting(false);
    }
  };

  const hasModels = models.length > 0;
  const activeError = localError ?? error;

  return (
    <div className="settings-columns grid items-start gap-4 pb-2">
      <div className="flex min-w-0 flex-col gap-4">
        <SettingsSection
          title="模型管理"
          description="支持 Cubism 3/4/5（含 .model3.json 与 .moc3）的本地 ZIP 包；仅存于本机浏览器，不参与备份与云端同步。"
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(event) => void handleFileChange(event)}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={importing}
                className="gap-1.5"
                onClick={() => fileInputRef.current?.click()}
              >
                <UploadIcon className="size-3.5" />
                {importing ? '正在导入…' : '导入模型包 (.zip)'}
              </Button>
            </div>

            {activeError && (
              <p role="alert" className="m-0 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {activeError}
              </p>
            )}

            {hasModels ? (
              <>
                <SettingsSwitchField
                  label="在主页显示 Live2D"
                  checked={preferences.enabled}
                  onChange={(enabled) => void updatePreferences({
                    enabled,
                    activeModelId: preferences.activeModelId ?? models[0]?.id ?? null,
                  }).catch(notifyError)}
                />

                <div className="flex flex-col gap-1.5" role="list" aria-label="已导入的 Live2D 模型">
                  {models.map((model) => {
                    const active = preferences.activeModelId === model.id;
                    return (
                      <div
                        key={model.id}
                        role="listitem"
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm transition-colors',
                          active ? 'border-primary/50 bg-primary/8' : 'border-border/60 bg-background/40',
                        )}
                      >
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none"
                          onClick={() => void selectModel(model.id).catch(notifyError)}
                        >
                          <span className="truncate font-medium">{model.name}</span>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {formatBytes(model.totalBytes)}
                          </span>
                          {active && <CheckIcon aria-label="当前使用" className="size-3.5 shrink-0 text-primary" />}
                        </button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`删除模型 ${model.name}`}
                          className="shrink-0 text-muted-foreground hover:text-destructive"
                          onClick={() => void deleteModel(model.id).catch(notifyError)}
                        >
                          <Trash2Icon className="size-3.5" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="m-0 rounded-xl border border-dashed border-border/60 px-3 py-5 text-center text-xs text-muted-foreground">
                尚未导入模型。导入后可在主页直接拖拽移动、滚轮缩放并与角色互动。
              </p>
            )}
          </div>
        </SettingsSection>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <SettingsSection title="互动与位置" description="窗口失焦或后台时自动暂停渲染，以节省电量。">
          {!hasModels ? (
            <p className="m-0 text-xs text-muted-foreground">请先在左侧导入本地 Live2D 模型包。</p>
          ) : (
            <div className={cn('flex flex-col gap-3', !preferences.enabled && 'opacity-65')}>
              {!preferences.enabled && (
                <p className="m-0 text-xs text-muted-foreground">当前已关闭主页显示，开启后以下设置会立即生效。</p>
              )}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">模型缩放</span>
                  <span className="tabular-nums font-medium">{Math.round(preferences.scale * 100)}%</span>
                </div>
                <Slider
                  aria-label="Live2D 模型缩放"
                  min={Math.round(LIVE2D_LIMITS.minScale * 100)}
                  max={Math.round(LIVE2D_LIMITS.maxScale * 100)}
                  step={5}
                  value={[Math.round(preferences.scale * 100)]}
                  onValueChange={(values) => {
                    const next = Array.isArray(values) ? values[0] : values;
                    if (typeof next === 'number') {
                      void updatePreferences({ scale: next / 100 }).catch(notifyError);
                    }
                  }}
                />
              </div>
              <SettingsSwitchField
                label="视线跟随鼠标"
                checked={preferences.lookAtCursor}
                onChange={(lookAtCursor) => void updatePreferences({ lookAtCursor }).catch(notifyError)}
              />
              <SettingsSwitchField
                label="点击触发动作与表情"
                checked={preferences.interactive}
                onChange={(interactive) => void updatePreferences({ interactive }).catch(notifyError)}
              />
              <SettingsSwitchField
                label="锁定位置（禁止拖拽并透传点击）"
                checked={preferences.locked}
                onChange={(locked) => void updatePreferences({ locked }).catch(notifyError)}
              />
              <div className="border-t border-border/45 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => void resetTransform().catch(notifyError)}
                >
                  <RotateCcwIcon className="size-3.5" />
                  重置模型位置与缩放
                </Button>
              </div>
            </div>
          )}
        </SettingsSection>
      </div>
    </div>
  );
}
