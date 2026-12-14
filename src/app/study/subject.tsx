import React from 'react';
import { View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Card, IconButton, ProgressRow, Screen, ScreenHeader, SectionHeader, StatsCard } from '@/components';
import { useStudy } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { averageGrade, minutesBetween } from '@/features/study/logic';
import { AssessmentRow, SessionRow } from '@/features/study/parts';
import { addDays, formatDuration, startOfWeek } from '@/utilities/dates';
import { formatPercent } from '@/utilities/format';
import { byDateDesc } from '@/state/helpers';

export default function SubjectDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { spacing } = useTheme();
  const { today } = useNow();
  const subject = useStudy((s) => s.subjects.find((x) => x.id === id));
  const sessions = useStudy((s) => s.sessions).filter((x) => x.subjectId === id);
  const assessments = useStudy((s) => s.assessments).filter((x) => x.subjectId === id);
  if (!subject) return <Redirect href="/study" />;
  const ws = startOfWeek(today);
  const week = minutesBetween(sessions, ws, addDays(ws, 6));
  const total = minutesBetween(sessions, '0000-01-01', '9999-12-31');
  const avg = averageGrade(assessments);
  const upcoming = assessments.filter((a) => !a.done).sort((a, b) => (a.due < b.due ? -1 : 1));
  const done = assessments.filter((a) => a.done).sort(byDateDesc((a) => a.due));

  return (
    <Screen header={<ScreenHeader largeTitle={subject.name} right={<IconButton icon="edit" label="Edit subject" onPress={() => router.push(`/study/subject-edit?id=${subject.id}`)} />} />}>
      <StatsCard items={[
        { value: formatDuration(week), label: 'This week' },
        { value: formatDuration(total), label: 'All time' },
        { value: avg !== null ? formatPercent(avg) : '—', label: 'Average grade' },
      ]} />
      {subject.weeklyTargetMin ? (
        <Card><ProgressRow label="Weekly target" detail={`${formatDuration(week)} / ${formatDuration(subject.weeklyTargetMin)}`} ratio={week / subject.weeklyTargetMin} color={subject.color} overColor={subject.color} /></Card>
      ) : null}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="Study now" icon="play" size="md" style={{ flex: 1 }} onPress={() => { const st = useStudy.getState(); if (!st.active) st.startTimer(subject.id); router.push('/study/timer'); }} />
        <Button label="Log time" icon="plus" size="md" variant="secondary" style={{ flex: 1 }} onPress={() => router.push(`/study/session?subject=${subject.id}`)} />
      </View>
      <SectionHeader title="Upcoming" actionLabel="Add" onAction={() => router.push(`/study/assessment?subject=${subject.id}`)} />
      {upcoming.length ? <View style={{ gap: spacing.sm }}>{upcoming.map((a) => <AssessmentRow key={a.id} a={a} subject={subject} today={today} />)}</View> : <AppText variant="caption" tone="secondary">Nothing due.</AppText>}
      {done.length ? (
        <>
          <SectionHeader title="Completed & grades" />
          <View style={{ gap: spacing.sm }}>{done.map((a) => <AssessmentRow key={a.id} a={a} subject={subject} today={today} />)}</View>
        </>
      ) : null}
      {sessions.length ? (
        <>
          <SectionHeader title="Sessions" />
          <Card style={{ paddingVertical: spacing.sm }}>{[...sessions].sort(byDateDesc((s) => s.date + s.createdAt)).slice(0, 20).map((s) => <SessionRow key={s.id} s={s} subject={subject} />)}</Card>
        </>
      ) : null}
    </Screen>
  );
}
