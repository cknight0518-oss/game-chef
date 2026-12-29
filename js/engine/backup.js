import { checkGame } from './checker.js';

export const LARGE_EXPORT_BYTES = 5 * 1024 * 1024;
export const SINGLE_GAME_EXPORT_FORMAT = 'game-chef-export';
export const FULL_BACKUP_EXPORT_FORMAT = 'game-chef-backup';
export const BACKUP_SCHEMA_VERSION = 1;

const BASE64_CHUNK_SIZE = 0x8000;
const DATA_URI_REGEX = /^data:([^,]*);base64,(.+)$/;
const TEXT_ENCODER = new TextEncoder();

function isArrayBufferLike(value) {
  return (
    value instanceof ArrayBuffer ||
    Object.prototype.toString.call(value) === '[object ArrayBuffer]'
  );
}

function toUint8View(buf) {
  if (ArrayBuffer.isView(buf)) {
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  if (isArrayBufferLike(buf)) {
    return new Uint8Array(buf);
  }
  throw new TypeError('Audio data must be an ArrayBuffer or typed array view.');
}

function cloneValue(value) {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  return structuredClone(value);
}

function cloneArray(value) {
  return Array.isArray(value) ? value.map((item) => cloneValue(item)) : [];
}

function sanitizeSettings(settings) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    return null;
  }
  const copy = cloneValue(settings);
  delete copy.aiKeyEncryptedOrLocal;
  return copy;
}

function getGameId(game) {
  if (!game || typeof game !== 'object') {
    return null;
  }
  if (typeof game.id === 'string' && game.id.length > 0) {
    return game.id;
  }
  if (typeof game.gameJson?.id === 'string' && game.gameJson.id.length > 0) {
    return game.gameJson.id;
  }
  return null;
}

function isClipForGame(clip, gameId) {
  return (
    Boolean(clip) &&
    typeof clip === 'object' &&
    gameId !== null &&
    clip.gameId === gameId &&
    (clip.scope === undefined || clip.scope === 'game')
  );
}

function serializeVoiceClip(clip) {
  if (!clip || typeof clip !== 'object') {
    throw new TypeError('Voice clip must be an object.');
  }
  const mimeType = typeof clip.mimeType === 'string' && clip.mimeType.length > 0
    ? clip.mimeType
    : 'audio/mp4';
  const { data, dataUri, blob: _blob, ...meta } = clip;
  let encodedUri;
  if (typeof dataUri === 'string' && dataUri.length > 0) {
    encodedUri = dataUri;
  } else {
    encodedUri = bytesToDataUri(data, mimeType);
  }
  return {
    ...cloneValue(meta),
    mimeType,
    dataUri: encodedUri,
  };
}

function estimateClipBytes(clip) {
  if (!clip || typeof clip !== 'object') {
    return 0;
  }
  const mimeType = typeof clip.mimeType === 'string' && clip.mimeType.length > 0
    ? clip.mimeType
    : 'audio/mp4';
  const { data, dataUri, blob: _blob, ...meta } = clip;
  let uriBytes = 0;
  if (typeof dataUri === 'string') {
    uriBytes = TEXT_ENCODER.encode(dataUri).byteLength;
  } else if (data !== undefined && data !== null) {
    const rawLen = toUint8View(data).byteLength;
    const base64Len = rawLen > 0 ? Math.ceil(rawLen / 3) * 4 : 0;
    uriBytes = `data:${mimeType};base64,`.length + base64Len;
  }
  const metaJson = JSON.stringify({ ...meta, mimeType, dataUri: '' });
  return TEXT_ENCODER.encode(metaJson).byteLength + uriBytes + 1;
}

function emptyImportResult(errors) {
  return {
    ok: false,
    mode: null,
    games: [],
    profiles: [],
    progress: [],
    playSessions: [],
    settings: null,
    voiceClips: [],
    incompatibleClips: [],
    errors,
  };
}

