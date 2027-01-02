import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Image, View } from 'react-native';
import { AppText, Button, ListGroup, ListRow, Notice, SectionHeader, TextField, Toggle } from '@/components';
import { useFocusLock } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { blockAccess, hasBlockModule, listBlockableApps, openOverlaySettings, openUsageAccess } from '@/services/phoneLock';
import { chooseSuggested, chosenLabel, nextBlockStep, pickerSections, pruneChosen, toggleChosen, type PickableApp } from './appBlock';

/**
 * Android: the person picks which apps are blocked during focus and study. Every app they don't
 * pick keeps working. First, the two permissions the blocker needs, each turned on in Settings.
 */
export function AppPicker() {
  const { spacing } = useTheme();
  const [access, setAccess] = useState(blockAccess);
  const refresh = useCallback(() => setAccess(blockAccess()), []);
  // The person turns permissions on in Settings and comes back: look again then.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => sub.remove();
  }, [refresh]);

  if (!hasBlockModule()) {
    return <Notice icon="shield" message="Blocking apps needs the ALLWARD app from the Play Store (or a test build), not Expo Go." />;
  }
  const step = nextBlockStep(access.usage, access.overlay, 1);
  return (
    <View style={{ gap: spacing.md }}>
      {step !== 'ready' ? (
        <>
          <SectionHeader title="Two permissions, once" />
          <ListGroup>
            <PermissionRow done={access.usage} next={!access.usage} n={1} title="Usage access"
              why="Lets ALLWARD see which app is on screen, so it knows when a blocked one opens. ALLWARD doesn’t read or keep your usage history."
              open={openUsageAccess} where="Settings → Apps → Special app access → Usage access → ALLWARD" />
            <PermissionRow done={access.overlay} next={access.usage && !access.overlay} n={2} title="Display over other apps"
              why="Lets ALLWARD cover a blocked app with a screen that says when it opens again."
              open={openOverlaySettings} where="Settings → Apps → Special app access → Display over other apps → ALLWARD" />
          </ListGroup>
          <AppText variant="caption" tone="tertiary">Turn each one on for ALLWARD, then come back here. You can turn them off any time in Settings.</AppText>
        </>
      ) : (
        <Notice icon="check" message="ALLWARD can block apps on this phone. Choose which ones below." />
      )}
      <AppList />
    </View>
  );
}

function PermissionRow({ done, next, n, title, why, open, where }: { done: boolean; next: boolean; n: number; title: string; why: string; open: () => boolean; where: string }) {
  const { colors, spacing } = useTheme();
  const [failed, setFailed] = useState(false);
  return (
    <View style={{ paddingBottom: done ? 0 : spacing.md }}>
      <ListRow icon={done ? 'check' : 'shield'} iconColor={done ? colors.accent : undefined} title={`${n}. ${title}`} subtitle={done ? 'On' : why} chevron={false} />
      {!done ? (
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}>
          <Button label={`Open ${title}`} icon="settings" variant={next ? 'primary' : 'ghost'} size="md" onPress={() => setFailed(!open())} />
          {failed ? <AppText variant="caption" tone="secondary">This phone didn’t open it. Find it in {where}.</AppText> : null}
        </View>
      ) : null}
    </View>
  );
}

function AppIcon({ icon }: { icon: string | null }) {
  const { colors, radius } = useTheme();
  if (!icon) return <View style={{ width: 32, height: 32, borderRadius: radius.sm, backgroundColor: colors.surfacePressed }} />;
  return <Image source={{ uri: `data:image/png;base64,${icon}` }} style={{ width: 32, height: 32 }} accessibilityIgnoresInvertColors />;
}

function AppList() {
  const { spacing } = useTheme();
  const chosen = useFocusLock((s) => s.blockedPackages);
  const { setBlockedPackages } = useFocusLock.getState();
  const [apps, setApps] = useState<PickableApp[] | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let live = true;
    void listBlockableApps().then((list) => {
      if (!live) return;
      setApps(list);
      // An app that was uninstalled drops out of the choice.
      const kept = pruneChosen(useFocusLock.getState().blockedPackages, list, null);
      if (kept.length !== useFocusLock.getState().blockedPackages.length) setBlockedPackages(kept);
    });
    return () => { live = false; };
  }, [setBlockedPackages]);

  const sections = useMemo(() => pickerSections(apps ?? [], query, null), [apps, query]);
  const picked = new Set(chosen);
  if (!apps) return <AppText tone="secondary">Finding the apps on this phone…</AppText>;
  if (!apps.length) return <Notice icon="info" message="ALLWARD couldn’t list the apps on this phone. Close and reopen this screen to try again." />;

  const row = (a: PickableApp) => (
    <ListRow key={a.id} leading={<AppIcon icon={a.icon} />} title={a.name} chevron={false}
      subtitle={picked.has(a.id) ? 'Blocked during sessions' : undefined}
      right={<Toggle value={picked.has(a.id)} onChange={(on) => setBlockedPackages(toggleChosen(useFocusLock.getState().blockedPackages, a.id, on))} label={`Block ${a.name}`} />} />
  );
  const unpickedSuggested = sections.suggested.filter((a) => !picked.has(a.id)).length;
  return (
    <View style={{ gap: spacing.md }}>
      <AppText variant="label" tone={chosen.length ? 'accent' : 'secondary'}>
        {chosen.length ? `Blocking ${chosenLabel(chosen.length)} during sessions` : 'No apps chosen yet'}
      </AppText>
      <TextField icon="search" placeholder="Search apps" value={query} onChangeText={setQuery} accessibilityLabel="Search apps" autoCorrect={false} />
      {sections.suggested.length ? (
        <>
          <SectionHeader title="Often distracting" actionLabel={unpickedSuggested ? 'Block all' : undefined}
            onAction={unpickedSuggested ? () => setBlockedPackages(chooseSuggested(useFocusLock.getState().blockedPackages, apps, null)) : undefined} />
          <ListGroup>{sections.suggested.map(row)}</ListGroup>
        </>
      ) : null}
      {sections.others.length ? (
        <>
          <SectionHeader title={sections.suggested.length ? 'Other apps' : 'Your apps'} actionLabel={chosen.length ? 'Clear all' : undefined}
            onAction={chosen.length ? () => setBlockedPackages([]) : undefined} />
          <ListGroup>{sections.others.map(row)}</ListGroup>
        </>
      ) : null}
      {!sections.suggested.length && !sections.others.length ? <AppText tone="secondary">No apps match “{query}”.</AppText> : null}
      <AppText variant="caption" tone="tertiary">Calls, Settings and your home screen are never blocked. Your choice stays on this phone.</AppText>
    </View>
  );
}
