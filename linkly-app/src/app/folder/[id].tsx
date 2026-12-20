import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import Ellipsis from 'lucide-react-native/icons/ellipsis';
import LayoutGrid from 'lucide-react-native/icons/layout-grid';
import List from 'lucide-react-native/icons/list';
import type { LucideIcon } from 'lucide-react-native';
import RectangleVertical from 'lucide-react-native/icons/rectangle-vertical';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/button';
import { linkTitle, searchLinks, timeAgo, visibleLinks } from '../../data/logic';
import { useSettings } from '../../data/settings';
import { openLink, useLibrary } from '../../data/store';
import type { Link, LinkType, Status } from '../../data/types';
import { openSheet } from '../../sheets/sheet-store';
import { Chip, EmptyState, Icon, T, Tap, useMargin } from '../../ui/base';
import { BottomBar, useBottomBarSpace } from '../../ui/bottom-bar';
import { LinkCard } from '../../ui/link-card';
import { LinkRow } from '../../ui/link-row';
import { Select } from '../../ui/select';
import { LINK_TYPES, STATUS, STATUSES, TYPES } from '../../ui/tokens';

type ViewMode = 'cards' | 'grid' | 'list';
const VIEWS: { value: ViewMode; label: string; icon: LucideIcon }[] = [
  { value: 'cards', label: 'Cards', icon: RectangleVertical },
  { value: 'grid', label: 'Grid', icon: LayoutGrid },
  { value: 'list', label: 'List', icon: List },
];
const TYPE_OPTIONS = [{ value: '', label: 'All types' }, ...LINK_TYPES.map((t) => ({ value: t, label: TYPES[t].label }))];
const VIEWABLE = { itemVisiblePercentThreshold: 20 };

export default function FolderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { links: library, folders } = useLibrary();
  const links = visibleLinks(library, useSettings().hideAdult);
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const margin = useMargin();
  const bottomSpace = useBottomBarSpace();
  const [status, setStatus] = useState<Status | ''>('');
  const [type, setType] = useState<LinkType | ''>('');
  const [view, setView] = useState<ViewMode>('cards');
  const [sort, setSort] = useState('newest');
  const [expanded, setExpanded] = useState<string | null>(null);
  const onViewable = useRef(({ viewableItems }: { viewableItems: { item: Link }[] }) =>
    setExpanded((open) => (viewableItems.some((v) => v.item.id === open) ? open : null)),
  ).current;

  const folder = folders.find((f) => f.id === id);
  if (!folder) return <Redirect href="/" />;

  const inside = searchLinks(links, '', { folderId: id });
  const shown = searchLinks(inside, '', { status: status || undefined, type: type || undefined });
  if (sort === 'oldest') shown.reverse();
  if (sort === 'name') shown.sort((a, b) => linkTitle(a).localeCompare(linkTitle(b)));
  const columns = view === 'grid' ? 2 : 1;
  const cardWidth = view === 'grid' ? (width - margin * 2 - 12) / 2 : width - margin * 2;

  return (
    <View className="flex-1 bg-background">
      <View className="flex-row items-center px-4 pb-3" style={{ paddingTop: top + 8 }}>
        <Tap onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={4} accessibilityLabel="Back" className="h-10 w-10 items-center justify-center rounded-full bg-surface">
          <Icon as={ChevronLeft} size={24} />
        </Tap>
        <View className="flex-1 items-center px-2">
          <T v="title3" numberOfLines={1} accessibilityRole="header">{folder.name}</T>
          <T v="meta" className="text-muted">{`${inside.length} link${inside.length === 1 ? '' : 's'} · ${timeAgo(inside[0]?.createdAt ?? folder.createdAt, Date.now(), true)}`}</T>
        </View>
        <Tap onPress={() => openSheet({ type: 'folder', folderId: id })} hitSlop={4} accessibilityLabel="Edit folder" className="h-10 w-10 items-center justify-center rounded-full bg-surface">
          <Icon as={Ellipsis} />
        </Tap>
      </View>

      <FlatList
        key={view}
        data={shown}
        extraData={expanded}
        keyExtractor={(l) => l.id}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? { gap: 12, paddingHorizontal: margin } : undefined}
        contentContainerStyle={{ paddingBottom: bottomSpace, gap: view === 'list' ? 4 : 12 }}
        showsVerticalScrollIndicator={false}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={VIEWABLE}
        ListHeaderComponent={
          <View className="pb-1">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: margin, gap: 8 }}>
              <Chip label="All" count={inside.length} selected={!status} onPress={() => setStatus('')} />
              {STATUSES.map((s) => (
                <Chip key={s} label={STATUS[s]} count={inside.filter((l) => l.status === s).length} selected={status === s} onPress={() => setStatus(s)} />
              ))}
            </ScrollView>
            <View className="mt-2 flex-row items-center justify-between" style={{ paddingHorizontal: margin }}>
              <Select label="Type" value={type} options={TYPE_OPTIONS} onChange={(v) => setType(v as LinkType | '')} />
              <View className="flex-row" accessibilityRole="radiogroup">
                {VIEWS.map((v) => (
                  <Tap key={v.value} onPress={() => setView(v.value)} hitSlop={2} accessibilityRole="radio" accessibilityLabel={v.label} accessibilityState={{ checked: view === v.value }} className={`h-10 w-10 items-center justify-center rounded-full ${view === v.value ? 'bg-surface' : ''}`}>
                    <Icon as={v.icon} className={view === v.value ? 'text-foreground' : 'text-muted'} />
                  </Tap>
                ))}
              </View>
            </View>
          </View>
        }
        ListEmptyComponent={
          inside.length ? (
            <T className="text-muted py-12 text-center">No links match these filters.</T>
          ) : (
            <EmptyState title="No links here yet" line="Save one from any app with the share button.">
              <Button size="lg" className="self-center" onPress={() => openSheet({ type: 'add', folderId: id })}>Add a link</Button>
            </EmptyState>
          )
        }
        renderItem={({ item }) =>
          view === 'list' ? (
            <View className="rounded-md bg-surface" style={{ marginHorizontal: margin }}>
              <View className="-ml-2">
                <LinkRow link={item} folder={folder} onPress={() => openLink(item)} onLongPress={() => openSheet({ type: 'actions', linkId: item.id })} />
              </View>
            </View>
          ) : (
            <View style={{ marginHorizontal: columns > 1 ? 0 : margin }}>
              <LinkCard link={item} folder={folder} width={cardWidth} grid={view === 'grid'} expanded={expanded === item.id} onExpandedChange={(open) => setExpanded(open ? item.id : null)} />
            </View>
          )
        }
      />
      <BottomBar sort={sort} onSort={setSort} folderId={id} />
    </View>
  );
}
