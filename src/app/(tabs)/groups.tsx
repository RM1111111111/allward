import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Card, Icon, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader, type IconName } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';

const TYPES = ['School', 'University', 'Study', 'Sport team', 'Fitness', 'Business', 'Friends', 'Tutoring', 'Custom'];
const PRINCIPLES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'lock', title: 'Private by default', text: 'Groups are invite-only. Nothing is shared until you choose to.' },
  { icon: 'sliders', title: 'You pick each metric', text: 'Share study hours with your study group without sharing anything else.' },
  { icon: 'shield', title: 'Admins can’t see your records', text: 'Group roles control the group, never your private data.' },
  { icon: 'heart', title: 'No harmful rankings', text: 'No leaderboards on body weight, calories or other sensitive health data.' },
];

export default function Groups() {
  const { colors, spacing } = useTheme();
  return (
    <Screen tabBarSpace header={<ScreenHeader back={false} largeTitle="Groups" subtitle="Accountability with the people who matter." />}>
      <Notice icon="hourglass" title="In development · Phase 6" message="Groups need secure cloud accounts, so they arrive after the backend is connected. Here’s how they’ll work." />
      <SectionHeader title="How sharing will work" />
      <ListGroup>
        {PRINCIPLES.map((p) => <ListRow key={p.title} icon={p.icon} iconColor={colors.accentText} title={p.title} subtitle={p.text} />)}
      </ListGroup>
      <SectionHeader title="Planned group types" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {TYPES.map((t) => (
          <View key={t} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.surface }}>
            <AppText variant="caption" tone="secondary">{t}</AppText>
          </View>
        ))}
      </View>
      <SectionHeader title="Also coming" />
      <Card style={{ gap: spacing.md }}>
        {['Shared goals and group challenges', 'Accountability partners', 'Optional, opt-in leaderboards', 'Shared resources and group chat', 'Reporting, blocking and moderation'].map((s) => (
          <View key={s} style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
            <Icon name="check" size={16} color={colors.textTertiary} />
            <AppText style={{ flex: 1 }}>{s}</AppText>
          </View>
        ))}
      </Card>
      <ListGroup>
        <ListRow icon="flag" title="Challenges" subtitle="Personal and group challenges" onPress={() => router.push('/feature/challenges')} />
      </ListGroup>
    </Screen>
  );
}
