import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { dueForReview, nextReview } from './logic.ts';
import { getLibrary, subscribe } from './store.ts';

// shortcut: plans 8 Sundays ahead, so reminders stop if Linkly isn't opened for 8 weeks; the server job in the SRD removes that limit.
const WEEKS = 8;
const CHANNEL = 'weekly-review';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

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
  if (weeks.some((w) => w.count > 0)) {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Weekly review', importance: Notifications.AndroidImportance.DEFAULT });
    }
    const { granted } = await Notifications.requestPermissionsAsync();
    // Declined: the reminder card on Home still shows.
    if (!granted) return;
  }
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
}

/** Keeps the Sunday notifications in step with the library. Call once the library has loaded. */
export function startReminders() {
  if (Platform.OS === 'web') return () => {};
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
