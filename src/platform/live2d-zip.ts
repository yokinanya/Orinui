import { fail } from '@/domain/errors';
import { LIVE2D_LIMITS, normalizeLive2DModelName } from '@/domain/live2d';

export interface StoredLive2DFile {
  readonly path: string;
  readonly blob: Blob;
}

export interface ParsedLive2DPackage {
  readonly name: string;
  readonly entryPath: string;
  readonly files: readonly StoredLive2DFile[];
  readonly fileCount: number;
  readonly totalBytes: number;
}

function guessMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  return 'application/octet-stream';
}

function normalizeZipPath(rawPath: string): string | null {
  const cleaned = rawPath.replace(/\\/gu, '/').replace(/^\/+/u, '');
  if (!cleaned || cleaned.endsWith('/')) return null;
  if (cleaned.startsWith('__MACOSX/') || cleaned.split('/').some((seg) => seg === '.DS_Store' || seg === 'Thumbs.db')) {
    return null;
  }
  const parts = cleaned.split('/');
  if (parts.some((seg) => seg === '' || seg === '.' || seg === '..')) {
    fail(`压缩包包含不安全的路径：${rawPath}`);
  }
  return parts.join('/');
}

export function resolveLive2DRelativePath(baseDir: string, relativePath: string): string {
  const combined = baseDir ? `${baseDir}/${relativePath}` : relativePath;
  const parts: string[] = [];
  for (const segment of combined.replace(/\\/gu, '/').split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (parts.length === 0) fail(`模型引用路径越界：${relativePath}`);
      parts.pop();
    } else {
      parts.push(segment);
    }
  }
  return parts.join('/').normalize('NFC');
}

/**
 * 解析并校验本地 Live2D Cubism 3/4/5 模型压缩包（.zip）。
 *
 * 仅在本地离线解包，要求包含合法的 `*.model3.json` 及其引用的 `.moc3` 与贴图资源。
 */
