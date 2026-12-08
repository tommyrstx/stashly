"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createCategory } from "@/app/actions";
import { useShell } from "./AppShell";
import { Chip } from "./Sheet";

/**
 * Picks one of your Wishlist categories, with "No category" and an inline "+ New" that creates one.
 * `value` is a category id or null.
 */
export function CategoryChooser({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { categories } = useShell();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function add() {
    start(async () => {
      const res = await createCategory(name);
      if (!res.ok) return setError(res.error);
      setAdding(false);
      setName("");
      setError(null);
      onChange(res.data.id);
      router.refresh();
    });
  }

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        <Chip active={value === null} onClick={() => onChange(null)}>
          None
        </Chip>
        {categories.map((c) => (
          <Chip key={c.id} active={value === c.id} onClick={() => onChange(c.id)}>
            {c.name}
          </Chip>
        ))}
        {!adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="h-[34px] rounded-full border border-dashed border-faint px-3.5 text-sm font-medium text-accent"
          >
            + New
          </button>
        )}
      </div>
      {adding && (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Category name"
            aria-label="New category name"
            maxLength={40}
            className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 text-ink outline-none"
          />
          <button type="submit" disabled={pending || !name.trim()} className="h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-black disabled:opacity-50">
            Add
          </button>
          <button type="button" onClick={() => setAdding(false)} className="h-11 px-2 text-sm text-muted">
            Cancel
          </button>
        </form>
      )}
      {error && <p className="mt-2 text-sm text-now">{error}</p>}
    </div>
  );
}
