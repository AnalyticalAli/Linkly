import SearchIcon from 'lucide-react-native/icons/search';
import { router } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { Pressable, ScrollView, SectionList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Input } from '../components/input';
import { type Filters, searchLinks, visibleLinks } from '../data/logic';
import { prefs } from '../data/repository';
import { useSettings } from '../data/settings';
import { openLink, useLibrary } from '../data/store';
import type { Link } from '../data/types';
import { openSheet } from '../sheets/sheet-store';
import { Chip, EmptyState, SectionHeader, T } from '../ui/base';
import { LinkRow } from '../ui/link-row';
import { Select } from '../ui/select';
import { LINK_TYPES, STATUS, STATUSES, TYPES } from '../ui/tokens';

const TYPE_OPTIONS = [{ value: '', label: 'All types' }, ...LINK_TYPES.map((t) => ({ value: t, label: TYPES[t].label }))];
const STATUS_OPTIONS = [{ value: '', label: 'Any status' }, ...STATUSES.map((s) => ({ value: s, label: STATUS[s] })), { value: 'archived', label: 'Archived' }];

export default function Search() {
  const { links: library, folders } = useLibrary();
  const links = visibleLinks(library, useSettings().hideAdult);
  const { top, bottom } = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>({});
  const [recent, setRecent] = useState(() => prefs.get('recentSearches', []));
  const deferred = useDeferredValue(query.trim());
  const searching = !!deferred || Object.values(filters).some(Boolean);
  const results = searching ? searchLinks(links, deferred, filters) : [];
  const words = deferred.split(/\s+/).filter(Boolean).map((w) => w.replace(/^#/, '')).filter(Boolean);

  // Each link once, under its first folder (or the folder being filtered).
  const groups = new Map<string, Link[]>();
  for (const link of results) {
    const home = filters.folderId ?? folders.find((f) => link.folderIds.includes(f.id))?.id ?? '';
    groups.set(home, [...(groups.get(home) ?? []), link]);
  }
  const sections = [...groups].map(([id, data]) => ({ id, title: folders.find((f) => f.id === id)?.name ?? 'No folder', data }));
  const tags = [...new Set(links.flatMap((l) => l.tags))].sort();

  const set = (patch: Filters) => setFilters((f) => ({ ...f, ...patch }));
  const remember = () => {
    const q = query.trim();
    if (!q) return;
    const next = [q, ...recent.filter((r) => r !== q)].slice(0, 5);
    setRecent(next);
    prefs.set('recentSearches', next);
  };

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: top + 8 }}>
      <View className="flex-row items-start gap-3 px-5">
        <Input className="flex-1" autoFocus value={query} onChangeText={setQuery} onSubmitEditing={remember} leftIcon={(p) => <SearchIcon {...p} size={20} color={p.color as string} strokeWidth={1.75} />} placeholder="Search links, notes, tags" accessibilityLabel="Search links, notes, tags" returnKeyType="search" autoCapitalize="none" autoCorrect={false} />
        <Pressable accessibilityRole="button" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} className="h-12 justify-center active:opacity-60">
          <T v="strong">Cancel</T>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" className="mt-2" style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 20 }}>
        <Select label="Type" value={filters.type ?? ''} options={TYPE_OPTIONS} onChange={(v) => set({ type: (v || undefined) as Filters['type'] })} />
        <Select label="Status" value={filters.status ?? ''} options={STATUS_OPTIONS} onChange={(v) => set({ status: (v || undefined) as Filters['status'] })} />
        <Select label="Folder" value={filters.folderId ?? ''} options={[{ value: '', label: 'All folders' }, ...folders.map((f) => ({ value: f.id, label: f.name }))]} onChange={(v) => set({ folderId: v || undefined })} />
        {tags.length ? <Select label="Tag" value={filters.tag ?? ''} options={[{ value: '', label: 'Any tag' }, ...tags.map((t) => ({ value: t, label: `#${t}` }))]} onChange={(v) => set({ tag: v || undefined })} /> : null}
      </ScrollView>

      {searching ? (
        <SectionList
          sections={sections}
          keyExtractor={(l) => l.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingBottom: bottom + 24 }}
          ListEmptyComponent={<EmptyState title="No matches" line="Try fewer words, or clear a filter." />}
          renderSectionHeader={({ section }) => <SectionHeader title={section.title} />}
          renderItem={({ item }) => (
            <LinkRow
              link={item}
              folder={folders.find((f) => item.folderIds.includes(f.id))}
              words={words}
              onPress={() => {
                remember();
                openLink(item);
              }}
              onLongPress={() => openSheet({ type: 'actions', linkId: item.id })}
            />
          )}
        />
      ) : recent.length ? (
        <>
          <SectionHeader title="Recent" />
          <View className="flex-row flex-wrap gap-2 px-5">{recent.map((r) => <Chip key={r} label={r} selected={false} onPress={() => setQuery(r)} />)}</View>
        </>
      ) : null}
    </View>
  );
}
