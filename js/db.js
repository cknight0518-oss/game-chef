export const DB_NAME = 'game-chef-db';
export const DB_VERSION = 1;
export const STORE_NAMES = Object.freeze([
  'settings',
  'profiles',
  'games',
  'voiceClips',
  'progress',
  'playSessions',
]);

const DATA_STORES = Object.freeze([
  'profiles',
  'games',
  'voiceClips',
  'progress',
  'playSessions',
]);

const APP_SETTINGS_ID = 'app';

let dbPromise = null;
let versionChangeListener = null;

function isQuotaError(error) {
  return (
    error?.name === 'QuotaExceededError' ||
    error?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    error?.code === 22
  );
}

function normalizeDbError(error) {
  if (!error) {
    return new Error('Could not save data on this device.');
  }
  if (isQuotaError(error)) {
    const quotaErr = new Error(
      'Storage on this device is full. Please make a backup and remove old voice recordings or unused games before saving again.',
      { cause: error },
    );
    quotaErr.name = 'QuotaExceededError';
    quotaErr.code = 'QUOTA_EXCEEDED';
    return quotaErr;
  }
  return error instanceof Error ? error : new Error(String(error));
}

function assertValidStore(storeName) {
  if (!STORE_NAMES.includes(storeName)) {
    throw new Error(`Unknown IndexedDB store: ${storeName}`);
  }
}

function isArrayBufferLike(value) {
  return (
    value instanceof ArrayBuffer ||
    Object.prototype.toString.call(value) === '[object ArrayBuffer]'
  );
}

function prepareVoiceClipForStorage(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new TypeError('Voice clip record must be an object.');
  }
  if (typeof record.id !== 'string' || record.id.length === 0) {
    throw new TypeError('Voice clip record must have a non-empty string id.');
  }
  if (!isArrayBufferLike(record.data)) {
    if ('blob' in record) {
      throw new TypeError('voiceClips must store data: ArrayBuffer and mimeType, not raw Blob.');
    }
    throw new TypeError('voiceClips record must store audio bytes in data: ArrayBuffer.');
  }
  if (typeof record.mimeType !== 'string' || record.mimeType.length === 0) {
    throw new TypeError('voiceClips record must include a non-empty mimeType string.');
  }
  const { blob: _blob, dataUri: _dataUri, ...rest } = record;
  return {
    ...rest,
    data: record.data,
    mimeType: record.mimeType,
  };
}

function prepareSettingsForStorage(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new TypeError('Settings record must be an object.');
  }
  const copy = { ...record, id: record.id ?? APP_SETTINGS_ID };
  delete copy.aiKeyEncryptedOrLocal;
  return copy;
}

function assertValidEntityRecord(storeName, record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new TypeError(`${storeName} record must be an object.`);
  }
  if (typeof record.id !== 'string' || record.id.length === 0) {
    throw new TypeError(`${storeName} record must have a non-empty string id.`);
  }
}

function prepareRecordForStore(storeName, record) {
  if (storeName === 'voiceClips') {
    return prepareVoiceClipForStorage(record);
  }
  return record;
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(normalizeDbError(request.error));
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = () => {
      if (settled) return;
      settled = true;
      reject(normalizeDbError(tx.error));
    };
    tx.oncomplete = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    tx.onerror = fail;
    tx.onabort = fail;
  });
}

export function onDbVersionChange(listener) {
  versionChangeListener = typeof listener === 'function' ? listener : null;
}

export function openDb() {
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve, reject) => {
    if (typeof globalThis.indexedDB === 'undefined' || !globalThis.indexedDB) {
      dbPromise = null;
      const err = new Error('This browser does not support offline storage (IndexedDB).');
      err.code = 'IDB_UNAVAILABLE';
      reject(err);
      return;
    }

    let settled = false;
    const req = globalThis.indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      for (const storeName of STORE_NAMES) {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'id' });
        }
      }
    };

    req.onblocked = () => {
      dbPromise = null;
      if (!settled) {
        settled = true;
        const blockedErr = new Error(
          'Another tab has Game Chef open. Please close other tabs and try again.',
        );
        blockedErr.code = 'IDB_BLOCKED';
        reject(blockedErr);
      }
    };

    req.onerror = () => {
      dbPromise = null;
      if (!settled) {
        settled = true;
        reject(normalizeDbError(req.error));
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
        if (versionChangeListener) {
          versionChangeListener();
        }
      };
      db.onclose = () => {
        dbPromise = null;
      };
      if (!settled) {
        settled = true;
        resolve(db);
      } else {
        db.close();
      }
    };
  });

  return dbPromise;
}

export async function closeDb() {
  if (!dbPromise) {
    return;
  }
  const pending = dbPromise;
  dbPromise = null;
  try {
    const db = await pending;
    db.close();
  } catch {
    // Ignore open failure during close.
  }
}

export async function getRecord(storeName, id) {
  assertValidStore(storeName);
  const db = await openDb();
  const tx = db.transaction(storeName, 'readonly');
  const req = tx.objectStore(storeName).get(id);
  const [result] = await Promise.all([requestToPromise(req), transactionDone(tx)]);
  return result ?? null;
}

export async function getAllRecords(storeName) {
  assertValidStore(storeName);
  const db = await openDb();
  const tx = db.transaction(storeName, 'readonly');
  const req = tx.objectStore(storeName).getAll();
  const [result] = await Promise.all([requestToPromise(req), transactionDone(tx)]);
  return Array.isArray(result) ? result : [];
}

