import { afterEach, describe, expect, test } from "bun:test";
import { type CheckRow, type CheckStore, checkLink, expandShortLink, nextCheckAt } from "../supabase/functions/link-preview/check.ts";

const realFetch = globalThis.fetch;
afterEach(() => (globalThis.fetch = realFetch));

type Route = (init?: RequestInit) => Response;
/** Fake web: { url: Response factory }; records every request. */
function fakeWeb(routes: Record<string, Route>) {
  const seen: { url: string; init?: RequestInit }[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    seen.push({ url, init });
    return routes[url]?.(init) ?? new Response("not found", { status: 404 });
  }) as typeof fetch;
  return seen;
}
const redirect = (location: string) => () => new Response(null, { status: 301, headers: { location } });
const publicDns = async () => ["93.184.216.34"];
const opts = () => ({ signal: AbortSignal.timeout(2000), resolveHost: publicDns });

describe("short-link expansion", () => {
  test("follows a shortener to where it lands", async () => {
    fakeWeb({
      "https://bit.ly/abc": redirect("https://t.co/xyz"),
      "https://t.co/xyz": redirect("https://www.realsite.com/page"),
      "https://www.realsite.com/page": () => new Response("<html>"),
    });
    const r = await expandShortLink(new URL("https://bit.ly/abc"), opts());
    expect(r.finalUrl.href).toBe("https://www.realsite.com/page");
    expect(r.display).toBe("bit.ly → realsite.com");
  });

  test("leaves other links alone without a request", async () => {
    const seen = fakeWeb({});
    const r = await expandShortLink(new URL("https://example.com/a"), opts());
    expect(r).toEqual({ finalUrl: new URL("https://example.com/a"), display: null });
    expect(seen).toEqual([]);
  });

  test("a shortener into the private network is not followed", async () => {
    fakeWeb({ "https://tinyurl.com/x": redirect("http://169.254.169.254/latest/meta-data") });
    const r = await expandShortLink(new URL("https://tinyurl.com/x"), opts());
    expect(r).toEqual({ finalUrl: new URL("https://tinyurl.com/x"), display: null });
  });

  test("a dead shortener keeps the short link", async () => {
    globalThis.fetch = (async () => { throw new TypeError("offline"); }) as typeof fetch;
    const r = await expandShortLink(new URL("https://bit.ly/gone"), opts());
    expect(r.display).toBeNull();
  });
});

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-20T12:00:00Z");
const WEB_RISK = "https://webrisk.googleapis.com/v1/uris:search";

/** An in-memory link_checks table. */
function fakeStore(rows: Record<string, CheckRow> = {}, adultDomains: string[] = []) {
  const saved: Record<string, { verdict: string; reasons: string[]; adult: boolean; nextCheckAt: number }> = {};
  const store: CheckStore = {
    get: async (u) => rows[u] ?? null,
    save: async (u, r) => void (saved[u] = r),
    adultListed: async (domains) => domains.some((d) => adultDomains.includes(d)),
  };
  return { store, saved };
}

/**
 * Fakes Google Web Risk (answering `threats` for every URL) and Cloudflare's family and
 * security resolvers (0.0.0.0 for the hosts listed). "down" makes that service fail.
 */
