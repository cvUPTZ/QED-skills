import 'dotenv/config';
import crypto from 'node:crypto';
import express, { Express, NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  applyDiagnosticSessionAction,
  applyEducatorDiagnosticDecision,
  createDiagnosticSession,
  DiagnosticActionPayload,
  DiagnosticScopeMode,
  EducatorDecisionAction,
  generatePaperDiagnosticPacket,
  getDatasetPreflightReport,
  getDiagnosticSessionView,
  getEducatorQAOverview,
  getEducatorRawDiagnosticDataset,
  getPublicDiagnosticCatalog,
  inspectDiagnosticSessionForEducator,
  PublicationGateStatus,
  RequestedTermCode,
  updateDiagnosticItemQA,
  VALID_QA_GATE_STATUSES,
} from './diagnosticEngine.js';
import type { FieldResponseValue } from '../src/lib/responseSystem/index.js';
import { exportTeacherQaWorkbookToBuffer } from './teacherQaXlsx.js';
import {
  getTextbook4amChapterPayload,
  searchTextbook4amServer,
} from './textbook4amService.js';
import {
  getTextbook1asChapterPayload,
  searchTextbook1asServer,
} from './textbook1asService.js';
import {
  getTextbook2asChapterPayload,
  searchTextbook2as,
} from './textbook2asService.js';
import { buildWorkflowDashboardOverview } from './workflowDashboardService.js';
import {
  createTeacherAuditReport,
  findTeacherAuditReportById,
  listTeacherAuditReports,
  resolveTeacherAuditReport,
  type AdminResolutionStatus,
  type TeacherAuditVerdict,
} from './teacherAuditStore.js';
import { defaultAdaptive4amStore } from './adaptive4amStore.js';
import {
  ADAPTIVE_ENGINE_VERSION,
  PILOT_BANK_4AM,
  buildClassTeacherOverview,
  buildPilotLogsCsv,
  isAdaptive4amEnabled,
  isValidPseudonymousStudentId,
  isValidSessionId,
  markOpenAnswerAppendOnly,
  normalizeClassId,
  validateResponsePayload,
  type Response as Adaptive4amResponse,
} from '../src/lib/adaptive4am/index.js';
import {
  bindOrVerifyGrantDevice,
  createTextbookGrant,
  deleteTextbookGrant,
  evaluateTeacherToken,
  findGrantByCode,
  getAccessStorageMode,
  getAllowedTracksForScopes,
  isGrantExpired,
  listTextbookGrants,
  normalizeBookChapters,
  normalizeGrantScopes,
  parseSignedTeacherAccessToken,
  recordTextbookAccessHit,
  resetGrantDevices,
  signTeacherAccessToken,
  BookChapterMap,
  TeacherAccessScope,
  TextbookScope,
  updateTextbookGrant,
  VerifiedTextbookAccess,
} from './textbookAccessStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Algerian curriculum skill catalog (1AP–3AS) once at startup for accurate skill tagging
interface SkillCatalogNode {
  id: string;
  g: string;
  d: string;
  name: string;
}

const VALID_SKILL_IDS = new Set<string>();
const SKILLS_BY_GRADE = new Map<string, string[]>();
let COMPACT_SKILL_SUMMARY = '';

function resolveCurriculumGraphPath(): string | null {
  const candidates = [
    path.resolve(__dirname, '../src/data/curriculumGraph.json'),
    path.resolve(process.cwd(), 'src/data/curriculumGraph.json'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function loadCurriculumCatalog(): void {
  try {
    const graphPath = resolveCurriculumGraphPath();
    if (!graphPath) return;
    const raw = JSON.parse(fs.readFileSync(graphPath, 'utf8')) as {
      D?: { nodes?: SkillCatalogNode[] };
    };
    const nodes = raw?.D?.nodes ?? [];
    for (const node of nodes) {
      if (!node?.id || !node?.g) continue;
      VALID_SKILL_IDS.add(node.id);
      const list = SKILLS_BY_GRADE.get(node.g) ?? [];
      list.push(`${node.id}: ${node.name}`);
      SKILLS_BY_GRADE.set(node.g, list);
    }
    const summaryParts: string[] = [];
    for (const [grade, entries] of SKILLS_BY_GRADE.entries()) {
      summaryParts.push(`[${grade}]\n${entries.join('\n')}`);
    }
    COMPACT_SKILL_SUMMARY = summaryParts.join('\n\n');
  } catch {
    // Non-fatal: server still operates even if catalog file is missing
  }
}

loadCurriculumCatalog();

function detectGradeFromHint(fileName: string, gradeHint?: string, folderPath?: string): string | null {
  const explicit = (gradeHint || '').trim().toUpperCase();
  if (SKILLS_BY_GRADE.has(explicit)) return explicit;

  const combined = `${folderPath || ''} ${fileName}`.toUpperCase();
  const match = combined.match(/\b([1-5]AP|[1-4]AM|[1-3]AS)\b/);
  if (match && SKILLS_BY_GRADE.has(match[1])) return match[1];
  if (/\bBEM\b|شهادة التعليم المتوسط/.test(combined)) return '4AM';
  if (/\bBAC\b|بكالوريا/.test(combined)) return '3AS';
  return null;
}

function buildSkillReferenceBlock(detectedGrade: string | null): string {
  if (detectedGrade && SKILLS_BY_GRADE.has(detectedGrade)) {
    const order = ['1AP', '2AP', '3AP', '4AP', '5AP', '1AM', '2AM', '3AM', '4AM', '1AS', '2AS', '3AS'];
    const idx = order.indexOf(detectedGrade);
    const gradesToInclude = [detectedGrade];
    if (idx > 0) gradesToInclude.push(order[idx - 1]);
    if (idx > 1) gradesToInclude.push(order[idx - 2]);
    return gradesToInclude
      .map((g) => `[${g}]\n${(SKILLS_BY_GRADE.get(g) ?? []).join('\n')}`)
      .join('\n\n');
  }
  return COMPACT_SKILL_SUMMARY;
}

const DECORTICATE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    documentSummary: {
      type: 'string',
      description: 'Brief Arabic title/summary of the exam PDF (grade, term, year, source).',
    },
    detectedGrade: {
      type: 'string',
      description: 'Detected Algerian grade code such as 4AM, 3AM, 2AM, 1AM, 1AS, 2AS, 3AS, or 5AP.',
    },
    exercises: {
      type: 'array',
      description: 'All math exercises and integrative situations (الوضعية الإدماجية) extracted from the PDF.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Unique exercise ID like DZX-4AM-E01.' },
          level: { type: 'string', description: 'Short Arabic source/level label e.g. dzexams · 4AM ف1.' },
          chapter: { type: 'string', description: 'Short Arabic math topic e.g. الجذور و PGCD أو طالس.' },
          indexLabel: { type: 'string', description: 'Concise Arabic index label with points.' },
          title: { type: 'string', description: 'Arabic title of the exercise.' },
          points: { type: 'number', description: 'Total points for this exercise (e.g. 3 or 8).' },
          statement: {
            type: 'string',
            description:
              "Complete Arabic statement of the exercise. Wrap mathematical formulas/expressions in <span dir='ltr' class='math'>...</span>.",
          },
          transferVariant: {
            type: 'string',
            description: 'A parallel Arabic transfer exercise with new numbers and its final answer.',
          },
          lanes: {
            type: 'array',
            description: 'Question lanes grouping step IDs by exam question.',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string', description: 'Question label like سؤال 1 or الجزء الأول.' },
                stepIds: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: ['label', 'stepIds'],
            },
          },
          steps: {
            type: 'array',
            description: 'Atomic pedagogical steps forming a valid acyclic dependency DAG.',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', description: 'Step ID S1, S2, S3...' },
                num: { type: 'string', description: 'Zero-padded step number 01, 02, 03...' },
                verb: {
                  type: 'string',
                  description:
                    'One canonical Arabic math verb: احسب | أوجد | عيّن | حلّ | بيّن | برهن | استنتج | اكتب | اجعل',
                },
                pts: { type: 'string', description: 'Points string like 0.75 ن or 1 ن.' },
                row: { type: 'integer', description: 'Vertical row index within its lane (0, 1, 2...).' },
                title: { type: 'string', description: 'Concise Arabic step title (4-8 words).' },
                result: { type: 'string', description: 'Exact mathematical result of this step.' },
                prereq: { type: 'string', description: 'Concise Arabic prerequisite concept name.' },
                skillId: {
                  type: 'string',
                  description: 'Exact Algerian curriculum skill ID from the provided catalog (e.g. 4AM-001).',
                },
                prereqSkillId: {
                  type: 'string',
                  description: 'Exact prerequisite curriculum skill ID from the catalog, or empty string.',
                },
                deps: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'List of prior step IDs this step depends on (strictly acyclic).',
                },
                iso: {
                  type: 'string',
                  description:
                    'Isolated entry prompt assuming prior step results (to bypass error cascade), or empty string if deps is empty.',
                },
                clue: { type: 'string', description: 'What wording/structure in the exercise triggers this method.' },
                alternatives: { type: 'string', description: 'Valid alternative method if any.' },
                trap: { type: 'string', description: 'Most common Algerian student mistake on this step.' },
                probe: {
                  type: 'string',
                  description: '1-minute discriminating diagnostic micro-question with its short answer.',
                },
                hints: {
                  type: 'array',
                  items: { type: 'string' },
                  description:
                    'Exactly 4 progressive Arabic hints: 1) توجيه الانتباه 2) اختيار الأداة 3) الخطوة الموالية 4) مثال موازٍ.',
                },
              },
              required: [
                'id',
                'num',
                'verb',
                'pts',
                'row',
                'title',
                'result',
                'prereq',
                'skillId',
                'deps',
                'clue',
                'trap',
                'probe',
                'hints',
              ],
            },
          },
        },
        required: ['id', 'level', 'chapter', 'title', 'points', 'statement', 'transferVariant', 'lanes', 'steps'],
      },
    },
  },
  required: ['documentSummary', 'detectedGrade', 'exercises'],
};

const MAX_PDF_BASE64_LEN = 24 * 1024 * 1024; // ~18MB binary PDF cap

function sanitizePlainString(val: unknown, maxLen = 4000): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// ============================================================================
// Server-Side Rate Limiting & Signed Stateless Educator Auth
// ============================================================================
interface RateBucket {
  count: number;
  resetAt: number;
}

function createRateLimiter(windowMs: number, maxRequests: number) {
  const buckets = new Map<string, RateBucket>();
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const existing = buckets.get(ip);
    if (!existing || now > existing.resetAt) {
      buckets.set(ip, { count: 1, resetAt: now + windowMs });
      if (buckets.size > 5000) {
        for (const [k, v] of buckets.entries()) {
          if (now > v.resetAt) buckets.delete(k);
        }
      }
      next();
      return;
    }
    if (existing.count >= maxRequests) {
      res.status(429).json({
        error: 'تم تجاوز عدد المحاولات المسموح به مؤقتاً. انتظر قليلاً ثم أعد المحاولة.',
      });
      return;
    }
    existing.count += 1;
    next();
  };
}

interface ClaimedEducatorCredential {
  salt: string;
  hashHex: string;
}

let claimedEducatorCredential: ClaimedEducatorCredential | null = null;
const REVOKED_EDUCATOR_JTIS = new Set<string>();
const EDUCATOR_TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const EPHEMERAL_EDUCATOR_SIGNING_KEY = crypto.randomBytes(32);

