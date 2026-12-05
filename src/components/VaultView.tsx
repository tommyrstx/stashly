"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { lockVault, touchVault } from "@/app/actions";
import type { Item } from "@/lib/types";
import { useShell } from "./AppShell";
import { Card, ItemRow, timeAgo } from "./ItemRow";
import { CheckIcon, ExternalIcon, FilterIcon, LockIcon, MoreIcon, SearchIcon, XIcon } from "./icons";
import { EmptyState, matches, PageHeader, SearchBar } from "./PageHeader";
import { Chip, PrimaryButton, SectionLabel, Sheet } from "./Sheet";
import { Thumb } from "./Thumb";

const IDLE_MS = 5 * 60 * 1000;
const TOP_CHIPS = 8;

/** Keeps the Vault open while you use it, and locks it after 5 minutes of no activity. */
function useAutoLock(onLock: () => void) {
  const last = useRef(0);
  const lastTouch = useRef(0);
  useEffect(() => {
    last.current = Date.now();
    lastTouch.current = Date.now();
    const activity = () => {
      last.current = Date.now();
      if (Date.now() - lastTouch.current > 60_000) {
        lastTouch.current = Date.now();
        void touchVault().then((r) => r.ok && !r.data.unlocked && onLock());
      }
    };
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    for (const e of events) window.addEventListener(e, activity, { passive: true });
    const timer = setInterval(() => {
      if (Date.now() - last.current > IDLE_MS) onLock();
    }, 15_000);
    // Leaving the app for a while also locks it.
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - last.current > IDLE_MS) onLock();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      for (const e of events) window.removeEventListener(e, activity);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [onLock]);
}

