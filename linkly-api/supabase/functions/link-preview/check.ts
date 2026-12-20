// check.ts — is a link safe to open? Used by link-preview (quick answer) and link-enrich (the slow path).

import { safeFetch } from "./fetcher.ts";
import { type HostResolver, isIpLiteral, normalizeUrl, shapeReasons, type Verdict } from "./safety.ts";

export type { Verdict };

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

export interface Safety {
  verdict: Verdict;
  reasons: string[];
  adult: boolean;
  finalUrl: string;
  /** "bit.ly → realsite.com" when a short link was expanded. */
  display: string | null;
  /** False when a lookup didn't answer in time; link-enrich finishes the check later. */
  complete: boolean;
}

export interface CheckRow {
  verdict: Verdict;
  reasons: string[];
  adult: boolean;
  checkedAt: number;
  firstSeenAt: number;
}

/** The link_checks table, one row per final URL. A fake one in tests. */
export interface CheckStore {
  get(finalUrl: string): Promise<CheckRow | null>;
  save(finalUrl: string, row: { verdict: Verdict; reasons: string[]; adult: boolean; nextCheckAt: number }): Promise<void>;
  /** True when one of these domains is in the adult_domains table. */
  adultListed(domains: string[]): Promise<boolean>;
}

export interface CheckOptions {
  signal: AbortSignal;
  resolveHost?: HostResolver;
  webRiskKey?: string;
  store?: CheckStore;
  /** Ignore a cached row (rechecks). */
  fresh?: boolean;
  now?: number;
}

const DAY = 86_400_000;

const THREATS: Record<string, string> = {
  MALWARE: "Google Web Risk lists this site for malware.",
  SOCIAL_ENGINEERING: "Google Web Risk lists this site for phishing or scams.",
  UNWANTED_SOFTWARE: "Google Web Risk lists this site for unwanted software.",
};

/**
 * Google Web Risk Lookup API (Safe Browsing's commercial twin). Sends only the URL.
 * Returns the threats it matched ([] for none), or null when it couldn't answer.
 */
export async function webRiskThreats(url: string, key: string | undefined, signal: AbortSignal): Promise<string[] | null> {
  if (!key) return null;
  const query = new URLSearchParams([...Object.keys(THREATS).map((t) => ["threatTypes", t]), ["uri", url]]);
  try {
    // The key goes in a header so it stays out of request logs.
    const res = await fetch(`https://webrisk.googleapis.com/v1/uris:search?${query}`, { headers: { "x-goog-api-key": key }, signal });
    if (!res.ok) return null;
    const body = (await res.json()) as { threat?: { threatTypes?: string[] } };
    return body.threat?.threatTypes ?? [];
  } catch {
    return null;
  }
}

/**
 * Asks a Cloudflare DNS-over-HTTPS resolver about a hostname (nothing else is sent). Its filtered
 * resolvers answer 0.0.0.0 for blocked sites. True if blocked, null when it couldn't answer.
 */
export async function dnsFiltered(resolver: "family" | "security", host: string, signal: AbortSignal): Promise<boolean | null> {
  try {
    const res = await fetch(`https://${resolver}.cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`, { headers: { accept: "application/dns-json" }, signal });
    if (!res.ok) return null;
    const body = (await res.json()) as { Answer?: { data?: string }[] };
    return (body.Answer ?? []).some((a) => a.data === "0.0.0.0");
  } catch {
    return null;
  }
}

/** "a.b.example.com" -> ["a.b.example.com", "b.example.com", "example.com"], for the blocklist. */
function parentDomains(host: string): string[] {
  const labels = host.split(".");
  return labels.slice(0, -1).map((_, i) => labels.slice(i).join("."));
}

/**
 * Adult, but not dangerous. 1.1.1.3 (family) blocks malware and adult sites, 1.1.1.2 (security)
 * only malware, so blocked by the first and not the second means adult. Null when unsure.
 */
async function adultCheck(url: URL, opts: CheckOptions): Promise<{ adult: boolean; malware: boolean } | null> {
  const host = url.hostname.replace(/^www\./, "");
  if (isIpLiteral(host)) return { adult: false, malware: false };
  const [family, security, listed] = await Promise.all([
    dnsFiltered("family", host, opts.signal),
    dnsFiltered("security", host, opts.signal),
    opts.store?.adultListed(parentDomains(host)).catch(() => false) ?? false,
  ]);
  if (family === null || security === null) return listed ? { adult: true, malware: false } : null;
  return { adult: listed || (family && !security), malware: security };
}

/** Warnings and dangers get looked at daily, new links weekly for their first month, older ones monthly. */
export function nextCheckAt(verdict: Verdict, firstSeenAt: number, now: number): number {
  if (verdict !== "safe") return now + DAY;
  return now + (now - firstSeenAt < 30 * DAY ? 7 : 30) * DAY;
}

/** The full check: expand short links, shape rules, then the cached row or fresh Web Risk and adult lookups. */
export async function checkLink(input: string, opts: CheckOptions): Promise<Safety> {
  const url = normalizeUrl(input);
  const now = opts.now ?? Date.now();
  const { finalUrl, display } = await expandShortLink(url, opts);

  const cached = await opts.store?.get(finalUrl.href).catch(() => null);
  let row: Omit<CheckRow, "checkedAt" | "firstSeenAt">;
  let complete = true;
  if (cached && !opts.fresh && now - cached.checkedAt < DAY) {
    row = cached;
  } else {
    const [threats, dns] = await Promise.all([webRiskThreats(finalUrl.href, opts.webRiskKey, opts.signal), adultCheck(finalUrl, opts)]);
    // Only what is true of the final URL is stored, so it holds for everyone who saves it.
    const reasons = [
      ...(threats ?? []).map((t) => THREATS[t] ?? "Google Web Risk lists this site as unsafe."),
      ...(dns?.malware ? ["Cloudflare blocks this site as malware."] : []),
      ...shapeReasons(finalUrl),
    ];
    row = { verdict: threats?.length ? "danger" : reasons.length ? "warning" : threats ? "safe" : "unknown", reasons, adult: dns?.adult ?? false };
    complete = threats !== null && dns !== null;
    if (complete) {
      const next = nextCheckAt(row.verdict, cached?.firstSeenAt ?? now, now);
      await opts.store?.save(finalUrl.href, { ...row, nextCheckAt: next }).catch((e) => console.error("link_checks save failed", e));
    }
  }

  // What this person pasted can add warnings of its own, such as "bank.com@evil.com" or the short link's host.
  const reasons = [...new Set([...row.reasons, ...shapeReasons(url, input)])];
  const verdict = row.verdict === "danger" ? "danger" : reasons.length ? "warning" : row.verdict;
  return { verdict, reasons, adult: row.adult, finalUrl: finalUrl.href, display, complete };
}
