import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import {
  AppText, Button, ConfirmDialog, Icon, IconButton, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader,
  TAB_BAR_SPACE, type IconName,
} from '@/components';
import { ChatBubble, ProposalCard, ThinkingBubble } from '@/features/ai/ChatParts';
import { addProposal, dismissProposal } from '@/services/aiProposals';
import { AI_MAX_MESSAGE_CHARS, aiErrorMessage, QUICK_PROMPTS, remaining, resetLabel } from '@/features/ai/logic';
import { FEATURE_MAP } from '@/features/registry/features';
import { AI_AVAILABLE, askAllwardAi, fetchAiQuota } from '@/services/ai';
import { useAi, usePreferences, useSession } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { uuid } from '@/utilities/id';
import { CLOUD_UNAVAILABLE_REASON } from '@/config/cloud';

const HOW_IT_WORKS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'shield', title: 'You choose what it sees', text: 'Only a short summary from features you allow in AI permissions. Journal entries, notes and photos are never shared.' },
  { icon: 'cloud', title: 'Sent to answer, not kept', text: 'Your message and that summary go to Anthropic, the AI company behind Claude, to write the reply. ALLWARD doesn’t store your chats on its servers.' },
  { icon: 'lock', title: 'Your chat stays on this phone', text: 'Delete it any time. It isn’t part of cloud backup.' },
  { icon: 'check', title: 'You stay in charge', text: 'It suggests plans, tasks, habits and goals. Nothing is added unless you tap Add, and it can’t change or delete anything.' },
  { icon: 'info', title: 'Helpful, not a professional', text: 'AI can make mistakes. It isn’t medical, dietary or financial advice.' },
];

export default function AI() {
  const consentAt = useAi((s) => s.consentAt);
  return consentAt ? <Chat /> : <Intro />;
}

function AllowedSummary() {
  const { colors } = useTheme();
  const perms = usePreferences((s) => s.aiPermissions);
  const enabled = usePreferences((s) => s.enabledFeatures);
  const readable = enabled.filter((id) => FEATURE_MAP[id].aiReadable);
  const allowed = readable.filter((id) => perms[id]);
  return (
    <ListGroup>
      <ListRow
        icon="shield"
        iconColor={colors.accentText}
        title="What AI can see"
        subtitle={allowed.length ? allowed.map((id) => FEATURE_MAP[id].name).join(', ') : 'Nothing yet — it only sees what you type'}
        onPress={() => router.push('/settings/ai')}
      />
    </ListGroup>
  );
}

/** First visit: explain how it works and ask before anything is sent. */
function Intro() {
  const { colors, spacing } = useTheme();
  const giveConsent = useAi((s) => s.giveConsent);
  return (
    <Screen tabBarSpace glow header={<ScreenHeader back={false} largeTitle="ALLWARD AI" subtitle="A coach for your whole week: plans, study, training and habits." />}>
      <SectionHeader title="How it works" />
      <View style={{ gap: spacing.lg }}>
        {HOW_IT_WORKS.map((h) => (
          <View key={h.title} style={{ flexDirection: 'row', gap: spacing.md }}>
            <Icon name={h.icon} size={20} color={colors.accentText} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="bodyStrong">{h.title}</AppText>
              <AppText variant="caption" tone="secondary">{h.text}</AppText>
            </View>
          </View>
        ))}
      </View>
      <AllowedSummary />
      <Button label="Turn on ALLWARD AI" icon="sparkles" onPress={giveConsent} />
      <AppText variant="caption" tone="tertiary" align="center">Needs an ALLWARD account. Free accounts get a few messages a day.</AppText>
      <AiTools />
    </Screen>
  );
}

const TOOLS: { icon: IconName; title: string; subtitle: string; route: string }[] = [
  { icon: 'graduation', title: 'Study tools', subtitle: 'Summaries, quizzes, flashcards and practice exams from your notes', route: '/education' },
  { icon: 'chart', title: 'Weekly review', subtitle: 'What went well, what to watch, and next week', route: '/weekly-review' },
  { icon: 'camera', title: 'Food photo estimate', subtitle: 'Snap a meal, check the estimate, add it to your log', route: '/nutrition/photo' },
];

function AiTools() {
  const { colors } = useTheme();
  return (
    <>
      <SectionHeader title="Tools" />
      <ListGroup>
        {TOOLS.map((t) => <ListRow key={t.route} icon={t.icon} iconColor={colors.accentText} title={t.title} subtitle={t.subtitle} onPress={() => router.push(t.route as never)} />)}
      </ListGroup>
    </>
  );
}

