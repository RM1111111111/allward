import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { AppText, Button, Chip, ChipRow, Notice, Screen, ScreenHeader, SectionHeader, SegmentedControl, TextField } from '@/components';
import { DOC_FILES, storeImage, storePdf } from '@/features/education/docStorage';
import { MAX_NOTES_CHARS, MIN_NOTES_CHARS, suggestTitle } from '@/features/education/logic';
import { MAX_FILE_BYTES } from '../../../supabase/functions/_shared/ai-tools-core.ts';
import { useEducation, useStudy } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { uuid } from '@/utilities/id';

type Source = 'text' | 'pdf' | 'image';
interface Picked { uri: string; name: string; size: number | null }

export default function AddMaterial() {
  const { spacing } = useTheme();
  const subjects = useStudy((s) => s.subjects).filter((s) => !s.archived);
  const addMaterial = useEducation((s) => s.addMaterial);
  const [source, setSource] = useState<Source>('text');
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const pickPdf = async () => {
    setError(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'text/plain'], copyToCacheDirectory: true, multiple: false });
      if (res.canceled || !res.assets?.length) return;
      const a = res.assets[0];
      if (a.size && a.size > MAX_FILE_BYTES) { setError('That file is over 4 MB. Try a smaller one or split it into chapters.'); return; }
      if (a.mimeType === 'text/plain' || a.name.toLowerCase().endsWith('.txt')) {
        // A text file is read straight into the notes box.
        const body = await fetch(a.uri).then((r) => r.text());
        setSource('text');
        setText(body.slice(0, MAX_NOTES_CHARS));
        if (!title) setTitle(suggestTitle(a.name));
        return;
      }
      setPicked({ uri: a.uri, name: a.name, size: a.size ?? null });
      if (!title) setTitle(suggestTitle(a.name));
    } catch {
      setError('That file couldn’t be opened. Try another one.');
    }
  };

  const pickImage = async (from: 'camera' | 'library') => {
    setError(null);
    try {
      if (from === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) { setError('Camera access is off. You can turn it on in your phone’s Settings → ALLWARD.'); return; }
      }
      const res = from === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (res.canceled || !res.assets?.length) return;
      const a = res.assets[0];
      setPicked({ uri: a.uri, name: a.fileName ?? 'Photo of notes', size: a.fileSize ?? null });
      if (!title) setTitle('Photo of notes');
    } catch {
      setError('That photo couldn’t be opened. Try another one.');
    }
  };

  const save = async () => {
    setError(null);
    if (source === 'text') {
      const body = text.trim();
      if (body.length < MIN_NOTES_CHARS) { setError(`Paste a bit more: at least ${MIN_NOTES_CHARS} characters works best.`); return; }
      const m = addMaterial({ title: title || suggestTitle(body), subjectId, kind: 'text', text: body.slice(0, MAX_NOTES_CHARS) });
      router.replace(`/education/material?id=${m.id}`);
      return;
    }
    if (!picked) { setError(source === 'pdf' ? 'Choose a PDF first.' : 'Take or choose a photo first.'); return; }
    setSaving(true);
    try {
      const id = uuid();
      const stored = source === 'pdf' ? await storePdf(picked.uri, id) : await storeImage(picked.uri, id);
      if (stored.bytes > MAX_FILE_BYTES) { setError('That file is over 4 MB. Try a smaller one or split it into chapters.'); return; }
      const m = addMaterial({ id, title: title || suggestTitle(picked.name), subjectId, kind: source, ...stored });
      router.replace(`/education/material?id=${m.id}`);
    } catch {
      setError('Couldn’t save that file. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen header={<ScreenHeader title="Add material" />}>
      <SegmentedControl<Source>
        options={[{ value: 'text', label: 'Paste notes' }, { value: 'pdf', label: 'PDF' }, { value: 'image', label: 'Photo' }]}
        value={source}
        onChange={(v) => { setSource(v); setPicked(null); setError(null); }}
      />
      {source === 'text' ? (
        <TextField
          label="Your notes"
          value={text}
          onChangeText={(t) => { setText(t); setError(null); }}
          placeholder="Paste class notes, a textbook section or a study guide"
          multiline
          maxLength={MAX_NOTES_CHARS}
          style={{ minHeight: 200 }}
          hint={`${text.length.toLocaleString()} / ${MAX_NOTES_CHARS.toLocaleString()} characters`}
        />
      ) : !DOC_FILES || Platform.OS === 'web' ? (
        <Notice icon="monitor" title="Works in the phone app" message="Adding PDFs and photos needs the ALLWARD phone app. In this preview you can paste notes." />
      ) : source === 'pdf' ? (
        <View style={{ gap: spacing.sm }}>
          <Button label={picked ? 'Choose a different PDF' : 'Choose a PDF'} icon="book" variant="secondary" onPress={() => void pickPdf()} />
          {picked ? <AppText tone="secondary">{picked.name}{picked.size ? ` · ${(picked.size / 1024 / 1024).toFixed(1)} MB` : ''}</AppText> : null}
          <AppText variant="caption" tone="tertiary">Up to 4 MB. Long documents work best split into chapters. A .txt file is read straight into notes.</AppText>
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label="Take photo" icon="camera" variant="secondary" size="md" full={false} style={{ flex: 1 }} onPress={() => void pickImage('camera')} />
            <Button label="Choose photo" icon="image" variant="secondary" size="md" full={false} style={{ flex: 1 }} onPress={() => void pickImage('library')} />
          </View>
          {picked ? <AppText tone="secondary">Photo ready</AppText> : null}
          <AppText variant="caption" tone="tertiary">A clear, flat, well-lit page works best. One page per photo.</AppText>
        </View>
      )}
      <TextField label="Title" value={title} onChangeText={setTitle} placeholder="e.g. Biology: cell division" maxLength={80} />
      {subjects.length ? (
        <>
          <SectionHeader title="Subject (optional)" />
          <ChipRow>
            {subjects.map((s) => <Chip key={s.id} label={s.name} color={s.color} selected={subjectId === s.id} onPress={() => setSubjectId(subjectId === s.id ? null : s.id)} />)}
          </ChipRow>
        </>
      ) : null}
      {error ? <AppText tone="danger">{error}</AppText> : null}
      <Button label="Save" icon="check" loading={saving} onPress={() => void save()} />
      <AppText variant="caption" tone="tertiary">Saved on this phone only. Nothing is sent anywhere until you choose to make something with ALLWARD AI.</AppText>
    </Screen>
  );
}
