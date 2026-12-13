import { useData } from '@/app/data-context';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { HOME_LAYOUT_STYLES, type HomeLayoutStyle } from '@/domain/layout';
import { notifyError } from '@/lib/notify';

interface LayoutStyleOption {
  readonly value: HomeLayoutStyle;
  readonly label: string;
  readonly note: string;
}

const LAYOUT_OPTIONS: readonly LayoutStyleOption[] = [
  { value: 'centered', label: '居中沉浸', note: '时钟居中 · 留白' },
  { value: 'left-stack', label: '侧列留白', note: '左侧聚焦 · 赏图' },
  { value: 'top-search', label: '经典宫格', note: '顶部搜索 · 矩阵' },
  { value: 'split', label: '极简看板', note: '左右分栏 · 宽屏' },
];

function isLayoutStyle(value: unknown): value is HomeLayoutStyle {
  return (HOME_LAYOUT_STYLES as readonly string[]).includes(String(value));
}

export function LayoutStylePanel() {
  const { settings, updateLayout } = useData();
  const current = settings.layout.style;
  const select = (values: readonly string[]) => {
    const next = values[0];
    if (isLayoutStyle(next) && next !== current) {
      void updateLayout({ style: next }).catch(notifyError);
    }
  };
  return (
    <ToggleGroup value={[current]} onValueChange={select} aria-label="主页布局" className="grid w-full grid-cols-2 gap-2.5">
      {LAYOUT_OPTIONS.map((option) => (
        <ToggleGroupItem key={option.value} value={option.value} aria-label={option.label}
          className="settings-preview-choice h-auto flex-col items-stretch gap-2 rounded-xl border p-2.5 text-left">
          <span aria-hidden="true" className={`layout-sketch layout-sketch-${option.value}`}>
            {option.value === 'split' ? (
              <>
                <span className="layout-sketch-rail"><i className="w-8 h-1.5" /><i className="w-10 h-1.5 opacity-60" /></span>
                <span className="layout-sketch-grid"><i /><i /><i /><i /></span>
              </>
            ) : (
              <>
                <span className="layout-sketch-head"><i className="w-6 h-1.5" /><i className="w-12 h-1.5 opacity-60" /></span>
                <span className="layout-sketch-grid"><i /><i /><i /><i /></span>
              </>
            )}
          </span>
          <span className="flex flex-col gap-0.5 px-0.5">
            <span className="text-xs font-medium text-foreground">{option.label}</span>
            <span className="text-[11px] text-muted-foreground">{option.note}</span>
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
