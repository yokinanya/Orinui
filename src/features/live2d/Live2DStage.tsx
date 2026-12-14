import '@pixi/unsafe-eval';
import { Application, Ticker } from 'pixi.js';
import { Cubism4ModelSettings, Live2DModel } from 'pixi-live2d-display-lipsyncpatch/cubism4';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react';

import { useLive2D } from '@/app/Live2DProvider';
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { clampLive2DPosition, clampLive2DScale } from '@/domain/live2d';
import { ensureLive2DCubismCore } from '@/platform/live2d-core';
import { enrichModelJsonWithDiscoveredAssets, resolveLive2DRelativePath } from '@/platform/live2d-zip';
import { getLive2DModel } from '@/storage/live2d';
import { notifyError } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { CheckIcon, EyeOffIcon, PlayIcon, RotateCcwIcon, SmileIcon, ZoomInIcon, ZoomOutIcon } from 'lucide-react';

Live2DModel.registerTicker(Ticker);

const BASE_STAGE_WIDTH = 340;
const BASE_STAGE_HEIGHT = 440;
const MAX_RENDER_DIM = 2200;
const DRAG_THRESHOLD = 6;
/** 人物头部/双眼在立绘容器中的垂直归一化锚点（自顶向下约 25%） */
const HEAD_ANCHOR_Y = 0.25;

function computeRendererSize(scale: number): { readonly width: number; readonly height: number } {
  const rawW = Math.round(BASE_STAGE_WIDTH * scale);
  const rawH = Math.round(BASE_STAGE_HEIGHT * scale);
  const maxDim = Math.max(rawW, rawH);
  if (maxDim <= MAX_RENDER_DIM) return { width: rawW, height: rawH };
  const ratio = MAX_RENDER_DIM / maxDim;
  return { width: Math.round(rawW * ratio), height: Math.round(rawH * ratio) };
}

interface DragSession {
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  readonly originX: number;
  readonly originY: number;
  moved: boolean;
}

/**
 * 独立按需懒加载的 Live2D WebGL 渲染层。
 *
 * 位于背景层与前景主舞台之间，支持：
 * - 鼠标视线跟随（全局 pointermove）
 * - 点击触发动作或表情
 * - 拖拽移动位置与滚轮缩放（锁定后透传点击）
 * - 页面隐藏或窗口失焦自动暂停渲染以节省 GPU
 */
interface MotionEntry {
  readonly group: string;
  readonly index: number;
  readonly label: string;
}

interface ExpressionParam {
  readonly id: string;
  readonly value: number;
  readonly blend: 'Add' | 'Multiply' | 'Overwrite';
}

interface ParsedExpression {
  readonly name: string;
  readonly parameters: readonly ExpressionParam[];
}

function parseExpressionParams(raw: unknown): ExpressionParam[] {
  if (typeof raw !== 'object' || raw === null || !('Parameters' in raw)) return [];
  const params = (raw as { Parameters?: unknown }).Parameters;
  if (!Array.isArray(params)) return [];
  const result: ExpressionParam[] = [];
  for (const item of params) {
    if (typeof item !== 'object' || item === null) continue;
    const rec = item as { Id?: unknown; Value?: unknown; Blend?: unknown };
    if (typeof rec.Id !== 'string' || typeof rec.Value !== 'number' || !Number.isFinite(rec.Value)) continue;
    const blend = rec.Blend === 'Add' || rec.Blend === 'Multiply' || rec.Blend === 'Overwrite'
      ? rec.Blend
      : 'Add';
    result.push({ id: rec.Id, value: rec.Value, blend });
  }
  return result;
}