function runGameValidator(validateGame, gameJson, gameIndex) {
  try {
    const result = validateGame(gameJson);
    if (result === false) {
      return {
        ok: false,
        gameJson,
        errors: [
          {
            code: 'INVALID_GAME',
            path: `$.games[${gameIndex}]`,
            message: 'Game did not pass validation.',
          },
        ],
      };
    }
    if (result && typeof result === 'object' && 'ok' in result) {
      if (!result.ok) {
        const errs = Array.isArray(result.errors) && result.errors.length > 0
          ? result.errors
          : [
              {
                code: 'INVALID_GAME',
                path: `$.games[${gameIndex}]`,
                message: 'Game did not pass validation.',
              },
            ];
        return { ok: false, gameJson, errors: errs };
      }
      return {
        ok: true,
        gameJson: result.game !== undefined && result.game !== null
          ? cloneValue(result.game)
          : cloneValue(gameJson),
        errors: [],
      };
    }
    return { ok: true, gameJson: cloneValue(gameJson), errors: [] };
  } catch (err) {
    return {
      ok: false,
      gameJson,
      errors: [
        {
          code: 'INVALID_GAME',
          path: `$.games[${gameIndex}]`,
          message: err instanceof Error ? err.message : String(err),
        },
      ],
    };
  }
}

export function bytesToDataUri(buf, mime = 'audio/mp4') {
  const bytes = toUint8View(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK_SIZE) {
    bin += String.fromCharCode(...bytes.subarray(i, i + BASE64_CHUNK_SIZE));
  }
  return `data:${mime};base64,${btoa(bin)}`;
}

export function dataUriToBytes(uri, fallbackMime = 'audio/mp4') {
  if (typeof uri !== 'string') {
    throw new Error('Invalid audio data URI');
  }
  const match = DATA_URI_REGEX.exec(uri);
  if (!match) {
    throw new Error('Invalid audio data URI');
  }
  let bin;
  try {
    bin = atob(match[2]);
  } catch {
    throw new Error('Invalid audio data URI');
  }
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return { data: bytes.buffer, mimeType: match[1] || fallbackMime };
}

export function estimateBackupSizeBytes({
  settings = null,
  games = [],
  profiles = [],
  progress = [],
  playSessions = [],
  voiceClips = [],
  includeVoices = false,
} = {}) {
  const envelope = {
    format: FULL_BACKUP_EXPORT_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    kind: 'full-backup',
    exportedAt: '2026-01-01T00:00:00.000Z',
    settings: sanitizeSettings(settings),
    profiles: Array.isArray(profiles) ? profiles : [],
    games: Array.isArray(games) ? games : [],
    progress: Array.isArray(progress) ? progress : [],
    playSessions: Array.isArray(playSessions) ? playSessions : [],
    voiceClips: [],
  };
  let total = TEXT_ENCODER.encode(JSON.stringify(envelope)).byteLength;
  if (includeVoices && Array.isArray(voiceClips)) {
    for (const clip of voiceClips) {
      total += estimateClipBytes(clip);
    }
  }
  return total;
}

export function isLargeExport(bytes) {
  return typeof bytes === 'number' && Number.isFinite(bytes) && bytes > LARGE_EXPORT_BYTES;
}

export function buildSingleGameExport({
  game,
  voiceClips = [],
  includeVoices = false,
  exportedAt = new Date().toISOString(),
} = {}) {
  if (!game || typeof game !== 'object' || Array.isArray(game)) {
    throw new TypeError('game object is required for single-game export.');
  }
  const gameId = getGameId(game);
  const exportedClips = includeVoices
    ? (Array.isArray(voiceClips) ? voiceClips : [])
        .filter((clip) => isClipForGame(clip, gameId))
        .map(serializeVoiceClip)
    : [];

  return {
    format: SINGLE_GAME_EXPORT_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    kind: 'single-game',
    exportedAt,
    game: cloneValue(game),
    voiceClips: exportedClips,
  };
}

export function buildFullBackupExport({
  settings = null,
  profiles = [],
  games = [],
  progress = [],
  playSessions = [],
  voiceClips = [],
  includeVoices = true,
  exportedAt = new Date().toISOString(),
} = {}) {
  const exportedClips = includeVoices && Array.isArray(voiceClips)
    ? voiceClips.map(serializeVoiceClip)
    : [];

  return {
    format: FULL_BACKUP_EXPORT_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    kind: 'full-backup',
    exportedAt,
    settings: sanitizeSettings(settings),
    profiles: cloneArray(profiles),
    games: cloneArray(games),
    progress: cloneArray(progress),
    playSessions: cloneArray(playSessions),
    voiceClips: exportedClips,
  };
}

