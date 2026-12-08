"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, Suspense, useCallback, useContext, useEffect, useState } from "react";
import type { Category, Item, Section } from "@/lib/types";
import { EditSheet } from "./EditSheet";
import { LogoMark } from "./Logo";
import { CheckIcon, GearIcon, HeartIcon, LockIcon, PinIcon, PlusIcon } from "./icons";
import { SaveSheet } from "./SaveSheet";

interface Toast {
  text: string;
  actionLabel?: string;
  action?: () => void;
}

interface Shell {
  categories: Category[];
  openSave: (url?: string) => void;
  openEdit: (item: Item) => void;
  toast: (t: Toast) => void;
}

const ShellContext = createContext<Shell | null>(null);
export function useShell() {
  const ctx = useContext(ShellContext);
  if (!ctx) throw new Error("useShell must be used inside AppShell");
  return ctx;
}

const NAV: { section: Section; href: string; label: string; Icon: typeof HeartIcon }[] = [
  { section: "wishlist", href: "/wishlist", label: "Wishlist", Icon: HeartIcon },
  { section: "places", href: "/places", label: "Places", Icon: PinIcon },
  { section: "vault", href: "/vault", label: "Vault", Icon: LockIcon },
];

function isEditable(el: EventTarget | null) {
  return el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

/** Opens the save sheet when the app is opened with ?add=<link> (handy for an iOS Shortcut later). */
function AddParamWatcher({ onAdd }: { onAdd: (url: string) => void }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    const add = params.get("add");
    if (add) {
      onAdd(add);
      router.replace(pathname);
    }
  }, [params, onAdd, router, pathname]);
  return null;
}

export function AppShell({
  counts,
  categories,
  children,
}: {
  counts: Record<Section, number>;
  categories: Category[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [save, setSave] = useState<{ url: string } | null>(null);
  const [editing, setEditing] = useState<Item | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  const openSave = useCallback((url?: string) => setSave({ url: url ?? "" }), []);
  const showToast = useCallback((t: Toast) => setToast(t), []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  // Paste a link anywhere (⌘V / Ctrl+V) to save it.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (save || editing || isEditable(e.target)) return;
      const text = e.clipboardData?.getData("text")?.trim();
      if (text && /^(https?:\/\/|www\.)\S+$/i.test(text)) {
        e.preventDefault();
        setSave({ url: text });
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [save, editing]);

  // "/" focuses search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || isEditable(e.target) || save || editing) return;
      const input = document.querySelector<HTMLInputElement>("input[data-search]");
      if (input) {
        e.preventDefault();
        input.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [save, editing]);

  return (
    <ShellContext.Provider value={{ categories, openSave, openEdit: setEditing, toast: showToast }}>
      <Suspense fallback={null}>
        <AddParamWatcher onAdd={openSave} />
      </Suspense>
      <div className="md:flex md:min-h-dvh">
        {/* Desktop sidebar */}
        <aside className="hidden w-[240px] shrink-0 flex-col gap-5 border-r border-chip px-3.5 py-6 md:sticky md:top-0 md:flex md:h-dvh">
          <Link href="/wishlist" className="flex h-8 items-center gap-2.5 px-2 text-ink no-underline">
            <LogoMark size={26} radius={8} />
            <span className="text-lg font-bold tracking-tight">Stashly</span>
          </Link>
          <div>
            <button
              onClick={() => openSave()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-semibold text-black"
            >
              <PlusIcon size={18} strokeWidth={2.2} />
              Save link
            </button>
            <p className="mt-2 text-center text-xs text-muted">or press ⌘V anywhere</p>
          </div>
          <nav aria-label="Sections" className="flex flex-col gap-1">
            {NAV.map(({ section, href, label, Icon }) => {
              const active = pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-11 items-center gap-2.5 rounded-[10px] px-3 text-[15px] ${
                    active ? "bg-surface font-semibold text-ink" : "font-medium text-ink hover:bg-panel"
                  }`}
                >
                  <Icon size={20} className={active ? "text-accent" : "text-muted"} />
                  <span className="flex-1">{label}</span>
                  <span className="text-[13px] text-muted">{counts[section]}</span>
                </Link>
              );
            })}
          </nav>
          <Link
            href="/settings"
            className={`mt-auto flex h-11 items-center gap-2.5 rounded-[10px] px-3 text-[15px] ${
              pathname.startsWith("/settings") ? "bg-surface text-ink" : "text-soft hover:bg-panel"
            }`}
          >
            <GearIcon size={20} strokeWidth={1.8} />
            Settings
          </Link>
        </aside>

        <main className="pt-safe min-w-0 flex-1 overflow-x-clip px-4 pb-32 md:px-8 md:pt-7 md:pb-10">{children}</main>
      </div>

      {/* Phone tab bar */}
      <nav
        aria-label="Sections"
        className="tabbar pb-safe fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 items-center border-t border-line bg-panel px-3 pt-2 md:hidden"
      >
        {NAV.map(({ href, label, Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex h-12 flex-col items-center justify-center gap-0.5 text-[11px] ${
                active ? "font-semibold text-accent" : "font-medium text-[#8a8a8a]"
              }`}
            >
              <Icon size={22} />
              {label}
            </Link>
          );
        })}
        <div className="flex justify-center">
          <button
            aria-label="Save a link"
            onClick={() => openSave()}
            className="flex size-[52px] items-center justify-center rounded-full bg-accent text-black shadow-[0_6px_16px_rgba(0,0,0,0.4)] active:scale-95"
          >
            <PlusIcon size={24} strokeWidth={2.2} />
          </button>
        </div>
      </nav>

      {toast && (
        <div
          role="status"
          className="anim-sheet fixed inset-x-4 bottom-[104px] z-50 mx-auto flex h-14 max-w-md items-center gap-2.5 rounded-[14px] bg-chip pr-2 pl-3.5 shadow-[0_10px_30px_rgba(0,0,0,0.6)] md:bottom-8"
        >
          <span className="flex size-[26px] items-center justify-center rounded-full bg-accent text-black">
            <CheckIcon size={16} strokeWidth={2.6} />
          </span>
          <span className="flex-1 text-[15px] font-medium">{toast.text}</span>
          {toast.action && (
            <button
              onClick={() => {
                toast.action?.();
                setToast(null);
              }}
              className="h-10 px-2.5 text-[15px] font-semibold text-accent"
            >
              {toast.actionLabel ?? "Undo"}
            </button>
          )}
        </div>
      )}

      {save && <SaveSheet initialUrl={save.url} onClose={() => setSave(null)} />}
      {editing && <EditSheet item={editing} onClose={() => setEditing(null)} />}
    </ShellContext.Provider>
  );
}