function Chat() {
  const { colors, radius, spacing, typography } = useTheme();
  const messages = useAi((s) => s.messages);
  const quota = useAi((s) => s.quota);
  const { add, patch, remove, clearChat, setQuota } = useAi.getState();
  const status = useSession((s) => s.status);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);

  const signedIn = status === 'signedIn';
  const left = remaining(quota, new Date());
  const canSend = AI_AVAILABLE && signedIn && !sending && left !== 0;

  useFocusEffect(useCallback(() => {
    let live = true;
    void fetchAiQuota().then((q) => { if (live && q) setQuota(q); });
    return () => { live = false; };
    // `status` is a deliberate trigger: the allowance is fetched again after each reply.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setQuota, status]));

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || sending) return;
    if (text.length > AI_MAX_MESSAGE_CHARS) { setError(aiErrorMessage('message_too_long')); return; }
    const history = useAi.getState().messages;
    const mine = { id: uuid(), role: 'user' as const, text, at: new Date().toISOString() };
    add(mine);
    setDraft('');
    setError(null);
    setSending(true);
    const res = await askAllwardAi(history, text);
    if (res.quota) setQuota(res.quota);
    if (res.ok) {
      add({ id: uuid(), role: 'assistant', text: res.reply, at: new Date().toISOString(), truncated: res.truncated || undefined, proposals: res.proposals.length ? res.proposals : undefined });
    } else {
      patch(mine.id, { failed: true });
      setError(aiErrorMessage(res.code, resetLabel(new Date())));
    }
    setSending(false);
  };

  const retry = (id: string, text: string) => {
    remove(id);
    void send(text);
  };

  const allowanceText = left === null ? null
    : left === 0 ? `No messages left today · more ${resetLabel(new Date())}`
    : `${left} of ${quota!.limit} messages left today`;

  return (
    <Screen
      scroll={false}
      contentStyle={{ paddingBottom: 0, gap: 0 }}
      header={(
        <ScreenHeader
          back={false}
          title="ALLWARD AI"
          right={(
            <View style={{ flexDirection: 'row' }}>
              <IconButton icon="shield" label="What AI can see" onPress={() => router.push('/settings/ai')} />
              <IconButton icon="edit" label="New chat" disabled={!messages.length || sending} onPress={() => setConfirmClear(true)} />
            </View>
          )}
        />
      )}
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
        <ScrollView
          ref={scroller}
          style={{ flex: 1 }}
          contentContainerStyle={{ gap: spacing.lg, paddingVertical: spacing.md }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })}
        >
          {!AI_AVAILABLE ? <Notice icon="monitor" title="Works in the phone app" message={CLOUD_UNAVAILABLE_REASON ?? aiErrorMessage('unavailable')} /> : null}
          {AI_AVAILABLE && status === 'signedOut' ? (
            <View style={{ gap: spacing.md }}>
              <Notice icon="user" title="Sign in to chat" message="ALLWARD AI needs an account so your daily messages can be counted. Your chat itself stays on this phone." />
              <Button label="Sign in or create an account" variant="secondary" onPress={() => router.push('/sign-in')} />
            </View>
          ) : null}
          {messages.length === 0 ? (
            <View style={{ gap: spacing.md, paddingTop: spacing.lg }}>
              <AppText variant="title">What can I help with?</AppText>
              <AppText tone="secondary">Ask about your plans, study, training, sleep or habits. I only see what you’ve allowed.</AppText>
              <View style={{ gap: spacing.sm }}>
                {QUICK_PROMPTS.map((q) => (
                  <Pressable
                    key={q.label}
                    disabled={!canSend}
                    onPress={() => void send(q.prompt)}
                    accessibilityRole="button"
                    accessibilityLabel={q.label}
                    style={({ pressed }) => ({ padding: spacing.lg, borderRadius: radius.lg, backgroundColor: pressed ? colors.surfacePressed : colors.surface, opacity: canSend ? 1 : 0.5, gap: 2 })}
                  >
                    <AppText variant="bodyStrong">{q.label}</AppText>
                    <AppText variant="caption" tone="secondary">{q.prompt}</AppText>
                  </Pressable>
                ))}
              </View>
              <AiTools />
            </View>
          ) : (
            messages.map((m) => (
              <View key={m.id} style={{ gap: spacing.sm }}>
                <ChatBubble message={m} onRetry={canSend ? () => retry(m.id, m.text) : undefined} />
                {m.proposals?.map((p) => (
                  <ProposalCard
                    key={p.id}
                    proposal={p}
                    onDismiss={() => dismissProposal(m.id, p.id)}
                    onAdd={() => {
                      const r = addProposal(m.id, p.id);
                      if (!r.ok) setError(r.reason === 'in_past' ? 'That time has already passed. Ask for a new time.' : r.reason === 'feature_off' ? 'Turn that feature on in Settings first.' : null);
                      else setError(null);
                    }}
                  />
                ))}
              </View>
            ))
          )}
          {sending ? <ThinkingBubble /> : null}
          {error ? <Notice icon="warning" tone="warning" message={error} /> : null}
        </ScrollView>

        <View style={{ paddingTop: spacing.sm, paddingBottom: keyboard ? spacing.md : TAB_BAR_SPACE - 8, gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, paddingLeft: spacing.lg, paddingRight: 4, paddingVertical: 4 }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={canSend || sending ? 'Message ALLWARD AI' : 'Chat unavailable'}
              placeholderTextColor={colors.textTertiary}
              editable={AI_AVAILABLE && signedIn && left !== 0}
              multiline
              maxLength={AI_MAX_MESSAGE_CHARS}
              accessibilityLabel="Message ALLWARD AI"
              style={[typography.body, { flex: 1, color: colors.text, maxHeight: 120, paddingVertical: spacing.sm + 2 }]}
            />
            <IconButton icon="arrowUp" label="Send" variant="accent" size={40} disabled={!canSend || !draft.trim()} onPress={() => void send(draft)} />
          </View>
          <AppText variant="caption" tone="tertiary" align="center">
            {[allowanceText, 'AI can make mistakes.'].filter(Boolean).join(' · ')}
          </AppText>
        </View>
      </KeyboardAvoidingView>

      <ConfirmDialog
        visible={confirmClear}
        title="Start a new chat?"
        message="This deletes the current conversation from this phone."
        confirmLabel="Delete chat"
        destructive
        onConfirm={() => { clearChat(); setError(null); setConfirmClear(false); }}
        onCancel={() => setConfirmClear(false)}
      />
    </Screen>
  );
}
