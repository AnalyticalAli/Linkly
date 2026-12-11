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
import { startIncoming } from '../data/incoming';
import { startReminders } from '../data/reminders';
import { loadLibrary, useLibrary } from '../data/store';
import { SheetHost } from '../sheets/sheet-host';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const { ready } = useLibrary();
  const { bottom } = useSafeAreaInsets();
  const background = useCSSVariable('--color-background') as string;
  const shown = ready && (fontsLoaded || !!fontError);

  useEffect(() => void loadLibrary(), []);

  useEffect(() => {
    if (!shown) return;
    void SplashScreen.hideAsync();
    const stops = [startIncoming(), startReminders()];
    return () => stops.forEach((stop) => stop());
  }, [shown]);

  // A tap on the Sunday notification, including one that launched the app.
  useEffect(() => {
    if (!shown || Platform.OS === 'web') return;
    const follow = (response: Notifications.NotificationResponse | null) => {
      if (response?.notification.request.content.data?.href !== '/review') return;
      Notifications.clearLastNotificationResponse();
      router.navigate('/review');
    };
    follow(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(follow);
    return () => subscription.remove();
  }, [shown]);

  if (!shown) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: background } }} />
      <SheetHost />
      <Toaster position="bottom" bottomInset={bottom + 72} />
    </GestureHandlerRootView>
  );
}
