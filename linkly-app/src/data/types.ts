export type LinkType = 'repo' | 'video' | 'design' | 'article' | 'doc' | 'website';
export type Status = 'to_read' | 'in_use' | 'done';
export type TileColor = 'peach' | 'butter' | 'mint' | 'sky' | 'lilac' | 'rose' | 'stone';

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
};

export type Folder = { id: string; name: string; color: TileColor; createdAt: number };
