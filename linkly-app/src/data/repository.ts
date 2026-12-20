import 'expo-sqlite/localStorage/install';
import type { Folder, Link } from './types.ts';

export type Library = { links: Link[]; folders: Folder[] };

/** Where the library lives. Swap this implementation for a Supabase one later; nothing above it changes. */
export interface Repository {
  load(): Promise<Library>;
  putLink(link: Link): Promise<void>;
  removeLink(id: string): Promise<void>;
  putFolder(folder: Folder): Promise<void>;
  removeFolder(id: string): Promise<void>;
}

// On a phone this localStorage is a SQLite table. One row per record keeps each save small.
// shortcut: keys aren't per user, so every account on this phone shares one library; upgrade when sign-in hardening starts.
const LINK = 'linkly:link:';
const FOLDER = 'linkly:folder:';

export const localRepository: Repository = {
  async load() {
    const links: Link[] = [];
    const folders: Folder[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(LINK)) links.push(JSON.parse(localStorage.getItem(key)!));
      else if (key?.startsWith(FOLDER)) folders.push(JSON.parse(localStorage.getItem(key)!));
    }
    return { links, folders };
  },
  async putLink(link) {
    localStorage.setItem(LINK + link.id, JSON.stringify(link));
  },
  async removeLink(id) {
    localStorage.removeItem(LINK + id);
  },
  async putFolder(folder) {
    localStorage.setItem(FOLDER + folder.id, JSON.stringify(folder));
  },
  async removeFolder(id) {
    localStorage.removeItem(FOLDER + id);
  },
};

type Prefs = {
  lastFolderId: string | null;
  recentSearches: string[];
  /** Copied links already offered, so each is offered once. */
  offeredUrls: string[];
  reminderHiddenUntil: number;
  /** A random id for this install, so link-preview can rate-limit per phone without knowing who it is. */
  deviceId: string | null;
  hideAdult: boolean;
  scanLinks: boolean;
};

/** Small per-device settings that never leave the phone. */
export const prefs = {
  get<K extends keyof Prefs>(key: K, fallback: Prefs[K]): Prefs[K] {
    const raw = localStorage.getItem(`linkly:pref:${key}`);
    return raw === null ? fallback : JSON.parse(raw);
  },
  set<K extends keyof Prefs>(key: K, value: Prefs[K]) {
    localStorage.setItem(`linkly:pref:${key}`, JSON.stringify(value));
  },
};
