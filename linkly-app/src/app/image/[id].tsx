import { Image } from 'expo-image';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import X from 'lucide-react-native/icons/x';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { linkTitle } from '../../data/logic';
import { useLibrary } from '../../data/store';
import { Icon, T, Tap } from '../../ui/base';

/** A link's picture, whole and full screen. Always on black, in light and dark. */
export default function ImageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { links } = useLibrary();
  const { top, bottom } = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);
  const link = links.find((l) => l.id === id);
  if (!link?.preview?.image) return <Redirect href="/" />;

  return (
    <View className="flex-1 bg-black" style={{ paddingTop: top + 8, paddingBottom: bottom + 16 }}>
      <StatusBar style="light" />
      <View className="flex-row items-center gap-3 px-4 pb-3">
        <Tap onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={4} accessibilityLabel="Close image" className="h-10 w-10 items-center justify-center rounded-full bg-white/15">
          <Icon as={X} className="text-white" />
        </Tap>
        <T v="title3" numberOfLines={1} className="flex-1 text-white">{linkTitle(link)}</T>
      </View>
      {failed ? (
        <View className="flex-1 items-center justify-center"><T className="text-white">Couldn't load this image.</T></View>
      ) : (
        <Image source={link.preview.image} contentFit="contain" transition={150} style={{ flex: 1 }} onError={() => setFailed(true)} accessibilityLabel={linkTitle(link)} />
      )}
    </View>
  );
}
