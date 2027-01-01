import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  AppText, Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, IconButton, ListGroup, ListRow, LoadingState, Notice,
  ProgressRow, Screen, ScreenHeader, SectionHeader, SegmentedControl, Sheet, TextField,
} from '@/components';
import {
  METRIC_MAP, MESSAGE_MAX, MUTE_OPTIONS, boardSections, canModerate, checkMessage, formatMetric, goalSummary, kindLabel,
  mergeMessages, messageTime, roleLabel, type ChatMessage, type Role,
} from '@/features/groups/logic';
import { useLoad } from '@/features/groups/useLoad';
import {
  blockPerson, deleteGoal, deleteMessage, getGroup, groupBoard, groupGoals, leaveGroup, listMembers, listMessages, muteMember,
  publishMyTotals, removeMember, sendMessage, setMemberRole, type Member,
} from '@/services/groups';
import { useTheme } from '@/theme/ThemeProvider';
import { addDays, startOfWeek, todayKey } from '@/utilities/dates';

type Tab = 'progress' | 'chat' | 'members';
const POLL_MS = 5000;

function errText(e: unknown) {
  return e instanceof Error ? e.message : 'Something went wrong. Please try again.';
}

// ───────────────────────── progress ─────────────────────────
function Progress({ groupId, leaderboard, myRole, shares }: { groupId: string; leaderboard: boolean; myRole: Role; shares: string[] }) {
  const { colors, spacing } = useTheme();
  const [week, setWeek] = useState<'this' | 'last'>('this');
  const thisWeek = startOfWeek(todayKey());
  const weekStart = week === 'this' ? thisWeek : addDays(thisWeek, -7);
  const data = useLoad(async () => {
    await publishMyTotals().catch(() => undefined);
    const [board, goals] = await Promise.all([groupBoard(groupId, weekStart), groupGoals(groupId)]);
    return { board, goals };
  }, `${groupId}:${weekStart}`);
  const [removing, setRemoving] = useState<string | null>(null);
  const isAdmin = myRole === 'owner' || myRole === 'admin';
  const sections = boardSections(data.data?.board ?? [], leaderboard);

  return (
    <>
      <Card style={{ gap: spacing.sm }}>
        <AppText variant="bodyStrong">What you share here</AppText>
        <AppText tone="secondary">{shares.length ? shares.map((m) => METRIC_MAP[m as keyof typeof METRIC_MAP]?.label).filter(Boolean).join(', ') : 'Nothing yet. Your records stay private until you choose.'}</AppText>
        <Button label="Choose what to share" size="md" variant="secondary" icon="sliders" onPress={() => router.push(`/groups/sharing?id=${groupId}` as never)} />
      </Card>

      <SectionHeader title="Goals" actionLabel={isAdmin ? 'Add goal' : undefined} onAction={isAdmin ? () => router.push(`/groups/goal?id=${groupId}` as never) : undefined} />
      {data.data?.goals.length ? (
        <Card style={{ gap: spacing.lg }}>
          {data.data.goals.map((g) => {
            const s = goalSummary(g);
            return (
              <View key={g.id} style={{ gap: spacing.xs }}>
                <ProgressRow label={g.title} detail={s.status === 'ended' ? 'Ended' : s.status === 'upcoming' ? 'Starts soon' : undefined} ratio={s.ratio} />
                <AppText variant="caption">{s.headline}</AppText>
                <AppText variant="caption" tone="secondary">{s.detail}</AppText>
                {isAdmin ? <Button label="Remove goal" size="sm" variant="ghost" full={false} onPress={() => setRemoving(g.id)} /> : null}
              </View>
            );
          })}
        </Card>
      ) : (
        <AppText tone="secondary">{isAdmin ? 'Set a goal for the group, like 20 hours of study together this week.' : 'No group goals yet.'}</AppText>
      )}

      <SectionHeader title={leaderboard ? 'Leaderboard' : 'Progress'} />
      <SegmentedControl value={week} onChange={setWeek} options={[{ value: 'this', label: 'This week' }, { value: 'last', label: 'Last week' }]} />
      {data.loading && !data.data ? <LoadingState /> : data.error ? <ErrorState message={data.error} onRetry={data.reload} /> : sections.length ? (
        sections.map((sec) => (
          <Card key={sec.metric} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <AppText variant="bodyStrong">{METRIC_MAP[sec.metric].label}</AppText>
              <AppText variant="caption" tone="secondary">Group total {formatMetric(sec.metric, sec.total)}</AppText>
            </View>
            {sec.rows.map((r) => (
              <View key={r.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                {r.rank !== null ? <AppText variant="caption" tone="tertiary" style={{ width: 22 }}>{r.rank}.</AppText> : null}
                <AppText style={{ flex: 1 }} numberOfLines={1}>{r.name}{r.isMe ? ' (you)' : ''}</AppText>
                <AppText variant="bodyStrong" style={{ color: r.isMe ? colors.accentText : colors.text }}>{formatMetric(sec.metric, r.value)}</AppText>
              </View>
            ))}
          </Card>
        ))
      ) : (
        <AppText tone="secondary">Nobody shares anything with this group yet. Totals appear here once people turn sharing on.</AppText>
      )}
      <AppText variant="caption" tone="tertiary">
        Only weekly totals are shared, worked out on each person’s phone. {leaderboard ? 'The leaderboard only ranks what people chose to share.' : 'Names are listed alphabetically. An admin can turn on a leaderboard.'}
      </AppText>
      <ConfirmDialog visible={removing !== null} title="Remove this goal?" message="It’s removed for everyone in the group." confirmLabel="Remove" destructive
        onCancel={() => setRemoving(null)}
        onConfirm={async () => { const id = removing; setRemoving(null); if (id) { await deleteGoal(id).catch(() => undefined); data.reload(); } }} />
    </>
  );
}

// ───────────────────────── chat ─────────────────────────
function Chat({ groupId, myRole, members, active, onSelect }: { groupId: string; myRole: Role; members: Member[]; active: boolean; onSelect: (m: ChatMessage) => void }) {
  const { colors, radius, spacing } = useTheme();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [older, setOlder] = useState(true);
  /** Loading problems (cleared by the next good refresh) and send problems (kept until the person types) are separate. */
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const focused = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const latest = await listMessages(groupId, null, 50);
      setMessages((cur) => mergeMessages(cur, latest));
      if (!loaded) setOlder(latest.length === 50);
      setLoaded(true);
      setLoadError(null);
    } catch (e) {
      setLoadError(errText(e));
    }
  }, [groupId, loaded]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => { focused.current = false; };
  }, []));

  useEffect(() => {
    if (!active) return;
    void refresh();
    const t = setInterval(() => { if (focused.current) void refresh(); }, POLL_MS);
    return () => clearInterval(t);
  }, [active, refresh]);

  const loadOlder = async () => {
    const oldest = messages[0];
    if (!oldest) return;
    try {
      const page = await listMessages(groupId, oldest.created_at, 50);
      setMessages((cur) => mergeMessages(cur, page));
      setOlder(page.length === 50);
    } catch (e) {
      setLoadError(errText(e));
    }
  };

  const send = async () => {
    const problem = checkMessage(text);
    if (problem) { setError(problem); return; }
    setSending(true);
    try {
      await sendMessage(groupId, text);
      setText('');
      setError(null);
      await refresh();
    } catch (e) {
      setError(errText(e));
    } finally {
      setSending(false);
    }
  };

  const me = members.find((m) => m.is_me);
  const muted = me?.muted_until ? new Date(me.muted_until) > new Date() : false;

  if (!active) return null;
  return (
    <>
      <Notice icon="shield" message="Be kind. Messages with harmful words aren’t sent, and links or contact details are blocked in groups with members under 18. Tap a message to report it or block its sender." />
      {!loaded ? <LoadingState label="Loading messages" /> : null}
      {loaded && older ? <Button label="Show earlier messages" size="sm" variant="ghost" onPress={loadOlder} /> : null}
      {loaded && !messages.length ? <EmptyState icon="chat" title="No messages yet" message="Say hello to the group." /> : null}
      <View style={{ gap: spacing.sm }}>
        {messages.map((m) => (
          <Pressable key={m.id} onPress={() => onSelect(m)} accessibilityRole="button" accessibilityLabel={`Message from ${m.is_me ? 'you' : m.display_name}: ${m.deleted ? 'deleted' : m.body}`}
            style={{ alignSelf: m.is_me ? 'flex-end' : 'flex-start', maxWidth: '86%', backgroundColor: m.is_me ? colors.accentSoft : colors.surface, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: 2 }}>
            {!m.is_me ? <AppText variant="caption" tone="secondary">{m.display_name}</AppText> : null}
            {m.deleted ? <AppText tone="tertiary" style={{ fontStyle: 'italic' }}>Message deleted</AppText> : <AppText>{m.body}</AppText>}
            <AppText variant="caption" tone="tertiary" style={{ alignSelf: 'flex-end' }}>{messageTime(m.created_at)}</AppText>
          </Pressable>
        ))}
      </View>
      {loadError ? <AppText variant="caption" tone="danger">{loadError}</AppText> : null}
      {error ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{error}</AppText> : null}
      {muted ? (
        <Notice icon="mute" tone="warning" message={`An admin muted you in this group until ${messageTime(me!.muted_until!)}.`} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <TextField label="Message the group" value={text} onChangeText={(t) => { setText(t); if (error) setError(null); }} maxLength={MESSAGE_MAX} multiline placeholder="Write a message" />
          </View>
          <IconButton icon="send" label="Send" variant="accent" onPress={send} disabled={sending} />
        </View>
      )}
      {myRole !== 'member' ? <AppText variant="caption" tone="tertiary">As {roleLabel(myRole).toLowerCase()}, you can delete members’ messages and mute or remove people.</AppText> : null}
    </>
  );
}

