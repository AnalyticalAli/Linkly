import ShieldX from 'lucide-react-native/icons/shield-x';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/button';
import { domainOf, linkTitle } from '../../data/logic';
import { openLink, useLibrary } from '../../data/store';
import { Icon, T } from '../../ui/base';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** Shown instead of opening a link flagged as dangerous. Going back is the easy choice; opening takes a second tap. */
export default function DangerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { links } = useLibrary();
  const { top, bottom } = useSafeAreaInsets();
  const link = links.find((l) => l.id === id);
  if (!link) return <Redirect href="/" />;

  return (
    <View className="flex-1 bg-background px-6" style={{ paddingTop: top + 48, paddingBottom: bottom + 16 }}>
      <View className="flex-1 items-center">
        <View className="h-20 w-20 items-center justify-center rounded-full bg-destructive/10">
          <Icon as={ShieldX} size={40} className="text-destructive" />
        </View>
        <T v="title1" accessibilityRole="header" className="mt-6 text-center">Open anyway?</T>
        <T className="text-muted mt-2 text-center">
          {`${linkTitle(link)} (${domainOf(link.url)}) may try to steal passwords, payment details or install harmful software.`}
        </T>
        <View className="mt-6 gap-2 self-stretch rounded-md bg-surface p-4">
          {(link.reasons?.length ? link.reasons : ['This site is flagged as dangerous.']).map((r) => (
            <T key={r} v="callout" className="text-foreground">{`• ${r}`}</T>
          ))}
        </View>
      </View>
      <View className="gap-3">
        <Button size="lg" className="self-stretch" onPress={back}>Go back</Button>
        <Button
          size="lg"
          variant="ghost"
          className="self-stretch"
          onPress={() => {
            back();
            openLink(link, {}, true);
          }}
        >
          Open anyway
        </Button>
      </View>
    </View>
  );
}
