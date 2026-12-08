/**
 * The "Copy to Stashly" bookmarklet. Run on a Shopee or Tokopedia wishlist page, it scrolls to load
 * every item, reads each product's link, name, price and image from the page you're looking at, and
 * opens Stashly's Import page with them. Nothing leaves your browser except to your own Stashly.
 */

export const IMPORT_HASH = "#stashly=";

/** Runs inside the shop's page. Kept as plain ES2017 with no outside references. */
function collect(origin: string, hashPrefix: string) {
  const host = location.hostname;
  const isShopee = /shopee\./.test(host);
  const isTokopedia = /tokopedia\.com$/.test(host);
  if (!isShopee && !isTokopedia) {
    alert("Open your Shopee or Tokopedia wishlist page first, then click Copy to Stashly.");
    return;
  }

  const RESERVED = /^(help|discovery|cart|wishlist|search|p|promo|user|login|register|about|blog|careers|feed|play|seller|edu|top-up|pulsa|events|find|hot|official-store|rekomendasi|tokopoints)$/i;
  const PRICE = /(Rp|RM|S\$|₱|฿|\$)\s?\d[\d.,]*/;

  const productUrl = (a: HTMLAnchorElement): string | null => {
    const href = a.href;
    if (!href) return null;
    try {
      let u = new URL(href);
      // Tokopedia ads wrap the real link: ta.tokopedia.com/...?r=<url>
      if (u.hostname.startsWith("ta.") && u.searchParams.get("r")) u = new URL(u.searchParams.get("r") as string);
      if (isShopee) {
        if (!/-i\.\d+\.\d+$|\/product\/\d+\/\d+/.test(u.pathname)) return null;
        return u.origin + u.pathname;
      }
      if (!/tokopedia\.com$/.test(u.hostname)) return null;
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts.length !== 2 || RESERVED.test(parts[0])) return null;
      return "https://www.tokopedia.com/" + parts.join("/");
    } catch {
      return null;
    }
  };

  const card = (a: HTMLElement) => {
    let el: HTMLElement = a;
    for (let i = 0; i < 4 && el.parentElement; i++) {
      if (el.querySelector("img") && PRICE.test(el.innerText || "")) return el;
      el = el.parentElement;
    }
    return a;
  };

  const read = () => {
    const seen: Record<string, boolean> = {};
    const items: { url: string; title: string; price: string | null; image: string | null }[] = [];
    document.querySelectorAll("a[href]").forEach((node) => {
      const a = node as HTMLAnchorElement;
      const url = productUrl(a);
      if (!url || seen[url]) return;
      const box = card(a);
      const img = (box.querySelector("img") as HTMLImageElement | null) || null;
      const text = (box.innerText || a.innerText || "").split("\n").map((s) => s.trim()).filter(Boolean);
      const title =
        (img && img.alt && img.alt.length > 3 ? img.alt : "") ||
        text.filter((s) => s.length > 8 && !PRICE.test(s)).sort((x, y) => y.length - x.length)[0] ||
        "";
      const priceLine = text.find((s) => PRICE.test(s));
      const price = priceLine ? (priceLine.match(PRICE) as RegExpMatchArray)[0] : null;
      const image = img ? img.currentSrc || img.src || img.getAttribute("data-src") : null;
      seen[url] = true;
      items.push({ url, title: title.slice(0, 300), price, image: image && /^https?:/.test(image) ? image : null });
    });
    return items;
  };

  const banner = document.createElement("div");
  banner.style.cssText =
    "position:fixed;z-index:2147483647;left:50%;top:16px;transform:translateX(-50%);background:#000;color:#fff;font:600 14px -apple-system,system-ui,sans-serif;padding:12px 18px;border-radius:12px;border:2px solid #34D399;box-shadow:0 8px 24px rgba(0,0,0,.4)";
  banner.textContent = "Stashly: loading all items…";
  document.body.appendChild(banner);

  // Scroll until the page stops growing, so lazy-loaded items appear.
  let last = -1;
  let still = 0;
  let rounds = 0;
  const tick = () => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    const h = document.documentElement.scrollHeight;
    const count = read().length;
    banner.textContent = "Stashly: found " + count + " items, loading more…";
    still = h === last ? still + 1 : 0;
    last = h;
    rounds++;
    if (still < 3 && rounds < 80) {
      setTimeout(tick, 900);
      return;
    }
    const items = read();
    banner.remove();
    if (!items.length) {
      alert("Stashly couldn't find any products on this page. Open your wishlist or liked items page and try again.");
      return;
    }
    const payload = JSON.stringify({ v: 1, source: isShopee ? "Shopee" : "Tokopedia", items });
    try {
      navigator.clipboard.writeText(payload);
    } catch {
      /* opening Stashly below is enough */
    }
    const w = window.open(origin + "/import" + hashPrefix + encodeURIComponent(payload), "_blank");
    if (!w) alert("Copied " + items.length + " items. Open Stashly → Settings → Import and paste.");
  };
  tick();
}

export function buildBookmarklet(origin: string): string {
  const body = `(${collect.toString()})(${JSON.stringify(origin)}, ${JSON.stringify(IMPORT_HASH)});`;
  return "javascript:" + encodeURIComponent(body);
}

export interface ImportItem {
  url: string;
  title?: string | null;
  price?: string | null;
  image?: string | null;
}

/** Reads what was pasted or passed in: the bookmarklet's JSON, or any text containing links. */
export function parseImport(text: string): { source: string | null; items: ImportItem[] } {
  const trimmed = text.trim();
  if (!trimmed) return { source: null, items: [] };
  try {
    const data = JSON.parse(trimmed);
    const list = Array.isArray(data) ? data : data?.items;
    if (Array.isArray(list)) {
      const items = list
        .map((x: unknown) => (typeof x === "string" ? { url: x } : (x as ImportItem)))
        .filter((x: ImportItem) => typeof x?.url === "string" && /^https?:\/\//i.test(x.url));
      return { source: typeof data?.source === "string" ? data.source : null, items: dedupe(items) };
    }
  } catch {
    /* not JSON: fall through to plain links */
  }
  // Trailing punctuation from sentences or lists ("…/y," or "…/y.") isn't part of the link.
  const urls = (trimmed.match(/https?:\/\/[^\s<>"'\])]+/gi) ?? []).map((u) => u.replace(/[.,;:!?]+$/, ""));
  return { source: null, items: dedupe(urls.map((url) => ({ url }))) };
}

function dedupe(items: ImportItem[]): ImportItem[] {
  const seen = new Set<string>();
  return items.filter((i) => (seen.has(i.url) ? false : (seen.add(i.url), true)));
}
