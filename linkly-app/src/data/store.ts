import { uuid } from 'expo';
import { useSyncExternalStore } from 'react';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { toast } from '../components/toast';
import { applyRecheck, linkType, normalizeUrl, safetyFields } from './logic.ts';
import { fetchPreview } from './preview.ts';
import { type Library, localRepository, prefs } from './repository.ts';
import { supabase } from './supabase.ts';
import type { Folder, Link, Preview, Status, TileColor, Verdict } from './types.ts';

const repository = localRepository;

let state: Library & { ready: boolean } = { links: [], folders: [], ready: false };
const listeners = new Set<() => void>();

function set(next: Partial<typeof state>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

export const getLibrary = () => state;
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const useLibrary = () => useSyncExternalStore(subscribe, getLibrary, getLibrary);

function persist(write: Promise<void>) {
  write.catch((error) => {
    console.error(error);
    toast.error("Couldn't save that on your phone. Check your free storage.");
  });
}

const newestFirst = (a: { createdAt: number }, b: { createdAt: number }) => b.createdAt - a.createdAt;

export async function loadLibrary() {
  const { links, folders } = await repository.load();
  set({ links: links.sort(newestFirst), folders: folders.sort(newestFirst), ready: true });
  void refreshVerdicts().catch((error) => console.warn('Verdicts:', error));
  // Previews cut short last time (closed app, no network). One at a time stays under the API's rate limit.
  for (const link of links) if (link.previewStatus === 'pending' || link.previewStatus === 'failed') await loadPreview(link.id);
}

function putLink(link: Link) {
  const known = state.links.some((l) => l.id === link.id);
  set({ links: known ? state.links.map((l) => (l.id === link.id ? link : l)) : [link, ...state.links].sort(newestFirst) });
  persist(repository.putLink(link));
}

export function updateLink(id: string, patch: Partial<Link>) {
  const link = state.links.find((l) => l.id === id);
  if (link) putLink({ ...link, ...patch, updatedAt: Date.now() });
}

export const findByUrl = (url: string) => {
  const key = normalizeUrl(url);
  return state.links.find((l) => l.normalizedUrl === key);
};

/** The preview to keep, plus its scan as the link's own safety fields (rechecks update those). */
function fromPreview({ safety, ...preview }: Preview) {
  return {
    preview,
    previewStatus: preview.partial ? ('partial' as const) : ('ready' as const),
    type: linkType(preview),
    ...safetyFields(safety),
  };
}

/** Picks up server rechecks and checks finished after saving. Needs sign-in; local-only mode keeps what it has. */
async function refreshVerdicts() {
  const urls = [...new Set(state.links.flatMap((l) => (l.checkedUrl ? [l.checkedUrl] : [])))];
  if (!supabase || !urls.length) return;
  const { data, error } = await supabase.rpc('link_verdicts', { urls });
  if (error) throw error;
  for (const row of data as { final_url: string; verdict: Verdict; reasons: string[]; adult: boolean }[]) {
    for (const link of state.links.filter((l) => l.checkedUrl === row.final_url)) {
      const patch = applyRecheck(link, row);
      if (patch) updateLink(link.id, patch);
    }
  }
}

/** Saves at once. Without a preview the card fills in later, so saving never waits on the network. */
export function addLink(input: {
  url: string;
  source: Link['source'];
  folderId: string | null;
  status: Status;
  note: string;
  preview: Preview | null;
}) {
  const now = Date.now();
  const link: Link = {
    id: uuid.v4(),
    url: input.url,
    normalizedUrl: normalizeUrl(input.url),
    preview: null,
    previewStatus: 'pending',
    titleOverride: null,
    type: 'website',
    status: input.status,
    archived: false,
    note: input.note,
    tags: input.preview?.tags ?? [],
    source: input.source,
    folderIds: input.folderId ? [input.folderId] : [],
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: null,
    reviewAfter: null,
    ...(input.preview && fromPreview(input.preview)),
  };
  putLink(link);
  prefs.set('lastFolderId', input.folderId);
  if (!input.preview) void loadPreview(link.id);
}

export async function loadPreview(id: string) {
  const link = state.links.find((l) => l.id === id);
  if (!link) return;
  if (link.previewStatus !== 'pending') updateLink(id, { previewStatus: 'pending' });
  try {
    const preview = await fetchPreview(link.url);
    const tags = state.links.find((l) => l.id === id)?.tags ?? [];
    updateLink(id, { ...fromPreview(preview), tags: tags.length ? tags : preview.tags });
  } catch (error) {
    console.warn('Preview failed:', error);
    updateLink(id, { previewStatus: 'failed' });
  }
}

/** Deletes a link and offers to put it back. */
export function deleteLink(link: Link) {
  set({ links: state.links.filter((l) => l.id !== link.id) });
  persist(repository.removeLink(link.id));
  toast('Link deleted', { action: { label: 'Undo', onPress: () => putLink(link) } });
}

export function saveFolder(input: { id?: string; name: string; color: TileColor }): Folder {
  const old = state.folders.find((f) => f.id === input.id);
  const folder: Folder = { id: old?.id ?? uuid.v4(), createdAt: old?.createdAt ?? Date.now(), name: input.name, color: input.color };
  set({ folders: old ? state.folders.map((f) => (f.id === folder.id ? folder : f)) : [folder, ...state.folders] });
  persist(repository.putFolder(folder));
  return folder;
}

/** Deletes a folder but keeps its links, and offers to put it back. */
export function deleteFolder(folder: Folder) {
  const members = state.links.filter((l) => l.folderIds.includes(folder.id)).map((l) => l.id);
  for (const id of members) {
    const link = state.links.find((l) => l.id === id)!;
    updateLink(id, { folderIds: link.folderIds.filter((f) => f !== folder.id) });
  }
  set({ folders: state.folders.filter((f) => f.id !== folder.id) });
  persist(repository.removeFolder(folder.id));
  toast('Folder deleted. Its links are still saved.', {
    action: {
      label: 'Undo',
      onPress: () => {
        set({ folders: [...state.folders, folder].sort(newestFirst) });
        persist(repository.putFolder(folder));
        for (const id of members) {
          const link = state.links.find((l) => l.id === id);
          if (link) updateLink(id, { folderIds: [...link.folderIds, folder.id] });
        }
      },
    },
  });
}

/** A dangerous link first goes to the "Open anyway?" screen, which calls this again with `anyway`. */
export function openLink(link: Link, patch: Partial<Link> = {}, anyway = false) {
  if (link.safety === 'danger' && !anyway) return router.push(`/danger/${link.id}`);
  updateLink(link.id, { lastOpenedAt: Date.now(), ...patch });
  WebBrowser.openBrowserAsync(link.url).catch(() => toast.error("Couldn't open that link."));
}
