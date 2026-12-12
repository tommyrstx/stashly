import { describe, expect, it } from "vitest";
import { detectSection, isGoogleMapsUrl } from "./detect";
import { formatPrice, readMeta } from "./meta";
import { categorize, parseGoogleMapsUrl, readNominatim, splitGoogleTitle } from "./places";
import { baseDomain, platformName } from "./platform";
import type { Section } from "./types";

const none = new Map<string, Section>();

describe("platform names", () => {
  it("merges aliases and strips prefixes", () => {
    expect(platformName("https://twitter.com/a/status/1")).toBe("X");
    expect(platformName("https://x.com/a")).toBe("X");
    expect(platformName("https://old.reddit.com/r/a")).toBe("Reddit");
    expect(platformName("https://redd.it/abc")).toBe("Reddit");
    expect(platformName("https://www.pornhub.com/view_video.php?v=1")).toBe("Pornhub");
    expect(platformName("https://uk.pornhub.com/view")).toBe("Pornhub");
  });
  it("names unknown sites from their domain", () => {
    expect(platformName("https://cdn.somesite.net/x")).toBe("Somesite");
    expect(baseDomain("shop.example.co.uk")).toBe("example.co.uk");
  });
});

describe("section detection", () => {
  it("sends Google Maps links to Places", () => {
    expect(isGoogleMapsUrl("https://maps.app.goo.gl/abc123")).toBe(true);
    expect(isGoogleMapsUrl("https://www.google.com/maps/place/Foo")).toBe(true);
    expect(isGoogleMapsUrl("https://www.google.com/search?q=maps")).toBe(false);
    expect(detectSection({ url: "https://maps.app.goo.gl/abc", learned: none }).section).toBe("places");
  });
  it("sends adult sites to the Vault", () => {
    expect(detectSection({ url: "https://www.pornhub.com/view_video.php", learned: none }).section).toBe("vault");
  });
  it("learns from earlier saves", () => {
    const learned = new Map<string, Section>([["reddit.com", "vault"]]);
    expect(detectSection({ url: "https://old.reddit.com/r/x", learned })).toEqual({ section: "vault", reason: "Site on your Vault list" });
    const moved = new Map<string, Section>([["etsy.com", "places"]]);
    expect(detectSection({ url: "https://www.etsy.com/listing/1", learned: moved }).section).toBe("places");
  });
  it("sends shops and product pages to the Wishlist", () => {
    expect(detectSection({ url: "https://www.uniqlo.com/us/en/products/E1", learned: none }).section).toBe("wishlist");
    expect(detectSection({ url: "https://smallbrand.com/p/1", learned: none, isProduct: true }).section).toBe("wishlist");
  });
  it("leaves unknown links for you to pick", () => {
    expect(detectSection({ url: "https://example.com/article", learned: none }).section).toBeNull();
  });
});

describe("Google Maps parsing", () => {
  it("reads the name and precise coordinates", () => {
    const r = parseGoogleMapsUrl(
      "https://www.google.com/maps/place/Fuglen+Tokyo/@35.6659,139.6928,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d35.66595!4d139.69283",
    );
    expect(r).toEqual({ name: "Fuglen Tokyo", lat: 35.66595, lng: 139.69283 });
  });
  it("handles ?q= coordinates and the EU consent page", () => {
    expect(parseGoogleMapsUrl("https://maps.google.com/?q=1.2816,103.8636")).toEqual({ name: null, lat: 1.2816, lng: 103.8636 });
    const wrapped = `https://consent.google.com/m?continue=${encodeURIComponent("https://www.google.com/maps/place/Cafe+X/@1,2,15z")}`;
    expect(parseGoogleMapsUrl(wrapped)).toEqual({ name: "Cafe X", lat: 1, lng: 2 });
  });
  it("splits Google's page title", () => {
    expect(splitGoogleTitle("Fuglen Tokyo · 1-16-11 Tomigaya, Shibuya City, Tokyo")).toEqual({
      name: "Fuglen Tokyo",
      address: "1-16-11 Tomigaya, Shibuya City, Tokyo",
    });
  });
});

describe("place categories", () => {
  it("maps keywords to categories in priority order", () => {
    expect(categorize("★★★★☆ · Coffee shop")).toBe("Coffee shop");
    expect(categorize("Sushi bar")).toBe("Dining");
    expect(categorize("Wine bar")).toBe("Bars");
    expect(categorize("ice_cream")).toBe("Dessert");
    expect(categorize("museum")).toBe("Attractions");
    expect(categorize("park")).toBe("Nature");
    expect(categorize("clothes", "shop")).toBe("Shopping");
    expect(categorize("hostel")).toBe("Stays");
    expect(categorize("yes")).toBeNull();
  });
  it("reads OpenStreetMap results, with Tokyo wards as areas", () => {
    const r = readNominatim({
      category: "amenity",
      type: "cafe",
      name: "Fuglen",
      address: { city: "Shibuya", state: "Tokyo", country_code: "jp", suburb: "Tomigaya" },
    });
    expect(r.category).toBe("Coffee shop");
    expect(r.city).toBe("Shibuya");
    const ward = readNominatim({ type: "cafe", address: { city: "Shibuya City", state: "Tokyo", country_code: "jp" } });
    expect(ward.city).toBe("Tokyo");
    expect(ward.area).toBe("Shibuya");
    const sg = readNominatim({ type: "park", address: { city: "Singapore", suburb: "Marina South" } });
    expect(sg).toMatchObject({ city: "Singapore", area: "Marina South", category: "Nature" });
  });
});

