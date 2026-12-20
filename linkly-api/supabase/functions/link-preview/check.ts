// check.ts — is a link safe to open? Used by link-preview (quick answer) and link-enrich (the slow path).

import { safeFetch } from "./fetcher.ts";
import type { HostResolver } from "./safety.ts";

// Hosts whose links only redirect somewhere else, so the verdict is about where they land.
export const SHORTENERS = new Set(["bit.ly", "t.co", "tinyurl.com", "goo.gl", "ow.ly", "is.gd", "v.gd", "buff.ly", "rebrand.ly", "cutt.ly", "t.ly", "shorturl.at", "rb.gy", "tiny.cc", "bl.ink", "lnkd.in", "s.id", "dlvr.it", "trib.al"]);

const hostOf = (url: URL) => url.hostname.replace(/^www\./, "");

/**
 * For a known shortener, follows its redirects (each hop SSRF-checked) and returns where it lands,
 * plus "bit.ly → realsite.com" for display. Other links, or a shortener that fails, come back as they are.
 */
export async function expandShortLink(url: URL, opts: { signal: AbortSignal; resolveHost?: HostResolver }): Promise<{ finalUrl: URL; display: string | null }> {
  if (!SHORTENERS.has(hostOf(url))) return { finalUrl: url, display: null };
  try {
    const { response, finalUrl } = await safeFetch(url, { ...opts, maxRedirects: 10 });
    await response.body?.cancel().catch(() => {});
    if (finalUrl.href === url.href) return { finalUrl: url, display: null };
    return { finalUrl, display: `${hostOf(url)} → ${hostOf(finalUrl)}` };
  } catch {
    return { finalUrl: url, display: null };
  }
}
