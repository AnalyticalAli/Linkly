import type { LucideIcon } from 'lucide-react-native';
import { type ReactNode, useEffect } from 'react';
import { Pressable, type PressableProps, Text, type TextProps, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useResolveClassNames } from 'uniwind';
import { useReducedMotionPreference } from '../hooks/use-reduced-motion';
import { SPRING_PRESS } from '../styles/motion';
import ShieldAlert from 'lucide-react-native/icons/shield-alert';
import ShieldX from 'lucide-react-native/icons/shield-x';
import { safetyBadge } from '../data/logic';
import type { Link, Status } from '../data/types';

/** The page margin (design.md 3.8): tighter on narrow phones. */
export const useMargin = () => (useWindowDimensions().width < 390 ? 16 : 20);

/** design.md 3.7 */
const TEXT = {
  display: 'text-display font-bold',
  title1: 'text-title-1 font-bold',
  title2: 'text-title-2 font-semibold',
  title3: 'text-title-3 font-semibold',
  body: 'text-body font-sans',
  strong: 'text-body font-semibold',
  callout: 'text-callout font-medium',
  meta: 'text-meta font-sans',
  caption: 'text-caption font-medium',
  overline: 'text-overline font-semibold uppercase',
} as const;

export function T({ v = 'body', className = '', ...props }: TextProps & { v?: keyof typeof TEXT }) {
  const color = /\btext-(?:foreground|muted|mute-2|ink-2|accent|on-primary|white|destructive|warning|tile-|background)|text-\[#/.test(className) ? '' : 'text-foreground';
  return <Text {...props} className={`${TEXT[v]} ${color} ${className}`} />;
}

/** design: an amber shield with the reason for a warning, a red one for a danger. Nothing for safe or unknown links. */
export function SafetyBadge({ link, overlay = false }: { link: Pick<Link, 'safety' | 'reasons'>; overlay?: boolean }) {
  const badge = safetyBadge(link);
  if (!badge) return null;
  const color = badge.tone === 'danger' ? 'text-destructive' : 'text-warning';
  return (
    <View
      accessible
      accessibilityLabel={`${badge.tone === 'danger' ? 'Dangerous link' : 'Warning'}: ${badge.reason}`}
      className={`flex-row items-center gap-1 ${overlay ? 'max-w-[85%] rounded-full bg-surface/95 py-1 pr-2.5 pl-2' : ''}`}
    >
      <Icon as={badge.tone === 'danger' ? ShieldX : ShieldAlert} size={14} className={color} />
      <T v="caption" numberOfLines={1} className={`shrink ${color}`}>{badge.reason}</T>
    </View>
  );
}

export function Icon({ as: As, size = 20, className = 'text-foreground' }: { as: LucideIcon; size?: number; className?: string }) {
  const { color } = useResolveClassNames(className);
  return <As size={size} color={color as string} strokeWidth={1.75} />;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A pressable surface that sinks a little under the finger. */
export function Tap({ scale = 0.97, style, className, ...props }: Omit<PressableProps, 'style'> & { scale?: number; style?: object; className?: string }) {
  const value = useSharedValue(1);
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: value.value }] }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...props}
      className={className}
      style={[style, pressed]}
      onPressIn={(e) => {
        value.value = withSpring(scale, SPRING_PRESS);
        props.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        value.value = withSpring(1, SPRING_PRESS);
        props.onPressOut?.(e);
      }}
    />
  );
}

/** design.md 4.6 */
export function Chip({ label, count, selected, dot, onPress }: { label: string; count?: number; selected: boolean; dot?: string; onPress: () => void }) {
  return (
    <Tap
      onPress={onPress}
      hitSlop={4}
      accessibilityState={{ selected }}
      className={`h-9 flex-row items-center gap-2 rounded-full px-4 ${selected ? 'bg-primary' : 'bg-surface-2'}`}
    >
      {dot ? <View className={`h-2.5 w-2.5 rounded-full ${dot}`} /> : null}
      <T v="callout" className={selected ? 'text-on-primary font-semibold' : 'text-foreground'}>
        {label}
        {count === undefined ? null : <T v="callout" className={selected ? 'text-on-primary opacity-80' : 'text-muted'}>{`  ${count}`}</T>}
      </T>
    </Tap>
  );
}

/** design.md 4.15 */
export function SectionHeader({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View className="mt-8 mb-3 min-h-5 flex-row items-center justify-between gap-4" style={{ paddingHorizontal: useMargin() }}>
      <T v="overline" accessibilityRole="header" className="text-muted">{title}</T>
      {action ? (
        <Pressable accessibilityRole="button" hitSlop={12} onPress={action.onPress}>
          <T v="callout">{action.label}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

/** design.md 3.5, at any size. */
export function StatusIcon({ status, size = 20 }: { status: Status; size?: number }) {
  const { color: empty } = useResolveClassNames('text-mute-2');
  const { color: accent } = useResolveClassNames('text-accent');
  const { color: done } = useResolveClassNames('text-success');
  const { color: onDone } = useResolveClassNames('text-surface');
  const color = (status === 'to_read' ? empty : status === 'in_use' ? accent : done) as string;
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Circle cx={10} cy={10} r={8.5} stroke={color} strokeWidth={size < 12 ? 3 : 1.75} fill={status === 'done' ? color : 'none'} />
      {status === 'in_use' ? <Path d="M10 4.5a5.5 5.5 0 0 1 0 11z" fill={color} /> : null}
      {status === 'done' ? <Path d="m6.3 10.2 2.5 2.5 4.9-5.2" stroke={onDone as string} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
    </Svg>
  );
}

/** A loading block (design.md 4.18). */
export function Skeleton({ className = '', style }: { className?: string; style?: object }) {
  const reduce = useReducedMotionPreference();
  const value = useSharedValue(1);
  useEffect(() => {
    value.value = reduce ? 1 : withRepeat(withTiming(0.45, { duration: 600 }), -1, true);
  }, [reduce, value]);
  const pulse = useAnimatedStyle(() => ({ opacity: value.value }));
  return <Animated.View className={`bg-surface-3 ${className}`} style={[style, pulse]} />;
}

/** design.md 4.17 */
export function EmptyState({ title, line, children }: { title: string; line: string; children?: ReactNode }) {
  return (
    <View className="items-center px-8 py-12">
      <View className="mb-8 h-28 flex-row items-center justify-center">
        {['-6deg', '0deg', '6deg'].map((rotate, i) => (
          <View
            key={rotate}
            className="h-24 w-20 rounded-sm border-[1.5px] border-dashed border-mute-2 bg-background"
            style={{ transform: [{ rotate }, { translateY: i === 1 ? -8 : 0 }], marginLeft: i ? -16 : 0 }}
          />
        ))}
      </View>
      <T v="title2" className="text-foreground text-center">{title}</T>
      <T className="text-muted mt-2 mb-6 text-center">{line}</T>
      {children}
    </View>
  );
}
