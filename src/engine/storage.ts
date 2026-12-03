import type { ActiveExamSession, AttemptResult, CertId } from '../types/exam.ts';

const STORAGE_KEY_HISTORY = 'cc_mock_exam_history_v1';
const STORAGE_KEY_ACTIVE = 'cc_mock_exam_active_session_v1';
const STORAGE_KEY_THEME = 'cc_mock_exam_theme_v1';
const STORAGE_KEY_BACKEND_MIGRATION = 'cc_mock_exam_backend_migration_v1';
const LEGACY_DATABASE_NAME = 'claude-cert-workbench';
const LEGACY_DATABASE_VERSION = 1;
const STORE_ATTEMPTS = 'attempts';
const STORE_SESSIONS = 'sessions';
const STORE_METADATA = 'metadata';
const MIGRATION_KEY = 'local-storage-migrated-v1';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface StoredBackupPayload {
  version: 1;
  exportedAt: string;
  history: AttemptResult[];
}

interface ActiveSessionRecord {
  key: 'active';
  session: ActiveExamSession;
}

interface MetadataRecord {
  key: string;
  value: boolean;
}

export interface PersistedAppData {
  history: AttemptResult[];
  activeSession: ActiveExamSession | null;
}

let legacyDatabasePromise: Promise<IDBDatabase> | null = null;

function openLegacyDatabase(): Promise<IDBDatabase> {
  if (legacyDatabasePromise) return legacyDatabasePromise;
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('IndexedDB is not available in this browser.'));
  }

  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(LEGACY_DATABASE_NAME, LEGACY_DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_ATTEMPTS)) {
        database.createObjectStore(STORE_ATTEMPTS, { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains(STORE_SESSIONS)) {
        database.createObjectStore(STORE_SESSIONS, { keyPath: 'key' });
      }
      if (!database.objectStoreNames.contains(STORE_METADATA)) {
        database.createObjectStore(STORE_METADATA, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open the local database.'));
    request.onblocked = () => reject(new Error('The local database is blocked by another open tab.'));
  });
  const pending = opening.catch((error: unknown) => {
    legacyDatabasePromise = null;
    throw error;
  });
  legacyDatabasePromise = pending;
  return pending;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('A local database request failed.'));
  });
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('A local database transaction was aborted.'));
    transaction.onerror = () =>
      reject(transaction.error ?? new Error('A local database transaction failed.'));
  });
}

function isStoredAttempt(value: unknown): value is AttemptResult {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const attempt = value as Partial<AttemptResult>;
  return (
    typeof attempt.id === 'string' &&
    typeof attempt.completedAt === 'string' &&
    (attempt.certId === 'CCAR-F' || attempt.certId === 'CCDV-F') &&
    typeof attempt.scaledScore === 'number'
  );
}

function isStoredSession(value: unknown): value is ActiveExamSession {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const session = value as Partial<ActiveExamSession>;
  return (
    typeof session.id === 'string' &&
    Array.isArray(session.questions) &&
    session.questions.length > 0
  );
}

function readLegacyHistory(): AttemptResult[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isStoredAttempt) : [];
  } catch {
    return [];
  }
}

function readLegacyActiveSession(): ActiveExamSession | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_ACTIVE);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isStoredSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function migrateOldLocalStorage(database: IDBDatabase): Promise<void> {
  const transaction = database.transaction(
    [STORE_ATTEMPTS, STORE_SESSIONS, STORE_METADATA],
    'readwrite',
  );
  const done = transactionComplete(transaction);
  const metadata = transaction.objectStore(STORE_METADATA);
  const marker = (await requestResult(metadata.get(MIGRATION_KEY))) as MetadataRecord | undefined;

  if (!marker) {
    const attemptsStore = transaction.objectStore(STORE_ATTEMPTS);
    const sessionsStore = transaction.objectStore(STORE_SESSIONS);
    const [existingHistory, existingSession] = await Promise.all([
      requestResult(attemptsStore.getAll()) as Promise<AttemptResult[]>,
      requestResult(sessionsStore.get('active')) as Promise<ActiveSessionRecord | undefined>,
    ]);

    const historyById = new Map<string, AttemptResult>();
    for (const item of readLegacyHistory()) historyById.set(item.id, item);
    for (const item of existingHistory) historyById.set(item.id, item);

    attemptsStore.clear();
    for (const item of historyById.values()) attemptsStore.put(item);

    if (!existingSession) {
      const legacySession = readLegacyActiveSession();
      if (legacySession) sessionsStore.put({ key: 'active', session: legacySession });
    }

    metadata.put({ key: MIGRATION_KEY, value: true } satisfies MetadataRecord);
  }

  await done;
}