function extractModelCapabilities(
  model: Live2DModel,
  hotkeyLabels: ReadonlyMap<string, string>,
): {
  readonly expressions: readonly string[];
  readonly motions: readonly MotionEntry[];
} {
  const expressions: string[] = [];
  const rawExpressions = model.internalModel.motionManager.expressionManager?.definitions as
    | readonly { readonly Name?: string; readonly name?: string; readonly File?: string }[]
    | undefined;
  if (Array.isArray(rawExpressions)) {
    for (const [index, item] of rawExpressions.entries()) {
      const fileKey = item?.File?.replace(/\\/gu, '/').normalize('NFC').toLowerCase();
      const baseKey = fileKey?.split('/').pop();
      const name = (fileKey && hotkeyLabels.get(fileKey))
        ?? (baseKey && hotkeyLabels.get(baseKey))
        ?? item?.Name
        ?? item?.name
        ?? item?.File?.split('/').pop()?.replace(/\.exp3\.json$/iu, '')
        ?? `表情 ${index + 1}`;
      expressions.push(name);
    }
  }

  const motions: MotionEntry[] = [];
  const definitions = model.internalModel.motionManager.definitions as
    | Record<string, readonly { readonly File?: string; readonly Name?: string }[] | undefined>
    | undefined;
  if (definitions) {
    for (const [group, list] of Object.entries(definitions)) {
      if (!Array.isArray(list)) continue;
      list.forEach((item, index) => {
        const fileKey = item?.File?.replace(/\\/gu, '/').normalize('NFC').toLowerCase();
        const baseKey = fileKey?.split('/').pop();
        const fileLabel = item?.File?.split('/').pop()?.replace(/\.motion3\.json$/iu, '');
        const label = (fileKey && hotkeyLabels.get(fileKey))
          ?? (baseKey && hotkeyLabels.get(baseKey))
          ?? item?.Name
          ?? fileLabel
          ?? (group ? `${group} #${index + 1}` : `动作 #${index + 1}`);
        motions.push({ group, index, label });
      });
    }
  }
  return { expressions, motions };
}

