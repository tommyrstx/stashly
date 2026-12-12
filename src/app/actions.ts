"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isVaultUnlocked } from "@/lib/items";
import { buildPreview } from "@/lib/preview";
import { ACCOUNT_LOGIN, createClient, requireUser } from "@/lib/supabase/server";
import { PLACE_CATEGORIES, PRIORITIES, SECTIONS, type Category, type Item, type LinkPreview, type Priority, type Section } from "@/lib/types";
import { keepThumbnail, mapLimit } from "@/lib/thumbs";
import { suggestCategory } from "@/lib/wishcats";
import { makeUnlockToken, VAULT_COOKIE, vaultCookieOptions } from "@/lib/vault";

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };
const ok = <T,>(data: T): Result<T> => ({ ok: true, data });
const fail = (error: string): Result<never> => ({ ok: false, error });

// ---------- sign in ----------

/** Compares two strings in constant time, so the passcode can't be guessed from response timing. */
function sameSecret(given: string, expected: string) {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

function lockedMessage(until: string) {
  const mins = Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / 60000));
  return `Too many wrong tries. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`;
}

/**
 * Checks the passcode against APP_PASSCODE. Wrong tries are counted in the database:
 * 5 in a row lock sign-in (and PIN reset) for 15 minutes.
 */
async function checkPasscode(passcode: string): Promise<Result> {
  const expected = process.env.APP_PASSCODE;
  if (!expected) return fail("No passcode set yet. Add APP_PASSCODE in Vercel, then redeploy.");
  const supabase = await createClient();
  const { data: lockedUntil } = await supabase.rpc("login_gate");
  if (lockedUntil) return fail(lockedMessage(lockedUntil as string));
  if (sameSecret(passcode, expected)) return ok(null);
  const { data: nowLocked } = await supabase.rpc("login_record", { success: false });
  return fail(nowLocked ? lockedMessage(nowLocked as string) : "Wrong passcode");
}

export async function signInWithPasscode(passcode: string): Promise<Result> {
  const check = await checkPasscode(passcode);
  if (!check.ok) return check;
  const password = process.env.SUPABASE_USER_PASSWORD;
  if (!password) return fail("Server is missing SUPABASE_USER_PASSWORD");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: ACCOUNT_LOGIN, password });
  if (error) return fail("Couldn't open your account. Check the server settings.");
  await supabase.rpc("login_record", { success: true });
  return ok(null);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).delete(VAULT_COOKIE);
  redirect("/login");
}

// ---------- links ----------

async function learnedSites() {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("items").select("domain, section").order("created_at", { ascending: true }).limit(5000);
  const map = new Map<string, Section>();
  for (const row of data ?? []) if (row.domain) map.set(row.domain, row.section as Section);
  return map;
}

export async function previewLink(url: string): Promise<Result<LinkPreview>> {
  await requireUser();
  try {
    return ok(await buildPreview(url, await learnedSites()));
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't read that link");
  }
}

const str = (v: unknown, max = 500) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

/** Keeps only fields that make sense for the item's section. */
function clean(input: Partial<Item>, section: Section) {
  const priority = PRIORITIES.includes(input.priority as Priority) ? (input.priority as Priority) : null;
  const category = PLACE_CATEGORIES.includes(input.category as (typeof PLACE_CATEGORIES)[number]) ? input.category : null;
  return {
    section,
    title: str(input.title, 300) ?? "Untitled",
    description: str(input.description, 1000),
    image_url: str(input.image_url, 2000),
    site_name: str(input.site_name, 120),
    price: section === "wishlist" ? str(input.price, 40) : null,
    priority: section === "wishlist" ? (priority ?? "plan") : null,
    need_by: section === "wishlist" ? date(input.need_by) : null,
    category: section === "places" ? (category ?? null) : null,
    city: section === "places" ? str(input.city, 120) : null,
    area: section === "places" ? str(input.area, 120) : null,
    address: section === "places" ? str(input.address, 400) : null,
    lat: section === "places" ? num(input.lat) : null,
    lng: section === "places" ? num(input.lng) : null,
    platform: section === "vault" ? str(input.platform, 60) : null,
    category_id: section === "wishlist" ? (str(input.category_id, 40) ?? null) : null,
    priority_locked: section === "wishlist" ? Boolean(input.priority_locked) : false,
  };
}

/** Your categories, used to check a category id is yours and to suggest one for new items. */
async function ownCategories() {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("categories").select("id, name, position").order("position");
  return (data ?? []) as Category[];
}

/** A category id is kept only if it is one of yours; otherwise one is suggested from the title. */
function pickCategory(categories: Category[], requested: unknown, title: string | null | undefined, suggest: boolean) {
  if (typeof requested === "string" && categories.some((c) => c.id === requested)) return requested;
  if (requested === null && !suggest) return null;
  return suggest ? suggestCategory(title, categories) : null;
}

