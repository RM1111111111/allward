import React from 'react';
import { Notice } from '@/components';

/** Choosing apps to block is iPhone-only (Screen Time). Other phones never open this screen. */
export function AppPicker() {
  return <Notice icon="shield" message="Choosing apps to block works on iPhone, with Screen Time. On Android, ALLWARD can lock the phone to itself instead." />;
}
