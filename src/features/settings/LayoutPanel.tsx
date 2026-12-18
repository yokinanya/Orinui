import type { ReactNode } from 'react';

import { useData } from '@/app/data-context';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import type { LayoutConfig, SlotId } from '@/domain/layout';
import type { OpenTarget } from '@/domain/settings';
import { ClockSettingsPanel } from '@/features/settings/ClockSettingsPanel';
import { SettingsChoiceField, type ChoiceOption } from '@/features/settings/SettingsChoiceField';
import { SettingsSection } from '@/features/settings/SettingsSection';
import { SettingsSwitchField } from '@/features/settings/SettingsSwitchField';
import { notifyError } from '@/lib/notify';

const WIDTH_OPTIONS: readonly ChoiceOption<LayoutConfig['pageWidth']>[] = [
  { value: 'compact', label: '紧凑' }, { value: 'standard', label: '标准' }, { value: 'wide', label: '宽阔' },
];
const GAP_OPTIONS: readonly ChoiceOption<LayoutConfig['regionSpacing']>[] = [
  { value: 'compact', label: '紧凑' }, { value: 'standard', label: '标准' }, { value: 'relaxed', label: '宽松' },
];
const COLUMN_OPTIONS: readonly ChoiceOption<'4' | '6' | '8'>[] = [
  { value: '4', label: '4 列' }, { value: '6', label: '6 列' }, { value: '8', label: '8 列' },
];
const TARGET_OPTIONS: readonly ChoiceOption<OpenTarget>[] = [
  { value: 'current-tab', label: '当前页' }, { value: 'new-tab', label: '新标签页' },
];

const STAGE_SLOTS: readonly { readonly id: SlotId; readonly label: string }[] = [
  { id: 'clock', label: '显示时钟' },
  { id: 'search', label: '显示搜索框' },
  { id: 'shortcuts', label: '显示网站宫格' },
];

function LayoutSection({ id, title, children }: { readonly id: string; readonly title: string; readonly children: ReactNode }) {
  return (
    <SettingsSection title={title}>
      <div id={id} className="w-full min-w-0">{children}</div>
    </SettingsSection>
  );
}

/** 居中主舞台尺寸、宫格列数与模块显隐；小组件与收藏夹独立收在右下角抽屉。 */
function PageSettings() {
  const { settings, updateLayout, resetLayout } = useData();
  const { layout } = settings;
  const update = (patch: Partial<LayoutConfig>) => void updateLayout(patch).catch(notifyError);

  const toggleSlot = (slot: SlotId, visible: boolean) => {
    const nextHidden = visible
      ? layout.hidden.filter((item) => item !== slot)
      : layout.hidden.includes(slot) ? layout.hidden : [...layout.hidden, slot];
    update({ hidden: nextHidden });
  };

  return (
    <LayoutSection id="layout-page-heading" title="宫格与模块">
      <FieldGroup className="gap-4">
        <SettingsChoiceField
          responsive
          label="宫格列数"
          value={String(layout.columns) as '4' | '6' | '8'}
          options={COLUMN_OPTIONS}
          onChange={(value) => update({ columns: Number(value) as LayoutConfig['columns'] })}
        />
        <SettingsChoiceField responsive label="页面宽度" value={layout.pageWidth} options={WIDTH_OPTIONS}
          onChange={(pageWidth) => update({ pageWidth })} />
        <SettingsChoiceField responsive label="区域间距" value={layout.regionSpacing} options={GAP_OPTIONS}
          onChange={(regionSpacing) => update({ regionSpacing })} />
        <div className="flex flex-col gap-1 border-t border-border/45 pt-3">
          {STAGE_SLOTS.map(({ id, label }) => (
            <SettingsSwitchField
              key={id}
              label={label}
              checked={!layout.hidden.includes(id)}
              onChange={(checked) => toggleSlot(id, checked)}
            />
          ))}
        </div>
        <div className="border-t border-border/45 pt-3">
          <Button type="button" variant="outline" size="sm"
            onClick={() => void resetLayout().catch(notifyError)}>
            恢复默认布局
          </Button>
        </div>
      </FieldGroup>
    </LayoutSection>
  );
}

function WebsiteSettings() {
  const { settings, updateShortcutPreferences } = useData();
  const { shortcuts } = settings;
  const updateShortcut = (patch: Partial<typeof shortcuts>) => void updateShortcutPreferences(patch).catch(notifyError);
  return (
    <LayoutSection id="layout-shortcuts-heading" title="网站">
      <FieldGroup className="gap-4">
        <SettingsChoiceField responsive label="网站打开方式" value={shortcuts.openTarget} options={TARGET_OPTIONS}
          onChange={(openTarget) => updateShortcut({ openTarget })} />
      </FieldGroup>
    </LayoutSection>
  );
}

export function LayoutPanel() {
  const { settings } = useData();
  const clockHidden = settings.layout.hidden.includes('clock');
  return (
    <div className="settings-columns settings-layout-columns grid items-start gap-4 pb-2">
      <div className="flex min-w-0 flex-col gap-4">
        <PageSettings />
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <SettingsSection
          title="时钟"
          description={clockHidden ? '主页当前已隐藏时钟，开启「显示时钟」后生效。' : undefined}
        >
          <div id="layout-clock-heading" className={clockHidden ? 'w-full min-w-0 opacity-65' : 'w-full min-w-0'}>
            <ClockSettingsPanel />
          </div>
        </SettingsSection>
        <WebsiteSettings />
      </div>
    </div>
  );
}