export async function saveItem(input: Partial<Item>): Promise<Result<{ id: string }>> {
  const { supabase, user } = await requireUser();
  const section = input.section as Section;
  if (!SECTIONS.includes(section)) return fail("Pick where to save it");
  const url = str(input.url, 2000);
  if (!url || !/^https?:\/\//i.test(url)) return fail("That doesn't look like a link");
  const categories = section === "wishlist" ? await ownCategories() : [];
  const category_id = section === "wishlist" ? pickCategory(categories, input.category_id, input.title, input.category_id === undefined) : null;
  const image_url = section === "wishlist" ? await keepThumbnail(supabase, user.id, input.image_url) : input.image_url;
  const { data, error } = await supabase
    .from("items")
    .insert({ ...clean({ ...input, image_url, category_id }, section), url, domain: str(input.domain, 200) })
    .select("id")
    .single();
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return ok({ id: data.id as string });
}

async function loadOwnItem(id: string) {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("items").select("*").eq("id", id).maybeSingle();
  return { supabase, user, item: data as Item | null };
}

export async function updateItem(id: string, patch: Partial<Item>): Promise<Result> {
  const { supabase, user, item } = await loadOwnItem(id);
  if (!item) return fail("Not found");
  const section = (SECTIONS.includes(patch.section as Section) ? patch.section : item.section) as Section;
  if ((item.section === "vault" || section === "vault") && !(await isVaultUnlocked(user.id))) return fail("Unlock the Vault first");
  const merged = { ...item, ...patch };
  if ("category_id" in patch) {
    merged.category_id = pickCategory(await ownCategories(), patch.category_id, null, false);
  }
  // Choosing a priority yourself keeps it, even when a need-by date is close; changing the date re-arms it.
  if (patch.priority && patch.priority !== item.priority) merged.priority_locked = true;
  else if ("need_by" in patch && patch.need_by !== item.need_by) merged.priority_locked = false;
  if (section === "vault" && item.section !== "vault" && !merged.platform && item.domain) {
    const { platformName } = await import("@/lib/platform");
    merged.platform = platformName(item.domain);
  }
  const { error } = await supabase.from("items").update(clean(merged, section)).eq("id", id);
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return ok(null);
}

/** Deletes an item. Vault items need the Vault unlocked, except right after saving (so Undo always works). */
export async function deleteItem(id: string): Promise<Result> {
  const { supabase, user, item } = await loadOwnItem(id);
  if (!item) return ok(null);
  const justSaved = Date.now() - new Date(item.created_at).getTime() < 2 * 60 * 1000;
  if (item.section === "vault" && !justSaved && !(await isVaultUnlocked(user.id))) return fail("Unlock the Vault first");
  const { error } = await supabase.from("items").delete().eq("id", id);
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return ok(null);
}

// ---------- vault PIN ----------

const PIN_RE = /^\d{6}$/;
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000;

async function setUnlocked(userId: string) {
  (await cookies()).set(VAULT_COOKIE, makeUnlockToken(userId), vaultCookieOptions);
}

export async function createPin(pin: string): Promise<Result> {
  const { supabase, user } = await requireUser();
  if (!PIN_RE.test(pin)) return fail("Use 6 digits");
  const { data } = await supabase.from("settings").select("pin_hash").eq("user_id", user.id).maybeSingle();
  if (data?.pin_hash) return fail("A PIN is already set");
  const { error } = await supabase
    .from("settings")
    .upsert({ user_id: user.id, pin_hash: await bcrypt.hash(pin, 10), failed_attempts: 0, locked_until: null });
  if (error) return fail(error.message);
  await setUnlocked(user.id);
  revalidatePath("/vault");
  return ok(null);
}

async function checkPin(pin: string): Promise<Result> {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("settings").select("*").eq("user_id", user.id).maybeSingle();
  if (!data?.pin_hash) return fail("No PIN set");
  if (data.locked_until && new Date(data.locked_until).getTime() > Date.now()) {
    return fail("Too many tries. Try again in a few minutes.");
  }
  if (PIN_RE.test(pin) && (await bcrypt.compare(pin, data.pin_hash))) {
    await supabase.from("settings").update({ failed_attempts: 0, locked_until: null }).eq("user_id", user.id);
    return ok(null);
  }
  const attempts = (data.failed_attempts ?? 0) + 1;
  const lock = attempts >= MAX_ATTEMPTS;
  await supabase
    .from("settings")
    .update({
      failed_attempts: lock ? 0 : attempts,
      locked_until: lock ? new Date(Date.now() + LOCKOUT_MS).toISOString() : null,
    })
    .eq("user_id", user.id);
  return fail(lock ? "Too many tries. Locked for 5 minutes." : `Wrong PIN · ${MAX_ATTEMPTS - attempts} tries left`);
}

export async function unlockVault(pin: string): Promise<Result> {
  const { user } = await requireUser();
  const res = await checkPin(pin);
  if (!res.ok) return res;
  await setUnlocked(user.id);
  revalidatePath("/vault");
  return ok(null);
}

/** Called while you use the Vault, so it only locks after 5 minutes of no activity. */
export async function touchVault(): Promise<Result<{ unlocked: boolean }>> {
  const { user } = await requireUser();
  const unlocked = await isVaultUnlocked(user.id);
  if (unlocked) await setUnlocked(user.id);
  return ok({ unlocked });
}

export async function lockVault(): Promise<Result> {
  await requireUser();
  (await cookies()).delete(VAULT_COOKIE);
  revalidatePath("/vault");
  return ok(null);
}

export async function changePin(current: string, next: string): Promise<Result> {
  const { supabase, user } = await requireUser();
  if (!PIN_RE.test(next)) return fail("New PIN must be 6 digits");
  const res = await checkPin(current);
  if (!res.ok) return res;
  const { error } = await supabase.from("settings").update({ pin_hash: await bcrypt.hash(next, 10) }).eq("user_id", user.id);
  return error ? fail(error.message) : ok(null);
}

/** Forgot PIN: prove it's you with your app passcode, then the PIN is cleared and you set a new one. */
export async function resetPinWithPasscode(passcode: string): Promise<Result> {
  const { supabase, user } = await requireUser();
  const check = await checkPasscode(passcode);
  if (!check.ok) return check;
  await supabase.from("settings").update({ pin_hash: null, failed_attempts: 0, locked_until: null }).eq("user_id", user.id);
  revalidatePath("/vault");
  return ok(null);
}

// ---------- bulk import ----------

/**
 * Saves many links at once (from the "Copy to Stashly" bookmark or a pasted list).
 * Links already in the chosen section are skipped. The first item in the list ends up on top.
 */
export async function importItems(
  input: { url: string; title?: string | null; price?: string | null; image?: string | null }[],
  section: Section,
  priority: Priority,
  /** A category for all of them, or "auto" to suggest one per item from its name. */
  category: string | "auto" | null = "auto",
): Promise<Result<{ added: number; skipped: number; refreshed: number }>> {
  const { supabase, user } = await requireUser();
  if (!SECTIONS.includes(section)) return fail("Pick where to save them");
  if (section === "vault" && !(await isVaultUnlocked(user.id))) return fail("Unlock the Vault first");
  const { baseDomain, hostnameOf, platformName } = await import("@/lib/platform");
  const items = input
    .slice(0, 1000)
    .map((i) => ({ ...i, url: str(i.url, 2000) }))
    .filter((i): i is typeof i & { url: string } => Boolean(i.url && /^https?:\/\//i.test(i.url)));
  if (!items.length) return fail("No links found");

  const { data: existing } = await supabase.from("items").select("id, url").eq("section", section);
  const have = new Map((existing ?? []).map((r) => [r.url as string, r.id as string]));
  const fresh = items.filter((i) => !have.has(i.url));

  // Keep lasting copies of Wishlist pictures (shop links can expire within the hour).
  const keep = section === "wishlist";
  const thumbs = new Map<string, string | null>();
  if (keep) {
    await mapLimit(items, 6, async (i) => {
      if (i.image) thumbs.set(i.url, await keepThumbnail(supabase, user.id, i.image));
    });
  }
  // Items you already have get their picture and price refreshed.
  let refreshed = 0;
  if (keep) {
    await mapLimit(
      items.filter((i) => have.has(i.url) && (thumbs.get(i.url) || i.price)),
      6,
      async (i) => {
        const update: Record<string, unknown> = {};
        const t = thumbs.get(i.url);
        if (t) update.image_url = t;
        if (i.price) update.price = str(i.price, 40);
        const { error } = await supabase.from("items").update(update).eq("id", have.get(i.url)!);
        if (!error) refreshed++;
      },
    );
  }
  const categories = section === "wishlist" ? await ownCategories() : [];
  const now = Date.now();
  const rows = fresh.map((i, idx) => {
    const domain = baseDomain(hostnameOf(i.url));
    const category_id = pickCategory(categories, category === "auto" ? undefined : category, i.title, category === "auto");
    return {
      ...clean(
        {
          section,
          title: str(i.title, 300) ?? domain,
          image_url: thumbs.get(i.url) ?? (i.image && /^https?:\/\//i.test(i.image) ? i.image : null),
          price: i.price ?? null,
          priority,
          site_name: platformName(i.url),
          platform: platformName(i.url),
          category_id,
        },
        section,
      ),
      url: i.url,
      domain,
      // Spread timestamps so the list keeps its order, first item newest.
      created_at: new Date(now - idx * 1000).toISOString(),
    };
  });
  for (let start = 0; start < rows.length; start += 200) {
    const { error } = await supabase.from("items").insert(rows.slice(start, start + 200));
    if (error) return fail(error.message);
  }
  revalidatePath("/", "layout");
  return ok({ added: rows.length, skipped: items.length - rows.length, refreshed });
}

// ---------- bulk changes (select mode) ----------

/** Sets priority and/or category on many items at once. Placing items yourself locks their priority. */
export async function bulkUpdate(ids: string[], patch: { priority?: Priority; category_id?: string | null }): Promise<Result> {
  const { supabase } = await requireUser();
  if (!ids.length) return ok(null);
  const update: Record<string, unknown> = {};
  if (patch.priority && PRIORITIES.includes(patch.priority)) {
    update.priority = patch.priority;
    update.priority_locked = true;
  }
  if ("category_id" in patch) update.category_id = pickCategory(await ownCategories(), patch.category_id, null, false);
  if (!Object.keys(update).length) return ok(null);
  const { error } = await supabase.from("items").update(update).in("id", ids.slice(0, 1000)).eq("section", "wishlist");
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return ok(null);
}

/** Moves many items to another section (e.g. Wishlist → Places). */
export async function bulkMove(ids: string[], section: Section): Promise<Result> {
  if (!SECTIONS.includes(section)) return fail("Pick a section");
  for (const id of ids.slice(0, 500)) {
    const res = await updateItem(id, { section });
    if (!res.ok) return res;
  }
  return ok(null);
}

export async function bulkDelete(ids: string[]): Promise<Result> {
  const { supabase, user } = await requireUser();
  if (!ids.length) return ok(null);
  let query = supabase.from("items").delete().in("id", ids.slice(0, 1000));
  if (!(await isVaultUnlocked(user.id))) query = query.neq("section", "vault");
  const { error } = await query;
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return ok(null);
}

// ---------- categories ----------

export async function createCategory(name: string): Promise<Result<Category>> {
  const { supabase } = await requireUser();
  const clean = name.trim().slice(0, 40);
  if (!clean) return fail("Give it a name");
  const { data: last } = await supabase.from("categories").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase
    .from("categories")
    .insert({ name: clean, position: (last?.position ?? 0) + 1 })
    .select("id, name, position")
    .single();
  if (error) return fail(error.code === "23505" ? "You already have that category" : error.message);
  revalidatePath("/", "layout");
  return ok(data as Category);
}

export async function renameCategory(id: string, name: string): Promise<Result> {
  const { supabase } = await requireUser();
  const clean = name.trim().slice(0, 40);
  if (!clean) return fail("Give it a name");
  const { error } = await supabase.from("categories").update({ name: clean }).eq("id", id);
  if (error) return fail(error.code === "23505" ? "You already have that category" : error.message);
  revalidatePath("/", "layout");
  return ok(null);
}

/** Deleting a category keeps its items; they just have no category. */
export async function deleteCategory(id: string): Promise<Result> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return ok(null);
}

/**
 * Tries again to read a saved link's name, picture and price (e.g. after a shop blocked the first try).
 * Only fills in what is missing or was a placeholder, so names you typed yourself are kept.
 */
export async function refreshItem(id: string): Promise<Result<{ updated: string[] }>> {
  const { supabase, user, item } = await loadOwnItem(id);
  if (!item) return fail("Not found");
  if (item.section === "vault" && !(await isVaultUnlocked(user.id))) return fail("Unlock the Vault first");
  let preview: LinkPreview;
  try {
    preview = await buildPreview(item.url, await learnedSites());
  } catch {
    return fail("Couldn't read that link");
  }
  const update: Record<string, unknown> = {};
  const updated: string[] = [];
  const placeholderTitle = !item.title || item.title === item.domain || /^(www\.)?[a-z0-9-]+(\.[a-z]{2,})+$/i.test(item.title);
  if (placeholderTitle && preview.title && preview.title !== preview.domain) {
    update.title = preview.title.slice(0, 300);
    updated.push("name");
  }
  if (preview.image_url) {
    update.image_url = item.section === "wishlist" ? await keepThumbnail(supabase, user.id, preview.image_url) : preview.image_url;
    updated.push("picture");
  }
  if (item.section === "wishlist" && !item.price && preview.price) {
    update.price = preview.price;
    updated.push("price");
  }
  if (preview.url !== item.url) {
    update.url = preview.url;
    update.domain = preview.domain;
  }
  if (!Object.keys(update).length) return ok({ updated });
  const { error } = await supabase.from("items").update(update).eq("id", id);
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return ok({ updated });
}
