import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AppText, Button, Card, ListGroup, ListRow, Notice, Screen, ScreenHeader, TextField, goBack } from '@/components';
import { REPORT_REASONS, type ReportReason } from '@/features/groups/logic';
import { blockPerson, reportContent } from '@/services/groups';
import { useTheme } from '@/theme/ThemeProvider';

export default function Report() {
  const { colors, spacing } = useTheme();
  const p = useLocalSearchParams<{ group?: string; message?: string; user?: string; name?: string }>();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const name = p.name ? String(p.name) : null;

  const submit = async () => {
    if (!reason) { setError('Choose what’s wrong.'); return; }
    setBusy(true); setError(null);
    try {
      await reportContent({ groupId: p.group ? String(p.group) : null, messageId: p.message ? String(p.message) : null, userId: p.user ? String(p.user) : null, reason, details });
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const help = (
    <Notice icon="heart" title="If someone is in danger" message="Call 000 now (or your local emergency number). In Australia you can talk to Kids Helpline on 1800 55 1800 (ages 5–25) or Lifeline on 13 11 14, any time." />
  );

  if (sent) {
    return (
      <Screen header={<ScreenHeader title="Report sent" />} footer={<Button label="Done" onPress={() => goBack('/groups')} />}>
        <Card style={{ gap: spacing.sm }}>
          <AppText variant="heading">Thanks for telling us</AppText>
          <AppText tone="secondary">The ALLWARD team will review it{p.message ? ', with a copy of the message' : ''}. The person isn’t told who reported them.</AppText>
        </Card>
        {p.user && name && !blocked ? (
          <Button label={`Block ${name} too`} variant="secondary" icon="block" onPress={async () => { await blockPerson(String(p.user)).then(() => setBlocked(true)).catch((e) => setError(e.message)); }} />
        ) : null}
        {blocked ? <AppText tone="secondary">Blocked. You won’t see their messages.</AppText> : null}
        {error ? <AppText variant="caption" tone="danger">{error}</AppText> : null}
        {reason === 'self_harm' || reason === 'violence' || reason === 'sexual' || reason === 'underage' ? help : null}
      </Screen>
    );
  }

  return (
    <Screen header={<ScreenHeader title={p.message ? 'Report message' : name ? `Report ${name}` : 'Report'} />} footer={<Button label="Send report" onPress={submit} loading={busy} />}>
      <AppText tone="secondary">What’s wrong?</AppText>
      <ListGroup>
        {REPORT_REASONS.map((r) => (
          <ListRow key={r.value} title={r.label} onPress={() => setReason(r.value)} chevron={false}
            right={reason === r.value ? <AppText style={{ color: colors.accentText }} accessibilityLabel="Selected">✓</AppText> : undefined} />
        ))}
      </ListGroup>
      <TextField label="Anything else? (optional)" value={details} onChangeText={setDetails} maxLength={500} multiline placeholder="What happened?" />
      {error ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{error}</AppText> : null}
      {help}
    </Screen>
  );
}
