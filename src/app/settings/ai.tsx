import React from 'react';
import { AppText, Icon, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader, Toggle } from '@/components';
import { FEATURE_MAP, FEATURES } from '@/features/registry/features';
import { usePreferences } from '@/state';

export default function AIPermissions() {
  const enabled = usePreferences((s) => s.enabledFeatures);
  const perms = usePreferences((s) => s.aiPermissions);
  const set = usePreferences((s) => s.setAiPermission);
  const readable = enabled.filter((id) => FEATURE_MAP[id].aiReadable);
  const neverReadable = FEATURES.filter((f) => !f.aiReadable && enabled.includes(f.id));
  return (
    <Screen header={<ScreenHeader largeTitle="AI permissions" subtitle="Choose what ALLWARD AI may read." />}>
      <Notice message="Everything starts switched off. When AI is connected, each request will only include the minimum data from features you allow here — never your whole account." />
      {readable.length === 0 ? <AppText tone="secondary">None of your enabled features can be shared with AI.</AppText> : (
        <ListGroup>
          {readable.map((id) => {
            const f = FEATURE_MAP[id];
            return (
              <ListRow key={id} icon={f.icon} iconColor={f.color} title={f.name} subtitle={f.sensitive ? 'Sensitive — private by default' : undefined} chevron={false}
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
    </Screen>
  );
}
