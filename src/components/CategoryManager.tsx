"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createCategory, deleteCategory, renameCategory } from "@/app/actions";
import type { Category } from "@/lib/types";
import { useShell } from "./AppShell";

function CategoryRow({ c, onError }: { c: Category; onError: (e: string) => void }) {
  const router = useRouter();
  const [name, setName] = useState(c.name);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const changed = name.trim() !== c.name;
  return (
    <div className="flex items-center gap-2 border-b border-line py-1.5 last:border-b-0">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label={`Rename ${c.name}`}
        maxLength={40}
        className="h-10 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-[15px] text-ink outline-none focus:bg-bg"
      />
      {changed ? (
        <button
          disabled={pending || !name.trim()}
          onClick={() =>
            start(async () => {
              const res = await renameCategory(c.id, name);
              if (!res.ok) return onError(res.error);
              router.refresh();
            })
          }
          className="h-9 rounded-lg bg-accent px-3 text-sm font-semibold text-black"
        >
          Save
        </button>
      ) : (
        <button
          disabled={pending}
          onClick={() => {
            if (!confirm) return setConfirm(true);
            start(async () => {
              const res = await deleteCategory(c.id);
              if (!res.ok) return onError(res.error);
              router.refresh();
            });
          }}
          onBlur={() => setConfirm(false)}
          className={`h-9 rounded-lg px-3 text-sm font-medium ${confirm ? "bg-now text-black" : "text-faint hover:text-now"}`}
        >
          {confirm ? "Delete?" : "Delete"}
        </button>
      )}
    </div>
  );
}

/** Your Wishlist categories: rename in place, delete (items keep, just lose the category), add new. */
export function CategoryManager() {
  const { categories } = useShell();
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <section className="mt-4 rounded-2xl bg-surface p-4">
      <h2 className="text-[13px] font-semibold tracking-wider text-muted uppercase">Wishlist categories</h2>
      <p className="mt-1 text-[13px] text-muted">Tap a name to rename it. Deleting one keeps its items.</p>
      <div className="mt-2">
        {categories.map((c) => (
          <CategoryRow key={`${c.id}:${c.name}`} c={c} onError={setError} />
        ))}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await createCategory(name);
            if (!res.ok) return setError(res.error);
            setName("");
            setError(null);
            router.refresh();
          });
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New category"
          aria-label="New category"
          maxLength={40}
          className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 text-ink outline-none"
        />
        <button type="submit" disabled={pending || !name.trim()} className="h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-black disabled:opacity-50">
          Add
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-now">{error}</p>}
    </section>
  );
}
