// special.ts — extra handling for sites where a plain page download
// gives poor results (or is blocked). Each handler returns whatever it
// could find; the generic HTML result fills in anything missing.

import { readJson, safeFetch } from "./fetcher.ts";
import { decodeEntities, tidy } from "./html.ts";
import type { HostResolver } from "./safety.ts";

export interface SpecialResult {
  title?: string;
  description?: string;
  image?: string;
  siteName?: string;
  author?: string;
  type?: string;
  tags?: string[];
  source?: string;
}

export interface SpecialContext {
  url: URL;
  signal: AbortSignal;
  resolveHost?: HostResolver;
  env: { githubToken?: string; figmaToken?: string };
}

export interface SpecialHandler {
  name: string;
  matches(url: URL): boolean;
  /** true when downloading the normal page is pointless (e.g. X serves an empty JS app). */
  skipHtml?: boolean;
  run(ctx: SpecialContext): Promise<SpecialResult | null>;
}

const host = (u: URL) => u.hostname.toLowerCase().replace(/^(www\.|m\.|mobile\.)/, "");

interface OEmbed {
  title?: string;
  author_name?: string;
  thumbnail_url?: string;
  provider_name?: string;
  html?: string;
  type?: string;
}

async function getJson<T>(ctx: SpecialContext, endpoint: string, headers?: Record<string, string>): Promise<T | null> {
  const { response } = await safeFetch(new URL(endpoint), {
    signal: ctx.signal,
    resolveHost: ctx.resolveHost,
    accept: "application/json",
    headers,
  });
  return readJson<T>(response);
}

// ---------- YouTube ----------
export function youTubeId(u: URL): string | undefined {
  const h = host(u);
  if (h === "youtu.be") return u.pathname.slice(1).split("/")[0] || undefined;
  if (h === "youtube.com" || h === "music.youtube.com") {
    if (u.pathname === "/watch") return u.searchParams.get("v") ?? undefined;
    const m = u.pathname.match(/^\/(shorts|embed|live|v)\/([\w-]{6,})/);
    return m?.[2];
  }
}

const youtube: SpecialHandler = {
  name: "youtube",
  matches: (u) => !!youTubeId(u),
  async run(ctx) {
    const id = youTubeId(ctx.url)!;
    const watch = `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
    const o = await getJson<OEmbed>(ctx, `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watch)}`);
    return {
      title: tidy(o?.title),
      author: tidy(o?.author_name),
      image: `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`,
      siteName: "YouTube",
      type: ctx.url.pathname.startsWith("/shorts") ? "video.short" : "video",
      tags: ["video", "youtube"],
      source: "youtube-oembed",
    };
  },
};

// ---------- GitHub ----------
const GH_RESERVED = new Set([
  "orgs", "settings", "marketplace", "features", "topics", "collections", "explore", "sponsors",
  "login", "join", "about", "pricing", "enterprise", "search", "notifications", "trending", "apps", "issues", "pulls",
]);

const github: SpecialHandler = {
  name: "github",
  matches: (u) => {
    if (host(u) !== "github.com") return false;
    const [owner, repo] = u.pathname.split("/").filter(Boolean);
    return !!owner && !!repo && !GH_RESERVED.has(owner.toLowerCase());
  },
  async run(ctx) {
    const [owner, rawRepo] = ctx.url.pathname.split("/").filter(Boolean);
    const repo = rawRepo.replace(/\.git$/, "");
    const headers: Record<string, string> = { "x-github-api-version": "2022-11-28" };
    if (ctx.env.githubToken) headers.authorization = `Bearer ${ctx.env.githubToken}`;
    const r = await getJson<{
      full_name: string;
      description: string | null;
      topics?: string[];
      language?: string | null;
      owner?: { login: string };
    }>(ctx, `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, headers);
    if (!r?.full_name) return null; // private repo, rate-limited, or not a repo page
    return {
      title: r.full_name,
      description: tidy(r.description ?? undefined),
      // GitHub generates a social card image for every public repo.
      image: `https://opengraph.githubassets.com/1/${r.full_name}`,
      siteName: "GitHub",
      author: r.owner?.login,
      type: "repository",
      tags: ["code", ...(r.language ? [r.language] : []), ...(r.topics ?? [])],
      source: "github-api",
    };
  },
};

// ---------- X / Twitter ----------
const xTwitter: SpecialHandler = {
  name: "x",
  matches: (u) => ["x.com", "twitter.com"].includes(host(u)) && /\/status(es)?\/\d+/.test(u.pathname),
  skipHtml: true,
  async run(ctx) {
    const o = await getJson<OEmbed>(
      ctx,
      `https://publish.twitter.com/oembed?omit_script=1&dnt=true&url=${encodeURIComponent(ctx.url.href)}`,
    );
    if (!o?.html) return null;
    // The post text sits inside the first <p> of the embed HTML.
    const text = tidy(decodeEntities(o.html.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1]?.replace(/<br\s*\/?>/gi, " ") ?? ""));
    const handle = ctx.url.pathname.split("/").filter(Boolean)[0];
    return {
      title: o.author_name ? `${o.author_name} on X` : `@${handle} on X`,
      description: text,
      author: o.author_name ?? handle,
      siteName: "X",
      type: "social.post",
      tags: ["social", "x"],
      source: "x-oembed",
    };
  },
};

