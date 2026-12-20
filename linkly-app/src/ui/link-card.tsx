import EllipsisVertical from 'lucide-react-native/icons/ellipsis-vertical';
import Maximize2 from 'lucide-react-native/icons/maximize-2';
import RotateCw from 'lucide-react-native/icons/rotate-cw';
import StickyNote from 'lucide-react-native/icons/sticky-note';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Extrapolation, interpolate, ReduceMotion, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useResolveClassNames } from 'uniwind';
import { useExpandableState, useProgress } from '../components/expandable-control/expandable-control';
import { blurImage, domainOf, linkTitle, timeAgo } from '../data/logic';
import { loadPreview, openLink, updateLink } from '../data/store';
import type { Folder, Link } from '../data/types';
import { useReducedMotionPreference } from '../hooks/use-reduced-motion';
import { openSheet } from '../sheets/sheet-store';
import { Icon, SafetyBadge, Skeleton, StatusIcon, T, Tap } from './base';
import { Thumb } from './thumb';
import { ELEV_1, nextStatus, STATUS, TYPES } from './tokens';

// design.md 4.2
const INSET = 8;
const OVERLAP = 16; // panel over thumbnail
const TAB_RISE = 20;
const FILLET = 12;
const PEEK = 56; // thumbnail left showing when expanded
const SPRING = { stiffness: 380, damping: 32, mass: 0.8, reduceMotion: ReduceMotion.System };
const DESCRIPTION_LINE = 20;
const TAGS_HEIGHT = 36;
const DIVIDER_HEIGHT = 25;

/** The panel's top edge with the raised menu tab, as one path so the curves have no seams. */
function PanelTop({ width }: { width: number }) {
  const { backgroundColor } = useResolveClassNames('bg-surface');
  const top = FILLET + TAB_RISE;
  const d = [
    `M0 ${top + 20}V${top - 18}A18 18 0 0 0 18 ${top}`,
    `H${width - 64}A12 12 0 0 0 ${width - 52} ${top - 12}`,
    `A8 8 0 0 1 ${width - 44} ${FILLET}H${width - 12}`,
    `A12 12 0 0 0 ${width} 0V${top + 20}Z`,
  ].join('');
  return (
    <Svg width={width} height={top + 20} style={{ position: 'absolute', top: -top, left: 0 }} pointerEvents="none">
      <Path d={d} fill={backgroundColor as string} />
    </Svg>
  );
}

function IconStack({ link }: { link: Link }) {
  const favicon = link.preview?.favicon;
  const [broken, setBroken] = useState(false);
  return (
    <View className="flex-row-reverse" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View className={`h-7 w-7 items-center justify-center rounded-full ${TYPES[link.type].fill}`}>
        <Icon as={TYPES[link.type].icon} size={14} className="text-white" />
      </View>
      {favicon && !broken ? (
        <View className="-mr-2 h-7 w-7 items-center justify-center overflow-hidden rounded-full border-2 border-surface bg-white" style={{ zIndex: 1 }}>
          <Image source={favicon} style={{ width: 16, height: 16 }} onError={() => setBroken(true)} accessible={false} />
        </View>
      ) : null}
    </View>
  );
}

/** Up to 3 tags that fit on one line, with room for the "+2" chip. Widths are estimates: 8 a letter, 30 for padding and gap. */
function fittingTags(tags: string[], width: number) {
  let left = width - 46;
  return tags.slice(0, 3).filter((tag, i) => (left -= (tag.length + 1) * 8 + 30) >= 0 || i === 0);
}

const Divider = () => <View className="my-3 h-px bg-border" />;

