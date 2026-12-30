import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type TextbookScope = 'textbook_4am' | 'textbook_1as' | 'textbook_2as';
export type TeacherAccessScope = TextbookScope | 'diagnostic' | 'qa_review';
export type BookChapterMap = Partial<Record<TextbookScope, number[] | null>>;

const BOOK_MAX_CHAPTER: Record<TextbookScope, number> = {
  textbook_4am: 14,
  textbook_1as: 9,
  textbook_2as: 14,
};

export function normalizeBookChapters(raw?: unknown): BookChapterMap | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: BookChapterMap = {};
  let hasAny = false;
  for (const key of ['textbook_4am', 'textbook_1as', 'textbook_2as'] as TextbookScope[]) {
    if (!Object.prototype.hasOwnProperty.call(src, key)) continue;
    hasAny = true;
    const val = src[key];
    if (val === null) {
      out[key] = null;
    } else if (Array.isArray(val)) {
      const maxCh = BOOK_MAX_CHAPTER[key];
      const cleaned = Array.from(
        new Set(
          val
            .map((n) => Number(n))
            .filter((n) => Number.isInteger(n) && n >= 0 && n <= maxCh)
        )
      ).sort((a, b) => a - b);
      out[key] = cleaned.length > 0 ? cleaned : null;
    }
  }
  return hasAny ? out : undefined;
}

export interface TextbookAccessGrant {
  id: string;
  code: string;
  teacherName: string;
  note: string;
  active: boolean;
  expiresAt: string | null;
  /** Legacy global chapter filter (fallback when bookChapters[book] is unset) */
  allowedChapters: number[] | null;
  /** Per-textbook chapter permissions: null = all chapters for that book, number[] = explicit subset */
  bookChapters?: BookChapterMap;
  /** Allowed product scopes for this teacher grant (default: ['textbook_4am']) */
  scopes?: TeacherAccessScope[];
  /** Max unique browser/device IDs allowed to use this grant (null = unlimited; default 2) */
  maxDevices?: number | null;
  /** Recorded opaque device IDs bound to this grant */
  boundDevices?: string[];
  createdAt: string;
  lastAccessAt: string | null;
  lastChapter: number | null;
  accessCount: number;
}

export function normalizeGrantScopes(raw?: unknown): TeacherAccessScope[] {
  if (!Array.isArray(raw)) return ['textbook_4am'];
  const set = new Set<TeacherAccessScope>();
  for (const v of raw) {
    if (
      v === 'textbook_4am' ||
      v === 'textbook_1as' ||
      v === 'textbook_2as' ||
      v === 'diagnostic' ||
      v === 'qa_review'
    ) {
      set.add(v);
    }
  }
  if (set.size === 0) set.add('textbook_4am');
  return Array.from(set);
}

export function getAllowedTracksForScopes(scopes: TeacherAccessScope[]): string[] | null {
  const bookScopes = scopes.filter(
    (s): s is TextbookScope => s === 'textbook_4am' || s === 'textbook_1as' || s === 'textbook_2as'
  );
  if (bookScopes.length === 0) return null;
  const tracks = new Set<string>();
  if (bookScopes.includes('textbook_4am')) tracks.add('4AM');
  if (bookScopes.includes('textbook_1as')) tracks.add('1AS-ST');
  if (bookScopes.includes('textbook_2as')) tracks.add('2AS-SCI');
  return Array.from(tracks);
}

export type AccessStorageMode = 'redis' | 'firestore' | 'local_file' | 'memory';

export interface VerifiedTextbookAccess {
  authorized: boolean;
  role: 'admin' | 'teacher' | 'none';
  grantId?: string;
  teacherName?: string;
  allowedChapters: number[] | null;
  bookChapters?: BookChapterMap;
  allowedTracks?: string[] | null;
  scopes: TeacherAccessScope[];
  expiresAt?: string | null;
  reason?: 'missing' | 'invalid' | 'revoked' | 'expired' | 'chapter_locked' | 'device_limit';
}

