import LogOut from 'lucide-react-native/icons/log-out';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { Alert, Platform, Switch, View } from 'react-native';
import { useCSSVariable } from 'uniwind';
import { deleteAccount, signOut, useAuth } from '../data/auth';
import { type Settings, setSetting, useSettings } from '../data/settings';
import { T } from '../ui/base';
import { Row } from './actions-sheet';
import { closeSheet } from './sheet-store';

const MESSAGE = "This permanently deletes your Linkly account and everything stored with it. You can't undo this. Links saved on this phone stay here.";

/** react-native-web's Alert does nothing, so the browser's own dialog there. */
function confirmDelete() {
  if (Platform.OS === 'web') {
    if (window.confirm(MESSAGE)) void deleteAccount();
    return;
  }
  Alert.alert('Delete your account?', MESSAGE, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete account', style: 'destructive', onPress: () => void deleteAccount() },
  ]);
}

function Toggle({ setting, label, line }: { setting: keyof Settings; label: string; line: string }) {
  const value = useSettings()[setting];
  const accent = useCSSVariable('--color-accent') as string;
  return (
    <View className="min-h-16 flex-row items-center gap-3 px-5 py-2">
      <View className="flex-1">
        <T v="callout">{label}</T>
        <T v="meta" className="text-muted">{line}</T>
      </View>
      <Switch value={value} onValueChange={(on) => setSetting(setting, on)} trackColor={{ true: accent }} accessibilityLabel={label} accessibilityHint={line} />
    </View>
  );
}

/** Settings for everyone, and the account rows when Linkly has a server to sign in to. */
export function AccountSheet() {
  const { enabled, session } = useAuth();
  return (
    <View>
      <T v="title3" accessibilityRole="header" className="px-5 pb-1">{enabled ? 'Account' : 'Settings'}</T>
      {session?.user.email ? <T v="callout" className="px-5 pb-2 text-muted">{session.user.email}</T> : null}
      <Toggle setting="hideAdult" label="Hide adult links" line="Keeps them out of Home, search and folders. When off, their pictures are blurred." />
      <Toggle setting="scanLinks" label="Check links for safety" line="Sends each new link's address to Google and Cloudflare." />
      {enabled ? (
        <>
          <Row icon={LogOut} label="Sign out" onPress={() => { closeSheet(); void signOut(); }} />
          <Row icon={Trash2} label="Delete account" destructive onPress={() => { closeSheet(); confirmDelete(); }} />
        </>
      ) : null}
    </View>
  );
}
