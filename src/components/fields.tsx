"use client";

import { PLACE_CATEGORIES, PRIORITIES, PRIORITY_INFO, type Priority, type Section } from "@/lib/types";
import { Chip } from "./Sheet";

export function SectionPicker({ value, onChange }: { value: Section | null; onChange: (s: Section) => void }) {
  const opts: [Section, string][] = [
    ["wishlist", "Wishlist"],
    ["places", "Places"],
    ["vault", "Vault"],
  ];
  return (
    <div className="grid grid-cols-3 gap-1 rounded-[13px] bg-bg p-1">
      {opts.map(([s, label]) => (
        <button
          key={s}
          type="button"
          aria-pressed={value === s}
          onClick={() => onChange(s)}
          className={`h-11 rounded-[10px] text-sm ${value === s ? "bg-ink font-semibold text-black" : "font-medium text-soft"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function PriorityPicker({ value, onChange }: { value: Priority; onChange: (p: Priority) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {PRIORITIES.map((p) => {
        const info = PRIORITY_INFO[p];
        const on = value === p;
        return (
          <button
            key={p}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(p)}
            className={`flex h-[60px] flex-col justify-center gap-0.5 rounded-xl px-3 text-left ${on ? "border-2 bg-raised" : "border border-line-strong"}`}
            style={on ? { borderColor: info.color } : undefined}
          >
            <span className="flex items-center gap-1.5 text-sm font-bold">
              <span className="size-2 rounded-full" style={{ background: info.color }} />
              {info.label}
            </span>
            <span className="text-xs text-muted">{info.hint}</span>
          </button>
        );
      })}
    </div>
  );
}

export function CategoryPicker({ value, onChange }: { value: string | null; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {PLACE_CATEGORIES.map((c) => (
        <Chip key={c} active={value === c} onClick={() => onChange(c)}>
          {c}
        </Chip>
      ))}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className="flex h-11 items-center justify-between gap-3 rounded-xl border border-line px-3 text-sm text-soft">
      <span className="shrink-0">{label}</span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 bg-transparent text-right text-ink outline-none placeholder:text-faint [color-scheme:dark]"
      />
    </label>
  );
}

export function AutoBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex h-[22px] items-center gap-1 rounded-full bg-chip px-2 text-xs font-medium text-soft">
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-accent">
        <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
      </svg>
      {children}
    </span>
  );
}