interface SignedTeacherSessionPayload {
  gid: string;
  code: string;
  name: string;
  ch: number[] | null;
  bc?: BookChapterMap;
  sc?: TeacherAccessScope[];
  exp: number | null;
  iat: number;
}

const FIRESTORE_COLLECTION = 'qed_textbook_4am_grants';
const REDIS_HASH_KEY = 'qed:tb4:grants';
const LOCAL_STORE_PATH = path.resolve(__dirname, './data/textbook_access_grants.json');
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

let memoryGrants = new Map<string, TextbookAccessGrant>();
let detectedMode: AccessStorageMode | null = null;
let firestoreAvailable: boolean | null = null;
let localLoaded = false;

function getUpstashConfig(): { url: string; token: string } | null {
  let url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  ).trim();
  let token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();

  // Also support custom Vercel Storage prefixes (e.g. STORAGE_KV_REST_API_URL / STORAGE_KV_REST_API_TOKEN)
  if (!url || !token) {
    for (const [k, v] of Object.entries(process.env)) {
      if (!v) continue;
      if (!url && /(?:KV_REST_API_URL|REDIS_REST_URL)$/.test(k)) {
        url = v.trim();
        const prefix = k.replace(/(?:KV_REST_API_URL|REDIS_REST_URL)$/, '');
        const matchingToken =
          process.env[`${prefix}KV_REST_API_TOKEN`] ||
          process.env[`${prefix}REDIS_REST_TOKEN`];
        if (matchingToken) token = matchingToken.trim();
      }
    }
  }

  url = url.replace(/\/+$/, '');
  if (!url || !token) return null;
  return { url, token };
}

async function redisCommand<T = unknown>(command: string[]): Promise<T | null> {
  const cfg = getUpstashConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: T };
    return json.result ?? null;
  } catch {
    return null;
  }
}

