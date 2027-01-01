/**
 * Groups — talks to the database functions in
 * supabase/migrations/20270101000000_groups.sql. Every change goes through
 * those functions, which check the signed-in person's role, age and
 * membership. This file only calls them and turns their errors into messages.
 */
import { CLOUD_UNAVAILABLE_REASON } from '@/config/cloud';
import { friendlyError } from '@/features/account/errors';
import {
  groupErrorMessage, rowsToPublish, type AgeBand, type BoardEntry, type ChatMessage, type GoalProgress, type GroupKind,
  type InviteRow, type MetricId, type ReportReason, type Role,
} from '@/features/groups/logic';
import { useFocus, useGym, useHabits, useSession, useSports, useStudy } from '@/state';
import { getSupabase } from './supabase';

export const GROUPS_AVAILABLE = CLOUD_UNAVAILABLE_REASON === null;

export class GroupError extends Error {
  constructor(message: string, readonly code: string | null = null) {
    super(message);
  }
}

function toGroupError(err: unknown): GroupError {
  const e = err as { message?: string; code?: string } | null;
  const code = e?.message?.trim() ?? null;
  const known = groupErrorMessage(code);
  if (known) return new GroupError(known, code);
  return new GroupError(friendlyError(err), null);
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!GROUPS_AVAILABLE) throw new GroupError(CLOUD_UNAVAILABLE_REASON ?? 'Groups aren’t available in this build.');
  let data: unknown;
  let error: unknown;
  try {
    ({ data, error } = await getSupabase().rpc(fn, args));
  } catch (err) {
    throw toGroupError(err);
  }
  if (error) throw toGroupError(error);
  return data as T;
}

const first = <T>(rows: T[] | T | null): T | null => (Array.isArray(rows) ? rows[0] ?? null : rows);

// ───────────────────────── status and age ─────────────────────────
export interface GroupStatus {
  age_band: AgeBand;
  birth_year: number | null;
  groups_enabled: boolean;
  min_age: number;
  max_members: number;
}

export async function getGroupStatus(): Promise<GroupStatus> {
  const row = first(await rpc<GroupStatus[]>('my_group_status'));
  if (!row) throw new GroupError('Please sign in again.', 'not_signed_in');
  return row;
}

export const setBirthYear = (year: number) => rpc<AgeBand>('set_birth_year', { p_year: year });

// ───────────────────────── groups ─────────────────────────
export interface Group {
  id: string;
  name: string;
  kind: GroupKind;
  description: string;
  chat_enabled: boolean;
  leaderboard_enabled: boolean;
  created_at: string;
}

export interface MyGroup extends Group {
  role: Role;
  members: number;
}

/** The groups I'm in (row-level security returns only those). */
export async function listMyGroups(): Promise<MyGroup[]> {
  const me = useSession.getState().userId;
  const sb = getSupabase();
  const [{ data: groups, error: e1 }, { data: members, error: e2 }] = await Promise.all([
    sb.from('groups').select('id, name, kind, description, chat_enabled, leaderboard_enabled, created_at').order('created_at', { ascending: true }),
    sb.from('group_members').select('group_id, user_id, role'),
  ]).catch((err) => { throw toGroupError(err); });
  if (e1) throw toGroupError(e1);
  if (e2) throw toGroupError(e2);
  const rows = (members ?? []) as { group_id: string; user_id: string; role: Role }[];
  return ((groups ?? []) as Group[]).map((g) => ({
    ...g,
    role: rows.find((m) => m.group_id === g.id && m.user_id === me)?.role ?? 'member',
    members: rows.filter((m) => m.group_id === g.id).length,
  }));
}

export async function getGroup(id: string): Promise<MyGroup | null> {
  return (await listMyGroups()).find((g) => g.id === id) ?? null;
}

export const createGroup = (name: string, kind: GroupKind, description: string) =>
  rpc<string>('create_group', { p_name: name.trim(), p_kind: kind, p_description: description.trim() });

export const updateGroup = (id: string, patch: { name: string; description: string; chat: boolean; leaderboard: boolean }) =>
  rpc<null>('update_group', { p_group: id, p_name: patch.name.trim(), p_description: patch.description.trim(), p_chat: patch.chat, p_leaderboard: patch.leaderboard });

export const deleteGroup = (id: string) => rpc<null>('delete_group', { p_group: id });
export const leaveGroup = (id: string) => rpc<null>('leave_group', { p_group: id });

// ───────────────────────── invites ─────────────────────────
export const createInvite = (groupId: string, days: number, maxUses: number) =>
  rpc<string>('create_invite', { p_group: groupId, p_days: days, p_max_uses: maxUses });

export const revokeInvite = (code: string) => rpc<null>('revoke_invite', { p_code: code });

export async function listInvites(groupId: string): Promise<InviteRow[]> {
  const { data, error } = await getSupabase().from('group_invites').select('code, expires_at, max_uses, uses, revoked').eq('group_id', groupId).order('created_at', { ascending: false });
  if (error) throw toGroupError(error);
  return (data ?? []) as InviteRow[];
}

