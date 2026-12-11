import Plus from 'lucide-react-native/icons/plus';
import Search from 'lucide-react-native/icons/search';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCSSVariable } from 'uniwind';
import { openSheet } from '../sheets/sheet-store';
import { Icon, T, Tap, useMargin } from './base';
import { Select } from './select';
import { ELEV_1 } from './tokens';

export const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name', label: 'Name' },
];

/** Space the list needs below its last row. */
export const useBottomBarSpace = () => useSafeAreaInsets().bottom + 12 + 48 + 24;

/** design.md 4.10 */
export function BottomBar({ sort, onSort, folderId }: { sort: string; onSort: (sort: string) => void; folderId?: string }) {
  const { bottom } = useSafeAreaInsets();
  const margin = useMargin();
  const [clear, solid] = useCSSVariable(['--color-background-fade', '--color-background']) as string[];
  return (
    <View pointerEvents="box-none" className="absolute inset-x-0 bottom-0">
      <LinearGradient pointerEvents="none" colors={[clear, solid]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 96 + bottom }} />
      <View className="flex-row items-center gap-2" style={{ paddingHorizontal: margin, paddingBottom: bottom + 12 }}>
        <View className={`flex-1 rounded-full ${ELEV_1}`}>
          <Tap
            onPress={() => router.push('/search')}
            accessibilityRole="search"
            accessibilityLabel="Search links, notes, tags"
            className="h-12 flex-row items-center gap-2 rounded-full bg-surface px-4"
          >
            <Icon as={Search} className="text-muted" />
            <T numberOfLines={1} className="text-muted shrink">Search links, notes, tags</T>
          </Tap>
        </View>
        <View className={`rounded-full ${ELEV_1}`}>
          <Select sort label="Sort" value={sort} options={SORTS} onChange={onSort} />
        </View>
        <Tap
          onPress={() => openSheet({ type: 'add', folderId })}
          accessibilityLabel="Add a link"
          className="h-12 w-12 items-center justify-center rounded-full border-[1.75px] border-foreground bg-surface"
        >
          <Icon as={Plus} size={24} />
        </Tap>
      </View>
    </View>
  );
}
