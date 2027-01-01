import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Badge, Button, EmptyState, ListGroup, ListRow, Screen, ScreenHeader, SectionHeader } from '@/components';
import { AiGate } from '@/features/ai/AiGate';
import { weakTopics } from '@/features/education/logic';
import { useEducation, useStudy } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDayShort, todayKey } from '@/utilities/dates';

const KIND_ICON = { text: 'notebook', pdf: 'book', image: 'image' } as const;

export default function StudyTools() {
  const { colors, spacing } = useTheme();
  const materials = useEducation((s) => s.materials);
  const generated = useEducation((s) => s.generated);
  const attempts = useEducation((s) => s.attempts);
  const examAnswers = useEducation((s) => s.examAnswers);
  const subjects = useStudy((s) => s.subjects);
  const weak = weakTopics(generated, attempts, examAnswers);

  return (
    <Screen header={<ScreenHeader largeTitle="AI Study Tools" subtitle="Turn your notes into summaries, quizzes, flashcards and practice exams." />}>
      <AiGate />
      <Button label="Add notes or a document" icon="plus" onPress={() => router.push('/education/add')} />
      {weak.length ? (
        <>
          <SectionHeader title="Topics to work on" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {weak.map((t) => <Badge key={t.topic} label={`${t.topic} · ${t.missed}/${t.asked} missed`} color={colors.warning} />)}
          </View>
          <AppText variant="caption" tone="tertiary">From your quiz and practice exam results. New quizzes can give these extra weight.</AppText>
        </>
      ) : null}
      <SectionHeader title="Your material" />
      {materials.length ? (
        <ListGroup>
          {materials.map((m) => {
            const made = generated.filter((g) => g.materialId === m.id).length;
            const subject = subjects.find((s) => s.id === m.subjectId);
            return (
              <ListRow
                key={m.id}
                icon={KIND_ICON[m.kind]}
                iconColor={subject?.color ?? colors.accentText}
                title={m.title}
                subtitle={[subject?.name, m.kind === 'pdf' ? 'PDF' : m.kind === 'image' ? 'Photo' : 'Notes', formatDayShort(todayKey(new Date(m.createdAt))), made ? `${made} made` : null].filter(Boolean).join(' · ')}
                onPress={() => router.push(`/education/material?id=${m.id}`)}
              />
            );
          })}
        </ListGroup>
      ) : (
        <EmptyState icon="graduation" title="No material yet" message="Paste class notes, or add a PDF or a photo of your notes. ALLWARD AI makes study material from it." />
      )}
      <AppText variant="caption" tone="tertiary">Your notes and documents stay on this phone and aren’t part of cloud backup. When you make something, that material is sent to Anthropic (the AI company behind Claude) for that one request and isn’t kept by ALLWARD. AI can make mistakes: check anything important against your course material.</AppText>
    </Screen>
  );
}
