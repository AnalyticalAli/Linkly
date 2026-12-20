import type { Link, LinkType, Preview, Safety, Status, Verdict } from './types.ts';

export const DAY = 86_400_000;

const TRACKING = /^(utm_\w+|fbclid|gclid|igsh|igshid|si|mibextid)$/;

/** Cleans a typed or pasted link. Null when it isn't a web address. */
export function cleanUrl(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(text) && !/^[^/:]+\.[^/:]+:\d+/.test(text);
  try {
    const url = new URL(hasScheme ? text : `https://${text}`);
    if (!/^https?:$/.test(url.protocol) || !/[^.]\.[^.]/.test(url.hostname)) return null;
    url.hash = '';
    return url.href;
  } catch {
    return null;
  }
}

/** The duplicate-check key: share links add per-share tracking ids that would hide a duplicate. */
export function normalizeUrl(cleaned: string): string {
  const url = new URL(cleaned);
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING.test(key)) url.searchParams.delete(key);
  }
  const query = url.searchParams.toString();
  return `${url.hostname.replace(/^www\./, '')}${url.pathname.replace(/\/+$/, '')}${query ? `?${query}` : ''}`;
}

/** Every web link in a piece of shared or copied text, without repeats. */
export function extractUrls(text: string): string[] {
  const found = text.match(/https?:\/\/[^\s<>"']+/gi) ?? [];
  const cleaned = found.map((u) => {
    let url = u.replace(/[.,;:!?\]}]+$/, '');
    // Keep a closing bracket only when the link opened it, as in Wikipedia titles.
    if (url.endsWith(')') && !url.includes('(')) url = url.replace(/\)+$/, '');
    return cleanUrl(url);
  });
  return [...new Set(cleaned.filter((u) => u !== null))];
}

export const domainOf = (url: string) => new URL(url).hostname.replace(/^www\./, '');

export function linkType(preview: Pick<Preview, 'type' | 'tags' | 'domain'>): LinkType {
  if (preview.type === 'repository') return 'repo';
  if (preview.type === 'video' || preview.type === 'video.short') return 'video';
  if (preview.type === 'design') return 'design';
  if (/^(docs|developer)\./.test(preview.domain) || preview.tags.some((t) => /^(docs?|documentation)$/.test(t))) return 'doc';
  return preview.type === 'article' ? 'article' : 'website';
}

export function linkTitle(link: Link): string {
  if (link.titleOverride) return link.titleOverride;
  if (link.preview) return link.preview.title;
  return domainOf(link.url) + new URL(link.url).pathname.replace(/\/$/, '');
}

export function timeAgo(then: number, now: number, long = false): string {
  const minutes = Math.floor((now - then) / 60_000);
  if (minutes < 1) return 'just now';
  const [n, unit] =
    minutes < 60 ? [minutes, 'minute']
    : minutes < 1440 ? [Math.floor(minutes / 60), 'hour']
    : minutes < 10_080 ? [Math.floor(minutes / 1440), 'day']
    : minutes < 525_600 ? [Math.floor(minutes / 10_080), 'week']
    : [Math.floor(minutes / 525_600), 'year'];
  return long ? `${n} ${unit}${n === 1 ? '' : 's'} ago` : `${n}${unit[0]} ago`;
}

/** The next Sunday at 9:00 local time, `weeks` further on. */
export function nextReview(now: number, weeks = 0): number {
  const d = new Date(now);
  d.setHours(9, 0, 0, 0);
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  if (d.getTime() <= now) d.setDate(d.getDate() + 7);
  d.setDate(d.getDate() + weeks * 7);
  return d.getTime();
}

/** SRD FR-6.1: saved 7+ days ago, never opened, not archived, not kept or snoozed. */
export function dueForReview(links: Link[], at: number): Link[] {
  return links.filter(
    (l) =>
      !l.archived &&
      l.lastOpenedAt === null &&
      at - l.createdAt >= 7 * DAY &&
      (l.reviewAfter === null || l.reviewAfter <= at),
  );
}

/** `hour` o'clock local time, `days` after today. */
export function atHour(now: number, days: number, hour: number): number {
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
}

/** Links whose own reminder is still to come, soonest first. Archiving a link silences it. */
export const pendingReminders = (links: Link[], now: number) =>
  links.filter((l) => !l.archived && !!l.remindAt && l.remindAt > now).sort((a, b) => a.remindAt! - b.remindAt!);

export type Filters = {
  type?: LinkType;
  status?: Status | 'archived';
  folderId?: string;
  tag?: string;
};

export function searchLinks(links: Link[], query: string, f: Filters = {}): Link[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean).map((w) => w.replace(/^#/, ''));
  return links.filter((l) => {
    if (l.archived !== (f.status === 'archived')) return false;
    if (f.status && f.status !== 'archived' && l.status !== f.status) return false;
    if (f.type && l.type !== f.type) return false;
    if (f.folderId && !l.folderIds.includes(f.folderId)) return false;
    if (f.tag && !l.tags.includes(f.tag)) return false;
    if (words.length === 0) return true;
    const text = [linkTitle(l), l.preview?.description, domainOf(l.url), l.note, ...l.tags].join('\n').toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** The safety fields a link keeps from a scan. No scan (turned off, or it failed) is unknown. */
export const safetyFields = (s: Safety | null | undefined): Pick<Link, 'safety' | 'reasons' | 'adult' | 'checkedUrl'> =>
  s ? { safety: s.verdict, reasons: s.reasons, adult: s.adult, checkedUrl: s.finalUrl } : { safety: 'unknown', reasons: [], adult: false };

/** Safe and unknown show nothing; a warning gets an amber shield, a danger a red one, each with its first reason. */
export function safetyBadge(link: Pick<Link, 'safety' | 'reasons'>): { tone: 'warning' | 'danger'; reason: string } | null {
  if (link.safety === 'danger') return { tone: 'danger', reason: link.reasons?.[0] ?? 'This site is flagged as dangerous.' };
  if (link.safety === 'warning') return { tone: 'warning', reason: link.reasons?.[0] ?? 'This link looks unusual.' };
  return null;
}

/** Dangerous and adult links never show their picture plainly. */
export const blurImage = (link: Pick<Link, 'safety' | 'adult'>) => link.safety === 'danger' || !!link.adult;

/** What Home and search list: adult links drop out while "Hide adult links" is on. */
export const visibleLinks = (links: Link[], hideAdult: boolean) => (hideAdult ? links.filter((l) => !l.adult) : links);

// Reasons that come from a lookup rather than the address itself (wording in linkly-api check.ts); a recheck replaces them.
const LOOKUP_REASON = /^(Google Web Risk|Cloudflare) /;

/**
 * A server recheck of the link's final URL. It knows nothing of what was pasted (an @, a short link),
 * so those reasons stay; lookup reasons come from the recheck. Null when nothing changed.
 */
export function applyRecheck(link: Link, row: { verdict: Verdict; reasons: string[]; adult: boolean }): Partial<Link> | null {
  const reasons = [...new Set([...row.reasons, ...(link.reasons ?? []).filter((r) => !LOOKUP_REASON.test(r))])];
  const safety: Verdict = row.verdict === 'danger' ? 'danger' : reasons.length ? 'warning' : row.verdict;
  const same = safety === link.safety && row.adult === !!link.adult && reasons.join('\n') === (link.reasons ?? []).join('\n');
  return same ? null : { safety, reasons, adult: row.adult };
}
