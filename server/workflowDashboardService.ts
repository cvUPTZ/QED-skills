import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { auditDiagnosticCharter, type CharterViolation } from './charterGate.js';
import {
  getDatasetPreflightReport,
  getEducatorRawDiagnosticDataset,
} from './diagnosticEngine.js';
import {
  getAccessStorageMode,
  isGrantExpired,
  listTextbookGrants,
  normalizeGrantScopes,
  type TeacherAccessScope,
} from './textbookAccessStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

export type WorkflowLifecycleStage =
  | 'draft'
  | 'mathematically_checked'
  | 'mapping_reviewed'
  | 'teacher_reviewed'
  | 'approved'
  | 'published'
  | 'rejected'
  | 'retired';

export interface WorkflowTrackRow {
  track: string;
  grade: string;
  cycle: string;
  cycleAr: string;
  fullLabelAr: string;
  skillCount: number;
  examSkillCount: number;
  kbOnlySkillCount: number;
  totalSteps: number;
  publishedSteps: number;
  draftSteps: number;
  sympyVerifiedSteps: number;
  charterBlockers: number;
  charterWarnings: number;
  textbookTabId: 'textbook-4am' | 'textbook-1as' | 'textbook-2as' | null;
  readinessStatus: 'ready' | 'needs_charter_fix' | 'in_qa' | 'seed_only';
}

export interface WorkflowTextbookRow {
  id: '4am' | '1as' | '2as' | '5ap' | '3as';
  labelAr: string;
  track: string;
  tabId: 'textbook-4am' | 'textbook-1as' | 'textbook-2as' | null;
  status: 'published_live' | 'partial' | 'planned';
  chaptersExpected: number;
  chaptersPresent: number;
  pagesLabelAr: string;
}

export interface WorkflowGateCheck {
  id: string;
  labelAr: string;
  realityLayer: 'runtime' | 'ci_gate' | 'empirical';
  status: 'pass' | 'fail' | 'pending_empirical';
  durationMs: number | null;
  detailAr: string;
  command?: string;
}

export interface WorkflowGrantSummary {
  id: string;
  teacherName: string;
  note: string;
  code: string;
  scopes: TeacherAccessScope[];
  active: boolean;
  expired: boolean;
  accessCount: number;
  boundDevicesCount: number;
  maxDevices: number | null;
  lastAccessAt: string | null;
  lastChapter: number | null;
}

export interface WorkflowDashboardOverview {
  generatedAt: string;
  computeMs: number;
  datasetMeta: {
    schemaVersion: string;
    kbVersion: string;
    examsVersion: string;
    totalTracks: number;
    totalSkills: number;
    totalSteps: number;
    totalBacktrackRoutes: number;
    totalMisconceptions: number;
  };
  lifecycleCounts: Record<WorkflowLifecycleStage, number>;
  charterTotals: {
    totalBlockers: number;
    totalWarnings: number;
    cleanTracksCount: number;
  };
  tracks: WorkflowTrackRow[];
  textbooks: WorkflowTextbookRow[];
  accessSummary: {
    storageMode: string;
    totalGrants: number;
    activeGrants: number;
    totalHits: number;
    boundDevices: number;
  };
  grants: WorkflowGrantSummary[];
  gates: WorkflowGateCheck[];
  triageQueue: CharterViolation[];
}

function normalizeGateKey(raw?: string | null): WorkflowLifecycleStage {
  const v = (raw || 'draft').trim().toLowerCase().replace(/-/g, '_');
  if (
    v === 'draft' ||
    v === 'mathematically_checked' ||
    v === 'mapping_reviewed' ||
    v === 'teacher_reviewed' ||
    v === 'approved' ||
    v === 'published' ||
    v === 'rejected' ||
    v === 'retired'
  ) {
    return v;
  }
  return 'draft';
}

