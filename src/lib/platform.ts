/** Turns hostnames into clean, human platform names, fully automatically. */

const STRIP_PREFIXES = ["www.", "m.", "mobile.", "old.", "new.", "en.", "amp."];

/** Different hostnames that belong to the same platform. */
const ALIASES: Record<string, string> = {
  "twitter.com": "x.com",
  "t.co": "x.com",
  "fxtwitter.com": "x.com",
  "vxtwitter.com": "x.com",
  "redd.it": "reddit.com",
  "redgifs.com": "redgifs.com",
  "youtu.be": "youtube.com",
  "instagr.am": "instagram.com",
  "vm.tiktok.com": "tiktok.com",
  "onlyfans.com": "onlyfans.com",
  "fansly.com": "fansly.com",
  "amzn.to": "amazon.com",
  "a.co": "amazon.com",
};

/** Nicer display names where capitalising the domain would look wrong. */
const NAMES: Record<string, string> = {
  "x.com": "X",
  "reddit.com": "Reddit",
  "pornhub.com": "Pornhub",
  "onlyfans.com": "OnlyFans",
  "xvideos.com": "XVideos",
  "xhamster.com": "xHamster",
  "redgifs.com": "RedGIFs",
  "youtube.com": "YouTube",
  "tiktok.com": "TikTok",
  "instagram.com": "Instagram",
  "fansly.com": "Fansly",
  "spankbang.com": "SpankBang",
  "eporner.com": "Eporner",
  "youporn.com": "YouPorn",
  "chaturbate.com": "Chaturbate",
  "manyvids.com": "ManyVids",
  "patreon.com": "Patreon",
  "tumblr.com": "Tumblr",
  "bsky.app": "Bluesky",
};

/** Second-level parts of two-part public suffixes, e.g. co.uk, com.au, co.jp. */
const SLD = new Set(["co", "com", "net", "org", "ac", "gov", "edu", "ne", "or"]);

export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/** "old.reddit.com" → "reddit.com", "uk.pornhub.com" → "pornhub.com", "shop.example.co.uk" → "example.co.uk" */
export function baseDomain(hostname: string): string {
  let host = hostname.toLowerCase().replace(/\.$/, "");
  for (const p of STRIP_PREFIXES) if (host.startsWith(p)) host = host.slice(p.length);
  if (ALIASES[host]) return ALIASES[host];
  const parts = host.split(".");
  if (parts.length <= 2) return ALIASES[host] ?? host;
  const tld = parts[parts.length - 1];
  const sld = parts[parts.length - 2];
  const keep = tld.length === 2 && SLD.has(sld) ? 3 : 2;
  const base = parts.slice(-keep).join(".");
  return ALIASES[base] ?? base;
}

export function platformName(urlOrHost: string): string {
  const host = urlOrHost.includes("/") ? hostnameOf(urlOrHost) : urlOrHost;
  const base = baseDomain(host);
  if (NAMES[base]) return NAMES[base];
  const label = base.split(".")[0] ?? base;
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : "Other";
}
