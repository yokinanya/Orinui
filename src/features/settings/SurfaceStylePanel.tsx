import { useData } from '@/app/data-context';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { isSurfaceStyle, type SurfaceStyle } from '@/domain/appearance';
import { notifyError } from '@/lib/notify';

interface SurfaceOption {
  readonly value: SurfaceStyle;
  readonly label: string;
  readonly note: string;
}

const SURFACE_OPTIONS: readonly SurfaceOption[] = [
  { value: 'glass', label: '通透毛玻璃', note: '柔和透光' },
  { value: 'frosted', label: '温润雾面', note: '沉稳易读' },
  { value: 'minimal', label: '极简发丝框', note: '克制线条' },
  { value: 'elevated', label: '柔和实体卡', note: '立体层次' },
];

export function SurfaceStylePanel() {
  const { settings, updateAppearance } = useData();
  const current = settings.appearance.surfaceStyle;
  const select = (values: readonly string[]) => {
    const next = values[0];
    if (isSurfaceStyle(next) && next !== current) {
      void updateAppearance({ surfaceStyle: next }).catch(notifyError);
    }
  };
  return (
    <ToggleGroup value={[current]} onValueChange={select} aria-label="界面材质" className="grid w-full grid-cols-2 gap-2.5">
      {SURFACE_OPTIONS.map((option) => (
        <ToggleGroupItem key={option.value} value={option.value} aria-label={option.label}
          className="settings-preview-choice h-auto flex-col items-stretch gap-2 rounded-xl border p-2.5 text-left">
          <span aria-hidden="true" className={`surface-sketch surface-sketch-${option.value}`}>
            <span className="surface-sketch-card">
              <span className="surface-sketch-bar" />
              <span className="surface-sketch-sub" />
            </span>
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
