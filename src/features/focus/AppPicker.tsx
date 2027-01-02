import React from 'react';
import { Notice } from '@/components';

/** Choosing apps to block works in the phone apps (Android's own list, or Apple's Screen Time picker). */
export function AppPicker() {
  return <Notice icon="shield" message="Choosing apps to block works in the ALLWARD phone app. On Android you pick from the apps on your phone; on iPhone, from Apple’s Screen Time list." />;
}
