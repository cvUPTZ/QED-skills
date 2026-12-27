import { ADAPTIVE_ENGINE_VERSION, deriveAllStatuses, nextStep } from './engine.js';
import type { EngineConfig, NextStepResult } from './engine.js';
import type { Confidence, Item, PrerequisiteGraph, Response, SkillStatus } from './types.js';

export const ADAPTIVE_4AM_STORAGE_PREFIX = 'qed_adaptive4am_session_v1:';
export const ADAPTIVE_4AM_ACTIVE_SESSION_KEY = 'qed_adaptive4am_active_session_id_v1';

const PSEUDO_ID_RE = /^STU-[A-Z0-9]{2,8}-[A-Z0-9]{6,16}$/;
const SESSION_ID_RE = /^SES-[A-Z0-9]{2,8}-[A-Z0-9]{8,24}$/;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface AdaptiveSessionRecord {
  sessionId: string;
  /** Opaque pseudonymous student identifier — never a real name or personal email. */
  studentPseudoId: string;
  /** Optional class scoping identifier for pilot / teacher views. */
  classId?: string;
  track: string;
  itemBankVersion: string;
  engineVersion: string;
  startedAt: string;
  updatedAt: string;
  /** Strictly append-only chronological log of student/teacher-marked responses. */
  responses: readonly Response[];
}

export interface CreateSessionParams {
  track?: string;
  itemBankVersion: string;
  engineVersion?: string;
  studentPseudoId?: string;
  classId?: string;
  sessionId?: string;
  now?: number;
}

export interface AdaptiveSessionStorageAdapter {
  save(record: AdaptiveSessionRecord): void | Promise<void>;
  load(sessionId: string): AdaptiveSessionRecord | null | Promise<AdaptiveSessionRecord | null>;
  list?(): AdaptiveSessionRecord[] | Promise<AdaptiveSessionRecord[]>;
}

function randomChars(length: number): string {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    // Deterministic fallback only if Web Crypto is unavailable
    let s = Date.now() >>> 0;
    for (let i = 0; i < length; i++) {
      s = (Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5) >>> 0;
      bytes[i] = s & 0xff;
    }
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

export function generatePseudonymousStudentId(track = '4AM'): string {
  const cleanTrack = track.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || '4AM';
  return `STU-${cleanTrack}-${randomChars(8)}`;
}

export function generateSessionId(track = '4AM'): string {
  const cleanTrack = track.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || '4AM';
  return `SES-${cleanTrack}-${randomChars(12)}`;
}

export function isValidPseudonymousStudentId(id: string): boolean {
  return typeof id === 'string' && PSEUDO_ID_RE.test(id.trim());
}

export function isValidSessionId(id: string): boolean {
  return typeof id === 'string' && SESSION_ID_RE.test(id.trim());
}

const VALID_CONFIDENCES: ReadonlySet<Confidence> = new Set(['sure', 'unsure', 'guess']);

export function validateResponsePayload(res: Response): string | null {
  if (!res || typeof res !== 'object') return 'Response must be an object.';
  if (typeof res.itemId !== 'string' || !res.itemId.trim()) return 'Response itemId is required.';
  if (typeof res.choiceId !== 'string' || !res.choiceId.trim()) return 'Response choiceId is required.';
  if (res.correct !== null && typeof res.correct !== 'boolean') {
    return 'Response correct must be boolean or null.';
  }
  if (res.confidence !== undefined && !VALID_CONFIDENCES.has(res.confidence)) {
    return `Invalid confidence "${String(res.confidence)}".`;
  }
  if (typeof res.ms !== 'number' || !Number.isFinite(res.ms) || res.ms < 0) {
    return 'Response ms must be a non-negative finite number.';
  }
  if (typeof res.at !== 'string' || !Number.isFinite(Date.parse(res.at))) {
    return 'Response at must be a valid ISO timestamp.';
  }
  return null;
}

export function createAdaptiveSessionRecord(params: CreateSessionParams): AdaptiveSessionRecord {
  const track = (params.track || '4AM').trim() || '4AM';
  if (!params.itemBankVersion?.trim()) {
    throw new Error('itemBankVersion is required when creating an adaptive session.');
  }
  const studentPseudoId = params.studentPseudoId?.trim() || generatePseudonymousStudentId(track);
  if (!isValidPseudonymousStudentId(studentPseudoId)) {
    throw new Error(`Invalid pseudonymous student ID "${studentPseudoId}".`);
  }
  const sessionId = params.sessionId?.trim() || generateSessionId(track);
  if (!isValidSessionId(sessionId)) {
    throw new Error(`Invalid session ID "${sessionId}".`);
  }
  const nowIso = new Date(params.now ?? Date.now()).toISOString();

  return {
    sessionId,
    studentPseudoId,
    ...(params.classId?.trim() ? { classId: params.classId.trim() } : {}),
    track,
    itemBankVersion: params.itemBankVersion.trim(),
    engineVersion: (params.engineVersion || ADAPTIVE_ENGINE_VERSION).trim(),
    startedAt: nowIso,
    updatedAt: nowIso,
    responses: [],
  };
}

/**
 * Pure append-only transition: returns a new session record with `response`
 * appended to the end of `record.responses` without mutating prior entries.
 */
export function appendSessionResponse(
  record: AdaptiveSessionRecord,
  response: Response,
  now?: number
): AdaptiveSessionRecord {
  const err = validateResponsePayload(response);
  if (err) {
    throw new Error(err);
  }
  const normalized: Response = {
    itemId: response.itemId.trim(),
    choiceId: response.choiceId.trim(),
    correct: response.correct,
    ...(response.confidence ? { confidence: response.confidence } : {}),
    ms: Math.round(response.ms),
    at: response.at,
  };
  return {
    ...record,
    updatedAt: new Date(now ?? Date.parse(normalized.at)).toISOString(),
    responses: [...record.responses, normalized],
  };
}

export interface MinimalKeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  length?: number;
  key?(index: number): string | null;
}