export async function parseLive2DZip(file: File): Promise<ParsedLive2DPackage> {
  if (!file.name.toLowerCase().endsWith('.zip')) {
    fail('请选择 .zip 格式的 Live2D 模型压缩包');
  }
  if (file.size <= 0) fail('所选压缩包为空');
  if (file.size > LIVE2D_LIMITS.maxZipBytes) {
    fail(`模型压缩包不能超过 ${Math.round(LIVE2D_LIMITS.maxZipBytes / (1024 * 1024))} MB`);
  }

  const { unzipSync } = await import('fflate');
  let rawEntries: Record<string, Uint8Array>;
  try {
    const buffer = new Uint8Array(await file.arrayBuffer());
    rawEntries = unzipSync(buffer);
  } catch {
    fail('无法解压模型包，请确认文件是完整的 ZIP 压缩包');
  }

  const normalizedMap = new Map<string, Uint8Array>();
  let totalBytes = 0;
  for (const [rawPath, bytes] of Object.entries(rawEntries)) {
    const safePath = normalizeZipPath(rawPath);
    if (!safePath) continue;
    if (normalizedMap.size >= LIVE2D_LIMITS.maxFileCount) {
      fail(`模型包内文件数量超过上限（${LIVE2D_LIMITS.maxFileCount} 个）`);
    }
    totalBytes += bytes.byteLength;
    if (totalBytes > LIVE2D_LIMITS.maxUncompressedBytes) {
      fail(`模型解压后体积超过上限（${Math.round(LIVE2D_LIMITS.maxUncompressedBytes / (1024 * 1024))} MB）`);
    }
    normalizedMap.set(safePath, bytes);
  }

  if (normalizedMap.size === 0) fail('压缩包内没有可用文件');

  // 优先选择路径层级最浅的 .model3.json
  const entryCandidates = [...normalizedMap.keys()]
    .filter((path) => path.toLowerCase().endsWith('.model3.json'))
    .toSorted((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));

  const entryPath = entryCandidates[0];
  if (!entryPath) {
    fail('压缩包中未找到 Cubism 3/4/5 模型入口文件（*.model3.json）');
  }

  const entryBytes = normalizedMap.get(entryPath)!;
  let modelJson: unknown;
  try {
    modelJson = JSON.parse(new TextDecoder('utf-8').decode(entryBytes).replace(/^\uFEFF/u, ''));
  } catch {
    fail('模型入口文件（*.model3.json）不是有效的 JSON');
  }

  if (typeof modelJson !== 'object' || modelJson === null || !('FileReferences' in modelJson)) {
    fail('模型入口文件缺少 FileReferences 字段');
  }
  const refs = (modelJson as { FileReferences?: { Moc?: unknown; Textures?: unknown } }).FileReferences;
  if (!refs || typeof refs.Moc !== 'string' || !refs.Moc.trim()) {
    fail('模型入口文件缺少有效的 Moc（.moc3）引用');
  }
  if (!Array.isArray(refs.Textures) || refs.Textures.length === 0 || !refs.Textures.every((item) => typeof item === 'string')) {
    fail('模型入口文件缺少有效的贴图（Textures）引用');
  }

  const entryDir = entryPath.includes('/') ? entryPath.slice(0, entryPath.lastIndexOf('/')) : '';
  const mocPath = resolveLive2DRelativePath(entryDir, refs.Moc);
  const normalizedKeys = new Set([...normalizedMap.keys()].map((key) => key.normalize('NFC').toLowerCase()));
  if (!normalizedKeys.has(mocPath.toLowerCase())) {
    fail(`模型缺少核心文件：${refs.Moc}`);
  }

  const files: StoredLive2DFile[] = [...normalizedMap.entries()].map(([path, bytes]) => {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return { path, blob: new Blob([copy], { type: guessMime(path) }) };
  });

  const fallbackName = entryPath
    .split('/')
    .pop()!
    .replace(/\.model3\.json$/iu, '');
  const rawName = file.name.replace(/\.zip$/iu, '').trim() || fallbackName;

  return {
    name: normalizeLive2DModelName(rawName),
    entryPath,
    files,
    fileCount: files.length,
    totalBytes,
  };
}

/**
 * 将本地存储的文件集合组装为带 `webkitRelativePath` 的 File[]，供 pixi-live2d-display FileLoader 离线加载。
 */
export function buildLive2DFileList(files: readonly StoredLive2DFile[]): File[] {
  return files.map(({ path, blob }) => {
    const filename = path.split('/').pop() ?? path;
    const file = new File([blob], filename, { type: blob.type || guessMime(path) });
    Object.defineProperty(file, 'webkitRelativePath', {
      value: path,
      writable: false,
      enumerable: true,
      configurable: true,
    });
    return file;
  });
}

function relativeToDir(baseDir: string, fullPath: string): string | null {
  const normBase = baseDir ? `${baseDir.normalize('NFC')}/` : '';
  const normFull = fullPath.normalize('NFC');
  if (!normBase) return normFull;
  if (normFull.toLowerCase().startsWith(normBase.toLowerCase())) {
    return normFull.slice(normBase.length);
  }
  return null;
}

function cleanAssetName(path: string, suffix: RegExp): string {
  return path.split('/').pop()?.replace(suffix, '').trim() || path;
}

/**
 * 自动补充扫描模型目录中未在 `.model3.json` 中显式登记的 `.exp3.json` 表情与 `.motion3.json` 动作
 * （常见于 VTube Studio 导出的模型包），并优先读取同目录 `*.vtube.json` 中的 Hotkeys 名称。
 */
