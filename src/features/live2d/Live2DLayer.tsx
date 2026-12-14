import { Component, lazy, Suspense, type ReactNode } from 'react';

import { useLive2D } from '@/app/Live2DProvider';
import { ensureLive2DCubismCore } from '@/platform/live2d-core';

/**
 * 必须先注入并就绪 `window.Live2DCubismCore`，再动态导入 `Live2DStage`（其依赖的
 * `pixi-live2d-display/cubism4` 会在模块求值时同步校验 Cubism 4 运行时是否存在）。
 */
const LazyLive2DStage = lazy(async () => {
  await ensureLive2DCubismCore();
  const module = await import('@/features/live2d/Live2DStage');
  return { default: module.Live2DStage };
});

interface BoundaryState {
  readonly error: string | null;
}

class Live2DErrorBoundary extends Component<{ readonly children: ReactNode }, BoundaryState> {
  override state: BoundaryState = { error: null };

  static getDerivedStateFromError(cause: unknown): BoundaryState {
    return { error: cause instanceof Error ? cause.message : String(cause) };
  }

  override render() {
    if (this.state.error) {
      return (
        <div
          role="alert"
          className="orin-surface-card fixed bottom-20 left-6 z-20 max-w-xs rounded-xl px-3 py-2 text-xs text-destructive"
        >
          Live2D 渲染失败：{this.state.error}
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Live2D 挂载守卫：未启用或无模型时完全不加载 PixiJS 与 Cubism Core，保持首屏零额外开销。
 */
export function Live2DLayer() {
  const { ready, preferences } = useLive2D();
  if (!ready || !preferences.enabled || !preferences.activeModelId) return null;
  return (
    <Live2DErrorBoundary key={preferences.activeModelId}>
      <Suspense fallback={null}>
        <LazyLive2DStage />
      </Suspense>
    </Live2DErrorBoundary>
  );
}