export async function prepareImport(
  payload,
  {
    mode,
    confirmOwnBackup = false,
    validateGame = checkGame,
    decodeAudio,
  } = {},
) {
  if (mode !== 'single-game' && mode !== 'full-backup') {
    return emptyImportResult([
      {
        code: 'INVALID_IMPORT_MODE',
        path: '$.mode',
        message: "Import mode must be 'single-game' or 'full-backup'.",
      },
    ]);
  }

  if (typeof validateGame !== 'function') {
    return emptyImportResult([
      {
        code: 'MISSING_VALIDATOR',
        path: '$.validateGame',
        message: 'A validateGame function is required to check imported games.',
      },
    ]);
  }

  let data = payload;
  if (typeof payload === 'string') {
    try {
      data = JSON.parse(payload);
    } catch {
      return emptyImportResult([
        {
          code: 'INVALID_JSON',
          path: '$',
          message: 'The backup file is not valid JSON.',
        },
      ]);
    }
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return emptyImportResult([
      {
        code: 'INVALID_BACKUP_PAYLOAD',
        path: '$',
        message: 'The backup file does not contain a valid object.',
      },
    ]);
  }

  if (mode === 'single-game' && data.kind === 'full-backup') {
    return emptyImportResult([
      {
        code: 'IMPORT_MODE_MISMATCH',
        path: '$.kind',
        message: 'This file is a full family backup, not a single-game export.',
      },
    ]);
  }

  if (mode === 'full-backup' && data.kind === 'single-game') {
    return emptyImportResult([
      {
        code: 'IMPORT_MODE_MISMATCH',
        path: '$.kind',
        message: 'This file is a single-game export, not a full family backup.',
      },
    ]);
  }

  if (mode === 'full-backup' && data.kind !== 'full-backup') {
    return emptyImportResult([
      {
        code: 'INVALID_BACKUP_KIND',
        path: '$.kind',
        message: "Full backup file must have kind 'full-backup'.",
      },
    ]);
  }

  const errors = [];
  let rawGames;
  if (mode === 'single-game') {
    if (data.game && typeof data.game === 'object' && !Array.isArray(data.game)) {
      rawGames = [data.game];
    } else if (Array.isArray(data.games) && data.games.length === 1) {
      rawGames = data.games;
    } else if (Array.isArray(data.games) && data.games.length > 1) {
      return emptyImportResult([
        {
          code: 'TOO_MANY_GAMES',
          path: '$.games',
          message: 'Single-game import can contain only one game.',
        },
      ]);
    } else {
      return emptyImportResult([
        {
          code: 'MISSING_GAME',
          path: '$.game',
          message: 'No game was found in this import file.',
        },
      ]);
    }
  } else {
    if (!Array.isArray(data.games)) {
      return emptyImportResult([
        {
          code: 'INVALID_BACKUP_PAYLOAD',
          path: '$.games',
          message: 'Full backup file must include a games array.',
        },
      ]);
    }
    rawGames = data.games;

    for (const field of ['profiles', 'progress', 'playSessions', 'voiceClips']) {
      if (data[field] !== undefined && !Array.isArray(data[field])) {
        errors.push({
          code: 'INVALID_BACKUP_PAYLOAD',
          path: `$.${field}`,
          message: `Full backup field '${field}' must be an array when present.`,
        });
      }
    }

    for (const field of ['profiles', 'progress', 'playSessions']) {
      if (!Array.isArray(data[field])) {
        continue;
      }
      for (let i = 0; i < data[field].length; i += 1) {
        const row = data[field][i];
        if (!row || typeof row !== 'object' || Array.isArray(row)) {
          errors.push({
            code: 'INVALID_RECORD',
            path: `$.${field}[${i}]`,
            message: `Entry in '${field}' must be an object.`,
          });
          continue;
        }
        if (typeof row.id !== 'string' || row.id.length === 0) {
          errors.push({
            code: 'MISSING_RECORD_ID',
            path: `$.${field}[${i}].id`,
            message: `Entry in '${field}' is missing a non-empty string id.`,
          });
        }
      }
    }
  }

  // Validate every game before decoding audio or permitting any writes.
  const keepApproval = mode === 'full-backup' && confirmOwnBackup === true;
  const validatedGames = [];

  for (let i = 0; i < rawGames.length; i += 1) {
    const entry = rawGames[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push({
        code: 'INVALID_GAME',
        path: `$.games[${i}]`,
        message: 'Game entry must be an object.',
      });
      continue;
    }
    const isWrapper = Object.prototype.hasOwnProperty.call(entry, 'gameJson');
    const gameJson = isWrapper ? entry.gameJson : entry;
    const verdict = runGameValidator(validateGame, gameJson, i);
    if (!verdict.ok) {
      errors.push(...verdict.errors);
      continue;
    }
    const gameId = getGameId(entry) ?? getGameId({ gameJson: verdict.gameJson });
    if (!gameId) {
      errors.push({
        code: 'MISSING_GAME_ID',
        path: `$.games[${i}].id`,
        message: 'Imported game is missing an id.',
      });
      continue;
    }

    const baseRecord = isWrapper
      ? { ...cloneValue(entry), id: gameId, gameJson: verdict.gameJson }
      : { id: gameId, gameJson: verdict.gameJson };

    if (keepApproval) {
      validatedGames.push({
        ...baseRecord,
        status: typeof baseRecord.status === 'string' ? baseRecord.status : 'needs-review',
        approvedAt: baseRecord.approvedAt ?? null,
        approvedHash: baseRecord.approvedHash ?? null,
      });
    } else {
      validatedGames.push({
        ...baseRecord,
        status: 'needs-review',
        approvedAt: null,
        approvedHash: null,
      });
    }
  }

  if (errors.length > 0) {
    return emptyImportResult(errors);
  }

  // Validate clip metadata (including non-empty string id) and decode all base64 data URIs
  // synchronously BEFORE any audio check or DB transaction.
  const singleGameId = mode === 'single-game' ? validatedGames[0].id : null;
  const rawClips = Array.isArray(data.voiceClips) ? data.voiceClips : [];
  const filteredClips = mode === 'single-game'
    ? rawClips.filter((clip) => isClipForGame(clip, singleGameId))
    : rawClips;

  const clipErrors = [];
  for (let i = 0; i < filteredClips.length; i += 1) {
    const clip = filteredClips[i];
    if (!clip || typeof clip !== 'object' || Array.isArray(clip)) {
      clipErrors.push({
        code: 'INVALID_VOICE_CLIP',
        path: `$.voiceClips[${i}]`,
        message: 'Voice clip entry must be an object.',
      });
      continue;
    }
    if (typeof clip.id !== 'string' || clip.id.length === 0) {
      clipErrors.push({
        code: 'MISSING_CLIP_ID',
        path: `$.voiceClips[${i}].id`,
        message: 'Voice clip is missing a non-empty string id.',
      });
    }
  }

  if (clipErrors.length > 0) {
    return emptyImportResult(clipErrors);
  }

  const decodedClips = [];
  const incompatibleClips = [];

  for (const clip of filteredClips) {
    const { dataUri, data: rawBytes, blob: _blob, ...meta } = clip;
    const fallbackMime = typeof meta.mimeType === 'string' && meta.mimeType.length > 0
      ? meta.mimeType
      : 'audio/mp4';

    try {
      let decoded;
      if (typeof dataUri === 'string') {
        decoded = dataUriToBytes(dataUri, fallbackMime);
      } else if (isArrayBufferLike(rawBytes)) {
        decoded = { data: rawBytes.slice(0), mimeType: fallbackMime };
      } else if (ArrayBuffer.isView(rawBytes)) {
        const view = toUint8View(rawBytes);
        decoded = {
          data: view.slice().buffer,
          mimeType: fallbackMime,
        };
      } else {
        throw new Error('Missing audio data');
      }
      decodedClips.push({
        meta: cloneValue(meta),
        data: decoded.data,
        mimeType: decoded.mimeType,
      });
    } catch {
      incompatibleClips.push({
        id: meta.id,
        slotKey: meta.slotKey ?? null,
        mimeType: fallbackMime,
      });
    }
  }

  const voiceClips = [];
  for (const item of decodedClips) {
    if (typeof decodeAudio === 'function') {
      try {
        const ok = await decodeAudio(item.data.slice(0), item.mimeType);
        if (ok === false) {
          incompatibleClips.push({
            id: item.meta.id,
            slotKey: item.meta.slotKey ?? null,
            mimeType: item.mimeType,
          });
          continue;
        }
      } catch {
        incompatibleClips.push({
          id: item.meta.id,
          slotKey: item.meta.slotKey ?? null,
          mimeType: item.mimeType,
        });
        continue;
      }
    }
    voiceClips.push({
      ...item.meta,
      mimeType: item.mimeType,
      data: item.data,
    });
  }

  return {
    ok: true,
    mode,
    games: validatedGames,
    profiles: mode === 'full-backup' ? cloneArray(data.profiles) : [],
    progress: mode === 'full-backup' ? cloneArray(data.progress) : [],
    playSessions: mode === 'full-backup' ? cloneArray(data.playSessions) : [],
    settings: mode === 'full-backup' ? sanitizeSettings(data.settings) : null,
    voiceClips,
    incompatibleClips,
    errors: [],
  };
}

