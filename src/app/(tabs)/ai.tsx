import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Icon, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader, type IconName } from '@/components';
import { FEATURE_MAP } from '@/features/registry/features';
import { usePreferences } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';

const TOOLS: { icon: IconName; name: string; desc: string }[] = [
  { icon: 'calendar', name: 'Plan my day', desc: 'A realistic plan inside your real free time' },
  { icon: 'trophy', name: 'Athlete schedule', desc: 'Study and gym around training and games' },
  { icon: 'book', name: 'Revision plan', desc: 'Sessions counted back from exam dates' },
  { icon: 'sparkles', name: 'Quiz from notes', desc: 'Questions grounded in your uploads' },
  { icon: 'layers', name: 'Flashcards', desc: 'Spaced repetition from any document' },
  { icon: 'pen', name: 'Practice exam', desc: 'Full papers with marking feedback' },
  { icon: 'target', name: 'Goal breakdown', desc: 'Milestones and tasks from a big goal' },
  { icon: 'chart', name: 'Weekly review', desc: 'What went well and what to adjust' },
];

export default function AI() {
  const { colors, radius, spacing } = useTheme();
  const perms = usePreferences((s) => s.aiPermissions);
  const enabled = usePreferences((s) => s.enabledFeatures);
  const readable = enabled.filter((id) => FEATURE_MAP[id].aiReadable);
  const allowed = readable.filter((id) => perms[id]);

  return (
    <Screen tabBarSpace glow header={<ScreenHeader back={false} largeTitle="ALLWARD AI" subtitle="An assistant that understands your whole life — with your permission." />}>
      <Notice icon="hourglass" title="In development · Phase 5" message="ALLWARD AI isn’t connected yet, so there’s no chat here. Nothing you’ve stored has been sent anywhere." />
      <SectionHeader title="Your control" />
      <ListGroup>
        <ListRow icon="shield" iconColor={colors.accentText} title="What AI can see" subtitle={`${allowed.length} of ${readable.length} enabled features allowed`} onPress={() => router.push('/settings/ai')} />
        <ListRow icon="check" title="You approve every change" subtitle="AI proposes. Nothing is created, moved or deleted until you approve it." chevron={false} />
      </ListGroup>
      <SectionHeader title="Planned tools" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.md }}>
        {TOOLS.map((t) => (
          <View key={t.name} style={{ width: '48.5%', padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, gap: spacing.sm, minHeight: 120 }} accessible accessibilityLabel={`${t.name}, planned. ${t.desc}`}>
            <Icon name={t.icon} size={20} color={colors.textSecondary} />
            <AppText variant="bodyStrong">{t.name}</AppText>
            <AppText variant="caption" tone="tertiary">{t.desc}</AppText>
          </View>
        ))}
      </View>
      <AppText variant="caption" tone="tertiary">AI scheduling will only place activities inside the free time ALLWARD calculates from your calendar — it can’t invent time you don’t have.</AppText>
    </Screen>
  );
}
