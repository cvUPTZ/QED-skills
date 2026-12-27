import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  appendSessionResponse,
  createAdaptiveSessionRecord,
  isValidSessionId,
  type AdaptiveSessionRecord,
  type CreateSessionParams,
  type Response,
} from '../src/lib/adaptive4am/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REDIS_HASH_KEY = 'qed:adaptive4am:sessions_v1';
const DEFAULT_LOCAL_STORE_PATH = path.resolve(__dirname, './data/adaptive4am_sessions.json');

function getUpstashConfig(): { url: string; token: string } | null {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

async function redisCommand<T = unknown>(args: (string | number)[]): Promise<T | null> {
  const cfg = getUpstashConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: T; error?: string };
    if (data.error) return null;
    return data.result ?? null;
  } catch {
    return null;
  }
}

export interface Adaptive4amServerStore {
  createSession(params: CreateSessionParams): Promise<AdaptiveSessionRecord>;
  getSession(sessionId: string): Promise<AdaptiveSessionRecord | null>;
  appendResponse(sessionId: string, response: Response, now?: number): Promise<AdaptiveSessionRecord>;
  listSessions(filters?: {
    classId?: string;
    studentPseudoId?: string;
    track?: string;
  }): Promise<AdaptiveSessionRecord[]>;
}

/**
 * Persistent append-only store for Adaptive 4AM sessions.
 * Uses Upstash Redis when configured (unless `disableRedis: true` in isolated file tests),
 * with atomic temp-file + rename JSON persistence on disk.
 */
export function createAdaptive4amServerStore(opts?: {
  localStorePath?: string;
  disableRedis?: boolean;
}): Adaptive4amServerStore {
  const storePath = opts?.localStorePath || DEFAULT_LOCAL_STORE_PATH;
  const useRedis = (): boolean => !opts?.disableRedis && Boolean(getUpstashConfig());

  const memorySessions = new Map<string, AdaptiveSessionRecord>();
  let localLoaded = false;

  const ensureLocalLoaded = (): void => {
    if (localLoaded) return;
    localLoaded = true;
    try {
      if (!fs.existsSync(storePath)) return;
      const raw = JSON.parse(fs.readFileSync(storePath, 'utf8')) as AdaptiveSessionRecord[];
      if (Array.isArray(raw)) {
        for (const rec of raw) {
          if (rec && rec.sessionId && Array.isArray(rec.responses)) {
            memorySessions.set(rec.sessionId, rec);
          }
        }
      }
    } catch {
      // Ignore corrupt local file on startup
    }
  };

  const persistLocalAtomic = (): void => {
    try {
      const dir = path.dirname(storePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const list = Array.from(memorySessions.values()).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
      const tmpPath = `${storePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(list, null, 2), 'utf8');
      fs.renameSync(tmpPath, storePath);
    } catch {
      // Read-only serverless filesystem fallback when Redis is unavailable
    }
  };

  const saveRecord = async (record: AdaptiveSessionRecord): Promise<AdaptiveSessionRecord> => {
    // Enforce append-only invariant before persisting
    const existing = await getSession(record.sessionId);
    if (existing && record.responses.length < existing.responses.length) {
      throw new Error('Append-only invariant violated: response log cannot shrink.');
    }
    memorySessions.set(record.sessionId, record);
    if (useRedis()) {
      await redisCommand(['HSET', REDIS_HASH_KEY, record.sessionId, JSON.stringify(record)]);
      return record;
    }
    ensureLocalLoaded();
    memorySessions.set(record.sessionId, record);
    persistLocalAtomic();
    return record;
  };

  const getSession = async (sessionId: string): Promise<AdaptiveSessionRecord | null> => {
    if (!isValidSessionId(sessionId)) return null;
    if (useRedis()) {
      const raw = await redisCommand<string>(['HGET', REDIS_HASH_KEY, sessionId]);
      if (typeof raw === 'string' && raw.trim()) {
        try {
          const parsed = JSON.parse(raw) as AdaptiveSessionRecord;
          if (parsed && parsed.sessionId && Array.isArray(parsed.responses)) {
            memorySessions.set(parsed.sessionId, parsed);
            return parsed;
          }
        } catch {
          return null;
        }
      }
      return memorySessions.get(sessionId) ?? null;
    }
    ensureLocalLoaded();
    return memorySessions.get(sessionId) ?? null;
  };

  const createSession = async (params: CreateSessionParams): Promise<AdaptiveSessionRecord> => {
    const rec = createAdaptiveSessionRecord(params);
    return saveRecord(rec);
  };

  const appendResponse = async (
    sessionId: string,
    response: Response,
    now?: number
  ): Promise<AdaptiveSessionRecord> => {
    const existing = await getSession(sessionId);
    if (!existing) {
      throw new Error(`Adaptive session "${sessionId}" not found.`);
    }
    const updated = appendSessionResponse(existing, response, now);
    return saveRecord(updated);
  };

  const listSessions = async (filters?: {
    classId?: string;
    studentPseudoId?: string;
    track?: string;
  }): Promise<AdaptiveSessionRecord[]> => {
    let list: AdaptiveSessionRecord[] = [];
    if (useRedis()) {
      const raw = await redisCommand<string[]>(['HVALS', REDIS_HASH_KEY]);
      if (Array.isArray(raw)) {
        for (const entry of raw) {
          try {
            const parsed = JSON.parse(entry) as AdaptiveSessionRecord;
            if (parsed && parsed.sessionId && Array.isArray(parsed.responses)) {
              memorySessions.set(parsed.sessionId, parsed);
              list.push(parsed);
            }
          } catch {
            // ignore malformed
          }
        }
      }
    } else {
      ensureLocalLoaded();
      list = Array.from(memorySessions.values());
    }

    return list
      .filter((r) => {
        if (filters?.classId && r.classId !== filters.classId) return false;
        if (filters?.studentPseudoId && r.studentPseudoId !== filters.studentPseudoId) return false;
        if (filters?.track && r.track !== filters.track) return false;
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  };

  return {
    createSession,
    getSession,
    appendResponse,
    listSessions,
  };
}

export const defaultAdaptive4amStore = createAdaptive4amServerStore();