// ───────────────────────── screen ─────────────────────────
export default function GroupScreen() {
  const { colors, spacing } = useTheme();
  const params = useLocalSearchParams<{ id: string; joined?: string }>();
  const id = String(params.id ?? '');
  const [tab, setTab] = useState<Tab>('progress');
  const data = useLoad(async () => {
    const group = await getGroup(id);
    const members = group ? await listMembers(id) : [];
    return { group, members };
  }, id);
  const [selectedMessage, setSelectedMessage] = useState<ChatMessage | null>(null);
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; message: string; label: string; run: () => Promise<unknown> } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const header = <ScreenHeader title={data.data?.group?.name ?? 'Group'} right={data.data?.group && data.data.group.role !== 'member'
    ? <IconButton icon="settings" label="Group settings" onPress={() => router.push(`/groups/settings?id=${id}` as never)} /> : undefined} />;

  if (data.loading && !data.data) return <Screen header={header}><LoadingState /></Screen>;
  if (data.error && !data.data) return <Screen header={header}><ErrorState message={data.error} onRetry={data.reload} /></Screen>;
  const group = data.data?.group;
  if (!group) {
    return (
      <Screen header={header}>
        <EmptyState icon="users" title="You’re not in this group" message="You may have left it, been removed, or it was deleted." actionLabel="Back to groups" onAction={() => router.replace('/groups')} />
      </Screen>
    );
  }
  const members = data.data?.members ?? [];
  const me = members.find((m) => m.is_me);
  const myRole: Role = me?.role ?? group.role;
  const tabs = [
    { value: 'progress' as const, label: 'Progress' },
    ...(group.chat_enabled ? [{ value: 'chat' as const, label: 'Chat' }] : []),
    { value: 'members' as const, label: `Members (${members.length})` },
  ];
  const current: Tab = tab === 'chat' && !group.chat_enabled ? 'progress' : tab;

  const run = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    try { await fn(); await data.reload(); } catch (e) { setActionError(errText(e)); }
  };
  const ask = (title: string, message: string, label: string, fn: () => Promise<unknown>) => setConfirm({ title, message, label, run: fn });
  const report = (args: { message?: ChatMessage; member?: Member }) => {
    const q = new URLSearchParams({ group: id });
    if (args.message) q.set('message', args.message.id);
    const who = args.message ? { id: args.message.user_id, name: args.message.display_name } : args.member ? { id: args.member.user_id, name: args.member.display_name } : null;
    if (who) { q.set('user', who.id); q.set('name', who.name); }
    router.push(`/groups/report?${q.toString()}` as never);
  };

  const msg = selectedMessage;
  const msgAuthor = msg ? members.find((m) => m.user_id === msg.user_id) : undefined;
  const canDeleteMsg = !!msg && !msg.deleted && (msg.is_me || canModerate(myRole, msgAuthor?.role ?? 'member', false));
  const mem = selectedMember;
  const canMod = !!mem && canModerate(myRole, mem.role, mem.is_me);
  const memMuted = mem?.muted_until ? new Date(mem.muted_until) > new Date() : false;

  return (
    <Screen header={header}>
      {params.joined ? <Notice icon="circleCheck" title={`You joined ${group.name}`} message="Nothing is shared yet. Choose what to share below, or just say hello in the chat." /> : null}
      <View style={{ gap: spacing.xs }}>
        <AppText tone="secondary">{kindLabel(group.kind)} · {roleLabel(myRole)}</AppText>
        {group.description ? <AppText>{group.description}</AppText> : null}
      </View>
      <SegmentedControl value={current} onChange={setTab} options={tabs} />
      {actionError ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{actionError}</AppText> : null}

      {current === 'progress' ? <Progress groupId={id} leaderboard={group.leaderboard_enabled} myRole={myRole} shares={me?.shares ?? []} /> : null}
      {group.chat_enabled ? <Chat groupId={id} myRole={myRole} members={members} active={current === 'chat'} onSelect={setSelectedMessage} /> : null}

      {current === 'members' ? (
        <>
          {myRole !== 'member' ? <Button label="Invite people" icon="userPlus" onPress={() => router.push(`/groups/invite?id=${id}` as never)} /> : null}
          <ListGroup>
            {members.map((m) => {
              const muted = m.muted_until ? new Date(m.muted_until) > new Date() : false;
              const bits = [roleLabel(m.role), m.shares.length ? `shares ${m.shares.length}` : 'shares nothing', muted ? 'muted' : ''].filter(Boolean);
              return (
                <ListRow key={m.user_id} icon={m.role === 'owner' ? 'crown' : m.role === 'admin' ? 'shield' : 'user'} iconColor={m.role === 'member' ? undefined : colors.accentText}
                  title={`${m.display_name}${m.is_me ? ' (you)' : ''}`} subtitle={bits.join(' · ')}
                  onPress={m.is_me ? undefined : () => setSelectedMember(m)} />
              );
            })}
          </ListGroup>
          <Button label="Leave group" variant="danger" onPress={() => ask(`Leave ${group.name}?`, myRole === 'owner' && members.length > 1
            ? 'You’re the owner. The longest-standing admin (or member) becomes the owner. What you shared here is removed from the group.'
            : members.length === 1 ? 'You’re the only member, so the group and its chat will be deleted.' : 'What you shared here is removed from the group. You’ll need a new code to come back.',
          'Leave', async () => { await leaveGroup(id); router.replace('/groups'); })} />
        </>
      ) : null}

      <Sheet visible={!!msg} onClose={() => setSelectedMessage(null)} title={msg ? (msg.is_me ? 'Your message' : `Message from ${msg.display_name}`) : ''}>
        {msg ? (
          <ListGroup>
            {!msg.is_me ? <ListRow icon="flag" title="Report message" subtitle="Sends it to the ALLWARD team to review" onPress={() => { setSelectedMessage(null); report({ message: msg }); }} /> : null}
            {!msg.is_me ? <ListRow icon="block" title={`Block ${msg.display_name}`} subtitle="You won’t see their messages in any group" onPress={() => { setSelectedMessage(null); ask(`Block ${msg.display_name}?`, 'You won’t see their messages in any of your groups. They aren’t told. You can unblock them in Groups → Blocked people.', 'Block', async () => { await blockPerson(msg.user_id); }); }} /> : null}
            {canDeleteMsg ? <ListRow icon="trash" destructive title="Delete message" onPress={() => { setSelectedMessage(null); ask('Delete this message?', msg.is_me ? 'It’s removed for everyone.' : 'It’s removed for everyone. A copy is kept for the ALLWARD team in case it needs reviewing.', 'Delete', () => deleteMessage(msg.id)); }} /> : null}
          </ListGroup>
        ) : null}
      </Sheet>

      <Sheet visible={!!mem} onClose={() => setSelectedMember(null)} title={mem?.display_name}>
        {mem ? (
          <>
            <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
              <Badge label={roleLabel(mem.role)} />
              {mem.shares.map((s) => <Badge key={s} label={METRIC_MAP[s]?.label ?? s} color={colors.accentText} />)}
            </View>
            <ListGroup>
              {myRole === 'owner' && mem.role === 'member' ? <ListRow icon="shield" title="Make admin" subtitle="Admins can invite, set goals, mute and remove members" onPress={() => { setSelectedMember(null); void run(() => setMemberRole(id, mem.user_id, 'admin')); }} /> : null}
              {myRole === 'owner' && mem.role === 'admin' ? <ListRow icon="user" title="Make member" onPress={() => { setSelectedMember(null); void run(() => setMemberRole(id, mem.user_id, 'member')); }} /> : null}
              {myRole === 'owner' ? <ListRow icon="crown" title="Make owner" subtitle="You become an admin" onPress={() => { setSelectedMember(null); ask(`Make ${mem.display_name} the owner?`, 'They’ll be able to delete the group and change anyone’s role. You become an admin.', 'Make owner', () => setMemberRole(id, mem.user_id, 'owner')); }} /> : null}
              {canMod && memMuted ? <ListRow icon="chat" title="Unmute" onPress={() => { setSelectedMember(null); void run(() => muteMember(id, mem.user_id, 0)); }} /> : null}
              {canMod && !memMuted ? MUTE_OPTIONS.map((o) => (
                <ListRow key={o.minutes} icon="mute" title={`Mute for ${o.label}`} subtitle="They can read but not send messages" onPress={() => { setSelectedMember(null); void run(() => muteMember(id, mem.user_id, o.minutes)); }} />
              )) : null}
              {canMod ? <ListRow icon="logout" destructive title="Remove from group" onPress={() => { setSelectedMember(null); ask(`Remove ${mem.display_name}?`, 'They leave the group and what they shared is removed. They could rejoin with a new code.', 'Remove', () => removeMember(id, mem.user_id, false)); }} /> : null}
              {canMod ? <ListRow icon="block" destructive title="Remove and don’t let them back" onPress={() => { setSelectedMember(null); ask(`Remove ${mem.display_name} for good?`, 'They leave the group and can’t join it again, even with a code.', 'Remove', () => removeMember(id, mem.user_id, true)); }} /> : null}
              <ListRow icon="flag" title="Report" subtitle="Sends it to the ALLWARD team to review" onPress={() => { setSelectedMember(null); report({ member: mem }); }} />
              <ListRow icon="block" title="Block" subtitle="You won’t see their messages" onPress={() => { setSelectedMember(null); ask(`Block ${mem.display_name}?`, 'You won’t see their messages in any of your groups. They aren’t told.', 'Block', () => blockPerson(mem.user_id)); }} />
            </ListGroup>
          </>
        ) : null}
      </Sheet>

      <ConfirmDialog visible={!!confirm} title={confirm?.title ?? ''} message={confirm?.message} confirmLabel={confirm?.label} destructive
        onCancel={() => setConfirm(null)}
        onConfirm={() => { const c = confirm; setConfirm(null); if (c) void run(c.run); }} />
    </Screen>
  );
}
