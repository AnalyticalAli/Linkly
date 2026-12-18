// extract.ts — the main function. Give it a URL, get back a preview:
// { title, description, image, favicon, siteName, tags, ... }
// It works the same in Supabase (Deno), Node 22+ and Bun.

import { BROWSER_UA, readHtmlHead, safeFetch, toPreviewError } from "./fetcher.ts";
import { absolute, type HtmlMeta, parseHtml, tidy } from "./html.ts";
import { assertSafeUrl, type HostResolver, normalizeUrl, PreviewError } from "./safety.ts";
import { findHandler, type SpecialResult } from "./special.ts";
import { suggestTags } from "./tags.ts";

export { PreviewError } from "./safety.ts";

export interface LinkPreview {
  url: string; // the cleaned-up link that was asked for
  finalUrl: string; // where it ended up after redirects
  domain: string; // e.g. "github.com"
  title: string; // always filled (falls back to the domain)
  description: string | null;
  image: string | null; // big preview image
  favicon: string; // small site icon (always filled)
  siteName: string;
  type: string; // "article", "video", "repository", "website"...
  author: string | null;
  publishedAt: string | null;
  themeColor: string | null; // handy as a card background when there's no image
  tags: string[]; // suggested tags, lowercase, max 6
  source: string; // which method produced the data (for debugging)
  partial: boolean; // true when the site blocked us and only basic info is available
  warning?: string;
}

export interface PreviewOptions {
  /** DNS lookup used for the private-network check. Strongly recommended in production. */
  resolveHost?: HostResolver;
  /** Total time budget in ms (default 8000). */
  timeoutMs?: number;
  githubToken?: string;
  figmaToken?: string;
}

export async function getLinkPreview(input: string, opts: PreviewOptions = {}): Promise<LinkPreview> {
  const url = normalizeUrl(input); // throws INVALID_URL / BLOCKED_ADDRESS
  await assertSafeUrl(url, opts.resolveHost);

  const signal = AbortSignal.timeout(opts.timeoutMs ?? 8000);
  const handler = findHandler(url);
  const ctx = { url, signal, resolveHost: opts.resolveHost, env: { githubToken: opts.githubToken, figmaToken: opts.figmaToken } };

  // Run the site-specific lookup and the normal page download side by side.
  const [special, page] = await Promise.allSettled([
    handler ? handler.run(ctx) : Promise.resolve(null),
    handler?.skipHtml ? Promise.resolve(null) : fetchPage(url, opts, signal),
  ]);

  const s: SpecialResult = (special.status === "fulfilled" && special.value) || {};
  const p = page.status === "fulfilled" ? page.value : null;
  const m: Partial<HtmlMeta> = p?.meta ?? {};
  const finalUrl = p?.finalUrl ?? url;

  // If the page had no image but advertises an oEmbed endpoint, ask it for a thumbnail.
  if (!s.image && !m.image && m.oembedUrl && !signal.aborted) {
    m.image = await oembedThumbnail(m.oembedUrl, opts, signal);
  }

  const gotAnything = !!(s.title || m.title || s.description || m.description || s.image || m.image);
  const domain = finalUrl.hostname.replace(/^www\./, "");
  const siteName = s.siteName ?? m.siteName ?? prettyDomain(domain);
  const title = s.title ?? m.title ?? fileNameTitle(finalUrl) ?? siteName;
  const description = s.description ?? m.description ?? null;
  const type = s.type ?? m.type ?? "website";

  const preview: LinkPreview = {
    url: url.href,
    finalUrl: finalUrl.href,
    domain,
    title,
    description,
    image: s.image ?? m.image ?? null,
    favicon: m.favicon ?? new URL("/favicon.ico", finalUrl).href,
    siteName,
    type,
    author: s.author ?? m.author ?? null,
    publishedAt: m.publishedAt ?? null,
    themeColor: m.themeColor ?? null,
    tags: suggestTags({
      domain,
      path: finalUrl.pathname,
      type,
      title,
      description: description ?? undefined,
      siteName,
      keywords: m.keywords,
      extraTags: s.tags,
    }),
    source: [s.source, p ? "html" : null].filter(Boolean).join("+") || "fallback",
    partial: !gotAnything,
  };

  if (!gotAnything) {
    const err = page.status === "rejected" ? toPreviewError(page.reason, signal) : null;
    // Invalid or private addresses are real errors; a site blocking us is not.
    if (err && (err.code === "BLOCKED_ADDRESS" || err.code === "INVALID_URL")) throw err;
    preview.warning = err?.message ?? (p?.status && p.status >= 400 ? `The site answered with error ${p.status}.` : "The site didn't share any preview info.");
  }
  return preview;
}

interface PageResult {
  meta: Partial<HtmlMeta>;
  finalUrl: URL;
  status: number;
}

async function fetchPage(url: URL, opts: PreviewOptions, signal: AbortSignal): Promise<PageResult> {
  let { response, finalUrl } = await safeFetch(url, { signal, resolveHost: opts.resolveHost });
  // Some sites turn away bots; try once more looking like a normal browser.
  if ([401, 403, 406, 429, 503].includes(response.status)) {
    await response.body?.cancel().catch(() => {});
    ({ response, finalUrl } = await safeFetch(url, { signal, resolveHost: opts.resolveHost, userAgent: BROWSER_UA }));
  }
  const status = response.status;
  const ctype = (response.headers.get("content-type") ?? "").toLowerCase();

  if (ctype.startsWith("image/")) {
    await response.body?.cancel().catch(() => {});
    return { meta: { image: finalUrl.href, type: "image" }, finalUrl, status };
  }
  if (ctype.includes("application/pdf")) {
    await response.body?.cancel().catch(() => {});
    return { meta: { type: "document" }, finalUrl, status };
  }
  if (!ctype.includes("html") && !ctype.includes("xml") && ctype !== "") {
    await response.body?.cancel().catch(() => {});
    return { meta: {}, finalUrl, status };
  }
  const html = await readHtmlHead(response);
  const meta = parseHtml(html, finalUrl);
  // An error page's <title> ("403 Forbidden", "Just a moment...") is not a useful title.
  if (status >= 400) return { meta: { favicon: meta.favicon }, finalUrl, status };
  return { meta, finalUrl, status };
}

async function oembedThumbnail(endpoint: string, opts: PreviewOptions, signal: AbortSignal): Promise<string | undefined> {
  try {
    const u = new URL(endpoint);
    const { response } = await safeFetch(u, { signal, resolveHost: opts.resolveHost, accept: "application/json" });
    if (!response.ok) return;
    const j = (await response.json()) as { thumbnail_url?: string };
    return j.thumbnail_url ? absolute(j.thumbnail_url, u) : undefined;
  } catch {
    return;
  }
}

function prettyDomain(domain: string): string {
  const name = domain.split(".").slice(-2, -1)[0] ?? domain;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** For direct links to files: "/files/Annual%20Report.pdf" -> "Annual Report.pdf" */
function fileNameTitle(u: URL): string | undefined {
  const last = u.pathname.split("/").filter(Boolean).at(-1);
  if (!last || !/\.[a-z0-9]{2,5}$/i.test(last)) return;
  try {
    return tidy(decodeURIComponent(last));
  } catch {
    return last;
  }
}

// Re-exported so callers can check error codes without importing safety.ts.
export const isPreviewError = (e: unknown): e is PreviewError => e instanceof PreviewError;
