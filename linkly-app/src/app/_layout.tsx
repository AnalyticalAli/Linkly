import '../../global.css';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCSSVariable } from 'uniwind';
import { Toaster } from '../components/toast';
import { startAuth, useAuth } from '../data/auth';
import { startIncoming } from '../data/incoming';
import { startReminders } from '../data/reminders';
import { getLibrary, loadLibrary, openLink, useLibrary } from '../data/store';
import { SheetHost } from '../sheets/sheet-host';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const { ready } = useLibrary();
  const auth = useAuth();
  const { bottom } = useSafeAreaInsets();
  const background = useCSSVariable('--color-background') as string;
  const shown = ready && auth.ready && (fontsLoaded || !!fontError);

  useEffect(() => void loadLibrary(), []);
  useEffect(startAuth, []);

  useEffect(() => {
    if (!shown) return;
    void SplashScreen.hideAsync();
    // Shares and reminders open sheets and screens, which wait until someone is signed in.
    if (!auth.signedIn) return;
    const stops = [startIncoming(), startReminders()];
    return () => stops.forEach((stop) => stop());
  }, [shown, auth.signedIn]);

  // A tap on a notification, including one that launched the app: the weekly review, or one link's reminder.
  useEffect(() => {
    if (!shown || Platform.OS === 'web') return;
    const follow = (response: Notifications.NotificationResponse | null) => {
      const data = response?.notification.request.content.data;
      if (!data) return;
      Notifications.clearLastNotificationResponse();
      if (data.href === '/review') router.navigate('/review');
      const link = getLibrary().links.find((l) => l.id === data.linkId);
      if (link) openLink(link);
    };
    follow(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(follow);
    return () => subscription.remove();
  }, [shown]);

  if (!shown) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="auto" />
      {/* Signed-out users only ever see sign-in; every other screen is listed under the guard. */}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: background } }}>
        <Stack.Protected guard={auth.signedIn}>
          <Stack.Screen name="index" />
          <Stack.Screen name="search" />
          <Stack.Screen name="review" />
          <Stack.Screen name="folder/[id]" />
          <Stack.Screen name="image/[id]" />
          <Stack.Screen name="danger/[id]" />
        </Stack.Protected>
        <Stack.Protected guard={!auth.signedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
      <SheetHost />
      <Toaster position="bottom" bottomInset={bottom + 72} />
    </GestureHandlerRootView>
  );
}
