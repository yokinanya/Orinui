declare global {
  interface Window {
    Live2DCubismCore?: unknown;
  }
}

let loadingPromise: Promise<void> | null = null;

function resolveCoreUrl(): string {
  const runtime = (globalThis as { chrome?: { runtime?: { getURL?: (path: string) => string } } }).chrome?.runtime;
  if (typeof runtime?.getURL === 'function') {
    return runtime.getURL('vendor/live2dcubismcore.min.js');
  }
  return '/vendor/live2dcubismcore.min.js';
}

/**
 * 按需加载本地打包的 Live2D Cubism 4/5 Core（无联网请求，不阻塞首屏）。
 */
export function ensureLive2DCubismCore(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('当前环境不支持 Live2D 渲染'));
  }
  if (window.Live2DCubismCore) return Promise.resolve();
  if (loadingPromise) return loadingPromise;

  loadingPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-orinui-live2d-core]');
    if (existing) {
      if (window.Live2DCubismCore) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => {
        loadingPromise = null;
        reject(new Error('Live2D 核心运行时加载失败'));
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = resolveCoreUrl();
    script.async = true;
    script.dataset.orinuiLive2dCore = 'true';
    script.onload = () => {
      if (window.Live2DCubismCore) {
        resolve();
      } else {
        loadingPromise = null;
        reject(new Error('Live2D 核心运行时未正确初始化'));
      }
    };
    script.onerror = () => {
      script.remove();
      loadingPromise = null;
      reject(new Error('无法加载本地 Live2D 核心运行时（vendor/live2dcubismcore.min.js）'));
    };
    document.head.appendChild(script);
  });

  return loadingPromise;
}