function getEducatorSigningKey(): Buffer {
  const material =
    process.env.SESSION_SECRET?.trim() ||
    process.env.EDUCATOR_PASSCODE?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim() ||
    '';
  if (!material) return EPHEMERAL_EDUCATOR_SIGNING_KEY;
  return crypto.createHash('sha256').update(`qed-edu-token-v2::${material}`).digest();
}

function getEnvEducatorPasscode(): string {
  return (process.env.EDUCATOR_PASSCODE || '').trim();
}

function getEducatorAuthStatus(): { configured: boolean; source: 'env' | 'claimed' | 'unclaimed' } {
  if (getEnvEducatorPasscode()) {
    return { configured: true, source: 'env' };
  }
  if (claimedEducatorCredential) {
    return { configured: true, source: 'claimed' };
  }
  return { configured: false, source: 'unclaimed' };
}

function timingSafeStringMatch(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function verifyEducatorPasscode(candidate: string): boolean {
  const clean = candidate.trim();
  if (!clean) return false;
  const envPass = getEnvEducatorPasscode();
  if (envPass) {
    return timingSafeStringMatch(clean, envPass);
  }
  if (!claimedEducatorCredential) return false;
  const derived = crypto.scryptSync(clean, claimedEducatorCredential.salt, 64);
  const stored = Buffer.from(claimedEducatorCredential.hashHex, 'hex');
  return stored.length === derived.length && crypto.timingSafeEqual(derived, stored);
}

function issueEducatorToken(): string {
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({
      iat: now,
      exp: now + EDUCATOR_TOKEN_TTL_MS,
      jti: crypto.randomBytes(12).toString('base64url'),
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getEducatorSigningKey())
    .update(payload)
    .digest('base64url');
  return `edu.${payload}.${sig}`;
}

function parseVerifiedEducatorToken(token: string): { exp: number; jti: string } | null {
  if (!token || !token.startsWith('edu.') || token.length > 512) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getEducatorSigningKey())
    .update(payloadB64)
    .digest();
  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }
  if (providedSig.length !== expectedSig.length || !crypto.timingSafeEqual(providedSig, expectedSig)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      exp?: number;
      jti?: string;
    };
    if (typeof parsed.exp !== 'number' || typeof parsed.jti !== 'string') return null;
    if (Date.now() > parsed.exp) return null;
    if (REVOKED_EDUCATOR_JTIS.has(parsed.jti)) return null;
    return { exp: parsed.exp, jti: parsed.jti };
  } catch {
    return null;
  }
}

const EDUCATOR_GATE_COOKIE = 'qed_edu_gate';
const TEXTBOOK_ACCESS_COOKIE = 'qed_tb4_access';
const TEXTBOOK_DEVICE_COOKIE = 'qed_tb4_dev';
const TEXTBOOK_COOKIE_TTL_SEC = 30 * 24 * 60 * 60; // 30 days (live grant expiry/revocation enforced server-side)
const DEVICE_COOKIE_TTL_SEC = 365 * 24 * 60 * 60; // 1 year opaque browser device id

function buildCookieHeader(req: Request, name: string, value: string, maxAgeSec: number): string {
  const attrs = [`${name}=${value}`, 'Path=/', 'HttpOnly', `Max-Age=${maxAgeSec}`];
  if (isSecureRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  return attrs.join('; ');
}

function getOrCreateDeviceId(req: Request, res: Response): string {
  const existing = extractCookieValue(req, TEXTBOOK_DEVICE_COOKIE);
  if (existing && /^[a-f0-9]{16,64}$/i.test(existing)) {
    return existing;
  }
  const fresh = crypto.randomBytes(16).toString('hex');
  res.append('Set-Cookie', buildCookieHeader(req, TEXTBOOK_DEVICE_COOKIE, fresh, DEVICE_COOKIE_TTL_SEC));
  return fresh;
}

function setTextbookAccessCookie(req: Request, res: Response, token: string): void {
  res.append('Set-Cookie', buildCookieHeader(req, TEXTBOOK_ACCESS_COOKIE, token, TEXTBOOK_COOKIE_TTL_SEC));
}

function clearTextbookAccessCookie(req: Request, res: Response): void {
  res.append('Set-Cookie', buildCookieHeader(req, TEXTBOOK_ACCESS_COOKIE, '', 0));
}

async function verifyTextbookRequestAccess(
  req: Request,
  requestedChapter?: number,
  bookScope?: TextbookScope
): Promise<VerifiedTextbookAccess> {
  // 1. Explicit Educator Studio Bearer header always identifies an active Admin API call.
  const bearerEduToken = extractBearerToken(req);
  if (isValidEducatorToken(bearerEduToken)) {
    return {
      authorized: true,
      role: 'admin',
      teacherName: 'المشرف (وضع الأستاذ)',
      allowedChapters: null,
      allowedTracks: null,
      scopes: ['textbook_4am', 'textbook_1as', 'textbook_2as', 'diagnostic', 'qa_review'],
      expiresAt: null,
    };
  }

  // 2. If a Teacher key/cookie is present, honor the scoped Teacher grant strictly
  //    (NEVER silently elevate a scoped Teacher session to Admin via a leftover admin cookie).
  const headerKey =
    typeof req.headers['x-textbook-key'] === 'string' ? req.headers['x-textbook-key'].trim() : '';
  const tbToken = headerKey || extractCookieValue(req, TEXTBOOK_ACCESS_COOKIE);
  if (tbToken) {
    const devId = extractCookieValue(req, TEXTBOOK_DEVICE_COOKIE) || null;
    return evaluateTeacherToken(tbToken, requestedChapter, devId, bookScope);
  }

  // 3. Only when no Teacher session is active, allow an authenticated Admin browser cookie.
  const cookieEduToken = extractCookieValue(req, EDUCATOR_GATE_COOKIE);
  if (isValidEducatorToken(cookieEduToken)) {
    return {
      authorized: true,
      role: 'admin',
      teacherName: 'المشرف (وضع الأستاذ)',
      allowedChapters: null,
      allowedTracks: null,
      scopes: ['textbook_4am', 'textbook_1as', 'textbook_2as', 'diagnostic', 'qa_review'],
      expiresAt: null,
    };
  }

  return { authorized: false, role: 'none', allowedChapters: null, scopes: [], reason: 'missing' };
}

function extractCookieValue(req: Request, name: string): string {
  const raw = req.headers.cookie || '';
  if (!raw) return '';
  const parts = raw.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return part.slice(idx + 1).trim();
    }
  }
  return '';
}

function isSecureRequest(req: Request): boolean {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

function setEducatorGateCookie(req: Request, res: Response, token: string): void {
  const maxAgeSec = Math.floor(EDUCATOR_TOKEN_TTL_MS / 1000);
  const attrs = [
    `${EDUCATOR_GATE_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isSecureRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

function clearEducatorGateCookie(req: Request, res: Response): void {
  const attrs = [`${EDUCATOR_GATE_COOKIE}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isSecureRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

export function isValidEducatorToken(token: string): boolean {
  return parseVerifiedEducatorToken(token) !== null;
}

function requireEducatorAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!isValidEducatorToken(token)) {
    res.status(401).json({ error: 'الدخول مخصّص للأساتذة فقط. يُرجى تسجيل الدخول أولاً.' });
    return;
  }
  next();
}

function isEducatorRestrictedAssetPath(normalizedLowerPath: string): boolean {
  // Student-facing 4AM textbook probes are public in production bundles too
  if (normalizedLowerPath === '/src/data/textbook4amprobes.json') return false;
  // Production code-split Educator chunk
  if (normalizedLowerPath.startsWith('/assets/educatorstudioshell')) return true;
  // Dev-mode Educator-only modules & curriculum graph data
  if (
    normalizedLowerPath.startsWith('/src/components/educatorstudioshell') ||
    normalizedLowerPath.startsWith('/src/data/') ||
    normalizedLowerPath.startsWith('/src/lib/curriculum') ||
    normalizedLowerPath.startsWith('/src/lib/decortiqueur') ||
    normalizedLowerPath.startsWith('/src/lib/diagnosticrunner') ||
    normalizedLowerPath.startsWith('/src/lib/exambuilder') ||
    normalizedLowerPath.startsWith('/src/lib/pathplanner') ||
    normalizedLowerPath.startsWith('/src/lib/qareview') ||
    normalizedLowerPath.startsWith('/server/')
  ) {
    return true;
  }
  return false;
}

const VALID_TOKEN_RE = /^(v2\.[A-Za-z0-9_-]{32,16000}|[A-Za-z0-9_-]{16,120})$/;

function extractDiagSessionToken(req: Request): string {
  const headerVal = req.headers['x-diag-session'];
  if (typeof headerVal === 'string' && headerVal.trim()) {
    return headerVal.trim();
  }
  const paramVal = typeof req.params?.token === 'string' ? req.params.token.trim() : '';
  return paramVal;
}

function parseDiagnosticAction(body: unknown): DiagnosticActionPayload | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const action = b.action;
  switch (action) {
    case 'switch_alt':
    case 'toggle_isolated':
    case 'reveal_hint':
    case 'skip_to_transfer':
    case 'skip_item':
    case 'next_item':
    case 'finish_early':
      return { action };
    case 'submit_phase1': {
      const elapsedMs =
        typeof b.elapsedMs === 'number' && Number.isFinite(b.elapsedMs) && b.elapsedMs >= 0
          ? Math.round(b.elapsedMs)
          : undefined;
      let contractFields: Record<string, FieldResponseValue> | undefined;
      if (b.contractFields && typeof b.contractFields === 'object' && !Array.isArray(b.contractFields)) {
        const keys = Object.keys(b.contractFields as Record<string, unknown>);
        if (keys.length > 0 && keys.length <= 12) {
          try {
            const rawLen = JSON.stringify(b.contractFields).length;
            if (rawLen <= 24000) {
              contractFields = b.contractFields as Record<string, FieldResponseValue>;
            }
          } catch {
            // Ignore non-serializable payload
          }
        }
      }
      return {
        action,
        answer: typeof b.answer === 'string' ? b.answer.slice(0, 4000) : '',
        hasDrawing: Boolean(b.hasDrawing),
        elapsedMs,
        contractFields,
      };
    }
    case 'rubric_phase1':
    case 'rubric_probe':
    case 'rubric_backtrack':
      if (typeof b.passed !== 'boolean') return null;
      return { action, passed: b.passed };
    case 'submit_probe':
    case 'submit_backtrack':
      return {
        action,
        answer: typeof b.answer === 'string' ? b.answer.slice(0, 2000) : '',
        elapsedMs:
          typeof b.elapsedMs === 'number' && Number.isFinite(b.elapsedMs) && b.elapsedMs >= 0
            ? Math.round(b.elapsedMs)
            : undefined,
      };
    case 'resolve_transfer':
      if (typeof b.passed !== 'boolean') return null;
      return {
        action,
        passed: b.passed,
        answer: typeof b.answer === 'string' ? b.answer.slice(0, 2000) : undefined,
      };
    default:
      return null;
  }
}

