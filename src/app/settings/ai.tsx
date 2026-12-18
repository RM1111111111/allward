import React, { useState } from 'react';
import { router } from 'expo-router';
import { AppText, ConfirmDialog, Icon, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader, Toggle } from '@/components';
import { AI_SUMMARISED } from '@/features/ai/context';
import { FEATURE_MAP, FEATURES } from '@/features/registry/features';
import { useAi, usePreferences } from '@/state';

export default function AIPermissions() {
  const enabled = usePreferences((s) => s.enabledFeatures);
  const perms = usePreferences((s) => s.aiPermissions);
  const set = usePreferences((s) => s.setAiPermission);
  const consentAt = useAi((s) => s.consentAt);
  const chatCount = useAi((s) => s.messages.length);
  const [confirm, setConfirm] = useState<'clear' | 'off' | null>(null);
  const readable = enabled.filter((id) => FEATURE_MAP[id].aiReadable);
  const neverReadable = FEATURES.filter((f) => !f.aiReadable && enabled.includes(f.id));

  const subtitle = (id: (typeof readable)[number]) => {
    const f = FEATURE_MAP[id];
    if (!AI_SUMMARISED.includes(id)) return 'Not read yet — nothing from here is sent';
    return f.sensitive ? 'Sensitive — off unless you turn it on' : undefined;
  };

  return (
    <Screen header={<ScreenHeader largeTitle="AI permissions" subtitle="Choose what ALLWARD AI may read." />}>
      <Notice message="Everything starts switched off. With each message, ALLWARD AI gets a short summary from the features you allow here — names, dates and totals, never your notes. Turning one off stops it being sent straight away." />
      {readable.length === 0 ? <AppText tone="secondary">None of your enabled features can be shared with AI.</AppText> : (
        <ListGroup>
          {readable.map((id) => {
            const f = FEATURE_MAP[id];
            return (
              <ListRow key={id} icon={f.icon} iconColor={f.color} title={f.name} subtitle={subtitle(id)} chevron={false}
                right={<Toggle value={!!perms[id]} onChange={(v) => set(id, v)} label={`Allow AI to read ${f.name}`} />} />
            );
          })}
        </ListGroup>
      )}
      {neverReadable.length ? (
        <>
          <SectionHeader title="Never shared with AI" />
          <ListGroup>
            {neverReadable.map((f) => <ListRow key={f.id} icon={f.icon} title={f.name} chevron={false} right={<Icon name="lock" size={16} />} />)}
          </ListGroup>
        </>
      ) : null}

      <SectionHeader title="ALLWARD AI" />
      <ListGroup>
        {consentAt ? (
          <>
            <ListRow icon="trash" title="Delete this chat" subtitle={chatCount ? `${chatCount} messages on this phone` : 'No messages saved'} onPress={chatCount ? () => setConfirm('clear') : undefined} chevron={false} />
            <ListRow icon="close" title="Turn off ALLWARD AI" subtitle="Stops all AI requests and deletes the chat" onPress={() => setConfirm('off')} chevron={false} />
          </>
        ) : (
          <ListRow icon="sparkles" title="ALLWARD AI is off" subtitle="Turn it on from the AI tab" onPress={() => router.push('/ai')} />
        )}
      </ListGroup>
      <AppText variant="caption" tone="tertiary">Replies are written by Claude, an AI model from Anthropic. Your messages and the summary are sent to Anthropic only to write each reply. ALLWARD keeps a count of messages per day, not what you wrote.</AppText>

      <ConfirmDialog
        visible={confirm !== null}
        title={confirm === 'off' ? 'Turn off ALLWARD AI?' : 'Delete this chat?'}
        message={confirm === 'off' ? 'Nothing more will be sent to the AI, and this phone’s chat is deleted. You can turn it back on any time.' : 'The conversation is deleted from this phone.'}
        confirmLabel={confirm === 'off' ? 'Turn off' : 'Delete chat'}
        destructive
        onConfirm={() => {
          const ai = useAi.getState();
          ai.clearChat();
          if (confirm === 'off') ai.withdrawConsent();
          setConfirm(null);
        }}
        onCancel={() => setConfirm(null)}
      />
    </Screen>
  );
}
