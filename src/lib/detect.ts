import { baseDomain } from "./platform";
import type { Section } from "./types";

const MAPS_HOSTS = ["maps.app.goo.gl", "maps.google.com", "goo.gl"];

export function isGoogleMapsUrl(url: string): boolean {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (host === "maps.app.goo.gl" || host === "maps.google.com") return true;
    if (host === "goo.gl" && u.pathname.startsWith("/maps")) return true;
    if (/(^|\.)google\.[a-z.]+$/.test(host) && u.pathname.startsWith("/maps")) return true;
    return MAPS_HOSTS.includes(host) && u.pathname.includes("maps");
  } catch {
    return false;
  }
}

/** Adult sites recognised out of the box. Every site you save to the Vault is learned on top of this. */
export const KNOWN_ADULT = new Set([
  "pornhub.com",
  "xvideos.com",
  "xnxx.com",
  "xhamster.com",
  "onlyfans.com",
  "fansly.com",
  "redgifs.com",
  "spankbang.com",
  "eporner.com",
  "youporn.com",
  "redtube.com",
  "tube8.com",
  "chaturbate.com",
  "stripchat.com",
  "manyvids.com",
  "clips4sale.com",
  "brazzers.com",
  "rule34.xxx",
  "e-hentai.org",
  "nhentai.net",
  "motherless.com",
  "porntrex.com",
  "thisvid.com",
  "noodlemagazine.com",
  "fapello.com",
  "coomer.su",
  "kemono.su",
]);

/** Shops recognised out of the box. Product pages elsewhere are recognised from the page itself. */
export const KNOWN_SHOPS = new Set([
  "amazon.com",
  "amazon.co.uk",
  "amazon.co.jp",
  "amazon.sg",
  "ebay.com",
  "etsy.com",
  "shopee.sg",
  "shopee.com.my",
  "shopee.co.id",
  "shopee.ph",
  "shopee.co.th",
  "shopee.vn",
  "lazada.sg",
  "lazada.com.my",
  "lazada.co.id",
  "lazada.com.ph",
  "tokopedia.com",
  "aliexpress.com",
  "temu.com",
  "shein.com",
  "uniqlo.com",
  "zara.com",
  "hm.com",
  "nike.com",
  "adidas.com",
  "apple.com",
  "ikea.com",
  "muji.com",
  "zalora.sg",
  "zalora.com.my",
  "asos.com",
  "bestbuy.com",
  "target.com",
  "walmart.com",
  "taobao.com",
  "tmall.com",
]);

export interface DetectInput {
  url: string;
  /** Sites you have saved before, and the section you last saved each one to. */
  learned: Map<string, Section>;
  /** Signals read from the page, when it could be fetched. */
  isProduct?: boolean;
  isAdultPage?: boolean;
}

export interface Detection {
  section: Section | null;
  reason: string | null;
}

export function detectSection({ url, learned, isProduct, isAdultPage }: DetectInput): Detection {
  if (isGoogleMapsUrl(url)) return { section: "places", reason: "Google Maps link" };
  let base = "";
  try {
    base = baseDomain(new URL(url).hostname);
  } catch {
    return { section: null, reason: null };
  }
  const known = learned.get(base);
  if (known === "vault") return { section: "vault", reason: "Site on your Vault list" };
  if (known) return { section: known, reason: "Saved here before" };
  if (KNOWN_ADULT.has(base)) return { section: "vault", reason: "Adult site" };
  if (isAdultPage) return { section: "vault", reason: "Adult page" };
  if (KNOWN_SHOPS.has(base)) return { section: "wishlist", reason: "Shop" };
  if (isProduct) return { section: "wishlist", reason: "Shop page" };
  return { section: null, reason: null };
}
