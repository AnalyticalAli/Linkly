import { afterEach, describe, expect, test } from "bun:test";
import { expandShortLink } from "../supabase/functions/link-preview/check.ts";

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
