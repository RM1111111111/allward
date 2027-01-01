import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { AppText, Badge, Button, Card, ConfirmDialog, Icon, IconButton, Notice, Screen, ScreenHeader, SectionHeader, TextField } from '@/components';
import { AiGate, useAiBlocker } from '@/features/ai/AiGate';
import { aiErrorMessage, resetLabel } from '@/features/ai/logic';
import { examTotal, scoreQuiz, TOOL_LABEL } from '@/features/education/logic';
import type { Flashcards, Generated, PracticeExam, Quiz, StudySummary } from '@/features/education/types';
import { runAiTool } from '@/services/aiTools';
import { useEducation, useStudy } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { todayKey } from '@/utilities/dates';

export default function ResultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const g = useEducation((s) => s.generated.find((x) => x.id === id));
  const material = useEducation((s) => s.materials.find((m) => m.id === g?.materialId));
  const deleteGenerated = useEducation((s) => s.deleteGenerated);
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!g) return <Redirect href="/education" />;

  return (
    <Screen
      header={(
        <ScreenHeader
          largeTitle={g.result.title}
          subtitle={[TOOL_LABEL[g.task], material?.title].filter(Boolean).join(' · ')}
          right={<IconButton icon="trash" label={`Delete ${TOOL_LABEL[g.task].toLowerCase()}`} onPress={() => setConfirmDelete(true)} />}
        />
      )}
    >
      {g.result.note ? <Notice icon="info" message={g.result.note} /> : null}
      {g.task === 'summary' ? <SummaryView summary={g.result} /> : null}
      {g.task === 'quiz' ? <QuizView generated={g} quiz={g.result} /> : null}
      {g.task === 'flashcards' ? <FlashcardsView generated={g} cards={g.result} subjectId={material?.subjectId ?? null} /> : null}
      {g.task === 'practice_exam' ? <ExamView generated={g} exam={g.result} subject={useStudy.getState().subjects.find((s) => s.id === material?.subjectId)?.name} /> : null}
      <AppText variant="caption" tone="tertiary">Made by ALLWARD AI from your material. AI can make mistakes: check anything important against your course notes.</AppText>
      <ConfirmDialog
        visible={confirmDelete}
        title={`Delete this ${TOOL_LABEL[g.task].toLowerCase()}?`}
        message="Your results for it are deleted too. Cards saved to a Study deck are kept."
        confirmLabel="Delete"
        destructive
        onConfirm={() => { setConfirmDelete(false); deleteGenerated(g.id); router.back(); }}
        onCancel={() => setConfirmDelete(false)}
      />
    </Screen>
  );
}

