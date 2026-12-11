import * as Clipboard from 'expo-clipboard';
import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing';
import { AppState, Platform } from 'react-native';
import { toast } from '../components/toast';
import { openSheet } from '../sheets/sheet-store';
import { domainOf, extractUrls, normalizeUrl } from './logic.ts';
import { prefs } from './repository.ts';
import { findByUrl } from './store.ts';

/** Links sent to Linkly from another app's share sheet. Reading them clears them. */
function takeShared(): string[] {
  if (Platform.OS === 'web') return [];
  const payloads = getSharedPayloads();
  if (payloads.length === 0) return [];
  clearSharedPayloads();
  return [...new Set(payloads.filter((p) => p.shareType === 'url' || p.shareType === 'text').flatMap((p) => extractUrls(p.value)))];
}

/** The first link on the clipboard. Only ever called with the app in front. */
export async function readClipboardUrl(): Promise<string | null> {
  try {
    // iOS shows a paste prompt on every read, so read only when it says there is a link.
    if (Platform.OS === 'ios' && !(await Clipboard.hasUrlAsync())) return null;
    const text = Platform.OS === 'ios' ? await Clipboard.getUrlAsync() : await Clipboard.getStringAsync();
    return extractUrls(text ?? '')[0] ?? null;
  } catch {
    return null; // Paste was declined.
  }
}

async function offerClipboard() {
  const url = await readClipboardUrl();
  if (!url || findByUrl(url)) return;
  const key = normalizeUrl(url);
  const offered = prefs.get('offeredUrls', []);
  if (offered.includes(key)) return;
  prefs.set('offeredUrls', [key, ...offered].slice(0, 50));
  toast('Save this link?', {
    description: domainOf(url),
    duration: 10_000,
    action: { label: 'Save', onPress: () => openSheet({ type: 'add', urls: [url], source: 'clipboard' }) },
  });
}

/** Checks for shared links, then the clipboard, now and each time the app comes to the front. */
export function startIncoming() {
  const check = () => {
    const shared = takeShared();
    if (shared.length) openSheet({ type: 'add', urls: shared, source: 'share_sheet' });
    // A browser only allows clipboard reads after a tap.
    else if (Platform.OS !== 'web') void offerClipboard();
  };
  check();
  // System prompts (paste, notifications) also flip active/inactive, so wait for a real return.
  let wasAway = false;
  const subscription = AppState.addEventListener('change', (next) => {
    if (next === 'background') wasAway = true;
    if (next !== 'active' || !wasAway) return;
    wasAway = false;
    check();
  });
  return () => subscription.remove();
}
