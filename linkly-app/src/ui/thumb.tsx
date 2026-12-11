import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';
import { domainOf, linkTitle } from '../data/logic';
import type { Folder, Link } from '../data/types';
import { Icon, Skeleton, T } from './base';
import { TILES, TYPES } from './tokens';

/** The preview image, or the folder's pastel with the link type when there isn't one. */
export function Thumb({ link, folder, iconSize = 32, caption = true, className = '', style }: {
  link: Link;
  folder?: Folder;
  iconSize?: number;
  caption?: boolean;
  className?: string;
  style?: object;
}) {
  const image = link.preview?.image;
  const [broken, setBroken] = useState<string | null>(null);
  const tile = TILES[folder?.color ?? 'stone'];

  if (link.previewStatus === 'pending') return <Skeleton className={className} style={style} />;
  return (
    <View className={`overflow-hidden ${tile.fill} ${className}`} style={style}>
      {image && broken !== image ? (
        <>
          <Image source={image} contentFit="cover" transition={150} style={{ width: '100%', height: '100%' }} onError={() => setBroken(image)} accessible={false} />
          {/* Done: 60% less colour. A blend layer, because colour filters don't run on iOS. */}
          {link.status === 'done' ? <View className="absolute inset-0 bg-[#808080]/60" style={{ mixBlendMode: 'saturation' }} /> : null}
        </>
      ) : (
        <View className="flex-1 items-center justify-center gap-1.5 p-2">
          <Icon as={TYPES[link.type].icon} size={iconSize} className={tile.ink} />
          {caption ? <T v="caption" numberOfLines={1} className={tile.ink}>{domainOf(link.url)}</T> : null}
        </View>
      )}
    </View>
  );
}

/** One tile in a folder's fanned stack (design.md 4.1). */
export function MiniTile({ link, folder }: { link: Link; folder?: Folder }) {
  const tile = TILES[folder?.color ?? 'stone'];
  if (link.preview?.image || link.previewStatus === 'pending') {
    return (
      <View className="flex-1 bg-surface">
        <Thumb link={link} folder={folder} caption={false} className="h-[60%]" />
        <T v="caption" numberOfLines={2} className="text-foreground px-2 pt-1.5">{linkTitle(link)}</T>
      </View>
    );
  }
  if (link.note) {
    return (
      <View className="flex-1 bg-tile-butter p-3">
        <T v="caption" numberOfLines={6} className="text-tile-butter-ink">{link.note}</T>
      </View>
    );
  }
  return (
    <View className={`flex-1 gap-1 p-3 ${tile.fill}`}>
      <Icon as={TYPES[link.type].icon} className={tile.ink} />
      <T v="title3" className={`mt-1 ${tile.ink}`}>{TYPES[link.type].label}</T>
      <T v="caption" numberOfLines={1} className={tile.ink}>{domainOf(link.url)}</T>
    </View>
  );
}
