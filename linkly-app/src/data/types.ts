export type LinkType = 'repo' | 'video' | 'design' | 'article' | 'doc' | 'website';
export type Status = 'to_read' | 'in_use' | 'done';
export type TileColor = 'peach' | 'butter' | 'mint' | 'sky' | 'lilac' | 'rose' | 'stone';

export type Verdict = 'safe' | 'warning' | 'danger' | 'unknown';

/** link-preview's `safety`: null when scanning is off or the check failed. */
export type Safety = {
  verdict: Verdict;
  reasons: string[];
  adult: boolean;
  /** "bit.ly → realsite.com" when a short link was expanded. */
  display: string | null;
  /** The link_checks key, for picking up rechecks. */
  finalUrl: string;
  /** Still being checked on the server; the verdict may change. */
  pending: boolean;
};

/** The link-preview API's response (SRD, "Link preview API"). */
export type Preview = {
  finalUrl: string;
  domain: string;
  title: string;
  description: string | null;
  image: string | null;
  favicon: string | null;
  siteName: string | null;
  type: string;
  author: string | null;
  tags: string[];
  partial: boolean;
  /** Only on a fresh answer; a saved link keeps it as the fields below. */
  safety?: Safety | null;
};

export type Link = {
  id: string;
  url: string;
  normalizedUrl: string;
  preview: Preview | null;
  previewStatus: 'pending' | 'ready' | 'partial' | 'failed';
  titleOverride: string | null;
  type: LinkType;
  status: Status;
  archived: boolean;
  note: string;
  tags: string[];
  source: 'share_sheet' | 'paste' | 'clipboard';
  folderIds: string[];
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number | null;
  reviewAfter: number | null;
  /** When to send this link's own reminder. Missing on links saved before reminders existed. */
  remindAt?: number | null;
  /** The safety scan. Missing on links saved before scanning existed, which counts as unknown. */
  safety?: Verdict;
  reasons?: string[];
  adult?: boolean;
  /** Where the scan says the link goes, to look up rechecks. */
  checkedUrl?: string;
};

export type Folder = { id: string; name: string; color: TileColor; createdAt: number };
