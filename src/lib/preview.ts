import "server-only";
import { detectSection, isGoogleMapsUrl } from "./detect";
import { readMeta } from "./meta";
import { safeFetch } from "./net";
import { categorize, parseGoogleMapsUrl, readNominatim, splitGoogleTitle } from "./places";
import { baseDomain, hostnameOf, platformName } from "./platform";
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
  try {
    const res = await safeFetch(url);
    if (res.body) {
      const meta = readMeta(res.body, res.finalUrl);
      isProduct = meta.isProduct;
      isAdult = meta.isAdult;
      base.title = meta.title ?? base.title;
      base.description = meta.description;
      base.image_url = meta.image;
      base.site_name = meta.siteName;
      base.price = meta.price;
    }
  } catch {
    /* Some sites block previews. The link still saves with its domain as the title. */
  }

  const { section, reason } = detectSection({ url, learned, isProduct, isAdultPage: isAdult });
  return { ...base, section, reason, platform: platformName(url) };
}
