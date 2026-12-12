/** Helpers for links shared from shop apps. */

const SHORT_LINK_HOSTS = /^(tk\.tokopedia\.com|tokopedia\.link|s\.shopee\.[a-z.]+|shp\.ee|[a-z]{2}\.shp\.ee|shope\.ee|amzn\.to|a\.co|bit\.ly)$/i;
const SHOP_HOSTS = /(^|\.)(tokopedia\.com|shopee\.[a-z.]+)$/i;

/** The address to keep: short share links become the page they lead to, without tracking parameters. */
export function canonicalUrl(original: string, final: string): string {
  try {
    const o = new URL(original);
    const f = new URL(final);
    const short = SHORT_LINK_HOSTS.test(o.hostname);
    if (!short && o.hostname !== f.hostname) return original;
    // A short link that didn't lead anywhere new stays as it was.
    if (short && o.hostname === f.hostname) return original;
    // Product pages on these shops are fully identified by their path.
    if (SHOP_HOSTS.test(f.hostname) && f.pathname.split("/").filter(Boolean).length >= 1) return `${f.origin}${f.pathname}`.replace(/\/$/, "");
    return short ? f.toString() : original;
  } catch {
    return original;
  }
}

/**
 * Reads the words around a shared link, e.g. Tokopedia's
 * "Cek Kacang Mix Sehat 1kg seharga Rp170.200 di Tokopedia! https://tk.tokopedia.com/…".
 */
export function readSharedText(text: string): { title: string | null; price: string | null } {
  const words = text.replace(/https?:\/\/\S+/gi, " ").replace(/\s+/g, " ").trim();
  if (!words) return { title: null, price: null };
  const price = words.match(/(Rp|RM|S\$|₱|฿|\$)\s?\d[\d.,]*\d/)?.[0].replace(/\s/g, "") ?? null;
  const title = words
    .replace(/^(cek|lihat|check out|beli|yuk beli)\s+/i, "")
    .replace(/\s*(seharga|dengan harga|for|harga)\s+(Rp|RM|S\$|\$).*$/i, "")
    .replace(/\s*(di|on|at)\s+(tokopedia|shopee)\b.*$/i, "")
    .replace(/[!.\s]+$/, "")
    .trim();
  return { title: title.length >= 4 && !/^(tokopedia|shopee)$/i.test(title) ? title.slice(0, 300) : null, price };
}

/** A readable name from a product address, e.g. ".../kacang-mix-sehat-1kg-1731938723464512778" → "Kacang mix sehat 1kg". */
export function titleFromUrl(url: string): string | null {
  try {
    const last = new URL(url).pathname.split("/").filter(Boolean).pop();
    // Only product slugs (words joined by dashes) make a name; short codes like "ZSGYcvbf8" don't.
    if (!last || !/[-_]/.test(last)) return null;
    const words = decodeURIComponent(last)
      .replace(/-i\.\d+\.\d+$/, "") // Shopee item ids
      .replace(/-\d{8,}$/, "") // Tokopedia item ids
      .replace(/[-_]+/g, " ")
      .trim();
    if (words.length < 6 || !/[a-z]{3}/i.test(words)) return null;
    return words.charAt(0).toUpperCase() + words.slice(1);
  } catch {
    return null;
  }
}
