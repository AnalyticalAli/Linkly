import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { BottomSheetHeader } from '../components/bottom-sheet';
import { Input } from '../components/input';
import { toast } from '../components/toast';
import { readClipboardUrl } from '../data/incoming';
import { cleanUrl, linkType, normalizeUrl, safetyFields } from '../data/logic';
import { fetchPreview } from '../data/preview';
import { prefs } from '../data/repository';
import { addLink, findByUrl, useLibrary } from '../data/store';
import type { Link, Preview, Status } from '../data/types';
import { Chip, T } from '../ui/base';
import { Tag } from '../ui/link-card';
import { LinkRow } from '../ui/link-row';
import { STATUS, STATUSES } from '../ui/tokens';
import { ChipRow, FolderPicker, NoteField, Section } from './parts';
import { closeSheet, openSheet, useSheetSave } from './sheet-store';

type Lookup = { url: string; preview: Preview | null; failed: boolean };

export function AddSheet({ urls = [], source = 'paste', folderId }: { urls?: string[]; source?: Link['source']; folderId?: string }) {
  const { folders } = useLibrary();
  const [text, setText] = useState(urls[0] ?? '');
  const [folder, setFolder] = useState(() => {
    const id = folderId ?? prefs.get('lastFolderId', null);
    return folders.some((f) => f.id === id) ? id! : null;
  });
  const [status, setStatus] = useState<Status>('to_read');
  const [note, setNote] = useState('');
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [tried, setTried] = useState(false);
  const url = cleanUrl(text);
  const found = lookup?.url === url ? lookup : null;
  const rest = urls.slice(1);

  // Opened from the ⊕ button: start from the clipboard if it holds a link.
  useEffect(() => {
    if (urls.length) return;
    void readClipboardUrl().then((copied) => copied && setText((now) => now || copied));
  }, []);

  useEffect(() => {
    if (!url) return;
    let current = true;
    const timer = setTimeout(() => {
      fetchPreview(url).then(
        (preview) => current && setLookup({ url, preview, failed: false }),
        (error) => {
          console.warn('Preview failed:', error);
          if (current) setLookup({ url, preview: null, failed: true });
        },
      );
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [url]);

  const paste = async () => {
    const copied = await readClipboardUrl();
    if (copied) setText(copied);
    else toast('No link on your clipboard');
  };

  const save = () => {
    if (!url) return setTried(true);
    const existing = findByUrl(url);
    if (existing) {
      openSheet({ type: 'actions', linkId: existing.id, expanded: true });
      toast('You already saved this link');
      return;
    }
    addLink({ url, source, folderId: folder, status, note: note.trim(), preview: found?.preview ?? null });
    toast.success('Link saved');
    if (rest.length) openSheet({ type: 'add', urls: rest, source, folderId: folder ?? undefined });
    else closeSheet();
  };

  useSheetSave(save);

  // What the link will look like once saved, for the preview row.
  const draft: Link | null = url
    ? {
        id: 'draft', url, normalizedUrl: normalizeUrl(url), preview: found?.preview ?? null,
        previewStatus: !found ? 'pending' : found.failed ? 'failed' : found.preview?.partial ? 'partial' : 'ready',
        titleOverride: null, type: found?.preview ? linkType(found.preview) : 'website', status, archived: false, note, tags: [],
        source, folderIds: [], createdAt: Date.now(), updatedAt: 0, lastOpenedAt: null, reviewAfter: null,
        ...safetyFields(found?.preview?.safety),
      }
    : null;
  // The verdict shows as it arrives; saving never waits for it or is blocked by it.
  const safety = found?.preview?.safety;

  return (
    <View>
      <BottomSheetHeader title="Save a link" description={rest.length ? `${rest.length} more to save after this one` : undefined} />
      <View className="px-5">
        <Input
          value={text}
          onChangeText={(t) => {
            setText(t);
            setTried(false);
          }}
          error={tried && !url ? 'Enter a web address, like github.com/expo/expo' : undefined}
          placeholder="Paste or type a link"
          accessibilityLabel="Link"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          inputMode="url"
          returnKeyType="done"
          classNames={{ input: 'pe-16' }}
        />
        <Pressable accessibilityRole="button" onPress={paste} className="absolute top-0 right-5 h-12 justify-center px-4">
          <T v="strong">Paste</T>
        </Pressable>
      </View>

      {draft ? (
        <View className="mx-5 mt-4 rounded-md border border-border" accessibilityLiveRegion="polite">
          <View className="-ml-2"><LinkRow link={draft} folder={folders.find((f) => f.id === folder)} showStatus={false} /></View>
          {found?.preview?.description ? <View className="px-3 pb-3"><T v="meta" numberOfLines={2} className="text-muted">{found.preview.description}</T></View> : null}
          {safety?.display ? <T v="meta" numberOfLines={1} className="text-muted px-3 pb-3">{safety.display}</T> : null}
          {safety?.verdict === 'danger' ? <T v="meta" className="text-muted px-3 pb-3">You can still save it. Linkly will ask before opening it.</T> : null}
          {safety?.pending ? <T v="meta" className="text-muted px-3 pb-3">Still checking this link. Linkly updates it once the check finishes.</T> : null}
          {found?.failed || found?.preview?.partial ? <T v="meta" className="text-muted px-3 pb-3">No full preview for this site. You can still save it.</T> : null}
          {found?.preview?.tags.length ? (
            <View className="flex-row flex-wrap gap-1.5 px-3 pb-3">{found.preview.tags.map((t) => <Tag key={t} label={`#${t}`} />)}</View>
          ) : null}
        </View>
      ) : null}

      <Section label="Folder">
        <FolderPicker selected={folder ? [folder] : []} onToggle={(id) => setFolder(folder === id ? null : id)} />
      </Section>
      <Section label="Status">
        <ChipRow>{STATUSES.map((s) => <Chip key={s} label={STATUS[s]} selected={status === s} onPress={() => setStatus(s)} />)}</ChipRow>
      </Section>
      <Section label="Note">
        <NoteField value={note} onChange={setNote} />
      </Section>
    </View>
  );
}
