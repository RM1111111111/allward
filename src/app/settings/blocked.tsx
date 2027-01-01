import React from 'react';
import { AppText, Button, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Screen, ScreenHeader } from '@/components';
import { useLoad } from '@/features/groups/useLoad';
import { GROUPS_AVAILABLE, listBlocked, unblockPerson } from '@/services/groups';
import { useSession } from '@/state';

export default function Blocked() {
  const signedIn = useSession((s) => s.status === 'signedIn');
  const data = useLoad(async () => (GROUPS_AVAILABLE && signedIn ? listBlocked() : []), String(signedIn));
  const header = <ScreenHeader title="Blocked people" />;
  if (data.loading && !data.data) return <Screen header={header}><LoadingState /></Screen>;
  if (data.error && !data.data) return <Screen header={header}><ErrorState message={data.error} onRetry={data.reload} /></Screen>;
  const list = data.data ?? [];
  return (
    <Screen header={header}>
      {list.length ? (
        <ListGroup>
          {list.map((b) => (
            <ListRow key={b.user_id} icon="block" title={b.display_name}
              right={<Button label="Unblock" size="sm" variant="ghost" full={false} onPress={async () => { await unblockPerson(b.user_id).catch(() => undefined); data.reload(); }} />} />
          ))}
        </ListGroup>
      ) : (
        <EmptyState icon="block" title="Nobody blocked" message="When you block someone, you stop seeing their messages in every group. They aren’t told." />
      )}
      <AppText variant="caption" tone="tertiary">Blocking hides their messages from you. To stop them seeing yours, leave the group or ask an admin to remove them.</AppText>
    </Screen>
  );
}