function getFirebaseProjectId(): string | null {
  const envId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (envId) return envId;
  const candidates = [
    path.resolve(__dirname, '../firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const cfg = JSON.parse(fs.readFileSync(p, 'utf8')) as { projectId?: string };
        if (cfg.projectId) return cfg.projectId;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

function getSigningKey(): Buffer {
  const material =
    process.env.SESSION_SECRET?.trim() ||
    process.env.EDUCATOR_PASSCODE?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim() ||
    '';
  if (!material) return EPHEMERAL_FALLBACK_KEY;
  return crypto.createHash('sha256').update(`qed-tb4-access-v1::${material}`).digest();
}

export function normalizeAccessCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

function generateAccessCode(scopes?: TeacherAccessScope[]): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  const has4am = !scopes || scopes.includes('textbook_4am');
  const has1as = Boolean(scopes?.includes('textbook_1as'));
  const has2as = Boolean(scopes?.includes('textbook_2as'));
  const count = (has4am ? 1 : 0) + (has1as ? 1 : 0) + (has2as ? 1 : 0);
  const prefix =
    count > 1 ? 'QED-TCH' : has2as ? 'QED-2AS' : has1as ? 'QED-1AS' : 'QED-4AM';
  return `${prefix}-${suffix}`;
}

export function signTeacherAccessToken(grant: TextbookAccessGrant): string {
  const expMs = grant.expiresAt ? Date.parse(grant.expiresAt) : null;
  const payload: SignedTeacherSessionPayload = {
    gid: grant.id,
    code: grant.code,
    name: grant.teacherName,
    ch: grant.allowedChapters,
    ...(grant.bookChapters ? { bc: grant.bookChapters } : {}),
    sc: normalizeGrantScopes(grant.scopes),
    exp: expMs && Number.isFinite(expMs) ? expMs : null,
    iat: Date.now(),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningKey()).update(payloadB64).digest('base64url');
  return `tb4.${payloadB64}.${sig}`;
}

export function parseSignedTeacherAccessToken(token: string): SignedTeacherSessionPayload | null {
  if (!token || !token.startsWith('tb4.') || token.length > 1024) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payloadB64, sigB64] = parts;
  const expected = crypto.createHmac('sha256', getSigningKey()).update(payloadB64).digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as SignedTeacherSessionPayload;
    if (!parsed || typeof parsed.gid !== 'string' || typeof parsed.code !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

// ---------------- Firestore REST Helpers ----------------
function toFirestoreDoc(grant: TextbookAccessGrant) {
  const fields: Record<string, unknown> = {
    id: { stringValue: grant.id },
    code: { stringValue: grant.code },
    teacherName: { stringValue: grant.teacherName },
    note: { stringValue: grant.note },
    active: { booleanValue: grant.active },
    createdAt: { stringValue: grant.createdAt },
    accessCount: { integerValue: String(grant.accessCount) },
    expiresAt: grant.expiresAt ? { stringValue: grant.expiresAt } : { nullValue: null },
    lastAccessAt: grant.lastAccessAt ? { stringValue: grant.lastAccessAt } : { nullValue: null },
    lastChapter:
      typeof grant.lastChapter === 'number'
        ? { integerValue: String(grant.lastChapter) }
        : { nullValue: null },
    allowedChapters:
      Array.isArray(grant.allowedChapters)
        ? {
            arrayValue: {
              values: grant.allowedChapters.map((n) => ({ integerValue: String(n) })),
            },
          }
        : { nullValue: null },
    scopes: {
      arrayValue: {
        values: normalizeGrantScopes(grant.scopes).map((s) => ({ stringValue: s })),
      },
    },
    bookChaptersJson: grant.bookChapters
      ? { stringValue: JSON.stringify(grant.bookChapters) }
      : { nullValue: null },
    maxDevices:
      typeof grant.maxDevices === 'number'
        ? { integerValue: String(grant.maxDevices) }
        : { nullValue: null },
    boundDevices: {
      arrayValue: {
        values: (Array.isArray(grant.boundDevices) ? grant.boundDevices : []).map((d) => ({
          stringValue: d,
        })),
      },
    },
  };
  return { fields };
}

function fromFirestoreDoc(doc: { fields?: Record<string, Record<string, unknown>> }): TextbookAccessGrant | null {
  const f = doc.fields;
  if (!f || typeof f.id?.stringValue !== 'string' || typeof f.code?.stringValue !== 'string') {
    return null;
  }
  const chValues = (f.allowedChapters?.arrayValue as { values?: Array<{ integerValue?: string }> } | undefined)
    ?.values;
  const allowedChapters = Array.isArray(chValues)
    ? chValues
        .map((v) => Number(v.integerValue))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= 14)
    : null;
  const scopeValues = (f.scopes?.arrayValue as { values?: Array<{ stringValue?: string }> } | undefined)
    ?.values;
  const scopes = Array.isArray(scopeValues)
    ? normalizeGrantScopes(scopeValues.map((v) => v.stringValue))
    : undefined;
  let bookChapters: BookChapterMap | undefined;
  if (typeof f.bookChaptersJson?.stringValue === 'string') {
    try {
      bookChapters = normalizeBookChapters(JSON.parse(f.bookChaptersJson.stringValue));
    } catch {
      bookChapters = undefined;
    }
  }
  const maxDevices =
    typeof f.maxDevices?.integerValue === 'string'
      ? Number(f.maxDevices.integerValue)
      : f.maxDevices && 'nullValue' in f.maxDevices
        ? null
        : undefined;
  const devValues = (f.boundDevices?.arrayValue as { values?: Array<{ stringValue?: string }> } | undefined)
    ?.values;
  const boundDevices = Array.isArray(devValues)
    ? devValues.map((v) => String(v.stringValue ?? '')).filter(Boolean)
    : undefined;
  return {
    id: String(f.id.stringValue),
    code: String(f.code.stringValue),
    teacherName: String(f.teacherName?.stringValue ?? ''),
    note: String(f.note?.stringValue ?? ''),
    active: Boolean(f.active?.booleanValue),
    expiresAt: typeof f.expiresAt?.stringValue === 'string' ? f.expiresAt.stringValue : null,
    allowedChapters,
    ...(bookChapters ? { bookChapters } : {}),
    ...(scopes ? { scopes } : {}),
    ...(maxDevices !== undefined ? { maxDevices } : {}),
    ...(boundDevices ? { boundDevices } : {}),
    createdAt: String(f.createdAt?.stringValue ?? new Date().toISOString()),
    lastAccessAt: typeof f.lastAccessAt?.stringValue === 'string' ? f.lastAccessAt.stringValue : null,
    lastChapter:
      typeof f.lastChapter?.integerValue === 'string' ? Number(f.lastChapter.integerValue) : null,
    accessCount: Number(f.accessCount?.integerValue ?? 0) || 0,
  };
}

function getFirestoreBaseUrl(): string | null {
  const projectId = getFirebaseProjectId();
  if (!projectId) return null;
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${FIRESTORE_COLLECTION}`;
}

async function probeFirestore(): Promise<boolean> {
  if (firestoreAvailable !== null) return firestoreAvailable;
  const base = getFirestoreBaseUrl();
  if (!base) {
    firestoreAvailable = false;
    return false;
  }
  try {
    const res = await fetch(`${base}?pageSize=1`, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      firestoreAvailable = true;
      detectedMode = 'firestore';
      return true;
    }
    firestoreAvailable = false;
    return false;
  } catch {
    firestoreAvailable = false;
    return false;
  }
}

function ensureLocalLoaded(): void {
  if (localLoaded) return;
  localLoaded = true;
  try {
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, 'utf8')) as TextbookAccessGrant[];
      if (Array.isArray(raw)) {
        for (const g of raw) {
          if (g?.id && g?.code) memoryGrants.set(g.id, g);
        }
      }
      detectedMode = 'local_file';
    }
  } catch {
    // non-fatal
  }
}

function persistLocalBestEffort(): void {
  try {
    const dir = path.dirname(LOCAL_STORE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      LOCAL_STORE_PATH,
      JSON.stringify(Array.from(memoryGrants.values()), null, 2) + '\n',
      'utf8'
    );
    detectedMode = 'local_file';
  } catch {
    if (!detectedMode) detectedMode = 'memory';
  }
}

export async function getAccessStorageMode(): Promise<AccessStorageMode> {
  if (getUpstashConfig()) return 'redis';
  if (await probeFirestore()) return 'firestore';
  ensureLocalLoaded();
  return detectedMode || 'local_file';
}

export async function listTextbookGrants(): Promise<TextbookAccessGrant[]> {
  if (getUpstashConfig()) {
    const rawList = await redisCommand<string[]>(['HVALS', REDIS_HASH_KEY]);
    if (Array.isArray(rawList)) {
      const list: TextbookAccessGrant[] = [];
      for (const item of rawList) {
        try {
          const parsed = JSON.parse(item) as TextbookAccessGrant;
          if (parsed?.id && parsed?.code) list.push(parsed);
        } catch {
          // ignore malformed entry
        }
      }
      memoryGrants = new Map(list.map((g) => [g.id, g]));
      return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  }
  if (await probeFirestore()) {
    const base = getFirestoreBaseUrl()!;
    try {
      const res = await fetch(`${base}?pageSize=200`, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const json = (await res.json()) as {
          documents?: Array<{ fields?: Record<string, Record<string, unknown>> }>;
        };
        const list = (json.documents ?? [])
          .map(fromFirestoreDoc)
          .filter((g): g is TextbookAccessGrant => Boolean(g));
        memoryGrants = new Map(list.map((g) => [g.id, g]));
        return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      }
    } catch {
      // fall back to cache
    }
  }
  ensureLocalLoaded();
  return Array.from(memoryGrants.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function findGrantByCode(rawCode: string): Promise<TextbookAccessGrant | null> {
  const norm = normalizeAccessCode(rawCode);
  if (!norm) return null;
  const all = await listTextbookGrants();
  return all.find((g) => normalizeAccessCode(g.code) === norm) ?? null;
}

export async function findGrantById(id: string): Promise<TextbookAccessGrant | null> {
  if (!id) return null;
  const all = await listTextbookGrants();
  return all.find((g) => g.id === id) ?? null;
}

async function saveGrant(grant: TextbookAccessGrant): Promise<TextbookAccessGrant> {
  memoryGrants.set(grant.id, grant);
  if (getUpstashConfig()) {
    const ok = await redisCommand(['HSET', REDIS_HASH_KEY, grant.id, JSON.stringify(grant)]);
    if (ok !== null) return grant;
  }
  if (await probeFirestore()) {
    const base = getFirestoreBaseUrl()!;
    try {
      const res = await fetch(`${base}/${encodeURIComponent(grant.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toFirestoreDoc(grant)),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) return grant;
    } catch {
      // fall through
    }
  }
  ensureLocalLoaded();
  memoryGrants.set(grant.id, grant);
  persistLocalBestEffort();
  return grant;
}

