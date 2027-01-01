import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  AppText, Button, Card, ComingLater, ConfirmDialog, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Notice, Screen,
  ScreenHeader, SectionHeader, TextField, type IconName,
} from '@/components';
import { kindIcon, kindLabel, parseBirthYear, roleLabel } from '@/features/groups/logic';
import { useLoad } from '@/features/groups/useLoad';
import { GROUPS_AVAILABLE, getGroupStatus, listMyGroups, publishMyTotals, setBirthYear } from '@/services/groups';
import { useSession } from '@/state';
import { CLOUD_UNAVAILABLE_REASON } from '@/config/cloud';
import { useTheme } from '@/theme/ThemeProvider';

const PRINCIPLES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'lock', title: 'Invite-only', text: 'Groups can’t be searched or found. People join only with a code from the group.' },
  { icon: 'sliders', title: 'You pick each metric', text: 'Nothing is shared by joining. Share study time with one group and workouts with another, or nothing at all.' },
  { icon: 'shield', title: 'Admins can’t see your records', text: 'Groups see weekly totals you choose to share, never the records behind them.' },
  { icon: 'heart', title: 'No harmful rankings', text: 'Weight, calories, sleep, money, journal and health data can never be shared or ranked.' },
  { icon: 'flag', title: 'Safety tools', text: 'Report, block, mute and remove. Reports go to the ALLWARD team.' },
];

function Principles() {
  const { colors } = useTheme();
  return (
    <>
      <SectionHeader title="How groups keep you safe" />
      <ListGroup>
        {PRINCIPLES.map((p) => <ListRow key={p.title} icon={p.icon} iconColor={colors.accentText} title={p.title} subtitle={p.text} />)}
      </ListGroup>
    </>
  );
}

function BirthYear({ onSaved }: { onSaved: () => void }) {
  const { spacing } = useTheme();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const check = () => {
    const r = parseBirthYear(text);
    if ('error' in r) {
      // Under-13s can't use groups; the year is still checked by the server.
      setError(r.error.includes('13 or older') ? 'Groups are for people 13 and over.' : r.error);
      return;
    }
    setError(null);
    setConfirm(r.year);
  };
  const save = async () => {
    if (confirm === null) return;
    setBusy(true);
    try {
      await setBirthYear(confirm);
      setConfirm(null);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ gap: spacing.md }}>
      <AppText variant="heading">Add your birth year</AppText>
      <AppText tone="secondary">Groups are for people 13 and over, with extra safety for anyone under 18. Only the year is kept. It isn’t shown to anyone.</AppText>
      <TextField label="Birth year" icon="calendar" value={text} onChangeText={(t) => setText(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" maxLength={4} placeholder="e.g. 2004" error={error} />
      <Button label="Continue" onPress={check} loading={busy} />
      <ConfirmDialog visible={confirm !== null} title={`Born in ${confirm}?`} message="You can’t change this later without contacting ALLWARD support, so please check it’s right." confirmLabel="Save birth year"
        onConfirm={save} onCancel={() => setConfirm(null)} />
    </Card>
  );
}

export default function Groups() {
  const { spacing } = useTheme();
  const status = useSession((s) => s.status);
  const signedIn = status === 'signedIn';
  const info = useLoad(async () => {
    if (!GROUPS_AVAILABLE || !signedIn) return null;
    const st = await getGroupStatus();
    const groups = st.groups_enabled && (st.age_band === 'adult' || st.age_band === 'minor') ? await listMyGroups() : [];
    return { st, groups };
  }, `${status}`);

  // Keep the totals I share up to date whenever I look at my groups.
  const ready = !!info.data?.groups.length;
  useEffect(() => {
    if (ready) publishMyTotals().catch(() => undefined);
  }, [ready]);

  const header = <ScreenHeader back={false} largeTitle="Groups" subtitle="Accountability with the people who matter." />;

  if (!GROUPS_AVAILABLE) {
    return (
      <Screen tabBarSpace header={header}>
        <Notice icon="info" title="Groups work in the phone app" message={CLOUD_UNAVAILABLE_REASON ?? ''} />
        <Principles />
      </Screen>
    );
  }
  if (status === 'unknown') return <Screen tabBarSpace header={header}><LoadingState label="Loading your groups" /></Screen>;
  if (!signedIn) {
    return (
      <Screen tabBarSpace header={header}>
        <EmptyState icon="users" title="Sign in to use groups" message="Groups need an account so the people you invite can see what you choose to share. Everything else stays private." actionLabel="Sign in or create an account" onAction={() => router.push('/sign-in')} />
        <Principles />
      </Screen>
    );
  }
  if (info.loading && !info.data) return <Screen tabBarSpace header={header}><LoadingState label="Loading your groups" /></Screen>;
  if (info.error && !info.data) return <Screen tabBarSpace header={header}><ErrorState message={info.error} onRetry={info.reload} /></Screen>;
  const st = info.data?.st;
  const groups = info.data?.groups ?? [];

  return (
    <Screen tabBarSpace header={header}>
      {!st ? null : !st.groups_enabled ? (
        <Notice icon="hourglass" title="Groups are paused" message="The ALLWARD team has paused groups for a moment. Your groups and everything in them are safe. Please check back soon." />
      ) : st.age_band === 'unknown' ? (
        <BirthYear onSaved={info.reload} />
      ) : st.age_band === 'too_young' ? (
        <Notice icon="lock" title="Groups are for people 13 and over" message="Everything else in ALLWARD works as normal, and your data stays private." />
      ) : (
        <>
          <View style={{ gap: spacing.sm }}>
            <Button label="Create a group" icon="plus" onPress={() => router.push('/groups/new')} />
            <Button label="Join with a code" icon="userPlus" variant="secondary" onPress={() => router.push('/groups/join')} />
          </View>
          {st.age_band === 'minor' ? (
            <Notice icon="shield" title="Extra safety is on" message="Because you might be under 18, you can only join groups with an invite code, and links, emails, phone numbers and social handles are blocked in your groups’ chats." />
          ) : null}
          <SectionHeader title="Your groups" />
          {groups.length ? (
            <ListGroup>
              {groups.map((g) => (
                <ListRow key={g.id} icon={kindIcon(g.kind)} title={g.name} subtitle={`${kindLabel(g.kind)} · ${g.members} ${g.members === 1 ? 'member' : 'members'} · ${roleLabel(g.role)}`}
                  onPress={() => router.push(`/groups/group?id=${g.id}` as never)} />
              ))}
            </ListGroup>
          ) : (
            <EmptyState icon="users" title="No groups yet" message="Start one for your class, team or friends, or join one with a code someone gave you." />
          )}
          {info.error ? <AppText variant="caption" tone="danger">{info.error}</AppText> : null}
        </>
      )}
      <Principles />
      <ComingLater items={['Shared files and study resources in a group', 'Group challenges with badges']} />
      <ListGroup>
        <ListRow icon="block" title="Blocked people" subtitle="People whose messages you don’t see" onPress={() => router.push('/settings/blocked')} />
        <ListRow icon="flag" title="Challenges" subtitle="Your personal challenges" onPress={() => router.push('/feature/challenges')} />
      </ListGroup>
    </Screen>
  );
}
