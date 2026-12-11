import { useState } from 'react';
import { View } from 'react-native';
import { BottomSheetHeader } from '../components/bottom-sheet';
import { updateLink } from '../data/store';
import type { Link } from '../data/types';
import { FolderPicker } from './parts';
import { closeSheet, useSheetSave } from './sheet-store';

export function MoveSheet({ link }: { link: Link }) {
  const [ids, setIds] = useState(link.folderIds);
  useSheetSave(() => {
    updateLink(link.id, { folderIds: ids });
    closeSheet();
  });
  return (
    <View>
      <BottomSheetHeader title="Move link" description="A link can be in more than one folder." />
      <View className="mt-2">
        <FolderPicker selected={ids} onToggle={(id) => setIds((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]))} />
      </View>
    </View>
  );
}
