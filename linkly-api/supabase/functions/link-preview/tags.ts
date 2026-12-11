// tags.ts — suggests up to 6 short tags for a link, using simple rules:
// 1) what kind of site it is, 2) what kind of content it is,
// 3) tags the site itself provides, 4) the most meaningful words in the title.

const DOMAIN_TAGS: Record<string, string[]> = {
  "github.com": ["code"], "gitlab.com": ["code"], "bitbucket.org": ["code"], "stackoverflow.com": ["code", "q&a"],
  "npmjs.com": ["code", "library"], "pypi.org": ["code", "python", "library"], "dev.to": ["code", "article"],
  "youtube.com": ["video"], "youtu.be": ["video"], "vimeo.com": ["video"], "tiktok.com": ["video", "social"],
  "figma.com": ["design"], "dribbble.com": ["design", "inspiration"], "behance.net": ["design", "inspiration"],
  "pinterest.com": ["inspiration"], "awwwards.com": ["design", "inspiration"], "mobbin.com": ["design", "ui"],
  "medium.com": ["article"], "substack.com": ["newsletter", "article"],
  "x.com": ["social"], "twitter.com": ["social"], "instagram.com": ["social"], "threads.net": ["social"],
  "linkedin.com": ["social", "career"], "reddit.com": ["discussion"], "news.ycombinator.com": ["tech", "discussion"],
  "spotify.com": ["music"], "soundcloud.com": ["music"],
  "amazon.com": ["shopping"], "etsy.com": ["shopping"], "ebay.com": ["shopping"],
  "wikipedia.org": ["reference"], "notion.so": ["docs"], "notion.site": ["docs"],
  "docs.google.com": ["docs"], "arxiv.org": ["research", "paper"], "coursera.org": ["course", "learning"],
  "udemy.com": ["course", "learning"],
};

const TYPE_TAGS: [RegExp, string][] = [
  [/^article$|^blog/, "article"], [/^video/, "video"], [/^music/, "music"], [/^product/, "shopping"],
  [/^book/, "book"], [/^profile/, "profile"], [/^repository$/, "code"], [/^design$/, "design"],
  [/^document$/, "document"], [/^image$/, "image"],
];

const PATH_TAGS: [RegExp, string][] = [
  [/\/(blog|posts?|articles?|news)\//i, "article"], [/\/(docs?|documentation|guide|reference)\b/i, "docs"],
  [/\/(recipes?)\//i, "recipe"], [/\/(courses?|learn|tutorials?)\b/i, "learning"], [/\/(jobs?|careers?)\b/i, "job"],
  [/\/(products?|shop|store)\//i, "shopping"], [/\.pdf$/i, "pdf"],
];

const STOPWORDS = new Set(
  ("a an and are as at be by for from has have how i in into is it its of on or our that the this to was what when " +
    "where which who why will with you your we us my me they them their there here about after all also any can could do does " +
    "get got just like make more most new not now one only other out over so some than then these those too up use using very " +
    "via want way well were while would yes no best top free official home page site website welcome sign login online " +
    "guide complete ultimate introduction intro part vs things thing every first last next still back even really much many " +
    "need know see look time year years day days good better great awesome amazing simple easy quick quickly fast "+
    "rules tips ways steps tricks reasons examples ideas").split(" "),
);

export interface TagInput {
  domain: string;
  path: string;
  type?: string;
  title?: string;
  description?: string;
  siteName?: string;
  keywords?: string[];
  extraTags?: string[];
}

export function suggestTags(i: TagInput, max = 6): string[] {
  const out: string[] = [];
  const add = (t: string | undefined) => {
    const s = slug(t);
    if (s && s.length >= 2 && s.length <= 24 && !out.includes(s)) out.push(s);
  };

  // 1. Site category
  const d = i.domain.replace(/^www\./, "");
  const match = Object.keys(DOMAIN_TAGS).find((k) => d === k || d.endsWith("." + k));
  match && DOMAIN_TAGS[match].forEach(add);

  // 2. Content type
  if (i.type) TYPE_TAGS.forEach(([re, tag]) => re.test(i.type!) && add(tag));
  PATH_TAGS.forEach(([re, tag]) => re.test(i.path) && add(tag));

  // 3. Tags the site gave us (GitHub topics, meta keywords, article tags)
  (i.extraTags ?? []).forEach(add);
  (i.keywords ?? []).slice(0, 4).forEach(add);

  // 4. Meaningful words from title (counted double) and description
  const ignore = new Set(
    [d, ...d.split("."), ...(i.siteName ?? "").toLowerCase().split(/\s+/)].filter(Boolean),
  );
  const counts = new Map<string, number>();
  const count = (text: string | undefined, weight: number) => {
    for (const w of words(text)) {
      if (STOPWORDS.has(w) || ignore.has(w) || w.length < 4 || /^\d+$/.test(w)) continue;
      counts.set(w, (counts.get(w) ?? 0) + weight);
    }
  };
  count(stripSiteSuffix(i.title, i.siteName), 2);
  count(i.description, 1);
  [...counts.entries()]
    .filter(([, n]) => n >= 2) // appears in the title, or more than once in the description
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length) // ties: longer words are usually more specific
    .slice(0, 3)
    .forEach(([w]) => add(w));

  return out.slice(0, max);
}

function words(text: string | undefined): string[] {
  return (text ?? "").toLowerCase().normalize("NFKC").match(/[\p{L}][\p{L}\p{N}+#'-]*/gu)?.map((w) => w.replace(/'s$|['-]+$/, "")) ?? [];
}

/** "How to cook rice | BBC Food" -> "How to cook rice" */
function stripSiteSuffix(title?: string, site?: string): string | undefined {
  if (!title) return title;
  const parts = title.split(/\s+[|·•–—-]\s+/);
  return parts.length > 1 && (!site || parts.at(-1)!.toLowerCase().includes(site.toLowerCase().split(" ")[0]))
    ? parts.slice(0, -1).join(" ")
    : title;
}

function slug(t: string | undefined): string {
  return (t ?? "")
    .toLowerCase()
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{N}+#&.-]/gu, "")
    .replace(/^[-.]+|[-.]+$/g, "");
}
