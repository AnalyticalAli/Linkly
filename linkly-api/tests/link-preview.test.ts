// Run with:  bun test   (or: deno test --allow-net tests/)
import { afterEach, describe, expect, test } from "bun:test";
import { getLinkPreview } from "../supabase/functions/link-preview/extract.ts";
import { parseHtml } from "../supabase/functions/link-preview/html.ts";
import { isPrivateIp, normalizeUrl } from "../supabase/functions/link-preview/safety.ts";
import { youTubeId } from "../supabase/functions/link-preview/special.ts";
import { suggestTags } from "../supabase/functions/link-preview/tags.ts";

const realFetch = globalThis.fetch;
afterEach(() => (globalThis.fetch = realFetch));

/** Replaces fetch with a fake web: { url: Response factory } */
function fakeWeb(routes: Record<string, () => Response>) {
  const seen: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const u = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    seen.push(u);
    const r = routes[u];
    if (!r) return new Response("not found", { status: 404, headers: { "content-type": "text/html" } });
    return r();
  }) as typeof fetch;
  return seen;
}
const html = (body: string, status = 200) => () => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
const publicDns = async () => ["93.184.216.34"];

describe("safety", () => {
  test("blocks private and special addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::a9fe:a9fe"]) {
      expect(isPrivateIp(ip)).toBe(true);
    }
    for (const ip of ["8.8.8.8", "140.82.114.4", "2606:4700::6810:84e5", "::ffff:8.8.8.8"]) expect(isPrivateIp(ip)).toBe(false);
  });

  test("normalizes and rejects URLs", () => {
    expect(normalizeUrl(" example.com/page#top ").href).toBe("https://example.com/page");
    const bad = ["", "ftp://example.com", "javascript:alert(1)", "http://localhost/", "http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://printer/", "http://router.local/", "http://user:pw@localhost/", "http://example.com:22/", "http://169.254.169.254/latest/meta-data/"];
    for (const u of bad) expect(() => normalizeUrl(u)).toThrow();
    // Credentials are dropped, never sent; shapeReasons warns about the trick instead.
    expect(normalizeUrl("http://user:pw@example.com/").href).toBe("http://example.com/");
  });

  test("blocks a public hostname that resolves to a private IP", async () => {
    await expect(getLinkPreview("https://sneaky.example.com", { resolveHost: async () => ["10.0.0.5"] })).rejects.toMatchObject({ code: "BLOCKED_ADDRESS" });
  });

  test("blocks a redirect into the private network", async () => {
    fakeWeb({ "https://example.com/go": () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data" } }) });
    await expect(getLinkPreview("https://example.com/go", { resolveHost: publicDns })).rejects.toMatchObject({ code: "BLOCKED_ADDRESS" });
  });

  test("stops redirect loops", async () => {
    fakeWeb({
      "https://example.com/a": () => new Response(null, { status: 301, headers: { location: "/b" } }),
      "https://example.com/b": () => new Response(null, { status: 301, headers: { location: "/a" } }),
    });
    const p = await getLinkPreview("https://example.com/a", { resolveHost: publicDns });
    expect(p.partial).toBe(true);
    expect(p.warning).toContain("redirected too many");
  });

  test("gives up on slow sites and still returns a basic preview", async () => {
    globalThis.fetch = ((_: unknown, init?: RequestInit) =>
      new Promise((_r, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)))) as typeof fetch;
    const t = Date.now();
    const p = await getLinkPreview("https://slow.example.com/", { resolveHost: publicDns, timeoutMs: 300 });
    expect(Date.now() - t).toBeLessThan(2000);
    expect(p).toMatchObject({ partial: true, title: "Example", domain: "slow.example.com" });
    expect(p.warning).toContain("too long");
  });
});