function fakeWebRisk(threats: string[] | "down", dns: { family?: string[]; security?: string[] } | "down" = {}) {
  const seen: { url: URL; headers: Headers }[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    seen.push({ url, headers: new Headers(init?.headers) });
    if (url.origin + url.pathname === WEB_RISK) {
      if (threats === "down") return new Response("quota", { status: 429 });
      return Response.json(threats.length ? { threat: { threatTypes: threats, expireTime: "2026-12-21T00:00:00Z" } } : {});
    }
    const resolver = url.hostname.match(/^(family|security)\.cloudflare-dns\.com$/)?.[1] as "family" | "security" | undefined;
    if (resolver) {
      if (dns === "down") return new Response("", { status: 502 });
      const name = url.searchParams.get("name")!;
      return Response.json({ Status: 0, Answer: [{ name, type: 1, data: dns[resolver]?.includes(name) ? "0.0.0.0" : "93.184.216.34" }] });
    }
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
  return seen;
}

const check = (input: string, store?: CheckStore, extra = {}) =>
  checkLink(input, { signal: AbortSignal.timeout(2000), resolveHost: publicDns, webRiskKey: "test-key", store, now: NOW, ...extra });

describe("Web Risk", () => {
  test("a match is a danger, and the check is stored", async () => {
    fakeWebRisk(["SOCIAL_ENGINEERING"]);
    const { store, saved } = fakeStore();
    const r = await check("https://phish.example.com/login", store);
    expect(r).toMatchObject({ verdict: "danger", reasons: ["Google Web Risk lists this site for phishing or scams."], complete: true });
    expect(saved["https://phish.example.com/login"]).toMatchObject({ verdict: "danger", nextCheckAt: NOW + DAY });
  });

  test("no match is safe, rechecked in a week", async () => {
    fakeWebRisk([]);
    const { store, saved } = fakeStore();
    expect(await check("https://example.com/", store)).toMatchObject({ verdict: "safe", reasons: [], complete: true });
    expect(saved["https://example.com/"].nextCheckAt).toBe(NOW + 7 * DAY);
  });

  test("sends Google only the URL, with the key in a header", async () => {
    const seen = fakeWebRisk([]);
    await check("https://example.com/a?b=1", fakeStore().store);
    const call = seen.find((c) => c.url.href.startsWith(WEB_RISK))!;
    expect([...call.url.searchParams]).toEqual([["threatTypes", "MALWARE"], ["threatTypes", "SOCIAL_ENGINEERING"], ["threatTypes", "UNWANTED_SOFTWARE"], ["uri", "https://example.com/a?b=1"]]);
    expect([...call.headers.keys()]).toEqual(["x-goog-api-key"]);
  });

  test("a row checked under 24 hours ago is used as is", async () => {
    const seen = fakeWebRisk(["MALWARE"]);
    const { store, saved } = fakeStore({ "https://example.com/": { verdict: "safe", reasons: [], adult: false, checkedAt: NOW - 23 * 3_600_000, firstSeenAt: NOW - 40 * DAY } });
    expect(await check("https://example.com/", store)).toMatchObject({ verdict: "safe", complete: true });
    expect(seen).toEqual([]);
    expect(saved).toEqual({});
  });

  test("an older row is checked again and keeps its first-seen date", async () => {
    fakeWebRisk([]);
    const { store, saved } = fakeStore({ "https://example.com/": { verdict: "safe", reasons: [], adult: false, checkedAt: NOW - 25 * 3_600_000, firstSeenAt: NOW - 40 * DAY } });
    await check("https://example.com/", store);
    expect(saved["https://example.com/"].nextCheckAt).toBe(NOW + 30 * DAY);
  });

  test("Web Risk down or no key: unknown, incomplete, nothing stored", async () => {
    fakeWebRisk("down");
    const { store, saved } = fakeStore();
    expect(await check("https://example.com/", store)).toMatchObject({ verdict: "unknown", complete: false });
    expect(await check("https://example.com/", store, { webRiskKey: undefined })).toMatchObject({ verdict: "unknown", complete: false });
    expect(saved).toEqual({});
  });

  test("warnings from what was pasted aren't stored for everyone", async () => {
    fakeWebRisk([]);
    const { store, saved } = fakeStore();
    const r = await check("https://bank.com@example.com/", store);
    expect(r).toMatchObject({ verdict: "warning", reasons: ["The address has an @ that can hide the real site."] });
    expect(saved["https://example.com/"]).toMatchObject({ verdict: "safe", reasons: [] });
  });

  test("Cloudflare doesn't answer: incomplete, so link-enrich tries again", async () => {
    fakeWebRisk([], "down");
    const { store, saved } = fakeStore();
    expect(await check("https://example.com/", store)).toMatchObject({ verdict: "safe", complete: false });
    expect(saved).toEqual({});
  });

  test("recheck schedule", () => {
    expect(nextCheckAt("warning", NOW - 90 * DAY, NOW)).toBe(NOW + DAY);
    expect(nextCheckAt("danger", NOW, NOW)).toBe(NOW + DAY);
    expect(nextCheckAt("safe", NOW - 10 * DAY, NOW)).toBe(NOW + 7 * DAY);
    expect(nextCheckAt("safe", NOW - 31 * DAY, NOW)).toBe(NOW + 30 * DAY);
  });
});

describe("adult flag", () => {
  test("blocked by Cloudflare's family resolver only: adult, still safe", async () => {
    const seen = fakeWebRisk([], { family: ["adult.example"] });
    const r = await check("https://www.adult.example/video/1", fakeStore().store);
    expect(r).toMatchObject({ verdict: "safe", adult: true, complete: true });
    // Cloudflare gets the hostname and nothing more.
    const dns = seen.filter((c) => c.url.hostname.endsWith("cloudflare-dns.com"));
    expect(dns.map((c) => c.url.search)).toEqual(["?name=adult.example&type=A", "?name=adult.example&type=A"]);
    expect(dns.every((c) => [...c.headers.keys()].join() === "accept")).toBe(true);
  });

  test("blocked by both resolvers is malware, not adult: a warning", async () => {
    fakeWebRisk([], { family: ["bad.example"], security: ["bad.example"] });
    expect(await check("https://bad.example/", fakeStore().store)).toMatchObject({ verdict: "warning", adult: false, reasons: ["Cloudflare blocks this site as malware."] });
  });

  test("the blocklist table covers subdomains", async () => {
    fakeWebRisk([]);
    const { store, saved } = fakeStore({}, ["listed.example"]);
    expect(await check("https://cdn.listed.example/x", store)).toMatchObject({ verdict: "safe", adult: true });
    expect(saved["https://cdn.listed.example/x"].adult).toBe(true);
    expect((await check("https://notlisted.example/", store)).adult).toBe(false);
  });

  test("IP hosts skip DNS", async () => {
    const seen = fakeWebRisk([]);
    await check("http://93.184.216.34/", fakeStore().store);
    expect(seen.some((c) => c.url.hostname.includes("cloudflare"))).toBe(false);
  });
});
