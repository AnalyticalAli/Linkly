import { useState } from 'react';
import { View } from 'react-native';
import { BottomSheetHeader } from '../components/bottom-sheet';
import { Button } from '../components/button';
import { ExpandableChip } from '../components/expandable-control';
import { Input } from '../components/input';
import { linkTitle } from '../data/logic';
import { updateLink } from '../data/store';
import type { Link } from '../data/types';
import { NoteField, Section } from './parts';
import { closeSheet, useSheetSave } from './sheet-store';

export function EditSheet({ link }: { link: Link }) {
  const [title, setTitle] = useState(linkTitle(link));
  const [note, setNote] = useState(link.note);
  const [tags, setTags] = useState(link.tags);
  const [tag, setTag] = useState('');
  const typed = tag.trim().replace(/^#/, '').toLowerCase();
  const withTyped = typed && !tags.includes(typed) ? [...tags, typed] : tags;
  const addTag = () => {
    setTags(withTyped);
    setTag('');
  };

  useSheetSave(() => {
    const name = title.trim();
    // Emptied, or left as the site's own title: keep following the preview.
    const titleOverride = name && name !== linkTitle({ ...link, titleOverride: null }) ? name : null;
    updateLink(link.id, { titleOverride, note: note.trim(), tags: withTyped });
    closeSheet();
  });

  return (
    <View>
      <BottomSheetHeader title="Edit link" />
      <View className="px-5"><Input label="Title" value={title} onChangeText={setTitle} /></View>
      <Section label="Note"><NoteField value={note} onChange={setNote} /></Section>
      <Section label="Tags">
        <View className="flex-row flex-wrap gap-2 px-5">
          {tags.map((t) => <ExpandableChip key={t} label={`#${t}`} actionLabel={`Remove ${t}`} onAction={() => setTags(tags.filter((x) => x !== t))} />)}
        </View>
        <View className={`flex-row items-start gap-2 px-5 ${tags.length ? 'mt-3' : ''}`}>
          <Input className="flex-1" value={tag} onChangeText={setTag} onSubmitEditing={addTag} submitBehavior="submit" maxLength={40} placeholder="Add a tag" accessibilityLabel="Add a tag" autoCapitalize="none" returnKeyType="done" />
          <Button variant="secondary" className="min-h-12" disabled={!typed} onPress={addTag}>Add</Button>
        </View>
      </Section>
    </View>
  );
}
