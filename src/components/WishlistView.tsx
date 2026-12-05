"use client";

import { useMemo, useState } from "react";
import { PRIORITIES, PRIORITY_INFO, type Item, type Priority } from "@/lib/types";
import { useShell } from "./AppShell";
import { Card, ItemRow } from "./ItemRow";
import { EmptyState, matches, PageHeader, SearchBar } from "./PageHeader";
import { MoreIcon } from "./icons";
import { Thumb } from "./Thumb";

const DAY = 86_400_000;

function daysLeft(needBy: string | null): number | null {
  if (!needBy) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${needBy}T00:00:00`).getTime() - today.getTime()) / DAY);
}

/** A need-by date within a week moves the item into Now, whatever it was saved as. */
export function effectivePriority(item: Item): Priority {
  const p = item.priority ?? "plan";
  const left = daysLeft(item.need_by);
  return left !== null && left <= 7 ? "now" : p;
}

function metaFor(item: Item) {
  const left = daysLeft(item.need_by);
  const due =
    left === null
      ? null
      : left < 0
        ? "overdue"
        : left === 0
          ? "need today"
          : `need by ${new Date(`${item.need_by}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  return [item.site_name ?? item.domain, due].filter(Boolean).join(" · ");
}

export function WishlistView({ items }: { items: Item[] }) {
  const { openEdit } = useShell();
  const [q, setQ] = useState("");
  const groups = useMemo(() => {
    const visible = items.filter((i) => matches(q, i.title, i.domain, i.site_name));
    return PRIORITIES.map((p) => ({ p, items: visible.filter((i) => effectivePriority(i) === p) }));
  }, [items, q]);

  return (
    <>
      <PageHeader title="Wishlist" subtitle={`${items.length} items · grouped by priority`} />
      <SearchBar value={q} onChange={setQ} placeholder="Search wishlist" />
      {items.length === 0 ? (
        <EmptyState title="Nothing saved yet" body="Tap + (or press ⌘V on desktop) to save your first link." />
      ) : (
        <div className="mt-2 grid items-start gap-x-5 md:mt-7 md:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
          {groups.map(({ p, items: list }) => {
            const info = PRIORITY_INFO[p];
            if (list.length === 0 && q) return null;
            return (
              <section key={p} className="mt-4 md:mt-0">
                <div className="flex h-6 items-center gap-2">
                  <span className="size-2 rounded-full" style={{ background: info.color }} />
                  <h2 className="text-sm font-bold md:text-[15px]" style={{ color: info.color }}>
                    {info.label}
                  </h2>
                  <span className="text-[13px] text-muted">{info.hint}</span>
                  <span className="ml-auto text-[13px] text-muted">{list.length}</span>
                </div>

                {/* Phone: compact rows */}
                <div className="mt-2 md:hidden">
                  {list.length > 0 ? (
                    <Card>
                      {list.map((i) => (
                        <ItemRow key={i.id} item={i} meta={metaFor(i)} right={i.price} />
                      ))}
                    </Card>
                  ) : (
                    <p className="rounded-2xl border border-dashed border-line px-3 py-3 text-[13px] text-faint">Nothing here</p>
                  )}
                </div>

                {/* Desktop: cards */}
                <div className="mt-2.5 hidden flex-col gap-2.5 md:flex">
                  {list.map((i) => (
                    <div key={i.id} className="group relative rounded-[14px] bg-surface p-2.5">
                      <a href={i.url} target="_blank" rel="noreferrer noopener" className="block">
                        <Thumb src={i.image_url} seed={i.domain ?? i.title} className="h-[120px] w-full rounded-[10px]" />
                        <div className="mt-2.5 line-clamp-2 text-sm font-semibold">{i.title}</div>
                        <div className="mt-0.5 flex justify-between gap-2 text-[13px] text-muted">
                          <span className="truncate">{metaFor(i)}</span>
                          {i.price && <span className="shrink-0 font-semibold text-ink">{i.price}</span>}
                        </div>
                      </a>
                      <button
                        aria-label={`Edit ${i.title}`}
                        onClick={() => openEdit(i)}
                        className="absolute top-4 right-4 flex size-8 items-center justify-center rounded-full bg-black/70 text-ink opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
                      >
                        <MoreIcon size={18} />
                      </button>
                    </div>
                  ))}
                  {list.length === 0 && (
                    <p className="rounded-[14px] border border-dashed border-line p-3 text-[13px] text-faint">Nothing here</p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