export function VaultView({ items }: { items: Item[] }) {
  const router = useRouter();
  const { openEdit } = useShell();
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sheet, setSheet] = useState(false);
  const [platformQuery, setPlatformQuery] = useState("");
  const [, start] = useTransition();

  const lock = useMemo(
    () => () =>
      start(async () => {
        await lockVault();
        router.refresh();
      }),
    [router],
  );
  useAutoLock(lock);

  // Platforms come from the links themselves: they appear as you save and disappear when emptied.
  const platforms = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of items) {
      const p = i.platform ?? "Other";
      m.set(p, (m.get(p) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [items]);

  const visible = items.filter(
    (i) => (selected.size === 0 || selected.has(i.platform ?? "Other")) && matches(q, i.title, i.platform, i.domain),
  );
  const toggle = (p: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(p)) n.delete(p);
      else n.add(p);
      return n;
    });
  const showFilter = platforms.length >= 2;
  const hidden = platforms.slice(TOP_CHIPS);
  const hiddenSelected = hidden.filter(([p]) => selected.has(p)).length;

  const lockButton = (
    <button
      onClick={lock}
      aria-label="Lock Vault now"
      className="flex h-11 items-center gap-2 rounded-xl px-2.5 text-soft md:border md:border-line-strong md:px-3.5 md:text-sm md:font-medium md:text-ink"
    >
      <LockIcon size={20} strokeWidth={1.8} />
      <span className="hidden md:inline">Lock now</span>
    </button>
  );

  return (
    <>
      <PageHeader title="Vault" subtitle={`${items.length} links · locks after 5 minutes idle`} actions={lockButton} />
      <SearchBar
        value={q}
        onChange={setQ}
        placeholder="Search vault"
        trailing={
          showFilter && (
            <button
              aria-label="Filter by platform"
              onClick={() => setSheet(true)}
              className="relative flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface md:hidden"
            >
              <FilterIcon size={20} />
              {selected.size > 0 && (
                <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-black">
                  {selected.size}
                </span>
              )}
            </button>
          )
        }
      />

      {/* Phone: active platform tags */}
      {selected.size > 0 && (
        <div className="mt-3 flex gap-2 overflow-x-auto md:hidden">
          {[...selected].map((p) => (
            <button
              key={p}
              onClick={() => toggle(p)}
              aria-label={`Remove filter ${p}`}
              className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-chip pr-2 pl-3 text-[13px] font-medium"
            >
              {p}
              <XIcon size={14} />
            </button>
          ))}
          <button onClick={() => setSelected(new Set())} className="h-8 shrink-0 px-2 text-[13px] text-muted">
            Clear
          </button>
        </div>
      )}

      {/* Desktop: top platforms as chips, the rest under More */}
      {showFilter && (
        <div className="mt-5 hidden flex-wrap gap-2 md:flex">
          <Chip active={selected.size === 0} count={items.length} onClick={() => setSelected(new Set())}>
            All
          </Chip>
          {platforms.slice(0, TOP_CHIPS).map(([p, n]) => (
            <Chip key={p} active={selected.has(p)} count={n} onClick={() => toggle(p)}>
              {p}
            </Chip>
          ))}
          {hidden.length > 0 && (
            <Chip active={hiddenSelected > 0} onClick={() => setSheet(true)}>
              More {hiddenSelected > 0 ? `· ${hiddenSelected}` : `(${hidden.length})`}
            </Chip>
          )}
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState title="The Vault is empty" body="Links you save here stay behind your PIN." />
      ) : visible.length === 0 ? (
        <EmptyState title="No matches" body="Try another platform or search." />
      ) : (
        <>
          <div className="mt-4 md:hidden">
            <Card>
              {visible.map((i) => (
                <ItemRow key={i.id} item={i} meta={`${i.platform ?? "Other"} · ${timeAgo(i.created_at)}`} />
              ))}
            </Card>
          </div>
          <div className="mt-5 hidden overflow-x-auto rounded-2xl border border-chip bg-panel md:block">
            <table className="w-full min-w-[560px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold tracking-wider text-muted uppercase">
                  <th className="border-b border-line px-3 py-2.5">Link</th>
                  <th className="border-b border-line px-3 py-2.5">Platform</th>
                  <th className="border-b border-line px-3 py-2.5">Saved</th>
                  <th className="border-b border-line px-3 py-2.5">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((i) => (
                  <tr key={i.id} className="hover:bg-surface">
                    <td className="border-b border-[#1a1a1a] px-3 py-2.5">
                      <a href={i.url} target="_blank" rel="noreferrer noopener" className="flex items-center gap-3">
                        <Thumb src={i.image_url} seed={i.domain ?? i.title} className="h-10 w-16 rounded-lg" />
                        <span className="line-clamp-1 font-semibold">{i.title}</span>
                      </a>
                    </td>
                    <td className="border-b border-[#1a1a1a] px-3 py-2.5 text-soft">{i.platform ?? "Other"}</td>
                    <td className="border-b border-[#1a1a1a] px-3 py-2.5 whitespace-nowrap text-muted">{timeAgo(i.created_at)}</td>
                    <td className="border-b border-[#1a1a1a] px-3 py-2.5 text-right whitespace-nowrap">
                      <a
                        href={i.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        aria-label={`Open ${i.title}`}
                        className="inline-flex size-9 items-center justify-center text-accent"
                      >
                        <ExternalIcon size={16} />
                      </a>
                      <button
                        aria-label={`Edit ${i.title}`}
                        onClick={() => openEdit(i)}
                        className="inline-flex size-9 items-center justify-center text-faint hover:text-ink"
                      >
                        <MoreIcon size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {sheet && (
        <Sheet
          title="Platforms"
          onClose={() => setSheet(false)}
          headerAction={
            <button onClick={() => setSelected(new Set())} className="h-11 px-1 text-[15px] font-medium text-muted">
              Reset
            </button>
          }
          footer={<PrimaryButton onClick={() => setSheet(false)}>Show {visible.length} links</PrimaryButton>}
        >
          {platforms.length > TOP_CHIPS && (
            <label className="mt-1 flex h-11 items-center gap-2 rounded-xl bg-bg px-3 text-muted">
              <SearchIcon size={16} />
              <input
                value={platformQuery}
                onChange={(e) => setPlatformQuery(e.target.value)}
                placeholder="Find a platform"
                aria-label="Find a platform"
                className="min-w-0 flex-1 bg-transparent text-ink outline-none"
              />
            </label>
          )}
          <SectionLabel>Platform</SectionLabel>
          <div className="flex flex-col">
            {platforms
              .filter(([p]) => matches(platformQuery, p))
              .map(([p, n]) => {
                const on = selected.has(p);
                return (
                  <button
                    key={p}
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => toggle(p)}
                    className="flex h-[52px] items-center gap-3 border-b border-line text-left last:border-b-0"
                  >
                    <span className="flex size-8 items-center justify-center rounded-lg bg-line text-[13px] font-semibold text-soft">
                      {p.charAt(0).toUpperCase()}
                    </span>
                    <span className="flex-1 text-[15px] font-medium">{p}</span>
                    <span className="text-[13px] text-muted">{n}</span>
                    <span
                      className={`flex size-6 items-center justify-center rounded-[7px] ${on ? "bg-accent text-black" : "border-2 border-[#525252]"}`}
                    >
                      {on && <CheckIcon size={16} strokeWidth={2.6} />}
                    </span>
                  </button>
                );
              })}
          </div>
          <p className="mt-2 mb-2 text-xs text-muted">Platforms are detected from each link automatically.</p>
        </Sheet>
      )}
    </>
  );
}