async function readLegacyBrowserData(): Promise<PersistedAppData> {
  if (!('indexedDB' in window)) {
    return {
      history: readLegacyHistory(),
      activeSession: readLegacyActiveSession(),
    };
  }
  const database = await openLegacyDatabase();
  await migrateOldLocalStorage(database);
  const transaction = database.transaction([STORE_ATTEMPTS, STORE_SESSIONS], 'readonly');
  const done = transactionComplete(transaction);
  const [storedHistory, activeRecord] = await Promise.all([
    requestResult(transaction.objectStore(STORE_ATTEMPTS).getAll()) as Promise<AttemptResult[]>,
    requestResult(
      transaction.objectStore(STORE_SESSIONS).get('active'),
    ) as Promise<ActiveSessionRecord | undefined>,
  ]);
  await done;
  const history = storedHistory.filter(isStoredAttempt);
  history.sort(
    (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime(),
  );
  return {
    history,
    activeSession: isStoredSession(activeRecord?.session) ? activeRecord.session : null,
  };
}

async function requestApi<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, { ...init, headers });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Local backend request failed (${response.status}).`);
  }
  return (await response.json()) as T;
}

export async function initializeBackendStorage(): Promise<PersistedAppData> {
  let migrationDone = false;
  try {
    migrationDone = window.localStorage.getItem(STORAGE_KEY_BACKEND_MIGRATION) === 'true';
  } catch {
    migrationDone = false;
  }

  if (!migrationDone) {
    const legacyData = await readLegacyBrowserData();
    const data = await requestApi<PersistedAppData>('/api/migrate', {
      method: 'POST',
      body: JSON.stringify(legacyData),
    });
    try {
      window.localStorage.setItem(STORAGE_KEY_BACKEND_MIGRATION, 'true');
    } catch {
      // The server merge is idempotent if browser storage is unavailable.
    }
    return data;
  }

  return requestApi<PersistedAppData>('/api/state');
}

export async function saveHistory(history: readonly AttemptResult[]): Promise<void> {
  await requestApi<{ ok: boolean }>('/api/history', {
    method: 'PUT',
    body: JSON.stringify({ history }),
  });
}

export async function saveActiveSession(session: ActiveExamSession | null): Promise<void> {
  await requestApi<{ ok: boolean }>('/api/active-session', {
    method: 'PUT',
    body: JSON.stringify({ session }),
  });
}

export async function saveCompletedExam(history: readonly AttemptResult[]): Promise<void> {
  await requestApi<{ ok: boolean }>('/api/complete', {
    method: 'POST',
    body: JSON.stringify({ history }),
  });
}

export function getMissedQuestionIds(
  history: readonly AttemptResult[],
  certId: CertId,
): Set<string> {
  const latestCorrect = new Map<string, boolean>();
  // History is newest-first; iterate oldest-to-newest so latest attempt wins
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const attempt = history[i]!;
    if (attempt.certId !== certId) continue;
    for (const r of attempt.responses) {
      latestCorrect.set(r.questionId, r.isCorrect);
    }
  }
  const missed = new Set<string>();
  for (const [qid, ok] of latestCorrect.entries()) {
    if (!ok) missed.add(qid);
  }
  return missed;
}

export function exportBackupJson(history: readonly AttemptResult[]): string {
  const payload: StoredBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    history: [...history],
  };
  return JSON.stringify(payload, null, 2);
}

export function parseImportedBackup(rawJson: string): AttemptResult[] {
  const parsed = JSON.parse(rawJson) as StoredBackupPayload | AttemptResult[];
  const list = Array.isArray(parsed) ? parsed : parsed.history;
  if (!Array.isArray(list)) {
    throw new Error('Invalid backup format.');
  }
  return list.filter(
    (a) =>
      a &&
      typeof a.id === 'string' &&
      (a.certId === 'CCAR-F' || a.certId === 'CCDV-F') &&
      typeof a.scaledScore === 'number',
  );
}

export function loadThemePreference(): ThemePreference {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY_THEME);
    if (val === 'light' || val === 'dark' || val === 'system') return val;
  } catch {
    // Ignore
  }
  return 'system';
}

export function applyThemePreference(pref: ThemePreference): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_THEME, pref);
  } catch {
    // Ignore
  }
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (pref === 'system') {
    delete root.dataset.theme;
    meta?.setAttribute('content', 'light dark');
  } else {
    root.dataset.theme = pref;
    meta?.setAttribute('content', pref);
  }
}
