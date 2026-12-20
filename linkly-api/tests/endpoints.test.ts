import { afterEach, describe, expect, test } from "bun:test";
import type { Safety } from "../supabase/functions/link-preview/check.ts";
import { handlePreview, type PreviewDeps } from "../supabase/functions/link-preview/handler.ts";
import { enrich, type QueuedCheck } from "../supabase/functions/link-enrich/handler.ts";

const realFetch = globalThis.fetch;
afterEach(() => (globalThis.fetch = realFetch));

/** A site with a title; Web Risk answering `webRisk` (or hanging); Cloudflare finding nothing. */
function fakeWeb(webRisk: "clean" | "match" | "hang" = "clean") {
  const seen: string[] = [];
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    seen.push(url.href);
    if (url.hostname === "webrisk.googleapis.com") {
      if (webRisk === "hang") return new Promise((_r, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)));
      return Promise.resolve(Response.json(webRisk === "match" ? { threat: { threatTypes: ["MALWARE"] } } : {}));
    }
    if (url.hostname.endsWith("cloudflare-dns.com")) return Promise.resolve(Response.json({ Answer: [{ data: "93.184.216.34" }] }));
    return Promise.resolve(new Response("<head><title>Example page</title></head>", { headers: { "content-type": "text/html" } }));
  }) as typeof fetch;
  return seen;
}

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://x/link-preview", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

function deps(extra: Partial<PreviewDeps> = {}) {
  const queued: string[] = [];
  const d: PreviewDeps = { resolveHost: async () => ["93.184.216.34"], webRiskKey: "k", enqueue: async (u) => void queued.push(u), ...extra };
  return { d, queued };
}

describe("link-preview with a verdict", () => {
  test("returns the preview and a finished verdict", async () => {
    fakeWeb("match");
    const { d, queued } = deps();
    const body = await (await handlePreview(post({ url: "https://example.com/" }), d)).json();
    expect(body.title).toBe("Example page");
    expect(body.safety).toEqual({ verdict: "danger", reasons: ["Google Web Risk lists this site for malware."], adult: false, display: null, pending: false });
    expect(queued).toEqual([]);
  });

  test("a check that runs out of time answers now and is queued for link-enrich", async () => {
    fakeWeb("hang");
    const { d, queued } = deps({ checkTimeoutMs: 100 });
    const t = Date.now();
    const body = await (await handlePreview(post({ url: "https://example.com/" }), d)).json();
    expect(Date.now() - t).toBeLessThan(2000);
    expect(body.safety).toMatchObject({ verdict: "unknown", pending: true });
    expect(queued).toEqual(["https://example.com/"]);
  });

  test("scanning turned off: no verdict and nothing sent to Google or Cloudflare", async () => {
    const seen = fakeWeb();
    const { d } = deps();
    const body = await (await handlePreview(post({ url: "https://example.com/", scan: false }), d)).json();
    expect(body.safety).toBeNull();
    expect(seen.some((u) => u.includes("webrisk") || u.includes("cloudflare-dns"))).toBe(false);
  });

  test("private addresses are still refused", async () => {
    const { d } = deps();
    expect((await handlePreview(post({ url: "http://169.254.169.254/" }), d)).status).toBe(400);
  });
});

describe("link-enrich", () => {
  const safety = (complete: boolean): Safety => ({ verdict: "safe", reasons: [], adult: false, finalUrl: "", display: null, complete });

  function queue(messages: QueuedCheck[], outcome: (url: string) => Promise<Safety>) {
    const removed: number[] = [];
    const checked: [string, boolean][] = [];
    const d = {
      secret: "s3cret",
      read: async () => messages,
      remove: async (id: number) => void removed.push(id),
      check: (url: string, fresh: boolean) => (checked.push([url, fresh]), outcome(url)),
    };
    return { d, removed, checked };
  }
  const call = (secret?: string) => new Request("http://x/link-enrich", { method: "POST", headers: secret ? { "x-enrich-secret": secret } : {} });

  test("needs the shared secret", async () => {
    const { d, checked } = queue([{ msg_id: 1, read_ct: 1, url: "https://a.example/", recheck: false }], async () => safety(true));
    for (const s of [undefined, "wrong"]) expect((await enrich(call(s), d)).status).toBe(401);
    expect((await enrich(call("s3cret"), { ...d, secret: undefined })).status).toBe(401);
    expect(checked).toEqual([]);
  });

  test("finished checks leave the queue; unfinished ones stay until the fifth try", async () => {
    const { d, removed, checked } = queue(
      [
        { msg_id: 1, read_ct: 1, url: "https://done.example/", recheck: true },
        { msg_id: 2, read_ct: 1, url: "https://slow.example/", recheck: false },
        { msg_id: 3, read_ct: 5, url: "https://slow.example/again", recheck: false },
        { msg_id: 4, read_ct: 2, url: "https://broken.example/", recheck: false },
      ],
      async (url) => (url.includes("broken") ? Promise.reject(new Error("boom")) : safety(url.includes("done"))),
    );
    expect(await (await enrich(call("s3cret"), d)).json()).toEqual({ read: 4, checked: 1 });
    expect(removed.sort()).toEqual([1, 3]);
    expect(checked[0]).toEqual(["https://done.example/", true]);
  });
});
