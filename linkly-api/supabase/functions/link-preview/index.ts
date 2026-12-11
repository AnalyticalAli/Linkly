// index.ts — the Supabase Edge Function (HTTP endpoint).
//   GET  /functions/v1/link-preview?url=https://...
//   POST /functions/v1/link-preview   body: { "url": "https://..." }

import { getLinkPreview, PreviewError } from "./extract.ts";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...CORS, ...extra } });

async function resolveHost(hostname: string): Promise<string[]> {
  const [a, aaaa] = await Promise.allSettled([Deno.resolveDns(hostname, "A"), Deno.resolveDns(hostname, "AAAA")]);
  return [...(a.status === "fulfilled" ? a.value : []), ...(aaaa.status === "fulfilled" ? aaaa.value : [])];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  let url: string | null = null;
  if (req.method === "GET") url = new URL(req.url).searchParams.get("url");
  else if (req.method === "POST") url = (await req.json().catch(() => ({})))?.url ?? null;
  else return json({ error: { code: "METHOD_NOT_ALLOWED", message: "Use GET or POST." } }, 405);

  if (typeof url !== "string" || !url.trim()) {
    return json({ error: { code: "INVALID_URL", message: 'Send a "url".' } }, 400);
  }

  try {
    const preview = await getLinkPreview(url, {
      resolveHost,
      githubToken: Deno.env.get("GITHUB_TOKEN"),
      figmaToken: Deno.env.get("FIGMA_TOKEN"),
    });
    return json(preview, 200, { "cache-control": "public, max-age=3600" });
  } catch (err) {
    if (err instanceof PreviewError) return json({ error: { code: err.code, message: err.message } }, err.status);
    console.error("link-preview failed", err);
    return json({ error: { code: "INTERNAL", message: "Something went wrong." } }, 500);
  }
});
