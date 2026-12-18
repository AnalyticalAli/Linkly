import * as Clipboard from 'expo-clipboard';
import Archive from 'lucide-react-native/icons/archive';
import ArchiveRestore from 'lucide-react-native/icons/archive-restore';
import Copy from 'lucide-react-native/icons/copy';
import Bell from 'lucide-react-native/icons/bell';
import ExternalLink from 'lucide-react-native/icons/external-link';
import FolderInput from 'lucide-react-native/icons/folder-input';
import ImageIcon from 'lucide-react-native/icons/image';
import type { LucideIcon } from 'lucide-react-native';
import PencilLine from 'lucide-react-native/icons/pencil-line';
import RotateCw from 'lucide-react-native/icons/rotate-cw';
import Share from 'lucide-react-native/icons/share';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { router } from 'expo-router';
import { Share as NativeShare, View } from 'react-native';
import { toast } from '../components/toast';
import { deleteLink, loadPreview, openLink, updateLink, useLibrary } from '../data/store';
import type { Link } from '../data/types';
import { Chip, Icon, T, Tap } from '../ui/base';
import { Tag } from '../ui/link-card';
import { LinkRow } from '../ui/link-row';
import { STATUS, STATUSES } from '../ui/tokens';
import { ChipRow, Section } from './parts';
import { reminderText } from './remind-sheet';
import { closeSheet, openSheet } from './sheet-store';

/** System screens open underneath the sheet on iOS, so let it slide away first. */
const afterClose = (run: () => void) => {
  closeSheet();
  setTimeout(run, 300);
};

function Tile({ icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Tap onPress={onPress} className="h-[72px] flex-1 items-center justify-center gap-1.5 rounded-md bg-surface-2">
      <Icon as={icon} />
      <T v="caption">{label}</T>
    </Tap>
  );
}

export function Row({ icon, label, onPress, destructive }: { icon: LucideIcon; label: string; onPress: () => void; destructive?: boolean }) {
  const color = destructive ? 'text-destructive' : 'text-foreground';
  return (
    <Tap scale={0.98} onPress={onPress} className="h-12 flex-row items-center gap-3 px-5">
      <Icon as={icon} className={color} />
      <T v="callout" className={color}>{label}</T>
    </Tap>
  );
}

/** design.md 4.13 */
export function ActionsSheet({ link, expanded = false }: { link: Link; expanded?: boolean }) {
  const { folders } = useLibrary();
  const text = link.note || link.preview?.description;
  return (
    <View>
      <LinkRow link={link} folder={folders.find((f) => link.folderIds.includes(f.id))} showStatus={false} />
      {expanded && (text || link.tags.length) ? (
        <View className="gap-3 px-5 pb-3">
          {text ? <T v="callout" className="text-muted font-sans">{text}</T> : null}
          <View className="flex-row flex-wrap gap-1.5">{link.tags.map((t) => <Tag key={t} label={`#${t}`} />)}</View>
        </View>
      ) : null}
      <View className="mt-2 flex-row gap-2 px-5">
        <Tile icon={ExternalLink} label="Open" onPress={() => afterClose(() => openLink(link))} />
        <Tile
          icon={Copy}
          label="Copy link"
          onPress={() => {
            void Clipboard.setStringAsync(link.url);
            closeSheet();
            toast.success('Link copied');
          }}
        />
        <Tile icon={Share} label="Share" onPress={() => afterClose(() => void NativeShare.share({ message: link.url }).catch(() => toast.error("Couldn't share that link.")))} />
        <Tile icon={FolderInput} label="Move" onPress={() => openSheet({ type: 'move', linkId: link.id })} />
      </View>
      <Section label="Status">
        <ChipRow>{STATUSES.map((s) => <Chip key={s} label={STATUS[s]} selected={link.status === s} onPress={() => updateLink(link.id, { status: s })} />)}</ChipRow>
      </Section>
      <View className="mt-4">
        {link.preview?.image ? <Row icon={ImageIcon} label="View image" onPress={() => afterClose(() => router.push(`/image/${link.id}`))} /> : null}
        <Row icon={PencilLine} label="Edit title, note and tags" onPress={() => openSheet({ type: 'edit', linkId: link.id })} />
        {link.archived ? null : <Row icon={Bell} label={link.remindAt && link.remindAt > Date.now() ? `Reminder: ${reminderText(link.remindAt)}` : 'Set reminder'} onPress={() => openSheet({ type: 'remind', linkId: link.id })} />}
        {link.previewStatus === 'ready' ? null : <Row icon={RotateCw} label="Retry preview" onPress={() => void loadPreview(link.id)} />}
        <Row
          icon={link.archived ? ArchiveRestore : Archive}
          label={link.archived ? 'Take out of archive' : 'Archive'}
          onPress={() => {
            updateLink(link.id, { archived: !link.archived });
            closeSheet();
            toast(link.archived ? 'Back in your links' : 'Link archived', {
              action: { label: 'Undo', onPress: () => updateLink(link.id, { archived: link.archived }) },
            });
          }}
        />
        <Row
          icon={Trash2}
          label="Delete link"
          destructive
          onPress={() => {
            closeSheet();
            deleteLink(link);
          }}
        />
      </View>
    </View>
  );
}
