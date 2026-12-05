"use client";

import type { Item } from "@/lib/types";
import { useShell } from "./AppShell";
import { MoreIcon } from "./icons";
import { Thumb } from "./Thumb";

/** One saved link. Tapping it opens the link; the ⋯ button edits it. */
export function ItemRow({
  item,
  meta,
  right,
  thumb,
  highlighted,
}: {
  item: Item;
  meta: React.ReactNode;
  right?: React.ReactNode;
  thumb?: React.ReactNode;
  highlighted?: boolean;
}) {
  const { openEdit } = useShell();
  return (
    <div
      className={`flex items-center border-b border-line last:border-b-0 ${highlighted ? "bg-raised shadow-[inset_0_0_0_1.5px_var(--color-accent)]" : ""}`}
    >
      <a
        href={item.url}
        target="_blank"
        rel="noreferrer noopener"
        className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 hover:bg-raised/60"
      >
        {thumb ?? <Thumb src={item.image_url} seed={item.domain ?? item.title} />}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold">{item.title}</div>
          <div className="mt-0.5 truncate text-[13px] text-muted">{meta}</div>
        </div>
        {right && <div className="shrink-0 text-sm font-semibold">{right}</div>}
      </a>
      <button
        aria-label={`Edit ${item.title}`}
        onClick={() => openEdit(item)}
        className="flex h-11 w-11 shrink-0 items-center justify-center text-faint hover:text-ink"
      >
        <MoreIcon size={20} />
      </button>
    </div>
  );
}

export function Card({ children }: { children: React.ReactNode }) {
  return <div className="overflow-hidden rounded-2xl bg-surface">{children}</div>;
}

export function timeAgo(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  const m = s / 60;
  if (m < 60) return `${Math.floor(m)}m ago`;
  const h = m / 60;
  if (h < 24) return `${Math.floor(h)}h ago`;
  const d = h / 24;
  if (d < 7) return `${Math.floor(d)}d ago`;
  if (d < 30) return `${Math.floor(d / 7)}w ago`;
  if (d < 365) return `${Math.floor(d / 30)}mo ago`;
  return `${Math.floor(d / 365)}y ago`;
}
