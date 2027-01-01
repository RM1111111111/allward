import React from 'react';
import { View } from 'react-native';
import { DeviceActivitySelectionViewPersisted } from 'react-native-device-activity';
import { Notice } from '@/components';
import { useFocusLock } from '@/state';
import { BLOCK_SELECTION_ID, blockPermission } from '@/services/phoneLock';

/**
 * Apple's own app picker (Screen Time). ALLWARD never sees which apps were chosen, only how
 * many: Apple keeps the choice as private tokens on the phone.
 */
export function AppPicker() {
  const { setBlocked } = useFocusLock.getState();
  if (blockPermission() !== 'approved') {
    return <Notice icon="shield" tone="warning" message="ALLWARD needs Screen Time permission to block apps. Turn on “Block distracting apps” on the Focus screen and allow it when your iPhone asks." />;
  }
  return (
    <View style={{ flex: 1, minHeight: 480 }}>
      <DeviceActivitySelectionViewPersisted
        familyActivitySelectionId={BLOCK_SELECTION_ID}
        style={{ flex: 1, minHeight: 480 }}
        onSelectionChange={(e) => setBlocked(e.nativeEvent.applicationCount ?? 0, e.nativeEvent.categoryCount ?? 0)}
      />
    </View>
  );
}