/**
 * Browser localStorage-backed adapter (also accepts an injected mock storage in tests).
 */
export function createLocalStorageAdapter(
  storage?: MinimalKeyValueStorage | null
): AdaptiveSessionStorageAdapter {
  const getStore = (): MinimalKeyValueStorage | null => {
    if (storage !== undefined) return storage;
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    return null;
  };

  return {
    save(record: AdaptiveSessionRecord): void {
      const store = getStore();
      if (!store) return;
      store.setItem(`${ADAPTIVE_4AM_STORAGE_PREFIX}${record.sessionId}`, JSON.stringify(record));
      store.setItem(ADAPTIVE_4AM_ACTIVE_SESSION_KEY, record.sessionId);
    },
    load(sessionId: string): AdaptiveSessionRecord | null {
      const store = getStore();
      if (!store) return null;
      const raw = store.getItem(`${ADAPTIVE_4AM_STORAGE_PREFIX}${sessionId}`);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw) as AdaptiveSessionRecord;
        if (!parsed || !parsed.sessionId || !Array.isArray(parsed.responses)) return null;
        return parsed;
      } catch {
        return null;
      }
    },
    list(): AdaptiveSessionRecord[] {
      const store = getStore();
      if (!store || typeof store.length !== 'number' || typeof store.key !== 'function') return [];
      const out: AdaptiveSessionRecord[] = [];
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i);
        if (!k || !k.startsWith(ADAPTIVE_4AM_STORAGE_PREFIX)) continue;
        const raw = store.getItem(k);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as AdaptiveSessionRecord;
          if (parsed && parsed.sessionId && Array.isArray(parsed.responses)) {
            out.push(parsed);
          }
        } catch {
          // skip corrupt entries
        }
      }
      return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
  };
}

export function createMemoryStorageAdapter(): AdaptiveSessionStorageAdapter {
  const map = new Map<string, string>();
  return {
    save(record: AdaptiveSessionRecord): void {
      map.set(record.sessionId, JSON.stringify(record));
    },
    load(sessionId: string): AdaptiveSessionRecord | null {
      const raw = map.get(sessionId);
      return raw ? (JSON.parse(raw) as AdaptiveSessionRecord) : null;
    },
    list(): AdaptiveSessionRecord[] {
      return Array.from(map.values())
        .map((r) => JSON.parse(r) as AdaptiveSessionRecord)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
  };
}

export interface ResumedSessionView {
  record: AdaptiveSessionRecord;
  statuses: Record<string, SkillStatus>;
  next: NextStepResult;
}

/**
 * Loads an append-only session from storage and derives current statuses + next item
 * freshly from its response history (so reloading mid-session always returns the
 * exact same next item, and rule updates apply cleanly without losing raw data).
 */
export async function resumeAdaptiveSession(
  storage: AdaptiveSessionStorageAdapter,
  sessionId: string,
  graph: PrerequisiteGraph,
  items: readonly Item[],
  now: number,
  config: EngineConfig = {}
): Promise<ResumedSessionView | null> {
  const record = await storage.load(sessionId);
  if (!record) return null;

  const startedAtMs = Date.parse(record.startedAt);
  const effectiveConfig: EngineConfig = {
    ...config,
    startedAtMs: Number.isFinite(startedAtMs) ? startedAtMs : config.startedAtMs,
  };

  const statuses = deriveAllStatuses(graph, items, record.responses);
  const next = nextStep(graph, items, record.responses, now, effectiveConfig);
  return { record, statuses, next };
}
