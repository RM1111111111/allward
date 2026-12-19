import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Button, Chip, ChipRow, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader, TimeField, Toggle, WeekdayPicker } from '@/components';
import { CATEGORY_INFO, WINDOW_DAYS, inQuietHours, type NotificationCategory, type PlannedReminder } from '@/features/reminders/logic';
import { FEATURES } from '@/features/registry/features';
import { useNotificationPermission } from '@/hooks/useNotificationPermission';
import { useReminderPlan } from '@/hooks/useReminderPlan';
import { useNow } from '@/hooks/useToday';
import { NOTIFICATIONS_SUPPORTED, sendTestNotification } from '@/services/notifier';
import { ensureNotificationPermission } from '@/services/reminders';
import { usePreferences } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { addDays, formatDayShort, formatTime, toDateKey, type DateKey } from '@/utilities/dates';

const ORDER: NotificationCategory[] = ['habits', 'planner', 'goals', 'study', 'training', 'sleep', 'money', 'timers', 'ai', 'groups'];
const BEDTIME_LEADS = [15, 30, 45, 60];

function featureNames(f: (typeof CATEGORY_INFO)[NotificationCategory]['feature']): string {
  const ids = f === null ? [] : Array.isArray(f) ? f : [f];
  return ids.map((id) => FEATURES.find((x) => x.id === id)?.name ?? id).join(' or ');
}

function whenLabel(r: PlannedReminder, today: DateKey): string {
  const d = new Date(r.at);
  const key = toDateKey(d);
  const day = key === today ? 'Today' : key === addDays(today, 1) ? 'Tomorrow' : formatDayShort(key);
  return `${day} · ${formatTime(d.getHours() * 60 + d.getMinutes())}`;
}

