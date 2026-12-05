import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export const VAULT_COOKIE = "stashly_vault";
/** The Vault locks itself after this long without activity. */
export const VAULT_IDLE_MS = 5 * 60 * 1000;

function secret(): string {
  const s = process.env.VAULT_SECRET;
  if (!s || s.length < 16) throw new Error("VAULT_SECRET is missing or too short");
  return s;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

/** A signed "unlocked at" token, tied to the signed-in user. */
export function makeUnlockToken(userId: string, now = Date.now()): string {
  const payload = `${userId}.${now}`;
  return `${payload}.${sign(payload)}`;
}

export function isUnlockTokenValid(token: string | undefined, userId: string, now = Date.now()): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [uid, ts, mac] = parts;
  if (uid !== userId) return false;
  const expected = Buffer.from(sign(`${uid}.${ts}`));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false;
  const age = now - Number(ts);
  return Number.isFinite(age) && age >= 0 && age < VAULT_IDLE_MS;
}

export const vaultCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: VAULT_IDLE_MS / 1000,
};
