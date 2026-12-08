"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { deleteItem, previewLink, saveItem } from "@/app/actions";
import type { LinkPreview, Priority, Section } from "@/lib/types";
import { suggestCategory } from "@/lib/wishcats";
import { useShell } from "./AppShell";
import { CategoryChooser } from "./CategoryChooser";
import { AutoBadge, CategoryPicker, PriorityPicker, SectionPicker, TextField } from "./fields";
import { ClipboardIcon, LinkIcon, LockIcon, PinIcon } from "./icons";
import { PrimaryButton, SectionLabel, Sheet } from "./Sheet";
import { Thumb } from "./Thumb";

const LABEL: Record<Section, string> = { wishlist: "Wishlist", places: "Places", vault: "Vault" };
const looksLikeUrl = (s: string) => /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(s.trim()) || /https?:\/\/\S+/i.test(s);

export function SaveSheet({ initialUrl, onClose }: { initialUrl: string; onClose: () => void }) {
  const { toast, categories } = useShell();
  const [url, setUrl] = useState(initialUrl);
  const [preview, setPreview] = useState<LinkPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<Section | null>(null);
  const [priority, setPriority] = useState<Priority>("plan");
  const [wishCategory, setWishCategory] = useState<string | null>(null);
  const [needBy, setNeedBy] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [city, setCity] = useState("");
  const [saving, startSaving] = useTransition();
  const requestId = useRef(0);

  const runPreview = useCallback(async (value: string) => {
    if (!looksLikeUrl(value)) return;
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    const res = await previewLink(value);
    if (id !== requestId.current) return;
    setLoading(false);
    if (!res.ok) {
      setPreview(null);
      setError(res.error);
      return;
    }
    const p = res.data;
    setPreview(p);
    setSection(p.section);
    setPrice(p.price ?? "");
    setCategory(p.category);
    setWishCategory(suggestCategory(p.title, categories));
    setCity(p.city ?? "");
  }, [categories]);

  useEffect(() => {
    if (!initialUrl) return;
    const t = setTimeout(() => void runPreview(initialUrl), 0);
    return () => clearTimeout(t);
  }, [initialUrl, runPreview]);

  // Re-read the link a moment after typing stops.
  useEffect(() => {
    if (!url || url === initialUrl || url === preview?.url) return;
    const t = setTimeout(() => void runPreview(url), 600);
    return () => clearTimeout(t);
  }, [url, initialUrl, preview?.url, runPreview]);

  async function pasteFromClipboard() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) return setError("Your clipboard is empty");
      setUrl(text);
      void runPreview(text);
    } catch {
      setError("Couldn't read the clipboard. Long-press the box below and choose Paste.");
    }
  }

  function save() {
    if (!preview || !section) return;
    startSaving(async () => {
      const res = await saveItem({
        ...preview,
        section,
        priority,
        category_id: section === "wishlist" ? wishCategory : null,
        need_by: needBy || null,
        price: price || null,
        category,
        city: city || null,
        area: city === (preview.city ?? "") ? preview.area : null,
        platform: preview.platform,
      });
      if (!res.ok) return setError(res.error);
      onClose();
      const id = res.data.id;
      const detail = section === "wishlist" ? ` · ${priority.charAt(0).toUpperCase()}${priority.slice(1)}` : "";
      toast({ text: `Saved to ${LABEL[section]}${detail}`, action: () => void deleteItem(id) });
    });
  }

  const ready = Boolean(preview && section && !loading);

  return (
    <Sheet
      title="Save link"
      onClose={onClose}
      footer={
        <PrimaryButton disabled={!ready || saving} onClick={save}>
          {saving ? "Saving…" : section ? `Save to ${LABEL[section]}` : "Save"}
        </PrimaryButton>
      }
    >
      {!url && (
        <>
          <button
            type="button"
            onClick={pasteFromClipboard}
            className="mt-2 flex h-14 w-full items-center justify-center gap-2.5 rounded-[14px] border-[1.5px] border-dashed border-[#3a3a3a] text-base font-semibold"
          >
            <ClipboardIcon size={20} className="text-accent" />
            Paste from clipboard
          </button>
          <p className="mt-3.5 text-center text-[13px] text-muted">or type it in</p>
        </>
      )}

      <label className="mt-2 flex h-12 items-center gap-2 rounded-xl border border-line bg-bg px-3 text-muted">
        <LinkIcon size={18} />
        <input
          autoFocus={!initialUrl}
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Paste or type a link"
          aria-label="Link"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text").trim();
            if (text) {
              e.preventDefault();
              setUrl(text);
              void runPreview(text);
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-faint"
        />
      </label>

      {!url && (
        <p className="mt-3.5 text-[13px] leading-relaxed text-muted">
          Stashly reads the link and picks Wishlist, Places or Vault for you. You can always change it.
        </p>
      )}

      {error && <p className="mt-3 text-sm text-now">{error}</p>}

      {loading && (
        <>
          <div className="mt-3 flex items-center gap-3 rounded-[14px] bg-raised p-2.5">
            <div className="size-16 rounded-[10px] bg-line" />
            <div className="flex flex-1 flex-col gap-2">
              <div className="h-3.5 w-[70%] animate-pulse rounded bg-line" />
              <div className="h-3 w-[45%] animate-pulse rounded bg-line" />
            </div>
          </div>
          <p className="mt-4 text-center text-sm text-muted">Reading link…</p>
        </>
      )}

      {preview && !loading && (
        <>
          <div className="mt-3 flex items-center gap-3 rounded-[14px] bg-raised p-2.5">
            {preview.section === "places" && !preview.image_url ? (
              <div className="flex size-16 shrink-0 items-center justify-center rounded-[10px] bg-[#0d1f18] text-accent">
                <PinIcon size={26} />
              </div>
            ) : (
              <Thumb src={preview.image_url} seed={preview.domain} className="size-16 rounded-[10px]" />
            )}
            <div className="min-w-0 flex-1">
              <div className="line-clamp-2 text-[15px] font-semibold">{preview.title}</div>
              <div className="mt-0.5 truncate text-[13px] text-muted">
                {preview.section === "places"
                  ? (preview.address ?? "Google Maps")
                  : [preview.site_name ?? preview.domain, preview.price].filter(Boolean).join(" · ")}
              </div>
            </div>
          </div>

          <SectionLabel extra={preview.reason && section === preview.section ? <AutoBadge>{preview.reason}</AutoBadge> : null}>
            Save to
          </SectionLabel>
          <SectionPicker value={section} onChange={setSection} />
          {!section && <p className="mt-2 text-[13px] text-muted">Not sure where this goes. Pick one.</p>}

          {section === "wishlist" && (
            <>
              <SectionLabel>Priority</SectionLabel>
              <PriorityPicker value={priority} onChange={setPriority} />
              <SectionLabel extra={wishCategory && wishCategory === suggestCategory(preview.title, categories) ? <AutoBadge>Suggested</AutoBadge> : null}>
                Category
              </SectionLabel>
              <CategoryChooser value={wishCategory} onChange={setWishCategory} />
              <div className="mt-3 flex flex-col gap-2">
                <TextField label="Price" value={price} onChange={setPrice} placeholder="Optional" />
                <TextField label="Need by" type="date" value={needBy} onChange={setNeedBy} />
              </div>
            </>
          )}

          {section === "places" && (
            <>
              <SectionLabel extra={preview.category ? <AutoBadge>Auto</AutoBadge> : null}>Category</SectionLabel>
              <CategoryPicker value={category} onChange={setCategory} />
              <SectionLabel extra={preview.city ? <AutoBadge>Auto</AutoBadge> : null}>Location</SectionLabel>
              <TextField label="City" value={city} onChange={setCity} placeholder="e.g. Tokyo" />
              {preview.lat === null && (
                <p className="mt-2 text-[13px] text-muted">No map position in this link, so it won&apos;t show on the map.</p>
              )}
            </>
          )}

          {section === "vault" && (
            <>
              <SectionLabel extra={<AutoBadge>Auto</AutoBadge>}>Platform</SectionLabel>
              <div className="flex h-11 items-center rounded-xl bg-raised px-3 text-[15px]">{preview.platform}</div>
              <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#0d1f18] p-3 text-[13px] leading-snug text-soft">
                <LockIcon size={16} className="mt-0.5 shrink-0 text-accent" />
                <span>Saves straight into the Vault, no PIN needed. Vault links never show in other sections.</span>
              </div>
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
