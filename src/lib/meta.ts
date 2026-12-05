import { parse } from "node-html-parser";

export interface PageMeta {
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
  price: string | null;
  isProduct: boolean;
  isAdult: boolean;
}

const CURRENCY_SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JPY: "¥", SGD: "S$", MYR: "RM", IDR: "Rp" };

export function formatPrice(amount: string | number | null | undefined, currency?: string | null): string | null {
  if (amount === null || amount === undefined || amount === "") return null;
  const n = typeof amount === "number" ? amount : Number(String(amount).replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  const code = (currency ?? "").toUpperCase().trim();
  const digits = Number.isInteger(n) ? 0 : 2;
  const value = n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: 2 });
  if (!code) return value;
  const sym = CURRENCY_SYMBOL[code];
  return sym ? `${sym}${value}` : `${value} ${code}`;
}

function findProductInJsonLd(node: unknown): { price?: unknown; currency?: unknown; image?: unknown; name?: unknown } | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findProductInJsonLd(n);
      if (r) return r;
    }
    return null;
  }
  const obj = node as Record<string, unknown>;
  const type = obj["@type"];
  const types = Array.isArray(type) ? type : [type];
  if (types.some((t) => typeof t === "string" && t.toLowerCase() === "product")) {
    let offers = obj.offers as Record<string, unknown> | Record<string, unknown>[] | undefined;
    if (Array.isArray(offers)) offers = offers[0];
    const price = offers?.price ?? offers?.lowPrice;
    const image = Array.isArray(obj.image) ? obj.image[0] : obj.image;
    return { price, currency: offers?.priceCurrency, image, name: obj.name };
  }
  if (obj["@graph"]) return findProductInJsonLd(obj["@graph"]);
  return null;
}

export function readMeta(html: string, pageUrl: string): PageMeta {
  const root = parse(html, { blockTextElements: { script: true, style: false, noscript: false, pre: false } });
  const metas = new Map<string, string>();
  for (const m of root.querySelectorAll("meta")) {
    const key = (m.getAttribute("property") ?? m.getAttribute("name") ?? m.getAttribute("itemprop") ?? "").toLowerCase();
    const content = m.getAttribute("content");
    if (key && content && !metas.has(key)) metas.set(key, content.trim());
  }
  const get = (...keys: string[]) => {
    for (const k of keys) {
      const v = metas.get(k);
      if (v) return v;
    }
    return null;
  };

  let product: ReturnType<typeof findProductInJsonLd> = null;
  for (const s of root.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      product = findProductInJsonLd(JSON.parse(s.text));
      if (product) break;
    } catch {
      /* ignore broken JSON-LD */
    }
  }

  const resolve = (src: string | null | undefined) => {
    if (!src || typeof src !== "string") return null;
    try {
      const u = new URL(src, pageUrl);
      return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
    } catch {
      return null;
    }
  };

  const rawImage =
    get("og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src") ??
    (typeof product?.image === "string" ? product.image : null);

  const amount = get("product:price:amount", "og:price:amount", "price") ?? (product?.price as string | undefined) ?? null;
  const currency =
    get("product:price:currency", "og:price:currency", "pricecurrency") ?? (product?.currency as string | undefined) ?? null;

  const ogType = (get("og:type") ?? "").toLowerCase();
  const rating = (get("rating") ?? "").toLowerCase();
  const title =
    get("og:title", "twitter:title") ?? (typeof product?.name === "string" ? product.name : null) ?? (root.querySelector("title")?.text.trim() || null);

  return {
    title: title ? decodeEntities(title) : null,
    description: decodeEntities(get("og:description", "twitter:description", "description")),
    image: resolve(rawImage),
    siteName: decodeEntities(get("og:site_name", "application-name")),
    price: formatPrice(amount, currency),
    isProduct: ogType.includes("product") || Boolean(product) || Boolean(get("product:price:amount", "og:price:amount")),
    isAdult: rating.includes("adult") || rating.includes("rta-5042") || rating.includes("mature"),
  };
}

function decodeEntities(s: string | null): string | null {
  if (!s) return s;
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .trim();
}
