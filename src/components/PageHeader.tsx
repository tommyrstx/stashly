import Link from "next/link";
import { GearIcon, SearchIcon } from "./icons";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex min-h-10 items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[28px] leading-tight font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 hidden text-sm text-muted md:block">{subtitle}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {actions}
        <Link href="/settings" aria-label="Settings" className="flex size-11 items-center justify-center text-soft md:hidden">
          <GearIcon size={22} strokeWidth={1.8} />
        </Link>
      </div>
    </div>
  );
}

export function SearchBar({
  value,
  onChange,
  placeholder,
  trailing,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="mt-4 flex gap-2 md:max-w-xl">
      <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl bg-surface px-3 text-muted">
        <SearchIcon size={18} />
        <input
          data-search
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted"
        />
        <kbd className="hidden rounded-md border border-line-strong px-1.5 text-xs text-faint md:block">/</kbd>
      </label>
      {trailing}
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="mt-16 text-center">
      <p className="text-base font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-xs text-sm text-muted">{body}</p>
    </div>
  );
}

export function matches(q: string, ...fields: (string | null | undefined)[]) {
  if (!q.trim()) return true;
  const needle = q.trim().toLowerCase();
  return fields.some((f) => f?.toLowerCase().includes(needle));
}
