import { fail } from '@/domain/errors';
import { asRecord } from '@/domain/validate';

export const LIVE2D_LIMITS = {
  maxNameLength: 60,
  maxZipBytes: 80 * 1024 * 1024,
  maxUncompressedBytes: 150 * 1024 * 1024,
  maxFileCount: 500,
  minScale: 0.2,
  maxScale: 6,
} as const;

export interface Live2DModelMeta {
  readonly id: string;
  readonly name: string;
  readonly entryPath: string;
  readonly fileCount: number;
  readonly totalBytes: number;
  readonly createdAt: number;
}

export interface Live2DModelRuntimeState {
  readonly activeExpressions: readonly number[];
  readonly loopMotion: { readonly group: string; readonly index: number } | null;
}

export interface Live2DPreferences {
  readonly enabled: boolean;
  readonly activeModelId: string | null;
  /** 归一化水平锚点（0..1，默认右下留白区） */
  readonly x: number;
  /** 归一化垂直锚点（0..1，默认右下留白区） */
  readonly y: number;
  /** 相对默认尺寸的缩放倍数（0.2..6） */
  readonly scale: number;
  /** 视线跟随鼠标 */
  readonly lookAtCursor: boolean;
  /** 点击触发随机动作/表情 */
  readonly interactive: boolean;
  /** 锁定位置（禁止拖拽与滚轮缩放） */
  readonly locked: boolean;
  /** 按模型 ID 持久化各自的表情开关与循环动作状态 */
  readonly modelStates: Readonly<Record<string, Live2DModelRuntimeState>>;
}

export const DEFAULT_LIVE2D_PREFERENCES: Live2DPreferences = {
  enabled: false,
  activeModelId: null,
  x: 0.85,
  y: 0.88,
  scale: 1,
  lookAtCursor: true,
  interactive: true,
  locked: false,
  modelStates: {},
};

export function clampLive2DPosition(value: number): number {
  if (!Number.isFinite(value)) return 0.85;
  return Math.min(0.98, Math.max(0.02, Math.round(value * 1000) / 1000));
}

export function clampLive2DScale(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(LIVE2D_LIMITS.maxScale, Math.max(LIVE2D_LIMITS.minScale, Math.round(value * 100) / 100));
}

export function normalizeLive2DModelName(raw: string): string {
  const trimmed = raw.replace(/\.zip$/iu, '').trim();
  if (!trimmed) fail('模型名称不能为空');
  if (/[\u0000-\u001f\u007f]/u.test(trimmed)) fail('模型名称包含非法控制字符');
  if (trimmed.length > LIVE2D_LIMITS.maxNameLength) {
    fail(`模型名称不能超过 ${LIVE2D_LIMITS.maxNameLength} 个字符`);
  }
  return trimmed;
}

function validateModelStates(value: unknown): Record<string, Live2DModelRuntimeState> {
  if (value === undefined || value === null) return {};
  const raw = asRecord(value, 'Live2D 模型状态');
  const result: Record<string, Live2DModelRuntimeState> = {};
  for (const [modelId, entry] of Object.entries(raw)) {
    if (!modelId.trim() || typeof entry !== 'object' || entry === null) continue;
    const rec = entry as { activeExpressions?: unknown; loopMotion?: unknown };
    const activeExpressions = Array.isArray(rec.activeExpressions)
      ? [...new Set(rec.activeExpressions.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0))]
      : [];
    let loopMotion: { readonly group: string; readonly index: number } | null = null;
    if (rec.loopMotion && typeof rec.loopMotion === 'object') {
      const lm = rec.loopMotion as { group?: unknown; index?: unknown };
      if (typeof lm.group === 'string' && typeof lm.index === 'number' && Number.isInteger(lm.index) && lm.index >= 0) {
        loopMotion = { group: lm.group, index: lm.index };
      }
    }
    result[modelId] = { activeExpressions, loopMotion };
  }
  return result;
}

export function validateLive2DPreferences(value: unknown): Live2DPreferences {
  const raw = asRecord(value, 'Live2D 偏好');
  if (typeof raw.enabled !== 'boolean') fail('Live2D 启用状态不正确');
  if (raw.activeModelId !== null && (typeof raw.activeModelId !== 'string' || !raw.activeModelId.trim())) {
    fail('Live2D 模型标识不正确');
  }
  if (typeof raw.x !== 'number' || !Number.isFinite(raw.x)) fail('Live2D 水平位置不正确');
  if (typeof raw.y !== 'number' || !Number.isFinite(raw.y)) fail('Live2D 垂直位置不正确');
  if (typeof raw.scale !== 'number' || !Number.isFinite(raw.scale)) fail('Live2D 缩放比例不正确');
  if (typeof raw.lookAtCursor !== 'boolean') fail('Live2D 视线跟随设置不正确');
  if (typeof raw.interactive !== 'boolean') fail('Live2D 点击互动设置不正确');
  if (typeof raw.locked !== 'boolean') fail('Live2D 锁定状态不正确');
  return {
    enabled: raw.enabled,
    activeModelId: raw.activeModelId,
    x: clampLive2DPosition(raw.x),
    y: clampLive2DPosition(raw.y),
    scale: clampLive2DScale(raw.scale),
    lookAtCursor: raw.lookAtCursor,
    interactive: raw.interactive,
    locked: raw.locked,
    modelStates: validateModelStates(raw.modelStates),
  };
}