export default function NotificationSettings() {
  const { spacing } = useTheme();
  const { today } = useNow();
  const n = usePreferences((s) => s.notifications);
  const enabled = usePreferences((s) => s.enabledFeatures);
  const bedtime = usePreferences((s) => s.schedule.sleepStart);
  const set = usePreferences((s) => s.setNotifications);
  const setCat = usePreferences((s) => s.setNotificationCategory);
  const permission = useNotificationPermission();
  const plan = useReminderPlan();
  const [showAll, setShowAll] = useState(false);
  const [testMessage, setTestMessage] = useState<string | null>(null);

  const featureOn = (c: NotificationCategory) => {
    const f = CATEGORY_INFO[c].feature;
    return f !== null && (Array.isArray(f) ? f : [f]).some((id) => enabled.includes(id));
  };
  const toggleMaster = async (v: boolean) => {
    set({ enabled: v });
    if (v && permission.state === 'undetermined') await permission.request();
  };
  const test = async () => {
    const ok = await sendTestNotification();
    setTestMessage(ok ? 'Sent — it should appear in a couple of seconds.' : 'Couldn’t send: notifications aren’t allowed for ALLWARD yet.');
  };
  const shown = showAll ? plan : plan.slice(0, 5);

  return (
    <Screen header={<ScreenHeader largeTitle="Notifications" subtitle="Reminders are created on your phone. Nothing is sent to a server." />}>
      {!NOTIFICATIONS_SUPPORTED ? (
        <Notice icon="info" title="Delivered by the phone app" message="This web preview can’t send notifications. Everything you set here works in the ALLWARD app on your phone, and the list below shows what it would send." />
      ) : permission.state === 'denied' ? (
        <View style={{ gap: spacing.sm }}>
          <Notice tone="warning" icon="warning" title="Notifications are blocked" message="Your phone is blocking notifications from ALLWARD, so no reminders can arrive. Allow them in your phone’s settings." />
          <Button label="Open phone settings" variant="secondary" onPress={() => { void Linking.openSettings(); }} />
        </View>
      ) : permission.state === 'undetermined' && n.enabled ? (
        <View style={{ gap: spacing.sm }}>
          <Notice icon="bell" title="One more step" message="Your phone needs your permission before ALLWARD can send reminders." />
          <Button label="Allow notifications" icon="bell" onPress={() => { void permission.request(); }} />
        </View>
      ) : null}

      <ListGroup>
        <ListRow icon="bell" title="Allow notifications" subtitle={n.enabled ? undefined : 'All reminders are paused'} chevron={false} right={<Toggle value={n.enabled} onChange={(v) => { void toggleMaster(v); }} label="Allow notifications" />} />
      </ListGroup>

      {n.enabled ? (
        <>
          <SectionHeader title="Remind me about" />
          <ListGroup>
            {ORDER.map((c) => {
              const info = CATEGORY_INFO[c];
              const subtitle = !info.active ? info.detail : featureOn(c) ? info.detail : `Turn on ${featureNames(info.feature)} in Features to use this`;
              return <ListRow key={c} title={info.title} subtitle={subtitle} chevron={false} right={<Toggle value={n.categories[c]} onChange={(v) => setCat(c, v)} label={info.title} />} />;
            })}
          </ListGroup>
          <AppText variant="caption" tone="tertiary">Habit and event reminder times are set on each habit and event. Hiding a feature pauses its reminders; nothing is deleted.</AppText>

          <SectionHeader title="Reminders without a set time" />
          <TimeField label="Daily time" value={n.dailyMin} onChange={(v) => v !== null && set({ dailyMin: v })} />
          <AppText variant="caption" tone={inQuietHours(n.dailyMin, n.quietStart, n.quietEnd) ? 'warning' : 'tertiary'}>
            {inQuietHours(n.dailyMin, n.quietStart, n.quietEnd)
              ? 'This is inside your quiet hours, so these reminders won’t be sent. Pick a later time.'
              : 'Used for tasks due today, goal deadlines, assessments, matches without a start time, and payments.'}
          </AppText>

          {enabled.includes('sleep') && n.categories.sleep ? (
            <>
              <SectionHeader title="Bedtime reminder" />
              <ListGroup>
                <ListRow title="Wind-down reminder" subtitle={`Bedtime ${formatTime(bedtime)} · change it in Availability`} onPress={() => router.push('/settings/schedule')} chevron={false}
                  right={<Toggle value={n.bedtimeLeadMin !== null} onChange={(v) => { set({ bedtimeLeadMin: v ? 30 : null }); if (v) void ensureNotificationPermission(); }} label="Wind-down reminder" />} />
              </ListGroup>
              {n.bedtimeLeadMin !== null ? (
                <ChipRow>
                  {BEDTIME_LEADS.map((m) => <Chip key={m} label={`${m} min before`} selected={n.bedtimeLeadMin === m} onPress={() => set({ bedtimeLeadMin: m })} />)}
                </ChipRow>
              ) : null}
            </>
          ) : null}

          {enabled.includes('gym') && n.categories.training ? (
            <>
              <SectionHeader title="Workout reminder" />
              <ListGroup>
                <ListRow title="Remind me on training days" subtitle="Skipped if you’ve already logged a workout that day" chevron={false}
                  right={<Toggle value={n.workout !== null} onChange={(v) => { set({ workout: v ? { days: [1, 3, 5], timeMin: 17 * 60 } : null }); if (v) void ensureNotificationPermission(); }} label="Workout reminder" />} />
              </ListGroup>
              {n.workout ? (
                <>
                  <WeekdayPicker value={n.workout.days} onChange={(days) => n.workout && set({ workout: { ...n.workout, days } })} />
                  <TimeField label="Workout time" value={n.workout.timeMin} onChange={(v) => v !== null && n.workout && set({ workout: { ...n.workout, timeMin: v } })} />
                  {inQuietHours(n.workout.timeMin, n.quietStart, n.quietEnd) ? <AppText variant="caption" tone="warning">This is inside your quiet hours, so it won’t be sent.</AppText> : null}
                </>
              ) : null}
            </>
          ) : null}

          <SectionHeader title="Quiet hours" />
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}><TimeField label="From" value={n.quietStart} onChange={(v) => v !== null && set({ quietStart: v })} /></View>
            <View style={{ flex: 1 }}><TimeField label="Until" value={n.quietEnd} onChange={(v) => v !== null && set({ quietEnd: v })} /></View>
          </View>
          <AppText variant="caption" tone="tertiary">Reminders aren’t sent during quiet hours, except your bedtime reminder and timers you started. Set both times the same to turn quiet hours off.</AppText>

          <SectionHeader title="Coming up" />
          {plan.length ? (
            <>
              <AppText variant="caption" tone="tertiary">
                {plan.length} reminder{plan.length === 1 ? '' : 's'} in the next {WINDOW_DAYS} days{NOTIFICATIONS_SUPPORTED ? '' : ' (the phone app would send these)'}. Updated automatically as your plans change.
              </AppText>
              <ListGroup>
                {shown.map((r) => <ListRow key={r.id} title={r.title} subtitle={`${whenLabel(r, today)} · ${r.body}`} chevron={false} />)}
              </ListGroup>
              {plan.length > 5 ? <Button label={showAll ? 'Show fewer' : `Show all ${plan.length}`} variant="ghost" size="sm" onPress={() => setShowAll((v) => !v)} /> : null}
            </>
          ) : (
            <AppText variant="caption" tone="tertiary">Nothing scheduled yet. Add a reminder time to a habit or event, or turn on a reminder above.</AppText>
          )}

          {NOTIFICATIONS_SUPPORTED && permission.state === 'granted' ? (
            <View style={{ gap: spacing.xs }}>
              <Button label="Send a test notification" variant="secondary" icon="bell" onPress={() => { void test(); }} />
              {testMessage ? <AppText variant="caption" tone="tertiary" align="center">{testMessage}</AppText> : null}
            </View>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