export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Restore original /api/* path when Vercel rewrites /api/(.*) -> /api/index?__qed_path=$1
  app.use((req: Request, _res: Response, next: NextFunction) => {
    const rawUrl = req.url || '/';
    if (rawUrl.includes('__qed_path=')) {
      try {
        const parsed = new URL(rawUrl, 'http://localhost');
        const forwarded = parsed.searchParams.get('__qed_path');
        parsed.searchParams.delete('__qed_path');
        const qs = parsed.searchParams.toString();
        if (rawUrl.startsWith('/api/index') && forwarded !== null) {
          const cleanPath = forwarded.replace(/^\/+/, '');
          req.url = `/api/${cleanPath}${qs ? `?${qs}` : ''}`;
        } else {
          req.url = `${parsed.pathname}${qs ? `?${qs}` : ''}`;
        }
      } catch {
        // Keep original req.url on malformed URL
      }
    }
    // Guard against Vercel @vercel/node pre-parsing req.body before express.json()
    const maybeParsed = req as Request & { _body?: boolean };
    if (req.body !== undefined && !maybeParsed._body) {
      maybeParsed._body = true;
    }
    next();
  });

  app.use(express.json({ limit: '26mb' }));

  // Block ALL direct HTTP access to raw curriculum/engine assets in public/assets/aistudio
  // and gate Educator Studio lazy chunks / internal curriculum modules behind educator auth.
  app.use((req: Request, res: Response, next: NextFunction) => {
    let decodedPath = req.path;
    try {
      decodedPath = decodeURIComponent(req.path);
    } catch {
      res.status(400).end();
      return;
    }
    const normalized = path.posix.normalize(decodedPath).toLowerCase();
    if (
      normalized === '/assets/aistudio' ||
      normalized.startsWith('/assets/aistudio/') ||
      normalized.includes('/assets/aistudio/')
    ) {
      res.status(404).type('text/plain').send('Not Found');
      return;
    }
    if (normalized.startsWith('/textbook-4am/chapters/') || normalized.startsWith('/1as-st/chapters/')) {
      const eduToken = extractCookieValue(req, EDUCATOR_GATE_COOKIE) || extractBearerToken(req);
      const tbToken = extractCookieValue(req, TEXTBOOK_ACCESS_COOKIE);
      if (!isValidEducatorToken(eduToken) && !parseSignedTeacherAccessToken(tbToken)) {
        res.status(404).type('text/plain').send('Not Found');
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
    }
    if (isEducatorRestrictedAssetPath(normalized)) {
      const gateToken = extractCookieValue(req, EDUCATOR_GATE_COOKIE) || extractBearerToken(req);
      if (!isValidEducatorToken(gateToken)) {
        res.status(404).type('text/plain').send('Not Found');
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  // Harden API responses (no sniffing, no caching, no referrer leaks)
  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    let datasetReady = false;
    try {
      const cat = getPublicDiagnosticCatalog();
      datasetReady = Array.isArray(cat.tracks) && cat.tracks.length > 0;
    } catch {
      datasetReady = false;
    }
    res.json({ ok: true, datasetReady });
  });

  // --------------------------------------------------------------------------
  // Student Diagnostic API (Server-Authoritative, Progressive Disclosure Only)
  // --------------------------------------------------------------------------
  const diagSessionLimiter = createRateLimiter(15 * 60 * 1000, 35);
  const diagActionLimiter = createRateLimiter(15 * 60 * 1000, 260);

  app.get('/api/diag/track-probes/:track', (req: Request, res: Response) => {
    try {
      const rawTrack = sanitizePlainString(req.params.track, 24);
      const track = rawTrack === '2AS-SE' || rawTrack === '2AS-M' ? '2AS-SCI' : rawTrack;
      const ds = getEducatorRawDiagnosticDataset();
      const skills = ds.diagnosticMaster.filter((s) => s.track === track);
      const probes = skills.map((s, idx) => {
        const p2 = s.phase2DiscriminatingProbe;
        const p3 = s.phase3RemediationAndTransfer;
        return {
          id: `${s.skillId}-probe`,
          index: idx + 1,
          skillId: s.skillId,
          skillNameAr: s.skillNameAr,
          unit: s.unit,
          domainAr: s.domainAr,
          promptAr: p2?.promptAr || s.phase1InitialDiagnostic?.statementAr || s.skillNameAr,
          expectedAnswerAr: p2?.expectedAnswerAr || s.phase1InitialDiagnostic?.expectedAnswerAr || '',
          commonTrapAr: p2?.commonTrapAr || '',
          hints: Array.isArray(p3?.hints) ? p3.hints.slice(0, 3) : [],
        };
      });
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json({ track, count: probes.length, probes });
    } catch {
      res.status(500).json({ error: 'تعذّر تحميل مسابير التحقق.' });
    }
  });

  app.get('/api/diag/catalog', (_req: Request, res: Response) => {
    try {
      res.json(getPublicDiagnosticCatalog());
    } catch {
      res.status(503).json({ error: 'تعذّر تحميل قائمة المستويات حالياً.' });
    }
  });

  app.post('/api/diag/sessions', diagSessionLimiter, (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const track = sanitizePlainString(body.track, 24);
      const studentName = sanitizePlainString(body.studentName, 80);
      const scopeRaw = sanitizePlainString(body.scope, 16);
      const scope: DiagnosticScopeMode =
        scopeRaw === 'unit' || scopeRaw === 'full' || scopeRaw === 'quick' || scopeRaw === 'term'
          ? scopeRaw
          : 'term';
      const termRaw = sanitizePlainString(body.term, 12);
      const term: RequestedTermCode =
        termRaw === 'T1' || termRaw === 'T2' || termRaw === 'T3' || termRaw === 'all'
          ? termRaw
          : 'auto';
      const selectedUnit =
        typeof body.selectedUnit === 'number' && Number.isInteger(body.selectedUnit)
          ? body.selectedUnit
          : null;
      const preferExamBacked = body.preferExamBacked !== false;
      const requestedUnpublished =
        body.includeUnpublished === true || body.includeKbDrafts === true;
      const includeUnpublished =
        requestedUnpublished && isValidEducatorToken(extractBearerToken(req));

      if (!track) {
        res.status(400).json({ error: 'يُرجى اختيار المستوى الدراسي أولاً.' });
        return;
      }

      const view = createDiagnosticSession({
        studentName,
        track,
        scope,
        term,
        selectedUnit,
        preferExamBacked,
        includeUnpublished,
      });
      res.status(201).json(view);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'تعذّر بدء الاختبار.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/diag/paper-packet', diagSessionLimiter, async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const track = sanitizePlainString(body.track, 24);
      const studentName = sanitizePlainString(body.studentName, 80);
      const scopeRaw = sanitizePlainString(body.scope, 16);
      const scope: DiagnosticScopeMode =
        scopeRaw === 'unit' || scopeRaw === 'full' || scopeRaw === 'quick' || scopeRaw === 'term'
          ? scopeRaw
          : 'term';
      const termRaw = sanitizePlainString(body.term, 12);
      const term: RequestedTermCode =
        termRaw === 'T1' || termRaw === 'T2' || termRaw === 'T3' || termRaw === 'all'
          ? termRaw
          : 'auto';
      const selectedUnit =
        typeof body.selectedUnit === 'number' && Number.isInteger(body.selectedUnit)
          ? body.selectedUnit
          : null;

      if (!track) {
        res.status(400).json({ error: 'يُرجى اختيار المستوى الدراسي أولاً.' });
        return;
      }

      // SECURITY: Educator answer key, misconception traps, and A6 intervention cards
      // are allowed for verified Admins OR Teachers with the 'diagnostic' scope.
      // Draft/unpublished preview stays strictly Admin-only.
      const isEducator = isValidEducatorToken(extractBearerToken(req));
      let isScopedDiagnosticTeacher = false;
      if (!isEducator) {
        const tbAccess = await verifyTextbookRequestAccess(req);
        if (
          tbAccess.authorized &&
          (tbAccess.role === 'admin' ||
            (tbAccess.scopes.includes('diagnostic') &&
              (!Array.isArray(tbAccess.allowedTracks) || tbAccess.allowedTracks.includes(track))))
        ) {
          isScopedDiagnosticTeacher = true;
        }
      }
      const includeEducatorPack =
        (isEducator || isScopedDiagnosticTeacher) && body.includeEducatorPack !== false;
      const includeUnpublished =
        isEducator && (body.includeUnpublished === true || body.includeKbDrafts === true);

      const packetMode = body.packetMode === 'bem_20' ? 'bem_20' : 'diagnostic';

      const packet = generatePaperDiagnosticPacket({
        studentName,
        track,
        scope,
        term,
        selectedUnit,
        packetMode,
        includeEducatorPack,
        includeUnpublished,
      });
      res.json(packet);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'تعذّر تجهيز النسخة الورقية.';
      res.status(400).json({ error: message });
    }
  });

  const handleGetSession = (req: Request, res: Response): void => {
    const silent = req.query.silent === '1';
    const token = extractDiagSessionToken(req);
    if (!VALID_TOKEN_RE.test(token)) {
      if (silent) {
        res.status(200).json({ active: false });
        return;
      }
      res.status(404).json({ error: 'الجلسة غير موجودة أو انتهت صلاحيتها.' });
      return;
    }
    const view = getDiagnosticSessionView(token);
    if (!view) {
      if (silent) {
        res.status(200).json({ active: false });
        return;
      }
      res.status(404).json({ error: 'الجلسة غير موجودة أو انتهت صلاحيتها.' });
      return;
    }
    res.json(view);
  };

  const handleSessionAction = (req: Request, res: Response): void => {
    const token = extractDiagSessionToken(req);
    if (!VALID_TOKEN_RE.test(token)) {
      res.status(404).json({ error: 'الجلسة غير موجودة أو انتهت صلاحيتها.' });
      return;
    }
    const actionPayload = parseDiagnosticAction(req.body);
    if (!actionPayload) {
      res.status(400).json({ error: 'طلب غير صالح.' });
      return;
    }
    const view = applyDiagnosticSessionAction(token, actionPayload);
    if (!view) {
      res.status(404).json({ error: 'الجلسة غير موجودة أو انتهت صلاحيتها.' });
      return;
    }
    res.json(view);
  };

  // Header-based endpoints (ideal for encrypted stateless tokens on Vercel Serverless)
  app.get('/api/diag/sessions/current', diagActionLimiter, handleGetSession);
  app.post('/api/diag/sessions/action', diagActionLimiter, handleSessionAction);
  // Path-param endpoints (backward-compatible)
  app.get('/api/diag/sessions/:token', diagActionLimiter, handleGetSession);
  app.post('/api/diag/sessions/:token/action', diagActionLimiter, handleSessionAction);

  // --------------------------------------------------------------------------
  // Adaptive 4AM Append-Only Session Storage (Flag-Gated: off by default)
  // --------------------------------------------------------------------------
  const requireAdaptive4amFlag = (req: Request, res: Response, next: NextFunction) => {
    const queryFlag = typeof req.query.adaptive4am === 'string' ? req.query.adaptive4am : '';
    const headerFlag = typeof req.headers['x-qed-adaptive4am'] === 'string'
      ? req.headers['x-qed-adaptive4am']
      : '';
    const enabled = isAdaptive4amEnabled({
      search: queryFlag ? `?adaptive4am=${encodeURIComponent(queryFlag)}` : '',
      envValue: headerFlag || process.env.ADAPTIVE_4AM,
      storage: null,
    });
    if (!enabled) {
      res.status(404).json({ error: 'Adaptive 4AM flow is disabled.' });
      return;
    }
    next();
  };

  app.post(
    '/api/adaptive4am/sessions',
    diagSessionLimiter,
    requireAdaptive4amFlag,
    async (req: Request, res: Response) => {
      try {
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const itemBankVersion =
          typeof body.itemBankVersion === 'string' ? body.itemBankVersion.trim() : '';
        if (!itemBankVersion) {
          res.status(400).json({ error: 'itemBankVersion is required.' });
          return;
        }
        const studentPseudoId =
          typeof body.studentPseudoId === 'string' && body.studentPseudoId.trim()
            ? body.studentPseudoId.trim()
            : undefined;
        if (studentPseudoId && !isValidPseudonymousStudentId(studentPseudoId)) {
          res.status(400).json({ error: 'Invalid pseudonymous student ID format.' });
          return;
        }
        const sessionId =
          typeof body.sessionId === 'string' && body.sessionId.trim()
            ? body.sessionId.trim()
            : undefined;
        if (sessionId && !isValidSessionId(sessionId)) {
          res.status(400).json({ error: 'Invalid sessionId format.' });
          return;
        }
        const classId =
          typeof body.classId === 'string' && body.classId.trim()
            ? body.classId.trim().slice(0, 64)
            : undefined;
        const engineVersion =
          typeof body.engineVersion === 'string' && body.engineVersion.trim()
            ? body.engineVersion.trim().slice(0, 32)
            : ADAPTIVE_ENGINE_VERSION;

        const record = await defaultAdaptive4amStore.createSession({
          track: '4AM',
          sessionId,
          itemBankVersion: itemBankVersion.slice(0, 64),
          engineVersion,
          studentPseudoId,
          classId,
        });
        res.status(201).json(record);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to create adaptive session.',
        });
      }
    }
  );

  app.get(
    '/api/adaptive4am/sessions/:sessionId',
    diagActionLimiter,
    requireAdaptive4amFlag,
    async (req: Request, res: Response) => {
      const sessionId = String(req.params.sessionId || '').trim();
      if (!isValidSessionId(sessionId)) {
        res.status(400).json({ error: 'Invalid sessionId format.' });
        return;
      }
      const record = await defaultAdaptive4amStore.getSession(sessionId);
      if (!record) {
        res.status(404).json({ error: 'Adaptive session not found.' });
        return;
      }
      res.json(record);
    }
  );

  app.post(
    '/api/adaptive4am/sessions/:sessionId/responses',
    diagActionLimiter,
    requireAdaptive4amFlag,
    async (req: Request, res: Response) => {
      const sessionId = String(req.params.sessionId || '').trim();
      if (!isValidSessionId(sessionId)) {
        res.status(400).json({ error: 'Invalid sessionId format.' });
        return;
      }
      const payload = req.body as Adaptive4amResponse;
      const validationError = validateResponsePayload(payload);
      if (validationError) {
        res.status(400).json({ error: validationError });
        return;
      }
      try {
        const updated = await defaultAdaptive4amStore.appendResponse(sessionId, payload);
        res.json(updated);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to append response.';
        const status = msg.includes('not found') ? 404 : 400;
        res.status(status).json({ error: msg });
      }
    }
  );

  // Adaptive 4AM Teacher View & Pilot Logs (Flag-Gated + Server-Verified Teacher Auth + Class Scoped)
  const requireAdaptiveTeacherAuth = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const access = await verifyTextbookRequestAccess(req);
    const allowed =
      access.authorized &&
      (access.role === 'admin' ||
        ((access.scopes.includes('diagnostic') || access.scopes.includes('qa_review')) &&
          (!Array.isArray(access.allowedTracks) || access.allowedTracks.includes('4AM'))));
    if (!allowed) {
      res.status(403).json({
        error: 'عرض نتائج القسم وتصحيح الإجابات المفتوحة مخصّص للأساتذة المصرّح لهم فقط.',
      });
      return;
    }
    next();
  };

  app.get(
    '/api/adaptive4am/teacher/classes',
    diagActionLimiter,
    requireAdaptive4amFlag,
    requireAdaptiveTeacherAuth,
    async (_req: Request, res: Response) => {
      try {
        const sessions = await defaultAdaptive4amStore.listSessions({ track: '4AM' });
        const counts = new Map<string, number>();
        for (const s of sessions) {
          const cid = normalizeClassId(s.classId);
          if (!cid) continue;
          counts.set(cid, (counts.get(cid) ?? 0) + 1);
        }
        const classes = Array.from(counts.entries())
          .map(([classId, sessionCount]) => ({ classId, sessionCount }))
          .sort((a, b) => a.classId.localeCompare(b.classId));
        res.json({ classes });
      } catch {
        res.status(500).json({ error: 'تعذّر تحميل قائمة الأقسام.' });
      }
    }
  );

  app.get(
    '/api/adaptive4am/teacher/overview',
    diagActionLimiter,
    requireAdaptive4amFlag,
    requireAdaptiveTeacherAuth,
    async (req: Request, res: Response) => {
      const classId = normalizeClassId(
        typeof req.query.classId === 'string' ? req.query.classId : ''
      );
      if (!classId) {
        res.status(400).json({ error: 'رمز القسم (classId) مطلوب لحصر النتائج في قسم واحد.' });
        return;
      }
      try {
        const sessions = await defaultAdaptive4amStore.listSessions({ track: '4AM', classId });
        const overview = buildClassTeacherOverview(sessions, PILOT_BANK_4AM, classId);
        res.json(overview);
      } catch {
        res.status(500).json({ error: 'تعذّر تحميل إحصاءات القسم.' });
      }
    }
  );

  app.post(
    '/api/adaptive4am/teacher/mark',
    diagActionLimiter,
    requireAdaptive4amFlag,
    requireAdaptiveTeacherAuth,
    async (req: Request, res: Response) => {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const classId = normalizeClassId(typeof body.classId === 'string' ? body.classId : '');
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
      const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';
      const correct = body.correct;

      if (!classId) {
        res.status(400).json({ error: 'رمز القسم (classId) مطلوب.' });
        return;
      }
      if (!isValidSessionId(sessionId)) {
        res.status(400).json({ error: 'معرّف الجلسة غير صالح.' });
        return;
      }
      if (!itemId || itemId.length > 64) {
        res.status(400).json({ error: 'معرّف السؤال غير صالح.' });
        return;
      }
      if (typeof correct !== 'boolean') {
        res.status(400).json({ error: 'حكم الأستاذ يجب أن يكون صحيحاً أو خاطئاً (boolean).' });
        return;
      }

      const existing = await defaultAdaptive4amStore.getSession(sessionId);
      if (!existing) {
        res.status(404).json({ error: 'الجلسة غير موجودة.' });
        return;
      }
      if (normalizeClassId(existing.classId) !== classId) {
        res.status(403).json({ error: 'لا يمكن تصحيح جلسة خارج نطاق القسم المحدّد.' });
        return;
      }

      try {
        const nextRecord = markOpenAnswerAppendOnly(existing, PILOT_BANK_4AM, {
          itemId,
          correct,
          expectedClassId: classId,
        });
        const appended = nextRecord.responses[nextRecord.responses.length - 1];
        const saved = await defaultAdaptive4amStore.appendResponse(sessionId, appended);
        res.json({ ok: true, session: saved });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'تعذّر تسجيل تصحيح الأستاذ.',
        });
      }
    }
  );

  app.get(
    '/api/adaptive4am/teacher/pilot-logs.csv',
    diagActionLimiter,
    requireAdaptive4amFlag,
    requireAdaptiveTeacherAuth,
    async (req: Request, res: Response) => {
      const classId = normalizeClassId(
        typeof req.query.classId === 'string' ? req.query.classId : ''
      );
      if (!classId) {
        res.status(400).json({ error: 'رمز القسم (classId) مطلوب لتصدير سجل التجربة.' });
        return;
      }
      try {
        const sessions = await defaultAdaptive4amStore.listSessions({ track: '4AM', classId });
        const csv = buildPilotLogsCsv(sessions, PILOT_BANK_4AM, classId);
        const safeSlug = classId.replace(/[^A-Za-z0-9_-]/g, '_') || 'class';
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="qed-4am-pilot-${safeSlug}.csv"`
        );
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(`\uFEFF${csv}`);
      } catch {
        res.status(500).json({ error: 'تعذّر تصدير ملف CSV.' });
      }
    }
  );

  // --------------------------------------------------------------------------
  // Educator Studio Authentication & Protected Routes
  // --------------------------------------------------------------------------
  const educatorAuthLimiter = createRateLimiter(15 * 60 * 1000, 12);

  app.get('/api/educator/status', (_req: Request, res: Response) => {
    res.json(getEducatorAuthStatus());
  });

  app.post('/api/educator/setup', educatorAuthLimiter, (req: Request, res: Response) => {
    if (process.env.VERCEL === '1' && !getEnvEducatorPasscode()) {
      res.status(403).json({
        error: 'يجب ضبط متغير البيئة EDUCATOR_PASSCODE في لوحة Vercel لحماية وضع الأستاذ في الإنتاج.',
      });
      return;
    }
    if (getEnvEducatorPasscode() || claimedEducatorCredential) {
      res.status(409).json({ error: 'رمز الأستاذ مهيّأ مسبقاً. استخدم تسجيل الدخول.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({ error: 'يُرجى اختيار رمز من 6 أحرف أو أرقام على الأقل.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = crypto.scryptSync(passcode, salt, 64).toString('hex');
    claimedEducatorCredential = { salt, hashHex };
    const token = issueEducatorToken();
    clearTextbookAccessCookie(req, res);
    setEducatorGateCookie(req, res, token);
    res.status(201).json({ token, source: 'claimed' });
  });

  app.post('/api/educator/login', educatorAuthLimiter, (req: Request, res: Response) => {
    const status = getEducatorAuthStatus();
    if (!status.configured) {
      res.status(409).json({ error: 'لم يُعيّن رمز الأستاذ بعد. أنشئ الرمز لأول مرة.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (!verifyEducatorPasscode(passcode)) {
      res.status(401).json({ error: 'الرمز غير صحيح. تأكد منه وأعد المحاولة.' });
      return;
    }
    const token = issueEducatorToken();
    clearTextbookAccessCookie(req, res);
    setEducatorGateCookie(req, res, token);
    res.json({ token, source: status.source });
  });

  app.post('/api/educator/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req) || extractCookieValue(req, EDUCATOR_GATE_COOKIE);
    const parsed = parseVerifiedEducatorToken(token);
    if (parsed) {
      REVOKED_EDUCATOR_JTIS.add(parsed.jti);
      if (REVOKED_EDUCATOR_JTIS.size > 2000) REVOKED_EDUCATOR_JTIS.clear();
    }
    clearEducatorGateCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/educator/session', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    res.json({ authenticated: isValidEducatorToken(token) });
  });

  app.get('/api/educator/diagnostic-dataset', requireEducatorAuth, (_req: Request, res: Response) => {
    try {
      res.json(getEducatorRawDiagnosticDataset());
    } catch {
      res.status(503).json({ error: 'تعذّر تحميل بيانات الاستوديو.' });
    }
  });

  // --------------------------------------------------------------------------
  // Educator Teacher QA Review, Pre-Flight Audit & Relational Excel Export
  // --------------------------------------------------------------------------
  const VALID_QA_RECORD_ID_RE = /^[A-Za-z0-9_-]{2,80}$/;

  app.get('/api/educator/qa/items', requireEducatorAuth, (req: Request, res: Response) => {
    try {
      const track = sanitizePlainString(req.query.track, 24);
      const qaGate = sanitizePlainString(req.query.qaGate, 32);
      const recordTypeRaw = sanitizePlainString(req.query.recordType, 16);
      const recordType: 'step' | 'skill' | 'all' =
        recordTypeRaw === 'skill' || recordTypeRaw === 'all' ? recordTypeRaw : 'step';
      const query = sanitizePlainString(req.query.q, 120);
      const limit = Number(req.query.limit ?? 60);
      const offset = Number(req.query.offset ?? 0);

      const data = getEducatorQAOverview({
        track: track || undefined,
        qaGate: qaGate || undefined,
        recordType,
        query: query || undefined,
        limit: Number.isFinite(limit) ? limit : 60,
        offset: Number.isFinite(offset) ? offset : 0,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json(data);
    } catch {
      res.status(500).json({ error: 'تعذّر تحميل سجل مراجعة الجودة.' });
    }
  });

  app.get('/api/educator/qa/preflight', requireEducatorAuth, (_req: Request, res: Response) => {
    try {
      const report = getDatasetPreflightReport();
      res.setHeader('Cache-Control', 'no-store');
      res.json(report);
    } catch {
      res.status(500).json({ error: 'تعذّر تشغيل فحص ما قبل النشر.' });
    }
  });

  app.get('/api/educator/workflow-overview', requireEducatorAuth, async (_req: Request, res: Response) => {
    try {
      const overview = await buildWorkflowDashboardOverview();
      res.setHeader('Cache-Control', 'no-store');
      res.json(overview);
    } catch (err) {
      res.status(500).json({
        error: 'تعذّر تحميل لوحة متابعة المسار والجودة.',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });

  // --------------------------------------------------------------------------
  // Teacher Human Audit & Review Workbench APIs (Scoped Teacher -> Admin Inbox)
  // --------------------------------------------------------------------------
  app.get('/api/teacher/qa/items', async (req: Request, res: Response) => {
    try {
      const access = await verifyTextbookRequestAccess(req);
      const canAudit =
        access.authorized &&
        (access.role === 'admin' || access.scopes.includes('qa_review'));
      if (!canAudit) {
        res.status(403).json({ error: 'صلاحية مراجعة وتحكيم التمارين مخصّصة للأساتذة المصرّح لهم فقط.' });
        return;
      }

      const requestedTrack = sanitizePlainString(req.query.track, 24);
      const allowedTracks =
        access.role === 'teacher' && Array.isArray(access.allowedTracks)
          ? access.allowedTracks
          : null;
      if (
        allowedTracks &&
        requestedTrack &&
        requestedTrack !== 'ALL' &&
        !allowedTracks.includes(requestedTrack)
      ) {
        res.status(403).json({ error: 'هذا المستوى خارج نطاق صلاحيتك الحالية للتحكيم.' });
        return;
      }
      const effectiveTrack =
        requestedTrack && requestedTrack !== 'ALL'
          ? requestedTrack
          : allowedTracks && allowedTracks.length === 1
            ? allowedTracks[0]
            : undefined;
      const qaGate = sanitizePlainString(req.query.qaGate, 32);
      const recordTypeRaw = sanitizePlainString(req.query.recordType, 16);
      const recordType: 'step' | 'skill' | 'all' =
        recordTypeRaw === 'skill' || recordTypeRaw === 'all' ? recordTypeRaw : 'step';
      const query = sanitizePlainString(req.query.q, 120);
      const limit = Number(req.query.limit ?? 50);
      const offset = Number(req.query.offset ?? 0);

      const rawData = getEducatorQAOverview({
        track: effectiveTrack,
        qaGate: qaGate && qaGate !== 'all' ? qaGate : undefined,
        recordType,
        query: query || undefined,
        limit: allowedTracks && allowedTracks.length > 1 && !effectiveTrack ? 250 : Number.isFinite(limit) ? limit : 50,
        offset: Number.isFinite(offset) ? offset : 0,
      });
      const data = allowedTracks
        ? {
            ...rawData,
            items: rawData.items
              .filter((it) => allowedTracks.includes(it.track))
              .slice(0, Number.isFinite(limit) ? limit : 50),
            tracks: rawData.tracks.filter((t) => allowedTracks.includes(t.track)),
          }
        : rawData;

      const reports = await listTeacherAuditReports({
        track: effectiveTrack,
      });
      const reportsByRecord = new Map<string, number>();
      for (const r of reports) {
        reportsByRecord.set(r.recordId, (reportsByRecord.get(r.recordId) || 0) + 1);
      }

      // Enrich each exercise with its full primary & prerequisite skills from diagnosticMaster
      const ds = getEducatorRawDiagnosticDataset();
      const skillMap = new Map(ds.diagnosticMaster.map((s) => [s.skillId, s]));
      const enrichedItems = data.items.map((item) => {
        const primary = skillMap.get(item.skillId);
        const relatedSkills: Array<{
          skillId: string;
          skillNameAr: string;
          domainAr: string;
          role: 'primary' | 'prerequisite';
        }> = [];
        if (primary) {
          relatedSkills.push({
            skillId: primary.skillId,
            skillNameAr: primary.skillNameAr,
            domainAr: primary.domainAr,
            role: 'primary',
          });
          const prereqIds = Array.isArray(primary.prereqSkillIds) ? primary.prereqSkillIds : [];
          for (const pid of prereqIds) {
            const pSkill = skillMap.get(pid);
            if (pSkill) {
              relatedSkills.push({
                skillId: pSkill.skillId,
                skillNameAr: pSkill.skillNameAr,
                domainAr: pSkill.domainAr,
                role: 'prerequisite',
              });
            }
          }
        }
        return {
          ...item,
          skillNameAr: primary?.skillNameAr || '',
          domainAr: primary?.domainAr || '',
          relatedSkills,
        };
      });

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ...data,
        items: enrichedItems,
        teacherName: access.teacherName || 'الأستاذ',
        reportCountsByRecord: Object.fromEntries(reportsByRecord),
      });
    } catch {
      res.status(500).json({ error: 'تعذّر تحميل تمارين التحكيم.' });
    }
  });

  app.post('/api/teacher/qa/report', async (req: Request, res: Response) => {
    try {
      const access = await verifyTextbookRequestAccess(req);
      const canAudit =
        access.authorized &&
        (access.role === 'admin' || access.scopes.includes('qa_review'));
      if (!canAudit) {
        res.status(403).json({ error: 'غير مصرّح لك بإرسال تقارير التحكيم.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const recordTypeRaw = sanitizePlainString(body.recordType, 16);
      const recordType: 'step' | 'skill' = recordTypeRaw === 'skill' ? 'skill' : 'step';
      const recordId = sanitizePlainString(body.recordId, 80);
      const skillId = sanitizePlainString(body.skillId, 40);
      const track = sanitizePlainString(body.track, 24);
      if (
        access.role === 'teacher' &&
        Array.isArray(access.allowedTracks) &&
        track &&
        !access.allowedTracks.includes(track)
      ) {
        res.status(403).json({ error: 'لا يمكنك تحكيم تمارين خارج المستويات المصرّح بها لك.' });
        return;
      }
      const verdictRaw = sanitizePlainString(body.verdict, 32);
      const verdict: TeacherAuditVerdict =
        verdictRaw === 'approve_for_admin' ||
        verdictRaw === 'needs_revision' ||
        verdictRaw === 'flag_error'
          ? verdictRaw
          : 'needs_revision';

      if (!VALID_QA_RECORD_ID_RE.test(recordId)) {
        res.status(400).json({ error: 'معرّف التمرين غير صالح.' });
        return;
      }

      const rawChecklist = (body.checklist || {}) as Record<string, unknown>;
      const checklist = {
        math_ok: rawChecklist.math_ok === true,
        mapping_ok: rawChecklist.mapping_ok === true,
        rubric_ok: rawChecklist.rubric_ok === true,
        language_ok: rawChecklist.language_ok === true,
      };
      const rawCustom = body.customCriterion as Record<string, unknown> | null | undefined;
      const customLabel =
        rawCustom && typeof rawCustom.label === 'string'
          ? rawCustom.label.trim().slice(0, 240)
          : '';
      const customCriterion = customLabel
        ? { label: customLabel, passed: rawCustom?.passed === true }
        : null;

      const issueTags = Array.isArray(body.issueTags)
        ? body.issueTags.map((t) => sanitizePlainString(t, 60)).filter(Boolean)
        : [];
      const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1200) : '';
      const suggestedStatementAr =
        typeof body.suggestedStatementAr === 'string'
          ? body.suggestedStatementAr.trim().slice(0, 1600)
          : '';
      const suggestedAnswerAr =
        typeof body.suggestedAnswerAr === 'string'
          ? body.suggestedAnswerAr.trim().slice(0, 800)
          : '';

      if (verdict !== 'approve_for_admin' && issueTags.length === 0 && !notes && !customCriterion) {
        res.status(400).json({ error: 'يُرجى تحديد نوع الملاحظة أو ذكر المعيار المكتشف أو كتابة تقرير مختصر للمشرف.' });
        return;
      }

      const report = await createTeacherAuditReport({
        recordType,
        recordId,
        skillId,
        track,
        teacherGrantId: access.grantId || 'ADMIN',
        teacherName: access.teacherName || 'أستاذ مراجع',
        verdict,
        checklist,
        customCriterion,
        issueTags,
        notes,
        suggestedStatementAr,
        suggestedAnswerAr,
      });

      // Enforce QED Lifecycle: teacher approval promotes to teacher_reviewed (NEVER directly to published)
      if (verdict === 'approve_for_admin') {
        try {
          updateDiagnosticItemQA({
            recordType,
            recordId,
            qaGate: 'teacher_reviewed' as PublicationGateStatus,
            checklist,
            reviewer: access.teacherName || 'أستاذ مراجع',
            reviewerNotes: notes || 'تمت مراجعة الأستاذ — بانتظار اعتماد المشرف النهائي.',
          });
        } catch {
          // keep report saved even if item is already published
        }
      }

      res.status(201).json({ report });
    } catch {
      res.status(500).json({ error: 'تعذّر حفظ تقرير التحكيم.' });
    }
  });

  app.get('/api/teacher/qa/my-reports', async (req: Request, res: Response) => {
    try {
      const access = await verifyTextbookRequestAccess(req);
      if (!access.authorized) {
        res.status(403).json({ error: 'يُرجى تسجيل الدخول أولاً.' });
        return;
      }
      const reports = await listTeacherAuditReports({
        teacherGrantId: access.role === 'admin' ? undefined : access.grantId,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json({ reports });
    } catch {
      res.status(500).json({ reports: [] });
    }
  });

  app.get('/api/educator/teacher-audits', requireEducatorAuth, async (req: Request, res: Response) => {
    try {
      const statusRaw = sanitizePlainString(req.query.status, 32);
      const adminStatus =
        statusRaw === 'pending_admin' ||
        statusRaw === 'approved_published' ||
        statusRaw === 'rejected' ||
        statusRaw === 'dismissed'
          ? statusRaw
          : 'all';
      const reports = await listTeacherAuditReports({ adminStatus });
      const all = adminStatus === 'all' ? reports : await listTeacherAuditReports();
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        counts: {
          total: all.length,
          pending: all.filter((r) => r.adminStatus === 'pending_admin').length,
          approved: all.filter((r) => r.adminStatus === 'approved_published').length,
          rejected: all.filter((r) => r.adminStatus === 'rejected').length,
        },
        reports,
      });
    } catch {
      res.status(500).json({ error: 'تعذّر تحميل تقارير تحكيم الأساتذة.' });
    }
  });

  app.post('/api/educator/teacher-audits/:id/resolve', requireEducatorAuth, async (req: Request, res: Response) => {
    try {
      const id = sanitizePlainString(req.params.id, 40);
      const body = (req.body || {}) as Record<string, unknown>;
      const actionRaw = sanitizePlainString(body.action, 32);
      const adminNote = typeof body.adminNote === 'string' ? body.adminNote.trim().slice(0, 600) : '';
      const existing = await findTeacherAuditReportById(id);
      if (!existing) {
        res.status(404).json({ error: 'تقرير التحكيم غير موجود.' });
        return;
      }

      const nextStatus: AdminResolutionStatus =
        actionRaw === 'approve_publish'
          ? 'approved_published'
          : actionRaw === 'reject'
            ? 'rejected'
            : 'dismissed';

      if (nextStatus === 'approved_published') {
        updateDiagnosticItemQA({
          recordType: existing.recordType,
          recordId: existing.recordId,
          qaGate: 'published' as PublicationGateStatus,
          checklist: existing.checklist,
          reviewer: `المشرف (بناءً على تحكيم ${existing.teacherName})`,
          reviewerNotes: adminNote || existing.notes || 'تم الاعتماد والنشر بعد تحكيم الأستاذ.',
        });
      } else if (nextStatus === 'rejected') {
        updateDiagnosticItemQA({
          recordType: existing.recordType,
          recordId: existing.recordId,
          qaGate: 'draft' as PublicationGateStatus,
          checklist: existing.checklist,
          reviewer: `المشرف (ملاحظة ${existing.teacherName})`,
          reviewerNotes: adminNote || existing.notes || 'أُعيد للمسودة بناءً على تقرير الأستاذ.',
          rejectReason: existing.issueTags.join('، ') || adminNote || 'يحتاج تصحيحاً',
        });
      }

      const updated = await resolveTeacherAuditReport(id, nextStatus, adminNote);
      res.json({ report: updated });
    } catch {
      res.status(500).json({ error: 'تعذّر تنفيذ قرار المشرف.' });
    }
  });

  app.post('/api/educator/qa/review', requireEducatorAuth, (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const recordTypeRaw = sanitizePlainString(body.recordType, 16);
      const recordType: 'step' | 'skill' | null =
        recordTypeRaw === 'step' || recordTypeRaw === 'skill' ? recordTypeRaw : null;
      const recordId = sanitizePlainString(body.recordId, 80);
      const qaGateRaw = sanitizePlainString(body.qaGate, 32).toLowerCase();

      if (!recordType || !VALID_QA_RECORD_ID_RE.test(recordId)) {
        res.status(400).json({ error: 'معرّف البند أو نوعه غير صالح.' });
        return;
      }
      if (!VALID_QA_GATE_STATUSES.has(qaGateRaw)) {
        res.status(400).json({ error: 'حالة بوابة النشر غير صالحة.' });
        return;
      }

      const rawChecklist = (body.checklist || {}) as Record<string, unknown>;
      const result = updateDiagnosticItemQA({
        recordType,
        recordId,
        qaGate: qaGateRaw as PublicationGateStatus,
        checklist: {
          math_ok: rawChecklist.math_ok === true,
          mapping_ok: rawChecklist.mapping_ok === true,
          rubric_ok: rawChecklist.rubric_ok === true,
          language_ok: rawChecklist.language_ok === true,
        },
        reviewer: sanitizePlainString(body.reviewer, 100),
        reviewerNotes: sanitizePlainString(body.reviewerNotes, 800),
        rejectReason: sanitizePlainString(body.rejectReason, 200),
      });
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'تعذّر حفظ قرار المراجعة.';
      res.status(422).json({ error: message });
    }
  });

  app.get('/api/educator/qa/export-xlsx', requireEducatorAuth, async (_req: Request, res: Response) => {
    try {
      const dataset = getEducatorRawDiagnosticDataset();
      const buffer = await exportTeacherQaWorkbookToBuffer(dataset);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="QED-Teacher-QA-Review.xlsx"'
      );
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch {
      res.status(500).json({ error: 'تعذّر توليد ملف Excel العلائقي للمراجعة.' });
    }
  });

  app.get('/api/educator/export-diagnostic-1am-zip', requireEducatorAuth, (_req: Request, res: Response) => {
    const exportsBase = path.resolve(__dirname, './exports');
    const candidates = [
      path.resolve(exportsBase, 'diagnostic-1am-files.zip'),
      path.resolve(process.cwd(), 'server/exports/diagnostic-1am-files.zip'),
    ];
    const zipPath = candidates.find((p) => {
      const base = path.dirname(p);
      return p.startsWith(base + path.sep) && fs.existsSync(p);
    });
    if (!zipPath) {
      res.status(404).json({ error: 'ملف الحزمة غير متوفر حالياً.' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="diagnostic-1am-files.zip"');
    res.setHeader('Cache-Control', 'no-store');
    const stream = fs.createReadStream(zipPath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(500).json({ error: 'تعذّر قراءة ملف الحزمة.' });
      }
    });
    stream.pipe(res);
  });

  app.post('/api/educator/diag-inspect', requireEducatorAuth, (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const token = sanitizePlainString(body.sessionToken, 2400);
    if (!VALID_TOKEN_RE.test(token)) {
      res.status(404).json({ error: 'جلسة التشخيص غير صالحة.' });
      return;
    }
    const info = inspectDiagnosticSessionForEducator(token);
    if (!info) {
      res.status(404).json({ error: 'لا يوجد سؤال نشط لهذه الجلسة.' });
      return;
    }
    res.json(info);
  });

  app.post('/api/educator/diag-decision', requireEducatorAuth, (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const token = sanitizePlainString(body.sessionToken, 2400);
    const decision = sanitizePlainString(body.decision, 40) as EducatorDecisionAction;
    if (!VALID_TOKEN_RE.test(token)) {
      res.status(404).json({ error: 'جلسة التشخيص غير صالحة.' });
      return;
    }
    const allowed: EducatorDecisionAction[] = [
      'independent_mastery',
      'first_error_probe',
      'remediation_hints',
      'dag_backtrack',
    ];
    if (!allowed.includes(decision)) {
      res.status(400).json({ error: 'قرار تقييم غير صالح.' });
      return;
    }
    const view = applyEducatorDiagnosticDecision(token, decision);
    if (!view) {
      res.status(404).json({ error: 'الجلسة غير موجودة أو انتهت صلاحيتها.' });
      return;
    }
    res.json(view);
  });

  app.post('/api/decorticate-pdf', requireEducatorAuth, async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'مفتاح Gemini API غير مهيّأ على الخادم. يُرجى التحقق من Settings > Secrets في AI Studio.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const rawBase64 = typeof body?.pdfBase64 === 'string' ? body.pdfBase64.trim() : '';
    const fileName = sanitizePlainString(body?.fileName, 220) || 'dzexams.pdf';
    const gradeHint = sanitizePlainString(body?.gradeHint, 20);
    const folderPath = sanitizePlainString(body?.folderPath, 300);
    const driveFileId = sanitizePlainString(body?.driveFileId, 160);

    if (!rawBase64) {
      res.status(400).json({ error: 'محتوى ملف PDF مفقود.' });
      return;
    }
    if (rawBase64.length > MAX_PDF_BASE64_LEN) {
      res.status(413).json({ error: 'حجم ملف PDF يتجاوز الحد المسموح به (18 ميغابايت).' });
      return;
    }

    const cleanBase64 = rawBase64.replace(/^data:application\/pdf;base64,/, '');
    let headerAscii = '';
    try {
      headerAscii = Buffer.from(cleanBase64.slice(0, 32), 'base64').toString('ascii');
    } catch {
      res.status(400).json({ error: 'ترميز base64 غير صالح لملف PDF.' });
      return;
    }
    if (!headerAscii.startsWith('%PDF-')) {
      res.status(400).json({ error: 'الملف المرسل ليس ملف PDF صالحاً.' });
      return;
    }

    const detectedGrade = detectGradeFromHint(fileName, gradeHint, folderPath);
    const skillReference = buildSkillReferenceBlock(detectedGrade);
    const slugPrefix =
      fileName
        .replace(/\.pdf$/i, '')
        .replace(/[^a-zA-Z0-9]+/g, '')
        .slice(0, 8)
        .toUpperCase() || 'DZX';

    const systemInstruction = [
      'أنت خبير بيداغوجي جزائري في ديداكتيك الرياضيات لمنصة QED — استوديو الرياضيات (المنهاج الجزائري 1AP–3AS).',
      'مهمتك: قراءة ملف PDF لامتحان/فرض رياضيات من مجلد dzexams وتفكيك (Décortiquer) جميع التمارين والوضعية الإدماجية إلى خطوات ذرّية دقيقة وفق بنية QED الرسمية.',
      'قواعد صارمة:',
      "1. اكتب كل النصوص باللغة العربية الفصحى التعليمية الجزائرية الدقيقة (باستثناء الرموز والمعادلات الرياضية داخل <span dir='ltr' class='math'>...</span>).",
      '2. استخرج جميع التمارين الموجودة في الموضوع (التمرين 1، 2، 3، 4، والوضعية الإدماجية إن وُجدت). إذا احتوى الملف على التصحيح النموذجي فاستخدم نتائجه المضبوطة؛ وإن لم يحتوِ على تصحيح فاحسب النتائج الصحيحة بدقة رياضية تامة.',
      '3. يجب أن تشكّل خطوات كل تمرين (S1, S2, ...) مخططاً لا دورياً (DAG) مضبوط التبعيات (deps)، وأن تندرج كل خطوة ضمن المسار المناسب في lanes.',
      '4. اختر لكل خطوة فعلاً رياضياً معتمداً من: احسب، أوجد، عيّن، حلّ، بيّن، برهن، استنتج، اكتب، اجعل.',
      '5. اربط كل خطوة بمعرّف المهارة الحقيقي (skillId) ومعرّف المهارة القبلية (prereqSkillId) من دليل مهارات QED المرفق أدناه بدقة.',
      '6. زوّد كل خطوة بفخ شائع (trap)، مسبار فارق في دقيقة واحدة مع إجابته (probe)، مدخل معزول (iso) عند وجود تبعيات، و4 تلميحات متدرجة (انتباه، استراتيجية، الخطوة الموالية، مثال موازٍ).',
      '7. استخدم معرّفات تمارين فريدة تبدأ بـ DZX-' + slugPrefix + '-E01, E02...',
      '',
      '=== دليل مهارات المنهاج الجزائري (QED Skill Catalog) ===',
      skillReference,
    ].join('\n');

    const userPrompt = [
      `اسم الملف: ${fileName}`,
      folderPath ? `المجلد في Google Drive: ${folderPath}` : '',
      detectedGrade ? `المستوى المرجّح: ${detectedGrade}` : 'حدّد المستوى الدراسي الجزائري تلقائياً من محتوى الملف.',
      'قم باستخراج وتفكيك كل التمارين في ملف PDF المرفق وإرجاع JSON مطابق للمخطط المطلوب فقط.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: systemInstruction,
        input: [
          {
            type: 'document',
            mime_type: 'application/pdf',
            data: cleanBase64,
          },
          {
            type: 'text',
            text: userPrompt,
          },
        ],
        generation_config: {
          thinking_level: 'medium',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: DECORTICATE_JSON_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'لم يُرجع نموذج الذكاء الاصطناعي بيانات صالحة من هذا الملف.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        documentSummary?: string;
        detectedGrade?: string;
        exercises?: Array<Record<string, unknown>>;
      };

      const rawList = Array.isArray(parsed.exercises) ? parsed.exercises : [];
      const exercises = rawList.map((ex, idx) => {
        const lanesRaw = Array.isArray(ex.lanes) ? ex.lanes : [];
        const normalizedLanes: Array<[string, string[]]> = lanesRaw
          .map((lane) => {
            if (Array.isArray(lane) && lane.length === 2) {
              return [String(lane[0]), Array.isArray(lane[1]) ? lane[1].map(String) : []] as [
                string,
                string[],
              ];
            }
            if (lane && typeof lane === 'object') {
              const lObj = lane as Record<string, unknown>;
              return [
                String(lObj.label || 'السؤال'),
                Array.isArray(lObj.stepIds) ? lObj.stepIds.map(String) : [],
              ] as [string, string[]];
            }
            return null;
          })
          .filter((item): item is [string, string[]] => Boolean(item && item[1].length > 0));

        const rawSteps = Array.isArray(ex.steps) ? (ex.steps as Array<Record<string, unknown>>) : [];
        const normalizedSteps = rawSteps.map((st, sIdx) => {
          const candSkill = typeof st.skillId === 'string' ? st.skillId.trim() : '';
          const candPrereq = typeof st.prereqSkillId === 'string' ? st.prereqSkillId.trim() : '';
          return {
            id: typeof st.id === 'string' && st.id.trim() ? st.id.trim() : `S${sIdx + 1}`,
            num: typeof st.num === 'string' && st.num.trim() ? st.num.trim() : String(sIdx + 1).padStart(2, '0'),
            verb: typeof st.verb === 'string' && st.verb.trim() ? st.verb.trim() : 'احسب',
            pts: typeof st.pts === 'string' && st.pts.trim() ? st.pts.trim() : '1 ن',
            row: typeof st.row === 'number' && Number.isFinite(st.row) ? st.row : 0,
            title: typeof st.title === 'string' ? st.title.trim() : `خطوة ${sIdx + 1}`,
            result: typeof st.result === 'string' ? st.result.trim() : '',
            prereq: typeof st.prereq === 'string' ? st.prereq.trim() : '',
            skillId: VALID_SKILL_IDS.has(candSkill) ? candSkill : undefined,
            prereqSkillId: VALID_SKILL_IDS.has(candPrereq) ? candPrereq : null,
            deps: Array.isArray(st.deps) ? st.deps.map(String) : [],
            iso: typeof st.iso === 'string' && st.iso.trim() ? st.iso.trim() : null,
            clue: typeof st.clue === 'string' ? st.clue.trim() : '',
            alternatives: typeof st.alternatives === 'string' ? st.alternatives.trim() : '',
            trap: typeof st.trap === 'string' ? st.trap.trim() : '',
            probe: typeof st.probe === 'string' ? st.probe.trim() : '',
            hints: Array.isArray(st.hints) ? st.hints.map((h) => String(h).trim()).filter(Boolean) : [],
          };
        });

        return {
          id:
            typeof ex.id === 'string' && ex.id.trim()
              ? ex.id.trim()
              : `DZX-${slugPrefix}-E${String(idx + 1).padStart(2, '0')}`,
          level:
            typeof ex.level === 'string' && ex.level.trim()
              ? ex.level.trim()
              : `dzexams · ${parsed.detectedGrade || detectedGrade || 'رياضيات'}`,
          chapter: typeof ex.chapter === 'string' && ex.chapter.trim() ? ex.chapter.trim() : 'تمارين dzexams',
          indexLabel:
            typeof ex.indexLabel === 'string' && ex.indexLabel.trim()
              ? ex.indexLabel.trim()
              : `${fileName.replace(/\.pdf$/i, '')} · ${String(ex.title || `تمرين ${idx + 1}`)}`,
          title: typeof ex.title === 'string' && ex.title.trim() ? ex.title.trim() : `تمرين ${idx + 1}`,
          points: typeof ex.points === 'number' && Number.isFinite(ex.points) ? ex.points : 3,
          statement: typeof ex.statement === 'string' ? ex.statement.trim() : '',
          transferVariant: typeof ex.transferVariant === 'string' ? ex.transferVariant.trim() : '',
          sourceFile: fileName,
          sourceDriveId: driveFileId || undefined,
          lanes: normalizedLanes.length > 0 ? normalizedLanes : undefined,
          steps: normalizedSteps,
        };
      });

      res.json({
        documentSummary: parsed.documentSummary || fileName,
        detectedGrade: parsed.detectedGrade || detectedGrade || '',
        sourceFile: fileName,
        exercises,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذّر تحليل ملف PDF عبر Gemini.';
      const statusMatch = msg.match(/\b(400|403|404|429|500|503)\b/);
      const status = statusMatch ? Number(statusMatch[1]) : 500;
      if (status === 403 || status === 400) {
        res.status(status).json({
          error: `تعذّر الاتصال بـ Gemini API (${status}). يُرجى التحقق من المفتاح في Settings > Secrets. (${msg})`,
        });
        return;
      }
      if (status === 429) {
        res.status(429).json({
          error: 'تم تجاوز حد الطلبات المؤقت لـ Gemini API (429). انتظر قليلاً ثم أعد المحاولة.',
        });
        return;
      }
      res.status(500).json({ error: msg });
    }
  });

  // --------------------------------------------------------------------------
  // 4AM Digital Textbook Access Control (Teacher Invite Codes & Admin Controls)
  // --------------------------------------------------------------------------
  const textbookUnlockLimiter = createRateLimiter(15 * 60 * 1000, 20);

  app.get('/api/textbook-4am/access-status', async (req: Request, res: Response) => {
    try {
      const status = await verifyTextbookRequestAccess(req);
      res.setHeader('Cache-Control', 'no-store');
      res.json(status);
    } catch {
      res.status(500).json({ authorized: false, role: 'none', allowedChapters: null, reason: 'missing' });
    }
  });

  app.post('/api/textbook-4am/unlock', textbookUnlockLimiter, async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawKey = typeof body.key === 'string' ? body.key.trim() : '';
      const rawInviteToken =
        (typeof body.inviteToken === 'string' ? body.inviteToken.trim() : '') ||
        (rawKey.startsWith('tb4.') ? rawKey : '');
      const rawCode =
        (typeof body.code === 'string' ? body.code.trim() : '') ||
        (!rawKey.startsWith('tb4.') ? rawKey : '');

      let signedToken = '';
      const deviceId = getOrCreateDeviceId(req, res);

      if (rawInviteToken && rawInviteToken.startsWith('tb4.')) {
        const evalRes = await evaluateTeacherToken(rawInviteToken, undefined, deviceId);
        if (!evalRes.authorized) {
          const msg =
            evalRes.reason === 'revoked'
              ? 'تم إيقاف صلاحية هذا الرابط من طرف المشرف.'
              : evalRes.reason === 'expired'
                ? 'انتهت مدة صلاحية هذا الرابط.'
                : evalRes.reason === 'device_limit'
                  ? 'تم بلوغ الحد الأقصى للأجهزة المصرّح بها لهذا الرابط. تواصل مع المشرف لإعادة التعيين.'
                  : 'رابط الدعوة غير صالح.';
          res.status(403).json({ error: msg, reason: evalRes.reason });
          return;
        }
        signedToken = rawInviteToken;
        if (evalRes.grantId) {
          void recordTextbookAccessHit(evalRes.grantId);
        }
        clearEducatorGateCookie(req, res);
        setTextbookAccessCookie(req, res, signedToken);
        res.json(evalRes);
        return;
      }

      if (!rawCode) {
        res.status(400).json({ error: 'يُرجى إدخال رمز الدخول المخصّص للأستاذ.' });
        return;
      }

      const grant = await findGrantByCode(rawCode);
      if (!grant) {
        res.status(401).json({ error: 'رمز الدخول غير صحيح. تأكد منه أو تواصل مع المشرف.' });
        return;
      }
      if (!grant.active) {
        res.status(403).json({ error: 'تم إيقاف صلاحية هذا الرمز من طرف المشرف.', reason: 'revoked' });
        return;
      }
      if (isGrantExpired(grant)) {
        res.status(403).json({ error: 'انتهت مدة صلاحية هذا الرمز.', reason: 'expired' });
        return;
      }
      const devCheck = await bindOrVerifyGrantDevice(grant.id, deviceId);
      if (!devCheck.ok) {
        res.status(403).json({
          error: 'تم بلوغ الحد الأقصى للأجهزة المصرّح بها لهذا الرمز. تواصل مع المشرف لإعادة التعيين.',
          reason: 'device_limit',
        });
        return;
      }

      const scopes = normalizeGrantScopes(grant.scopes);
      signedToken = signTeacherAccessToken(grant);
      void recordTextbookAccessHit(grant.id);
      clearEducatorGateCookie(req, res);
      setTextbookAccessCookie(req, res, signedToken);
      res.json({
        authorized: true,
        role: 'teacher',
        grantId: grant.id,
        teacherName: grant.teacherName,
        allowedChapters: grant.allowedChapters,
        bookChapters: grant.bookChapters,
        allowedTracks: getAllowedTracksForScopes(scopes),
        scopes,
        expiresAt: grant.expiresAt,
      });
    } catch {
      res.status(500).json({ error: 'تعذّر التحقق من رمز الدخول حالياً.' });
    }
  });

  app.post('/api/textbook-4am/lock', (req: Request, res: Response) => {
    const eduCookie = extractCookieValue(req, EDUCATOR_GATE_COOKIE);
    const parsedEdu = parseVerifiedEducatorToken(eduCookie);
    if (parsedEdu) {
      REVOKED_EDUCATOR_JTIS.add(parsedEdu.jti);
      if (REVOKED_EDUCATOR_JTIS.size > 2000) REVOKED_EDUCATOR_JTIS.clear();
    }
    clearTextbookAccessCookie(req, res);
    clearEducatorGateCookie(req, res);
    res.json({ ok: true });
  });

  // Admin Management Routes for 4AM Textbook Teacher Access (Educator Auth Required)
  app.get('/api/educator/textbook-access', requireEducatorAuth, async (_req: Request, res: Response) => {
    try {
      const [grants, storageMode] = await Promise.all([listTextbookGrants(), getAccessStorageMode()]);
      const enriched = grants.map((g) => ({
        ...g,
        inviteToken: signTeacherAccessToken(g),
        expired: isGrantExpired(g),
      }));
      res.setHeader('Cache-Control', 'no-store');
      res.json({ storageMode, grants: enriched });
    } catch {
      res.status(500).json({ error: 'تعذّر تحميل قائمة صلاحيات الكتاب.' });
    }
  });

  app.post('/api/educator/textbook-access', requireEducatorAuth, async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const teacherName = sanitizePlainString(body.teacherName, 100);
      const note = sanitizePlainString(body.note, 160);
      const expiresInDays =
        typeof body.expiresInDays === 'number' && Number.isFinite(body.expiresInDays) && body.expiresInDays > 0
          ? body.expiresInDays
          : null;
      const expiresAt =
        typeof body.expiresAt === 'string' && body.expiresAt.trim()
          ? body.expiresAt.trim()
          : expiresInDays
            ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString()
            : null;
      const allowedChapters = Array.isArray(body.allowedChapters)
        ? body.allowedChapters.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 14)
        : null;
      const bookChapters = normalizeBookChapters(body.bookChapters);
      const scopes: TeacherAccessScope[] = normalizeGrantScopes(body.scopes);
      const maxDevices =
        body.maxDevices === null
          ? null
          : typeof body.maxDevices === 'number' && Number.isInteger(body.maxDevices) && body.maxDevices >= 1 && body.maxDevices <= 20
            ? body.maxDevices
            : 2;

      const grant = await createTextbookGrant({
        teacherName,
        note,
        expiresAt,
        allowedChapters: allowedChapters && allowedChapters.length > 0 ? allowedChapters : null,
        bookChapters,
        scopes,
        maxDevices,
      });
      res.status(201).json({
        grant: {
          ...grant,
          inviteToken: signTeacherAccessToken(grant),
          expired: isGrantExpired(grant),
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذّر إنشاء صلاحية الدخول.';
      res.status(400).json({ error: msg });
    }
  });

  app.patch('/api/educator/textbook-access/:id', requireEducatorAuth, async (req: Request, res: Response) => {
    try {
      const id = sanitizePlainString(req.params.id, 40);
      const body = (req.body || {}) as Record<string, unknown>;
      const patch: {
        teacherName?: string;
        active?: boolean;
        expiresAt?: string | null;
        allowedChapters?: number[] | null;
        bookChapters?: BookChapterMap;
        scopes?: TeacherAccessScope[];
        maxDevices?: number | null;
        note?: string;
      } = {};
      if (typeof body.teacherName === 'string' && body.teacherName.trim()) {
        patch.teacherName = body.teacherName.trim();
      }
      if (typeof body.active === 'boolean') patch.active = body.active;
      if (body.expiresAt !== undefined) {
        patch.expiresAt = typeof body.expiresAt === 'string' && body.expiresAt.trim() ? body.expiresAt.trim() : null;
      } else if (body.expiresInDays !== undefined) {
        const days = typeof body.expiresInDays === 'number' && body.expiresInDays > 0 ? Math.min(365, body.expiresInDays) : null;
        patch.expiresAt = days ? new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString() : null;
      }
      if (body.allowedChapters !== undefined) {
        patch.allowedChapters = Array.isArray(body.allowedChapters)
          ? body.allowedChapters.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 14)
          : null;
      }
      if (body.bookChapters !== undefined) {
        patch.bookChapters = normalizeBookChapters(body.bookChapters);
      }
      if (body.scopes !== undefined) {
        patch.scopes = normalizeGrantScopes(body.scopes);
      }
      if (body.maxDevices !== undefined) {
        patch.maxDevices =
          body.maxDevices === null
            ? null
            : typeof body.maxDevices === 'number' && Number.isInteger(body.maxDevices) && body.maxDevices >= 1 && body.maxDevices <= 20
              ? body.maxDevices
              : undefined;
      }
      if (typeof body.note === 'string') patch.note = body.note;

      const updated = await updateTextbookGrant(id, patch);
      if (!updated) {
        res.status(404).json({ error: 'سجل الصلاحية غير موجود.' });
        return;
      }
      res.json({
        grant: {
          ...updated,
          inviteToken: signTeacherAccessToken(updated),
          expired: isGrantExpired(updated),
        },
      });
    } catch {
      res.status(400).json({ error: 'تعذّر تحديث الصلاحية.' });
    }
  });

  app.post('/api/educator/textbook-access/:id/reset-devices', requireEducatorAuth, async (req: Request, res: Response) => {
    try {
      const id = sanitizePlainString(req.params.id, 40);
      const updated = await resetGrantDevices(id);
      if (!updated) {
        res.status(404).json({ error: 'سجل الصلاحية غير موجود.' });
        return;
      }
      res.json({
        grant: {
          ...updated,
          inviteToken: signTeacherAccessToken(updated),
          expired: isGrantExpired(updated),
        },
      });
    } catch {
      res.status(400).json({ error: 'تعذّر تصفير الأجهزة المرتبطة.' });
    }
  });

  app.delete('/api/educator/textbook-access/:id', requireEducatorAuth, async (req: Request, res: Response) => {
    try {
      const id = sanitizePlainString(req.params.id, 40);
      const ok = await deleteTextbookGrant(id);
      if (!ok) {
        res.status(404).json({ error: 'سجل الصلاحية غير موجود.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'تعذّر حذف الصلاحية.' });
    }
  });

  // Fast single-request cached 2AS Digital Textbook API (Gated behind Teacher/Admin Access Control)
  app.get('/api/textbook-2as/chapter/:num', async (req: Request, res: Response) => {
    const rawNum = Number.parseInt(String(req.params.num ?? '0'), 10);
    const chapterNum = Number.isFinite(rawNum) && rawNum >= 0 && rawNum <= 14 ? rawNum : 0;
    const includeCss = req.query.css === '1' || req.query.css === 'true';
    try {
      const access = await verifyTextbookRequestAccess(req, chapterNum, 'textbook_2as');
      const has2asScope =
        access.authorized && (access.role === 'admin' || access.scopes.includes('textbook_2as'));
      if (!has2asScope) {
        const msg =
          access.reason === 'chapter_locked'
            ? `المحور ${chapterNum} غير مشمول ضمن صلاحية الدخول الحالية.`
            : access.reason === 'revoked'
              ? 'تم إيقاف صلاحية الدخول إلى كتاب 2AS.'
              : access.reason === 'expired'
                ? 'انتهت مدة صلاحية الدخول إلى كتاب 2AS.'
                : access.reason === 'device_limit'
                  ? 'تم بلوغ الحد الأقصى للأجهزة المصرّح بها لهذا الرمز.'
                  : 'الوصول إلى كتاب 2AS مخصّص للأساتذة المصرّح لهم فقط.';
        res.setHeader('Cache-Control', 'no-store');
        res.status(403).json({
          error: msg,
          reason: access.authorized ? 'scope_denied' : access.reason,
          allowedChapters: access.allowedChapters,
        });
        return;
      }
      if (access.role === 'teacher' && access.grantId) {
        void recordTextbookAccessHit(access.grantId, chapterNum);
      }
      const payload = getTextbook2asChapterPayload(chapterNum, includeCss);
      res.setHeader('Cache-Control', 'no-store');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'تعذّر تحميل المحور المطلوب من كتاب 2AS.' });
    }
  });

  app.get('/api/textbook-2as/search', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    try {
      const access = await verifyTextbookRequestAccess(req);
      const has2asScope =
        access.authorized && (access.role === 'admin' || access.scopes.includes('textbook_2as'));
      if (!has2asScope) {
        res.status(403).json({ error: 'الوصول إلى البحث في كتاب 2AS مخصّص للأساتذة المصرّح لهم فقط.' });
        return;
      }
      const results = searchTextbook2as(q);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ results });
    } catch {
      res.status(500).json({ results: [] });
    }
  });

  // Fast single-request cached 1AS-ST Digital Textbook API (Gated behind Teacher/Admin Access Control)
  app.get('/api/textbook-1as/chapter/:num', async (req: Request, res: Response) => {
    const rawNum = Number.parseInt(String(req.params.num ?? '1'), 10);
    const chapterNum = Number.isFinite(rawNum) && rawNum >= 0 && rawNum <= 9 ? rawNum : 1;
    const includeCss = req.query.css === '1' || req.query.css === 'true';
    try {
      const access = await verifyTextbookRequestAccess(req, chapterNum, 'textbook_1as');
      const has1asScope =
        access.authorized && (access.role === 'admin' || access.scopes.includes('textbook_1as'));
      if (!has1asScope) {
        const msg =
          access.reason === 'chapter_locked'
            ? `الباب ${chapterNum} غير مشمول ضمن صلاحية الدخول الحالية.`
            : access.reason === 'revoked'
              ? 'تم إيقاف صلاحية الدخول إلى كتاب 1AS.'
              : access.reason === 'expired'
                ? 'انتهت مدة صلاحية الدخول إلى كتاب 1AS.'
                : access.reason === 'device_limit'
                  ? 'تم بلوغ الحد الأقصى للأجهزة المصرّح بها لهذا الرمز.'
                  : 'الوصول إلى كتاب 1AS مخصّص للأساتذة المصرّح لهم فقط.';
        res.setHeader('Cache-Control', 'no-store');
        res.status(403).json({
          error: msg,
          reason: access.authorized ? 'scope_denied' : access.reason,
          allowedChapters: access.allowedChapters,
        });
        return;
      }
      if (access.role === 'teacher' && access.grantId) {
        void recordTextbookAccessHit(access.grantId, chapterNum);
      }
      const payload = getTextbook1asChapterPayload(chapterNum, includeCss);
      res.setHeader('Cache-Control', 'no-store');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'تعذّر تحميل الباب المطلوب من كتاب 1AS-ST.' });
    }
  });

  app.get('/api/textbook-1as/search', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    try {
      const access = await verifyTextbookRequestAccess(req);
      const has1asScope =
        access.authorized && (access.role === 'admin' || access.scopes.includes('textbook_1as'));
      if (!has1asScope) {
        res.status(403).json({ error: 'الوصول إلى البحث في كتاب 1AS مخصّص للأساتذة المصرّح لهم فقط.' });
        return;
      }
      const results = searchTextbook1asServer(q);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ results });
    } catch {
      res.status(500).json({ results: [] });
    }
  });

  // Fast single-request cached 4AM Digital Textbook API (Gated behind Teacher/Admin Access Control)
  app.get('/api/textbook-4am/chapter/:num', async (req: Request, res: Response) => {
    const rawNum = Number.parseInt(String(req.params.num ?? '0'), 10);
    const chapterNum = Number.isFinite(rawNum) && rawNum >= 0 && rawNum <= 14 ? rawNum : 0;
    const includeCss = req.query.css === '1' || req.query.css === 'true';
    try {
      const access = await verifyTextbookRequestAccess(req, chapterNum, 'textbook_4am');
      const has4amScope =
        access.authorized && (access.role === 'admin' || access.scopes.includes('textbook_4am'));
      if (!has4amScope) {
        const msg =
          access.reason === 'chapter_locked'
            ? `الباب ${chapterNum} غير مشمول ضمن صلاحية الدخول الحالية.`
            : access.reason === 'revoked'
              ? 'تم إيقاف صلاحية الدخول إلى كتاب 4AM.'
              : access.reason === 'expired'
                ? 'انتهت مدة صلاحية الدخول إلى كتاب 4AM.'
                : access.reason === 'device_limit'
                  ? 'تم بلوغ الحد الأقصى للأجهزة المصرّح بها لهذا الرمز.'
                  : 'الوصول إلى كتاب 4AM مخصّص للأساتذة المصرّح لهم فقط.';
        res.setHeader('Cache-Control', 'no-store');
        res.status(403).json({
          error: msg,
          reason: access.authorized ? 'scope_denied' : access.reason,
          allowedChapters: access.allowedChapters,
        });
        return;
      }
      if (access.role === 'teacher' && access.grantId) {
        void recordTextbookAccessHit(access.grantId, chapterNum);
      }
      const payload = getTextbook4amChapterPayload(chapterNum, includeCss);
      res.setHeader('Cache-Control', 'no-store');
      res.json(payload);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذّر تحميل صفحات هذا الباب.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/textbook-4am/search', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    try {
      const access = await verifyTextbookRequestAccess(req, undefined, 'textbook_4am');
      const has4amScope =
        access.authorized && (access.role === 'admin' || access.scopes.includes('textbook_4am'));
      if (!has4amScope) {
        res.status(403).json({
          error: 'الوصول إلى البحث في الكتاب مخصّص للأساتذة المصرّح لهم فقط.',
          reason: access.authorized ? 'scope_denied' : access.reason,
        });
        return;
      }
      let results = searchTextbook4amServer(q);
      if (Array.isArray(access.allowedChapters)) {
        const allowed = new Set(access.allowedChapters);
        results = results.filter((r) => {
          const m = r.pageId.match(/^page-p0*(\d+)$/i);
          if (!m) return true;
          const p = Number(m[1]);
          // Map page to chapter number
          const ranges: Array<[number, number, number]> = [
            [1, 7, 18], [2, 19, 30], [3, 31, 42], [4, 43, 54], [5, 55, 64],
            [6, 65, 76], [7, 77, 90], [8, 91, 102], [9, 103, 114], [10, 115, 126],
            [11, 127, 138], [12, 139, 150], [13, 151, 162], [14, 163, 174],
          ];
          const found = ranges.find(([, s, e]) => p >= s && p <= e);
          return !found || allowed.has(found[0]);
        });
      }
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.json({ results });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذّر البحث في الكتاب.';
      res.status(500).json({ error: msg });
    }
  });

  // Guarantee JSON responses for unmatched /api/* routes and unexpected server errors
  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json({ error: `المسار غير موجود: ${req.path}` });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'حدث خطأ غير متوقع في الخادم.';
    res.status(500).json({ error: message });
  });

  return app;
}