export async function putRecord(storeName, record) {
  assertValidStore(storeName);
  const normalized = prepareRecordForStore(storeName, record);
  const db = await openDb();
  const tx = db.transaction(storeName, 'readwrite');
  const req = tx.objectStore(storeName).put(normalized);
  await Promise.all([requestToPromise(req), transactionDone(tx)]);
  return normalized;
}

export async function deleteRecord(storeName, id) {
  assertValidStore(storeName);
  const db = await openDb();
  const tx = db.transaction(storeName, 'readwrite');
  const req = tx.objectStore(storeName).delete(id);
  await Promise.all([requestToPromise(req), transactionDone(tx)]);
}

export async function requestPersistentStorageIfNeeded(nav = globalThis.navigator) {
  const storage = nav?.storage;
  if (!storage || typeof storage.persist !== 'function') {
    return { supported: false, persisted: false, alreadyPersisted: false };
  }
  try {
    if (typeof storage.persisted === 'function') {
      const alreadyPersisted = Boolean(await storage.persisted());
      if (alreadyPersisted) {
        return { supported: true, persisted: true, alreadyPersisted: true };
      }
    }
    const persisted = Boolean(await storage.persist());
    return { supported: true, persisted, alreadyPersisted: false };
  } catch (err) {
    return {
      supported: true,
      persisted: false,
      alreadyPersisted: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function patchAppSettings(patchFn) {
  const db = await openDb();
  const tx = db.transaction('settings', 'readwrite');
  const store = tx.objectStore('settings');
  const getReq = store.get(APP_SETTINGS_ID);
  let updated = null;

  getReq.onsuccess = () => {
    const existing = getReq.result && typeof getReq.result === 'object'
      ? getReq.result
      : { id: APP_SETTINGS_ID, createdAt: new Date().toISOString() };
    updated = patchFn(existing);
    store.put(updated);
  };

  await transactionDone(tx);
  return updated;
}

export async function markBackupDirty() {
  return patchAppSettings((existing) => ({
    ...existing,
    id: APP_SETTINGS_ID,
    hasUnsavedBackupChanges: true,
  }));
}

export async function markBackupClean(timestamp = new Date().toISOString()) {
  return patchAppSettings((existing) => ({
    ...existing,
    id: APP_SETTINGS_ID,
    hasUnsavedBackupChanges: false,
    lastBackupAt: timestamp,
  }));
}

export function createDbBackupAdapter() {
  return {
    async getExistingIds(storeName) {
      assertValidStore(storeName);
      const db = await openDb();
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAllKeys();
      const [keys] = await Promise.all([requestToPromise(req), transactionDone(tx)]);
      return new Set(Array.isArray(keys) ? keys : []);
    },

    async putSingleGameBundle({ games = [], voiceClips = [] } = {}) {
      // Validate all records before opening the readwrite transaction.
      if (!Array.isArray(games)) {
        throw new TypeError('games must be an array.');
      }
      if (!Array.isArray(voiceClips)) {
        throw new TypeError('voiceClips must be an array.');
      }
      for (const game of games) {
        assertValidEntityRecord('games', game);
      }
      const preparedClips = voiceClips.map(prepareVoiceClipForStorage);
      const db = await openDb();
      const tx = db.transaction(['games', 'voiceClips'], 'readwrite');
      const gameStore = tx.objectStore('games');
      const clipStore = tx.objectStore('voiceClips');

      try {
        // Single-game import must NEVER call clear().
        for (const game of games) {
          gameStore.put(game);
        }
        for (const clip of preparedClips) {
          clipStore.put(clip);
        }
      } catch (err) {
        try {
          tx.abort();
        } catch {
          // Transaction may already be aborted.
        }
        throw normalizeDbError(err);
      }

      await transactionDone(tx);
    },

    async replaceFullBackup({
      settings = null,
      profiles = [],
      games = [],
      progress = [],
      playSessions = [],
      voiceClips = [],
    } = {}) {
      // Validate and normalize all records before opening the atomic transaction.
      const entityEntries = [
        ['profiles', profiles],
        ['games', games],
        ['progress', progress],
        ['playSessions', playSessions],
      ];
      for (const [storeName, rows] of entityEntries) {
        if (!Array.isArray(rows)) {
          throw new TypeError(`${storeName} must be an array.`);
        }
        for (const row of rows) {
          assertValidEntityRecord(storeName, row);
        }
      }
      if (!Array.isArray(voiceClips)) {
        throw new TypeError('voiceClips must be an array.');
      }
      const preparedClips = voiceClips.map(prepareVoiceClipForStorage);
      const preparedSettings = settings !== null && settings !== undefined
        ? prepareSettingsForStorage(settings)
        : null;
      const storePayloads = {
        profiles,
        games,
        voiceClips: preparedClips,
        progress,
        playSessions,
      };

      const db = await openDb();
      const tx = db.transaction(STORE_NAMES, 'readwrite');

      try {
        if (preparedSettings) {
          const settingsStore = tx.objectStore('settings');
          settingsStore.clear();
          settingsStore.put(preparedSettings);
        }

        for (const storeName of DATA_STORES) {
          const store = tx.objectStore(storeName);
          store.clear();
          const rows = storePayloads[storeName];
          for (const row of rows) {
            store.put(row);
          }
        }
      } catch (err) {
        try {
          tx.abort();
        } catch {
          // Transaction may already be aborted.
        }
        throw normalizeDbError(err);
      }

      await transactionDone(tx);
    },
  };
}
