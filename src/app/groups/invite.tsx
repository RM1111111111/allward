import React, { useState } from 'react';
import { Share, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Card, Chip, ChipRow, ErrorState, ListGroup, ListRow, LoadingState, Notice, Screen, ScreenHeader, SectionHeader } from '@/components';
import { formatInviteCode, inviteMessage, inviteStatus } from '@/features/groups/logic';
import { useLoad } from '@/features/groups/useLoad';
import { createInvite, getGroup, listInvites, revokeInvite } from '@/services/groups';
import { useTheme } from '@/theme/ThemeProvider';

const DAYS = [1, 7, 30];
const USES = [1, 5, 10, 50];

export default function Invite() {
  const { colors, spacing } = useTheme();
  const params = useLocalSearchParams<{ id: string; new?: string }>();
  const id = String(params.id ?? '');
  const data = useLoad(async () => ({ group: await getGroup(id), invites: await listInvites(id) }), id);
  const [days, setDays] = useState(7);
  const [uses, setUses] = useState(10);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const make = async () => {
    setBusy(true); setError(null);
    try {
      setCode(await createInvite(id, days, uses));
      await data.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };
  const share = (c: string) => Share.share({ message: inviteMessage(data.data?.group?.name ?? 'my group', c) }).catch(() => undefined);

  const header = <ScreenHeader title="Invite people" />;
  if (data.loading && !data.data) return <Screen header={header}><LoadingState /></Screen>;
  if (data.error && !data.data) return <Screen header={header}><ErrorState message={data.error} onRetry={data.reload} /></Screen>;
  const group = data.data?.group;
  const active = (data.data?.invites ?? []).filter((i) => inviteStatus(i).usable);

  return (
    <Screen header={header} footer={params.new ? <Button label="Go to the group" variant="secondary" onPress={() => router.replace(`/groups/group?id=${id}` as never)} /> : undefined}>
      {params.new && group ? <Notice icon="circleCheck" title={`${group.name} is ready`} message="Make a code and send it to the people you want in the group." /> : null}
      {code ? (
        <Card style={{ gap: spacing.md, alignItems: 'center' }}>
          <AppText tone="secondary">Invite code</AppText>
          <AppText variant="display" accessibilityLabel={`Invite code ${code.split('').join(' ')}`} style={{ letterSpacing: 2, color: colors.accentText }}>{formatInviteCode(code)}</AppText>
          <AppText variant="caption" tone="secondary" align="center">Works for {uses} {uses === 1 ? 'person' : 'people'}, for {days === 1 ? '1 day' : `${days} days`}.</AppText>
          <Button label="Share code" icon="share" onPress={() => share(code)} />
        </Card>
      ) : null}
      <SectionHeader title={code ? 'Make another code' : 'New code'} />
      <AppText variant="label" tone="secondary">Works for</AppText>
      <ChipRow>{DAYS.map((d) => <Chip key={d} label={d === 1 ? '1 day' : `${d} days`} selected={days === d} onPress={() => setDays(d)} />)}</ChipRow>
      <AppText variant="label" tone="secondary">Number of people</AppText>
      <ChipRow>{USES.map((u) => <Chip key={u} label={String(u)} selected={uses === u} onPress={() => setUses(u)} />)}</ChipRow>
      {error ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{error}</AppText> : null}
      <Button label="Make invite code" icon="userPlus" onPress={make} loading={busy} variant={code ? 'secondary' : 'primary'} />
      <AppText variant="caption" tone="tertiary">Only share codes with people you know. Anyone with a working code can join. Turn a code off if it gets passed around.</AppText>
      {active.length ? (
        <>
          <SectionHeader title="Codes in use" />
          <ListGroup>
            {active.map((i) => (
              <ListRow key={i.code} icon="hash" title={formatInviteCode(i.code)} subtitle={inviteStatus(i).label}
                right={<View style={{ flexDirection: 'row', gap: spacing.xs }}>
                  <Button label="Share" size="sm" variant="ghost" full={false} onPress={() => share(i.code)} />
                  <Button label="Turn off" size="sm" variant="danger" full={false} onPress={async () => { await revokeInvite(i.code).catch((e) => setError(e.message)); if (code === i.code) setCode(null); data.reload(); }} />
                </View>} />
            ))}
          </ListGroup>
        </>
      ) : null}
    </Screen>
  );
}
