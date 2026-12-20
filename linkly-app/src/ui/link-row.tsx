import { View } from 'react-native';
import { domainOf, linkTitle, timeAgo } from '../data/logic';
import { updateLink } from '../data/store';
import type { Folder, Link } from '../data/types';
import { SafetyBadge, StatusIcon, T, Tap } from './base';
import { Thumb } from './thumb';
import { nextStatus, STATUS } from './tokens';

function Highlight({ text, words }: { text: string; words: string[] }) {
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!escaped.length) return text;
  // With a capture group, split() puts the matches at the odd places.
  return text.split(new RegExp(`(${escaped.join('|')})`, 'gi')).map((part, i) =>
    i % 2 ? <T key={i} v="callout" className="bg-accent-soft text-foreground">{part}</T> : part,
  );
}

/** design.md 4.3 */
export function LinkRow({ link, folder, words = [], showStatus = true, onPress, onLongPress }: {
  link: Link;
  folder?: Folder;
  words?: string[];
  showStatus?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
}) {
  const title = linkTitle(link);
  return (
    <View className="min-h-[72px] flex-row items-center pr-3 pl-5">
      <Tap
        scale={0.98}
        disabled={!onPress}
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityLabel={`${title}, ${domainOf(link.url)}, ${STATUS[link.status].toLowerCase()}`}
        className="flex-1 flex-row items-center gap-3 py-3"
      >
        <Thumb link={link} folder={folder} iconSize={20} caption={false} className="h-12 w-12 rounded-md" />
        <View className="flex-1">
          <T v="callout" numberOfLines={1}><Highlight text={title} words={words} /></T>
          <T v="meta" numberOfLines={1} className="text-muted">{`${domainOf(link.url)} · ${timeAgo(link.createdAt, Date.now())}`}</T>
          <SafetyBadge link={link} />
        </View>
      </Tap>
      {showStatus ? (
        <Tap
          onPress={() => updateLink(link.id, { status: nextStatus(link.status) })}
          accessibilityLabel={`Status: ${STATUS[link.status]}`}
          accessibilityHint={`Changes to ${STATUS[nextStatus(link.status)]}`}
          className="h-11 w-11 items-center justify-center"
        >
          <StatusIcon status={link.status} />
        </Tap>
      ) : null}
    </View>
  );
}
