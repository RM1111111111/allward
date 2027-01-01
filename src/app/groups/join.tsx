import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Card, Screen, ScreenHeader, TextField } from '@/components';
import { formatInviteCode, kindLabel, normaliseInviteCode } from '@/features/groups/logic';
import { joinGroup, previewInvite, type InvitePreview } from '@/services/groups';
import { useTheme } from '@/theme/ThemeProvider';

const INVALID = 'That code isn’t valid. It may have expired, been used up or turned off. Ask for a new one.';

export default function JoinGroup() {
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ code?: string }>();
  const [text, setText] = useState(params.code ? formatInviteCode(String(params.code)) : '');
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const check = async () => {
    const c = normaliseInviteCode(text);
    if (!c) { setError('Codes have 8 letters and numbers, like ABCD-2345.'); return; }
    setBusy(true); setError(null);
    try {
      const p = await previewInvite(c);
      if (!p) setError(INVALID);
      else if (p.already_member) router.replace(`/groups/group?id=${p.group_id}` as never);
      else { setPreview(p); setCode(c); }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    if (!code) return;
    setBusy(true); setError(null);
    try {
      const id = await joinGroup(code);
      if (!id) { setError(INVALID); setPreview(null); return; }
      router.replace(`/groups/group?id=${id}&joined=1` as never);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header={<ScreenHeader title="Join a group" />}
      footer={preview ? <Button label={`Join ${preview.name}`} onPress={join} loading={busy} /> : <Button label="Check code" onPress={check} loading={busy} />}>
      {!preview ? (
        <>
          <TextField label="Invite code" icon="hash" value={text} onChangeText={(t) => { setText(t); setError(null); }} autoCapitalize="characters" autoCorrect={false} placeholder="ABCD-2345" maxLength={200} error={error} />
          <AppText variant="caption" tone="tertiary">Ask someone in the group for a code. Groups can’t be searched, so a code is the only way in.</AppText>
        </>
      ) : (
        <>
          <Card style={{ gap: spacing.sm }}>
            <AppText variant="heading">{preview.name}</AppText>
            <AppText tone="secondary">{kindLabel(preview.kind)} · {preview.member_count} {preview.member_count === 1 ? 'member' : 'members'}</AppText>
            {preview.description ? <AppText>{preview.description}</AppText> : null}
          </Card>
          <AppText tone="secondary">
            Joining shares your name with the group. Nothing else is shared until you turn it on, one item at a time, in the group’s sharing settings. You can leave whenever you like.
          </AppText>
          {error ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{error}</AppText> : null}
          <Button label="Use a different code" variant="ghost" onPress={() => { setPreview(null); setCode(null); }} />
        </>
      )}
    </Screen>
  );
}
