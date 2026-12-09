"use client";

import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { bulkDelete, bulkMove, bulkUpdate } from "@/app/actions";
import { PRIORITIES, PRIORITY_INFO, type Category, type Item, type Priority, type Section } from "@/lib/types";
import { priceValue } from "@/lib/wishcats";
import { useShell } from "./AppShell";
import { CategoryChooser } from "./CategoryChooser";
import { CheckIcon, FilterIcon, MoreIcon, XIcon } from "./icons";
import { EmptyState, matches, PageHeader, SearchBar } from "./PageHeader";
import { Chip, PrimaryButton, SectionLabel, Sheet } from "./Sheet";
import { Thumb } from "./Thumb";

const DAY = 86_400_000;
/** When the last drag ended, so the click that follows dropping a card doesn't open its link. */
let lastDragEnd = 0;
type GroupBy = "priority" | "category" | "none";
type SortBy = "newest" | "price-asc" | "price-desc" | "name";
interface Prefs {
  groupBy: GroupBy;
  sort: SortBy;
  pri: Priority[];
  cat: string[]; // category ids, "none" for items without one
}
const DEFAULT_PREFS: Prefs = { groupBy: "priority", sort: "newest", pri: [], cat: [] };
const PREFS_KEY = "stashly.wishlist.view";

