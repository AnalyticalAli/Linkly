import Ellipsis from 'lucide-react-native/icons/ellipsis';
import Plus from 'lucide-react-native/icons/plus';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button } from '../components/button';
import { timeAgo } from '../data/logic';
import type { Folder, Link } from '../data/types';
import { openSheet } from '../sheets/sheet-store';
import { Icon, T, Tap } from './base';
import { MiniTile } from './thumb';
import { ELEV_1, ELEV_2 } from './tokens';

// design.md 4.1, drawn for a 350-wide card and scaled to the real width.
const DESIGN_WIDTH = 350;
const SLOTS = [
  { left: 8, top: 28, rotate: '-6deg' },
  { left: 92, top: 12, rotate: '-2deg' },
  { left: 176, top: 0, rotate: '3deg' },
  { left: 260, top: 16, rotate: '6deg' },
];

/** `links` are the folder's links, newest first. */
export function FolderCard({ folder, links, countLabel }: { folder: Folder; links: Link[]; countLabel: string }) {
  const [width, setWidth] = useState(DESIGN_WIDTH);
  const updated = timeAgo(links[0]?.createdAt ?? folder.createdAt, Date.now());
  // Newest on top, at the right.
  const stack = links.slice(0, 4).reverse();
  const edit = () => openSheet({ type: 'folder', folderId: folder.id });

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Tap
        scale={0.98}
        onPress={() => router.push(`/folder/${folder.id}`)}
        onLongPress={edit}
        accessibilityLabel={`${folder.name} folder, ${countLabel}, updated ${timeAgo(links[0]?.createdAt ?? folder.createdAt, Date.now(), true)}`}
        className={`rounded-lg bg-surface ${ELEV_1}`}
      >
        <View className="min-h-24 pt-5 pr-16 pb-4 pl-5">
          <T v="title2" numberOfLines={1}>{folder.name}</T>
          <T v="meta" className="text-muted mt-0.5">{`${countLabel} · updated ${updated}`}</T>
        </View>
        <View className="h-[132px] overflow-hidden rounded-b-lg" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {stack.map((link, i) => {
            const slot = SLOTS[i];
            return (
              <View
                key={link.id}
                className={`absolute h-[148px] w-32 rounded-sm ${ELEV_2}`}
                style={{ left: (slot.left / DESIGN_WIDTH) * width, top: slot.top, transform: [{ rotate: slot.rotate }] }}
              >
                <View className="flex-1 overflow-hidden rounded-sm border border-border">
                  <MiniTile link={link} folder={folder} />
                </View>
              </View>
            );
          })}
          {stack.length === 0 ? (
            <Pressable onPress={() => openSheet({ type: 'add', folderId: folder.id })} className="absolute top-3 left-5 h-[148px] w-32 items-center gap-1 rounded-sm border-[1.5px] border-dashed border-mute-2 pt-8" style={{ transform: [{ rotate: '-2deg' }] }}>
              <Icon as={Plus} className="text-muted" />
              <T v="caption" className="text-muted">Add a link</T>
            </Pressable>
          ) : null}
        </View>
      </Tap>
      <View className="absolute top-3 right-3">
        <Button size="icon" variant="ghost" icon={(p) => <Ellipsis {...p} color={p.color as string} />} accessibilityLabel={`Edit ${folder.name}`} onPress={edit} />
      </View>
    </View>
  );
}
