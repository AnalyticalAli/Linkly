import { useSyncExternalStore } from 'react';
import { prefs } from './repository.ts';

export type Settings = {
  /** Keeps adult links out of Home, search and folders. On by default. */
  hideAdult: boolean;
  /** Sends new links to Google Web Risk and Cloudflare for a safety verdict. On by default. */
  scanLinks: boolean;
};

let state: Settings = { hideAdult: prefs.get('hideAdult', true), scanLinks: prefs.get('scanLinks', true) };
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const getSettings = () => state;
export const useSettings = () => useSyncExternalStore(subscribe, getSettings, getSettings);

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  state = { ...state, [key]: value };
  prefs.set(key, value);
  for (const listener of listeners) listener();
}
