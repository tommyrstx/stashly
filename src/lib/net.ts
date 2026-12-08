import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateIp(v6.slice(7));
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80");
}

/** Only fetch public http(s) addresses, so a saved link can never make the server call itself or a private network. */
async function assertPublic(url: URL): Promise<void> {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only web links are supported");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("Blocked host");
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  if (addresses.length === 0 || addresses.some(isPrivateIp)) throw new Error("Blocked host");
}

export interface FetchResult {
  finalUrl: string;
  status: number;
  contentType: string;
  body: string;
}

/**
 * Fetches a page safely: follows up to 6 redirects (checking each hop), gives up after `timeoutMs`,
 * and reads at most `maxBytes`. With `readBody: false` it only resolves where a link ends up.
 */
export async function safeFetch(
  input: string,
  { timeoutMs = 7000, maxBytes = 1_500_000, readBody = true, headers = {} as Record<string, string> } = {},
): Promise<FetchResult> {
  let url = new URL(input);
  const signal = AbortSignal.timeout(timeoutMs);
  for (let hop = 0; hop < 7; hop++) {
    await assertPublic(url);
    const res = await fetch(url, {
      redirect: "manual",
      signal,
      headers: {
        "user-agent": BROWSER_UA,
        accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        "accept-language": "en-US,en;q=0.9",
        ...headers,
      },
    });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel();
      url = new URL(location, url);
      continue;
    }
    const contentType = res.headers.get("content-type") ?? "";
    if (!readBody || !res.body || !contentType.includes("html")) {
      await res.body?.cancel();
      return { finalUrl: url.toString(), status: res.status, contentType, body: "" };
    }
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
    }
    await reader.cancel().catch(() => {});
    const body = new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(chunks));
    return { finalUrl: url.toString(), status: res.status, contentType, body };
  }
  throw new Error("Too many redirects");
}

/**
 * Downloads a small image (a product thumbnail), with the same safety checks as page fetches.
 * Returns null for anything that isn't an image or is larger than `maxBytes`.
 */
export async function fetchImage(input: string, maxBytes = 500_000): Promise<{ bytes: Uint8Array; type: string } | null> {
  try {
    let url = new URL(input);
    const signal = AbortSignal.timeout(8000);
    for (let hop = 0; hop < 5; hop++) {
      await assertPublic(url);
      const res = await fetch(url, {
        redirect: "manual",
        signal,
        headers: { "user-agent": BROWSER_UA, accept: "image/avif,image/webp,image/*;q=0.9", referer: `${url.origin}/` },
      });
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        await res.body?.cancel();
        url = new URL(location, url);
        continue;
      }
      const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
      if (!res.ok || !type.startsWith("image/") || Number(res.headers.get("content-length") ?? 0) > maxBytes) {
        await res.body?.cancel();
        return null;
      }
      const buf = new Uint8Array(await res.arrayBuffer());
      return buf.byteLength > maxBytes || buf.byteLength < 200 ? null : { bytes: buf, type };
    }
  } catch {
    /* unreachable or blocked: no thumbnail */
  }
  return null;
}
