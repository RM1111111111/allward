import React, { useState } from 'react';
import { View } from 'react-native';
import { AppText, EmptyState, Screen, ScreenHeader, SegmentedControl, StatsCard } from '@/components';
import { router } from 'expo-router';
import { useStudy } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { averageGrade } from '@/features/study/logic';
import { AssessmentRow } from '@/features/study/parts';
import { formatPercent } from '@/utilities/format';

export default function Assessments() {
  const { spacing } = useTheme();
  const { today } = useNow();
  const [tab, setTab] = useState<'upcoming' | 'done'>('upcoming');
  const subjects = useStudy((s) => s.subjects);
  const all = useStudy((s) => s.assessments);
  const list = all.filter((a) => (tab === 'done' ? a.done : !a.done)).sort((a, b) => (tab === 'done' ? (a.due < b.due ? 1 : -1) : a.due < b.due ? -1 : 1));
  const avg = averageGrade(all);
  return (
    <Screen header={<ScreenHeader largeTitle="Assessments" />}>
      <StatsCard items={[{ value: String(all.filter((a) => !a.done).length), label: 'To do' }, { value: String(all.filter((a) => a.done).length), label: 'Completed' }, { value: avg !== null ? formatPercent(avg) : '—', label: 'Average grade' }]} />
      <SegmentedControl value={tab} onChange={setTab} options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'done', label: 'Completed' }]} />
      {list.length ? <View style={{ gap: spacing.sm }}>{list.map((a) => <AssessmentRow key={a.id} a={a} subject={subjects.find((s) => s.id === a.subjectId)} today={today} />)}</View>
        : <EmptyState icon="graduation" title={tab === 'done' ? 'Nothing completed yet' : 'Nothing coming up'} actionLabel="Add assessment" onAction={() => router.push('/study/assessment')} />}
      <AppText variant="caption" tone="tertiary">Grades are calculated from the marks you enter; they aren’t official results.</AppText>
    </Screen>
  );
}
