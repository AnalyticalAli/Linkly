import Plus from 'lucide-react-native/icons/plus';
import { type ReactNode, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { useResolveClassNames } from 'uniwind';
import { Button } from '../components/button';
import { Input } from '../components/input';
import { saveFolder, useLibrary } from '../data/store';
import { Chip, Icon, T, Tap } from '../ui/base';
import { TILE_COLORS, TILES } from '../ui/tokens';

export function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="mt-6">
      <T v="meta" className="text-muted mb-2 px-5">{label}</T>
      {children}
    </View>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
      {children}
    </ScrollView>
  );
}

export const nextColor = (count: number) => TILE_COLORS[count % TILE_COLORS.length];

/** Folder chips with a leading ⊕ that makes a new folder in place. */
export function FolderPicker({ selected, onToggle }: { selected: string[]; onToggle: (id: string) => void }) {
  const { folders } = useLibrary();
  const [name, setName] = useState<string | null>(null);
  const create = () => {
    if (!name?.trim()) return;
    onToggle(saveFolder({ name: name.trim(), color: nextColor(folders.length) }).id);
    setName(null);
  };
  return (
    <>
      <ChipRow>
        <Tap onPress={() => setName(name === null ? '' : null)} hitSlop={4} accessibilityLabel="New folder" className="h-9 w-9 items-center justify-center rounded-full bg-surface-2">
          <Icon as={Plus} />
        </Tap>
        {folders.map((f) => (
          <Chip key={f.id} label={f.name} dot={TILES[f.color].fill} selected={selected.includes(f.id)} onPress={() => onToggle(f.id)} />
        ))}
      </ChipRow>
      {name === null ? null : (
        <View className="mt-3 flex-row items-start gap-2 px-5">
          <Input className="flex-1" autoFocus value={name} onChangeText={setName} maxLength={60} placeholder="Folder name" accessibilityLabel="New folder name" returnKeyType="done" onSubmitEditing={create} />
          <Button variant="secondary" className="min-h-12" disabled={!name.trim()} onPress={create}>Add</Button>
        </View>
      )}
    </>
  );
}

export function NoteField({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const { color } = useResolveClassNames('text-muted');
  return (
    <TextInput
      multiline
      value={value}
      onChangeText={onChange}
      maxLength={5000}
      accessibilityLabel="Note"
      placeholder="Why did you save this?"
      placeholderTextColor={color as string}
      className="mx-5 min-h-[88px] rounded-sm bg-surface-2 p-3 text-body font-sans text-foreground"
      style={{ textAlignVertical: 'top', maxHeight: 160 }}
    />
  );
}
