"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isVaultUnlocked } from "@/lib/items";
import { buildPreview } from "@/lib/preview";
import { allowedEmail, createClient, requireUser } from "@/lib/supabase/server";
import { PLACE_CATEGORIES, PRIORITIES, SECTIONS, type Item, type LinkPreview, type Priority, type Section } from "@/lib/types";
import { makeUnlockToken, VAULT_COOKIE, vaultCookieOptions } from "@/lib/vault";

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };
const ok = <T,>(data: T): Result<T> => ({ ok: true, data });
const fail = (error: string): Result<never> => ({ ok: false, error });

// ---------- sign in ----------

/** Where links in sign-in emails should lead: this site, whatever address it is opened on. */
async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : undefined;
}

export async function sendLoginCode(email: string): Promise<Result> {
  if (email.trim().toLowerCase() !== allowedEmail()) return fail("This app is private.");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ email: allowedEmail(), options: { shouldCreateUser: true, emailRedirectTo: await siteOrigin() } });
  return error ? fail(error.message) : ok(null);
}

export async function verifyLoginCode(code: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email: allowedEmail(), token: code.trim(), type: "email" });
  if (error) return fail("That code didn't work. Check it, or send a new one.");
  return ok(null);
}

export async function signInWithPassword(email: string, password: string): Promise<Result> {
  if (email.trim().toLowerCase() !== allowedEmail()) return fail("This app is private.");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: allowedEmail(), password });
  return error ? fail("Wrong email or password.") : ok(null);
}

/** Lets you sign in with a password, e.g. on the iPhone home-screen app where email links can't sign you in. */
export async function setPassword(password: string): Promise<Result> {
  const { supabase } = await requireUser();
  if (password.length < 8) return fail("Use at least 8 characters");
  const { error } = await supabase.auth.updateUser({ password });
  return error ? fail(error.message) : ok(null);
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
  };
}

export async function saveItem(input: Partial<Item>): Promise<Result<{ id: string }>> {
  const { supabase } = await requireUser();
  const section = input.section as Section;
  if (!SECTIONS.includes(section)) return fail("Pick where to save it");
  const url = str(input.url, 2000);
  if (!url || !/^https?:\/\//i.test(url)) return fail("That doesn't look like a link");
  const { data, error } = await supabase
    .from("items")
    .insert({ ...clean(input, section), url, domain: str(input.domain, 200) })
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

/** Forgot PIN: prove it's you with your sign-in password, then the PIN is cleared and you set a new one. */
export async function resetPinWithPassword(password: string): Promise<Result> {
  const { user } = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: allowedEmail(), password });
  if (error) return fail("Wrong password. If you haven't set one, add it in Settings first.");
  await supabase.from("settings").update({ pin_hash: null, failed_attempts: 0, locked_until: null }).eq("user_id", user.id);
  revalidatePath("/vault");
  return ok(null);
}
