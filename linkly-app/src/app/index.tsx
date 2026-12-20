import Bell from 'lucide-react-native/icons/bell';
import LinkIcon from 'lucide-react-native/icons/link';
import UserRound from 'lucide-react-native/icons/user-round';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/button';
import { useAuth } from '../data/auth';
import { dueForReview, nextReview, visibleLinks } from '../data/logic';
import { prefs } from '../data/repository';
import { useSettings } from '../data/settings';
import { useLibrary } from '../data/store';
import type { Folder, Link } from '../data/types';
import { openSheet } from '../sheets/sheet-store';
import { Chip, EmptyState, Icon, SectionHeader, T, Tap, useMargin } from '../ui/base';
import { BottomBar, useBottomBarSpace } from '../ui/bottom-bar';
import { FolderCard } from '../ui/folder-card';
import { LinkCard } from '../ui/link-card';
import { ReminderCard } from '../ui/reminder-card';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'to_read', label: 'To read' },
  { value: 'done', label: 'Done' },
] as const;
const CARD_WIDTH = 280;

const greeting = (hour: number) => (hour < 12 ? 'Good morning,' : hour < 18 ? 'Good afternoon,' : 'Good evening,');
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function Home() {
  const { links: library, folders } = useLibrary();
  const all = visibleLinks(library, useSettings().hideAdult);
  const auth = useAuth();
  const { top } = useSafeAreaInsets();
  const margin = useMargin();
  const bottomSpace = useBottomBarSpace();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['value']>('all');
  const [sort, setSort] = useState('newest');
  const [hiddenUntil, setHiddenUntil] = useState(() => prefs.get('reminderHiddenUntil', 0));
  const [expanded, setExpanded] = useState<string | null>(null);
  const [now] = useState(Date.now);

  const links = all.filter((l) => !l.archived);
  const shown = filter === 'all' ? links : links.filter((l) => l.status === filter);
  const toRead = links.filter((l) => l.status === 'to_read').length;
  const due = dueForReview(all, Date.now());
  const inFolder = (f: Folder) => shown.filter((l) => l.folderIds.includes(f.id));
  const latest = (f: Folder) => inFolder(f)[0]?.createdAt ?? f.createdAt;
  const cards = folders
    .filter((f) => filter === 'all' || inFolder(f).length > 0)
    .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'oldest' ? latest(a) - latest(b) : latest(b) - latest(a)));

  const onViewable = useRef(({ viewableItems }: { viewableItems: { item: Link }[] }) =>
    setExpanded((id) => (viewableItems.some((v) => v.item.id === id) ? id : null)),
  ).current;

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerStyle={{ paddingTop: top + 12, paddingBottom: bottomSpace }} showsVerticalScrollIndicator={false}>
        <View className="flex-row items-center justify-between" style={{ paddingHorizontal: margin }}>
          <View className="h-9 w-9 items-center justify-center rounded-sm bg-accent" accessible accessibilityRole="image" accessibilityLabel="Linkly">
            <Icon as={LinkIcon} className="text-white" />
          </View>
          <View className="flex-row gap-2">
            <Tap onPress={() => openSheet({ type: 'account' })} hitSlop={4} accessibilityLabel={auth.enabled ? 'Account and settings' : 'Settings'} className="h-10 w-10 items-center justify-center rounded-full bg-surface">
              <Icon as={UserRound} />
            </Tap>
            <Tap onPress={() => router.push('/review')} hitSlop={4} accessibilityLabel={due.length ? `Weekly review, ${plural(due.length, 'link')} waiting` : 'Weekly review'} className="h-10 w-10 items-center justify-center rounded-full bg-surface">
              <Icon as={Bell} />
              {due.length ? <View className="absolute top-2 right-2.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-accent" /> : null}
            </Tap>
          </View>
        </View>

        <View className="mt-6 mb-5" style={{ paddingHorizontal: margin }} accessible accessibilityRole="header">
          <T v="display" className="text-muted">{greeting(new Date(now).getHours())}</T>
          <T v="display">{links.length === 0 ? 'save a link' : toRead ? `${toRead} to read` : 'all caught up'}</T>
        </View>

        {due.length && now >= hiddenUntil ? (
          <View className="mb-5" style={{ paddingHorizontal: margin }}>
            <ReminderCard
              links={due}
              onDismiss={() => {
                const until = nextReview(now);
                prefs.set('reminderHiddenUntil', until);
                setHiddenUntil(until);
              }}
            />
          </View>
        ) : null}

        {all.length === 0 && folders.length === 0 ? (
          <EmptyState title="No links here yet" line="Save one from any app with the share button.">
            <Button size="lg" className="self-center" onPress={() => openSheet({ type: 'add' })}>Add a link</Button>
          </EmptyState>
        ) : (
          <>
            <View className="flex-row gap-2" style={{ paddingHorizontal: margin }}>
              {FILTERS.map((f) => (
                <Chip
                  key={f.value}
                  label={f.label}
                  count={f.value === 'all' ? links.length : links.filter((l) => l.status === f.value).length}
                  selected={filter === f.value}
                  onPress={() => setFilter(f.value)}
                />
              ))}
            </View>

            <SectionHeader title="Recently saved" />
            {shown.length ? (
              <FlatList
                horizontal
                data={shown.slice(0, 10)}
                extraData={expanded}
                keyExtractor={(l) => l.id}
                showsHorizontalScrollIndicator={false}
                snapToInterval={CARD_WIDTH + 12}
                decelerationRate="fast"
                // Room for the cards' soft shadow, which the list would clip.
                contentContainerStyle={{ paddingHorizontal: margin, paddingBottom: 24, gap: 12 }}
                style={{ marginBottom: -24 }}
                onViewableItemsChanged={onViewable}
                viewabilityConfig={VIEWABLE}
                renderItem={({ item }) => (
                  <LinkCard
                    link={item}
                    folder={folders.find((f) => item.folderIds.includes(f.id))}
                    width={CARD_WIDTH}
                    reserveTitle
                    expanded={expanded === item.id}
                    onExpandedChange={(open) => setExpanded(open ? item.id : null)}
                  />
                )}
              />
            ) : (
              <T className="text-muted px-5">{filter === 'done' ? 'Links you mark as done show up here.' : 'Nothing left to read.'}</T>
            )}

            <SectionHeader title="Folders" action={{ label: 'New folder', onPress: () => openSheet({ type: 'folder' }) }} />
            <View className="gap-4" style={{ paddingHorizontal: margin }}>
              {cards.map((f) => {
                const inside = inFolder(f);
                const count = filter === 'all' ? plural(inside.length, 'link') : `${inside.length} ${filter === 'done' ? 'done' : 'to read'}`;
                return <FolderCard key={f.id} folder={f} links={inside} countLabel={count} />;
              })}
              {cards.length === 0 ? <T className="text-muted">{folders.length ? 'No folders match this filter.' : 'Group links by course or project.'}</T> : null}
            </View>
          </>
        )}
      </ScrollView>
      <BottomBar sort={sort} onSort={setSort} />
    </View>
  );
}

const VIEWABLE = { itemVisiblePercentThreshold: 40 };
