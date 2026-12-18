import Code from 'lucide-react-native/icons/code';
import FileText from 'lucide-react-native/icons/file-text';
import Globe from 'lucide-react-native/icons/globe';
import type { LucideIcon } from 'lucide-react-native';
import Newspaper from 'lucide-react-native/icons/newspaper';
import Palette from 'lucide-react-native/icons/palette';
import Play from 'lucide-react-native/icons/play';
import type { LinkType, Status, TileColor } from '../data/types';

// Class names are spelled out so Tailwind can find them.
export const TILES: Record<TileColor, { name: string; fill: string; ink: string }> = {
  peach: { name: 'Orange', fill: 'bg-tile-peach', ink: 'text-tile-peach-ink' },
  butter: { name: 'Yellow', fill: 'bg-tile-butter', ink: 'text-tile-butter-ink' },
  mint: { name: 'Lime', fill: 'bg-tile-mint', ink: 'text-tile-mint-ink' },
  sky: { name: 'Blue', fill: 'bg-tile-sky', ink: 'text-tile-sky-ink' },
  lilac: { name: 'Purple', fill: 'bg-tile-lilac', ink: 'text-tile-lilac-ink' },
  rose: { name: 'Rose', fill: 'bg-tile-rose', ink: 'text-tile-rose-ink' },
  stone: { name: 'Grey', fill: 'bg-tile-stone', ink: 'text-tile-stone-ink' },
};
export const TILE_COLORS = Object.keys(TILES) as TileColor[];

export const TYPES: Record<LinkType, { label: string; fill: string; icon: LucideIcon }> = {
  repo: { label: 'Repo', fill: 'bg-type-repo', icon: Code },
  video: { label: 'Video', fill: 'bg-type-video', icon: Play },
  design: { label: 'Design', fill: 'bg-type-design', icon: Palette },
  article: { label: 'Article', fill: 'bg-type-article', icon: Newspaper },
  doc: { label: 'Doc', fill: 'bg-type-doc', icon: FileText },
  website: { label: 'Website', fill: 'bg-type-website', icon: Globe },
};
export const LINK_TYPES = Object.keys(TYPES) as LinkType[];

export const STATUS: Record<Status, string> = { to_read: 'To read', in_use: 'In use', done: 'Done' };
export const STATUSES = Object.keys(STATUS) as Status[];
export const nextStatus = (s: Status) => STATUSES[(STATUSES.indexOf(s) + 1) % STATUSES.length];

/** design.md 3.10. Dark mode has no shadows; cards get a hairline border there instead. */
export const ELEV_1 = 'shadow-[0_1px_2px_rgba(10,10,10,0.04),0_8px_24px_rgba(10,10,10,0.06)] dark:shadow-none dark:border dark:border-border';
export const ELEV_2 = 'shadow-[0_12px_32px_rgba(10,10,10,0.12)] dark:shadow-none';

