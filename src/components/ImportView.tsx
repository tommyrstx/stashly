"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { importItems } from "@/app/actions";
import { buildBookmarklet, IMPORT_HASH, parseImport } from "@/lib/bookmarklet";
import type { Priority, Section } from "@/lib/types";
import { useShell } from "./AppShell";
import { PriorityPicker, SectionPicker } from "./fields";
import { PageHeader } from "./PageHeader";
import { PrimaryButton, SectionLabel } from "./Sheet";
import { Thumb } from "./Thumb";

const LABEL: Record<Section, string> = { wishlist: "Wishlist", places: "Places", vault: "Vault" };

/** A drag-to-bookmarks link. React refuses javascript: hrefs, so it is set on the element directly. */
function BookmarkletLink() {
  const ref = useRef<HTMLAnchorElement>(null);
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const c = buildBookmarklet(window.location.origin);
    ref.current?.setAttribute("href", c);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the origin is only known in the browser
    setCode(c);
  }, []);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <a
        ref={ref}
        onClick={(e) => {
          e.preventDefault();
          alert("Drag this button to your bookmarks bar. Then click it on your Shopee or Tokopedia wishlist page.");
        }}
        className="inline-flex h-11 cursor-grab items-center gap-2 rounded-xl bg-accent px-4 text-[15px] font-semibold text-black"
      >
        Copy to Stashly
      </a>
      <button
        type="button"
        disabled={!code}
        onClick={async () => {
          await navigator.clipboard.writeText(code);
          setCopied(true);
        }}
        className="h-11 rounded-xl border border-line-strong px-3 text-sm text-soft"
      >
        {copied ? "Code copied" : "Copy code instead"}
      </button>
    </div>
  );
}

export function ImportView() {
  const router = useRouter();
  const { toast, categories } = useShell();
  const [text, setText] = useState("");
  const [section, setSection] = useState<Section>("wishlist");
  const [priority, setPriority] = useState<Priority>("plan");
  const [category, setCategory] = useState<string>("auto");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Items sent here by the bookmark arrive in the address (after #), never touching the server.
  useEffect(() => {
    if (window.location.hash.startsWith(IMPORT_HASH)) {
      const data = decodeURIComponent(window.location.hash.slice(IMPORT_HASH.length));
      history.replaceState(null, "", window.location.pathname);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the URL once on arrival
      setText(data);
    }
  }, []);

  const parsed = useMemo(() => parseImport(text), [text]);
  const count = parsed.items.length;

  function save() {
    setError(null);
    start(async () => {
      const res = await importItems(parsed.items, section, priority, category === "none" ? null : category);
      if (!res.ok) return setError(res.error);
      const { added, skipped, refreshed } = res.data;
      toast({
        text: `Imported ${added} to ${LABEL[section]}${skipped ? ` · ${refreshed || skipped} ${refreshed ? "updated" : "already there"}` : ""}`,
      });
      router.push(`/${section}`);
    });
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Import" subtitle="Save many links at once" />

      {count === 0 ? (
        <>
          <section className="mt-6 rounded-2xl bg-surface p-4">
            <h2 className="text-[15px] font-semibold">From Shopee or Tokopedia (on a computer)</h2>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-soft">
              <li>Drag the green button below to your browser&apos;s bookmarks bar (once).</li>
              <li>Open your Shopee liked items or your Tokopedia wishlist, signed in as usual.</li>
              <li>Click <b>Copy to Stashly</b> in your bookmarks bar. It scrolls through the page, then opens this screen with everything ready.</li>
            </ol>
            <div className="mt-4">
              <BookmarkletLink />
            </div>
            <p className="mt-3 text-xs text-muted">
              It only reads the page you&apos;re on, in your own browser. Your shop login never leaves it.
            </p>
          </section>

          <section className="mt-4 rounded-2xl bg-surface p-4">
            <h2 className="text-[15px] font-semibold">Or paste links</h2>
            <p className="mt-1 text-sm text-muted">Any text with links in it works, one or many.</p>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="https://…"
              aria-label="Links to import"
              rows={6}
              className="mt-3 w-full rounded-xl border border-line bg-bg p-3 text-sm text-ink outline-none"
            />
          </section>
        </>
      ) : (
        <>
          <p className="mt-4 text-[15px]">
            <b>{count}</b> link{count === 1 ? "" : "s"} ready{parsed.source ? ` from ${parsed.source}` : ""}.
          </p>

          <SectionLabel>Save to</SectionLabel>
          <SectionPicker value={section} onChange={setSection} />
          {section === "wishlist" && (
            <>
              <SectionLabel>Priority for all</SectionLabel>
              <PriorityPicker value={priority} onChange={setPriority} />
              <SectionLabel>Category</SectionLabel>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Category"
                className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-ink outline-none"
              >
                <option value="auto">Suggest from each item&apos;s name</option>
                <option value="none">No category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    All in {c.name}
                  </option>
                ))}
              </select>
              <p className="mt-2 text-xs text-muted">You can change any item afterwards with Select or its ⋯ button.</p>
            </>
          )}

          <div className="mt-5 max-h-[50dvh] overflow-y-auto rounded-2xl bg-surface">
            {parsed.items.slice(0, 200).map((i) => (
              <div key={i.url} className="flex items-center gap-3 border-b border-line px-3 py-2 last:border-b-0">
                <Thumb src={i.image ?? null} seed={i.title || i.url} className="size-11 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{i.title || i.url}</div>
                  <div className="truncate text-xs text-muted">{i.price ?? new URL(i.url).hostname.replace(/^www\./, "")}</div>
                </div>
              </div>
            ))}
            {count > 200 && <p className="p-3 text-xs text-muted">…and {count - 200} more</p>}
          </div>

          {error && <p className="mt-3 text-sm text-now">{error}</p>}
          <div className="mt-4 flex flex-col gap-2 pb-4">
            <PrimaryButton disabled={pending} onClick={save}>
              {pending ? "Importing… (saving pictures)" : `Import ${count} to ${LABEL[section]}`}
            </PrimaryButton>
            <button type="button" onClick={() => setText("")} className="h-11 text-sm text-muted">
              Start over
            </button>
          </div>
        </>
      )}
    </div>
  );
}
