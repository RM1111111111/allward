import fs from 'fs';
import path from 'path';
import {
  BACKUP_STORES, MAX_STORE_BYTES, byteLength, describeAge, fingerprint, hasLocalData, parsePersisted, planRestore, planUpload,
} from '@/features/backup/logic';
import { friendlyError, GENERIC_MESSAGE, NETWORK_MESSAGE } from '@/features/account/errors';

const ROOT = path.join(__dirname, '..');
const doc = (state: object, version = 1) => JSON.stringify({ state, version });

describe('backup store list', () => {
  it('matches the database allow-list exactly', () => {
    const sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261216000000_accounts_backup.sql'), 'utf8');
    const block = sql.slice(sql.indexOf('backup_store_known'), sql.indexOf('backup_data_is_object'));
    const inDb = Array.from(block.matchAll(/'(allward\.[a-z]+)'/g), (m) => m[1]).sort();
    expect(inDb).toEqual([...BACKUP_STORES].sort());
  });

  it('covers every persisted data store except photos, device settings, AI chats, phone health data and study documents', () => {
    const dir = path.join(ROOT, 'src/state');
    const names = new Set<string>();
    for (const f of fs.readdirSync(dir)) {
      const src = fs.readFileSync(path.join(dir, f), 'utf8');
      for (const m of src.matchAll(/name: '(allward\.[a-z]+)'/g)) names.add(m[1]);
      for (const m of src.matchAll(/: '(allward\.(?:preferences|habits|goals|planner))'/g)) names.add(m[1]);
    }
    names.delete('allward.photos'); // never leaves the phone
    names.delete('allward.cloud'); // this device's backup settings
    names.delete('allward.ai'); // AI chats stay on the phone
    names.delete('allward.health'); // read from Apple Health / Health Connect; stays on the phone
    names.delete('allward.education'); // study documents and what AI made from them stay on the phone
    expect([...names].sort()).toEqual([...BACKUP_STORES].sort());
    expect(BACKUP_STORES).not.toContain('allward.photos');
    expect(BACKUP_STORES).not.toContain('allward.health');
    expect(BACKUP_STORES).not.toContain('allward.education');
  });
});

describe('parsePersisted', () => {
  it('reads a saved store', () => {
    expect(parsePersisted(doc({ a: 1 }, 2))).toEqual({ state: { a: 1 }, version: 2 });
  });
  it('rejects missing or damaged data', () => {
    for (const bad of [null, undefined, '', 'not json', '[]', '{"version":1}', '{"state":[1],"version":1}', '{"state":null}']) {
      expect(parsePersisted(bad)).toBeNull();
    }
  });
  it('defaults a missing or invalid version to 0', () => {
    expect(parsePersisted('{"state":{}}')?.version).toBe(0);
    expect(parsePersisted('{"state":{},"version":-3}')?.version).toBe(0);
  });
});

describe('planUpload', () => {
  const raws = {
    'allward.habits': doc({ habits: [{ id: 'h1' }] }),
    'allward.gym': doc({ workouts: [] }, 3),
    'allward.journal': 'corrupt{',
    'allward.photos': doc({ photos: [{ file: 'x' }] }),
    'allward.unknown': doc({}),
  };

  it('uploads known, valid stores only (never photos)', () => {
    const plan = planUpload(raws, {});
    expect(plan.rows.map((r) => r.store).sort()).toEqual(['allward.gym', 'allward.habits']);
    expect(plan.rows.find((r) => r.store === 'allward.gym')?.schema_version).toBe(3);
  });

  it('skips stores unchanged since the last backup, unless forced', () => {
    const first = planUpload(raws, {});
    const again = planUpload(raws, first.fingerprints);
    expect(again.rows).toHaveLength(0);
    expect(planUpload(raws, first.fingerprints, true).rows).toHaveLength(2);
    const changed = planUpload({ ...raws, 'allward.gym': doc({ workouts: [1] }, 3) }, first.fingerprints);
    expect(changed.rows.map((r) => r.store)).toEqual(['allward.gym']);
  });

  it('refuses stores over the size limit instead of failing the whole backup', () => {
    const huge = doc({ notes: 'x'.repeat(MAX_STORE_BYTES) });
    const plan = planUpload({ 'allward.journal': huge, 'allward.habits': raws['allward.habits'] }, {});
    expect(plan.tooLarge).toEqual(['allward.journal']);
    expect(plan.rows.map((r) => r.store)).toEqual(['allward.habits']);
  });
});

