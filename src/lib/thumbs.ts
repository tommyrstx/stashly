import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchImage } from "./net";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" };

/**
 * Keeps a small copy of a product picture in your Supabase storage and returns its lasting address.
 * Shops like Tokopedia hand out picture links that stop working after about an hour.
 * Already-copied pictures are returned as they are; on any failure the original link is kept.
 */
export async function keepThumbnail(supabase: SupabaseClient, userId: string, imageUrl: string | null | undefined): Promise<string | null> {
  if (!imageUrl || !/^https?:\/\//i.test(imageUrl)) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (base && imageUrl.startsWith(`${base}/storage/`)) return imageUrl;
  const img = await fetchImage(imageUrl);
  if (!img || !EXT[img.type]) return imageUrl;
  const hash = createHash("sha256").update(img.bytes).digest("hex").slice(0, 32);
  const path = `${userId}/${hash}.${EXT[img.type]}`;
  const { error } = await supabase.storage.from("thumbs").upload(path, img.bytes, { contentType: img.type, upsert: true, cacheControl: "31536000" });
  if (error) return imageUrl;
  return supabase.storage.from("thumbs").getPublicUrl(path).data.publicUrl;
}

/** Runs `fn` over `items` with at most `limit` at a time. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}