export function Live2DStage() {
  const { preferences, models, updatePreferences, selectModel, resetTransform } = useLive2D();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modelRef = useRef<Live2DModel | null>(null);
  const appRef = useRef<Application | null>(null);
  const baseFitScaleRef = useRef(1);
  const stageSizeRef = useRef({ width: BASE_STAGE_WIDTH, height: BASE_STAGE_HEIGHT });
  const dragRef = useRef<DragSession | null>(null);
  const wheelTimerRef = useRef<number | null>(null);
  const wheelTransformRef = useRef<{ x: number; y: number; scale: number } | null>(null);
  const motionCursorRef = useRef(0);
  const loopMotionRef = useRef<MotionEntry | null>(null);
  const expressionCursorRef = useRef(-1);
  const parsedExpressionsRef = useRef<readonly ParsedExpression[]>([]);
  const activeExpressionsRef = useRef<Set<number>>(new Set());
  const expressionWeightsRef = useRef<number[]>([]);

  const [renderError, setRenderError] = useState<string | null>(null);
  const [livePos, setLivePos] = useState<{ x: number; y: number } | null>(null);
  const [liveScale, setLiveScale] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [expressions, setExpressions] = useState<readonly string[]>([]);
  const [motions, setMotions] = useState<readonly MotionEntry[]>([]);
  const [activeExpressions, setActiveExpressions] = useState<ReadonlySet<number>>(() => new Set());
  const [activeMotionKey, setActiveMotionKey] = useState<string | null>(null);

  const activeX = livePos?.x ?? preferences.x;
  const activeY = livePos?.y ?? preferences.y;
  const activeScale = liveScale ?? preferences.scale;

  const width = Math.round(BASE_STAGE_WIDTH * activeScale);
  const height = Math.round(BASE_STAGE_HEIGHT * activeScale);
  const activeModelName = models.find((item) => item.id === preferences.activeModelId)?.name ?? 'Live2D 模型';

  // 加载与销毁模型实例
  useEffect(() => {
    const modelId = preferences.activeModelId;
    const canvas = canvasRef.current;
    if (!modelId || !canvas) return;

    let disposed = false;
    let app: Application | null = null;
    let model: Live2DModel | null = null;
    const objectUrls: string[] = [];

    const mount = async () => {
      try {
        setRenderError(null);
        await ensureLive2DCubismCore();
        if (disposed) return;

        const stored = await getLive2DModel(modelId);
        if (disposed) return;
        if (!stored) {
          setRenderError('未找到本地 Live2D 模型数据');
          return;
        }

        const entryRecord = stored.files.find((file) => file.path === stored.entryPath);
        if (!entryRecord) {
          setRenderError(`未找到模型入口文件：${stored.entryPath}`);
          return;
        }

        const blobByPath = new Map<string, Blob>();
        const blobByLowerPath = new Map<string, Blob>();
        const blobUrlByPath = new Map<string, string>();
        const blobUrlByLowerPath = new Map<string, string>();
        for (const item of stored.files) {
          const url = URL.createObjectURL(item.blob);
          objectUrls.push(url);
          const nfcPath = item.path.normalize('NFC');
          blobByPath.set(nfcPath, item.blob);
          blobByLowerPath.set(nfcPath.toLowerCase(), item.blob);
          blobUrlByPath.set(nfcPath, url);
          blobUrlByLowerPath.set(nfcPath.toLowerCase(), url);
        }

        const entryDir = stored.entryPath.includes('/')
          ? stored.entryPath.slice(0, stored.entryPath.lastIndexOf('/'))
          : '';
        const entryText = (await entryRecord.blob.text()).replace(/^\uFEFF/u, '');
        const rawEntryJson = JSON.parse(entryText) as Record<string, unknown>;
        const { json: entryJson, hotkeyLabels } = await enrichModelJsonWithDiscoveredAssets(
          rawEntryJson,
          stored.entryPath,
          stored.files,
        );
        entryJson.url = stored.entryPath;
        const settings = new Cubism4ModelSettings(entryJson as never);
        settings.resolveURL = (relativeUrl: string) => {
          let decoded = relativeUrl;
          try { decoded = decodeURI(relativeUrl); } catch { /* keep raw */ }
          const resolved = resolveLive2DRelativePath(entryDir, decoded);
          return blobUrlByPath.get(resolved) ?? blobUrlByLowerPath.get(resolved.toLowerCase()) ?? relativeUrl;
        };

        const initialSize = computeRendererSize(preferences.scale);
        stageSizeRef.current = initialSize;

        app = new Application({
          view: canvas,
          width: initialSize.width,
          height: initialSize.height,
          backgroundAlpha: 0,
          antialias: true,
          autoDensity: false,
          resolution: Math.min(window.devicePixelRatio || 1, 2),
        });
        // PixiJS 不再覆盖内联宽高，确保 canvas 始终铺满缩放后的外层容器
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        appRef.current = app;

        model = await Live2DModel.from(settings, {
          autoInteract: false,
          autoUpdate: true,
        });
        if (disposed) {
          model.destroy();
          app.destroy(false);
          return;
        }

        const baseFitScale = Math.min(
          (BASE_STAGE_WIDTH * 0.92) / Math.max(1, model.width),
          (BASE_STAGE_HEIGHT * 0.94) / Math.max(1, model.height),
        );
        baseFitScaleRef.current = baseFitScale;
        const renderScaleRatio = initialSize.width / BASE_STAGE_WIDTH;
        model.anchor.set(0.5, 0.5);
        model.scale.set(baseFitScale * renderScaleRatio);
        model.position.set(initialSize.width / 2, initialSize.height / 2);

        app.stage.addChild(model);
        // 预解析全部 .exp3.json 参数，支持多个表情/装扮开关同时叠加并与动作并行播放
        const rawExpDefs = (model.internalModel.motionManager.expressionManager?.definitions ?? []) as
          readonly { readonly Name?: string; readonly name?: string; readonly File?: string }[];
        const parsedList: ParsedExpression[] = [];
        for (const [index, def] of rawExpDefs.entries()) {
          const fileKey = def?.File?.replace(/\\/gu, '/').normalize('NFC').toLowerCase();
          const baseKey = fileKey?.split('/').pop();
          const name = (fileKey && hotkeyLabels.get(fileKey))
            ?? (baseKey && hotkeyLabels.get(baseKey))
            ?? def?.Name
            ?? def?.name
            ?? def?.File?.split('/').pop()?.replace(/\.exp3\.json$/iu, '')
            ?? `表情 ${index + 1}`;
          let parameters: ExpressionParam[] = [];
          if (typeof def?.File === 'string') {
            const resolved = resolveLive2DRelativePath(entryDir, def.File);
            const expBlob = blobByPath.get(resolved) ?? blobByLowerPath.get(resolved.toLowerCase());
            if (expBlob) {
              try {
                const expJson = JSON.parse((await expBlob.text()).replace(/^\uFEFF/u, '')) as unknown;
                parameters = parseExpressionParams(expJson);
              } catch { /* 忽略格式异常的单个表情 */ }
            }
          }
          parsedList.push({ name, parameters });
        }
        if (disposed) {
          model.destroy();
          app.destroy(false);
          return;
        }
        parsedExpressionsRef.current = parsedList;
        const savedModelState = preferences.modelStates[modelId];
        const restoredExpSet = new Set(
          (savedModelState?.activeExpressions ?? []).filter((idx) => idx >= 0 && idx < parsedList.length),
        );
        activeExpressionsRef.current = restoredExpSet;
        expressionWeightsRef.current = parsedList.map((_, idx) => (restoredExpSet.has(idx) ? 1 : 0));

        // 定制视线跟随：保留完整眼球上下左右追踪与轻柔水平转头，去掉前后仰（ParamAngleY）与歪头（ParamAngleZ）
        const internal = model.internalModel as unknown as {
          coreModel: {
            addParameterValueById: (id: string, value: number, weight?: number) => void;
            multiplyParameterValueById: (id: string, value: number, weight?: number) => void;
            setParameterValueById: (id: string, value: number, weight?: number) => void;
          };
          focusController: { x: number; y: number };
          idParamEyeBallX: string;
          idParamEyeBallY: string;
          idParamAngleX: string;
          idParamBodyAngleX: string;
          updateFocus: () => void;
          on: (event: string, fn: () => void) => void;
        };
        internal.updateFocus = function updateGentleFocus() {
          this.coreModel.addParameterValueById(this.idParamEyeBallX, this.focusController.x);
          this.coreModel.addParameterValueById(this.idParamEyeBallY, this.focusController.y);
          this.coreModel.addParameterValueById(this.idParamAngleX, this.focusController.x * 18);
          this.coreModel.addParameterValueById(this.idParamBodyAngleX, this.focusController.x * 4);
        };
        // 每帧在 coreModel.update() 前叠加所有已开启的开关表情（带平滑淡入淡出权重），并维持选定动作循环播放
        internal.on('beforeModelUpdate', () => {
          const looping = loopMotionRef.current;
          if (looping && modelRef.current && modelRef.current.internalModel.motionManager.isFinished()) {
            try {
              void modelRef.current.motion(looping.group, looping.index);
            } catch { /* ignore */ }
          }
          const list = parsedExpressionsRef.current;
          const active = activeExpressionsRef.current;
          const weights = expressionWeightsRef.current;
          for (let i = 0; i < list.length; i += 1) {
            const target = active.has(i) ? 1 : 0;
            const prev = weights[i] ?? 0;
            const next = prev + (target - prev) * 0.22;
            const weight = Math.abs(target - next) < 0.005 ? target : next;
            weights[i] = weight;
            if (weight <= 0) continue;
            for (const param of list[i]!.parameters) {
              if (param.blend === 'Add') {
                internal.coreModel.addParameterValueById(param.id, param.value, weight);
              } else if (param.blend === 'Multiply') {
                internal.coreModel.multiplyParameterValueById(param.id, param.value, weight);
              } else {
                internal.coreModel.setParameterValueById(param.id, param.value, weight);
              }
            }
          }
        });
        modelRef.current = model;
        const caps = extractModelCapabilities(model, hotkeyLabels);
        setExpressions(caps.expressions);
        setMotions(caps.motions);
        setActiveExpressions(new Set(restoredExpSet));
        const restoredLoop = savedModelState?.loopMotion
          ? caps.motions.find(
            (m) => m.group === savedModelState.loopMotion?.group && m.index === savedModelState.loopMotion?.index,
          ) ?? null
          : null;
        loopMotionRef.current = restoredLoop;
        setActiveMotionKey(restoredLoop ? `${restoredLoop.group}:${restoredLoop.index}` : null);
        if (restoredLoop) {
          try { void model.motion(restoredLoop.group, restoredLoop.index); } catch { /* ignore */ }
        }
        motionCursorRef.current = 0;
        expressionCursorRef.current = -1;
      } catch (cause) {
        if (!disposed) {
          setRenderError(cause instanceof Error ? cause.message : String(cause));
        }
      }
    };

    void mount();

    return () => {
      disposed = true;
      modelRef.current = null;
      appRef.current = null;
      if (model) {
        try { model.destroy(); } catch { /* ignore cleanup error */ }
      }
      if (app) {
        try { app.destroy(false); } catch { /* ignore cleanup error */ }
      }
      for (const url of objectUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [preferences.activeModelId]);

  // 缩放落定后同步重设 WebGL 渲染缓冲分辨率，保证任意缩放比例下都清晰锐利
  useEffect(() => {
    const app = appRef.current;
    const model = modelRef.current;
    const canvas = canvasRef.current;
    if (!app || !model || !canvas) return;
    const nextSize = computeRendererSize(preferences.scale);
    stageSizeRef.current = nextSize;
    app.renderer.resize(nextSize.width, nextSize.height);
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    const renderScaleRatio = nextSize.width / BASE_STAGE_WIDTH;
    model.scale.set(baseFitScaleRef.current * renderScaleRatio);
    model.position.set(nextSize.width / 2, nextSize.height / 2);
  }, [preferences.scale]);

  // 失焦与标签页隐藏自动暂停渲染循环
  useEffect(() => {
    const syncPlayback = () => {
      const app = appRef.current;
      if (!app) return;
      const shouldPause = document.hidden || !document.hasFocus();
      if (shouldPause) app.ticker.stop();
      else app.ticker.start();
    };
    document.addEventListener('visibilitychange', syncPlayback);
    window.addEventListener('blur', syncPlayback);
    window.addEventListener('focus', syncPlayback);
    return () => {
      document.removeEventListener('visibilitychange', syncPlayback);
      window.removeEventListener('blur', syncPlayback);
      window.removeEventListener('focus', syncPlayback);
    };
  }, []);

  // 全局鼠标视线跟随：以人物头部/双眼位置（而非整身中心）作为视线原点
  useEffect(() => {
    if (!preferences.lookAtCursor) return;
    const onPointerMove = (event: PointerEvent) => {
      const model = modelRef.current;
      const container = containerRef.current;
      if (!model || !container || document.hidden) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const headX = rect.left + rect.width * 0.5;
      const headY = rect.top + rect.height * HEAD_ANCHOR_Y;
      const radiusX = Math.max(rect.width * 0.75, 260);
      const radiusY = Math.max(rect.height * 0.55, 220);
      const nx = Math.max(-1, Math.min(1, (event.clientX - headX) / radiusX));
      const ny = Math.max(-1, Math.min(1, -(event.clientY - headY) / radiusY));
      model.internalModel.focusController.focus(nx, ny);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [preferences.lookAtCursor]);

  useEffect(() => () => {
    if (wheelTimerRef.current !== null) window.clearTimeout(wheelTimerRef.current);
  }, []);

  const persistCurrentModelState = (nextExps: ReadonlySet<number>, nextLoop: MotionEntry | null) => {
    const modelId = preferences.activeModelId;
    if (!modelId) return;
    const nextStates = {
      ...preferences.modelStates,
      [modelId]: {
        activeExpressions: [...nextExps].toSorted((a, b) => a - b),
        loopMotion: nextLoop ? { group: nextLoop.group, index: nextLoop.index } : null,
      },
    };
    void updatePreferences({ modelStates: nextStates }).catch(notifyError);
  };

  const motionKey = (entry: MotionEntry) => `${entry.group}:${entry.index}`;

  const playMotion = (entry: MotionEntry) => {
    const model = modelRef.current;
    if (!model) return;
    try {
      void model.motion(entry.group, entry.index);
    } catch { /* ignore */ }
  };

  const toggleLoopMotion = (entry: MotionEntry) => {
    const key = motionKey(entry);
    if (activeMotionKey === key) {
      loopMotionRef.current = null;
      setActiveMotionKey(null);
      persistCurrentModelState(activeExpressionsRef.current, null);
      try {
        modelRef.current?.internalModel.motionManager.stopAllMotions();
      } catch { /* ignore */ }
      return;
    }
    loopMotionRef.current = entry;
    setActiveMotionKey(key);
    persistCurrentModelState(activeExpressionsRef.current, entry);
    playMotion(entry);
  };

  const stopLoopMotion = () => {
    loopMotionRef.current = null;
    setActiveMotionKey(null);
    persistCurrentModelState(activeExpressionsRef.current, null);
    try {
      modelRef.current?.internalModel.motionManager.stopAllMotions();
    } catch { /* ignore */ }
  };

  const toggleExpression = (index: number) => {
    const next = new Set(activeExpressionsRef.current);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    activeExpressionsRef.current = next;
    setActiveExpressions(next);
    persistCurrentModelState(next, loopMotionRef.current);
  };

  const clearAllExpressions = () => {
    const empty = new Set<number>();
    activeExpressionsRef.current = empty;
    expressionCursorRef.current = -1;
    setActiveExpressions(empty);
    persistCurrentModelState(empty, loopMotionRef.current);
  };

  const cycleExpression = () => {
    if (expressions.length === 0) return;
    const next = expressionCursorRef.current + 1;
    if (next >= expressions.length) {
      clearAllExpressions();
    } else {
      const single = new Set<number>([next]);
      activeExpressionsRef.current = single;
      expressionCursorRef.current = next;
      setActiveExpressions(single);
      persistCurrentModelState(single, loopMotionRef.current);
    }
  };

  const playNextMotion = () => {
    const interactiveMotions = motions.filter((m) => m.group.toLowerCase() !== 'idle');
    const pool = interactiveMotions.length > 0 ? interactiveMotions : motions;
    if (pool.length === 0) return;
    const entry = pool[motionCursorRef.current % pool.length]!;
    motionCursorRef.current += 1;
    playMotion(entry);
  };

  const triggerInteraction = (clientX: number, clientY: number) => {
    const model = modelRef.current;
    const container = containerRef.current;
    if (!model || !container || !preferences.interactive) return;
    const rect = container.getBoundingClientRect();
    const localX = ((clientX - rect.left) / Math.max(1, rect.width)) * stageSizeRef.current.width;
    const localY = ((clientY - rect.top) / Math.max(1, rect.height)) * stageSizeRef.current.height;
    try {
      // 1. 优先响应模型自身定义的点击热区（如 Head / Body）
      const hitAreas = model.hitTest(localX, localY);
      if (hitAreas.length > 0) {
        model.tap(localX, localY);
        return;
      }
      // 2. 无热区命中时，按顺序温和轮播非 Idle 交互动作
      const interactiveMotions = motions.filter((m) => m.group.toLowerCase() !== 'idle');
      const pool = interactiveMotions.length > 0 ? interactiveMotions : motions;
      if (pool.length > 0) {
        const entry = pool[motionCursorRef.current % pool.length]!;
        motionCursorRef.current += 1;
        playMotion(entry);
        return;
      }
      // 3. 若模型仅含表情（常见于 VTube Studio 模型），单击轮播表情
      if (expressions.length > 0) {
        cycleExpression();
      }
    } catch {
      // 某些模型可能未定义动作或表情，静默忽略
    }
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || preferences.locked) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: activeX,
      originY: activeY,
      moved: false,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    const dx = event.clientX - session.startX;
    const dy = event.clientY - session.startY;
    if (!session.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    session.moved = true;
    setDragging(true);
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    setLivePos({
      x: clampLive2DPosition(session.originX + dx / vw),
      y: clampLive2DPosition(session.originY + dy / vh),
    });
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragging(false);

    if (!session.moved) {
      triggerInteraction(event.clientX, event.clientY);
      return;
    }

    const finalPos = livePos;
    if (finalPos) {
      void updatePreferences({ x: finalPos.x, y: finalPos.y })
        .catch(notifyError)
        .finally(() => {
          if (!dragRef.current && !wheelTransformRef.current) {
            setLivePos(null);
          }
        });
    } else {
      setLivePos(null);
    }
  };

  const handleWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (preferences.locked) return;
    const current = wheelTransformRef.current ?? {
      x: livePos?.x ?? preferences.x,
      y: livePos?.y ?? preferences.y,
      scale: liveScale ?? preferences.scale,
    };
    const delta = event.deltaY < 0 ? 0.08 : -0.08;
    const nextScale = clampLive2DScale(current.scale + delta);
    if (nextScale === current.scale) return;

    // 以鼠标指针位置为缩放锚点：保持指针所指模型点在屏幕上的位置不变
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const centerX = current.x * vw;
    const centerY = current.y * vh;
    const ratio = nextScale / current.scale;
    const nextX = clampLive2DPosition((event.clientX - (event.clientX - centerX) * ratio) / vw);
    const nextY = clampLive2DPosition((event.clientY - (event.clientY - centerY) * ratio) / vh);

    const next = { x: nextX, y: nextY, scale: nextScale };
    wheelTransformRef.current = next;
    setLivePos({ x: nextX, y: nextY });
    setLiveScale(nextScale);

    if (wheelTimerRef.current !== null) window.clearTimeout(wheelTimerRef.current);
    wheelTimerRef.current = window.setTimeout(() => {
      const committed = wheelTransformRef.current;
      wheelTransformRef.current = null;
      if (committed) {
        void updatePreferences(committed)
          .catch(notifyError)
          .finally(() => {
            if (!wheelTransformRef.current && !dragRef.current) {
              setLivePos(null);
              setLiveScale(null);
            }
          });
      } else {
        setLivePos(null);
        setLiveScale(null);
      }
    }, 220);
  };

  const adjustScaleBy = (delta: number) => {
    const nextScale = clampLive2DScale(preferences.scale + delta);
    void updatePreferences({ scale: nextScale }).catch(notifyError);
  };

  if (renderError) {
    return (
      <div
        role="alert"
        className="orin-surface-card fixed bottom-20 left-6 z-20 max-w-xs rounded-xl px-3 py-2 text-xs text-destructive"
      >
        Live2D 加载失败：{renderError}
      </div>
    );
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <div
            ref={containerRef}
            data-live2d-stage
            style={{
              left: `${activeX * 100}%`,
              top: `${activeY * 100}%`,
              width: `${width}px`,
              height: `${height}px`,
              transform: 'translate(-50%, -50%)',
            }}
            className={cn(
              'fixed z-20 select-none',
              preferences.locked
                ? 'pointer-events-none'
                : dragging
                  ? 'cursor-grabbing'
                  : 'cursor-grab',
            )}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={(event) => {
              event.stopPropagation();
              if (!preferences.locked && preferences.interactive) cycleExpression();
            }}
            onWheel={handleWheel}
          />
        }
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          aria-label="Live2D 模型画布"
        />
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <ContextMenuGroup>
          <ContextMenuLabel className="flex items-center justify-between gap-2">
            <span className="truncate">{activeModelName}</span>
            <span className="shrink-0 tabular-nums">{Math.round(activeScale * 100)}%</span>
          </ContextMenuLabel>
        </ContextMenuGroup>
        {(expressions.length > 0 || motions.length > 0) && (
          <>
            <ContextMenuSeparator />
            <ContextMenuGroup>
              {expressions.length > 0 && (
                <ContextMenuSub>
                  <ContextMenuSubTrigger>
                    <SmileIcon />
                    表情与开关（{activeExpressions.size > 0 ? `${activeExpressions.size}/${expressions.length}` : expressions.length}）
                  </ContextMenuSubTrigger>
                  <ContextMenuSubContent className="max-h-72 w-52 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <ContextMenuItem disabled={activeExpressions.size === 0} onClick={clearAllExpressions}>
                      <RotateCcwIcon />
                      <span className="flex-1 truncate">全部还原</span>
                    </ContextMenuItem>
                    <ContextMenuSeparator />
                    {expressions.map((name, index) => (
                      <ContextMenuCheckboxItem
                        key={`${name}-${index}`}
                        checked={activeExpressions.has(index)}
                        onCheckedChange={() => toggleExpression(index)}
                      >
                        <span className="truncate">{name}</span>
                      </ContextMenuCheckboxItem>
                    ))}
                  </ContextMenuSubContent>
                </ContextMenuSub>
              )}
              {motions.length > 0 && (
                <ContextMenuSub>
                  <ContextMenuSubTrigger>
                    <PlayIcon />
                    播放动作（{activeMotionKey ? '循环中' : motions.length}）
                  </ContextMenuSubTrigger>
                  <ContextMenuSubContent className="max-h-72 w-56 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <ContextMenuItem disabled={activeMotionKey === null} onClick={stopLoopMotion}>
                      <RotateCcwIcon />
                      <span className="flex-1 truncate">停止动作</span>
                    </ContextMenuItem>
                    <ContextMenuSeparator />
                    {motions.map((entry, idx) => {
                      const key = motionKey(entry);
                      return (
                        <ContextMenuCheckboxItem
                          key={`${key}-${idx}`}
                          checked={activeMotionKey === key}
                          onCheckedChange={() => toggleLoopMotion(entry)}
                        >
                          <span className="truncate">{entry.label}</span>
                        </ContextMenuCheckboxItem>
                      );
                    })}
                  </ContextMenuSubContent>
                </ContextMenuSub>
              )}
            </ContextMenuGroup>
          </>
        )}
        <ContextMenuSeparator />
        <ContextMenuGroup>
          <ContextMenuCheckboxItem
            checked={preferences.lookAtCursor}
            onCheckedChange={(checked) => void updatePreferences({ lookAtCursor: checked === true }).catch(notifyError)}
          >
            视线跟随鼠标
          </ContextMenuCheckboxItem>
          <ContextMenuCheckboxItem
            checked={preferences.interactive}
            onCheckedChange={(checked) => void updatePreferences({ interactive: checked === true }).catch(notifyError)}
          >
            点击触发动作与表情
          </ContextMenuCheckboxItem>
          <ContextMenuCheckboxItem
            checked={preferences.locked}
            onCheckedChange={(checked) => void updatePreferences({ locked: checked === true }).catch(notifyError)}
          >
            锁定位置（透传点击）
          </ContextMenuCheckboxItem>
        </ContextMenuGroup>
        <ContextMenuSeparator />
        <ContextMenuGroup>
          <ContextMenuItem onClick={() => adjustScaleBy(0.15)}>
            <ZoomInIcon />
            放大模型
          </ContextMenuItem>
          <ContextMenuItem onClick={() => adjustScaleBy(-0.15)}>
            <ZoomOutIcon />
            缩小模型
          </ContextMenuItem>
          <ContextMenuItem onClick={() => void resetTransform().catch(notifyError)}>
            <RotateCcwIcon />
            重置位置与缩放
          </ContextMenuItem>
        </ContextMenuGroup>
        {models.length > 1 && (
          <>
            <ContextMenuSeparator />
            <ContextMenuGroup>
              <ContextMenuLabel>切换模型</ContextMenuLabel>
              {models.map((item) => (
                <ContextMenuItem key={item.id} onClick={() => void selectModel(item.id).catch(notifyError)}>
                  <span className="flex-1 truncate">{item.name}</span>
                  {item.id === preferences.activeModelId && <CheckIcon className="size-3.5 text-primary" />}
                </ContextMenuItem>
              ))}
            </ContextMenuGroup>
          </>
        )}
        <ContextMenuSeparator />
        <ContextMenuItem onClick={() => void updatePreferences({ enabled: false }).catch(notifyError)}>
          <EyeOffIcon />
          隐藏 Live2D 模型
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