export function LinkCard({ link, folder, width, grid = false, reserveTitle = false, expanded, onExpandedChange }: {
  link: Link;
  folder?: Folder;
  width: number;
  /** The 2-column size: less text, and a tap opens the actions sheet instead of expanding. */
  grid?: boolean;
  /** Keeps room for two title lines so cards side by side line up. */
  reserveTitle?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const reduce = useReducedMotionPreference();
  const [open, setOpen] = useExpandableState({ expanded, onExpandedChange });
  const progress = useProgress(open && !grid, reduce, SPRING);

  const inner = width - INSET * 2;
  const thumbHeight = Math.round(width * (grid ? 0.5 : 0.55));
  const title = linkTitle(link);
  const domain = domainOf(link.url);
  const pending = link.previewStatus === 'pending';
  const failed = link.previewStatus === 'failed' || link.previewStatus === 'partial';
  const text = link.note || link.preview?.description;
  const tags = fittingTags(link.tags, inner - 24);
  const actions = (details = false) => openSheet({ type: 'actions', linkId: link.id, expanded: details });

  // The panel may rise until only PEEK of the thumbnail shows, so the description gives up lines first.
  const room = thumbHeight - OVERLAP - PEEK;
  const chrome = DIVIDER_HEIGHT + (tags.length ? TAGS_HEIGHT : 0);
  const lines = text ? Math.max(1, Math.min(3, Math.floor((room - chrome) / DESCRIPTION_LINE))) : 0;
  const [textHeight, setTextHeight] = useState(0);
  const rise = Math.min(room, chrome + (text ? textHeight || lines * DESCRIPTION_LINE : failed ? DESCRIPTION_LINE : 0));
  const canExpand = !grid && !pending && (!!text || tags.length > 0 || failed);

  // What the details gain in height the overlap takes back, so the card never changes size.
  const panelStyle = useAnimatedStyle(() => ({ marginTop: -OVERLAP - rise * progress.value }), [rise]);
  const detailsStyle = useAnimatedStyle(() => ({
    height: Math.max(0, rise * progress.value),
    opacity: interpolate(progress.value, [0.4, 1], [0, 1], Extrapolation.CLAMP),
  }), [rise]);

  return (
    <View
      className={`rounded-lg bg-surface ${ELEV_1} ${link.archived ? 'opacity-60' : ''}`}
      style={{ width, padding: INSET }}
    >
      <Tap
        scale={0.98}
        onPress={() => openLink(link)}
        onLongPress={() => actions()}
        accessibilityRole="link"
        accessibilityLabel={`${title}, ${domain}, ${TYPES[link.type].label.toLowerCase()}, ${STATUS[link.status].toLowerCase()}, saved ${timeAgo(link.createdAt, Date.now(), true)}`}
        accessibilityHint={link.safety === 'danger' ? 'Asks before opening this dangerous link' : 'Opens the link'}
      >
        <Thumb link={link} folder={folder} iconSize={grid ? 24 : 32} caption={!grid} className="rounded-thumb" style={{ height: thumbHeight }} />
      </Tap>
      <View className="absolute top-4 left-4 right-14" pointerEvents="none"><SafetyBadge link={link} overlay /></View>
      {link.preview?.type === 'image' && link.preview.image && !blurImage(link) ? (
        <Pressable
          onPress={() => router.push(`/image/${link.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`View image, ${title}`}
          hitSlop={6}
          className="absolute top-4 right-4 h-9 w-9 items-center justify-center rounded-full bg-black/55 active:bg-black/75"
        >
          <Icon as={Maximize2} size={16} className="text-white" />
        </Pressable>
      ) : null}

      <Animated.View className="bg-transparent" style={panelStyle}>
        <PanelTop width={inner} />
        <View className={`rounded-b-thumb bg-surface pb-1 ${grid ? 'px-1.5' : 'px-3'}`} style={{ marginTop: 18 }}>
          <Pressable
            onPress={() => (grid ? actions(true) : canExpand && setOpen(!open))}
            onLongPress={() => actions()}
            accessibilityRole="button"
            accessibilityLabel={grid ? `Details for ${title}` : open ? `Hide details for ${title}` : `Show details for ${title}`}
            accessibilityState={grid ? undefined : { expanded: open, disabled: !canExpand }}
            style={{ marginTop: -2 }}
          >
            <View className="flex-row items-center">
              <T v="meta" className="text-muted">{grid ? timeAgo(link.createdAt, Date.now()) : `Saved ${timeAgo(link.createdAt, Date.now(), true)}`}</T>
              {grid ? null : (
                <>
                  <View className="mx-1.5 h-[3px] w-[3px] rounded-full bg-mute-2" />
                  <T v="meta" numberOfLines={1} className="text-muted shrink">{domain}</T>
                </>
              )}
            </View>
            <View className={`mt-1 ${reserveTitle || grid ? (grid ? 'min-h-10' : 'min-h-11') : ''}`}>
              {pending ? (
                <View className="gap-2 py-1">
                  <Skeleton className="h-3.5 w-4/5 rounded-xs" />
                  <Skeleton className="h-3.5 w-1/2 rounded-xs" />
                </View>
              ) : (
                <T v={grid ? 'callout' : 'title3'} numberOfLines={2} className={grid ? 'text-foreground font-semibold' : ''}>{title}</T>
              )}
            </View>
            <Divider />
          </Pressable>

          <Animated.View className="overflow-hidden" style={detailsStyle} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
            {text ? (
              <View className="flex-row gap-1.5" onLayout={(e) => setTextHeight(Math.ceil(e.nativeEvent.layout.height))}>
                {link.note ? <View className="pt-0.5"><Icon as={StickyNote} size={16} className="text-muted" /></View> : null}
                <T v="callout" numberOfLines={lines} className="text-muted shrink font-sans">{text}</T>
              </View>
            ) : failed ? (
              <Pressable accessibilityRole="button" hitSlop={12} disabled={!open} onPress={() => void loadPreview(link.id)} className="flex-row items-center gap-1.5">
                <Icon as={RotateCw} size={16} />
                <T v="callout">Retry preview</T>
              </Pressable>
            ) : null}
            {tags.length ? (
              <View className="mt-2 flex-row gap-1.5">
                {tags.map((tag) => <Tag key={tag} label={`#${tag}`} />)}
                {link.tags.length > tags.length ? <Tag label={`+${link.tags.length - tags.length}`} /> : null}
              </View>
            ) : null}
            <Divider />
          </Animated.View>

          <View className="min-h-7 flex-row items-center justify-between">
            <Pressable
              onPress={() => updateLink(link.id, { status: nextStatus(link.status) })}
              hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}
              accessibilityRole="button"
              accessibilityLabel={`Status: ${STATUS[link.status]}`}
              accessibilityHint={`Changes to ${STATUS[nextStatus(link.status)]}`}
              className="min-h-6 min-w-6 flex-row items-center gap-1.5"
            >
              <StatusIcon status={link.status} size={link.status === 'done' ? 14 : 10} />
              {grid ? null : (
                <T v="caption" className="text-ink-2">
                  {STATUS[link.status]}
                  <T v="caption" className="text-muted">{` · ${TYPES[link.type].label}`}</T>
                </T>
              )}
            </Pressable>
            <IconStack link={link} />
          </View>
        </View>

        <Pressable
          onPress={() => actions()}
          accessibilityRole="button"
          accessibilityLabel="More actions"
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
          className="absolute right-2 h-7 w-9 items-center justify-center rounded-full bg-surface-2 active:bg-surface-3"
          style={{ top: 4 - TAB_RISE }}
        >
          <Icon as={EllipsisVertical} size={16} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

export function Tag({ label }: { label: string }) {
  return (
    <View className="h-7 shrink justify-center rounded-full border border-border bg-surface px-3">
      <T v="caption" numberOfLines={1} className="text-ink-2">{label}</T>
    </View>
  );
}
