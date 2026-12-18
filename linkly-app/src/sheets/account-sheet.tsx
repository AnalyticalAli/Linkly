import LogOut from 'lucide-react-native/icons/log-out';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { Alert, Platform, View } from 'react-native';
import { deleteAccount, signOut, useAuth } from '../data/auth';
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

export function AccountSheet() {
  const { session } = useAuth();
  return (
    <View>
      <T v="title3" accessibilityRole="header" className="px-5 pb-1">Account</T>
      {session?.user.email ? <T v="callout" className="px-5 pb-2 text-muted">{session.user.email}</T> : null}
      <Row icon={LogOut} label="Sign out" onPress={() => { closeSheet(); void signOut(); }} />
      <Row icon={Trash2} label="Delete account" destructive onPress={() => { closeSheet(); confirmDelete(); }} />
    </View>
  );
}