export async function createTextbookGrant(params: {
  teacherName: string;
  note?: string;
  expiresAt?: string | null;
  allowedChapters?: number[] | null;
  bookChapters?: BookChapterMap;
  scopes?: TeacherAccessScope[];
  maxDevices?: number | null;
}): Promise<TextbookAccessGrant> {
  const cleanName = params.teacherName.trim().slice(0, 100);
  if (!cleanName) {
    throw new Error('يُرجى إدخال اسم الأستاذ.');
  }
  const cleanChapters =
    Array.isArray(params.allowedChapters) && params.allowedChapters.length > 0
      ? Array.from(
          new Set(
            params.allowedChapters
              .map((n) => Number(n))
              .filter((n) => Number.isInteger(n) && n >= 0 && n <= 14)
          )
        ).sort((a, b) => a - b)
      : null;

  const cleanBookChapters = normalizeBookChapters(params.bookChapters);

  const cleanMaxDevices =
    params.maxDevices === null
      ? null
      : typeof params.maxDevices === 'number' && Number.isInteger(params.maxDevices) && params.maxDevices >= 1 && params.maxDevices <= 20
        ? params.maxDevices
        : 2;

  const normalizedScopes = normalizeGrantScopes(params.scopes);
  const grant: TextbookAccessGrant = {
    id: `TBG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    code: generateAccessCode(normalizedScopes),
    teacherName: cleanName,
    note: (params.note || '').trim().slice(0, 160),
    active: true,
    expiresAt: params.expiresAt && Number.isFinite(Date.parse(params.expiresAt)) ? params.expiresAt : null,
    allowedChapters: cleanChapters,
    ...(cleanBookChapters ? { bookChapters: cleanBookChapters } : {}),
    scopes: normalizedScopes,
    maxDevices: cleanMaxDevices,
    boundDevices: [],
    createdAt: new Date().toISOString(),
    lastAccessAt: null,
    lastChapter: null,
    accessCount: 0,
  };
  return saveGrant(grant);
}

export async function resetGrantDevices(id: string): Promise<TextbookAccessGrant | null> {
  const existing = await findGrantById(id);
  if (!existing) return null;
  return saveGrant({
    ...existing,
    boundDevices: [],
  });
}

export async function bindOrVerifyGrantDevice(
  grantId: string,
  deviceId?: string | null
): Promise<{ ok: boolean; boundCount: number; maxDevices: number | null }> {
  const existing = await findGrantById(grantId);
  if (!existing) return { ok: true, boundCount: 0, maxDevices: null };
  const maxDevices = existing.maxDevices === undefined ? 2 : existing.maxDevices;
  const bound = Array.isArray(existing.boundDevices) ? [...existing.boundDevices] : [];
  if (!deviceId || maxDevices === null) {
    return { ok: true, boundCount: bound.length, maxDevices };
  }
  if (bound.includes(deviceId)) {
    return { ok: true, boundCount: bound.length, maxDevices };
  }
  if (bound.length >= maxDevices) {
    return { ok: false, boundCount: bound.length, maxDevices };
  }
  bound.push(deviceId);
  await saveGrant({ ...existing, boundDevices: bound });
  return { ok: true, boundCount: bound.length, maxDevices };
}

export async function updateTextbookGrant(
  id: string,
  patch: {
    teacherName?: string;
    active?: boolean;
    expiresAt?: string | null;
    allowedChapters?: number[] | null;
    bookChapters?: BookChapterMap;
    scopes?: TeacherAccessScope[];
    maxDevices?: number | null;
    note?: string;
  }
): Promise<TextbookAccessGrant | null> {
  const existing = await findGrantById(id);
  if (!existing) return null;

  const nextBookChapters =
    patch.bookChapters !== undefined
      ? normalizeBookChapters(patch.bookChapters)
      : existing.bookChapters;

  const nextMaxDevices =
    patch.maxDevices !== undefined
      ? patch.maxDevices === null
        ? null
        : typeof patch.maxDevices === 'number' &&
            Number.isInteger(patch.maxDevices) &&
            patch.maxDevices >= 1 &&
            patch.maxDevices <= 20
          ? patch.maxDevices
          : existing.maxDevices
      : existing.maxDevices;

  const updated: TextbookAccessGrant = {
    ...existing,
    teacherName:
      typeof patch.teacherName === 'string' && patch.teacherName.trim()
        ? patch.teacherName.trim().slice(0, 100)
        : existing.teacherName,
    active: typeof patch.active === 'boolean' ? patch.active : existing.active,
    expiresAt:
      patch.expiresAt !== undefined
        ? patch.expiresAt && Number.isFinite(Date.parse(patch.expiresAt))
          ? patch.expiresAt
          : null
        : existing.expiresAt,
    allowedChapters:
      patch.allowedChapters !== undefined
        ? Array.isArray(patch.allowedChapters) && patch.allowedChapters.length > 0
          ? Array.from(
              new Set(
                patch.allowedChapters
                  .map((n) => Number(n))
                  .filter((n) => Number.isInteger(n) && n >= 0 && n <= 14)
              )
            ).sort((a, b) => a - b)
          : null
        : existing.allowedChapters,
    ...(nextBookChapters ? { bookChapters: nextBookChapters } : {}),
    scopes: patch.scopes !== undefined ? normalizeGrantScopes(patch.scopes) : existing.scopes,
    maxDevices: nextMaxDevices,
    note: typeof patch.note === 'string' ? patch.note.trim().slice(0, 160) : existing.note,
  };
  return saveGrant(updated);
}

export async function deleteTextbookGrant(id: string): Promise<boolean> {
  const existing = await findGrantById(id);
  if (!existing) return false;
  memoryGrants.delete(id);
  if (getUpstashConfig()) {
    await redisCommand(['HDEL', REDIS_HASH_KEY, id]);
    return true;
  }
  if (await probeFirestore()) {
    const base = getFirestoreBaseUrl()!;
    try {
      await fetch(`${base}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      // ignore
    }
  }
  ensureLocalLoaded();
  memoryGrants.delete(id);
  persistLocalBestEffort();
  return true;
}