export interface InvitePreview {
  group_id: string;
  name: string;
  kind: GroupKind;
  description: string;
  member_count: number;
  already_member: boolean;
}

/** Null when the code isn't valid (the server doesn't say why, so codes can't be probed). */
export async function previewInvite(code: string): Promise<InvitePreview | null> {
  return first(await rpc<InvitePreview[]>('preview_invite', { p_code: code }));
}

/** The group's id, or null when the code isn't valid any more. */
export const joinGroup = (code: string) => rpc<string | null>('join_group', { p_code: code });

// ───────────────────────── members ─────────────────────────
export interface Member {
  user_id: string;
  display_name: string;
  role: Role;
  joined_at: string;
  muted_until: string | null;
  is_me: boolean;
  shares: MetricId[];
}

export const listMembers = (groupId: string) => rpc<Member[]>('group_member_list', { p_group: groupId });
export const removeMember = (groupId: string, userId: string, ban: boolean) => rpc<null>('remove_member', { p_group: groupId, p_user: userId, p_ban: ban });
export const setMemberRole = (groupId: string, userId: string, role: Role) => rpc<null>('set_member_role', { p_group: groupId, p_user: userId, p_role: role });
export const muteMember = (groupId: string, userId: string, minutes: number) => rpc<null>('mute_member', { p_group: groupId, p_user: userId, p_minutes: minutes });

// ───────────────────────── chat ─────────────────────────
export const listMessages = (groupId: string, before: string | null = null, limit = 50) =>
  rpc<ChatMessage[]>('group_chat', { p_group: groupId, p_before: before, p_limit: limit });

export const sendMessage = (groupId: string, body: string) => rpc<{ id: string; created_at: string }[]>('send_message', { p_group: groupId, p_body: body.trim() });
export const deleteMessage = (messageId: string) => rpc<null>('delete_message', { p_message: messageId });

// ───────────────────────── safety ─────────────────────────
export const reportContent = (args: { groupId: string | null; messageId: string | null; userId: string | null; reason: ReportReason; details: string }) =>
  rpc<string>('report_content', { p_group: args.groupId, p_message: args.messageId, p_user: args.userId, p_reason: args.reason, p_details: args.details.trim().slice(0, 500) });

export async function blockPerson(userId: string): Promise<void> {
  const me = useSession.getState().userId;
  if (!me) throw new GroupError('Please sign in again.', 'not_signed_in');
  const { error } = await getSupabase().from('user_blocks').upsert({ blocker: me, blocked: userId }, { onConflict: 'blocker,blocked', ignoreDuplicates: true });
  if (error) throw toGroupError(error);
}

export async function unblockPerson(userId: string): Promise<void> {
  const me = useSession.getState().userId;
  const { error } = await getSupabase().from('user_blocks').delete().eq('blocker', me ?? '').eq('blocked', userId);
  if (error) throw toGroupError(error);
}

export const listBlocked = () => rpc<{ user_id: string; display_name: string; created_at: string }[]>('blocked_people');

// ───────────────────────── sharing and progress ─────────────────────────
/** The metrics I share with each of my groups. */
export async function myShares(): Promise<{ group_id: string; metric: MetricId }[]> {
  const me = useSession.getState().userId;
  if (!me) return [];
  const { data, error } = await getSupabase().from('share_grants').select('group_id, metric').eq('user_id', me);
  if (error) throw toGroupError(error);
  return (data ?? []) as { group_id: string; metric: MetricId }[];
}

export const setShare = (groupId: string, metric: MetricId, on: boolean) => rpc<null>('set_share', { p_group: groupId, p_metric: metric, p_on: on });

/**
 * Sends this week's and last week's totals for the metrics I share with any
 * group. Worked out on the phone from my own records; nothing else leaves it.
 */
export async function publishMyTotals(now: Date = new Date()): Promise<number> {
  const shares = await myShares();
  if (!shares.length) return 0;
  const rows = rowsToPublish(shares.map((s) => s.metric), {
    studySessions: useStudy.getState().sessions,
    focusSessions: useFocus.getState().sessions,
    workouts: useGym.getState().workouts,
    sportSessions: useSports.getState().sessions,
    completions: useHabits.getState().completions,
  }, now);
  return rpc<number>('publish_metrics', { p_rows: rows });
}

export const groupBoard = (groupId: string, week: string) => rpc<BoardEntry[]>('group_board', { p_group: groupId, p_week: week });
export const groupGoals = (groupId: string) => rpc<GoalProgress[]>('group_goal_progress', { p_group: groupId });

export const createGoal = (groupId: string, g: { title: string; metric: MetricId; target: number; mode: 'together' | 'each'; starts: string; ends: string }) =>
  rpc<string>('create_group_goal', { p_group: groupId, p_title: g.title.trim(), p_metric: g.metric, p_target: g.target, p_mode: g.mode, p_starts: g.starts, p_ends: g.ends });

export const deleteGoal = (goalId: string) => rpc<null>('delete_group_goal', { p_goal: goalId });
