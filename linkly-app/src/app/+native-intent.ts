/** The iOS share extension opens linkly://expo-sharing, which isn't a screen: incoming.ts picks the link up on Home. */
export function redirectSystemPath({ path }: { path: string }) {
  return path.includes('expo-sharing') ? '/' : path;
}
