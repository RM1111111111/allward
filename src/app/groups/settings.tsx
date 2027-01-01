import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Card, ConfirmDialog, ErrorState, LoadingState, Screen, ScreenHeader, TextField, Toggle, goBack } from '@/components';
import { validateGroupName } from '@/features/groups/logic';
import { useLoad } from '@/features/groups/useLoad';
import { deleteGroup, getGroup, updateGroup } from '@/services/groups';
import { useTheme } from '@/theme/ThemeProvider';

export default function GroupSettings() {
  const { spacing } = useTheme();
  const id = String(useLocalSearchParams<{ id: string }>().id ?? '');
  const data = useLoad(() => getGroup(id), id);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [chat, setChat] = useState(true);
  const [leaderboard, setLeaderboard] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const g = data.data;
  useEffect(() => {
    if (!g) return;
    setName(g.name); setDescription(g.description); setChat(g.chat_enabled); setLeaderboard(g.leaderboard_enabled);
  }, [g]);

  const header = <ScreenHeader title="Group settings" />;
  if (data.loading && !g) return <Screen header={header}><LoadingState /></Screen>;
  if (!g) return <Screen header={header}><ErrorState message={data.error ?? 'You’re not in this group.'} onRetry={data.reload} /></Screen>;
  if (g.role === 'member') return <Screen header={header}><ErrorState title="Only the owner or admins can change settings" /></Screen>;

  const save = async () => {
    const e = validateGroupName(name);
    setError(e);
    if (e) return;
    setBusy(true);
    try {
      await updateGroup(id, { name, description, chat, leaderboard });
      goBack(`/groups/group?id=${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header={header} footer={<Button label="Save" onPress={save} loading={busy} />}>
      <TextField label="Group name" value={name} onChangeText={setName} maxLength={60} />
      <TextField label="Description" value={description} onChangeText={setDescription} maxLength={300} multiline />
      <Card style={{ gap: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="bodyStrong">Group chat</AppText>
          <Toggle label="Group chat" value={chat} onChange={setChat} />
        </View>
        <AppText variant="caption" tone="secondary">Turning chat off hides it for everyone. Messages are kept until the group is deleted.</AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="bodyStrong">Leaderboard</AppText>
          <Toggle label="Leaderboard" value={leaderboard} onChange={setLeaderboard} />
        </View>
        <AppText variant="caption" tone="secondary">Ranks people by what they chose to share (study, focus, workouts, sport, habits). Never by weight, calories, sleep or money. Off by default.</AppText>
      </Card>
      {error ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{error}</AppText> : null}
      {g.role === 'owner' ? <Button label="Delete group" variant="danger" onPress={() => setConfirmDelete(true)} /> : null}
      <ConfirmDialog visible={confirmDelete} title={`Delete ${g.name}?`} message="The group, its chat, goals and invite codes are deleted for everyone. Members’ own records aren’t touched." confirmLabel="Delete group" destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => { setConfirmDelete(false); try { await deleteGroup(id); router.replace('/groups'); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); } }} />
    </Screen>
  );
}
