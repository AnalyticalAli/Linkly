import { router } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { FadeOutUp, ReduceMotion } from 'react-native-reanimated';
import { useLibrary } from '../data/store';
import type { Link } from '../data/types';
import { T } from './base';
import { MiniTile } from './thumb';
import { ELEV_2 } from './tokens';

const SLOTS = [
  { right: 76, top: 16, rotate: '-6deg' },
  { right: 30, top: 8, rotate: '2deg' },
  { right: -18, top: 16, rotate: '7deg' },
];

/** design.md 4.4 */
export function ReminderCard({ links, onDismiss }: { links: Link[]; onDismiss: () => void }) {
  const { folders } = useLibrary();
  // Narrow phones drop the innermost tile, which would cover the title.
  const wide = useWindowDimensions().width >= 375;
  const slots = wide ? SLOTS : SLOTS.slice(1);
  return (
    <Animated.View exiting={FadeOutUp.duration(220).reduceMotion(ReduceMotion.System)} className="min-h-[180px] justify-between overflow-hidden rounded-xl bg-accent p-5">
      {links.slice(0, wide ? 3 : 2).reverse().map((link, i) => (
        <View key={link.id} className={`absolute h-24 w-20 overflow-hidden rounded-sm ${ELEV_2}`} style={{ right: slots[i].right, top: slots[i].top, transform: [{ rotate: slots[i].rotate }] }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <MiniTile link={link} folder={folders.find((f) => link.folderIds.includes(f.id))} />
        </View>
      ))}
      <View className="w-[52%]">
        <T v="overline" className="text-white opacity-80">From last week</T>
        <T v="title2" className="mt-1 text-white">{links.length === 1 ? '1 link is still waiting' : `${links.length} links are still waiting`}</T>
      </View>
      <View className="mt-4 flex-row items-center gap-2">
        {/* Always white on accent, in light and dark. */}
        <Pressable accessibilityRole="button" onPress={() => router.push('/review')} hitSlop={4} className="h-10 justify-center rounded-full bg-white px-[18px] active:opacity-80">
          <T v="strong" className="text-[#111318]">Review</T>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onDismiss} className="h-11 justify-center px-3 active:opacity-70">
          <T v="title3" className="text-white">Not now</T>
        </Pressable>
      </View>
    </Animated.View>
  );
}
