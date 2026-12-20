// handler.ts — the link-preview endpoint without Deno or the database, so tests can run it with fakes.
//   GET  ?url=https://...          POST { "url": "https://...", "scan": true }

import { type CheckStore, checkLink, type Safety } from "./check.ts";
import { getLinkPreview, PreviewError } from "./extract.ts";
import type { HostResolver } from "./safety.ts";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type, x-device-id",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...CORS, ...extra } });

export interface PreviewDeps {
  /** The project's public (anon / publishable) keys. A request must carry one in `apikey`; none set refuses all. */
  apiKeys: string[];
  /** Counts one preview for this device this hour and returns the count so far. */
  hit?(device: string): Promise<number>;
  resolveHost?: HostResolver;
  githubToken?: string;
  figmaToken?: string;
  webRiskKey?: string;
  store?: CheckStore;
  /** Puts a final URL on the link_checks queue for link-enrich. */
  enqueue?(finalUrl: string): Promise<void>;
  /** The safety check's share of the 8-second budget. */
  checkTimeoutMs?: number;
}

/** What the app gets under `safety`. Null when the person turned scanning off. */
export const PREVIEWS_PER_HOUR = 60;

/** `finalUrl` is the link_checks key, for picking up rechecks later with link_verdicts(). */
export type SafetyAnswer = Pick<Safety, "verdict" | "reasons" | "adult" | "display" | "finalUrl"> & { pending: boolean };

export async function handlePreview(req: Request, deps: PreviewDeps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  const apikey = req.headers.get("apikey");
  if (!apikey || !deps.apiKeys.includes(apikey)) {
    return json({ error: { code: "UNAUTHORIZED", message: "Send the app's API key." } }, 401);
  }
  // The app sends its own random id; without one, the caller's address stands in.
  // shortcut: a client can rotate its id to get more; add a per-user or per-IP cap too if anyone abuses that.
  const device = req.headers.get("x-device-id")?.trim().slice(0, 100) || `ip:${req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown"}`;
  // If counting fails (database down), previews keep working rather than everyone being locked out.
  const hits = await deps.hit?.(device).catch((e) => (console.error("rate limit failed", e), 0));
  if (hits && hits > PREVIEWS_PER_HOUR) {
    return json({ error: { code: "RATE_LIMITED", message: "Too many links at once. Try again within the hour." } }, 429, { "retry-after": "3600" });
  }

  let url: unknown = null;
  let scan = true;
  if (req.method === "GET") url = new URL(req.url).searchParams.get("url");
  else if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    url = body?.url ?? null;
    scan = body?.scan !== false;
  } else return json({ error: { code: "METHOD_NOT_ALLOWED", message: "Use GET or POST." } }, 405);

  if (typeof url !== "string" || !url.trim()) {
    return json({ error: { code: "INVALID_URL", message: 'Send a "url".' } }, 400);
  }

  try {
    // The preview and the safety check run side by side, both inside the 8-second budget.
    const [preview, safety] = await Promise.all([
      getLinkPreview(url, { resolveHost: deps.resolveHost, githubToken: deps.githubToken, figmaToken: deps.figmaToken }),
      scan ? quickCheck(url, deps) : null,
    ]);
    // Scan results depend on settings, so they aren't cached in shared caches.
    return json({ ...preview, safety }, 200, { "cache-control": "private, max-age=3600" });
  } catch (err) {
    if (err instanceof PreviewError) return json({ error: { code: err.code, message: err.message } }, err.status);
    console.error("link-preview failed", err);
    return json({ error: { code: "INTERNAL", message: "Something went wrong." } }, 500);
  }
}

/** A verdict now; whatever didn't answer in time is queued for link-enrich. */
async function quickCheck(url: string, deps: PreviewDeps): Promise<SafetyAnswer | null> {
  try {
    const s = await checkLink(url, { signal: AbortSignal.timeout(deps.checkTimeoutMs ?? 5000), resolveHost: deps.resolveHost, webRiskKey: deps.webRiskKey, store: deps.store });
    if (!s.complete) await deps.enqueue?.(s.finalUrl).catch((e) => console.error("enqueue failed", e));
    return { verdict: s.verdict, reasons: s.reasons, adult: s.adult, display: s.display, finalUrl: s.finalUrl, pending: !s.complete };
  } catch {
    // Bad input: getLinkPreview reports it.
    return null;
  }
}
