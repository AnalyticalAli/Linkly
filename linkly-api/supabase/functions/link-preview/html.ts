// html.ts — pulls preview info out of a page's HTML <head>.
// Order of preference for each field: Open Graph -> Twitter Card -> plain HTML.

export interface HtmlMeta {
  title?: string;
  description?: string;
  image?: string;
  siteName?: string;
  favicon?: string;
  type?: string;
  author?: string;
  keywords: string[];
  publishedAt?: string;
  themeColor?: string;
  canonical?: string;
  oembedUrl?: string;
}

type Attrs = Record<string, string>;

export function parseHtml(html: string, pageUrl: URL): HtmlMeta {
  // Drop scripts, styles and comments so text inside them can't fool us.
  const clean = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, "");

  const meta = new Map<string, string[]>();
  for (const tag of clean.match(/<meta\b[^>]*>/gi) ?? []) {
    const a = parseAttrs(tag);
    const key = (a.property || a.name || a.itemprop || a["http-equiv"] || "").toLowerCase().trim();
    const value = a.content ?? a.value;
    if (!key || value == null) continue;
    const v = decodeEntities(value).trim();
    if (!v) continue;
    meta.set(key, [...(meta.get(key) ?? []), v]);
  }
  const first = (...keys: string[]) => {
    for (const k of keys) {
      const v = meta.get(k)?.[0];
      if (v) return v;
    }
  };

  const links = (clean.match(/<link\b[^>]*>/gi) ?? []).map(parseAttrs);
  const linkHref = (pred: (a: Attrs) => boolean) => {
    const l = links.find((a) => a.href && pred(a));
    return l ? absolute(decodeEntities(l.href), pageUrl) : undefined;
  };
  const rels = (a: Attrs) => (a.rel ?? "").toLowerCase().split(/\s+/);

  const titleTag = clean.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1];

  const image = [
    first("og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src", "image", "thumbnail"),
    linkHref((a) => rels(a).includes("image_src")),
  ]
    .map((u) => (u ? absolute(u, pageUrl) : undefined))
    .find(Boolean);

  const author = [first("author", "article:author", "twitter:creator", "parsely-author")].find(
    (a) => a && !/^https?:\/\//.test(a),
  );

  const keywords = [
    ...(meta.get("keywords") ?? []).flatMap((k) => k.split(/[,;]/)),
    ...(meta.get("article:tag") ?? []),
    ...(meta.get("news_keywords") ?? []).flatMap((k) => k.split(",")),
  ]
    .map((k) => k.trim())
    .filter((k) => k && k.length <= 40);

  return {
    title: tidy(first("og:title", "twitter:title") ?? (titleTag ? decodeEntities(titleTag) : undefined) ?? first("title")),
    description: tidy(first("og:description", "twitter:description", "description")),
    image,
    siteName: tidy(first("og:site_name", "application-name", "apple-mobile-web-app-title")),
    favicon: pickFavicon(links, pageUrl),
    type: first("og:type")?.toLowerCase(),
    author: tidy(author),
    keywords,
    publishedAt: first("article:published_time", "datepublished", "date"),
    themeColor: first("theme-color"),
    canonical: first("og:url") ? absolute(first("og:url")!, pageUrl) : linkHref((a) => rels(a).includes("canonical")),
    oembedUrl: linkHref((a) => rels(a).includes("alternate") && /json\+oembed/i.test(a.type ?? "")),
  };
}

/** Prefers big icons (apple-touch-icon / large sizes / SVG) since they look better in cards. */
function pickFavicon(links: Attrs[], pageUrl: URL): string {
  let best: { href: string; score: number } | undefined;
  for (const a of links) {
    const rel = (a.rel ?? "").toLowerCase();
    if (!a.href || !/(^|\s)(icon|shortcut icon|apple-touch-icon|apple-touch-icon-precomposed)(\s|$)/.test(rel)) continue;
    const href = absolute(decodeEntities(a.href), pageUrl);
    if (!href) continue;
    const size = Math.max(0, ...(a.sizes ?? "").split(/\s+/).map((s) => parseInt(s, 10) || 0));
    let score = size || 16;
    if (rel.includes("apple-touch-icon")) score = Math.max(score, 180);
    if (/\.svg(\?|$)/i.test(href) || a.type === "image/svg+xml") score = Math.max(score, 150);
    if (!best || score > best.score) best = { href, score };
  }
  return best?.href ?? new URL("/favicon.ico", pageUrl).href;
}

function parseAttrs(tag: string): Attrs {
  const attrs: Attrs = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*("([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const body = tag.replace(/^<\w+/, "").replace(/\/?>$/, "");
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    const name = m[1].toLowerCase();
    if (!(name in attrs)) attrs[name] = m[3] ?? m[4] ?? m[5] ?? "";
  }
  return attrs;
}

export function absolute(href: string, base: URL): string | undefined {
  try {
    const u = new URL(href.trim(), base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : undefined;
  } catch {
    return undefined;
  }
}

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—",
  hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", copy: "©", reg: "®", trade: "™", middot: "·", bull: "•",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      try {
        return String.fromCodePoint(n);
      } catch {
        return whole;
      }
    }
    return NAMED[code.toLowerCase()] ?? whole;
  });
}

/** Collapses whitespace and trims very long values. */
export function tidy(s: string | undefined, max = 300): string | undefined {
  if (!s) return undefined;
  const t = s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return undefined;
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
}