export async function applyImport(adapter, prepared, { mode, overwriteIds } = {}) {
  if (!prepared || !prepared.ok) {
    throw new Error('Cannot apply an invalid or failed import.');
  }
  if (
    mode !== undefined &&
    prepared.mode !== undefined &&
    prepared.mode !== null &&
    mode !== prepared.mode
  ) {
    throw new Error(`Import mode mismatch: expected '${prepared.mode}', received '${mode}'.`);
  }
  const resolvedMode = mode ?? prepared.mode;
  if (resolvedMode !== 'single-game' && resolvedMode !== 'full-backup') {
    throw new Error("Import mode must be 'single-game' or 'full-backup'.");
  }
  if (!adapter || typeof adapter !== 'object') {
    throw new TypeError('A storage adapter is required to apply an import.');
  }

  if (resolvedMode === 'single-game') {
    let gamesToWrite = Array.isArray(prepared.games) ? prepared.games : [];
    let clipsToWrite = Array.isArray(prepared.voiceClips) ? prepared.voiceClips : [];

    if (overwriteIds !== undefined && overwriteIds !== null) {
      const allowedOverwrites = overwriteIds instanceof Set
        ? overwriteIds
        : new Set(overwriteIds);
      const existingGameIds = await adapter.getExistingIds('games');
      const skippedGameIds = new Set();

      gamesToWrite = gamesToWrite.filter((game) => {
        if (existingGameIds.has(game.id) && !allowedOverwrites.has(game.id)) {
          skippedGameIds.add(game.id);
          return false;
        }
        return true;
      });

      if (skippedGameIds.size > 0) {
        clipsToWrite = clipsToWrite.filter((clip) => !skippedGameIds.has(clip.gameId));
      }
    }

    await adapter.putSingleGameBundle({
      games: gamesToWrite,
      voiceClips: clipsToWrite,
    });

    return {
      writtenGames: gamesToWrite.length,
      writtenClips: clipsToWrite.length,
    };
  }

  const games = Array.isArray(prepared.games) ? prepared.games : [];
  const voiceClips = Array.isArray(prepared.voiceClips) ? prepared.voiceClips : [];

  await adapter.replaceFullBackup({
    settings: sanitizeSettings(prepared.settings),
    profiles: Array.isArray(prepared.profiles) ? prepared.profiles : [],
    games,
    progress: Array.isArray(prepared.progress) ? prepared.progress : [],
    playSessions: Array.isArray(prepared.playSessions) ? prepared.playSessions : [],
    voiceClips,
  });

  return {
    writtenGames: games.length,
    writtenClips: voiceClips.length,
  };
}