export async function enrichModelJsonWithDiscoveredAssets(
  entryJson: Record<string, unknown>,
  entryPath: string,
  files: readonly StoredLive2DFile[],
): Promise<{
  readonly json: Record<string, unknown>;
  readonly hotkeyLabels: ReadonlyMap<string, string>;
}> {
  const entryDir = entryPath.includes('/') ? entryPath.slice(0, entryPath.lastIndexOf('/')) : '';
  const hotkeyLabels = new Map<string, string>();

  // 1. 尝试解析同目录下的 *.vtube.json，提取用户设定的 Hotkeys 名称
  for (const item of files) {
    if (!item.path.toLowerCase().endsWith('.vtube.json')) continue;
    try {
      const text = (await item.blob.text()).replace(/^\uFEFF/u, '');
      const parsed = JSON.parse(text) as { Hotkeys?: readonly { Name?: unknown; File?: unknown }[] };
      if (Array.isArray(parsed.Hotkeys)) {
        for (const hk of parsed.Hotkeys) {
          if (typeof hk?.File === 'string' && hk.File.trim() && typeof hk.Name === 'string' && hk.Name.trim()) {
            const key = hk.File.replace(/\\/gu, '/').normalize('NFC').toLowerCase();
            hotkeyLabels.set(key, hk.Name.trim());
            const base = key.split('/').pop();
            if (base) hotkeyLabels.set(base, hk.Name.trim());
          }
        }
      }
    } catch {
      // 忽略无法解析的辅助 vtube.json
    }
  }

  const rawRefs = (entryJson.FileReferences ?? {}) as Record<string, unknown>;
  const existingExpressions = Array.isArray(rawRefs.Expressions)
    ? [...(rawRefs.Expressions as { Name?: string; File?: string }[])]
    : [];
  const declaredExpFiles = new Set(
    existingExpressions
      .map((e) => (typeof e?.File === 'string' ? resolveLive2DRelativePath(entryDir, e.File).toLowerCase() : ''))
      .filter(Boolean),
  );

  const existingMotions: Record<string, { File?: string; Name?: string }[]> = {};
  const declaredMotionFiles = new Set<string>();
  if (rawRefs.Motions && typeof rawRefs.Motions === 'object' && !Array.isArray(rawRefs.Motions)) {
    for (const [group, list] of Object.entries(rawRefs.Motions as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue;
      const cloned = [...(list as { File?: string; Name?: string }[])];
      existingMotions[group] = cloned;
      for (const item of cloned) {
        if (typeof item?.File === 'string') {
          declaredMotionFiles.add(resolveLive2DRelativePath(entryDir, item.File).toLowerCase());
        }
      }
    }
  }

  const discoveredMotions: { File: string; Name?: string }[] = [];

  for (const item of files) {
    const rel = relativeToDir(entryDir, item.path);
    if (!rel) continue;
    const lowerRel = rel.toLowerCase();
    const resolvedLower = resolveLive2DRelativePath(entryDir, rel).toLowerCase();
    const baseLower = lowerRel.split('/').pop() ?? lowerRel;

    if (lowerRel.endsWith('.exp3.json') && !declaredExpFiles.has(resolvedLower)) {
      declaredExpFiles.add(resolvedLower);
      const name = hotkeyLabels.get(lowerRel) ?? hotkeyLabels.get(baseLower) ?? cleanAssetName(rel, /\.exp3\.json$/iu);
      existingExpressions.push({ Name: name, File: rel });
    } else if (lowerRel.endsWith('.motion3.json') && !declaredMotionFiles.has(resolvedLower)) {
      declaredMotionFiles.add(resolvedLower);
      const name = hotkeyLabels.get(lowerRel) ?? hotkeyLabels.get(baseLower) ?? cleanAssetName(rel, /\.motion3\.json$/iu);
      discoveredMotions.push({ File: rel, Name: name });
    }
  }

  if (discoveredMotions.length > 0) {
    existingMotions.Actions = [...(existingMotions.Actions ?? []), ...discoveredMotions];
  }

  const nextRefs: Record<string, unknown> = {
    ...rawRefs,
    ...(existingExpressions.length > 0 ? { Expressions: existingExpressions } : {}),
    ...(Object.keys(existingMotions).length > 0 ? { Motions: existingMotions } : {}),
  };

  return {
    json: { ...entryJson, FileReferences: nextRefs },
    hotkeyLabels,
  };
}
