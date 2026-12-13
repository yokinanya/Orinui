import { backgroundSeed, gradientColorAt, resolveSeed, type AppearanceSettings } from '@/domain/appearance';
import type { HomeLayoutStyle } from '@/domain/layout';
import { requiresHomeReadabilitySurface, wallpaperStyle } from '@/features/appearance/background-style';
import {
  colorTokensFromSeed,
  DYNAMIC_COLOR_TOKENS,
  HOME_READABILITY_TOKEN_NAMES,
  homeReadabilityTokens,
} from '@/features/appearance/color-tokens';

const CLOCK_GRADIENT_ANCHORS: Record<HomeLayoutStyle, { readonly x: number; readonly y: number }> = {
  'left-stack': { x: 0.16, y: 0.12 },
  centered: { x: 0.5, y: 0.14 },
  'top-search': { x: 0.5, y: 0.08 },
  split: { x: 0.2, y: 0.14 },
};

export function isDarkActive(theme: AppearanceSettings['theme'], systemPrefersDark: boolean): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  return systemPrefersDark;
}

export interface ApplyAppearanceInput {
  appearance: AppearanceSettings;
  systemPrefersDark: boolean;
  /** 照片背景提取出的种子色；未就绪时为 null */
  photoSeed?: string | null;
  /** 照片或动态封面的平均色；独立于动态配色，用于局部可读性 */
  photoColor?: string | null;
  /** 照片背景的对象地址 */
  photoUrl?: string | null;
  /** 当前主页布局样式，用于强反差渐变在时钟区域采样实际底色 */
  layoutStyle?: HomeLayoutStyle;
}

/**
 * 把外观设置写到根元素。
 *
 * 主题、背景与动态配色都在这里落地：动态配色只覆盖强调色与半透明表面，
 * 关闭时逐一移除覆盖值，静态令牌随即恢复。
 */
export function applyAppearance({
  appearance,
  systemPrefersDark,
  photoSeed = null,
  photoColor = null,
  photoUrl = null,
  layoutStyle = 'left-stack',
}: ApplyAppearanceInput): void {
  const root = document.documentElement;
  const isDark = isDarkActive(appearance.theme, systemPrefersDark);

  root.classList.toggle('dark', isDark);
  root.setAttribute('data-surface-style', appearance.surfaceStyle);

  const wallpaper = wallpaperStyle({
    background: appearance.background,
    isDark,
    photoUrl,
  });
  root.style.setProperty('--wallpaper', wallpaper.wallpaper);
  root.style.setProperty('--wallpaper-color', wallpaper.wallpaperColor);
  root.style.setProperty('--wallpaper-mask', wallpaper.wallpaperMask);
  root.toggleAttribute('data-home-photo', appearance.background.kind === 'photo' || appearance.background.kind === 'motion');
  applyHomeReadability({ root, appearance, isDark, photoColor, layoutStyle });

  const seed = appearance.dynamicColor.enabled ? resolveSeed(appearance, photoSeed) : null;

  if (seed === null) {
    for (const token of DYNAMIC_COLOR_TOKENS) {
      root.style.removeProperty(token);
    }
    return;
  }

  // 动态色只跟随主题生成；任意壁纸上的正文由独立的局部可读性表面保护。
  const tokens = colorTokensFromSeed(seed, { theme: isDark ? 'dark' : 'light' });
  for (const [token, value] of Object.entries(tokens)) {
    root.style.setProperty(token, value);
  }
}

interface HomeReadabilityInput {
  readonly root: HTMLElement;
  readonly appearance: AppearanceSettings;
  readonly isDark: boolean;
  readonly photoColor: string | null;
  readonly layoutStyle: HomeLayoutStyle;
}

function applyHomeReadability({ root, appearance, isDark, photoColor, layoutStyle }: HomeReadabilityInput): void {
  if (!requiresHomeReadabilitySurface(appearance.background)) {
    root.removeAttribute('data-home-readable');
    for (const token of HOME_READABILITY_TOKEN_NAMES) root.style.removeProperty(token);
    return;
  }

  root.setAttribute('data-home-readable', 'true');
  const photoBackground = appearance.background.kind === 'photo' || appearance.background.kind === 'motion'
    ? appearance.background : null;
  const backgroundColor = photoBackground
    ? photoColor
    : appearance.background.kind === 'gradient'
      ? gradientColorAt(appearance.background, CLOCK_GRADIENT_ANCHORS[layoutStyle])
      : backgroundSeed(appearance.background);
  for (const [token, value] of Object.entries(homeReadabilityTokens({
    isDark,
    isPhoto: photoBackground !== null,
    backgroundColor,
    photoMaskStrength: photoBackground === null ? 0 : photoBackground.maskStrength,
  }))) {
    root.style.setProperty(token, value);
  }
}