function SummaryView({ summary }: { summary: StudySummary }) {
  const { spacing } = useTheme();
  return (
    <>
      {summary.overview ? <AppText>{summary.overview}</AppText> : null}
      {summary.sections.map((s, i) => (
        <Card key={i} style={{ gap: spacing.sm }}>
          <AppText variant="bodyStrong">{s.heading}</AppText>
          {s.points.map((p, j) => <AppText key={j} tone="secondary">• {p}</AppText>)}
        </Card>
      ))}
      {summary.keyTerms.length ? (
        <>
          <SectionHeader title="Key terms" />
          <Card style={{ gap: spacing.md }}>
            {summary.keyTerms.map((k, i) => (
              <View key={i} style={{ gap: 2 }}>
                <AppText variant="bodyStrong">{k.term}</AppText>
                <AppText variant="caption" tone="secondary">{k.meaning}</AppText>
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </>
  );
}

function QuizView({ generated, quiz }: { generated: Generated; quiz: Quiz }) {
  const { colors, radius, spacing } = useTheme();
  const addAttempt = useEducation((s) => s.addAttempt);
  const attempts = useEducation((s) => s.attempts).filter((a) => a.generatedId === generated.id);
  const [answers, setAnswers] = useState<number[]>(() => quiz.questions.map(() => -1));
  const [checked, setChecked] = useState(false);
  const result = scoreQuiz(quiz, answers);
  const answered = answers.filter((a) => a >= 0).length;

  const check = () => {
    addAttempt({ generatedId: generated.id, answers, ...result });
    setChecked(true);
  };

  return (
    <>
      {attempts.length ? <AppText variant="caption" tone="secondary">Tried {attempts.length}× · best {Math.max(...attempts.map((a) => a.score))}/{quiz.questions.length}</AppText> : null}
      {checked ? (
        <Card tint={colors.surfaceRaised} style={{ gap: spacing.xs }}>
          <AppText variant="title">{result.score} / {result.outOf}</AppText>
          <AppText tone="secondary">{result.score === result.outOf ? 'Perfect. Nice work.' : 'Read the explanations below, then try again.'}</AppText>
        </Card>
      ) : null}
      {quiz.questions.map((q, i) => (
        <Card key={i} style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
            <AppText variant="caption" tone="tertiary">Question {i + 1}</AppText>
            <Badge label={q.topic} />
          </View>
          <AppText variant="bodyStrong">{q.question}</AppText>
          {q.options.map((o, j) => {
            const chosen = answers[i] === j;
            const correct = j === q.answerIndex;
            const border = checked ? (correct ? colors.accent : chosen ? colors.danger : colors.border) : chosen ? colors.accent : colors.border;
            return (
              <Pressable
                key={j}
                disabled={checked}
                onPress={() => setAnswers(answers.map((a, k) => (k === i ? j : a)))}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen, disabled: checked }}
                accessibilityLabel={`${o}${checked && correct ? ', correct answer' : ''}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: border }}
              >
                <Icon name={checked ? (correct ? 'circleCheck' : chosen ? 'close' : 'circle') : chosen ? 'circleCheck' : 'circle'} size={18} color={border === colors.border ? colors.textTertiary : border} />
                <AppText style={{ flex: 1 }}>{o}</AppText>
              </Pressable>
            );
          })}
          {checked && q.explanation ? <AppText variant="caption" tone="secondary">{q.explanation}</AppText> : null}
        </Card>
      ))}
      {checked ? (
        <Button label="Try again" icon="reset" variant="secondary" onPress={() => { setAnswers(quiz.questions.map(() => -1)); setChecked(false); }} />
      ) : (
        <Button label={answered < quiz.questions.length ? `Check answers (${answered}/${quiz.questions.length} answered)` : 'Check answers'} icon="check" disabled={answered === 0} onPress={check} />
      )}
    </>
  );
}

function FlashcardsView({ generated, cards, subjectId }: { generated: Generated; cards: Flashcards; subjectId: string | null }) {
  const { spacing } = useTheme();
  const deck = useStudy((s) => s.decks.find((d) => d.id === generated.deckId));
  const setDeck = useEducation((s) => s.setDeck);
  const [shown, setShown] = useState<Set<number>>(new Set());

  const save = () => {
    const { addDeck, addCard } = useStudy.getState();
    const d = addDeck({ name: cards.title, subjectId });
    const today = todayKey();
    cards.cards.forEach((c) => addCard(d.id, c.front, c.back, today));
    setDeck(generated.id, d.id);
  };

  return (
    <>
      {deck ? (
        <Button label={`Open “${deck.name}” deck`} icon="cards" onPress={() => router.push(`/study/deck?id=${deck.id}`)} />
      ) : (
        <Button label={`Save ${cards.cards.length} cards to a Study deck`} icon="plus" onPress={save} />
      )}
      <AppText variant="caption" tone="tertiary">In a deck, cards come back for review on a spaced schedule. Tap a card here to see the answer.</AppText>
      {cards.cards.map((c, i) => (
        <Card key={i} onPress={() => setShown((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; })} accessibilityLabel={`Card: ${c.front}`} style={{ gap: spacing.sm }}>
          <AppText variant="bodyStrong">{c.front}</AppText>
          {shown.has(i) ? <AppText tone="secondary">{c.back}</AppText> : <AppText variant="caption" tone="tertiary">Tap to show answer</AppText>}
        </Card>
      ))}
    </>
  );
}

function ExamView({ generated, exam, subject }: { generated: Generated; exam: PracticeExam; subject?: string }) {
  const answers = useEducation((s) => s.examAnswers).filter((a) => a.generatedId === generated.id);
  const total = examTotal(answers, generated.id);
  const marksAvailable = exam.questions.reduce((n, q) => n + q.marks, 0);
  return (
    <>
      <AppText tone="secondary">{exam.questions.length} questions · {marksAvailable} marks · suggested time {exam.minutes} min</AppText>
      {total.marked ? <AppText variant="bodyStrong">So far: {total.score}/{total.outOf} on {total.marked} marked question{total.marked === 1 ? '' : 's'}</AppText> : null}
      <AiGate />
      {exam.questions.map((q, i) => <ExamQuestionCard key={i} generatedId={generated.id} index={i} exam={exam} subject={subject} />)}
    </>
  );
}

function ExamQuestionCard({ generatedId, index, exam, subject }: { generatedId: string; index: number; exam: PracticeExam; subject?: string }) {
  const { spacing } = useTheme();
  const q = exam.questions[index];
  const saved = useEducation((s) => s.examAnswers.find((a) => a.generatedId === generatedId && a.index === index));
  const saveExamAnswer = useEducation((s) => s.saveExamAnswer);
  const blocked = useAiBlocker() !== null;
  const [draft, setDraft] = useState(saved?.answer ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const changed = draft.trim() !== (saved?.answer ?? '').trim();

  const mark = async () => {
    setBusy(true);
    setError(null);
    const res = await runAiTool({ task: 'mark_answer', question: q.question, guide: q.guide, marks: q.marks, answer: draft.trim(), subject });
    setBusy(false);
    if (!res.ok) { setError(aiErrorMessage(res.code, resetLabel(new Date()))); return; }
    saveExamAnswer({ generatedId, index, answer: draft.trim(), marking: res.output.result });
  };

  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
        <AppText variant="caption" tone="tertiary">Question {index + 1} · {q.marks} mark{q.marks === 1 ? '' : 's'}</AppText>
        <Badge label={q.topic} />
      </View>
      <AppText variant="bodyStrong">{q.question}</AppText>
      <TextField
        value={draft}
        onChangeText={(t) => { setDraft(t); setError(null); }}
        placeholder="Write your answer"
        multiline
        maxLength={4000}
        accessibilityLabel={`Your answer to question ${index + 1}`}
        style={{ minHeight: q.kind === 'extended' ? 140 : 70 }}
      />
      {error ? <AppText variant="caption" tone="warning">{error}</AppText> : null}
      <Button
        label={saved?.marking && !changed ? 'Marked' : 'Mark my answer'}
        icon="sparkles"
        size="md"
        loading={busy}
        disabled={blocked || !draft.trim() || (!!saved?.marking && !changed)}
        onPress={() => void mark()}
      />
      {saved?.marking ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="bodyStrong">{saved.marking.score} / {saved.marking.outOf}</AppText>
          <AppText variant="caption" tone="tertiary">AI feedback — not an official mark</AppText>
          {saved.marking.strengths.map((s, i) => <AppText key={`s${i}`} variant="caption" tone="secondary">✓ {s}</AppText>)}
          {saved.marking.improve.map((s, i) => <AppText key={`i${i}`} variant="caption" tone="secondary">→ {s}</AppText>)}
          {saved.marking.modelAnswer ? (
            <>
              <AppText variant="label" tone="secondary" style={{ marginTop: spacing.xs }}>Model answer</AppText>
              <AppText variant="caption" tone="secondary">{saved.marking.modelAnswer}</AppText>
            </>
          ) : null}
        </View>
      ) : null}
      <Button label={showGuide ? 'Hide marking guide' : 'Show marking guide'} variant="ghost" size="sm" full={false} onPress={() => setShowGuide(!showGuide)} />
      {showGuide ? <AppText variant="caption" tone="secondary">{q.guide}</AppText> : null}
    </Card>
  );
}
