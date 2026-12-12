import "server-only";
import { detectSection, isGoogleMapsUrl } from "./detect";
import { readMeta } from "./meta";
import { safeFetch } from "./net";
import { categorize, parseGoogleMapsUrl, readNominatim, splitGoogleTitle } from "./places";
import { baseDomain, hostnameOf, platformName } from "./platform";
import { canonicalUrl, readSharedText, titleFromUrl } from "./sharelink";
import type { LinkPreview, Section } from "./types";

/** Pulls the first http(s) URL out of pasted text, adding https:// when it is missing. */
export function normalizeUrl(input: string): string | null {
  const text = input.trim();
  const found = text.match(/https?:\/\/[^\s<>"']+/i)?.[0] ?? text.split(/\s+/)[0];
  if (!found) return null;
  const withScheme = /^https?:\/\//i.test(found) ? found : `https://${found}`;
  try {
    const u = new URL(withScheme);
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

async function reverseGeocode(lat: number, lng: number) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${lat}&lon=${lng}`,
      {
        headers: { "user-agent": "Stashly/1.0 (personal bookmarking app)", "accept-language": "en" },
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!res.ok) return null;
    return readNominatim(await res.json());
  } catch {
    return null;
  }
}

async function previewPlace(url: string): Promise<Partial<LinkPreview>> {
  // Short links (maps.app.goo.gl) redirect to the full URL, which carries the name and coordinates.
  let finalUrl = url;
  let pageTitle: string | null = null;
  let pageDescription: string | null = null;
  let image: string | null = null;
  try {
    const res = await safeFetch(url, { timeoutMs: 8000 });
    finalUrl = res.finalUrl;
    if (res.body) {
      const meta = readMeta(res.body, res.finalUrl);
      pageTitle = meta.title;
      pageDescription = meta.description;
      image = meta.image;
    }
  } catch {
    /* fall back to whatever the original URL tells us */
  }
  const fromUrl = parseGoogleMapsUrl(finalUrl);
  const fromTitle = splitGoogleTitle(pageTitle);
  const geo = fromUrl.lat !== null && fromUrl.lng !== null ? await reverseGeocode(fromUrl.lat, fromUrl.lng) : null;
  const name = fromUrl.name ?? fromTitle.name ?? geo?.name ?? "Saved place";
  return {
    title: name,
    description: pageDescription,
    // Google's generic map thumbnails aren't useful; only keep a real photo.
    image_url: image && !image.includes("maps.google") && !image.includes("staticmap") ? image : null,
    site_name: "Google Maps",
    lat: fromUrl.lat,
    lng: fromUrl.lng,
    address: fromTitle.address ?? geo?.address ?? null,
    city: geo?.city ?? null,
    area: geo?.area ?? null,
    category: categorize(pageDescription) ?? geo?.category ?? categorize(name) ?? null,
  };
}

export async function buildPreview(rawUrl: string, learned: Map<string, Section>): Promise<LinkPreview> {
  const url = normalizeUrl(rawUrl);
  if (!url) throw new Error("That doesn't look like a link");
  const domain = baseDomain(hostnameOf(url));
  const base: LinkPreview = {
    url,
    section: null,
    reason: null,
    title: domain,
    description: null,
    image_url: null,
    site_name: null,
    domain,
    price: null,
    platform: null,
    category: null,
    city: null,
    area: null,
    address: null,
    lat: null,
    lng: null,
  };

  if (isGoogleMapsUrl(url)) {
    const place = await previewPlace(url);
    return { ...base, ...place, section: "places", reason: "Google Maps link", title: place.title ?? base.title };
  }

  let isProduct = false;
  let isAdult = false;
  let finalUrl = url;
  try {
    const res = await safeFetch(url);
    finalUrl = res.finalUrl;
    if (res.body) {
      const meta = readMeta(res.body, res.finalUrl);
      isProduct = meta.isProduct;
      isAdult = meta.isAdult;
      if (meta.title && !/^(tokopedia|shopee|just a moment|access denied|attention required)\b/i.test(meta.title)) base.title = meta.title;
      base.description = meta.description;
      base.image_url = meta.image;
      base.site_name = meta.siteName;
      base.price = meta.price;
    }
  } catch (e) {
    /* Some sites block previews. The link still saves, named from the shared text or its address. */
    console.warn("preview: fetch failed", hostnameOf(url), e instanceof Error ? e.message : e);
  }
  if (base.title === domain || !base.image_url) {
    console.warn("preview: incomplete", hostnameOf(url), "->", hostnameOf(finalUrl), {
      title: base.title !== domain,
      image: Boolean(base.image_url),
    });
  }

  // Short share links (tk.tokopedia.com, shp.ee, …) are kept as the product page they lead to.
  const resolved = canonicalUrl(url, finalUrl);
  if (resolved !== url) {
    base.url = resolved;
    base.domain = baseDomain(hostnameOf(resolved));
  }
  // Shop apps' Share button adds the product name and price around the link; use them if the page gave none.
  const shared = readSharedText(rawUrl);
  if (base.title === domain && shared.title) base.title = shared.title;
  base.price ??= shared.price;
  if (base.title === domain) base.title = titleFromUrl(base.url) ?? domain;

  const { section, reason } = detectSection({ url: base.url, learned, isProduct, isAdultPage: isAdult });
  return { ...base, section, reason, platform: platformName(base.url) };
}
