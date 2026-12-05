import type { PlaceCategory } from "./types";

/** Keyword rules, checked in order. The first match wins, so "sushi bar" is Dining and "coffee shop" is Coffee shop. */
const RULES: [PlaceCategory, RegExp][] = [
  ["Coffee shop", /\b(coffee|caf[eé]|espresso|roaster|roastery|tea ?house|teahouse)\b/],
  ["Dessert", /\b(dessert|bakery|patisserie|p[aâ]tisserie|ice ?cream|gelato|cake|donut|doughnut|sweets|pastry|confectionery|chocolate|cr[eê]pe)\b/],
  ["Dining", /\b(restaurant|ramen|sushi|food|diner|bistro|eatery|noodle|bbq|barbecue|grill|steak|pizza|pizzeria|burger|cuisine|hawker|kitchen|dining|izakaya|yakitori|brasserie|trattoria|taqueria|dim ?sum|fast food)\b/],
  ["Bars", /\b(bar|pub|brewery|brewpub|cocktail|wine|nightclub|night ?club|lounge|biergarten|speakeasy|taproom)\b/],
  ["Stays", /\b(hotel|hostel|resort|inn|ryokan|guest ?house|motel|villa|lodging|lodge|apartment|bnb|campsite)\b/],
  ["Attractions", /\b(museum|gallery|attraction|landmark|temple|shrine|church|cathedral|mosque|monument|theme ?park|zoo|aquarium|castle|viewpoint|tourist|historic|palace|observation|tower|memorial|place of worship|artwork)\b/],
  ["Nature", /\b(park|garden|beach|lake|mountain|waterfall|nature|forest|trail|hiking|island|peak|hot spring|onsen|reserve|natural|cliff|cave|valley|bay|wood)\b/],
  ["Shopping", /\b(shop|store|mall|market|boutique|bookstore|bookshop|outlet|department|supermarket|clothes|fashion)\b/],
];

export function categorize(...texts: (string | null | undefined)[]): PlaceCategory | null {
  const text = texts
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .replace(/_/g, " ");
  if (!text) return null;
  for (const [cat, re] of RULES) if (re.test(text)) return cat;
  return null;
}

export interface MapsLink {
  name: string | null;
  lat: number | null;
  lng: number | null;
}

/** Reads the place name and coordinates out of a (resolved) Google Maps URL. */
export function parseGoogleMapsUrl(raw: string): MapsLink {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { name: null, lat: null, lng: null };
  }
  // EU consent interstitial wraps the real URL.
  if (url.hostname.startsWith("consent.")) {
    const cont = url.searchParams.get("continue");
    if (cont) return parseGoogleMapsUrl(cont);
  }
  const path = decodeURIComponent(url.pathname.replace(/\+/g, " "));
  let name: string | null = null;
  const place = path.match(/\/maps\/place\/([^/]+)/);
  if (place) name = place[1].trim();
  const q = url.searchParams.get("q") ?? url.searchParams.get("query");

  let lat: number | null = null;
  let lng: number | null = null;
  const precise = raw.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  const at = raw.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const qCoords = q?.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  const m = precise ?? at ?? qCoords;
  if (m) {
    lat = Number(m[1]);
    lng = Number(m[2]);
  }
  if (!name && q && !qCoords) name = q.trim();
  if (name && /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(name)) name = null;
  return { name, lat, lng };
}

/** Google's page title looks like "Fuglen Tokyo · 1-16-11 Tomigaya, Shibuya City, Tokyo 151-0063, Japan". */
export function splitGoogleTitle(title: string | null): { name: string | null; address: string | null } {
  if (!title) return { name: null, address: null };
  const clean = title.replace(/\s*-\s*Google Maps\s*$/i, "").trim();
  const [name, ...rest] = clean.split(" · ");
  return { name: name?.trim() || null, address: rest.join(" · ").trim() || null };
}

export interface ReverseGeocode {
  city: string | null;
  area: string | null;
  address: string | null;
  category: PlaceCategory | null;
  name: string | null;
}

type NominatimAddress = Record<string, string | undefined>;

/** Turns a Nominatim (OpenStreetMap) reverse-geocode result into city, area and category. */
export function readNominatim(json: {
  category?: string;
  type?: string;
  name?: string;
  display_name?: string;
  address?: NominatimAddress;
}): ReverseGeocode {
  const a = json.address ?? {};
  let city = a.city ?? a.town ?? a.village ?? a.municipality ?? a.county ?? a.state ?? null;
  let area = a.suburb ?? a.neighbourhood ?? a.quarter ?? a.city_district ?? null;
  // Tokyo's wards are cities in OpenStreetMap; show "Tokyo" with the ward as the area.
  if (a.country_code === "jp" && a.state?.toLowerCase().includes("tokyo") && a.city && /(-ku| City| Ward)$/i.test(a.city)) {
    area = a.city.replace(/( City| Ward)$/i, "");
    city = "Tokyo";
  }
  if (city === "Tokyo" && area) area = area.replace(/ City$/, "");
  return {
    city,
    area: area && area !== city ? area : null,
    address: json.display_name ?? null,
    category: categorize(json.type, json.category === "shop" ? "shop" : null),
    name: json.name || null,
  };
}
