import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/button';
import { toast } from '../components/toast';
import { DAY, dueForReview, nextReview } from '../data/logic';
import { deleteLink, getLibrary, openLink, updateLink, useLibrary } from '../data/store';
import { EmptyState, Icon, T, Tap, useMargin } from '../ui/base';
import { LinkCard } from '../ui/link-card';

export default function Review() {
  const { links, folders } = useLibrary();
  const { top, bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // Fixed when the review starts, so the count stays put while links are answered.
  const [queue] = useState(() => dueForReview(getLibrary().links, Date.now()).map((l) => l.id));
  const [index, setIndex] = useState(0);
  const [counts, setCounts] = useState({ kept: 0, removed: 0 });
  const link = links.find((l) => l.id === queue[index]);
  const margin = useMargin();
  const home = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const next = () => setIndex(index + 1);
  const nextDate = new Date(nextReview(Date.now())).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  // Deleted from its ⋮ menu during the review.
  if (index < queue.length && !link) next();

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: top + 8 }}>
      <View className="flex-row items-center px-4 pb-3">
        <Tap onPress={home} hitSlop={4} accessibilityLabel="Back" className="h-10 w-10 items-center justify-center rounded-full bg-surface">
          <Icon as={ChevronLeft} size={24} />
        </Tap>
        <View className="flex-1 items-center">
          <T v="title3" accessibilityRole="header">Weekly review</T>
          {link ? <T v="meta" className="text-muted">{`${index + 1} of ${queue.length}`}</T> : null}
        </View>
        <View className="w-10" />
      </View>

      {link ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: margin, paddingTop: 12, paddingBottom: bottom + 24 }}>
          <T v="title1" className="text-foreground mb-5">Still want this?</T>
          <LinkCard key={link.id} link={link} folder={folders.find((f) => link.folderIds.includes(f.id))} width={width - margin * 2} />
          <View className="mt-6 gap-3">
            <Button
              size="lg"
              className="self-stretch"
              onPress={() => {
                openLink(link, { status: 'in_use' });
                next();
              }}
            >
              Open it now
            </Button>
            <View className="flex-row gap-2">
              <Button
                size="lg"
                variant="secondary"
                className="self-auto flex-1 px-2"
                accessibilityHint="Asks again in 30 days"
                onPress={() => {
                  updateLink(link.id, { reviewAfter: Date.now() + 30 * DAY });
                  setCounts((c) => ({ ...c, kept: c.kept + 1 }));
                  next();
                }}
              >
                Keep
              </Button>
              <Button
                size="lg"
                variant="secondary"
                className="self-auto flex-1 px-2"
                accessibilityHint="Asks again next Sunday"
                onPress={() => {
                  updateLink(link.id, { reviewAfter: nextReview(Date.now()) });
                  next();
                }}
              >
                Snooze
              </Button>
              <Button
                size="lg"
                variant="secondary"
                className="self-auto flex-1 px-2"
                accessibilityHint="Moves the link to the archive"
                onPress={() => {
                  updateLink(link.id, { archived: true });
                  setCounts((c) => ({ ...c, removed: c.removed + 1 }));
                  toast('Moved to the archive', { action: { label: 'Delete for good', onPress: () => deleteLink({ ...link, archived: true }) } });
                  next();
                }}
              >
                Remove
              </Button>
            </View>
            <T v="meta" className="text-muted text-center">Keep asks again in 30 days. Snooze asks next Sunday.</T>
          </View>
        </ScrollView>
      ) : (
        <EmptyState
          title={queue.length ? `You kept ${counts.kept} and removed ${counts.removed}` : 'Nothing to review'}
          line={queue.length ? `Next review: ${nextDate}` : 'Links you save and never open show up here after a week.'}
        >
          <Button size="lg" className="self-center" onPress={home}>Done</Button>
        </EmptyState>
      )}
    </View>
  );
}