export async function recordTextbookAccessHit(
  grantId: string,
  chapterNum?: number
): Promise<void> {
  const existing = await findGrantById(grantId);
  if (!existing) return;
  const updated: TextbookAccessGrant = {
    ...existing,
    lastAccessAt: new Date().toISOString(),
    lastChapter: typeof chapterNum === 'number' ? chapterNum : existing.lastChapter,
    accessCount: (existing.accessCount || 0) + 1,
  };
  await saveGrant(updated);
}

export function isGrantExpired(grant: { expiresAt: string | null }): boolean {
  if (!grant.expiresAt) return false;
  const t = Date.parse(grant.expiresAt);
  return Number.isFinite(t) && Date.now() > t;
}

export async function evaluateTeacherToken(
  token: string,
  requestedChapter?: number,
  deviceId?: string | null,
  bookScope?: TextbookScope
): Promise<VerifiedTextbookAccess> {
  const parsed = parseSignedTeacherAccessToken(token);
  if (!parsed) {
    return { authorized: false, role: 'none', allowedChapters: null, scopes: [], reason: 'invalid' };
  }

  // Check live store first so revocations, scopes, device caps & chapter edits take effect immediately
  const liveGrant = await findGrantById(parsed.gid);
  if (liveGrant) {
    const scopes = normalizeGrantScopes(liveGrant.scopes);
    if (!liveGrant.active) {
      return {
        authorized: false,
        role: 'none',
        grantId: liveGrant.id,
        teacherName: liveGrant.teacherName,
        allowedChapters: null,
        scopes,
        reason: 'revoked',
      };
    }
    if (isGrantExpired(liveGrant)) {
      return {
        authorized: false,
        role: 'none',
        grantId: liveGrant.id,
        teacherName: liveGrant.teacherName,
        allowedChapters: null,
        scopes,
        expiresAt: liveGrant.expiresAt,
        reason: 'expired',
      };
    }
    if (deviceId) {
      const devCheck = await bindOrVerifyGrantDevice(liveGrant.id, deviceId);
      if (!devCheck.ok) {
        return {
          authorized: false,
          role: 'none',
          grantId: liveGrant.id,
          teacherName: liveGrant.teacherName,
          allowedChapters: null,
          scopes,
          expiresAt: liveGrant.expiresAt,
          reason: 'device_limit',
        };
      }
    }
    const effectiveChapters =
      bookScope &&
      liveGrant.bookChapters &&
      Object.prototype.hasOwnProperty.call(liveGrant.bookChapters, bookScope)
        ? (liveGrant.bookChapters[bookScope] ?? null)
        : liveGrant.allowedChapters;

    const allowedTracks = getAllowedTracksForScopes(scopes);

    if (
      typeof requestedChapter === 'number' &&
      requestedChapter > 0 &&
      Array.isArray(effectiveChapters) &&
      !effectiveChapters.includes(requestedChapter)
    ) {
      return {
        authorized: false,
        role: 'teacher',
        grantId: liveGrant.id,
        teacherName: liveGrant.teacherName,
        allowedChapters: effectiveChapters,
        bookChapters: liveGrant.bookChapters,
        allowedTracks,
        scopes,
        expiresAt: liveGrant.expiresAt,
        reason: 'chapter_locked',
      };
    }
    return {
      authorized: true,
      role: 'teacher',
      grantId: liveGrant.id,
      teacherName: liveGrant.teacherName,
      allowedChapters: effectiveChapters,
      bookChapters: liveGrant.bookChapters,
      allowedTracks,
      scopes,
      expiresAt: liveGrant.expiresAt,
    };
  }

  // Stateless cryptographic fallback if store is empty on a cold Vercel instance without Redis
  const fallbackScopes = normalizeGrantScopes(parsed.sc);
  const fallbackAllowedTracks = getAllowedTracksForScopes(fallbackScopes);
  const fallbackChapters =
    bookScope &&
    parsed.bc &&
    Object.prototype.hasOwnProperty.call(parsed.bc, bookScope)
      ? (parsed.bc[bookScope] ?? null)
      : parsed.ch;
  if (parsed.exp && Date.now() > parsed.exp) {
    return {
      authorized: false,
      role: 'none',
      grantId: parsed.gid,
      teacherName: parsed.name,
      allowedChapters: null,
      scopes: fallbackScopes,
      allowedTracks: fallbackAllowedTracks,
      expiresAt: new Date(parsed.exp).toISOString(),
      reason: 'expired',
    };
  }
  if (
    typeof requestedChapter === 'number' &&
    requestedChapter > 0 &&
    Array.isArray(fallbackChapters) &&
    !fallbackChapters.includes(requestedChapter)
  ) {
    return {
      authorized: false,
      role: 'teacher',
      grantId: parsed.gid,
      teacherName: parsed.name,
      allowedChapters: fallbackChapters,
      bookChapters: parsed.bc,
      allowedTracks: fallbackAllowedTracks,
      scopes: fallbackScopes,
      expiresAt: parsed.exp ? new Date(parsed.exp).toISOString() : null,
      reason: 'chapter_locked',
    };
  }
  return {
    authorized: true,
    role: 'teacher',
    grantId: parsed.gid,
    teacherName: parsed.name,
    allowedChapters: fallbackChapters,
    bookChapters: parsed.bc,
    allowedTracks: fallbackAllowedTracks,
    scopes: fallbackScopes,
    expiresAt: parsed.exp ? new Date(parsed.exp).toISOString() : null,
  };
}
