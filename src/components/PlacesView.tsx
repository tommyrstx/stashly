"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";
import { PLACE_CATEGORIES, type Item } from "@/lib/types";
import { Card, ItemRow } from "./ItemRow";
import { EmptyState, matches, PageHeader, SearchBar } from "./PageHeader";
import { FilterIcon, ListIcon, MapIcon, PinIcon, XIcon } from "./icons";
import { Chip, PrimaryButton, SectionLabel, Sheet } from "./Sheet";

const PlacesMap = dynamic(() => import("./PlacesMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-panel" />,
});

function PlaceThumb() {
  return (
    <div aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-[10px] bg-[#0d1f18] text-accent">
      <PinIcon size={22} />
    </div>
  );
}

function countBy(items: Item[], key: (i: Item) => string | null) {
  const m = new Map<string, number>();
  for (const i of items) {
    const k = key(i);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

export function PlacesView({ items }: { items: Item[] }) {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [selected, setSelected] = useState<string | null>(null);
  const onSelect = useCallback((id: string) => setSelected(id), []);

  const cities = useMemo(() => countBy(items, (i) => i.city), [items]);
  const categoriesInUse = useMemo(() => new Set(items.map((i) => i.category)), [items]);
  const visible = useMemo(
    () =>
      items.filter(
        (i) =>
          (!category || i.category === category) && (!city || i.city === city) && matches(q, i.title, i.address, i.city, i.area, i.category),
      ),
    [items, category, city, q],
  );
  const activeCount = (category ? 1 : 0) + (city ? 1 : 0);
  const subtitle = [`${visible.length} of ${items.length} places`, city, category].filter(Boolean).join(" · ");

  const list = (
    <Card>
      {visible.map((i) => (
        <ItemRow
          key={i.id}
          item={i}
          thumb={<PlaceThumb />}
          meta={[i.category, [i.area, i.city].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || "Place"}
          highlighted={i.id === selected}
        />
      ))}
    </Card>
  );

  return (
    <>
      <PageHeader title="Places" subtitle={subtitle} />
      <SearchBar
        value={q}
        onChange={setQ}
        placeholder="Search places"
        trailing={
          <button
            aria-label="Filters"
            onClick={() => setSheet(true)}
            className="relative flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface md:hidden"
          >
            <FilterIcon size={20} />
            {activeCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-black">
                {activeCount}
              </span>
            )}
          </button>
        }
      />

      {/* Phone: active filters + list/map switch */}
      <div className="mt-3 flex items-center gap-2 md:hidden">
        <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
          {[city && ["city", city], category && ["category", category]].filter(Boolean).map((f) => {
            const [kind, label] = f as [string, string];
            return (
              <button
                key={kind}
                onClick={() => (kind === "city" ? setCity(null) : setCategory(null))}
                aria-label={`Remove filter ${label}`}
                className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-chip pr-2 pl-3 text-[13px] font-medium"
              >
                {label}
                <XIcon size={14} />
              </button>
            );
          })}
        </div>
        <div className="flex shrink-0 rounded-[10px] bg-surface p-0.5">
          {(["list", "map"] as const).map((v) => (
            <button
              key={v}
              aria-label={v === "list" ? "Show list" : "Show map"}
              aria-pressed={mobileView === v}
              onClick={() => setMobileView(v)}
              className={`flex h-8 w-10 items-center justify-center rounded-lg ${mobileView === v ? "bg-raised text-ink" : "text-muted"}`}
            >
              {v === "list" ? <ListIcon size={18} /> : <MapIcon size={18} />}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop: filters inline */}
      {items.length > 0 && (
        <div className="mt-5 hidden flex-wrap items-center gap-2 md:flex">
          <label className="flex h-[34px] items-center gap-1.5 rounded-full border border-line-strong bg-surface pr-2 pl-3 text-sm">
            <PinIcon size={15} className="text-accent" />
            <span className="sr-only">Location</span>
            <select
              value={city ?? ""}
              onChange={(e) => setCity(e.target.value || null)}
              className="bg-transparent pr-1 text-sm text-ink outline-none"
            >
              <option value="">All locations</option>
              {cities.map(([c, n]) => (
                <option key={c} value={c}>
                  {c} ({n})
                </option>
              ))}
            </select>
          </label>
          <span className="mx-1 h-[22px] w-px bg-line-strong" />
          <Chip active={!category} onClick={() => setCategory(null)}>
            All
          </Chip>
          {PLACE_CATEGORIES.filter((c) => categoriesInUse.has(c)).map((c) => (
            <Chip key={c} active={category === c} onClick={() => setCategory(category === c ? null : c)}>
              {c}
            </Chip>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState title="No places yet" body="Share or copy a place from Google Maps, then tap + to save it." />
      ) : (
        <div className="mt-3 md:mt-5 md:flex md:gap-5">
          <div className={`min-w-0 md:block md:flex-1 ${mobileView === "map" ? "hidden" : ""}`}>
            {visible.length ? list : <EmptyState title="No matches" body="Try another filter." />}
          </div>
          <div
            className={`h-[calc(100dvh-260px)] overflow-hidden rounded-[18px] border border-chip md:sticky md:top-7 md:block md:h-[620px] md:flex-[1.4] ${
              mobileView === "list" ? "hidden" : ""
            }`}
          >
            <PlacesMap places={visible} selectedId={selected} onSelect={onSelect} />
          </div>
        </div>
      )}

      {sheet && (
        <Sheet
          title="Filters"
          onClose={() => setSheet(false)}
          headerAction={
            <button
              onClick={() => {
                setCategory(null);
                setCity(null);
              }}
              className="h-11 px-1 text-[15px] font-medium text-muted"
            >
              Reset
            </button>
          }
          footer={<PrimaryButton onClick={() => setSheet(false)}>Show {visible.length} places</PrimaryButton>}
        >
          <SectionLabel>Category</SectionLabel>
          <div className="flex flex-wrap gap-2">
            {PLACE_CATEGORIES.map((c) => (
              <Chip key={c} active={category === c} onClick={() => setCategory(category === c ? null : c)}>
                {c}
              </Chip>
            ))}
          </div>
          <SectionLabel>Location</SectionLabel>
          {cities.length ? (
            <div className="flex flex-wrap gap-2">
              {cities.map(([c, n]) => (
                <Chip key={c} active={city === c} count={n} onClick={() => setCity(city === c ? null : c)}>
                  {c}
                </Chip>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-muted">Locations appear here as you save places.</p>
          )}
          <p className="mt-2 mb-2 text-xs text-muted">Locations are added automatically from the places you save.</p>
        </Sheet>
      )}
    </>
  );
}