// ---------- Instagram ----------
// Meta's oEmbed works without a token since 2026 but only returns embed HTML,
// so we read the author/caption out of that and let the page's own tags supply the image.
const instagram: SpecialHandler = {
  name: "instagram",
  matches: (u) => host(u) === "instagram.com" && /^\/(p|reel|reels|tv)\//.test(u.pathname),
  async run(ctx) {
    const o = await getJson<OEmbed>(
      ctx,
      `https://graph.facebook.com/v25.0/instagram_oembed?url=${encodeURIComponent(ctx.url.href)}`,
    ).catch(() => null);
    const author = o?.author_name ?? o?.html?.match(/A post shared by[^<]*?\(@([\w.]+)\)/i)?.[1];
    return {
      title: o?.title ? tidy(o.title) : author ? `Post by @${author}` : undefined,
      author,
      siteName: "Instagram",
      type: ctx.url.pathname.startsWith("/reel") ? "video.short" : "social.post",
      tags: ["social", "instagram"],
      source: "instagram-oembed",
    };
  },
};

// ---------- Figma ----------
const figma: SpecialHandler = {
  name: "figma",
  matches: (u) => host(u) === "figma.com" && /^\/(file|design|proto|board|slides|make|community)\//.test(u.pathname),
  async run(ctx) {
    const kind = ctx.url.pathname.split("/")[1];
    const tags = ["design", "figma", ...(kind === "board" ? ["figjam"] : kind === "proto" ? ["prototype"] : [])];
    // Figma's official oEmbed needs a personal access token; without it we rely on the page's own tags.
    if (!ctx.env.figmaToken) return { siteName: "Figma", type: "design", tags, source: "figma" };
    const o = await getJson<OEmbed>(ctx, `https://api.figma.com/v1/oembed?url=${encodeURIComponent(ctx.url.href)}`, {
      "x-figma-token": ctx.env.figmaToken,
    }).catch(() => null);
    return {
      title: tidy(o?.title),
      image: o?.thumbnail_url,
      siteName: "Figma",
      type: "design",
      tags,
      source: o ? "figma-oembed" : "figma",
    };
  },
};

// ---------- Dribbble / Behance ----------
const dribbble: SpecialHandler = {
  name: "dribbble",
  matches: (u) => ["dribbble.com", "behance.net"].includes(host(u)),
  async run() {
    return { type: "design", tags: ["design", "inspiration"] };
  },
};

// ---------- Pinterest ----------
// Pin pages send no preview tags to servers, but the public oEmbed has the picture.
const pinId = (u: URL) => u.pathname.match(/^\/pin\/(?:[^/]*--)?(\d+)/)?.[1];

const pinterest: SpecialHandler = {
  name: "pinterest",
  matches: (u) => host(u) === "pin.it" || (/(^|\.)pinterest\.(com|[a-z]{2}|com?\.[a-z]{2})$/.test(host(u)) && !!pinId(u)),
  async run(ctx) {
    let pin = ctx.url;
    if (host(pin) === "pin.it") {
      // The app's share button gives a short link; follow it to learn the pin's number.
      const { response, finalUrl } = await safeFetch(pin, { signal: ctx.signal, resolveHost: ctx.resolveHost });
      await response.body?.cancel().catch(() => {});
      pin = finalUrl;
    }
    const id = pinId(pin);
    if (!id) return null;
    const o = await getJson<OEmbed>(ctx, `https://www.pinterest.com/oembed.json?url=${encodeURIComponent(`https://www.pinterest.com/pin/${id}/`)}`);
    if (!o) return null;
    return {
      title: tidy(o.title),
      author: tidy(o.author_name),
      // oEmbed gives a 236 px wide copy; the same path under 736x is the large one.
      image: o.thumbnail_url?.replace("/236x/", "/736x/"),
      siteName: "Pinterest",
      type: "image",
      tags: ["inspiration"],
      source: "pinterest-oembed",
    };
  },
};

// ---------- Vimeo & Spotify (open oEmbed, no token) ----------
const vimeo: SpecialHandler = {
  name: "vimeo",
  matches: (u) => host(u) === "vimeo.com" && /^\/\d+/.test(u.pathname),
  async run(ctx) {
    const o = await getJson<OEmbed>(ctx, `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(ctx.url.href)}`);
    if (!o) return null;
    return { title: tidy(o.title), author: o.author_name, image: o.thumbnail_url, siteName: "Vimeo", type: "video", tags: ["video"], source: "vimeo-oembed" };
  },
};

const spotify: SpecialHandler = {
  name: "spotify",
  matches: (u) => host(u) === "open.spotify.com",
  async run(ctx) {
    const o = await getJson<OEmbed>(ctx, `https://open.spotify.com/oembed?url=${encodeURIComponent(ctx.url.href)}`);
    if (!o) return null;
    const kind = ctx.url.pathname.split("/").filter(Boolean).find((p) => ["track", "album", "playlist", "episode", "show", "artist"].includes(p));
    return { title: tidy(o.title), image: o.thumbnail_url, siteName: "Spotify", type: "music", tags: [kind === "episode" || kind === "show" ? "podcast" : "music"], source: "spotify-oembed" };
  },
};

export const HANDLERS: SpecialHandler[] = [youtube, github, xTwitter, instagram, figma, dribbble, pinterest, vimeo, spotify];

export function findHandler(url: URL): SpecialHandler | undefined {
  return HANDLERS.find((h) => h.matches(url));
}