function daysLeft(needBy: string | null): number | null {
  if (!needBy) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${needBy}T00:00:00`).getTime() - today.getTime()) / DAY);
}

/** A need-by date within a week moves an item into Now, unless you placed it yourself. */
export function effectivePriority(item: Item): Priority {
  const p = item.priority ?? "plan";
  if (item.priority_locked) return p;
  const left = daysLeft(item.need_by);
  return left !== null && left <= 7 ? "now" : p;
}

function dueText(item: Item) {
  const left = daysLeft(item.need_by);
  if (left === null) return null;
  if (left < 0) return "overdue";
  if (left === 0) return "need today";
  return `need by ${new Date(`${item.need_by}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

interface Group {
  key: string; // "now", a category id, "none" or "all"
  label: string;
  hint?: string;
  color: string;
  items: Item[];
}

function sortItems(items: Item[], sort: SortBy) {
  const list = [...items];
  if (sort === "name") list.sort((a, b) => a.title.localeCompare(b.title));
  else if (sort === "price-asc" || sort === "price-desc") {
    const dir = sort === "price-asc" ? 1 : -1;
    list.sort((a, b) => {
      const pa = priceValue(a.price);
      const pb = priceValue(b.price);
      if (pa === null) return pb === null ? 0 : 1;
      if (pb === null) return -1;
      return (pa - pb) * dir;
    });
  } else list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return list;
}

// ---------- one item ----------

interface RowProps {
  item: Item;
  categoryName: string | null;
  showPriority: boolean;
  selecting: boolean;
  selected: boolean;
  onSelect: (item: Item, shift: boolean) => void;
  draggable: boolean;
  variant: "row" | "card";
  overlay?: boolean;
}

function Meta({ item, categoryName, showPriority }: { item: Item; categoryName: string | null; showPriority: boolean }) {
  const p = effectivePriority(item);
  return (
    <>
      {showPriority && (
        <>
          <span style={{ color: PRIORITY_INFO[p].color }}>●</span> {PRIORITY_INFO[p].label} ·{" "}
        </>
      )}
      {[!showPriority ? categoryName : null, item.site_name ?? item.domain, dueText(item)].filter(Boolean).join(" · ")}
    </>
  );
}

function ItemView({ item, categoryName, showPriority, selecting, selected, onSelect, draggable, variant, overlay }: RowProps) {
  const { openEdit } = useShell();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: item.id, disabled: !draggable || overlay });
  // Only the pointer listeners: the link keeps being a link for screen readers and keyboards.
  void attributes;
  const dragProps = draggable && !overlay ? { ...listeners } : {};
  const check = selecting && (
    <span
      aria-hidden="true"
      className={`flex size-6 shrink-0 items-center justify-center rounded-full ${selected ? "bg-accent text-black" : "border-2 border-[#525252]"}`}
    >
      {selected && <CheckIcon size={15} strokeWidth={2.8} />}
    </span>
  );
  const body =
    variant === "row" ? (
      <>
        {check}
        <Thumb src={item.image_url} seed={item.domain ?? item.title} className="size-[84px] rounded-xl" />
        <div className="flex min-h-[84px] min-w-0 flex-1 flex-col justify-between py-0.5">
          <div className="line-clamp-2 text-sm leading-snug font-semibold">{item.title}</div>
          <div className="truncate text-xs text-muted">
            <Meta item={item} categoryName={categoryName} showPriority={showPriority} />
          </div>
          <div className="text-sm font-bold">{item.price ?? <span className="font-normal text-faint">No price</span>}</div>
        </div>
      </>
    ) : (
      <>
        <Thumb src={item.image_url} seed={item.domain ?? item.title} className="h-[120px] w-full rounded-[10px]" />
        <div className="mt-2.5 line-clamp-2 text-sm font-semibold">{item.title}</div>
        <div className="mt-0.5 flex justify-between gap-2 text-[13px] text-muted">
          <span className="truncate">
            <Meta item={item} categoryName={categoryName} showPriority={showPriority} />
          </span>
          {item.price && <span className="shrink-0 font-semibold text-ink">{item.price}</span>}
        </div>
        {check && <span className="absolute top-4 left-4">{check}</span>}
      </>
    );

  const base =
    variant === "row"
      ? `flex items-center gap-3 py-2.5 pl-3 ${selecting ? "pr-3" : ""} ${selected ? "bg-raised" : ""}`
      : `relative block rounded-[14px] bg-surface p-2.5 ${selected ? "shadow-[inset_0_0_0_2px_var(--color-accent)]" : ""}`;
  const lifted = overlay ? "rotate-[-2deg] scale-[1.03] shadow-[0_18px_40px_rgba(0,0,0,0.7),0_0_0_1.5px_var(--color-accent)] rounded-[14px] bg-raised" : "";
  // Long-pressing a link on iPhone would open its preview menu instead of starting the drag.
  const noCallout = "select-none [-webkit-touch-callout:none]";

  return (
    <div
      ref={setNodeRef}
      className={`group relative ${variant === "row" ? "flex items-center border-b border-line last:border-b-0" : ""} ${isDragging ? "opacity-30" : ""} ${lifted}`}
    >
      {selecting ? (
        <button
          type="button"
          aria-pressed={selected}
          onClick={(e) => onSelect(item, e.shiftKey)}
          className={`${base} w-full min-w-0 flex-1 text-left`}
        >
          {body}
        </button>
      ) : (
        <a
          href={item.url}
          target="_blank"
          rel="noreferrer noopener"
          draggable={false}
          {...dragProps}
          onClick={(e) => {
            if (Date.now() - lastDragEnd < 400) e.preventDefault();
          }}
          className={`${base} min-w-0 flex-1 ${noCallout} ${variant === "row" ? "hover:bg-raised/60" : ""}`}
        >
          {body}
        </a>
      )}
      {!selecting && !overlay && (
        <button
          aria-label={`Edit ${item.title}`}
          onClick={() => openEdit(item)}
          className={
            variant === "row"
              ? "flex h-11 w-11 shrink-0 items-center justify-center self-end text-faint hover:text-ink"
              : "absolute top-4 right-4 flex size-8 items-center justify-center rounded-full bg-black/70 text-ink opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
          }
        >
          <MoreIcon size={variant === "row" ? 20 : 18} />
        </button>
      )}
    </div>
  );
}

// ---------- a group (phone section / desktop column) ----------

function GroupView({ group, droppable, children, isOver }: { group: Group; droppable: boolean; children: React.ReactNode; isOver?: boolean }) {
  const { setNodeRef, isOver: over } = useDroppable({ id: `group:${group.key}`, disabled: !droppable });
  const active = droppable && (isOver ?? over);
  return (
    <section
      ref={setNodeRef}
      className={`mt-4 min-w-0 rounded-2xl transition-colors md:mt-0 ${active ? "bg-[#0d1f18] outline-2 outline-offset-4 outline-accent outline-dashed" : ""}`}
    >
      <div className="flex h-6 items-center gap-2">
        {group.color !== "none" && <span className="size-2 rounded-full" style={{ background: group.color }} />}
        <h2 className="truncate text-sm font-bold md:text-[15px]" style={{ color: group.color === "none" ? undefined : group.color }}>
          {group.label}
        </h2>
        {group.hint && <span className="hidden truncate text-[13px] text-muted sm:inline">{group.hint}</span>}
        <span className="ml-auto text-[13px] text-muted">{active ? "Drop here" : group.items.length}</span>
      </div>
      {children}
    </section>
  );
}

// ---------- the page ----------

export function WishlistView({ items: serverItems }: { items: Item[] }) {
  const router = useRouter();
  const { categories, toast } = useShell();
  const [items, setItems] = useState(serverItems);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [q, setQ] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sheet, setSheet] = useState<null | "priority" | "category" | "move">(null);
  const [bulkCategory, setBulkCategory] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);
  const [pending, start] = useTransition();
  const lastPicked = useRef<string | null>(null);

  // Keep the local copy in step with the server after every save.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing with fresh server data
  useEffect(() => setItems(serverItems), [serverItems]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PREFS_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring saved view settings once
      if (saved) setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(saved) });
    } catch {
      /* ignore broken saved settings */
    }
    const mq = window.matchMedia("(min-width: 768px)");
    setIsDesktop(mq.matches);
    const onChange = () => setIsDesktop(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const updatePrefs = (p: Partial<Prefs>) =>
    setPrefs((cur) => {
      const next = { ...cur, ...p };
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      return next;
    });

  const catName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const visible = useMemo(() => {
    const list = items.filter(
      (i) =>
        (!prefs.pri.length || prefs.pri.includes(effectivePriority(i))) &&
        (!prefs.cat.length || prefs.cat.includes(i.category_id ?? "none")) &&
        matches(q, i.title, i.domain, i.site_name, i.category_id ? catName.get(i.category_id) : null),
    );
    return sortItems(list, prefs.sort);
  }, [items, prefs, q, catName]);

  const groups: Group[] = useMemo(() => {
    if (prefs.groupBy === "priority") {
      return PRIORITIES.map((p) => ({
        key: p,
        label: PRIORITY_INFO[p].label,
        hint: PRIORITY_INFO[p].hint,
        color: PRIORITY_INFO[p].color,
        items: visible.filter((i) => effectivePriority(i) === p),
      }));
    }
    if (prefs.groupBy === "category") {
      const cats: Group[] = categories.map((c: Category) => ({
        key: c.id,
        label: c.name,
        color: "none",
        items: visible.filter((i) => i.category_id === c.id),
      }));
      const uncategorised = visible.filter((i) => !i.category_id || !catName.has(i.category_id));
      // Empty categories are hidden unless you're dragging (so you can drop into them).
      return [...cats, { key: "none", label: "No category", color: "none", items: uncategorised }].filter(
        (g) => g.items.length > 0 || dragId !== null || g.key === "none",
      );
    }
    return [{ key: "all", label: "All items", color: "none", items: visible }];
  }, [prefs.groupBy, visible, categories, catName, dragId]);

  // ----- moving items -----

  function apply(ids: string[], patch: { priority?: Priority; category_id?: string | null }, label: string) {
    setItems((cur) =>
      cur.map((i) => (ids.includes(i.id) ? { ...i, ...patch, ...(patch.priority ? { priority_locked: true } : {}) } : i)),
    );
    start(async () => {
      const res = await bulkUpdate(ids, patch);
      if (!res.ok) {
        toast({ text: res.error });
        setItems(serverItems);
        return;
      }
      toast({ text: label });
      router.refresh();
    });
  }

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Press and hold to pick an item up on a phone; a quick swipe still scrolls.
    useSensor(TouchSensor, { activationConstraint: { delay: 280, tolerance: 8 } }),
  );
  const canDrag = !selecting && prefs.groupBy !== "none";

  function onDragStart(e: DragStartEvent) {
    setDragId(String(e.active.id));
    navigator.vibrate?.(10);
  }
  function onDragEnd(e: DragEndEvent) {
    setDragId(null);
    lastDragEnd = Date.now();
    const over = e.over?.id ? String(e.over.id).replace(/^group:/, "") : null;
    const item = items.find((i) => i.id === e.active.id);
    if (!over || !item) return;
    if (prefs.groupBy === "priority") {
      const p = over as Priority;
      if (p !== effectivePriority(item)) apply([item.id], { priority: p }, `Moved to ${PRIORITY_INFO[p].label}`);
    } else if (prefs.groupBy === "category") {
      const cat = over === "none" ? null : over;
      if (cat !== (item.category_id ?? null)) apply([item.id], { category_id: cat }, cat ? `Moved to ${catName.get(cat)}` : "Category removed");
    }
  }

  // ----- selecting -----

  function onSelect(item: Item, shift: boolean) {
    setSelected((cur) => {
      const next = new Set(cur);
      if (shift && lastPicked.current) {
        // Shift-click on a computer selects everything between the last pick and this one.
        const flat = groups.flatMap((g) => g.items.map((i) => i.id));
        const a = flat.indexOf(lastPicked.current);
        const b = flat.indexOf(item.id);
        if (a >= 0 && b >= 0) for (const id of flat.slice(Math.min(a, b), Math.max(a, b) + 1)) next.add(id);
      } else if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
    lastPicked.current = item.id;
  }
  function endSelect() {
    setSelecting(false);
    setSelected(new Set());
    setConfirmDelete(false);
    setSheet(null);
  }
  const ids = [...selected];

  const activeFilters = [
    ...prefs.pri.map((p) => ({ key: `p:${p}`, label: PRIORITY_INFO[p].label, remove: () => updatePrefs({ pri: prefs.pri.filter((x) => x !== p) }) })),
    ...prefs.cat.map((c) => ({
      key: `c:${c}`,
      label: c === "none" ? "No category" : (catName.get(c) ?? "Category"),
      remove: () => updatePrefs({ cat: prefs.cat.filter((x) => x !== c) }),
    })),
  ];
  const dragged = dragId ? items.find((i) => i.id === dragId) : null;
  const showPriorityInMeta = prefs.groupBy !== "priority";
  const pill = "h-[34px] rounded-full border border-line-strong bg-surface pl-3 pr-2 text-[13px] font-medium text-ink outline-none";

  return (
    <>
      {selecting ? (
        <div className="flex min-h-10 items-center justify-between">
          <h1 className="text-[28px] leading-tight font-bold tracking-tight">{selected.size} selected</h1>
          <button onClick={endSelect} className="h-11 px-1 text-base font-semibold text-accent">
            Done
          </button>
        </div>
      ) : (
        <PageHeader
          title="Wishlist"
          subtitle={`${items.length} items`}
          actions={
            items.length > 0 && (
              <button onClick={() => setSelecting(true)} className="h-11 px-2 text-[15px] font-semibold text-accent">
                Select
              </button>
            )
          }
        />
      )}

      {!selecting && (
        <SearchBar
          value={q}
          onChange={setQ}
          placeholder="Search wishlist"
          trailing={
            <button
              aria-label="Filter"
              onClick={() => setFilterOpen(true)}
              className="relative flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface"
            >
              <FilterIcon size={20} />
              {activeFilters.length > 0 && (
                <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-black">
                  {activeFilters.length}
                </span>
              )}
            </button>
          }
        />
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {selecting ? (
          <>
            <Chip onClick={() => setSelected(new Set(visible.map((i) => i.id)))}>Select all</Chip>
            <Chip onClick={() => setSelected(new Set())}>Clear</Chip>
          </>
        ) : (
          <>
            <label className="sr-only" htmlFor="wl-group">
              Group by
            </label>
            <select id="wl-group" value={prefs.groupBy} onChange={(e) => updatePrefs({ groupBy: e.target.value as GroupBy })} className={pill}>
              <option value="priority">Group: Priority</option>
              <option value="category">Group: Category</option>
              <option value="none">Group: None</option>
            </select>
            <label className="sr-only" htmlFor="wl-sort">
              Sort
            </label>
            <select id="wl-sort" value={prefs.sort} onChange={(e) => updatePrefs({ sort: e.target.value as SortBy })} className={pill}>
              <option value="newest">Sort: Newest</option>
              <option value="price-asc">Sort: Price ↑</option>
              <option value="price-desc">Sort: Price ↓</option>
              <option value="name">Sort: Name</option>
            </select>
            {activeFilters.map((f) => (
              <button
                key={f.key}
                onClick={f.remove}
                aria-label={`Remove filter ${f.label}`}
                className="flex h-8 items-center gap-1 rounded-full bg-chip pr-2 pl-3 text-[13px] font-medium"
              >
                {f.label}
                <XIcon size={14} />
              </button>
            ))}
          </>
        )}
      </div>
      {canDrag && items.length > 0 && (
        <p className="mt-2 text-xs text-faint">
          {isDesktop ? "Drag cards between columns to move them." : "Press and hold an item, then drag it to another group."}
        </p>
      )}

      {items.length === 0 ? (
        <EmptyState title="Nothing saved yet" body="Tap + (or press ⌘V on desktop) to save your first link." />
      ) : visible.length === 0 ? (
        <EmptyState title="No matches" body="Try another search or filter." />
      ) : (
        <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragId(null)}>
          <div
            className={`mt-1 pb-24 md:mt-5 ${
              prefs.groupBy === "none"
                ? "md:grid md:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] md:gap-4"
                : "grid grid-cols-[minmax(0,1fr)] items-start gap-x-5 md:grid-flow-col md:grid-cols-none md:auto-cols-[minmax(240px,1fr)] md:overflow-x-auto md:pb-28"
            }`}
          >
            {groups.map((g) => {
              const list = g.items.map((i) => (
                <ItemView
                  key={i.id}
                  item={i}
                  categoryName={i.category_id ? (catName.get(i.category_id) ?? null) : null}
                  showPriority={showPriorityInMeta}
                  selecting={selecting}
                  selected={selected.has(i.id)}
                  onSelect={onSelect}
                  draggable={canDrag}
                  variant={isDesktop ? "card" : "row"}
                />
              ));
              if (prefs.groupBy === "none") {
                return isDesktop ? (
                  <div key={g.key} className="contents">
                    {list}
                  </div>
                ) : (
                  <div key={g.key} className="mt-3 overflow-hidden rounded-2xl bg-surface">
                    {list}
                  </div>
                );
              }
              return (
                <GroupView key={g.key} group={g} droppable={canDrag}>
                  {isDesktop ? (
                    <div className="mt-2.5 flex min-h-20 flex-col gap-2.5">
                      {list}
                      {g.items.length === 0 && (
                        <p className="rounded-[14px] border border-dashed border-line p-3 text-[13px] text-faint">Nothing here</p>
                      )}
                    </div>
                  ) : g.items.length > 0 ? (
                    <div className="mt-2 overflow-hidden rounded-2xl bg-surface">{list}</div>
                  ) : (
                    <p className="mt-2 rounded-2xl border border-dashed border-line px-3 py-3 text-[13px] text-faint">Nothing here</p>
                  )}
                </GroupView>
              );
            })}
          </div>
          <DragOverlay dropAnimation={null}>
            {dragged && (
              <ItemView
                item={dragged}
                categoryName={dragged.category_id ? (catName.get(dragged.category_id) ?? null) : null}
                showPriority={showPriorityInMeta}
                selecting={false}
                selected={false}
                onSelect={() => {}}
                draggable={false}
                variant={isDesktop ? "card" : "row"}
                overlay
              />
            )}
          </DragOverlay>
        </DndContext>
      )}

      {/* Actions for selected items: replaces the tab bar on a phone, floats on a computer. */}
      {selecting && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-50 grid grid-cols-4 border-t border-line bg-panel px-3 pt-1.5 md:inset-x-auto md:bottom-6 md:left-1/2 md:flex md:-translate-x-1/2 md:gap-1 md:rounded-2xl md:border-0 md:bg-chip md:p-2 md:shadow-[0_16px_40px_rgba(0,0,0,0.6)]">
          {(
            [
              ["Priority", () => setSheet("priority")],
              ["Category", () => setSheet("category")],
              ["Move to…", () => setSheet("move")],
            ] as const
          ).map(([label, onClick]) => (
            <button
              key={label}
              disabled={!selected.size || pending}
              onClick={onClick}
              className="h-12 rounded-xl text-[13px] font-semibold text-ink disabled:text-faint md:h-10 md:bg-[#2a2a2a] md:px-4 md:text-sm"
            >
              {label}
            </button>
          ))}
          <button
            disabled={!selected.size || pending}
            onClick={() => {
              if (!confirmDelete) return setConfirmDelete(true);
              start(async () => {
                const res = await bulkDelete(ids);
                if (!res.ok) return toast({ text: res.error });
                setItems((cur) => cur.filter((i) => !selected.has(i.id)));
                toast({ text: `Deleted ${ids.length}` });
                endSelect();
                router.refresh();
              });
            }}
            className={`h-12 rounded-xl text-[13px] font-semibold disabled:text-faint md:h-10 md:px-4 md:text-sm ${confirmDelete ? "bg-now text-black" : "text-now"}`}
          >
            {confirmDelete ? "Tap to delete" : "Delete"}
          </button>
        </div>
      )}

      {sheet === "priority" && (
        <Sheet title="Priority" onClose={() => setSheet(null)}>
          <p className="mb-3 text-sm text-muted">For {selected.size} selected</p>
          <div className="flex flex-col gap-2 pb-4">
            {PRIORITIES.map((p) => (
              <button
                key={p}
                onClick={() => {
                  apply(ids, { priority: p }, `${ids.length} moved to ${PRIORITY_INFO[p].label}`);
                  endSelect();
                }}
                className="flex h-14 items-center gap-3 rounded-xl border border-line-strong px-4 text-left"
              >
                <span className="size-2.5 rounded-full" style={{ background: PRIORITY_INFO[p].color }} />
                <span className="font-semibold">{PRIORITY_INFO[p].label}</span>
                <span className="text-sm text-muted">{PRIORITY_INFO[p].hint}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {sheet === "category" && (
        <Sheet
          title="Category"
          onClose={() => setSheet(null)}
          footer={
            <PrimaryButton
              onClick={() => {
                apply(ids, { category_id: bulkCategory }, bulkCategory ? `${ids.length} moved to ${catName.get(bulkCategory)}` : "Category removed");
                endSelect();
              }}
            >
              Set category
            </PrimaryButton>
          }
        >
          <p className="mb-3 text-sm text-muted">For {selected.size} selected</p>
          <CategoryChooser value={bulkCategory} onChange={setBulkCategory} />
          <p className="mt-3 mb-2 text-xs text-muted">Rename or delete categories in Settings.</p>
        </Sheet>
      )}

      {sheet === "move" && (
        <Sheet title="Move to" onClose={() => setSheet(null)}>
          <p className="mb-3 text-sm text-muted">Move {selected.size} selected out of the Wishlist</p>
          <div className="flex flex-col gap-2 pb-4">
            {(["places", "vault"] as Section[]).map((s) => (
              <button
                key={s}
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const res = await bulkMove(ids, s);
                    if (!res.ok) return toast({ text: res.error });
                    setItems((cur) => cur.filter((i) => !selected.has(i.id)));
                    toast({ text: `Moved ${ids.length} to ${s === "places" ? "Places" : "Vault"}` });
                    endSelect();
                    router.refresh();
                  })
                }
                className="h-14 rounded-xl border border-line-strong px-4 text-left font-semibold"
              >
                {s === "places" ? "Places" : "Vault"}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {filterOpen && (
        <Sheet
          title="Filter"
          onClose={() => setFilterOpen(false)}
          headerAction={
            <button onClick={() => updatePrefs({ pri: [], cat: [] })} className="h-11 px-1 text-[15px] font-medium text-muted">
              Reset
            </button>
          }
          footer={<PrimaryButton onClick={() => setFilterOpen(false)}>Show {visible.length} items</PrimaryButton>}
        >
          <SectionLabel>Priority</SectionLabel>
          <div className="flex flex-wrap gap-2">
            {PRIORITIES.map((p) => (
              <Chip
                key={p}
                active={prefs.pri.includes(p)}
                onClick={() => updatePrefs({ pri: prefs.pri.includes(p) ? prefs.pri.filter((x) => x !== p) : [...prefs.pri, p] })}
              >
                {PRIORITY_INFO[p].label}
              </Chip>
            ))}
          </div>
          <SectionLabel>Category</SectionLabel>
          <div className="flex flex-wrap gap-2 pb-2">
            {[...categories.map((c) => ({ id: c.id, name: c.name })), { id: "none", name: "No category" }].map((c) => (
              <Chip
                key={c.id}
                active={prefs.cat.includes(c.id)}
                count={items.filter((i) => (i.category_id ?? "none") === c.id).length}
                onClick={() => updatePrefs({ cat: prefs.cat.includes(c.id) ? prefs.cat.filter((x) => x !== c.id) : [...prefs.cat, c.id] })}
              >
                {c.name}
              </Chip>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}
