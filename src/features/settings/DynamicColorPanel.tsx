import { useState } from 'react';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { NEUTRAL_SEED } from '@/domain/appearance';
import { ColorPicker } from '@/features/appearance/ColorPicker';
import { useAppearanceActions } from '@/features/settings/appearance-actions';
import { SettingsChoiceField, type ChoiceOption } from '@/features/settings/SettingsChoiceField';

const SOURCE_OPTIONS: readonly ChoiceOption<'follow' | 'locked'>[] = [
  { value: 'follow', label: '跟随背景' },
  { value: 'locked', label: '手动选色' },
];

function SeedField({ seed, onChange }: { readonly seed: string; readonly onChange: (seed: string) => void }) {
  return (
    <Field>
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor="seed-color">主题色</FieldLabel>
        <ColorPicker id="seed-color" label="主题色" value={seed} onChange={onChange} />
      </div>
    </Field>
  );
}

export function DynamicColorPanel() {
  const { appearance, update } = useAppearanceActions();
  const color = appearance.dynamicColor;
  const [seedDraft, setSeedDraft] = useState(color.seed ?? NEUTRAL_SEED);
  const selectSeed = (seed: string) => {
    setSeedDraft(seed);
    update({ dynamicColor: { ...color, mode: 'locked', seed } });
  };
  return (
    <FieldGroup>
      <Field>
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="dynamic-color">启用动态配色</FieldLabel>
          <Switch id="dynamic-color" checked={color.enabled}
            onCheckedChange={(enabled) => update({ dynamicColor: { ...color, enabled } })} />
        </div>
      </Field>
      {color.enabled && (
        <SettingsChoiceField
          responsive
          label="配色来源"
          value={color.mode}
          options={SOURCE_OPTIONS}
          onChange={(mode) => {
            if (mode === 'follow') update({ dynamicColor: { ...color, mode: 'follow', seed: null } });
            if (mode === 'locked') selectSeed(seedDraft);
          }}
        />
      )}
      {color.enabled && color.mode === 'locked' && <SeedField seed={color.seed ?? seedDraft} onChange={selectSeed} />}
    </FieldGroup>
  );
}
