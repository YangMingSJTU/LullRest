import type { ReactNode } from "react";

export function TopTabButton({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-[4px] text-[11.5px] font-medium transition ${
        active
          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-xs"
          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      }`}
    >
      {label}
    </button>
  );
}

export function SectionLabel({ text }: { text: string }) {
  return (
    <div className="mb-1.5 pl-1 text-[10.5px] font-medium tracking-[0.04em] text-[var(--text-tertiary)]">
      {text}
    </div>
  );
}

export function StatCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-0.5 px-2">
      <span className="font-mono text-[15px] font-semibold tabular-nums">{value}</span>
      <span className="text-[10.5px] tracking-[0.02em] text-[var(--text-tertiary)]">{label}</span>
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
      className="flex h-full w-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] border border-transparent bg-[var(--btn-ghost-bg)] text-[11.5px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--card-border)] hover:bg-[var(--btn-ghost-hover)] hover:text-[var(--text-primary)] active:scale-[0.98]"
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
      className={`relative h-[20px] w-[35px] shrink-0 rounded-full transition-colors ${
        checked ? "bg-[var(--btn-primary-bg)]" : "bg-[var(--ring-track)]"
      }`}
    >
      <span
        className={`block h-[14px] w-[14px] rounded-full shadow-xs transition-transform ${
          checked
            ? "translate-x-[18px] bg-white dark:bg-[#121418]"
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
    <div className="flex h-[42px] items-center justify-between px-4">
      <span className="text-[12px]">{label}</span>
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
            className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-[3px] text-[11px] font-medium transition ${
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
