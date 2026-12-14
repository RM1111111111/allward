import React, { useState } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { AppText, Button, Chip, ChipRow, DateField, EmptyState, IconButton, Notice, NumberField, ProgressBar, Screen, ScreenHeader, Sheet, TextField } from '@/components';
import { useGym, usePhotos } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { POSES, sortPhotos, storageUsed, WEB_PHOTO_BUDGET, type Pose } from '@/features/gym/photos';
import { PHOTO_STORAGE, storePhoto } from '@/features/gym/photoStorage';
import { PhotoImage, PhotoTile } from '@/features/gym/PhotoParts';
import { fromDisplayWeight } from '@/features/gym/logic';
import { uuid } from '@/utilities/id';

interface Picked { uri: string; width: number; height: number }

export default function ProgressPhotos() {
  const { spacing } = useTheme();
  const { width } = useWindowDimensions();
  const { today } = useNow();
  const photos = usePhotos((s) => s.photos);
  const addPhoto = usePhotos((s) => s.addPhoto);
  const unit = useGym((s) => s.unit);
  const [filter, setFilter] = useState<Pose | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [pose, setPose] = useState<Pose>('front');
  const [date, setDate] = useState<string | null>(today);
  const [weight, setWeight] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const used = storageUsed(photos);
  const browserFull = PHOTO_STORAGE === 'browser' && used >= WEB_PHOTO_BUDGET;
  const list = sortPhotos(photos).filter((p) => !filter || p.pose === filter);
  const contentWidth = Math.min(width, 520) - spacing.xl * 2;
  const tile = Math.floor((contentWidth - spacing.sm * 2) / 3);

  const choose = async (source: 'camera' | 'library') => {
    setError(null);
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) { setError('Camera access is off. You can turn it on in your phone’s Settings → ALLWARD.'); return; }
      }
      const res = source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (res.canceled || !res.assets?.length) return;
      const a = res.assets[0];
      setPicked({ uri: a.uri, width: a.width, height: a.height });
      setPose('front'); setDate(today); setWeight(null); setNote('');
    } catch {
      setError('That photo couldn’t be opened. Try another one.');
    }
  };

  const save = async () => {
    if (!picked || !date) return;
    if (date > today) { setError('Photos can’t be dated in the future.'); return; }
    setSaving(true);
    setError(null);
    try {
      const id = uuid();
      const stored = await storePhoto(picked.uri, id);
      if (PHOTO_STORAGE === 'browser' && used + stored.bytes > WEB_PHOTO_BUDGET) {
        setError('The browser preview is out of photo space. Delete a photo, or use the installed app, which has no such limit.');
        return;
      }
      addPhoto({ id, createdAt: new Date().toISOString(), date, pose, ...stored, weightKg: weight === null ? null : fromDisplayWeight(weight, unit), note: note.trim() || undefined });
      setPicked(null);
    } catch {
      setError('Couldn’t save that photo. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen header={<ScreenHeader title="Progress photos" right={photos.length >= 2 ? <IconButton icon="compare" label="Compare photos" onPress={() => router.push('/gym/compare')} /> : undefined} />}>
      <Notice icon="lock" title="Private by default" message="Progress photos stay on this device. They’re never uploaded, shared with groups or read by ALLWARD AI." />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {Platform.OS !== 'web' ? <View style={{ flex: 1 }}><Button label="Take photo" icon="camera" disabled={browserFull} onPress={() => choose('camera')} /></View> : null}
        <View style={{ flex: 1 }}><Button label={Platform.OS === 'web' ? 'Add a photo' : 'From library'} icon="image" variant={Platform.OS === 'web' ? 'primary' : 'secondary'} disabled={browserFull} onPress={() => choose('library')} /></View>
      </View>
      {error && !picked ? <AppText variant="caption" tone="danger">{error}</AppText> : null}
      {photos.length ? (
        <>
          <ChipRow>
            <Chip label="All" selected={filter === null} onPress={() => setFilter(null)} />
            {POSES.map((p) => <Chip key={p.value} label={p.label} selected={filter === p.value} onPress={() => setFilter(p.value)} />)}
          </ChipRow>
          {photos.length >= 2 ? <Button label="Compare before & after" icon="compare" variant="secondary" onPress={() => router.push('/gym/compare')} /> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {list.map((p) => <PhotoTile key={p.id} photo={p} size={tile} onPress={() => router.push(`/gym/photo?id=${p.id}`)} />)}
          </View>
          {!list.length ? <AppText tone="secondary">No {filter} photos yet.</AppText> : null}
        </>
      ) : (
        <EmptyState icon="camera" title="No progress photos yet" message="Take one now and another every few weeks, in the same spot and lighting. Comparing them side by side shows changes the scale can’t." />
      )}
      {PHOTO_STORAGE === 'browser' ? (
        <View style={{ gap: 6 }}>
          <ProgressBar value={Math.min(1, used / WEB_PHOTO_BUDGET)} label="Browser photo storage used" />
          <AppText variant="caption" tone="tertiary">Browser preview: photos are compressed and kept in this browser ({Math.round((used / WEB_PHOTO_BUDGET) * 100)}% of space used). The installed app saves full-quality photos on your phone with no such limit.</AppText>
        </View>
      ) : null}

      <Sheet visible={!!picked} onClose={() => setPicked(null)} title="New progress photo"
        footer={<View style={{ gap: spacing.sm }}>{error ? <AppText variant="caption" tone="danger" align="center">{error}</AppText> : null}<Button label="Save photo" loading={saving} onPress={save} /></View>}>
        {picked ? (
          <>
            <View style={{ alignItems: 'center' }}><PhotoImage photo={picked} width={180} maxHeight={240} label="Selected photo" /></View>
            <AppText variant="label" tone="secondary">Pose</AppText>
            <ChipRow>{POSES.map((p) => <Chip key={p.value} label={p.label} selected={pose === p.value} onPress={() => setPose(p.value)} />)}</ChipRow>
            <DateField label="Date" value={date} onChange={setDate} />
            <NumberField label={`Body weight (optional, ${unit})`} value={weight} onChange={setWeight} decimals={1} max={500} />
            <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={200} placeholder="e.g. Week 4 of cut" />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}
