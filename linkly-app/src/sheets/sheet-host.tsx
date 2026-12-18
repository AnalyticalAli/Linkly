import { useRef } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheet, BottomSheetScrollView } from '../components/bottom-sheet';
import { Button } from '../components/button';
import { useLibrary } from '../data/store';
import { AccountSheet } from './account-sheet';
import { ActionsSheet } from './actions-sheet';
import { AddSheet } from './add-sheet';
import { EditSheet } from './edit-sheet';
import { FolderSheet } from './folder-sheet';
import { MoveSheet } from './move-sheet';
import { RemindSheet } from './remind-sheet';
import { closeSheet, SaveContext, useSheet } from './sheet-store';

/** The one bottom sheet in the app. What it shows comes from sheet-store. */
export function SheetHost() {
  const { open, sheet, key } = useSheet();
  const { links } = useLibrary();
  const { top, bottom } = useSafeAreaInsets();
  const save = useRef<(() => void) | null>(null);
  const link = sheet && 'linkId' in sheet ? links.find((l) => l.id === sheet.linkId) : undefined;

  return (
    <BottomSheet
      open={open}
      onClose={closeSheet}
      topInset={top}
      bottomInset={bottom + 16}
      footer={sheet && sheet.type !== 'actions' && sheet.type !== 'account' ? <Button size="lg" className="self-stretch" onPress={() => save.current?.()}>Save</Button> : undefined}
    >
      <BottomSheetScrollView style={{ flexGrow: 0, flexShrink: 1 }}>
        <SaveContext value={save}>
          <View key={key}>
            {sheet?.type === 'add' ? <AddSheet {...sheet} /> : null}
            {sheet?.type === 'folder' ? <FolderSheet {...sheet} /> : null}
            {sheet?.type === 'actions' && link ? <ActionsSheet link={link} expanded={sheet.expanded} /> : null}
            {sheet?.type === 'edit' && link ? <EditSheet link={link} /> : null}
            {sheet?.type === 'move' && link ? <MoveSheet link={link} /> : null}
            {sheet?.type === 'account' ? <AccountSheet /> : null}
            {sheet?.type === 'remind' && link ? <RemindSheet link={link} /> : null}
          </View>
        </SaveContext>
      </BottomSheetScrollView>
    </BottomSheet>
  );
}