describe("page metadata", () => {
  it("reads Open Graph tags and prices", () => {
    const html = `<html><head><title>Fallback</title>
      <meta property="og:title" content="Linen overshirt &amp; more">
      <meta property="og:image" content="/img/a.jpg">
      <meta property="og:type" content="product">
      <meta property="product:price:amount" content="49.00">
      <meta property="product:price:currency" content="USD"></head></html>`;
    const m = readMeta(html, "https://shop.com/p/1");
    expect(m.title).toBe("Linen overshirt & more");
    expect(m.image).toBe("https://shop.com/img/a.jpg");
    expect(m.price).toBe("$49");
    expect(m.isProduct).toBe(true);
  });
  it("finds products in JSON-LD", () => {
    const html = `<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Lamp","offers":{"price":"85.5","priceCurrency":"SGD"}}</script>`;
    const m = readMeta(html, "https://x.com");
    expect(m).toMatchObject({ title: "Lamp", price: "S$85.50", isProduct: true });
  });
  it("formats prices", () => {
    expect(formatPrice("1299", "JPY")).toBe("¥1,299");
    expect(formatPrice("10", "CHF")).toBe("10 CHF");
    expect(formatPrice(null)).toBeNull();
  });
});

import { buildBookmarklet, parseImport } from "./bookmarklet";

describe("bulk import parsing", () => {
  it("reads the bookmark's JSON", () => {
    const r = parseImport(JSON.stringify({ v: 1, source: "Shopee", items: [{ url: "https://shopee.co.id/a-i.1.2", title: "A", price: "Rp1" }, { url: "javascript:alert(1)" }] }));
    expect(r.source).toBe("Shopee");
    expect(r.items).toEqual([{ url: "https://shopee.co.id/a-i.1.2", title: "A", price: "Rp1" }]);
  });
  it("pulls links out of any pasted text and drops duplicates", () => {
    const r = parseImport("look https://a.com/x and https://b.com/y, again https://a.com/x");
    expect(r.items.map((i) => i.url)).toEqual(["https://a.com/x", "https://b.com/y"]);
  });
  it("builds a bookmarklet that targets this site", () => {
    const code = decodeURIComponent(buildBookmarklet("https://stashly.example").slice("javascript:".length));
    expect(code).toContain("https://stashly.example");
    expect(() => new Function(code)).not.toThrow();
  });
});

import { priceValue, suggestCategory } from "./wishcats";

describe("wishlist categories", () => {
  const cats = ["Care", "Fasyun", "Coffee", "Audio", "Run", "Osmo", "Workspace", "Badminton", "Random"].map((name, i) => ({ id: `c${i}`, name }));
  const name = (title: string) => cats.find((c) => c.id === suggestCategory(title, cats))?.name ?? null;
  it("suggests from the product name", () => {
    expect(name("Hario V60 Dripper 02 Keramik")).toBe("Coffee");
    expect(name("Sony WH-1000XM5 Headphones")).toBe("Audio");
    expect(name("Nike Pegasus 41 Running Shoes")).toBe("Run");
    expect(name("Kemeja Linen Pria Lengan Panjang")).toBe("Fasyun");
    expect(name("DJI Osmo Pocket 3 Creator Combo")).toBe("Osmo");
    expect(name("Raket Yonex Astrox 88D")).toBe("Badminton");
    expect(name("Serum Niacinamide 10%")).toBe("Care");
  });
  it("stays empty when unsure, and only uses categories you have", () => {
    expect(name("Gift card 100k")).toBeNull();
    expect(name("Tenda camping 4 orang")).toBeNull(); // no Outdoors category in this list
  });
  it("reads prices for sorting", () => {
    expect(priceValue("Rp1.299.000")).toBe(1299000);
    expect(priceValue("Rp89.500")).toBe(89500);
    expect(priceValue("$85.50")).toBe(85.5);
    expect(priceValue("RM 1,250")).toBe(1250);
    expect(priceValue(null)).toBeNull();
  });
});

import { canonicalUrl, readSharedText, titleFromUrl } from "./sharelink";

describe("shared shop links", () => {
  it("keeps the product page a short link leads to, without tracking", () => {
    expect(canonicalUrl("https://tk.tokopedia.com/ZSGYcvbf8/", "https://www.tokopedia.com/shop/kacang-mix-123456789012?utm_source=x&t_id=1")).toBe(
      "https://www.tokopedia.com/shop/kacang-mix-123456789012",
    );
    expect(canonicalUrl("https://example.com/a?x=1", "https://example.com/a?x=1")).toBe("https://example.com/a?x=1");
    expect(canonicalUrl("https://tk.tokopedia.com/abc/", "https://tk.tokopedia.com/abc/")).toBe("https://tk.tokopedia.com/abc/");
  });
  it("reads the name and price from Tokopedia's share text", () => {
    expect(readSharedText("Cek Kacang Mix Sehat 1kg seharga Rp170.200 di Tokopedia! https://tk.tokopedia.com/ZSGYcvbf8/")).toEqual({
      title: "Kacang Mix Sehat 1kg",
      price: "Rp170.200",
    });
    expect(readSharedText("https://tk.tokopedia.com/ZSGYcvbf8/")).toEqual({ title: null, price: null });
  });
  it("makes a name from a product address", () => {
    expect(titleFromUrl("https://www.tokopedia.com/healthysnacksvip/kacang-mix-sehat-panggang-1731938723464512778")).toBe("Kacang mix sehat panggang");
    expect(titleFromUrl("https://shopee.co.id/Linen-Overshirt-Sand-i.123.456")).toBe("Linen Overshirt Sand");
    expect(titleFromUrl("https://tk.tokopedia.com/ZSGYcvbf8/")).toBeNull();
  });
});
