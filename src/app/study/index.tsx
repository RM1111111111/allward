import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, BarChart, Button, Card, ComingLater, EmptyState, Icon, IconButton, ListGroup, ListRow, Screen, ScreenHeader, SectionHeader, StatsCard } from '@/components';
import { useStudy } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTicker } from '@/hooks/useTicker';
import { useTheme } from '@/theme/ThemeProvider';
import { averageGrade, dueCards, minutesBetween, minutesOn, studyStreak, upcomingAssessments, weekSeries } from '@/features/study/logic';
import { AssessmentRow, Dot, SessionRow } from '@/features/study/parts';
import { addDays, formatDuration, startOfWeek, WEEKDAY_LETTER, weekday } from '@/utilities/dates';
import { elapsedMs, formatClock } from '@/utilities/timer';
import { formatPercent, plural } from '@/utilities/format';
import { byDateDesc } from '@/state/helpers';

export default function StudyOverview() {
  const { colors, spacing } = useTheme();
  const { today } = useNow();
  const { subjects, sessions, assessments, decks, cards, active } = useStudy();
  const now = useTicker(!!active && active.timer.pausedAt === null);
  const weekStart = startOfWeek(today);
  const week = weekSeries(sessions, today);
  const maxWeek = Math.max(60, ...week.map((d) => d.minutes));
  const upcoming = upcomingAssessments(assessments, today).slice(0, 5);
  const recent = [...sessions].sort(byDateDesc((s) => s.date + s.createdAt)).slice(0, 5);
  const activeSubjects = subjects.filter((s) => !s.archived);
  const empty = !subjects.length && !sessions.length && !assessments.length && !decks.length;
  const subjectOf = (id: string | null) => subjects.find((s) => s.id === id);

  return (
    <Screen header={<ScreenHeader largeTitle="Study" right={<IconButton icon="plus" label="Log study time" variant="accent" onPress={() => router.push('/study/session')} />} />}>
      {active ? (
        <Card onPress={() => router.push('/study/timer')} accessibilityLabel="Open running study timer" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderColor: colors.accent }}>
          <Icon name="timer" size={22} color={colors.accentText} />
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong">{active.timer.pausedAt ? 'Timer paused' : 'Studying now'}</AppText>
            <AppText variant="caption" tone="secondary">{subjectOf(active.subjectId)?.name ?? 'No subject'}</AppText>
          </View>
          <AppText variant="title">{formatClock(elapsedMs(active.timer, now))}</AppText>
        </Card>
      ) : (
        <Button label="Start studying" icon="play" onPress={() => router.push('/study/timer')} />
      )}

      {empty ? (
        <EmptyState icon="book" title="Set up your subjects" message="Add the subjects you study, then time your sessions and track assignments, exams and grades." actionLabel="Add a subject" onAction={() => router.push('/study/subject-edit')} />
      ) : (
        <>
          <StatsCard items={[
            { value: formatDuration(minutesOn(sessions, today)), label: 'Today' },
            { value: formatDuration(minutesBetween(sessions, weekStart, addDays(weekStart, 6))), label: 'This week' },
            { value: String(studyStreak(sessions, today)), label: 'Day streak' },
          ]} />
          <Card style={{ gap: spacing.md }}>
            <AppText variant="label" tone="secondary">This week</AppText>
            <BarChart data={week.map((d) => ({ label: WEEKDAY_LETTER[weekday(d.date)], value: d.minutes / maxWeek, highlight: d.date === today }))} />
          </Card>

          <SectionHeader title="Upcoming" actionLabel="Add" onAction={() => router.push('/study/assessment')} />
          {upcoming.length ? (
            <View style={{ gap: spacing.sm }}>{upcoming.map((a) => <AssessmentRow key={a.id} a={a} subject={subjectOf(a.subjectId)} today={today} />)}</View>
          ) : (
            <AppText tone="secondary" variant="caption">No assignments or exams coming up. Add one to get a countdown.</AppText>
          )}
          {assessments.some((a) => a.done) ? <Button label="All assessments & grades" variant="ghost" size="sm" onPress={() => router.push('/study/assessments')} /> : null}

          <SectionHeader title="Subjects" actionLabel="Add" onAction={() => router.push('/study/subject-edit')} />
          {activeSubjects.length ? (
            <ListGroup>
              {activeSubjects.map((s) => {
                const mins = minutesBetween(sessions, weekStart, addDays(weekStart, 6), s.id);
                const avg = averageGrade(assessments.filter((a) => a.subjectId === s.id));
                return (
                  <ListRow key={s.id} title={s.name} onPress={() => router.push(`/study/subject?id=${s.id}`)}
                    subtitle={`${formatDuration(mins)} this week${s.weeklyTargetMin ? ` of ${formatDuration(s.weeklyTargetMin)}` : ''}${avg !== null ? ` · avg ${formatPercent(avg)}` : ''}`}
                    right={<Dot color={s.color} />} />
                );
              })}
            </ListGroup>
          ) : <AppText tone="secondary" variant="caption">Add subjects to see time and grades per subject.</AppText>}

          <SectionHeader title="Flashcards" actionLabel="New deck" onAction={() => router.push('/study/deck-edit')} />
          {decks.length ? (
            <ListGroup>
              {decks.map((d) => {
                const deckCards = cards.filter((c) => c.deckId === d.id);
                const due = dueCards(deckCards, today).length;
                return <ListRow key={d.id} icon="cards" iconColor={subjectOf(d.subjectId)?.color} title={d.name} subtitle={`${plural(deckCards.length, 'card')}${due ? ` · ${due} to review` : ''}`} onPress={() => router.push(`/study/deck?id=${d.id}`)} />;
              })}
            </ListGroup>
          ) : <AppText tone="secondary" variant="caption">Make flashcard decks and review them with spaced repetition — cards you find hard come back sooner.</AppText>}

          {recent.length ? (
            <>
              <SectionHeader title="Recent sessions" />
              <Card style={{ paddingVertical: spacing.sm }}>{recent.map((s) => <SessionRow key={s.id} s={s} subject={subjectOf(s.subjectId)} />)}</Card>
            </>
          ) : null}
        </>
      )}
      <AppText variant="caption" tone="tertiary">Tip: add your class timetable as repeating events in the Planner so your free time is accurate.</AppText>
      <ComingLater items={['AI quizzes, summaries & practice exams from your notes', 'Automatic revision plans']} />
    </Screen>
  );
}
