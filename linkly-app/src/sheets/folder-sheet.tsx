import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { BottomSheetHeader } from '../components/bottom-sheet';
import { Input } from '../components/input';
import { deleteFolder, saveFolder, useLibrary } from '../data/store';
import { T } from '../ui/base';
import { TILE_COLORS, TILES } from '../ui/tokens';
import { nextColor, Section } from './parts';
import { closeSheet, useSheetSave } from './sheet-store';

export function FolderSheet({ folderId }: { folderId?: string }) {
  const { folders } = useLibrary();
  const folder = folders.find((f) => f.id === folderId);
  const [name, setName] = useState(folder?.name ?? '');
  const [color, setColor] = useState(folder?.color ?? nextColor(folders.length));
  const [tried, setTried] = useState(false);

  const save = () => {
    if (!name.trim()) return setTried(true);
    saveFolder({ id: folderId, name: name.trim(), color });
    closeSheet();
  };
  useSheetSave(save);

  return (
    <View>
      <BottomSheetHeader title={folder ? 'Edit folder' : 'New folder'} />
      <View className="px-5">
        <Input
          label="Name"
          autoFocus={!folder}
          value={name}
          onChangeText={setName}
          maxLength={60}
          placeholder="Internships"
          error={tried && !name.trim() ? 'Give the folder a name' : undefined}
          returnKeyType="done"
          onSubmitEditing={save}
        />
      </View>
      <Section label="Colour">
        <View className="flex-row gap-3 px-5" accessibilityRole="radiogroup">
          {TILE_COLORS.map((c) => (
            <Pressable
              key={c}
              onPress={() => setColor(c)}
              hitSlop={6}
              accessibilityRole="radio"
              accessibilityLabel={TILES[c].name}
              accessibilityState={{ checked: c === color }}
              className={`h-9 w-9 items-center justify-center rounded-full border-2 ${c === color ? 'border-foreground' : 'border-transparent'}`}
            >
              <View className={`h-7 w-7 rounded-full ${TILES[c].fill}`} />
            </Pressable>
          ))}
        </View>
      </Section>
      <View className="px-5 pt-3">
        {folder ? (
          <Pressable
            accessibilityRole="button"
            className="h-12 items-center justify-center"
            onPress={() => {
              closeSheet();
              if (router.canDismiss()) router.dismissAll();
              deleteFolder(folder);
            }}
          >
            <T v="strong" className="text-destructive">Delete folder</T>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