describe('planRestore', () => {
  it('round-trips an upload exactly', () => {
    const up = planUpload({ 'allward.habits': doc({ habits: [{ id: 'h1', name: 'Read' }] }) }, {});
    const restore = planRestore(up.rows.map((r) => ({ store: r.store, data: r.data, updated_at: '2026-12-16T10:00:00Z' })));
    expect(restore.writes).toHaveLength(1);
    expect(parsePersisted(restore.writes[0].raw)).toEqual(up.rows[0].data);
    // Restored data isn't uploaded again straight away.
    expect(restore.fingerprints['allward.habits']).toBe(up.fingerprints['allward.habits']);
  });

  it('ignores unknown, photo and damaged rows, and reports the newest time', () => {
    const plan = planRestore([
      { store: 'allward.goals', data: { state: { goals: [] }, version: 1 }, updated_at: '2026-12-15T09:00:00Z' },
      { store: 'allward.sleep', data: { state: {}, version: 1 }, updated_at: '2026-12-16T09:00:00Z' },
      { store: 'allward.photos', data: { state: {}, version: 1 }, updated_at: '2026-12-17T09:00:00Z' },
      { store: 'allward.gym', data: 'nonsense', updated_at: '2026-12-18T09:00:00Z' },
      { store: 'evil', data: { state: {}, version: 1 }, updated_at: '2026-12-19T09:00:00Z' },
    ]);
    expect(plan.writes.map((w) => w.store)).toEqual(['allward.goals', 'allward.sleep']);
    expect(plan.skipped.sort()).toEqual(['allward.gym', 'allward.photos', 'evil']);
    expect(plan.latest).toBe('2026-12-16T09:00:00Z');
  });
});

describe('helpers', () => {
  it('hasLocalData is true only after onboarding', () => {
    expect(hasLocalData(null)).toBe(false);
    expect(hasLocalData(doc({ onboardingComplete: false }))).toBe(false);
    expect(hasLocalData(doc({ onboardingComplete: true }))).toBe(true);
  });

  it('fingerprint changes when content changes', () => {
    expect(fingerprint('abc')).toBe(fingerprint('abc'));
    expect(fingerprint('abc')).not.toBe(fingerprint('abd'));
  });

  it('byteLength counts UTF-8 bytes', () => {
    expect(byteLength('abc')).toBe(3);
    expect(byteLength('é')).toBe(2);
    expect(byteLength('’')).toBe(3);
    expect(byteLength('💪')).toBe(4);
  });

  it('describeAge reads naturally', () => {
    const now = new Date('2026-12-16T12:00:00Z');
    expect(describeAge(null, now)).toBe('never');
    expect(describeAge('2026-12-16T11:59:50Z', now)).toBe('just now');
    expect(describeAge('2026-12-16T11:45:00Z', now)).toBe('15 min ago');
    expect(describeAge('2026-12-16T09:00:00Z', now)).toBe('3 h ago');
    expect(describeAge('2026-12-15T12:00:00Z', now)).toBe('yesterday');
    expect(describeAge('2026-12-12T12:00:00Z', now)).toBe('4 days ago');
  });
});

describe('friendlyError', () => {
  it('explains common account problems in plain words', () => {
    expect(friendlyError({ code: 'invalid_credentials' })).toMatch(/don’t match/);
    expect(friendlyError({ message: 'Invalid login credentials' })).toMatch(/don’t match/);
    expect(friendlyError({ code: 'email_not_confirmed' })).toMatch(/confirm your email/);
    expect(friendlyError({ code: 'email_address_not_authorized' })).toMatch(/During testing/);
    expect(friendlyError({ status: 429 })).toMatch(/Too many attempts/);
  });
  it('recognises network failures', () => {
    expect(friendlyError({ name: 'AuthRetryableFetchError', message: '' })).toBe(NETWORK_MESSAGE);
    expect(friendlyError(new TypeError('Network request failed'))).toBe(NETWORK_MESSAGE);
  });
  it('never shows raw technical errors', () => {
    expect(friendlyError(new Error('relation "x" does not exist'))).toBe(GENERIC_MESSAGE);
    expect(friendlyError(undefined)).toBe(GENERIC_MESSAGE);
  });
});
