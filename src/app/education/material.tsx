import React, { useState } from 'react';
import { Image, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import {
  AppText, Button, Card, Chip, ChipRow, ConfirmDialog, IconButton, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader, Toggle,
} from '@/components';
import { AiGate, useAiBlocker } from '@/features/ai/AiGate';
import { aiErrorMessage, resetLabel } from '@/features/ai/logic';
import { docUri, readDocBase64 } from '@/features/education/docStorage';
import { bestAttempt, examTotal, TOOL_HINT, TOOL_LABEL, weakTopics } from '@/features/education/logic';
import type { StudyMaterial, StudyToolTask } from '@/features/education/types';
import { COUNTS } from '../../../supabase/functions/_shared/ai-tools-core.ts';
import { runAiTool } from '@/services/aiTools';
import { useEducation, useStudy } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDayShort, todayKey } from '@/utilities/dates';

const TASKS: StudyToolTask[] = ['summary', 'quiz', 'flashcards', 'practice_exam'];
const TASK_ICON = { summary: 'notebook', quiz: 'checklist', flashcards: 'cards', practice_exam: 'pen' } as const;
const COUNT_LABEL = { quiz: 'questions', flashcards: 'cards', practice_exam: 'questions' } as const;

/** The material as the AI tool expects it. Documents are read from this phone only when needed. */
async function materialSource(m: StudyMaterial): Promise<{ text?: string; file?: { mediaType: string; data: string } }> {
  if (m.kind === 'text') return { text: m.text ?? '' };
  const data = await readDocBase64(m.file!);
  return { file: { mediaType: m.kind === 'pdf' ? 'application/pdf' : 'image/jpeg', data } };
}

export default function MaterialScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing } = useTheme();
  const material = useEducation((s) => s.materials.find((m) => m.id === id));
  const allGenerated = useEducation((s) => s.generated);
  const attempts = useEducation((s) => s.attempts);
  const examAnswers = useEducation((s) => s.examAnswers);
  const { addGenerated, deleteMaterial } = useEducation.getState();
  const subjects = useStudy((s) => s.subjects);
  const blocked = useAiBlocker() !== null;
  const [task, setTask] = useState<StudyToolTask>('quiz');
  const [count, setCount] = useState<Record<string, number>>({ quiz: 10, flashcards: 20, practice_exam: 5 });
  const [useWeak, setUseWeak] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!material) return <Redirect href="/education" />;

  const subject = subjects.find((s) => s.id === material.subjectId);
  const generated = allGenerated.filter((g) => g.materialId === material.id);
  const weak = weakTopics(allGenerated, attempts, examAnswers, material.id);

  const make = async () => {
    setBusy(true);
    setError(null);
    try {
      const source = await materialSource(material);
      const res = await runAiTool({
        task, ...source, subject: subject?.name, count: task === 'summary' ? undefined : count[task],
        topics: useWeak && task !== 'summary' ? weak.map((w) => w.topic) : [],
      });
      if (!res.ok) { setError(aiErrorMessage(res.code, resetLabel(new Date()))); return; }
      const g = addGenerated(material.id, res.output);
      router.push(`/education/result?id=${g.id}`);
    } catch {
      setError('Couldn’t read that document on this phone. Try adding it again.');
    } finally {
      setBusy(false);
    }
  };

  const describe = (gid: string, t: StudyToolTask, n: number) => {
    if (t === 'quiz') {
      const best = bestAttempt(attempts, gid);
      return `${n} questions${best ? ` · best ${best.score}/${best.outOf}` : ''}`;
    }
    if (t === 'practice_exam') {
      const total = examTotal(examAnswers, gid);
      return `${n} questions${total.marked ? ` · ${total.score}/${total.outOf} on ${total.marked} marked` : ''}`;
    }
    if (t === 'flashcards') return `${n} cards`;
    return `${n} sections`;
  };

  return (
    <Screen
      header={(
        <ScreenHeader
          largeTitle={material.title}
          subtitle={[subject?.name, material.kind === 'pdf' ? 'PDF' : material.kind === 'image' ? 'Photo' : 'Notes', formatDayShort(todayKey(new Date(material.createdAt)))].filter(Boolean).join(' · ')}
          right={<IconButton icon="trash" label="Delete material" onPress={() => setConfirmDelete(true)} />}
        />
      )}
    >
      {material.kind === 'image' && material.file ? (
        <Image source={{ uri: docUri(material.file) }} accessibilityLabel="Photo of notes" style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 12, backgroundColor: colors.surface }} resizeMode="contain" />
      ) : material.kind === 'text' ? (
        <Card><AppText tone="secondary" numberOfLines={6}>{material.text}</AppText></Card>
      ) : null}

      <SectionHeader title="Make with ALLWARD AI" />
      <AiGate />
      <ListGroup>
        {TASKS.map((t) => (
          <ListRow
            key={t}
            icon={TASK_ICON[t]}
            iconColor={task === t ? colors.accentText : colors.textSecondary}
            title={TOOL_LABEL[t]}
            subtitle={TOOL_HINT[t]}
            chevron={false}
            right={task === t ? <AppText variant="caption" tone="accent">Selected</AppText> : undefined}
            onPress={() => setTask(t)}
          />
        ))}
      </ListGroup>
      {task !== 'summary' ? (
        <ChipRow>
          {COUNTS[task].map((n) => (
            <Chip key={n} label={`${n} ${COUNT_LABEL[task]}`} selected={count[task] === n} onPress={() => setCount({ ...count, [task]: n })} />
          ))}
        </ChipRow>
      ) : null}
      {weak.length && task !== 'summary' ? (
        <Toggle label={`Focus on weak topics (${weak.map((w) => w.topic).join(', ')})`} value={useWeak} onChange={setUseWeak} />
      ) : null}
      {error ? <Notice icon="warning" tone="warning" message={error} /> : null}
      <Button label={busy ? 'Making…' : `Make ${TOOL_LABEL[task].toLowerCase()}`} icon="sparkles" loading={busy} disabled={blocked} onPress={() => void make()} />
      <AppText variant="caption" tone="tertiary">Uses one AI message. Takes up to a minute for long documents.</AppText>

      {generated.length ? (
        <>
          <SectionHeader title="Made from this" />
          <ListGroup>
            {generated.map((g) => {
              const n = g.task === 'summary' ? g.result.sections.length : g.task === 'flashcards' ? g.result.cards.length : g.result.questions.length;
              return (
                <ListRow
                  key={g.id}
                  icon={TASK_ICON[g.task]}
                  title={`${TOOL_LABEL[g.task]}: ${g.result.title}`}
                  subtitle={`${describe(g.id, g.task, n)} · ${formatDayShort(todayKey(new Date(g.createdAt)))}`}
                  onPress={() => router.push(`/education/result?id=${g.id}`)}
                />
              );
            })}
          </ListGroup>
        </>
      ) : null}

      <ConfirmDialog
        visible={confirmDelete}
        title="Delete this material?"
        message="This deletes it from this phone, with everything made from it. Flashcards already saved to a Study deck are kept."
        confirmLabel="Delete"
        destructive
        onConfirm={() => { setConfirmDelete(false); deleteMaterial(material.id); router.back(); }}
        onCancel={() => setConfirmDelete(false)}
      />
    </Screen>
  );
}