describe("html extraction", () => {
  const page = `<!doctype html><html><head>
    <meta charset="utf-8"><title>Fallback title</title>
    <meta property="og:title" content="10 Rules for Good UX &amp; UI Design">
    <meta property="og:description" content="Practical &#8220;rules&#8221; for designers.">
    <meta property="og:image" content="/img/cover.png">
    <meta property="og:type" content="article">
    <meta property="og:site_name" content="Design Weekly">
    <meta name="keywords" content="ux, ui design, accessibility">
    <meta name="theme-color" content="#ff5a5f">
    <meta name="author" content="Sam Lee">
    <link rel="icon" href="/favicon-16.png" sizes="16x16">
    <link rel="apple-touch-icon" href="/apple.png">
    <script>var x = '<meta property="og:title" content="FAKE">'</script>
  </head><body>…</body></html>`;

  test("reads Open Graph, keywords and icons", () => {
    const m = parseHtml(page, new URL("https://designweekly.com/posts/ux-rules"));
    expect(m.title).toBe("10 Rules for Good UX & UI Design");
    expect(m.description).toBe("Practical “rules” for designers.");
    expect(m.image).toBe("https://designweekly.com/img/cover.png");
    expect(m.favicon).toBe("https://designweekly.com/apple.png");
    expect(m.keywords).toEqual(["ux", "ui design", "accessibility"]);
    expect(m.themeColor).toBe("#ff5a5f");
  });

  test("falls back to <title>, meta description and /favicon.ico", () => {
    const m = parseHtml(`<head><title> Plain   page </title><meta name=description content='Just text'></head>`, new URL("https://plain.dev/x"));
    expect(m).toMatchObject({ title: "Plain page", description: "Just text", favicon: "https://plain.dev/favicon.ico" });
    expect(m.image).toBeUndefined();
  });

  test("full flow: follows a redirect and builds tags", async () => {
    const seen = fakeWeb({
      "https://dw.link/abc": () => new Response(null, { status: 301, headers: { location: "https://designweekly.com/posts/ux-rules" } }),
      "https://designweekly.com/posts/ux-rules": html(page),
    });
    const p = await getLinkPreview("dw.link/abc", { resolveHost: publicDns });
    expect(seen).toEqual(["https://dw.link/abc", "https://designweekly.com/posts/ux-rules"]);
    expect(p).toMatchObject({ finalUrl: "https://designweekly.com/posts/ux-rules", siteName: "Design Weekly", type: "article", author: "Sam Lee", partial: false });
    expect(p.tags).toEqual(["article", "ux", "ui-design", "accessibility"]);
  });

  test("retries with a browser user-agent when blocked, then gives a basic card", async () => {
    let calls = 0;
    globalThis.fetch = (async () => (calls++, new Response("<title>Just a moment...</title>", { status: 403, headers: { "content-type": "text/html" } }))) as typeof fetch;
    const p = await getLinkPreview("https://www.dribbble.com/shots/123-Mobile-banking-app", { resolveHost: publicDns });
    expect(calls).toBe(2);
    expect(p).toMatchObject({ title: "Dribbble", partial: true, tags: ["design", "inspiration"] });
  });

  test("direct image link", async () => {
    fakeWeb({ "https://cdn.example.com/shot.png": () => new Response("x", { headers: { "content-type": "image/png" } }) });
    const p = await getLinkPreview("https://cdn.example.com/shot.png", { resolveHost: publicDns });
    expect(p).toMatchObject({ image: "https://cdn.example.com/shot.png", title: "shot.png", type: "image", partial: false });
  });
});

describe("special sites", () => {
  test("YouTube ids", () => {
    expect(youTubeId(new URL("https://youtu.be/dQw4w9WgXcQ?t=10"))).toBe("dQw4w9WgXcQ");
    expect(youTubeId(new URL("https://www.youtube.com/watch?v=dQw4w9WgXcQ"))).toBe("dQw4w9WgXcQ");
    expect(youTubeId(new URL("https://m.youtube.com/shorts/abcDEF12345"))).toBe("abcDEF12345");
  });

  test("YouTube uses oEmbed + thumbnail", async () => {
    fakeWeb({
      "https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DabcDEF12345": () =>
        Response.json({ title: "Figma Auto Layout in 10 minutes", author_name: "DesignCourse" }),
      "https://youtu.be/abcDEF12345": html(`<head><meta property="og:description" content="Learn auto layout fast."></head>`),
    });
    const p = await getLinkPreview("https://youtu.be/abcDEF12345", { resolveHost: publicDns });
    expect(p).toMatchObject({
      title: "Figma Auto Layout in 10 minutes",
      author: "DesignCourse",
      description: "Learn auto layout fast.",
      image: "https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg",
      siteName: "YouTube",
    });
    expect(p.tags.slice(0, 2)).toEqual(["video", "youtube"]);
  });

  test("X posts use oEmbed text", async () => {
    fakeWeb({
      "https://publish.twitter.com/oembed?omit_script=1&dnt=true&url=https%3A%2F%2Fx.com%2Fjack%2Fstatus%2F20": () =>
        Response.json({ author_name: "jack", html: '<blockquote class="twitter-tweet"><p lang="en" dir="ltr">just setting up my twttr</p>&mdash; jack</blockquote>' }),
    });
    const p = await getLinkPreview("https://x.com/jack/status/20", { resolveHost: publicDns });
    expect(p).toMatchObject({ title: "jack on X", description: "just setting up my twttr", source: "x-oembed" });
  });

  test("Pinterest pins, including pin.it short links, get the large picture", async () => {
    const oembed = "https://www.pinterest.com/oembed.json?url=https%3A%2F%2Fwww.pinterest.com%2Fpin%2F123456%2F";
    fakeWeb({
      [oembed]: () => Response.json({ title: "Blue kitchen", author_name: "Sam", thumbnail_url: "https://i.pinimg.com/236x/a/b.jpg" }),
      "https://pin.it/abc": () => new Response(null, { status: 308, headers: { location: "https://www.pinterest.com/pin/123456/sent/?x=1" } }),
    });
    for (const url of ["https://in.pinterest.com/pin/blue-kitchen--123456/", "https://www.pinterest.co.uk/pin/123456/", "https://pin.it/abc"]) {
      const p = await getLinkPreview(url, { resolveHost: publicDns });
      expect(p).toMatchObject({ title: "Blue kitchen", image: "https://i.pinimg.com/736x/a/b.jpg", type: "image", siteName: "Pinterest", partial: false });
    }
  });

  test("tags from keywords in the title", () => {
    const t = suggestTags({ domain: "smashingmagazine.com", path: "/2024/05/onboarding/", title: "Designing Better Onboarding Flows For Mobile Apps — Smashing Magazine", siteName: "Smashing Magazine", type: "article" });
    expect(t).toEqual(["article", "onboarding", "designing", "mobile"]);
  });
});
