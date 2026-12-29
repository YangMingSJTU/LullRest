import type { ReactNode } from "react";

export function BrandMark({ className = "h-[16px] w-[16px]" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.2" stroke="currentColor" strokeWidth="2.1" />
      <circle cx="12" cy="12" r="2.4" fill="currentColor" fillOpacity="0.58" />
    </svg>
  );
}

export function TopTabButton({
  active,
  label,
  onClick,
  dot = false,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  /** Small red badge (e.g. a new version is available). */
  dot?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative shrink-0 whitespace-nowrap rounded-full px-4.5 py-2 text-[13.5px] font-medium transition md:px-3.5 md:py-[5px] md:text-[12.5px] ${
        active
          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-xs"
          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      }`}
    >
      {label}
      {dot && (
        <span className="absolute top-1 right-1.5 h-1.5 w-1.5 rounded-full bg-[#F54A45] md:top-[3px] md:right-1" />
      )}
    </button>
  );
}

export function SectionLabel({ text }: { text: string }) {
  return (
    <div className="mb-2 pl-1 text-[12.5px] font-medium tracking-[0.04em] text-[var(--text-tertiary)] md:mb-1.5 md:text-[11.5px]">
      {text}
    </div>
  );
}

export function PreviewTile({
  icon,
  label,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-full w-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] border border-transparent bg-[var(--btn-ghost-bg)] text-[13.5px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--card-border)] hover:bg-[var(--btn-ghost-hover)] hover:text-[var(--text-primary)] active:scale-[0.98] md:rounded-[8px] md:text-[12.5px]"
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

export function SettingsCard({ children }: { children: ReactNode }) {
  return (
    <div className="lull-card divide-y divide-[var(--divider)] overflow-hidden rounded-[13px]">
      {children}
    </div>
  );
}

export function SwitchControl({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-[26px] w-[44px] shrink-0 rounded-full transition-colors md:h-[22px] md:w-[38px] ${
        checked ? "bg-[var(--btn-primary-bg)]" : "bg-[var(--ring-track)]"
      }`}
    >
      <span
        className={`block h-[20px] w-[20px] rounded-full shadow-xs transition-transform md:h-[16px] md:w-[16px] ${
          checked
            ? "translate-x-[21px] bg-white dark:bg-[#121418] md:translate-x-[19px]"
            : "translate-x-[3px] bg-white"
        }`}
      />
    </button>
  );
}

export function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2 md:min-h-[44px] md:py-1">
      <span className="text-[14.5px] md:text-[13px]">{label}</span>
      <SwitchControl checked={checked} onChange={onChange} />
    </div>
  );
}

export function SegmentedSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (val: string) => void;
}) {
  return (
    <div className="inline-flex rounded-lg bg-[var(--btn-ghost-bg)] p-0.5">
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-[12.5px] font-medium transition md:px-2.5 md:py-1 md:text-[12px] ${
              active
                ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-2xs"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
