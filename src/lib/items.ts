import "server-only";
import { cookies } from "next/headers";
import { requireUser } from "./supabase/server";
import type { Category, Item, Section } from "./types";
import { isUnlockTokenValid, VAULT_COOKIE } from "./vault";

export async function isVaultUnlocked(userId: string): Promise<boolean> {
  const jar = await cookies();
  return isUnlockTokenValid(jar.get(VAULT_COOKIE)?.value, userId);
}

/** Items of one section. Vault items are only read when the Vault is unlocked. */
export async function listItems(section: Section): Promise<Item[]> {
  const { supabase, user } = await requireUser();
  if (section === "vault" && !(await isVaultUnlocked(user.id))) return [];
  const { data, error } = await supabase
    .from("items")
    .select("*")
    .eq("section", section)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Item[];
}

export async function sectionCounts(): Promise<Record<Section, number>> {
  const { supabase } = await requireUser();
  const counts: Record<Section, number> = { wishlist: 0, places: 0, vault: 0 };
  await Promise.all(
    (Object.keys(counts) as Section[]).map(async (s) => {
      const { count } = await supabase.from("items").select("id", { count: "exact", head: true }).eq("section", s);
      counts[s] = count ?? 0;
    }),
  );
  return counts;
}

export async function getPinState(): Promise<{ hasPin: boolean; lockedOut: boolean }> {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("settings").select("pin_hash, locked_until").eq("user_id", user.id).maybeSingle();
  const lockedOut = Boolean(data?.locked_until && new Date(data.locked_until).getTime() > Date.now());
  return { hasPin: Boolean(data?.pin_hash), lockedOut };
}

export async function listCategories(): Promise<Category[]> {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("categories").select("id, name, position").order("position");
  return (data ?? []) as Category[];
}
