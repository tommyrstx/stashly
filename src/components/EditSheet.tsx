"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteItem, refreshItem, updateItem } from "@/app/actions";
import type { Item, Priority, Section } from "@/lib/types";
import { useShell } from "./AppShell";
import { CategoryChooser } from "./CategoryChooser";
import { CategoryPicker, PriorityPicker, SectionPicker, TextField } from "./fields";
import { ExternalIcon } from "./icons";
import { PrimaryButton, SectionLabel, Sheet } from "./Sheet";

export function EditSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const { toast } = useShell();
  const router = useRouter();
  const [title, setTitle] = useState(item.title);
  const [section, setSection] = useState<Section>(item.section);
  const [priority, setPriority] = useState<Priority>(item.priority ?? "plan");
  const [needBy, setNeedBy] = useState(item.need_by ?? "");
  const [price, setPrice] = useState(item.price ?? "");
  const [category, setCategory] = useState<string | null>(item.category);
  const [wishCategory, setWishCategory] = useState<string | null>(item.category_id);
  const [city, setCity] = useState(item.city ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save() {
    start(async () => {
      const res = await updateItem(item.id, {
        title,
        section,
        priority,
        need_by: needBy || null,
        price: price || null,
        category,
        ...(section === "wishlist" ? { category_id: wishCategory } : {}),
        city: city || null,
        area: city === (item.city ?? "") ? item.area : null,
      });
      if (!res.ok) return setError(res.error);
      onClose();
      router.refresh();
      if (section !== item.section) toast({ text: `Moved to ${section.charAt(0).toUpperCase()}${section.slice(1)}` });
    });
  }

  function refresh() {
    start(async () => {
      const res = await refreshItem(item.id);
      if (!res.ok) return setError(res.error);
      const { updated } = res.data;
      onClose();
      router.refresh();
      toast({ text: updated.length ? `Updated ${updated.join(", ")}` : "The shop didn't share more details" });
    });
  }

  function remove() {
    if (!confirmDelete) return setConfirmDelete(true);
    start(async () => {
      const res = await deleteItem(item.id);
      if (!res.ok) return setError(res.error);
      onClose();
      router.refresh();
      toast({ text: "Deleted" });
    });
  }

  return (
    <Sheet
      title="Edit link"
      onClose={onClose}
      footer={
        <PrimaryButton disabled={pending || !title.trim()} onClick={save}>
          {pending ? "Saving…" : "Save changes"}
        </PrimaryButton>
      }
    >
      <a
        href={item.url}
        target="_blank"
        rel="noreferrer noopener"
        className="mt-1 flex items-center gap-2 truncate text-[13px] text-muted hover:text-ink"
      >
        <ExternalIcon size={14} />
        <span className="truncate">{item.url}</span>
      </a>
      <label className="mt-3 block">
        <span className="sr-only">Title</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="h-12 w-full rounded-xl border border-line bg-bg px-3 text-ink outline-none"
        />
      </label>

      <SectionLabel>Section</SectionLabel>
      <SectionPicker value={section} onChange={setSection} />

      {section === "wishlist" && (
        <>
          <SectionLabel>Priority</SectionLabel>
          <PriorityPicker value={priority} onChange={setPriority} />
          <SectionLabel>Category</SectionLabel>
          <CategoryChooser value={wishCategory} onChange={setWishCategory} />
          <div className="mt-3 flex flex-col gap-2">
            <TextField label="Price" value={price} onChange={setPrice} placeholder="Optional" />
            <TextField label="Need by" type="date" value={needBy} onChange={setNeedBy} />
          </div>
        </>
      )}
      {section === "places" && (
        <>
          <SectionLabel>Category</SectionLabel>
          <CategoryPicker value={category} onChange={setCategory} />
          <SectionLabel>Location</SectionLabel>
          <TextField label="City" value={city} onChange={setCity} placeholder="e.g. Tokyo" />
        </>
      )}

      {error && <p className="mt-3 text-sm text-now">{error}</p>}

      <button
        type="button"
        onClick={refresh}
        disabled={pending}
        className="mt-6 h-11 w-full rounded-xl border border-line-strong text-[15px] font-semibold text-soft"
      >
        Refresh details from the link
      </button>

      <button
        type="button"
        onClick={remove}
        disabled={pending}
        className={`mt-2 mb-2 h-11 w-full rounded-xl text-[15px] font-semibold ${
          confirmDelete ? "bg-now text-black" : "border border-line-strong text-now"
        }`}
      >
        {confirmDelete ? "Tap again to delete" : "Delete link"}
      </button>
    </Sheet>
  );
}
