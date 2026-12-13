import type { ReactNode } from 'react';

interface SettingsSectionProps {
  readonly title: string;
  readonly description?: string;
  readonly children: ReactNode;
}

export function SettingsSection({ title, description, children }: SettingsSectionProps) {
  return (
    <section aria-label={title} className="settings-section flex min-w-0 flex-col gap-4 rounded-2xl border border-border/55 bg-background/55 p-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.06)] sm:p-5">
      <header className="flex flex-col gap-1">
        <h3 className="text-[15px] font-medium tracking-tight">{title}</h3>
        {description && <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>}
      </header>
      {children}
    </section>
  );
}
