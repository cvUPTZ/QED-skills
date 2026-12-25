import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type TeacherAuditVerdict = 'approve_for_admin' | 'needs_revision' | 'flag_error';
export type AdminResolutionStatus =
  | 'pending_admin'
  | 'approved_published'
  | 'rejected'
  | 'dismissed';

export interface TeacherAuditChecklist {
  math_ok: boolean;
  mapping_ok: boolean;
  rubric_ok: boolean;
  language_ok: boolean;
}

export interface TeacherCustomCriterion {
  label: string;
  passed: boolean;
}

export interface TeacherAuditReport {
  id: string;
  recordType: 'step' | 'skill';
  recordId: string;
  skillId: string;
  track: string;
  teacherGrantId: string;
  teacherName: string;
  verdict: TeacherAuditVerdict;
  checklist: TeacherAuditChecklist;
  customCriterion?: TeacherCustomCriterion | null;
  issueTags: string[];
  notes: string;
  suggestedStatementAr: string;
  suggestedAnswerAr: string;
  createdAt: string;
  adminStatus: AdminResolutionStatus;
  adminResolvedAt: string | null;
  adminNote: string;
}

const REDIS_HASH_KEY = 'qed:qa:teacher_reports';
const LOCAL_STORE_PATH = path.resolve(__dirname, './data/teacher_audit_reports.json');

let memoryReports = new Map<string, TeacherAuditReport>();
let localLoaded = false;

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

function ensureLocalLoaded() {
  if (localLoaded) return;
  localLoaded = true;
  try {
    if (!fs.existsSync(LOCAL_STORE_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, 'utf8')) as TeacherAuditReport[];
    if (Array.isArray(raw)) {
      for (const r of raw) {
        if (r && r.id) memoryReports.set(r.id, r);
      }
    }
  } catch {
    // ignore corrupt local file
  }
}

function persistLocalBestEffort() {
  try {
    const dir = path.dirname(LOCAL_STORE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const list = Array.from(memoryReports.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(list, null, 2), 'utf8');
  } catch {
    // read-only filesystem on Vercel when Redis unavailable
  }
}

async function saveReport(report: TeacherAuditReport): Promise<TeacherAuditReport> {
  memoryReports.set(report.id, report);
  if (getUpstashConfig()) {
    await redisCommand(['HSET', REDIS_HASH_KEY, report.id, JSON.stringify(report)]);
    return report;
  }
  ensureLocalLoaded();
  memoryReports.set(report.id, report);
  persistLocalBestEffort();
  return report;
}

export async function listTeacherAuditReports(filters?: {
  teacherGrantId?: string;
  track?: string;
  adminStatus?: AdminResolutionStatus | 'all';
}): Promise<TeacherAuditReport[]> {
  let list: TeacherAuditReport[] = [];
  if (getUpstashConfig()) {
    const raw = await redisCommand<string[]>(['HVALS', REDIS_HASH_KEY]);
    if (Array.isArray(raw)) {
      for (const entry of raw) {
        try {
          const parsed = JSON.parse(entry) as TeacherAuditReport;
          if (parsed && parsed.id) {
            memoryReports.set(parsed.id, parsed);
            list.push(parsed);
          }
        } catch {
          // ignore malformed entry
        }
      }
    }
  } else {
    ensureLocalLoaded();
    list = Array.from(memoryReports.values());
  }

  list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  if (filters?.teacherGrantId) {
    list = list.filter((r) => r.teacherGrantId === filters.teacherGrantId);
  }
  if (filters?.track && filters.track !== 'ALL') {
    list = list.filter((r) => r.track === filters.track);
  }
  if (filters?.adminStatus && filters.adminStatus !== 'all') {
    list = list.filter((r) => r.adminStatus === filters.adminStatus);
  }
  return list;
}

export async function findTeacherAuditReportById(id: string): Promise<TeacherAuditReport | null> {
  const all = await listTeacherAuditReports();
  return all.find((r) => r.id === id) ?? null;
}

export async function createTeacherAuditReport(params: {
  recordType: 'step' | 'skill';
  recordId: string;
  skillId: string;
  track: string;
  teacherGrantId: string;
  teacherName: string;
  verdict: TeacherAuditVerdict;
  checklist: TeacherAuditChecklist;
  customCriterion?: TeacherCustomCriterion | null;
  issueTags?: string[];
  notes?: string;
  suggestedStatementAr?: string;
  suggestedAnswerAr?: string;
}): Promise<TeacherAuditReport> {
  const cleanTags = Array.isArray(params.issueTags)
    ? params.issueTags
        .map((t) => String(t).trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 10)
    : [];

  const customLabel = (params.customCriterion?.label || '').trim().slice(0, 240);
  const customCriterion: TeacherCustomCriterion | null = customLabel
    ? {
        label: customLabel,
        passed: Boolean(params.customCriterion?.passed),
      }
    : null;

  const report: TeacherAuditReport = {
    id: `TAR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    recordType: params.recordType,
    recordId: params.recordId.trim().slice(0, 80),
    skillId: params.skillId.trim().slice(0, 40),
    track: params.track.trim().slice(0, 24),
    teacherGrantId: params.teacherGrantId.trim().slice(0, 40),
    teacherName: params.teacherName.trim().slice(0, 100),
    verdict: params.verdict,
    checklist: {
      math_ok: Boolean(params.checklist?.math_ok),
      mapping_ok: Boolean(params.checklist?.mapping_ok),
      rubric_ok: Boolean(params.checklist?.rubric_ok),
      language_ok: Boolean(params.checklist?.language_ok),
    },
    customCriterion,
    issueTags: cleanTags,
    notes: (params.notes || '').trim().slice(0, 1200),
    suggestedStatementAr: (params.suggestedStatementAr || '').trim().slice(0, 1600),
    suggestedAnswerAr: (params.suggestedAnswerAr || '').trim().slice(0, 800),
    createdAt: new Date().toISOString(),
    adminStatus: 'pending_admin',
    adminResolvedAt: null,
    adminNote: '',
  };

  return saveReport(report);
}

export async function resolveTeacherAuditReport(
  id: string,
  adminStatus: AdminResolutionStatus,
  adminNote?: string
): Promise<TeacherAuditReport | null> {
  const existing = await findTeacherAuditReportById(id);
  if (!existing) return null;
  const updated: TeacherAuditReport = {
    ...existing,
    adminStatus,
    adminResolvedAt: new Date().toISOString(),
    adminNote: (adminNote || '').trim().slice(0, 600),
  };
  return saveReport(updated);
}
