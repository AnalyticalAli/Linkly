import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { BottomSheetHeader } from '../components/bottom-sheet';
import { toast } from '../components/toast';
import { atHour, DAY, linkTitle } from '../data/logic';
import { allowNotifications } from '../data/reminders';
import { updateLink } from '../data/store';
import type { Link } from '../data/types';
import { Chip, T } from '../ui/base';
import { ChipRow, Section } from './parts';
import { closeSheet, useSheetSave } from './sheet-store';

const DAYS = Array.from({ length: 14 }, (_, i) => i);
const HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // 6:00 to 23:00

const time = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
export const reminderText = (at: number) =>
  `${new Date(at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}, ${time(at)}`;

export function RemindSheet({ link }: { link: Link }) {
  const [now, setNow] = useState(Date.now);
  const set = link.remindAt && link.remindAt > now ? link.remindAt : null;
  const [day, setDay] = useState(() => (set ? Math.round((atHour(set, 0, 0) - atHour(now, 0, 0)) / DAY) : 1));
  const [hour, setHour] = useState(() => (set ? new Date(set).getHours() : 9));
  const [error, setError] = useState('');
  const days = DAYS.filter((d) => atHour(now, d, HOURS[HOURS.length - 1]) > now);
  const hours = HOURS.filter((h) => atHour(now, day, h) > now);
  const at = atHour(now, day, hour);

  const pickDay = (d: number) => {
    setDay(d);
    // Today may be past the chosen hour already.
    if (atHour(now, d, hour) <= now) setHour(HOURS.find((h) => atHour(now, d, h) > now)!);
  };

  useSheetSave(async () => {
    if (at <= Date.now()) {
      setNow(Date.now());
      setDay(1);
      return setError('That time has just passed. Pick another one.');
    }
    if (!(await allowNotifications())) return setError("Notifications are off for Linkly. Turn them on in your phone's settings, then save again.");
    updateLink(link.id, { remindAt: at });
    closeSheet();
    toast.success(`Reminder set for ${reminderText(at)}`);
  });

  return (
    <View>
      <BottomSheetHeader title="Set reminder" description={linkTitle(link)} />
      <Section label="Day">
        <ChipRow>
          {days.map((d) => (
            <Chip key={d} label={d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : new Date(atHour(now, d, 12)).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} selected={d === day} onPress={() => pickDay(d)} />
          ))}
        </ChipRow>
      </Section>
      <Section label="Time">
        <ChipRow>{hours.map((h) => <Chip key={h} label={time(atHour(now, day, h))} selected={h === hour} onPress={() => setHour(h)} />)}</ChipRow>
      </Section>
      <View className="gap-1 px-5 pt-5 pb-2" accessibilityLiveRegion="polite">
        <T v="callout">{`You'll be reminded ${reminderText(at)}`}</T>
        {Platform.OS === 'web' ? <T v="meta" className="text-muted">Reminders arrive only in the phone app, not in a browser.</T> : null}
        {error ? <T v="meta" className="text-destructive">{error}</T> : null}
      </View>
      {set ? (
        <Pressable
          accessibilityRole="button"
          className="h-12 items-center justify-center"
          onPress={() => {
            updateLink(link.id, { remindAt: null });
            closeSheet();
            toast('Reminder removed');
          }}
        >
          <T v="strong" className="text-destructive">Remove reminder</T>
        </Pressable>
      ) : null}
    </View>
  );
}
