import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { dueForReview, linkTitle, nextReview, pendingReminders } from './logic.ts';
import { getLibrary, subscribe } from './store.ts';
import { supabase } from './supabase.ts';

// shortcut: plans 8 Sundays ahead, so reminders stop if Linkly isn't opened for 8 weeks. The server sends both kinds
// by push without limits (linkly-api push migration), but only for links in its links table; once links sync there, delete the local planning.
const WEEKS = 8;
const CHANNEL = 'weekly-review';
const LINK_CHANNEL = 'link-reminders';
const LINK_ID = 'link-';
// shortcut: iOS holds 64 planned notifications, so the soonest 56 reminders are planned (8 are for Sundays); the rest follow each time Linkly opens.
const MAX_LINKS = 56;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Asks once; after that the system answers by itself. Android asks only when a channel exists. */
export async function allowNotifications(): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Weekly review', importance: Notifications.AndroidImportance.DEFAULT });
    await Notifications.setNotificationChannelAsync(LINK_CHANNEL, { name: 'Link reminders', importance: Notifications.AndroidImportance.HIGH });
  }
  const granted = (await Notifications.requestPermissionsAsync()).granted;
  if (granted) void registerPush().catch((error) => console.warn('Push:', error));
  return granted;
}

let pushToken: string | null = null;

/** Gives the server this phone's Expo push token, for danger alerts and server reminders. Needs permission already. */
async function registerPush() {
  if (!supabase || Platform.OS === 'web' || pushToken) return;
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas?.projectId });
  const { error } = await supabase.rpc('register_push_token', { p_token: token, p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  if (error) throw error;
  pushToken = token;
}

/** Before signing out, so this phone stops getting that account's notifications. */
export async function forgetPushToken() {
  if (!supabase || !pushToken) return;
  const { error } = await supabase.from('push_tokens').delete().eq('token', pushToken);
  if (error) console.warn('Push:', error);
  pushToken = null;
}

/**
 * A repeating notification can't know its count or skip an empty week, so each
 * coming Sunday gets its own, worked out from what will be unopened by then.
 */
async function schedule() {
  const now = Date.now();
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const at = nextReview(now, i);
    return { id: `review-${i}`, at, count: dueForReview(getLibrary().links, at).length };
  });
  const reminders = pendingReminders(getLibrary().links, now).slice(0, MAX_LINKS);
  // Declined: the reminder card on Home still shows.
  if ((reminders.length || weeks.some((w) => w.count > 0)) && !(await allowNotifications())) return;
  for (const { id, at, count } of weeks) {
    await Notifications.cancelScheduledNotificationAsync(id);
    if (count === 0) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: {
        title: 'Still want these?',
        body: count === 1 ? "1 link you saved is still unopened. Keep, snooze or remove it." : `${count} links you saved are still unopened. Keep, snooze or remove them.`,
        data: { href: '/review' },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
    });
  }
  // Moved, removed, archived or deleted since last time.
  const wanted = new Set(reminders.map((l) => LINK_ID + l.id));
  for (const { identifier } of await Notifications.getAllScheduledNotificationsAsync()) {
    if (identifier.startsWith(LINK_ID) && !wanted.has(identifier)) await Notifications.cancelScheduledNotificationAsync(identifier);
  }
  // The same identifier replaces the one already planned.
  for (const link of reminders) {
    await Notifications.scheduleNotificationAsync({
      identifier: LINK_ID + link.id,
      content: { title: linkTitle(link), body: link.note || 'You asked to be reminded about this link.', data: { linkId: link.id } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: link.remindAt!, channelId: LINK_CHANNEL },
    });
  }
}

/** Keeps the Sunday and per-link notifications in step with the library. Call once the library has loaded. */
export function startReminders() {
  if (Platform.OS === 'web') return () => {};
  void registerPush().catch((error) => console.warn('Push:', error));
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = Promise.resolve();
  let links: unknown;
  const queue = () => {
    if (getLibrary().links === links) return;
    links = getLibrary().links;
    clearTimeout(timer);
    timer = setTimeout(() => {
      running = running.then(schedule).catch((error) => console.warn('Reminders:', error));
    }, 1000);
  };
  queue();
  const stop = subscribe(queue);
  return () => {
    clearTimeout(timer);
    stop();
  };
}