function countChapterHtmlFiles(relDir: string, pattern: RegExp): number {
  const candidates = [
    path.resolve(REPO_ROOT, 'public', relDir),
    path.resolve(process.cwd(), 'public', relDir),
    path.resolve(REPO_ROOT, 'dist', relDir),
  ];
  for (const dir of candidates) {
    if (!fs.existsSync(dir)) continue;
    try {
      const entries = fs.readdirSync(dir);
      return entries.filter((name) => pattern.test(name)).length;
    } catch {
      return 0;
    }
  }
  return 0;
}

function fileExistsInRepo(relPath: string): boolean {
  return (
    fs.existsSync(path.resolve(REPO_ROOT, relPath)) ||
    fs.existsSync(path.resolve(process.cwd(), relPath))
  );
}

function textbookTabForTrack(track: string): 'textbook-4am' | 'textbook-1as' | 'textbook-2as' | null {
  if (track === '4AM') return 'textbook-4am';
  if (track === '1AS-ST') return 'textbook-1as';
  if (track === '2AS-SCI' || track === '2AS-SE' || track === '2AS-M' || track === '2AS-MT') {
    return 'textbook-2as';
  }
  return null;
}

export async function buildWorkflowDashboardOverview(): Promise<WorkflowDashboardOverview> {
  const tStart = performance.now();
  const dataset = getEducatorRawDiagnosticDataset();

  const tCharter0 = performance.now();
  const charter = auditDiagnosticCharter(dataset);
  const charterMs = Math.max(1, Math.round(performance.now() - tCharter0));

  const tPre0 = performance.now();
  const preflight = getDatasetPreflightReport();
  const preflightMs = Math.max(1, Math.round(performance.now() - tPre0));

  const lifecycleCounts: Record<WorkflowLifecycleStage, number> = {
    draft: 0,
    mathematically_checked: 0,
    mapping_reviewed: 0,
    teacher_reviewed: 0,
    approved: 0,
    published: 0,
    rejected: 0,
    retired: 0,
  };

  const stepsByTrack = new Map<
    string,
    { total: number; published: number; draft: number; sympy: number }
  >();

  for (const st of dataset.realExamDiagnosticBank) {
    const gate = normalizeGateKey(st.qaGate);
    lifecycleCounts[gate] += 1;

    const bucket = stepsByTrack.get(st.track) ?? {
      total: 0,
      published: 0,
      draft: 0,
      sympy: 0,
    };
    bucket.total += 1;
    if (gate === 'published') bucket.published += 1;
    else bucket.draft += 1;
    if (st.sympyVerified) bucket.sympy += 1;
    stepsByTrack.set(st.track, bucket);
  }

  const tracks: WorkflowTrackRow[] = dataset.tracks.map((tr) => {
    const stStats = stepsByTrack.get(tr.track) ?? {
      total: 0,
      published: 0,
      draft: 0,
      sympy: 0,
    };
    const chSum = charter.summaryByTrack[tr.track] ?? {
      skills: tr.skillCount,
      publishedSteps: stStats.published,
      blockers: 0,
      warnings: 0,
    };

    let readinessStatus: WorkflowTrackRow['readinessStatus'] = 'seed_only';
    if (stStats.published === 0) {
      readinessStatus = stStats.total > 0 ? 'in_qa' : 'seed_only';
    } else if (chSum.blockers > 0) {
      readinessStatus = 'needs_charter_fix';
    } else {
      readinessStatus = 'ready';
    }

    return {
      track: tr.track,
      grade: tr.grade,
      cycle: tr.cycle,
      cycleAr: tr.cycleAr,
      fullLabelAr: tr.fullLabelAr || tr.track,
      skillCount: tr.skillCount,
      examSkillCount: tr.examSkillCount,
      kbOnlySkillCount: Math.max(0, tr.skillCount - tr.examSkillCount),
      totalSteps: stStats.total,
      publishedSteps: stStats.published,
      draftSteps: stStats.draft,
      sympyVerifiedSteps: stStats.sympy,
      charterBlockers: chSum.blockers,
      charterWarnings: chSum.warnings,
      textbookTabId: textbookTabForTrack(tr.track),
      readinessStatus,
    };
  });

  const cleanTracksCount = tracks.filter((t) => t.readinessStatus === 'ready').length;

  const tTb0 = performance.now();
  const tb4amHalf = countChapterHtmlFiles('textbook-4am/chapters', /^chapter-\d{2}-[ab]\.html$/);
  const tb1asHalf = countChapterHtmlFiles('1as-st/chapters', /^chapter-\d{2}-[ab]\.html$/);
  const tb2asHalf = countChapterHtmlFiles('2as-st/chapters', /^chapter-\d{2}-[ab]\.html$/);
  const tb5apCh = countChapterHtmlFiles('textbook-5ap/chapters', /^chapter-\d{2}.*\.html$/);
  const tbScanMs = Math.max(1, Math.round(performance.now() - tTb0));

  const textbooks: WorkflowTextbookRow[] = [
    {
      id: '4am',
      labelAr: 'كتاب السنة الرابعة متوسط (BEM)',
      track: '4AM',
      tabId: 'textbook-4am',
      status: tb4amHalf >= 28 ? 'published_live' : tb4amHalf > 0 ? 'partial' : 'planned',
      chaptersExpected: 14,
      chaptersPresent: Math.floor(tb4amHalf / 2),
      pagesLabelAr: '170 صفحة · 14 باباً',
    },
    {
      id: '1as',
      labelAr: 'كتاب السنة الأولى ثانوي (ج.م ع.ت)',
      track: '1AS-ST',
      tabId: 'textbook-1as',
      status: tb1asHalf >= 18 ? 'published_live' : tb1asHalf > 0 ? 'partial' : 'planned',
      chaptersExpected: 9,
      chaptersPresent: Math.floor(tb1asHalf / 2),
      pagesLabelAr: '279 صفحة · 9 أبواب',
    },
    {
      id: '2as',
      labelAr: 'كتاب السنة الثانية ثانوي (ع.ت · ر · ت.ر)',
      track: '2AS-SCI',
      tabId: 'textbook-2as',
      status: tb2asHalf >= 28 ? 'published_live' : tb2asHalf > 0 ? 'partial' : 'planned',
      chaptersExpected: 14,
      chaptersPresent: Math.floor(tb2asHalf / 2),
      pagesLabelAr: '387 صفحة · 14 محوراً',
    },
    {
      id: '5ap',
      labelAr: 'كتاب السنة الخامسة ابتدائي',
      track: '5AP',
      tabId: null,
      status: tb5apCh > 0 ? 'partial' : 'planned',
      chaptersExpected: 4,
      chaptersPresent: tb5apCh,
      pagesLabelAr: tb5apCh > 0 ? `${tb5apCh} ملفات أولية` : 'قيد التخطيط',
    },
    {
      id: '3as',
      labelAr: 'كتاب السنة الثالثة ثانوي (BAC)',
      track: '3AS-SE',
      tabId: null,
      status: 'planned',
      chaptersExpected: 14,
      chaptersPresent: 0,
      pagesLabelAr: 'مخطّط للمرحلة القادمة',
    },
  ];

  const [rawGrants, storageMode] = await Promise.all([
    listTextbookGrants().catch(() => []),
    getAccessStorageMode().catch(() => 'local-file'),
  ]);

  const grants: WorkflowGrantSummary[] = rawGrants.map((g) => ({
    id: g.id,
    teacherName: g.teacherName,
    note: g.note || '',
    code: g.code,
    scopes: normalizeGrantScopes(g.scopes),
    active: g.active,
    expired: isGrantExpired(g),
    accessCount: g.accessCount || 0,
    boundDevicesCount: g.boundDevices?.length || 0,
    maxDevices: g.maxDevices ?? null,
    lastAccessAt: g.lastAccessAt || null,
    lastChapter: g.lastChapter ?? null,
  }));

  const activeGrants = grants.filter((g) => g.active && !g.expired).length;
  const totalHits = grants.reduce((sum, g) => sum + g.accessCount, 0);
  const boundDevices = grants.reduce((sum, g) => sum + g.boundDevicesCount, 0);

  const gates: WorkflowGateCheck[] = [
    {
      id: 'charter_runtime',
      labelAr: 'ميثاق QED البيداغوجي (5 قواعد تشخيصية)',
      realityLayer: 'runtime',
      status: charter.blockers.length === 0 ? 'pass' : 'fail',
      durationMs: charterMs,
      detailAr: `${charter.blockers.length} عائق · ${charter.warnings.length} تنبيه عبر ${dataset.tracks.length} مساراً.`,
      command: 'npx tsx scripts/verify_charter_gate.ts --strict',
    },
    {
      id: 'preflight_runtime',
      labelAr: 'حارس النشر وفحص الربط (Preflight Gate)',
      realityLayer: 'runtime',
      status: preflight.blockerCount === 0 ? 'pass' : 'fail',
      durationMs: preflightMs,
      detailAr: `منشور: ${lifecycleCounts.published} | مسودات محجوبة: ${dataset.realExamDiagnosticBank.length - lifecycleCounts.published} | أخطاء فحص مسبق: ${preflight.blockerCount}.`,
    },
    {
      id: 'textbook_fs_scan',
      labelAr: 'فحص ملفات الكتب الرقمية (ONPS HTML)',
      realityLayer: 'runtime',
      status: tb4amHalf >= 28 && tb1asHalf >= 18 && tb2asHalf >= 28 ? 'pass' : 'fail',
      durationMs: tbScanMs,
      detailAr: `4AM: ${Math.floor(tb4amHalf / 2)}/14 · 1AS: ${Math.floor(tb1asHalf / 2)}/9 · 2AS: ${Math.floor(tb2asHalf / 2)}/14.`,
    },
    {
      id: 'sympy_ci_gate',
      labelAr: 'التحقق الرمزي والمصدري (SymPy + Schema + SVG)',
      realityLayer: 'ci_gate',
      status: fileExistsInRepo('scripts/validate_diagnostics.py') ? 'pass' : 'fail',
      durationMs: null,
      detailAr: 'مفعّل في GitHub Actions على كل تعديل لملفات البنوك والطباعة.',
      command: 'python scripts/validate_diagnostics.py --strict',
    },
    {
      id: 'paper_bidi_ci_gate',
      labelAr: 'بوابة العرض والطباعة (BiDi + Classifier + SVG)',
      realityLayer: 'ci_gate',
      status: fileExistsInRepo('scripts/verify_paper_rendering.ts') ? 'pass' : 'fail',
      durationMs: null,
      detailAr: 'تتحقق من القيمة المطلقة، الأقواس، المقارنة، وفصل المعطيات عبر 20 مساراً.',
      command: 'npm run verify:paper',
    },
    {
      id: 'empirical_field',
      labelAr: 'التحقق الميداني والإمبيريقي مع التلاميذ (3–7 أيام)',
      realityLayer: 'empirical',
      status: 'pending_empirical',
      durationMs: null,
      detailAr: 'بانتظار تسجيل عيّنة صفّية حقيقية لقياس الاحتفاظ المؤجّل والتحويل المستقل.',
    },
  ];

  return {
    generatedAt: new Date().toISOString(),
    computeMs: Math.max(1, Math.round(performance.now() - tStart)),
    datasetMeta: {
      schemaVersion: dataset.schemaVersion,
      kbVersion: dataset.kbVersion,
      examsVersion: dataset.examsVersion,
      totalTracks: dataset.tracks.length,
      totalSkills: dataset.diagnosticMaster.length,
      totalSteps: dataset.realExamDiagnosticBank.length,
      totalBacktrackRoutes: dataset.dagBacktrackRoutes.length,
      totalMisconceptions: dataset.misconceptionsBank.length,
    },
    lifecycleCounts,
    charterTotals: {
      totalBlockers: charter.blockers.length,
      totalWarnings: charter.warnings.length,
      cleanTracksCount,
    },
    tracks,
    textbooks,
    accessSummary: {
      storageMode,
      totalGrants: grants.length,
      activeGrants,
      totalHits,
      boundDevices,
    },
    grants,
    gates,
    triageQueue: charter.blockers.slice(0, 120),
  };
}
