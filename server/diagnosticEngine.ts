import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import {
  normalizeStatementAr,
  runDatasetPreflightAudit,
  validatePacketPreflight,
  validateSkillPreflight,
  validateStepPreflight,
  type DatasetPreflightReport,
  type PacketPreflightReport,
  type PreflightItemResult,
} from './preflightQa.js';
import { getCanonical4amFigure } from '../src/lib/textbook4amFigures.js';
import { TEXTBOOK_4AM_BY_SKILL } from '../src/lib/textbook4amMap.js';
import {
  classifyResponseTiming,
  summarizeSessionTiming,
  TimingSignal,
} from './diagnosticLatency.js';
import { OFFICIAL_TRACK_TERM_UNITS } from './curriculumPacing.js';
import {
  auditDiagnosticCharter,
  type CharterAuditReport,
  type CharterViolation,
} from './charterGate.js';
import {
  diagnoseQuestionAttempt,
  evaluateQuestionSubmission,
  findResponseContractByStepId,
  toClientSafeResponseContract,
  type FieldResponseValue,
} from '../src/lib/responseSystem/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const nodeRequire = createRequire(import.meta.url);

export type PublicationGateStatus =
  | 'published'
  | 'approved'
  | 'draft'
  | 'mathematically-checked'
  | 'mapping-reviewed'
  | 'teacher-reviewed'
  | 'rejected'
  | 'retired';

export const VALID_QA_GATE_STATUSES: ReadonlySet<string> = new Set<PublicationGateStatus>([
  'published',
  'approved',
  'draft',
  'mathematically-checked',
  'mapping-reviewed',
  'teacher-reviewed',
  'rejected',
  'retired',
]);

export const REJECT_REASON_PRESETS = [
  'تسريب جواب',
  'نقص فعل أمر',
  'رسم غير واضح',
  'تعارض مع السلم',
] as const;

export interface TeacherQAChecklist {
  math_ok: boolean;
  mapping_ok: boolean;
  rubric_ok: boolean;
  language_ok: boolean;
}

export interface TeacherQAReviewMeta {
  checklist: TeacherQAChecklist;
  reviewer?: string;
  reviewerNotes?: string;
  rejectReason?: string;
  updatedAt?: string;
}

export interface PublicationGateMeta {
  previewMode: 'student_published_only' | 'educator_preview';
  totalInScope: number;
  publishedCount: number;
  blockedCount: number;
  blockedByState: {
    draft: number;
    rejected: number;
    retired: number;
    other: number;
  };
  noticeAr: string | null;
}

export type EpistemicCategory =
  | 'observed_performance'
  | 'estimated_mastery'
  | 'suspected_gap'
  | 'misconception_hypothesis'
  | 'insufficient_evidence_probe_required';

export interface RemediationLoopPlan {
  workedExampleAr: string;
  guidedPracticeHints: string[];
  independentTransferTaskAr: string;
  delayedRetentionCheckAr: string;
  onpsReferenceAr?: string;
}

export function isPublishedQAGate(qaGate?: string | null): boolean {
  const g = String(qaGate || '').trim().toLowerCase();
  return g === 'published' || g === 'approved';
}

function resolveEffectiveQAGate(skillGate?: string | null, stepGate?: string | null): string {
  const s = String(skillGate || 'draft').trim().toLowerCase();
  const st = stepGate ? String(stepGate).trim().toLowerCase() : null;
  if (s === 'retired' || st === 'retired') return 'retired';
  if (s === 'rejected' || st === 'rejected') return 'rejected';
  if (!isPublishedQAGate(s)) return s;
  if (st && !isPublishedQAGate(st)) return st;
  return st || s;
}

export function getQAGateBadgeAr(qaGate?: string | null): string {
  switch (String(qaGate || 'draft').trim().toLowerCase()) {
    case 'published':
      return 'منشور';
    case 'approved':
      return 'معتمد';
    case 'draft':
      return 'مسودة';
    case 'rejected':
      return 'مرفوض';
    case 'retired':
      return 'مؤرشف';
    case 'mathematically-checked':
      return 'مُحقَّق رياضياً';
    case 'mapping-reviewed':
      return 'مُراجَع منهاجياً';
    case 'teacher-reviewed':
      return 'بانتظار النشر';
    default:
      return 'غير معتمد';
  }
}

export type DiagnosticStateCode =
  | 'untested'
  | 'demonstrated'
  | 'insufficient_evidence'
  | 'misconception_confirmed'
  | 'prereq_gap'
  | 'assisted_practice';

export type DiagnosticScopeMode = 'term' | 'quick' | 'unit' | 'full';
export type AcademicTermCode = 'T1' | 'T2' | 'T3' | 'all';
export type RequestedTermCode = 'auto' | AcademicTermCode;

export interface AcademicPeriodInfo {
  term: AcademicTermCode;
  labelAr: string;
  shortLabelAr: string;
  hintAr: string;
  schoolYearAr: string;
  isEarlyYear: boolean;
}

export type ActiveItemPhase =
  | 'phase1'
  | 'phase1_rubric'
  | 'phase2_probe'
  | 'phase2_rubric'
  | 'backtrack'
  | 'backtrack_rubric'
  | 'phase3_remediation'
  | 'phase3_transfer'
  | 'resolved';

interface DiagnosticTrackMeta {
  track: string;
  grade: string;
  cycle: 'Primary' | 'Middle' | 'High';
  cycleAr: string;
  stream: string;
  streamAr: string;
  fullLabelAr?: string;
  gOrd: number;
  skillCount: number;
  examSkillCount: number;
  examStepCount: number;
  units: number[];
}

const GRADE_FULL_AR: Record<string, string> = {
  '1AP': 'السنة الأولى ابتدائي',
  '2AP': 'السنة الثانية ابتدائي',
  '3AP': 'السنة الثالثة ابتدائي',
  '4AP': 'السنة الرابعة ابتدائي',
  '5AP': 'السنة الخامسة ابتدائي',
  '1AM': 'السنة الأولى متوسط',
  '2AM': 'السنة الثانية متوسط',
  '3AM': 'السنة الثالثة متوسط',
  '4AM': 'السنة الرابعة متوسط',
  '1AS': 'السنة الأولى ثانوي',
  '2AS': 'السنة الثانية ثانوي',
  '3AS': 'السنة الثالثة ثانوي',
};

export const SCIENTIFIC_NEUTRALITY_AR =
  'ملاحظة علمية: التحقق الرمزي ومراجعة المحتوى يضمنان السلامة الرياضية والبيداغوجية للمنهاج، ولا يُعدّان بديلاً عن التحقق السيكومتري الميداني.';

export function formatTrackLabelAr(trackMeta: DiagnosticTrackMeta | null | undefined, fallbackTrack = ''): string {
  if (!trackMeta) return fallbackTrack;
  if (trackMeta.fullLabelAr && !/جذع\s+موح/.test(trackMeta.fullLabelAr)) {
    return trackMeta.fullLabelAr;
  }
  const gradeAr = GRADE_FULL_AR[trackMeta.grade] || trackMeta.grade;
  const cleanStream =
    trackMeta.stream === 'ALL' || !trackMeta.streamAr || /جذع\s+موح/.test(trackMeta.streamAr)
      ? ''
      : trackMeta.streamAr.trim();
  return cleanStream ? `${trackMeta.track} — ${gradeAr} · ${cleanStream}` : `${trackMeta.track} — ${gradeAr}`;
}

interface DiagnosticHintItem {
  level: number;
  role: string;
  textAr: string;
}

interface Phase1InitialDiagnostic {
  itemId: string;
  exerciseId: string | null;
  sourceLabelAr: string;
  points: number | null;
  titleAr: string;
  statementAr: string;
  cascadeRisk: boolean;
  isolatedEntryGivensAr: string;
  expectedAnswerAr: string;
  acceptedAlternativesAr: string;
  triggerClueAr: string;
  hintsAllowed: number;
  sympyVerified: boolean;
}

interface Phase2DiscriminatingProbe {
  durationMin: number;
  hintsAllowed: number;
  promptAr: string;
  expectedAnswerAr: string;
  commonTrapAr: string;
  errorCategory: string;
  misconceptionId: string | null;
  slipCandidateRoute?: {
    outcomeIfCorrect: string;
    durationMin: number;
    hintsAllowed: number;
    isolatedVariableAr: string;
    ifCorrectAr: string;
    ifWrongMisconceptionAr: string;
    ifWrongPrereqAr: string;
    targetPrereqSkillIds: string[];
  };
}

interface Phase3RemediationAndTransfer {
  activityId: string;
  assistedNeqMastery: boolean;
  hints: DiagnosticHintItem[];
  workedExample?: {
    titleAr: string;
    promptAr: string;
    stepsAr: string[];
    finalAnswerAr: string;
    onpsReferenceAr?: string;
  };
  independentTransferTask: {
    hintsAllowed: number;
    promptAr: string;
  };
  delayedRetentionCheck?: {
    delayDaysMin: number;
    delayDaysMax: number;
    hintsAllowed: number;
    assistedNeqMastery: boolean;
    promptAr: string;
    criterionAr: string;
  };
}

interface DiagnosticMasterSkill {
  skillId: string;
  cycle: 'Primary' | 'Middle' | 'High';
  grade: string;
  stream: string;
  track: string;
  unit: number;
  order: number;
  domainCode: string;
  domainAr: string;
  skillType: string;
  skillNameAr: string;
  descriptionAr: string;
  onpsReferenceAr?: string;
  topoDepth: number;
  estimatedMinutes: number;
  primaryDiagnosticSource: string;
  examStepCount: number;
  prereqSkillIds: string[];
  dependentSkillIds: string[];
  backtrackRule: string;
  qaGate: string;
  qaReview?: TeacherQAReviewMeta;
  phase1InitialDiagnostic: Phase1InitialDiagnostic;
  phase2DiscriminatingProbe: Phase2DiscriminatingProbe;
  phase3RemediationAndTransfer: Phase3RemediationAndTransfer;
  linkedExamStepIds: string[];
}

interface RealExamDiagnosticStep {
  stepId: string;
  skillId: string;
  track: string;
  grade: string;
  unit: number;
  term?: string;
  exerciseId: string;
  sourceAr: string;
  subQuestion: string;
  actionVerbAr: string;
  points: number;
  titleAr: string;
  statementAr: string;
  promptLatex?: string;
  hasFigure: boolean;
  canonicalFigureId?: string;
  canonicalFigureSvg?: string;
  solutionFigureSvg?: string;
  cascadeRisk: boolean;
  isolatedEntryGivensAr: string;
  prereqSkillIds: string[];
  cognitiveDemand: string;
  triggerClueAr: string;
  expectedAnswerAr: string;
  expectedLatex?: string;
  acceptedAlternativesAr: string;
  commonTrapAr: string;
  errorCategory: string;
  discriminatingProbe: {
    promptAr: string;
    answerAr: string;
    hintsAllowed?: number;
  };
  hints: DiagnosticHintItem[];
  transferVariantAr: string;
  sympyVerified: boolean;
  assistedNeqMastery: boolean;
  qaGate: string;
  quarantineReason?: string;
  qaReview?: TeacherQAReviewMeta;
}

interface DagBacktrackRoute {
  edgeId: string;
  targetSkillId: string;
  targetSkillNameAr: string;
  targetTrack: string;
  sourcePrereqSkillId: string;
  sourcePrereqNameAr: string;
  sourceTrack: string;
  scope: string;
  gradeJump: number;
  rationaleAr: string;
}

interface MisconceptionRecord {
  misconceptionId: string;
  track: string;
  grade: string;
  skillId: string;
  skillNameAr: string;
  category: string;
  analysisAndCounterexampleAr: string;
  discriminatingProbeAr: string;
  alternativeExplanationsAr: string;
  linkedActivityId: string;
  confirmationRule: string;
  qaGate: string;
}

interface DiagnosticRunnerDataset {
  schemaVersion: string;
  kbVersion: string;
  examsVersion: string;
  qaGate: string;
  diagnosticRules: {
    states: Array<{ code: DiagnosticStateCode; labelAr: string }>;
    guardrails: Record<string, unknown>;
    urgencyWeights: Record<string, number>;
  };
  stats: Record<string, number>;
  tracks: DiagnosticTrackMeta[];
  diagnosticMaster: DiagnosticMasterSkill[];
  realExamDiagnosticBank: RealExamDiagnosticStep[];
  dagBacktrackRoutes: DagBacktrackRoute[];
  misconceptionsBank: MisconceptionRecord[];
}

interface DiagnosticIndex {
  dataset: DiagnosticRunnerDataset;
  trackById: Map<string, DiagnosticTrackMeta>;
  skillById: Map<string, DiagnosticMasterSkill>;
  skillsByTrack: Map<string, DiagnosticMasterSkill[]>;
  examStepById: Map<string, RealExamDiagnosticStep>;
  examStepsBySkillId: Map<string, RealExamDiagnosticStep[]>;
  backtracksByTargetSkill: Map<string, DagBacktrackRoute[]>;
  misconceptionById: Map<string, MisconceptionRecord>;
  misconceptionsBySkillId: Map<string, MisconceptionRecord[]>;
  validSkillIds: Set<string>;
  validStepIds: Set<string>;
  validMisconceptionIds: Set<string>;
  stepPreflightOk: Map<string, boolean>;
  skillPreflightOk: Map<string, boolean>;
}

interface InternalOutcome {
  skillId: string;
  state: DiagnosticStateCode;
  hintsUsed: number;
  phase1Answer: string;
  probeAnswer: string;
  probePassed: boolean | null;
  backtrackCheckedSkillId: string | null;
  backtrackPassed: boolean | null;
  backtrackRationaleAr: string | null;
  confirmedMisconceptionId: string | null;
  transferPassed: boolean | null;
  usedStepId: string | null;
  usedIsolatedGivens: boolean;
  elapsedMs?: number | null;
  timingSignal?: TimingSignal;
  timingNoteAr?: string | null;
  updatedAt: number;
}

export interface ContractEvaluationSummary {
  questionId: string;
  earnedPoints: number;
  maxPoints: number;
  overallStatus: 'correct' | 'partial_credit' | 'incorrect' | 'invalid_incomplete' | 'dont_know';
  arithmeticSlipDetected: boolean;
  diagnosticSummaryAr: string;
  misconceptionLabelsAr: string[];
}

interface ActiveItemRuntime {
  phase: ActiveItemPhase;
  altStepOffset: number;
  useIsolatedGivens: boolean;
  revealedHints: number;
  phase1Answer: string;
  phase1ElapsedMs?: number | null;
  probeAnswer: string;
  backtrackAnswer: string;
  transferAnswer: string;
  feedback: { tone: 'good' | 'warn' | 'info'; message: string; timingSignal?: TimingSignal; timingNoteAr?: string | null } | null;
  contractSummary?: ContractEvaluationSummary | null;
}

interface ServerDiagnosticSession {
  token: string;
  variantCode: string;
  studentName: string;
  track: string;
  scope: DiagnosticScopeMode;
  resolvedTerm: AcademicTermCode;
  termLabelAr: string;
  selectedUnit: number | null;
  preferExamBacked: boolean;
  includeUnpublished?: boolean;
  publicationGate?: PublicationGateMeta;
  queueSkillIds: string[];
  initialStepOffsetBySkill: Record<string, number>;
  currentIndex: number;
  runtime: ActiveItemRuntime;
  outcomes: Record<string, InternalOutcome>;
  startedAt: number;
  completedAt: number | null;
  lastTouchedAt: number;
}

const STATE_META: Record<
  DiagnosticStateCode,
  {
    labelAr: string;
    shortAr: string;
    tone: 'green' | 'amber' | 'violet' | 'crimson' | 'neutral';
    epistemicCategory: EpistemicCategory;
    epistemicLabelAr: string;
  }
> = {
  untested: {
    labelAr: 'لم يُفحص بعد',
    shortAr: 'لم يُفحص',
    tone: 'neutral',
    epistemicCategory: 'observed_performance',
    epistemicLabelAr: 'الأداء المرصود (غير مفحوص بعد)',
  },
  demonstrated: {
    labelAr: 'متقن بمفرده',
    shortAr: 'متقن',
    tone: 'green',
    epistemicCategory: 'estimated_mastery',
    epistemicLabelAr: 'الإتقان المقدّر (أداء مستقل بدون تلميحات)',
  },
  assisted_practice: {
    labelAr: 'أنجزه بتلميح (≠ إتقان)',
    shortAr: 'بتلميح',
    tone: 'amber',
    epistemicCategory: 'observed_performance',
    epistemicLabelAr: 'الأداء المرصود بمساعدة (≠ إتقان مستقل)',
  },
  insufficient_evidence: {
    labelAr: 'دليل غير كافٍ — يتطلّب مسباراً',
    shortAr: 'يتطلّب مسباراً',
    tone: 'violet',
    epistemicCategory: 'insufficient_evidence_probe_required',
    epistemicLabelAr: 'دليل غير كافٍ — يتطلّب مسباراً',
  },
  misconception_confirmed: {
    labelAr: 'فرضية التصوّر الخاطئ المؤيَّدة',
    shortAr: 'تصوّر خاطئ',
    tone: 'crimson',
    epistemicCategory: 'misconception_hypothesis',
    epistemicLabelAr: 'فرضية التصوّر الخاطئ',
  },
  prereq_gap: {
    labelAr: 'فجوة مشتبه بها في متطلب قبلي',
    shortAr: 'فجوة قبلية',
    tone: 'crimson',
    epistemicCategory: 'suspected_gap',
    epistemicLabelAr: 'الفجوة المشتبه بها (متطلب قبلي)',
  },
};

const HINT_ROLE_LABELS_AR: Record<string, string> = {
  attention: '1. أين تنتبه أولاً',
  tool_selection: '2. ما القاعدة المناسبة',
  next_step: '3. كيف تواصل الحل',
  parallel_model: '4. مثال قريب منه',
};

function resolveDatasetFile(): string | null {
  const candidates = [
    path.resolve(__dirname, './data/diagnostic_runner.json'),
    path.resolve(__dirname, '../server/data/diagnostic_runner.json'),
    path.resolve(process.cwd(), 'server/data/diagnostic_runner.json'),
    path.resolve(__dirname, '../public/assets/aistudio/QED_All_Levels_Diagnostic_Runner_v1.0_2ad5e54a.json'),
    path.resolve(process.cwd(), 'public/assets/aistudio/QED_All_Levels_Diagnostic_Runner_v1.0_2ad5e54a.json'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

let cachedIndex: DiagnosticIndex | null = null;

function loadRawDiagnosticDataset(): DiagnosticRunnerDataset {
  const datasetPath = resolveDatasetFile();
  if (datasetPath) {
    return JSON.parse(fs.readFileSync(datasetPath, 'utf8')) as DiagnosticRunnerDataset;
  }
  // Static relative require lets Vercel NFT / esbuild trace and bundle the dataset automatically
  try {
    return nodeRequire('./data/diagnostic_runner.json') as DiagnosticRunnerDataset;
  } catch {
    throw new Error('Diagnostic dataset unavailable on server.');
  }
}

function loadPrivateIndex(): DiagnosticIndex {
  if (cachedIndex) return cachedIndex;
  const dataset = loadRawDiagnosticDataset();

  const trackById = new Map<string, DiagnosticTrackMeta>();
  for (const t of dataset.tracks) trackById.set(t.track, t);

  const skillById = new Map<string, DiagnosticMasterSkill>();
  const skillsByTrack = new Map<string, DiagnosticMasterSkill[]>();
  for (const sk of dataset.diagnosticMaster) {
    skillById.set(sk.skillId, sk);
    const list = skillsByTrack.get(sk.track) ?? [];
    list.push(sk);
    skillsByTrack.set(sk.track, list);
  }
  for (const list of skillsByTrack.values()) {
    list.sort((a, b) => a.unit - b.unit || a.topoDepth - b.topoDepth || a.order - b.order);
  }

  const examStepById = new Map<string, RealExamDiagnosticStep>();
  const examStepsBySkillId = new Map<string, RealExamDiagnosticStep[]>();
  for (const st of dataset.realExamDiagnosticBank) {
    examStepById.set(st.stepId, st);
    const list = examStepsBySkillId.get(st.skillId) ?? [];
    list.push(st);
    examStepsBySkillId.set(st.skillId, list);
  }

  const backtracksByTargetSkill = new Map<string, DagBacktrackRoute[]>();
  for (const edge of dataset.dagBacktrackRoutes) {
    const list = backtracksByTargetSkill.get(edge.targetSkillId) ?? [];
    list.push(edge);
    backtracksByTargetSkill.set(edge.targetSkillId, list);
  }

  const misconceptionById = new Map<string, MisconceptionRecord>();
  const misconceptionsBySkillId = new Map<string, MisconceptionRecord[]>();
  for (const m of dataset.misconceptionsBank) {
    misconceptionById.set(m.misconceptionId, m);
    const list = misconceptionsBySkillId.get(m.skillId) ?? [];
    list.push(m);
    misconceptionsBySkillId.set(m.skillId, list);
  }

  const validSkillIds = new Set(dataset.diagnosticMaster.map((s) => s.skillId));
  const validStepIds = new Set(dataset.realExamDiagnosticBank.map((b) => b.stepId));
  const validMisconceptionIds = new Set(
    (dataset.misconceptionsBank || []).map((m) => m.misconceptionId)
  );

  const stepPreflightOk = new Map<string, boolean>();
  for (const st of dataset.realExamDiagnosticBank) {
    stepPreflightOk.set(
      st.stepId,
      validateStepPreflight(st, validSkillIds, validMisconceptionIds).ok
    );
  }
  const skillPreflightOk = new Map<string, boolean>();
  for (const sk of dataset.diagnosticMaster) {
    skillPreflightOk.set(
      sk.skillId,
      validateSkillPreflight(sk, validSkillIds, validStepIds, validMisconceptionIds).ok
    );
  }

  cachedIndex = {
    dataset,
    trackById,
    skillById,
    skillsByTrack,
    examStepById,
    examStepsBySkillId,
    backtracksByTargetSkill,
    misconceptionById,
    misconceptionsBySkillId,
    validSkillIds,
    validStepIds,
    validMisconceptionIds,
    stepPreflightOk,
    skillPreflightOk,
  };
  return cachedIndex;
}

export function invalidateDiagnosticIndexCache(): void {
  cachedIndex = null;
}

export function getDiagnosticDatasetPath(): string | null {
  return resolveDatasetFile();
}

export function getDatasetPreflightReport(): DatasetPreflightReport {
  const index = loadPrivateIndex();
  return runDatasetPreflightAudit(index.dataset);
}

export function getDatasetCharterReport(track?: string): CharterAuditReport {
  const index = loadPrivateIndex();
  return auditDiagnosticCharter(index.dataset, { track });
}

/**
 * Only for authenticated Educator Studio access (never exposed on student routes).
 */
export function getEducatorRawDiagnosticDataset(): DiagnosticRunnerDataset {
  return loadPrivateIndex().dataset;
}

export interface EducatorQAItemSummary {
  recordType: 'step' | 'skill';
  recordId: string;
  exerciseId: string | null;
  skillId: string;
  track: string;
  grade: string;
  unit: number;
  term: string | null;
  titleAr: string;
  statementAr: string;
  promptLatex?: string | null;
  expectedAnswerAr: string;
  expectedLatex?: string | null;
  sourceAr: string;
  hasFigure: boolean;
  hasSolutionFigure: boolean;
  sympyVerified: boolean;
  qaGate: string;
  qaBadgeAr: string;
  quarantineReason: string;
  quarantined: boolean;
  checklist: TeacherQAChecklist;
  reviewer: string;
  reviewerNotes: string;
  rejectReason: string;
  updatedAt: string | null;
  preflight: PreflightItemResult;
  charterViolations: CharterViolation[];
}

export function getEducatorQAOverview(filters?: {
  track?: string;
  qaGate?: string;
  recordType?: 'step' | 'skill' | 'all';
  query?: string;
  limit?: number;
  offset?: number;
}) {
  const index = loadPrivateIndex();
  const audit = runDatasetPreflightAudit(index.dataset);
  const charterReport = auditDiagnosticCharter(index.dataset);
  const charterByKey = new Map<string, CharterViolation[]>();
  for (const v of [...charterReport.blockers, ...charterReport.warnings]) {
    const key = `${v.recordType}:${v.recordId}`;
    const list = charterByKey.get(key) ?? [];
    list.push(v);
    charterByKey.set(key, list);
  }

  const recordTypeFilter = filters?.recordType || 'step';
  const trackFilter = (filters?.track || '').trim();
  const gateFilter = (filters?.qaGate || '').trim().toLowerCase();
  const q = (filters?.query || '').trim().toLowerCase();

  const items: EducatorQAItemSummary[] = [];

  if (recordTypeFilter === 'step' || recordTypeFilter === 'all') {
    for (const st of index.dataset.realExamDiagnosticBank) {
      const checklist: TeacherQAChecklist = st.qaReview?.checklist ?? {
        math_ok: isPublishedQAGate(st.qaGate) && Boolean(st.sympyVerified),
        mapping_ok: isPublishedQAGate(st.qaGate),
        rubric_ok: isPublishedQAGate(st.qaGate),
        language_ok: isPublishedQAGate(st.qaGate),
      };
      const preflight = audit.stepResults[st.stepId] ?? {
        recordId: st.stepId,
        recordType: 'step' as const,
        ok: true,
        blockers: [],
        warnings: [],
      };
      const charterViolations = charterByKey.get(`step:${st.stepId}`) ?? [];
      const hasCharterBlocker = charterViolations.some((v) => v.severity === 'BLOCKER');
      const quarantineReason = st.quarantineReason || '';
      const quarantined =
        !preflight.ok ||
        hasCharterBlocker ||
        Boolean(quarantineReason) ||
        (st.qaGate || '').toLowerCase() === 'rejected';

      items.push({
        recordType: 'step',
        recordId: st.stepId,
        exerciseId: st.exerciseId,
        skillId: st.skillId,
        track: st.track,
        grade: st.grade,
        unit: st.unit,
        term: st.term || null,
        titleAr: st.titleAr,
        statementAr: st.statementAr,
        promptLatex: st.promptLatex || null,
        expectedAnswerAr: st.expectedAnswerAr,
        expectedLatex: st.expectedLatex || null,
        sourceAr: st.sourceAr,
        hasFigure: Boolean(st.hasFigure || st.canonicalFigureSvg),
        hasSolutionFigure: Boolean(st.solutionFigureSvg),
        sympyVerified: Boolean(st.sympyVerified),
        qaGate: st.qaGate || 'draft',
        qaBadgeAr: getQAGateBadgeAr(st.qaGate),
        quarantineReason,
        quarantined,
        checklist,
        reviewer: st.qaReview?.reviewer || '',
        reviewerNotes: st.qaReview?.reviewerNotes || '',
        rejectReason: st.qaReview?.rejectReason || '',
        updatedAt: st.qaReview?.updatedAt || null,
        preflight,
        charterViolations,
      });
    }
  }

  if (recordTypeFilter === 'skill' || recordTypeFilter === 'all') {
    for (const sk of index.dataset.diagnosticMaster) {
      const checklist: TeacherQAChecklist = sk.qaReview?.checklist ?? {
        math_ok: isPublishedQAGate(sk.qaGate) && Boolean(sk.phase1InitialDiagnostic.sympyVerified),
        mapping_ok: isPublishedQAGate(sk.qaGate),
        rubric_ok: isPublishedQAGate(sk.qaGate),
        language_ok: isPublishedQAGate(sk.qaGate),
      };
      const preflight = audit.skillResults[sk.skillId] ?? {
        recordId: sk.skillId,
        recordType: 'skill' as const,
        ok: true,
        blockers: [],
        warnings: [],
      };
      const charterViolations = charterByKey.get(`skill:${sk.skillId}`) ?? [];
      const hasCharterBlocker = charterViolations.some((v) => v.severity === 'BLOCKER');
      const quarantined =
        !preflight.ok ||
        hasCharterBlocker ||
        (sk.qaGate || '').toLowerCase() === 'rejected';

      items.push({
        recordType: 'skill',
        recordId: sk.skillId,
        exerciseId: sk.phase1InitialDiagnostic.exerciseId,
        skillId: sk.skillId,
        track: sk.track,
        grade: sk.grade,
        unit: sk.unit,
        term: null,
        titleAr: sk.skillNameAr,
        statementAr: sk.phase1InitialDiagnostic.statementAr,
        promptLatex: null,
        expectedAnswerAr: sk.phase1InitialDiagnostic.expectedAnswerAr,
        expectedLatex: null,
        sourceAr: sk.phase1InitialDiagnostic.sourceLabelAr,
        hasFigure: false,
        hasSolutionFigure: false,
        sympyVerified: Boolean(sk.phase1InitialDiagnostic.sympyVerified),
        qaGate: sk.qaGate || 'draft',
        qaBadgeAr: getQAGateBadgeAr(sk.qaGate),
        quarantineReason: '',
        quarantined,
        checklist,
        reviewer: sk.qaReview?.reviewer || '',
        reviewerNotes: sk.qaReview?.reviewerNotes || '',
        rejectReason: sk.qaReview?.rejectReason || '',
        updatedAt: sk.qaReview?.updatedAt || null,
        preflight,
        charterViolations,
      });
    }
  }

  // Gate summary across all 6 lifecycle states + rejected/retired + quarantine queue
  const counts = {
    total: items.length,
    published: 0,
    approved: 0,
    draft: 0,
    mathematicallyChecked: 0,
    mappingReviewed: 0,
    teacherReviewed: 0,
    rejected: 0,
    retired: 0,
    other: 0,
    preflightFailing: 0,
    charterBlockers: charterReport.blockers.length,
    quarantined: 0,
  };
  for (const it of items) {
    const g = it.qaGate.toLowerCase();
    if (g === 'published') counts.published += 1;
    else if (g === 'approved') counts.approved += 1;
    else if (g === 'draft') counts.draft += 1;
    else if (g === 'mathematically-checked') counts.mathematicallyChecked += 1;
    else if (g === 'mapping-reviewed') counts.mappingReviewed += 1;
    else if (g === 'teacher-reviewed') counts.teacherReviewed += 1;
    else if (g === 'rejected') counts.rejected += 1;
    else if (g === 'retired') counts.retired += 1;
    else counts.other += 1;
    if (!it.preflight.ok) counts.preflightFailing += 1;
    if (it.quarantined) counts.quarantined += 1;
  }

  const filtered = items.filter((it) => {
    if (trackFilter && trackFilter !== 'ALL' && it.track !== trackFilter) return false;
    if (gateFilter && gateFilter !== 'all') {
      if (gateFilter === 'published_or_approved') {
        if (!isPublishedQAGate(it.qaGate)) return false;
      } else if (gateFilter === 'quarantined') {
        if (!it.quarantined) return false;
      } else if (it.qaGate.toLowerCase() !== gateFilter) {
        return false;
      }
    }
    if (q) {
      const hay = `${it.recordId} ${it.exerciseId || ''} ${it.skillId} ${it.term || ''} ${it.titleAr} ${it.statementAr} ${it.reviewerNotes} ${it.rejectReason} ${it.quarantineReason}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const offset = Math.max(0, Number(filters?.offset ?? 0) || 0);
  const limit = Math.min(200, Math.max(1, Number(filters?.limit ?? 60) || 60));

  return {
    counts,
    preflightSummary: {
      checkedAt: audit.checkedAt,
      totalSteps: audit.totalSteps,
      passingSteps: audit.passingSteps,
      failingSteps: audit.failingSteps,
      totalSkills: audit.totalSkills,
      passingSkills: audit.passingSkills,
      failingSkills: audit.failingSkills,
      blockerCount: audit.blockerCount,
      byCode: audit.byCode,
    },
    charterSummary: {
      ok: charterReport.ok,
      checkedAt: charterReport.checkedAt,
      blockerCount: charterReport.blockers.length,
      warningCount: charterReport.warnings.length,
    },
    tracks: index.dataset.tracks.map((t) => ({
      track: t.track,
      grade: t.grade,
      cycleAr: t.cycleAr,
      streamAr: t.streamAr,
    })),
    totalFiltered: filtered.length,
    offset,
    limit,
    items: filtered.slice(offset, offset + limit),
  };
}

export interface UpdateDiagnosticQAInput {
  recordType: 'step' | 'skill';
  recordId: string;
  qaGate: PublicationGateStatus;
  checklist: TeacherQAChecklist;
  reviewer?: string;
  reviewerNotes?: string;
  rejectReason?: string;
}

export function updateDiagnosticItemQA(input: UpdateDiagnosticQAInput): {
  ok: true;
  recordType: 'step' | 'skill';
  recordId: string;
  qaGate: PublicationGateStatus;
  qaBadgeAr: string;
  qaReview: TeacherQAReviewMeta;
} {
  if (!VALID_QA_GATE_STATUSES.has(input.qaGate)) {
    throw new Error(`حالة بوابة النشر غير صالحة: ${input.qaGate}`);
  }
  const datasetPath = resolveDatasetFile();
  if (!datasetPath) {
    throw new Error('ملف المصدر الموحد diagnostic_runner.json غير متاح للكتابة.');
  }

  const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf8')) as DiagnosticRunnerDataset;
  const validSkillIds = new Set(dataset.diagnosticMaster.map((s) => s.skillId));
  const validStepIds = new Set(dataset.realExamDiagnosticBank.map((b) => b.stepId));
  const validMisconceptionIds = new Set(
    (dataset.misconceptionsBank || []).map((m) => m.misconceptionId)
  );

  const sanitizedChecklist: TeacherQAChecklist = {
    math_ok: Boolean(input.checklist?.math_ok),
    mapping_ok: Boolean(input.checklist?.mapping_ok),
    rubric_ok: Boolean(input.checklist?.rubric_ok),
    language_ok: Boolean(input.checklist?.language_ok),
  };

  const reviewMeta: TeacherQAReviewMeta = {
    checklist: sanitizedChecklist,
    reviewer: String(input.reviewer || '').trim().slice(0, 100),
    reviewerNotes: String(input.reviewerNotes || '').trim().slice(0, 800),
    rejectReason:
      input.qaGate === 'rejected'
        ? String(input.rejectReason || '').trim().slice(0, 200)
        : '',
    updatedAt: new Date().toISOString(),
  };

  if (input.recordType === 'step') {
    const step = dataset.realExamDiagnosticBank.find((s) => s.stepId === input.recordId);
    if (!step) {
      throw new Error(`البند غير موجود في بنك الامتحانات: ${input.recordId}`);
    }
    if (isPublishedQAGate(input.qaGate)) {
      const preflight = validateStepPreflight(step, validSkillIds, validMisconceptionIds);
      if (!preflight.ok) {
        const reasons = preflight.blockers.map((b) => b.messageAr).join(' | ');
        throw new Error(`تعذّر النشر لفشل فحص ما قبل النشر (Pre-flight): ${reasons}`);
      }
      // Enforce Charter Gate (atomicity, figures, non-leaking probes, pacing) before allowing publish
      const prevGate = step.qaGate;
      step.qaGate = input.qaGate;
      const charterCheck = auditDiagnosticCharter(dataset, { track: step.track });
      const stepCharterBlockers = charterCheck.blockers.filter(
        (b) => b.recordType === 'step' && b.recordId === step.stepId
      );
      if (stepCharterBlockers.length > 0) {
        step.qaGate = prevGate;
        const reasons = stepCharterBlockers.map((b) => `[${b.code}] ${b.message}`).join(' | ');
        throw new Error(`تعذّر النشر لفشل بوابة الميثاق البيداغوجي (Charter Gate): ${reasons}`);
      }
      delete step.quarantineReason;
    }
    step.qaGate = input.qaGate;
    step.qaReview = reviewMeta;
  } else {
    const skill = dataset.diagnosticMaster.find((s) => s.skillId === input.recordId);
    if (!skill) {
      throw new Error(`المهارة غير موجودة في الجدول المرجعي: ${input.recordId}`);
    }
    if (isPublishedQAGate(input.qaGate)) {
      const preflight = validateSkillPreflight(
        skill,
        validSkillIds,
        validStepIds,
        validMisconceptionIds
      );
      if (!preflight.ok) {
        const reasons = preflight.blockers.map((b) => b.messageAr).join(' | ');
        throw new Error(`تعذّر النشر لفشل فحص ما قبل النشر (Pre-flight): ${reasons}`);
      }
      const charterCheck = auditDiagnosticCharter(dataset, { track: skill.track });
      const skillCharterBlockers = charterCheck.blockers.filter(
        (b) => b.recordType === 'skill' && b.recordId === skill.skillId
      );
      if (skillCharterBlockers.length > 0) {
        const reasons = skillCharterBlockers.map((b) => `[${b.code}] ${b.message}`).join(' | ');
        throw new Error(`تعذّر النشر لفشل بوابة الميثاق البيداغوجي (Charter Gate): ${reasons}`);
      }
    }
    skill.qaGate = input.qaGate;
    skill.qaReview = reviewMeta;
  }

  // Atomic write preserving 100% of statements, formulas, IDs, prereqs, hints, and probes
  const tmpPath = `${datasetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(dataset, null, 2), 'utf8');
  fs.renameSync(tmpPath, datasetPath);

  invalidateDiagnosticIndexCache();

  return {
    ok: true,
    recordType: input.recordType,
    recordId: input.recordId,
    qaGate: input.qaGate,
    qaBadgeAr: getQAGateBadgeAr(input.qaGate),
    qaReview: reviewMeta,
  };
}

// ============================================================================
// Algerian Academic Calendar (Ministry of National Education — Africa/Algiers)
// ============================================================================
function getAlgiersDateParts(now = new Date()): { year: number; month: number; day: number } {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Algiers',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = fmt.formatToParts(now);
    const year = Number(parts.find((p) => p.type === 'year')?.value || now.getUTCFullYear());
    const month = Number(parts.find((p) => p.type === 'month')?.value || now.getUTCMonth() + 1);
    const day = Number(parts.find((p) => p.type === 'day')?.value || now.getUTCDate());
    return { year, month, day };
  } catch {
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, day: now.getUTCDate() };
  }
}

export function getCurrentAcademicPeriod(now = new Date()): AcademicPeriodInfo {
  const { year, month, day } = getAlgiersDateParts(now);
  const startYear = month >= 9 ? year : year - 1;
  const schoolYearAr = `${startYear}/${startYear + 1}`;

  // September – December: Trimester 1 (الفصل الأول)
  if (month >= 9 && month <= 12) {
    const isEarlyYear = month === 9 || (month === 10 && day <= 10);
    return {
      term: 'T1',
      labelAr: isEarlyYear ? 'الفصل الأول · بداية السنة' : 'الفصل الأول',
      shortLabelAr: 'الفصل الأول',
      hintAr: isEarlyYear
        ? 'تمارين من بداية برنامج الفصل الأول لقياس انطلاقتك هذا العام'
        : 'أسئلة من مقاطع الفصل الأول فقط، حتى لا تُختبر في دروس لم تدرسها بعد',
      schoolYearAr,
      isEarlyYear,
    };
  }

  // January – March: Trimester 2 (الفصل الثاني)
  if (month >= 1 && month <= 3) {
    return {
      term: 'T2',
      labelAr: 'الفصل الثاني',
      shortLabelAr: 'الفصل الثاني',
      hintAr: 'أسئلة مخصّصة لمقاطع الفصل الثاني حسب التدرّج السنوي',
      schoolYearAr,
      isEarlyYear: false,
    };
  }

  // April – June: Trimester 3 (الفصل الثالث)
  if (month >= 4 && month <= 6) {
    return {
      term: 'T3',
      labelAr: 'الفصل الثالث',
      shortLabelAr: 'الفصل الثالث',
      hintAr: 'أسئلة من مقاطع الفصل الثالث والتحضير للامتحانات النهائية',
      schoolYearAr,
      isEarlyYear: false,
    };
  }

  // July – August: Summer comprehensive review (العطلة الصيفية)
  return {
    term: 'all',
    labelAr: 'مراجعة شاملة للسنة',
    shortLabelAr: 'كل السنة',
    hintAr: 'مراجعة متوازنة لجميع مقاطع السنة الدراسية خلال العطلة',
    schoolYearAr,
    isEarlyYear: false,
  };
}

function getTermLabelAr(term: AcademicTermCode): string {
  switch (term) {
    case 'T1':
      return 'الفصل الأول';
    case 'T2':
      return 'الفصل الثاني';
    case 'T3':
      return 'الفصل الثالث';
    case 'all':
      return 'كل السنة';
  }
}

/**
 * Maps each track's ordered syllabus units to official Algerian trimesters (T1 / T2 / T3)
 * using the unified curriculum pacing source of truth (`OFFICIAL_TRACK_TERM_UNITS`).
 */
function getUnitsForTerm(trackId: string, allUnits: number[], term: AcademicTermCode): number[] {
  const sorted = [...allUnits].sort((a, b) => a - b);
  if (term === 'all' || sorted.length <= 2) return sorted;

  const explicit = OFFICIAL_TRACK_TERM_UNITS[trackId]?.[term];
  if (explicit) {
    const valid = explicit.filter((u) => sorted.includes(u));
    if (valid.length > 0) return valid;
  }

  const n = sorted.length;
  if (n === 3) {
    if (term === 'T1') return [sorted[0]];
    if (term === 'T2') return [sorted[1]];
    return [sorted[2]];
  }
  if (n === 4) {
    if (term === 'T1') return sorted.slice(0, 2);
    if (term === 'T2') return sorted.slice(1, 3);
    return sorted.slice(2, 4);
  }
  if (n === 5) {
    if (term === 'T1') return sorted.slice(0, 2);
    if (term === 'T2') return sorted.slice(2, 4);
    return sorted.slice(3, 5);
  }
  if (n === 6) {
    if (term === 'T1') return sorted.slice(0, 2);
    if (term === 'T2') return sorted.slice(2, 4);
    return sorted.slice(4, 6);
  }
  // 7+ units
  const t1End = Math.ceil(n / 3);
  const t2End = Math.ceil((2 * n) / 3);
  if (term === 'T1') return sorted.slice(0, t1End);
  if (term === 'T2') return sorted.slice(t1End, t2End);
  return sorted.slice(Math.max(t2End - 1, 0));
}

function detectExamStepTerm(sourceAr: string): AcademicTermCode | null {
  const s = sourceAr || '';
  if (/الفصل\s*1|الفصل\s*الأول|\bف\s*1\b/.test(s)) return 'T1';
  if (/الفصل\s*2|الفصل\s*الثاني|\bف\s*2\b/.test(s)) return 'T2';
  if (/الفصل\s*3|الفصل\s*الثالث|\bف\s*3\b/.test(s)) return 'T3';
  return null;
}

// ============================================================================
// Cryptographic Anti-Duplication Engine (Ensures Distinct Tests Across Users)
// ============================================================================
interface RecentAssignmentRecord {
  skillIds: string[];
  stepIds: string[];
  firstSkillId: string;
  at: number;
}

const RECENT_ASSIGNMENTS_BY_BUCKET = new Map<string, RecentAssignmentRecord[]>();
const RECENT_ASSIGNMENT_WINDOW = 20;
const VARIANT_AR_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح', 'ط', 'ك'];

function generateVariantCode(): string {
  const num = crypto.randomInt(11, 99);
  const letter = VARIANT_AR_LETTERS[crypto.randomInt(0, VARIANT_AR_LETTERS.length)];
  return `نموذج ${num}-${letter}`;
}

function cryptoShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function getRecentExposureMaps(bucketKey: string): {
  skillExposure: Map<string, number>;
  stepExposure: Map<string, number>;
  lastFirstSkillId: string | null;
} {
  const records = RECENT_ASSIGNMENTS_BY_BUCKET.get(bucketKey) ?? [];
  const skillExposure = new Map<string, number>();
  const stepExposure = new Map<string, number>();

  records.forEach((rec, idx) => {
    // Recency weight: most recent sessions get higher anti-collision penalty
    const recencyWeight = idx + 1;
    for (const sid of rec.skillIds) {
      skillExposure.set(sid, (skillExposure.get(sid) ?? 0) + recencyWeight);
    }
    for (const stId of rec.stepIds) {
      stepExposure.set(stId, (stepExposure.get(stId) ?? 0) + recencyWeight);
    }
  });

  const lastFirstSkillId = records.length > 0 ? records[records.length - 1].firstSkillId : null;
  return { skillExposure, stepExposure, lastFirstSkillId };
}

function recordRecentAssignment(
  bucketKey: string,
  skillIds: string[],
  stepIds: string[]
): void {
  const list = RECENT_ASSIGNMENTS_BY_BUCKET.get(bucketKey) ?? [];
  list.push({
    skillIds,
    stepIds,
    firstSkillId: skillIds[0] || '',
    at: Date.now(),
  });
  if (list.length > RECENT_ASSIGNMENT_WINDOW) {
    list.splice(0, list.length - RECENT_ASSIGNMENT_WINDOW);
  }
  RECENT_ASSIGNMENTS_BY_BUCKET.set(bucketKey, list);
}

/**
 * Picks an item with strong anti-collision preference (least recently served)
 * while preserving cryptographic unpredictability among equally good choices.
 */
function pickWeightedDistinct<T>(
  pool: T[],
  getScore: (item: T) => number
): T | null {
  if (pool.length === 0) return null;
  if (pool.length === 1) return pool[0];

  const scored = pool.map((item) => ({ item, score: getScore(item) }));
  // Lower score = fresher / better match. Convert to inverse probability weights.
  const minScore = Math.min(...scored.map((s) => s.score));
  const weights = scored.map((s) => {
    const delta = Math.max(0, s.score - minScore);
    return Math.max(1, Math.round(100 / (1 + delta * 1.45)));
  });

  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  let target = crypto.randomInt(0, totalWeight);
  for (let i = 0; i < scored.length; i++) {
    target -= weights[i];
    if (target < 0) return scored[i].item;
  }
  return scored[scored.length - 1].item;
}

const SELF_CONTAINED_DRAWING_RE = /ارسم|علّم\s+النقط|في\s+معلم\s+متعامد|أنشئ/;
const REFERENCES_EXTERNAL_FIGURE_RE =
  /الشكل\s*(?:المقابل|أدناه|المرسوم|المرفق|التالي)|في\s+الشكل|بالاعتماد\s+على\s+التمثيل\s+البياني|من\s+التمثيل\s+البياني|بقراءة\s+بيانية|المنحنى\s*(?:المقابل|المرسوم|أدناه|المرفق)|البيان\s*(?:المقابل|أدناه|المرفق)|الجدول\s*(?:المقابل|أدناه|المرفق)/;
const INTEGRATIVE_SITUATION_STMT_RE = /الجزء\s*2|ثالثاً/;

function stepRequiresMissingFigure(step: RealExamDiagnosticStep): boolean {
  const stmt = step.statementAr || '';
  const needsFig = Boolean(step.hasFigure) || REFERENCES_EXTERNAL_FIGURE_RE.test(stmt);
  if (!needsFig) return false;
  if (getCanonical4amFigure(step.exerciseId, stmt)) return false;
  // Self-contained coordinate/construction tasks specify all coordinates/lengths in text
  if (SELF_CONTAINED_DRAWING_RE.test(stmt) && !REFERENCES_EXTERNAL_FIGURE_RE.test(stmt)) {
    return false;
  }
  return true;
}

function isMultiSkillIntegrativeStep(step: RealExamDiagnosticStep): boolean {
  if (/-E05\b/i.test(step.exerciseId || '')) return true;
  return INTEGRATIVE_SITUATION_STMT_RE.test(step.statementAr || '');
}

function getLinkedStepsForSkill(
  index: DiagnosticIndex,
  skill: DiagnosticMasterSkill,
  includeUnpublished = false
): RealExamDiagnosticStep[] {
  const fromIds = skill.linkedExamStepIds
    .map((id) => index.examStepById.get(id))
    .filter((s): s is RealExamDiagnosticStep => Boolean(s));
  const rawSteps = fromIds.length > 0 ? fromIds : (index.examStepsBySkillId.get(skill.skillId) ?? []);
  if (includeUnpublished) {
    // Educator preview mode can inspect draft & rejected items, excluding only retired items
    return rawSteps.filter((st) => String(st.qaGate || 'draft').toLowerCase() !== 'retired');
  }
  // Strict Student Publication Gate + Pre-Flight invariant
  const published = rawSteps.filter(
    (st) => isPublishedQAGate(st.qaGate) && index.stepPreflightOk.get(st.stepId) !== false
  );
  if (published.length <= 1) return published;

  // Pedagogical Quality Filter:
  // 1. Never serve a step whose figure is missing when solvable alternatives exist.
  // 2. For single-skill diagnostic items (everything except 4AM-017 synthesis),
  //    exclude 8-point multi-skill integrative situations to preserve construct validity.
  const isSynthesisSkill = skill.skillId === '4AM-017';
  const solvable = published.filter((st) => !stepRequiresMissingFigure(st));

  if (!isSynthesisSkill) {
    const atomicSolvable = solvable.filter((st) => !isMultiSkillIntegrativeStep(st));
    if (atomicSolvable.length > 0) return atomicSolvable;
  }
  // Never fall back to unsolvable missing-figure/missing-graph steps:
  // returning [] lets the engine skip them or use self-contained text items.
  return solvable;
}

function pickAntiCollisionStepOffset(
  linkedSteps: RealExamDiagnosticStep[],
  term: AcademicTermCode,
  stepExposure: Map<string, number>
): number {
  if (linkedSteps.length <= 1) return 0;

  const indexed = linkedSteps.map((step, offset) => ({ step, offset }));
  const chosen = pickWeightedDistinct(indexed, ({ step }) => {
    const exposure = stepExposure.get(step.stepId) ?? 0;
    const stepTerm = detectExamStepTerm(step.sourceAr);
    // Prefer exercises authored for the active term, while still allowing diversity
    let termPenalty = 0;
    if (term !== 'all' && stepTerm && stepTerm !== term) {
      termPenalty = 2.5;
    } else if (term !== 'all' && stepTerm === term) {
      termPenalty = -0.5;
    }
    return exposure * 2.2 + termPenalty;
  });

  return chosen ? chosen.offset : crypto.randomInt(0, linkedSteps.length);
}

/**
 * Fix 2 — Concrete Student Readiness Filter.
 * Tracks that currently have 0 own `real_exam_sympy` skills fall back to their
 * sibling track's concrete solvable exercises for student sessions, while Educator
 * preview (`includeKbDrafts: true`) still exposes their KB draft stubs.
 */
const CONCRETE_SIBLING_TRACK_FALLBACK: Record<string, string> = {
  '1AS-L': '1AS-ST',
  '2AS-GE': '2AS-SCI',
  '2AS-LP': '2AS-SCI',
  '2AS-MT': '2AS-SCI',
};

const GENERIC_KB_STUB_RE = /^(?:تطبيق\s+مباشر\s*:|مسبار\s+فحص\s+سريع|تحقق\s+مستقل)/i;

export function isConcreteSolvableItem(
  skill: DiagnosticMasterSkill,
  linkedSteps: RealExamDiagnosticStep[]
): boolean {
  if (skill.primaryDiagnosticSource === 'real_exam_sympy') return true;
  if (linkedSteps.some((st) => Boolean(st.statementAr?.trim()))) return true;

  const stmt = (skill.phase1InitialDiagnostic?.statementAr || '').trim();
  if (!stmt) return false;
  if (GENERIC_KB_STUB_RE.test(stmt)) return false;

  // Must contain actual mathematical givens (numbers, equations, functions, or figures)
  const hasMathGivens = /\d|[=+\-−×÷<>≤≥]|[a-zA-Z]\s*\(\s*x\s*\)|\[[A-Z]{2}\]/.test(stmt);
  return hasMathGivens && stmt.length >= 24;
}

/**
 * Fix 5 — Strips leaked parenthetical or arrow-appended answers from student-facing prompts
 * (e.g. `(=38)`, `(=ln2)`, `({-3;2})`, `(+∞)`, `(6+6+6=18)`, `⇒ lim = 0`) while preserving
 * genuine givens like `(AL=110km, BAL=60°)`.
 */
export function sanitizeStudentPrompt(raw: string): string {
  if (!raw) return '';
  let out = raw;
  out = out.replace(/\s*\(\s*=\s*[^)]{1,60}\)/g, '');
  out = out.replace(/\s*\(\s*\{[^}]{1,40}\}\s*\)/g, '');
  out = out.replace(/\s*\(\s*[+−-]∞\s*\)/g, '');
  out = out.replace(/\s*\(\s*\d+(?:\s*[+×÷−-]\s*\d+)+\s*=\s*-?\d+(?:[.,]\d+)?\s*\)/g, '');
  out = out.replace(/\s*\(\s*(?:الجواب|الحل|النتيجة|الإجابة)\s*:[^)]{1,120}\)/g, '');
  out = out.replace(/\s*[⇒→]\s*(?:lim\b|S\s*=|[a-zA-Z]\s*=\s*[-+]?\d)[^.\n؛]*/g, '');
  return out.replace(/\s{2,}/g, ' ').replace(/\s+([.,؛،؟!:])/g, '$1').trim();
}

function computePublicationGateMeta(
  index: DiagnosticIndex,
  trackId: string,
  includeUnpublished = false
): PublicationGateMeta {
  const ownSkills = index.skillsByTrack.get(trackId) ?? [];
  const blockedByState = { draft: 0, rejected: 0, retired: 0, other: 0 };
  let publishedCount = 0;

  for (const sk of ownSkills) {
    const rawSteps = (sk.linkedExamStepIds.length > 0
      ? sk.linkedExamStepIds
          .map((id) => index.examStepById.get(id))
          .filter((s): s is RealExamDiagnosticStep => Boolean(s))
      : (index.examStepsBySkillId.get(sk.skillId) ?? []));

    const hasPublishedStep = rawSteps.some(
      (st) => isPublishedQAGate(st.qaGate) && index.stepPreflightOk.get(st.stepId) !== false
    );
    const skillApproved =
      isPublishedQAGate(sk.qaGate) &&
      index.skillPreflightOk.get(sk.skillId) !== false &&
      (rawSteps.length === 0 ? isConcreteSolvableItem(sk, rawSteps) : hasPublishedStep);

    if (skillApproved) {
      publishedCount += 1;
    } else {
      const effectiveGate = (
        !isPublishedQAGate(sk.qaGate)
          ? sk.qaGate
          : rawSteps[0]?.qaGate || sk.qaGate || 'draft'
      )
        .trim()
        .toLowerCase();
      if (effectiveGate === 'draft') blockedByState.draft += 1;
      else if (effectiveGate === 'rejected') blockedByState.rejected += 1;
      else if (effectiveGate === 'retired') blockedByState.retired += 1;
      else blockedByState.other += 1;
    }
  }

  const blockedCount = Math.max(0, ownSkills.length - publishedCount);
  let noticeAr: string | null = null;
  if (includeUnpublished && blockedCount > 0) {
    noticeAr = `معاينة الأستاذ مفعّلة: تشمل ${blockedCount} بنداً غير منشور (مسودة: ${blockedByState.draft} · مرفوض: ${blockedByState.rejected}).`;
  } else if (!includeUnpublished && blockedCount > 0) {
    noticeAr = `تم تفعيل بوابة النشر: ${publishedCount} بنداً معتمداً معروضاً للتلميذ وحُجب ${blockedCount} بنداً غير معتمد تلقائياً.`;
  }

  return {
    previewMode: includeUnpublished ? 'educator_preview' : 'student_published_only',
    totalInScope: ownSkills.length,
    publishedCount,
    blockedCount,
    blockedByState,
    noticeAr,
  };
}

function getConcreteSkillsForTrack(
  index: DiagnosticIndex,
  trackId: string,
  includeUnpublished = false
): DiagnosticMasterSkill[] {
  const isEligible = (sk: DiagnosticMasterSkill): boolean => {
    const linked = getLinkedStepsForSkill(index, sk, includeUnpublished);
    if (includeUnpublished) {
      return String(sk.qaGate || 'draft').toLowerCase() !== 'retired';
    }
    if (!isPublishedQAGate(sk.qaGate)) return false;
    if (index.skillPreflightOk.get(sk.skillId) === false) return false;
    // If the skill is exam-backed, it MUST have at least one published, preflight-passing exam step
    const allRawSteps =
      sk.linkedExamStepIds.length > 0
        ? sk.linkedExamStepIds
            .map((id) => index.examStepById.get(id))
            .filter((s): s is RealExamDiagnosticStep => Boolean(s))
        : (index.examStepsBySkillId.get(sk.skillId) ?? []);
    if (allRawSteps.length > 0) {
      return linked.length > 0;
    }
    return isConcreteSolvableItem(sk, linked);
  };

  const own = index.skillsByTrack.get(trackId) ?? [];
  const ownConcrete = own.filter(isEligible);
  if (ownConcrete.length > 0) return ownConcrete;

  // Only tracks explicitly configured as sibling fallbacks (e.g. 1AS-L -> 1AS-ST) borrow published sibling items
  if (!includeUnpublished) {
    const fallbackTrack = CONCRETE_SIBLING_TRACK_FALLBACK[trackId];
    if (fallbackTrack) {
      const sibling = index.skillsByTrack.get(fallbackTrack) ?? [];
      const siblingConcrete = sibling.filter(isEligible);
      if (siblingConcrete.length > 0) return siblingConcrete;
    }
  }
  return ownConcrete;
}

/**
 * Public-safe catalog metadata for the Student Diagnostic Setup screen.
 * Contains ONLY level/track names, unit numbers, publication gate counts, and current academic period.
 */
export function getPublicDiagnosticCatalog() {
  const index = loadPrivateIndex();
  const currentPeriod = getCurrentAcademicPeriod();

  return {
    currentPeriod,
    tracks: index.dataset.tracks.map((t) => {
      const gateMeta = computePublicationGateMeta(index, t.track, false);
      const concreteSkills = getConcreteSkillsForTrack(index, t.track, false);
      const effectivePool = concreteSkills;
      const effectiveUnits = Array.from(new Set(effectivePool.map((s) => s.unit))).sort((a, b) => a - b);
      const termUnits = getUnitsForTerm(t.track, effectiveUnits.length ? effectiveUnits : t.units, currentPeriod.term);
      const termSkillCount = effectivePool.filter((s) => termUnits.includes(s.unit)).length;
      const effectiveTermCount =
        effectivePool.length === 0
          ? 0
          : Math.min(7, Math.max(termSkillCount, Math.min(4, effectivePool.length)));
      return {
        track: t.track,
        grade: t.grade,
        cycle: t.cycle,
        cycleAr: t.cycleAr,
        streamAr: t.streamAr,
        units: effectiveUnits.length ? effectiveUnits : t.units,
        termUnits,
        termCount: effectiveTermCount,
        quickCount: Math.min(8, effectivePool.length),
        fullCount: effectivePool.length,
        concreteCount: concreteSkills.length,
        publicationGate: gateMeta,
      };
    }),
  };
}

function buildDiversePrivateQueue(
  index: DiagnosticIndex,
  trackId: string,
  scope: DiagnosticScopeMode,
  resolvedTerm: AcademicTermCode,
  selectedUnit: number | null,
  preferExamBacked: boolean,
  includeUnpublished = false
): {
  queue: DiagnosticMasterSkill[];
  initialStepOffsetBySkill: Record<string, number>;
  publicationGate: PublicationGateMeta;
} {
  const publicationGate = computePublicationGateMeta(index, trackId, includeUnpublished);
  const all = getConcreteSkillsForTrack(index, trackId, includeUnpublished);
  if (all.length === 0) {
    return { queue: [], initialStepOffsetBySkill: {}, publicationGate };
  }

  const allUnits = Array.from(new Set(all.map((s) => s.unit))).sort((a, b) => a - b);
  const bucketKey = `${trackId}::${scope === 'unit' ? `U${selectedUnit}` : resolvedTerm}${includeUnpublished ? '::edu' : ''}`;
  const { skillExposure, stepExposure, lastFirstSkillId } = getRecentExposureMaps(bucketKey);

  // Determine eligible skill pool
  let eligible: DiagnosticMasterSkill[];
  if (scope === 'unit' && selectedUnit !== null) {
    eligible = all.filter((s) => s.unit === selectedUnit);
    if (eligible.length === 0) eligible = [...all];
  } else if (scope === 'term' && resolvedTerm !== 'all') {
    const termUnits = getUnitsForTerm(trackId, allUnits, resolvedTerm);
    eligible = all.filter((s) => termUnits.includes(s.unit));
    if (eligible.length < Math.min(4, all.length)) {
      const remaining = all.filter((s) => !eligible.some((e) => e.skillId === s.skillId));
      eligible = [...eligible, ...remaining.slice(0, Math.min(4, all.length) - eligible.length)];
    }
  } else {
    eligible = [...all];
  }

  let selectedSkills: DiagnosticMasterSkill[];

  if (scope === 'full' || scope === 'unit') {
    selectedSkills = [...eligible];
  } else {
    const targetCount = Math.min(scope === 'term' ? 7 : 8, eligible.length);
    const byUnit = new Map<number, DiagnosticMasterSkill[]>();
    for (const sk of eligible) {
      const arr = byUnit.get(sk.unit) ?? [];
      arr.push(sk);
      byUnit.set(sk.unit, arr);
    }

    const unitKeys = cryptoShuffle(Array.from(byUnit.keys()));
    const picked: DiagnosticMasterSkill[] = [];
    const pickedIds = new Set<string>();

    let guard = 0;
    while (picked.length < targetCount && guard < 24) {
      let added = false;
      for (const u of unitKeys) {
        if (picked.length >= targetCount) break;
        const remainingInUnit = (byUnit.get(u) ?? []).filter((s) => !pickedIds.has(s.skillId));
        if (remainingInUnit.length === 0) continue;

        const chosen = pickWeightedDistinct(remainingInUnit, (sk) => {
          const exp = skillExposure.get(sk.skillId) ?? 0;
          const examPenalty = preferExamBacked && sk.examStepCount === 0 ? 1.6 : 0;
          const varietyBonus = sk.examStepCount >= 3 ? -0.4 : 0;
          return exp * 2.0 + examPenalty + varietyBonus;
        });

        if (chosen) {
          picked.push(chosen);
          pickedIds.add(chosen.skillId);
          added = true;
        }
      }
      if (!added) break;
      guard += 1;
    }

    selectedSkills = picked;
  }

  const sortedByDepth = [...selectedSkills].sort(
    (a, b) => a.topoDepth - b.topoDepth || a.unit - b.unit || a.order - b.order
  );
  const splitIdx = Math.ceil(sortedByDepth.length / 2);
  const firstBand = cryptoShuffle(sortedByDepth.slice(0, splitIdx));
  const secondBand = cryptoShuffle(sortedByDepth.slice(splitIdx));
  const candidateQueue = [...firstBand, ...secondBand];

  if (candidateQueue.length > 1 && lastFirstSkillId && candidateQueue[0].skillId === lastFirstSkillId) {
    const swapCandidates = candidateQueue
      .map((sk, i) => ({ sk, i }))
      .filter((x) => x.i > 0 && x.sk.skillId !== lastFirstSkillId);
    if (swapCandidates.length > 0) {
      const pick = swapCandidates[crypto.randomInt(0, Math.min(3, swapCandidates.length))];
      const tmp = candidateQueue[0];
      candidateQueue[0] = candidateQueue[pick.i];
      candidateQueue[pick.i] = tmp;
    }
  }

  // Pre-assign a distinct exam exercise offset for every skill while guaranteeing
  // ZERO duplicate exerciseId AND ZERO duplicate normalized statementAr in one sheet/session!
  const initialStepOffsetBySkill: Record<string, number> = {};
  const assignedStepIds: string[] = [];
  const localStepExposure = new Map(stepExposure);
  const usedExerciseIds = new Set<string>();
  const usedStatements = new Set<string>();
  const dedupedQueue: DiagnosticMasterSkill[] = [];
  const usedSkillIds = new Set<string>();

  const tryAssignSkill = (sk: DiagnosticMasterSkill): boolean => {
    if (usedSkillIds.has(sk.skillId)) return false;
    const linkedSteps = getLinkedStepsForSkill(index, sk, includeUnpublished);
    if (linkedSteps.length > 0) {
      // Filter out any step whose exerciseId or normalized statementAr already appeared in this sheet
      const nonCollidingIndices: number[] = [];
      linkedSteps.forEach((st, idx) => {
        const norm = normalizeStatementAr(st.statementAr);
        if (st.exerciseId && usedExerciseIds.has(st.exerciseId)) return;
        if (norm && usedStatements.has(norm)) return;
        nonCollidingIndices.push(idx);
      });
      if (nonCollidingIndices.length === 0) return false;

      const subSteps = nonCollidingIndices.map((idx) => linkedSteps[idx]);
      const localOffset = pickAntiCollisionStepOffset(subSteps, resolvedTerm, localStepExposure);
      const realOffset = nonCollidingIndices[localOffset] ?? nonCollidingIndices[0];
      const chosenStep = linkedSteps[realOffset];

      initialStepOffsetBySkill[sk.skillId] = realOffset;
      usedSkillIds.add(sk.skillId);
      dedupedQueue.push(sk);
      if (chosenStep) {
        assignedStepIds.push(chosenStep.stepId);
        if (chosenStep.exerciseId) usedExerciseIds.add(chosenStep.exerciseId);
        const norm = normalizeStatementAr(chosenStep.statementAr);
        if (norm) usedStatements.add(norm);
        localStepExposure.set(chosenStep.stepId, (localStepExposure.get(chosenStep.stepId) ?? 0) + 10);
      }
      return true;
    }

    // Skill without linked exam steps (e.g., Educator preview of KB draft)
    const exId = sk.phase1InitialDiagnostic.exerciseId;
    const norm = normalizeStatementAr(sk.phase1InitialDiagnostic.statementAr);
    if (exId && usedExerciseIds.has(exId)) return false;
    if (norm && usedStatements.has(norm)) return false;

    initialStepOffsetBySkill[sk.skillId] = 0;
    usedSkillIds.add(sk.skillId);
    dedupedQueue.push(sk);
    if (exId) usedExerciseIds.add(exId);
    if (norm) usedStatements.add(norm);
    return true;
  };

  for (const sk of candidateQueue) {
    tryAssignSkill(sk);
  }

  // If any candidate collided on exerciseId, try backfilling from remaining eligible skills
  if (dedupedQueue.length < candidateQueue.length) {
    const remainingEligible = cryptoShuffle(
      eligible.filter((sk) => !usedSkillIds.has(sk.skillId))
    );
    for (const sk of remainingEligible) {
      if (dedupedQueue.length >= candidateQueue.length) break;
      tryAssignSkill(sk);
    }
  }

  recordRecentAssignment(
    bucketKey,
    dedupedQueue.map((s) => s.skillId),
    assignedStepIds
  );

  return { queue: dedupedQueue, initialStepOffsetBySkill, publicationGate };
}

function normalizeMathResponse(raw: string): string {
  const arabicIndic = '٠١٢٣٤٥٦٧٨٩';
  let out = raw.trim().toLowerCase();
  for (let i = 0; i < 10; i++) {
    out = out.replace(new RegExp(arabicIndic[i], 'g'), String(i));
  }
  return out
    .replace(/[−–—]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/sqrt\s*\(/g, '√(')
    .replace(/[،٫]/g, ',')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactMathToken(raw: string): string {
  return normalizeMathResponse(raw).replace(/\s+/g, '').replace(/[()]/g, '');
}

function checkStudentResponseServer(
  studentInput: string,
  expectedAnswerAr: string,
  acceptedAlternativesAr?: string
): { verdict: 'exact_match' | 'needs_rubric'; matchedCandidate?: string } {
  const normInput = compactMathToken(studentInput);
  if (!normInput) return { verdict: 'needs_rubric' };

  const inputForms = new Set<string>([normInput]);
  const nonEmptyLines = studentInput
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const candidatesFromStudent = [
    studentInput,
    ...(nonEmptyLines.length > 0 ? [nonEmptyLines[nonEmptyLines.length - 1]] : []),
  ];

  for (const rawForm of candidatesFromStudent) {
    const compact = compactMathToken(rawForm);
    if (compact) inputForms.add(compact);
    const eqIn = rawForm.split('=');
    if (eqIn.length >= 2) {
      const rhsIn = compactMathToken(eqIn[eqIn.length - 1]);
      if (rhsIn) inputForms.add(rhsIn);
    }
  }

  if (expectedAnswerAr.includes('تحقق مستقل (0 تلميحات)') || expectedAnswerAr.length > 90) {
    return { verdict: 'needs_rubric' };
  }

  const rawCandidates = [
    expectedAnswerAr,
    ...(acceptedAlternativesAr ? acceptedAlternativesAr.split(/[|؛;]/) : []),
  ]
    .map((s) => s.trim())
    .filter(Boolean);

  const expandedCandidates: string[] = [];
  for (const c of rawCandidates) {
    expandedCandidates.push(c);
    const eqParts = c.split('=');
    if (eqParts.length >= 2) {
      const rhs = eqParts[eqParts.length - 1].trim();
      if (rhs) expandedCandidates.push(rhs);
      const rhsNum = rhs.match(/^-?\d+(?:[.,]\d+)?(?:\s*\/\s*-?\d+(?:[.,]\d+)?)?/);
      if (rhsNum) expandedCandidates.push(rhsNum[0]);
    }
    const strippedUnits = c
      .replace(
        /\s*(cm²|cm³|cm|dm|mm|km|m²|m³|m|kg|g|l|cl|ml|da|°|%|أرنباً|أرنب|دج|دينار|تلميذ|تلاميذ|نقطة|سم)$/i,
        ''
      )
      .trim();
    if (strippedUnits && strippedUnits !== c) {
      expandedCandidates.push(strippedUnits);
    }
  }

  for (const cand of expandedCandidates) {
    const normCand = compactMathToken(cand);
    if (normCand && inputForms.has(normCand)) {
      return { verdict: 'exact_match', matchedCandidate: cand };
    }
  }

  return { verdict: 'needs_rubric' };
}

function defaultRuntime(initialAltStepOffset = 0): ActiveItemRuntime {
  return {
    phase: 'phase1',
    altStepOffset: initialAltStepOffset,
    useIsolatedGivens: false,
    revealedHints: 0,
    phase1Answer: '',
    probeAnswer: '',
    backtrackAnswer: '',
    transferAnswer: '',
    feedback: null,
    contractSummary: null,
  };
}

const ISOLATED_GIVENS_HAS_VERB_RE =
  /(?:احسب|اختزل|أوجد|عيّن|بيّن|برهن|استنتج|اكتب|حلّ|انشر|بسّط|نطّق|أثبت|قارن|حدّد)/;

function focusPromptOnTargetSubQuestion(step: RealExamDiagnosticStep): string {
  const stmt = (step.statementAr || '').trim();
  const subQ = (step.subQuestion || '').trim();
  const m = subQ.match(/^(?:سؤال\s*|السؤال\s*)?([1-9])$/);
  if (!m) return stmt;

  const targetNum = Number(m[1]);
  // If the expected answer already spans multiple parts, keep the full statement
  if (/1\).*2\)|\s\|\s/.test(step.expectedAnswerAr || '')) return stmt;

  const re = /(?:^|\s)([1-9])\)\s*/g;
  const matches: Array<{ num: number; start: number; contentStart: number }> = [];
  let hit: RegExpExecArray | null;
  while ((hit = re.exec(stmt)) !== null) {
    matches.push({
      num: Number(hit[1]),
      start: hit.index,
      contentStart: hit.index + hit[0].length,
    });
  }
  if (matches.length < 2) return stmt;

  const targetIdx = matches.findIndex((x) => x.num === targetNum);
  if (targetIdx === -1) return stmt;

  const intro = stmt.slice(0, matches[0].start).trim();
  const partEnd = targetIdx + 1 < matches.length ? matches[targetIdx + 1].start : stmt.length;
  const partText = stmt.slice(matches[targetIdx].contentStart, partEnd).trim();
  if (partText.length < 12) return stmt;

  const iso = (step.isolatedEntryGivensAr || '').trim();
  // Never isolate a dependent "deduce/hence" step if no isolated givens exist
  if (targetNum > 1 && !iso && /^(?:استنتج|ثم\s+استنتج|ومن\s+ثَم|ومنه)/.test(partText)) {
    return stmt;
  }

  const pieces: string[] = [];
  if (intro) {
    // Only keep shared intro if it doesn't solely define unused algebraic variables
    const definedVars = Array.from(intro.matchAll(/\b([A-Z])\s*=/g)).map((v) => v[1]);
    const isUnusedVarIntro =
      definedVars.length > 0 &&
      /^ليكن|^إليك|^لتكن/.test(intro) &&
      !definedVars.some((v) => new RegExp(`\\b${v}\\b`).test(partText));
    if (!isUnusedVarIntro) {
      pieces.push(intro);
    }
  }
  if (targetNum > 1 && step.cascadeRisk && iso) {
    if (ISOLATED_GIVENS_HAS_VERB_RE.test(iso)) {
      pieces.push(iso);
      return pieces.join(' ');
    }
    pieces.push(`(${iso.replace(/\.$/, '')}).`);
  }
  pieces.push(partText);
  return pieces.join(' ');
}

function getActiveItemContext(index: DiagnosticIndex, session: ServerDiagnosticSession) {
  const skillId = session.queueSkillIds[session.currentIndex];
  if (!skillId) return null;
  const skill = index.skillById.get(skillId);
  if (!skill) return null;

  const linkedSteps = getLinkedStepsForSkill(index, skill, session.includeUnpublished === true);
  const activeStep =
    linkedSteps.length > 0 ? linkedSteps[session.runtime.altStepOffset % linkedSteps.length] : null;

  const prompt = activeStep
    ? {
        stepId: activeStep.stepId,
        qaGate: resolveEffectiveQAGate(skill.qaGate, activeStep.qaGate),
        sourceLabelAr: activeStep.sourceAr,
        points: activeStep.points,
        titleAr: activeStep.titleAr,
        statementAr: focusPromptOnTargetSubQuestion(activeStep),
        hasFigure: activeStep.hasFigure,
        actionVerbAr: activeStep.actionVerbAr,
        cascadeRisk: activeStep.cascadeRisk,
        isolatedEntryGivensAr: activeStep.isolatedEntryGivensAr,
        expectedAnswerAr: activeStep.expectedAnswerAr,
        acceptedAlternativesAr: activeStep.acceptedAlternativesAr,
        triggerClueAr: activeStep.triggerClueAr,
        probePromptAr:
          activeStep.discriminatingProbe?.promptAr || skill.phase2DiscriminatingProbe.promptAr,
        probeExpectedAr:
          activeStep.discriminatingProbe?.answerAr || skill.phase2DiscriminatingProbe.expectedAnswerAr,
        commonTrapAr: activeStep.commonTrapAr || skill.phase2DiscriminatingProbe.commonTrapAr,
        hints:
          activeStep.hints && activeStep.hints.length > 0
            ? activeStep.hints
            : skill.phase3RemediationAndTransfer.hints,
        transferPromptAr:
          activeStep.transferVariantAr ||
          skill.phase3RemediationAndTransfer.independentTransferTask.promptAr,
      }
    : {
        stepId: null,
        qaGate: skill.qaGate || 'draft',
        sourceLabelAr: skill.phase1InitialDiagnostic.sourceLabelAr,
        points: skill.phase1InitialDiagnostic.points,
        titleAr: skill.phase1InitialDiagnostic.titleAr || skill.skillNameAr,
        statementAr: skill.phase1InitialDiagnostic.statementAr,
        hasFigure: false,
        actionVerbAr: '',
        cascadeRisk: skill.phase1InitialDiagnostic.cascadeRisk,
        isolatedEntryGivensAr: skill.phase1InitialDiagnostic.isolatedEntryGivensAr,
        expectedAnswerAr: skill.phase1InitialDiagnostic.expectedAnswerAr,
        acceptedAlternativesAr: skill.phase1InitialDiagnostic.acceptedAlternativesAr,
        triggerClueAr: skill.phase1InitialDiagnostic.triggerClueAr,
        probePromptAr: skill.phase2DiscriminatingProbe.promptAr,
        probeExpectedAr: skill.phase2DiscriminatingProbe.expectedAnswerAr,
        commonTrapAr: skill.phase2DiscriminatingProbe.commonTrapAr,
        hints: skill.phase3RemediationAndTransfer.hints,
        transferPromptAr: skill.phase3RemediationAndTransfer.independentTransferTask.promptAr,
      };

  const backtrackRoutes = index.backtracksByTargetSkill.get(skill.skillId) ?? [];
  const primaryBacktrack = backtrackRoutes[0] ?? null;
  const backtrackSkill = primaryBacktrack
    ? index.skillById.get(primaryBacktrack.sourcePrereqSkillId) ?? null
    : null;

  const linkedMisconceptions = index.misconceptionsBySkillId.get(skill.skillId) ?? [];
  const primaryMisconception =
    (skill.phase2DiscriminatingProbe.misconceptionId
      ? index.misconceptionById.get(skill.phase2DiscriminatingProbe.misconceptionId)
      : null) ??
    linkedMisconceptions[0] ??
    null;

  return {
    skill,
    linkedSteps,
    activeStep,
    prompt,
    primaryBacktrack,
    backtrackSkill,
    primaryMisconception,
  };
}

function recordOutcome(
  session: ServerDiagnosticSession,
  skillId: string,
  stepId: string | null,
  patch: Partial<InternalOutcome>
): void {
  const prev = session.outcomes[skillId];
  session.outcomes[skillId] = {
    skillId,
    state: patch.state ?? prev?.state ?? 'untested',
    hintsUsed: patch.hintsUsed ?? prev?.hintsUsed ?? session.runtime.revealedHints,
    phase1Answer: patch.phase1Answer ?? prev?.phase1Answer ?? session.runtime.phase1Answer,
    probeAnswer: patch.probeAnswer ?? prev?.probeAnswer ?? session.runtime.probeAnswer,
    probePassed: patch.probePassed !== undefined ? patch.probePassed : (prev?.probePassed ?? null),
    backtrackCheckedSkillId:
      patch.backtrackCheckedSkillId !== undefined
        ? patch.backtrackCheckedSkillId
        : (prev?.backtrackCheckedSkillId ?? null),
    backtrackPassed:
      patch.backtrackPassed !== undefined ? patch.backtrackPassed : (prev?.backtrackPassed ?? null),
    backtrackRationaleAr:
      patch.backtrackRationaleAr !== undefined
        ? patch.backtrackRationaleAr
        : (prev?.backtrackRationaleAr ?? null),
    confirmedMisconceptionId:
      patch.confirmedMisconceptionId !== undefined
        ? patch.confirmedMisconceptionId
        : (prev?.confirmedMisconceptionId ?? null),
    transferPassed:
      patch.transferPassed !== undefined ? patch.transferPassed : (prev?.transferPassed ?? null),
    usedStepId: patch.usedStepId !== undefined ? patch.usedStepId : (prev?.usedStepId ?? stepId),
    usedIsolatedGivens:
      patch.usedIsolatedGivens !== undefined
        ? patch.usedIsolatedGivens
        : (prev?.usedIsolatedGivens ?? session.runtime.useIsolatedGivens),
    updatedAt: Date.now(),
  };
}

function buildRemediationLoopPlan(
  skill: DiagnosticMasterSkill,
  activeStep: RealExamDiagnosticStep | null
): RemediationLoopPlan {
  const hints =
    activeStep && activeStep.hints && activeStep.hints.length > 0
      ? activeStep.hints
      : skill.phase3RemediationAndTransfer.hints;
  const structuredWorked = skill.phase3RemediationAndTransfer.workedExample;
  const parallelHint = hints.find((h) => h.role === 'parallel_model')?.textAr;
  const clue = activeStep?.triggerClueAr || skill.phase1InitialDiagnostic.triggerClueAr;
  const workedExampleAr =
    structuredWorked?.promptAr
      ? `${structuredWorked.titleAr}: ${structuredWorked.promptAr}${structuredWorked.onpsReferenceAr ? ` (${structuredWorked.onpsReferenceAr})` : ''}`
      : parallelHint && clue
        ? `${clue} — ${parallelHint}`
        : parallelHint || clue || `مثال محلول موجه حول: ${skill.skillNameAr}.`;

  const guidedPracticeHints = hints.slice(0, 4).map((h, i) => {
    const label = HINT_ROLE_LABELS_AR[h.role] || `تلميح ${i + 1}`;
    return `${label}: ${h.textAr}`;
  });

  const independentTransferTaskAr = sanitizeStudentPrompt(
    activeStep?.transferVariantAr ||
      skill.phase3RemediationAndTransfer.independentTransferTask.promptAr
  );

  const delayedRetentionCheckAr =
    skill.phase3RemediationAndTransfer.delayedRetentionCheck?.promptAr ||
    `فحص احتفاظ مؤجّل (بعد 5–7 أيام، 0 تلميحات): إعادة تطبيق مهمة مكافئة في «${skill.skillNameAr}» للتأكد من ثبات الإتقان المستقل.`;

  const onpsReferenceAr =
    structuredWorked?.onpsReferenceAr || skill.onpsReferenceAr || undefined;

  return {
    workedExampleAr,
    guidedPracticeHints,
    independentTransferTaskAr,
    delayedRetentionCheckAr,
    ...(onpsReferenceAr ? { onpsReferenceAr } : {}),
  };
}

function buildSanitizedReport(index: DiagnosticIndex, session: ServerDiagnosticSession) {
  let demonstrated = 0;
  let assisted = 0;
  let misconception = 0;
  let insufficientEvidence = 0;
  let prereqGap = 0;
  let tested = 0;

  for (const sid of session.queueSkillIds) {
    const out = session.outcomes[sid];
    if (!out || out.state === 'untested') continue;
    tested += 1;
    if (out.state === 'demonstrated') demonstrated += 1;
    else if (out.state === 'assisted_practice') assisted += 1;
    else if (out.state === 'misconception_confirmed') misconception += 1;
    else if (out.state === 'insufficient_evidence') insufficientEvidence += 1;
    else if (out.state === 'prereq_gap') prereqGap += 1;
  }

  const weights = index.dataset.diagnosticRules.urgencyWeights;
  const remediationRaw: Array<{
    topoDepth: number;
    urgency: number;
    unit: number;
    order: number;
    titleAr: string;
    domainAr: string;
    statusCode: DiagnosticStateCode;
    statusLabelAr: string;
    statusTone: string;
    epistemicCategory: EpistemicCategory;
    epistemicLabelAr: string;
    noteAr: string;
    prereqNeededAr: string | null;
    alternativeTipAr: string | null;
    remediationLoop: RemediationLoopPlan;
  }> = [];

  for (const out of Object.values(session.outcomes)) {
    if (out.state === 'demonstrated' || out.state === 'untested') continue;
    const skill = index.skillById.get(out.skillId);
    if (!skill) continue;

    const usedStep = out.usedStepId ? index.examStepById.get(out.usedStepId) ?? null : null;
    const misc = out.confirmedMisconceptionId
      ? index.misconceptionById.get(out.confirmedMisconceptionId) ?? null
      : (index.misconceptionsBySkillId.get(skill.skillId)?.[0] ?? null);
    const backtrack = (index.backtracksByTargetSkill.get(skill.skillId) ?? [])[0] ?? null;
    const meta = STATE_META[out.state];

    remediationRaw.push({
      topoDepth: skill.topoDepth,
      urgency: weights[out.state] ?? 5,
      unit: skill.unit,
      order: skill.order,
      titleAr: skill.skillNameAr,
      domainAr: skill.domainAr,
      statusCode: out.state,
      statusLabelAr: meta.labelAr,
      statusTone: meta.tone,
      epistemicCategory: meta.epistemicCategory,
      epistemicLabelAr: meta.epistemicLabelAr,
      noteAr:
        out.state === 'prereq_gap'
          ? (out.backtrackRationaleAr || backtrack?.rationaleAr || 'فجوة مشتبه بها في القاعدة القبلية: راجع المتطلب السابق أولاً ثم أعد التطبيق.')
          : out.state === 'insufficient_evidence'
            ? 'دليل غير كافٍ — يتطلّب مسباراً فارقاً (دقيقة واحدة دون تلميحات) قبل تأكيد التصور الخاطئ أو الفجوة.'
            : misc?.analysisAndCounterexampleAr ||
              (out.state === 'assisted_practice'
                ? 'أداء مرصود بمساعدة (≠ إتقان): أعد حل مهمة انتقال مستقلة بدون تلميحات ثم فحص احتفاظ بعد 5–7 أيام.'
                : 'راجع القاعدة الأساسية وأعد تطبيقاً مشابهاً بمفردك.'),
      prereqNeededAr:
        out.state === 'prereq_gap' && backtrack
          ? `${backtrack.sourcePrereqNameAr} (${backtrack.sourceTrack})`
          : null,
      alternativeTipAr: misc?.alternativeExplanationsAr || null,
      remediationLoop: buildRemediationLoopPlan(skill, usedStep),
    });
  }

  remediationRaw.sort(
    (a, b) =>
      a.topoDepth - b.topoDepth ||
      a.urgency - b.urgency ||
      a.unit - b.unit ||
      a.order - b.order
  );

  // Strip topoDepth / urgency / internal order before sending to client!
  const remediationPlan = remediationRaw.map((item, idx) => ({
    stepNumber: idx + 1,
    titleAr: item.titleAr,
    unit: item.unit,
    domainAr: item.domainAr,
    statusCode: item.statusCode,
    statusLabelAr: item.statusLabelAr,
    statusTone: item.statusTone,
    epistemicCategory: item.epistemicCategory,
    epistemicLabelAr: item.epistemicLabelAr,
    noteAr: item.noteAr,
    prereqNeededAr: item.prereqNeededAr,
    alternativeTipAr: item.alternativeTipAr,
    remediationLoop: item.remediationLoop,
  }));

  const allItems = session.queueSkillIds.map((sid, idx) => {
    const sk = index.skillById.get(sid);
    const out = session.outcomes[sid];
    const st: DiagnosticStateCode = out?.state ?? 'untested';
    const meta = STATE_META[st];
    return {
      index: idx + 1,
      skillId: sid,
      titleAr: sk?.skillNameAr || `تمرين ${idx + 1}`,
      unit: sk?.unit ?? 1,
      domainAr: sk?.domainAr || '',
      statusCode: st,
      statusLabelAr: meta.labelAr,
      statusShortAr: meta.shortAr,
      statusTone: meta.tone,
      epistemicCategory: meta.epistemicCategory,
      epistemicLabelAr: meta.epistemicLabelAr,
      hintsUsed: out?.hintsUsed ?? 0,
      elapsedMs: out?.elapsedMs ?? null,
      timingSignal: out?.timingSignal,
      timingNoteAr: out?.timingNoteAr ?? null,
    };
  });

  const timingSummary = summarizeSessionTiming(allItems);
  const endMs = session.completedAt ?? Date.now();
  const durationMinutes = Math.max(1, Math.round((endMs - session.startedAt) / 60000));

  return {
    studentName: session.studentName,
    completedAt: session.completedAt,
    durationMinutes,
    timingSummary,
    summary: {
      total: session.queueSkillIds.length,
      tested,
      untested: Math.max(0, session.queueSkillIds.length - tested),
      demonstrated,
      assisted,
      misconception,
      insufficientEvidence,
      prereqGap,
    },
    epistemicLegendAr: {
      observedPerformance: 'الأداء المرصود: ما أظهره التلميذ فعلياً في الورقة أو المحاولة (مع أو بدون مساعدة).',
      estimatedMastery: 'الإتقان المقدّر: أداء مستقل (0 تلميحات) يُثبَّت لاحقاً بفحص احتفاظ بعد 5–7 أيام.',
      suspectedGap: 'الفجوة المشتبه بها: نقص محتمل في متطلب قبلي يتم التثبّت منه عبر التراجع القاعدي.',
      misconceptionHypothesis: 'فرضية التصوّر الخاطئ: خطأ متكرر مؤيّد بالمسبار الفارق ويُعالج بالمثال المضاد.',
      insufficientEvidence: 'دليل غير كافٍ — يتطلّب مسباراً: خطأ واحد لا يكفي لإصدار حكم؛ يلزم مسبار فارق من دقيقة واحدة.',
    },
    scientificNeutralityAr: SCIENTIFIC_NEUTRALITY_AR,
    remediationPlan,
    allItems,
  };
}

/**
 * Serializes ONLY the minimum progressive-disclosure view for the current active step.
 * ZERO future questions, ZERO unrevealed answers, ZERO unrevealed hints, ZERO internal IDs or DAG!
 */
export function serializeStudentSessionView(session: ServerDiagnosticSession) {
  const index = loadPrivateIndex();
  const trackMeta = index.trackById.get(session.track);

  const progressPips = session.queueSkillIds.map((sid, idx) => {
    const out = session.outcomes[sid];
    const st: DiagnosticStateCode = out?.state ?? 'untested';
    return {
      index: idx,
      status: st,
      tone: STATE_META[st].tone,
      isCurrent: idx === session.currentIndex && !session.completedAt,
    };
  });

  const publicationGate =
    session.publicationGate ??
    computePublicationGateMeta(index, session.track, session.includeUnpublished === true);

  if (session.completedAt) {
    return {
      sessionToken: session.token,
      variantCode: session.variantCode,
      termLabelAr: session.termLabelAr,
      screen: 'report' as const,
      studentName: session.studentName,
      track: session.track,
      trackLabelAr: formatTrackLabelAr(trackMeta, session.track),
      totalQuestions: session.queueSkillIds.length,
      currentIndex: session.currentIndex,
      progressPips,
      publicationGate,
      currentItem: null,
      report: buildSanitizedReport(index, session),
    };
  }

  const ctx = getActiveItemContext(index, session);
  if (!ctx) {
    session.completedAt = Date.now();
    return serializeStudentSessionView(session);
  }

  const { skill, linkedSteps, prompt, primaryBacktrack, backtrackSkill, primaryMisconception } = ctx;
  const rt = session.runtime;
  const phase = rt.phase;
  const outcome = session.outcomes[skill.skillId];

  // Progressive disclosure gates:
  const showPhase1Solution = phase === 'phase1_rubric' || phase === 'resolved';
  const showProbePrompt =
    phase === 'phase2_probe' || phase === 'phase2_rubric';
  const showProbeSolution = phase === 'phase2_rubric';
  const showBacktrackPrompt =
    (phase === 'backtrack' || phase === 'backtrack_rubric') && Boolean(primaryBacktrack && backtrackSkill);
  const showBacktrackSolution = phase === 'backtrack_rubric' && Boolean(backtrackSkill);
  const showRemediation = phase === 'phase3_remediation';
  const showTransfer = phase === 'phase3_transfer';

  const revealedHintItems = showRemediation
    ? prompt.hints.slice(0, rt.revealedHints).map((h, i) => ({
        level: h.level ?? i + 1,
        roleLabelAr: HINT_ROLE_LABELS_AR[h.role] || `تلميح ${i + 1}`,
        textAr: h.textAr,
      }))
    : [];

  return {
    sessionToken: session.token,
    variantCode: session.variantCode,
    termLabelAr: session.termLabelAr,
    screen: 'running' as const,
    studentName: session.studentName,
    track: session.track,
    trackLabelAr: formatTrackLabelAr(trackMeta, session.track),
    totalQuestions: session.queueSkillIds.length,
    currentIndex: session.currentIndex,
    progressPips,
    publicationGate,
    currentItem: {
      questionNumber: session.currentIndex + 1,
      lessonTitleAr: skill.skillNameAr,
      unit: skill.unit,
      domainAr: skill.domainAr,
      phase,
      sourceLabelAr: prompt.sourceLabelAr,
      primaryDiagnosticSource: skill.primaryDiagnosticSource,
      isKbDraftStub: !isConcreteSolvableItem(skill, linkedSteps),
      qaGate: session.includeUnpublished ? prompt.qaGate : undefined,
      qaBadgeAr: session.includeUnpublished ? getQAGateBadgeAr(prompt.qaGate) : undefined,
      points: prompt.points,
      titleAr: prompt.titleAr,
      statementAr: sanitizeStudentPrompt(
        rt.useIsolatedGivens && prompt.isolatedEntryGivensAr
          ? prompt.isolatedEntryGivensAr
          : prompt.statementAr
      ),
      figureStatementAr: sanitizeStudentPrompt(prompt.statementAr),
      hasFigure: prompt.hasFigure,
      actionVerbAr: prompt.actionVerbAr,
      cascadeRisk:
        prompt.cascadeRisk &&
        Boolean(prompt.isolatedEntryGivensAr) &&
        /(?:^|\s)2\)/.test(prompt.statementAr),
      useIsolatedGivens: rt.useIsolatedGivens,
      altCount: linkedSteps.length,
      altIndex: linkedSteps.length > 0 ? (rt.altStepOffset % linkedSteps.length) + 1 : 1,
      feedback: rt.feedback,

      // Client-safe Response Contract (zero answer keys / zero misconception IDs)
      responseContract: (() => {
        const matched = findResponseContractByStepId(prompt.stepId);
        return matched ? toClientSafeResponseContract(matched) : null;
      })(),
      contractSummary: rt.contractSummary ?? null,

      // ONLY sent after Phase 1 submission (or when resolved)
      modelSolution: showPhase1Solution
        ? {
            expectedAnswerAr: prompt.expectedAnswerAr,
            acceptedAlternativesAr: prompt.acceptedAlternativesAr || '',
            triggerClueAr: prompt.triggerClueAr || '',
          }
        : null,

      // ONLY sent during Phase 2 probe
      probe: showProbePrompt
        ? {
            promptAr: sanitizeStudentPrompt(prompt.probePromptAr),
            durationMin: skill.phase2DiscriminatingProbe.durationMin || 1,
            expectedAnswerAr: showProbeSolution ? prompt.probeExpectedAr : null,
          }
        : null,

      // ONLY sent during prerequisite check (zero DAG IDs!)
      backtrack: showBacktrackPrompt && primaryBacktrack && backtrackSkill
        ? {
            prereqTitleAr: primaryBacktrack.sourcePrereqNameAr,
            prereqTrack: primaryBacktrack.sourceTrack,
            rationaleAr: primaryBacktrack.rationaleAr,
            promptAr: sanitizeStudentPrompt(
              backtrackSkill.phase2DiscriminatingProbe.promptAr ||
                backtrackSkill.phase1InitialDiagnostic.statementAr
            ),
            expectedAnswerAr: showBacktrackSolution
              ? backtrackSkill.phase2DiscriminatingProbe.expectedAnswerAr ||
                backtrackSkill.phase1InitialDiagnostic.expectedAnswerAr
              : null,
          }
        : null,

      // ONLY sent during remediation, with hints disclosed strictly 1-by-1
      remediation: showRemediation
        ? {
            commonTrapAr: prompt.commonTrapAr || '',
            misconceptionAnalysisAr: primaryMisconception?.analysisAndCounterexampleAr || '',
            alternativeExplanationsAr: primaryMisconception?.alternativeExplanationsAr || '',
            hintsRevealed: revealedHintItems,
            revealedCount: rt.revealedHints,
            totalHints: prompt.hints.length,
            hasMoreHints: rt.revealedHints < prompt.hints.length,
          }
        : null,

      // ONLY sent during transfer verification
      transfer: showTransfer
        ? {
            promptAr: sanitizeStudentPrompt(prompt.transferPromptAr),
            hintsUsedSoFar: rt.revealedHints,
          }
        : null,

      // Resolved badge
      resolved:
        phase === 'resolved' && outcome
          ? {
              state: outcome.state,
              labelAr: STATE_META[outcome.state].labelAr,
              tone: STATE_META[outcome.state].tone,
            }
          : null,
    },
    report: null,
  };
}

// ============================================================================
// Stateless AES-256-GCM Sealed Session Store (Serverless + Warm-Cache Safe)
// ============================================================================
const SESSIONS = new Map<string, ServerDiagnosticSession>();
const SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const MAX_SESSIONS = 2000;
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

function getSessionCipherKey(): Buffer {
  const material =
    process.env.SESSION_SECRET?.trim() ||
    process.env.EDUCATOR_PASSCODE?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim() ||
    '';
  if (!material) return EPHEMERAL_FALLBACK_KEY;
  return crypto.createHash('sha256').update(`qed-diag-session-v2::${material}`).digest();
}

function sealSessionState(session: ServerDiagnosticSession): string {
  // Strip verbose free-text fields from sealed token to keep header payload compact
  const compactOutcomes: Record<string, InternalOutcome> = {};
  for (const [k, o] of Object.entries(session.outcomes)) {
    compactOutcomes[k] = {
      ...o,
      phase1Answer: o.phase1Answer.slice(0, 120),
      probeAnswer: o.probeAnswer.slice(0, 80),
      backtrackRationaleAr: o.backtrackRationaleAr ? o.backtrackRationaleAr.slice(0, 160) : null,
    };
  }
  const payloadObj: Omit<ServerDiagnosticSession, 'token'> = {
    variantCode: session.variantCode,
    studentName: session.studentName,
    track: session.track,
    scope: session.scope,
    resolvedTerm: session.resolvedTerm,
    termLabelAr: session.termLabelAr,
    selectedUnit: session.selectedUnit,
    preferExamBacked: session.preferExamBacked,
    queueSkillIds: session.queueSkillIds,
    initialStepOffsetBySkill: session.initialStepOffsetBySkill,
    currentIndex: session.currentIndex,
    runtime: {
      ...session.runtime,
      phase1Answer: session.runtime.phase1Answer.slice(0, 120),
      probeAnswer: session.runtime.probeAnswer.slice(0, 80),
      backtrackAnswer: session.runtime.backtrackAnswer.slice(0, 80),
      transferAnswer: session.runtime.transferAnswer.slice(0, 80),
      contractSummary: session.runtime.contractSummary
        ? {
            ...session.runtime.contractSummary,
            diagnosticSummaryAr: session.runtime.contractSummary.diagnosticSummaryAr.slice(0, 220),
            misconceptionLabelsAr: session.runtime.contractSummary.misconceptionLabelsAr
              .slice(0, 3)
              .map((s) => s.slice(0, 80)),
          }
        : null,
    },
    outcomes: compactOutcomes,
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    lastTouchedAt: session.lastTouchedAt,
  };

  const compressed = zlib.deflateRawSync(Buffer.from(JSON.stringify(payloadObj), 'utf8'));
  const key = getSessionCipherKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v2.${Buffer.concat([iv, authTag, encrypted]).toString('base64url')}`;
}

function unsealSessionState(token: string): ServerDiagnosticSession | null {
  if (!token || !token.startsWith('v2.') || token.length > 16000) return null;
  try {
    const raw = Buffer.from(token.slice(3), 'base64url');
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const authTag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);

    const key = getSessionCipherKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const compressed = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const json = zlib.inflateRawSync(compressed).toString('utf8');
    const parsed = JSON.parse(json) as Omit<ServerDiagnosticSession, 'token'>;

    if (!parsed || typeof parsed.track !== 'string' || !Array.isArray(parsed.queueSkillIds)) {
      return null;
    }
    if (Date.now() - (parsed.lastTouchedAt || 0) > SESSION_TTL_MS) {
      return null;
    }
    return { ...parsed, token };
  } catch {
    return null;
  }
}

function pruneSessions(): void {
  const now = Date.now();
  for (const [token, sess] of SESSIONS.entries()) {
    if (now - sess.lastTouchedAt > SESSION_TTL_MS) {
      SESSIONS.delete(token);
    }
  }
  if (SESSIONS.size > MAX_SESSIONS) {
    const oldest = Array.from(SESSIONS.values()).sort((a, b) => a.lastTouchedAt - b.lastTouchedAt);
    const toRemove = oldest.slice(0, SESSIONS.size - MAX_SESSIONS + 50);
    for (const s of toRemove) SESSIONS.delete(s.token);
  }
}

function resolveSession(token: string): ServerDiagnosticSession | null {
  pruneSessions();
  const cached = SESSIONS.get(token);
  if (cached) return cached;
  return unsealSessionState(token);
}

function persistAndSerializeSession(session: ServerDiagnosticSession) {
  const prevToken = session.token;
  if (prevToken) SESSIONS.delete(prevToken);
  session.lastTouchedAt = Date.now();
  const sealedToken = sealSessionState(session);
  session.token = sealedToken;
  SESSIONS.set(sealedToken, session);
  return serializeStudentSessionView(session);
}

export function createDiagnosticSession(params: {
  studentName?: string;
  track: string;
  scope?: DiagnosticScopeMode;
  term?: RequestedTermCode;
  selectedUnit?: number | null;
  preferExamBacked?: boolean;
  includeKbDrafts?: boolean;
  includeUnpublished?: boolean;
}) {
  pruneSessions();
  const index = loadPrivateIndex();
  const trackMeta = index.trackById.get(params.track);
  if (!trackMeta) {
    throw new Error('المستوى الدراسي المطلوب غير متوفر.');
  }

  const scope: DiagnosticScopeMode =
    params.scope === 'unit' || params.scope === 'full' || params.scope === 'quick'
      ? params.scope
      : 'term';

  const autoPeriod = getCurrentAcademicPeriod();
  const resolvedTerm: AcademicTermCode =
    scope === 'full' || scope === 'quick'
      ? 'all'
      : params.term === 'T1' || params.term === 'T2' || params.term === 'T3' || params.term === 'all'
        ? params.term
        : autoPeriod.term;

  const includeUnpublished =
    params.includeUnpublished === true || params.includeKbDrafts === true;
  const availablePool = getConcreteSkillsForTrack(index, trackMeta.track, includeUnpublished);
  const availableUnits = Array.from(new Set(availablePool.map((s) => s.unit))).sort((a, b) => a - b);
  const unitSource = availableUnits.length > 0 ? availableUnits : trackMeta.units;

  const selectedUnit =
    scope === 'unit' && typeof params.selectedUnit === 'number' && unitSource.includes(params.selectedUnit)
      ? params.selectedUnit
      : unitSource[0] ?? null;
  const preferExamBacked = params.preferExamBacked !== false;

  const { queue, initialStepOffsetBySkill, publicationGate } = buildDiversePrivateQueue(
    index,
    trackMeta.track,
    scope,
    resolvedTerm,
    selectedUnit,
    preferExamBacked,
    includeUnpublished
  );
  if (queue.length === 0) {
    const blockedDetail =
      publicationGate.blockedCount > 0
        ? ` (تم حجب ${publicationGate.blockedCount} بنداً بواسطة بوابة النشر: مسودة ${publicationGate.blockedByState.draft}، مرفوض ${publicationGate.blockedByState.rejected}، مؤرشف ${publicationGate.blockedByState.retired})`
        : '';
    throw new Error(`لا توجد بنود معتمدة ومنشورة للتلميذ في هذا الاختيار${blockedDetail}.`);
  }

  const termLabelAr =
    scope === 'unit' && selectedUnit !== null
      ? `المقطع ${selectedUnit}`
      : scope === 'full'
        ? 'كل السنة'
        : scope === 'quick'
          ? 'مراجعة عامة'
          : params.term && params.term !== 'auto'
            ? getTermLabelAr(resolvedTerm)
            : autoPeriod.shortLabelAr;

  const firstSkillId = queue[0].skillId;
  const now = Date.now();
  const session: ServerDiagnosticSession = {
    token: '',
    variantCode: generateVariantCode(),
    studentName: (params.studentName || '').trim().slice(0, 80) || 'تلميذ',
    track: trackMeta.track,
    scope,
    resolvedTerm,
    termLabelAr,
    selectedUnit,
    preferExamBacked,
    includeUnpublished,
    publicationGate,
    queueSkillIds: queue.map((s) => s.skillId),
    initialStepOffsetBySkill,
    currentIndex: 0,
    runtime: defaultRuntime(initialStepOffsetBySkill[firstSkillId] ?? 0),
    outcomes: {},
    startedAt: now,
    completedAt: null,
    lastTouchedAt: now,
  };

  return persistAndSerializeSession(session);
}

export function getDiagnosticSessionView(token: string) {
  const session = resolveSession(token);
  if (!session) return null;
  return persistAndSerializeSession(session);
}

export type DiagnosticActionPayload =
  | { action: 'switch_alt' }
  | { action: 'toggle_isolated' }
  | {
      action: 'submit_phase1';
      answer?: string;
      hasDrawing?: boolean;
      elapsedMs?: number;
      contractFields?: Record<string, FieldResponseValue>;
    }
  | { action: 'rubric_phase1'; passed: boolean }
  | { action: 'submit_probe'; answer?: string; elapsedMs?: number }
  | { action: 'rubric_probe'; passed: boolean }
  | { action: 'submit_backtrack'; answer?: string; elapsedMs?: number }
  | { action: 'rubric_backtrack'; passed: boolean }
  | { action: 'reveal_hint' }
  | { action: 'skip_to_transfer' }
  | { action: 'resolve_transfer'; passed: boolean; answer?: string }
  | { action: 'skip_item' }
  | { action: 'next_item' }
  | { action: 'finish_early' };

export function applyDiagnosticSessionAction(token: string, payload: DiagnosticActionPayload) {
  const session = resolveSession(token);
  if (!session) return null;
  session.lastTouchedAt = Date.now();

  if (session.completedAt) {
    return persistAndSerializeSession(session);
  }

  const index = loadPrivateIndex();
  const ctx = getActiveItemContext(index, session);
  if (!ctx) {
    session.completedAt = Date.now();
    return persistAndSerializeSession(session);
  }

  const { skill, linkedSteps, prompt, primaryBacktrack, backtrackSkill, primaryMisconception } = ctx;
  const rt = session.runtime;

  const advanceToNext = () => {
    if (session.currentIndex + 1 < session.queueSkillIds.length) {
      session.currentIndex += 1;
      const nextSkillId = session.queueSkillIds[session.currentIndex];
      session.runtime = defaultRuntime(session.initialStepOffsetBySkill[nextSkillId] ?? 0);
    } else {
      session.completedAt = Date.now();
    }
  };

  switch (payload.action) {
    case 'switch_alt': {
      // Only allow switching exercises BEFORE seeing any answer
      if (rt.phase === 'phase1' && linkedSteps.length > 1) {
        rt.altStepOffset = (rt.altStepOffset + 1) % linkedSteps.length;
        rt.useIsolatedGivens = false;
        rt.phase1Answer = '';
        rt.feedback = null;
        rt.contractSummary = null;
      }
      break;
    }

    case 'toggle_isolated': {
      if (rt.phase === 'phase1' && prompt.cascadeRisk && prompt.isolatedEntryGivensAr) {
        rt.useIsolatedGivens = !rt.useIsolatedGivens;
      }
      break;
    }

    case 'submit_phase1': {
      if (rt.phase !== 'phase1') break;
      const answer = typeof payload.answer === 'string' ? payload.answer.slice(0, 4000) : '';
      const hasDrawing = Boolean(payload.hasDrawing);
      const elapsedMs =
        typeof payload.elapsedMs === 'number' && Number.isFinite(payload.elapsedMs)
          ? Math.max(0, Math.round(payload.elapsedMs))
          : null;
      rt.phase1Answer = answer;
      rt.phase1ElapsedMs = elapsedMs;

      // Authoritative Contract-Driven Evaluation & Diagnosis when the active step has a registered Response Contract
      const matchedContract = findResponseContractByStepId(prompt.stepId);
      if (
        matchedContract &&
        payload.contractFields &&
        typeof payload.contractFields === 'object' &&
        !Array.isArray(payload.contractFields)
      ) {
        const evalRes = evaluateQuestionSubmission(matchedContract, payload.contractFields);
        if (!evalRes.valid_submission) {
          rt.contractSummary = null;
          rt.feedback = {
            tone: 'warn',
            message:
              evalRes.validation_issues[0]?.message_ar ||
              'يرجى إكمال جميع الحقول المطلوبة قبل تأكيد الإجابة.',
          };
          break;
        }

        const diagRes = diagnoseQuestionAttempt(matchedContract, payload.contractFields, evalRes);
        const primaryAssessment = diagRes.skill_assessments[0];
        const isMastered =
          evalRes.overall_status === 'correct' &&
          (!primaryAssessment || primaryAssessment.status === 'likely_mastered');

        rt.contractSummary = {
          questionId: matchedContract.question_id,
          earnedPoints: evalRes.earned_points,
          maxPoints: evalRes.max_points,
          overallStatus: evalRes.overall_status,
          arithmeticSlipDetected: evalRes.arithmetic_slip_detected,
          diagnosticSummaryAr: diagRes.summary_ar.slice(0, 240),
          misconceptionLabelsAr: diagRes.observed_misconceptions
            .slice(0, 3)
            .map((m) => m.label_ar.slice(0, 80)),
        };

        const timing = classifyResponseTiming({
          elapsedMs,
          isCorrect: isMastered,
          hintsUsed: 0,
          track: session.track,
        });

        if (isMastered) {
          recordOutcome(session, skill.skillId, prompt.stepId, {
            state: 'demonstrated',
            hintsUsed: 0,
            phase1Answer: answer,
            elapsedMs,
            timingSignal: timing.signal,
            timingNoteAr: timing.noteAr,
          });
          rt.feedback = {
            tone: 'good',
            message: `أحسنت! إجابتك صحيحة ومكافئة رياضياً (${evalRes.earned_points} / ${evalRes.max_points}) وبمفردك دون أي تلميح.`,
            timingSignal: timing.signal,
            timingNoteAr: timing.noteAr,
          };
          rt.phase = 'resolved';
        } else {
          recordOutcome(session, skill.skillId, prompt.stepId, {
            state: 'insufficient_evidence',
            hintsUsed: 0,
            phase1Answer: answer,
            elapsedMs,
            timingSignal: timing.signal,
            timingNoteAr: timing.noteAr,
          });

          let diagMsg: string;
          if (evalRes.arithmetic_slip_detected && diagRes.observed_misconceptions.length === 0) {
            diagMsg = `خطواتك المفاهيمية سليمة وحصلت على ${evalRes.earned_points} / ${evalRes.max_points}، لكن توجد زلّة حسابية في النتيجة النهائية — جرّب السؤال القصير أدناه للتثبّت من الإتقان.`;
          } else if (diagRes.observed_misconceptions.length > 0) {
            diagMsg = `تم رصد مؤشّر خطأ (${diagRes.observed_misconceptions[0].label_ar}) بدرجة ${evalRes.earned_points} / ${evalRes.max_points} — خطأ واحد لا يكفي للحكم، أجب عن السؤال القصير أدناه للتأكد.`;
          } else if (
            evalRes.overall_status === 'correct' &&
            primaryAssessment?.status === 'insufficient_evidence'
          ) {
            diagMsg = `النتيجة النهائية صحيحة (${evalRes.earned_points} / ${evalRes.max_points}) لكن نحتاج التحقّق من التبرير — أجب عن السؤال القصير أدناه للتأكد.`;
          } else {
            diagMsg = `حصلت على ${evalRes.earned_points} / ${evalRes.max_points} — خطأ واحد لا يكفي للحكم، جرّب السؤال القصير أدناه لنتأكد إن كانت زلّة عابرة أم قاعدة تحتاج مراجعة.`;
          }

          rt.feedback = {
            tone: 'warn',
            message: diagMsg,
            timingSignal: timing.signal,
            timingNoteAr: timing.noteAr,
          };
          rt.phase = 'phase2_probe';
        }
        break;
      }

      rt.contractSummary = null;
      const check = checkStudentResponseServer(answer, prompt.expectedAnswerAr, prompt.acceptedAlternativesAr);
      if (check.verdict === 'exact_match' && !hasDrawing) {
        const timing = classifyResponseTiming({
          elapsedMs,
          isCorrect: true,
          hintsUsed: 0,
          track: session.track,
        });
        recordOutcome(session, skill.skillId, prompt.stepId, {
          state: 'demonstrated',
          hintsUsed: 0,
          phase1Answer: answer,
          elapsedMs,
          timingSignal: timing.signal,
          timingNoteAr: timing.noteAr,
        });
        rt.feedback = {
          tone: 'good',
          message: `أحسنت! إجابتك صحيحة تماماً (${check.matchedCandidate ?? prompt.expectedAnswerAr}) وبمفردك دون أي تلميح.`,
          timingSignal: timing.signal,
          timingNoteAr: timing.noteAr,
        };
        rt.phase = 'resolved';
      } else {
        rt.feedback = {
          tone: 'info',
          message: hasDrawing
            ? 'قارن رسمك وخطواتك مع الحل النموذجي أدناه، ثم اختر بصدق إن كانت إجابتك صحيحة.'
            : 'قارن خطوات حلك مع الحل النموذجي أدناه، ثم اختر بصدق إن كانت إجابتك صحيحة.',
        };
        rt.phase = 'phase1_rubric';
      }
      break;
    }

    case 'rubric_phase1': {
      if (rt.phase !== 'phase1_rubric') break;
      const timing = classifyResponseTiming({
        elapsedMs: rt.phase1ElapsedMs ?? null,
        isCorrect: Boolean(payload.passed),
        hintsUsed: 0,
        track: session.track,
      });
      if (payload.passed) {
        recordOutcome(session, skill.skillId, prompt.stepId, {
          state: 'demonstrated',
          hintsUsed: 0,
          phase1Answer: rt.phase1Answer,
          elapsedMs: rt.phase1ElapsedMs ?? null,
          timingSignal: timing.signal,
          timingNoteAr: timing.noteAr,
        });
        rt.feedback = {
          tone: 'good',
          message: 'ممتاز! هذا الدرس متقن بمفردك.',
          timingSignal: timing.signal,
          timingNoteAr: timing.noteAr,
        };
        rt.phase = 'resolved';
      } else {
        recordOutcome(session, skill.skillId, prompt.stepId, {
          state: 'insufficient_evidence',
          hintsUsed: 0,
          phase1Answer: rt.phase1Answer,
          elapsedMs: rt.phase1ElapsedMs ?? null,
          timingSignal: timing.signal,
          timingNoteAr: timing.noteAr,
        });
        rt.feedback = {
          tone: 'warn',
          message:
            timing.signal === 'impulsive_slip' && timing.noteAr
              ? timing.noteAr
              : 'خطأ واحد لا يكفي للحكم — جرّب هذا السؤال القصير لنتأكد إن كانت مجرد زلة حسابية أو قاعدة تحتاج مراجعة.',
          timingSignal: timing.signal,
          timingNoteAr: timing.noteAr,
        };
        rt.phase = 'phase2_probe';
      }
      break;
    }

    case 'submit_probe': {
      if (rt.phase !== 'phase2_probe') break;
      const answer = typeof payload.answer === 'string' ? payload.answer.slice(0, 2000) : '';
      rt.probeAnswer = answer;
      const check = checkStudentResponseServer(answer, prompt.probeExpectedAr);
      if (check.verdict === 'exact_match') {
        recordOutcome(session, skill.skillId, prompt.stepId, {
          state: 'assisted_practice',
          probeAnswer: answer,
          probePassed: true,
        });
        rt.feedback = {
          tone: 'good',
          message: 'أجبت عن السؤال القصير بشكل صحيح — الفكرة موجودة لديك، والخطأ الأول كان مجرد سهو أو تعجّل. يمكنك تثبيتها بتطبيق آخر.',
        };
        rt.phase = 'phase3_remediation';
      } else {
        rt.feedback = {
          tone: 'info',
          message: 'قارن إجابتك مع الحل المختصر للسؤال القصير، ثم اختر النتيجة.',
        };
        rt.phase = 'phase2_rubric';
      }
      break;
    }

    case 'rubric_probe': {
      if (rt.phase !== 'phase2_rubric') break;
      if (payload.passed) {
        recordOutcome(session, skill.skillId, prompt.stepId, {
          state: 'assisted_practice',
          probeAnswer: rt.probeAnswer,
          probePassed: true,
        });
        rt.feedback = {
          tone: 'good',
          message: 'جيد! كانت مجرد زلة بسيطة — ثبّت الفكرة بتمرين مشابه بمفردك.',
        };
        rt.phase = 'phase3_remediation';
      } else {
        recordOutcome(session, skill.skillId, prompt.stepId, {
          state: 'misconception_confirmed',
          probeAnswer: rt.probeAnswer,
          probePassed: false,
          confirmedMisconceptionId: primaryMisconception?.misconceptionId ?? null,
        });
        if (primaryBacktrack && backtrackSkill) {
          rt.feedback = {
            tone: 'warn',
            message: 'دعنا نتحقق بسرعة من قاعدة سابقة يرتكز عليها هذا الدرس، لنعرف من أين نبدأ المراجعة.',
          };
          rt.phase = 'backtrack';
        } else {
          rt.feedback = {
            tone: 'warn',
            message: 'اتضحت النقطة التي تحتاج مراجعة في هذا الدرس. استعن بالتلميحات خطوة بخطوة.',
          };
          rt.phase = 'phase3_remediation';
        }
      }
      break;
    }

    case 'submit_backtrack': {
      if (rt.phase !== 'backtrack' || !backtrackSkill || !primaryBacktrack) break;
      const answer = typeof payload.answer === 'string' ? payload.answer.slice(0, 2000) : '';
      rt.backtrackAnswer = answer;
      const expected =
        backtrackSkill.phase2DiscriminatingProbe.expectedAnswerAr ||
        backtrackSkill.phase1InitialDiagnostic.expectedAnswerAr;
      const check = checkStudentResponseServer(answer, expected);
      if (check.verdict === 'exact_match') {
        recordOutcome(session, skill.skillId, prompt.stepId, {
          state: 'misconception_confirmed',
          backtrackCheckedSkillId: primaryBacktrack.sourcePrereqSkillId,
          backtrackPassed: true,
          backtrackRationaleAr: primaryBacktrack.rationaleAr,
          confirmedMisconceptionId: primaryMisconception?.misconceptionId ?? null,
        });
        rt.feedback = {
          tone: 'info',
          message: 'القاعدة السابقة لديك سليمة — الخلط محصور في هذا الدرس نفسه. إليك التلميحات المتدرجة.',
        };
        rt.phase = 'phase3_remediation';
      } else {
        rt.feedback = {
          tone: 'info',
          message: 'قارن إجابتك مع الحل المختصر للقاعدة السابقة.',
        };
        rt.phase = 'backtrack_rubric';
      }
      break;
    }

    case 'rubric_backtrack': {
      if (rt.phase !== 'backtrack_rubric' || !primaryBacktrack) break;
      if (payload.passed) {
        recordOutcome(session, skill.skillId, prompt.stepId, {
          state: 'misconception_confirmed',
          backtrackCheckedSkillId: primaryBacktrack.sourcePrereqSkillId,
          backtrackPassed: true,
          backtrackRationaleAr: primaryBacktrack.rationaleAr,
          confirmedMisconceptionId: primaryMisconception?.misconceptionId ?? null,
        });
        rt.feedback = {
          tone: 'info',
          message: 'القاعدة السابقة سليمة — سنركز على تصحيح الخلط في هذا الدرس.',
        };
      } else {
        recordOutcome(session, skill.skillId, prompt.stepId, {
          state: 'prereq_gap',
          backtrackCheckedSkillId: primaryBacktrack.sourcePrereqSkillId,
          backtrackPassed: false,
          backtrackRationaleAr: primaryBacktrack.rationaleAr,
          confirmedMisconceptionId: primaryMisconception?.misconceptionId ?? null,
        });
        rt.feedback = {
          tone: 'warn',
          message: `وجدنا السبب! هناك نقص في قاعدة سابقة («${primaryBacktrack.sourcePrereqNameAr}»)، وسنضعها في مقدّمة خطة مراجعتك.`,
        };
      }
      rt.phase = 'phase3_remediation';
      break;
    }

    case 'reveal_hint': {
      if (rt.phase !== 'phase3_remediation') break;
      if (rt.revealedHints < prompt.hints.length) {
        rt.revealedHints += 1;
        const prev = session.outcomes[skill.skillId];
        if (prev) {
          prev.hintsUsed = Math.max(prev.hintsUsed, rt.revealedHints);
        }
      }
      break;
    }

    case 'skip_to_transfer': {
      if (rt.phase !== 'phase3_remediation') break;
      rt.feedback = {
        tone: 'info',
        message: 'الآن جرّب هذا التمرين المشابه بمفردك دون أي تلميح للتأكد من تثبيت الفكرة.',
      };
      rt.phase = 'phase3_transfer';
      break;
    }

    case 'resolve_transfer': {
      if (rt.phase !== 'phase3_transfer') break;
      const prevState = session.outcomes[skill.skillId]?.state;
      const usedHints = rt.revealedHints > 0;
      let finalState: DiagnosticStateCode;
      if (payload.passed) {
        if (prevState === 'prereq_gap') {
          finalState = 'prereq_gap';
        } else if (usedHints) {
          finalState = 'assisted_practice';
        } else {
          finalState = 'demonstrated';
        }
      } else {
        finalState = prevState === 'prereq_gap' ? 'prereq_gap' : 'misconception_confirmed';
      }

      recordOutcome(session, skill.skillId, prompt.stepId, {
        state: finalState,
        hintsUsed: rt.revealedHints,
        transferPassed: payload.passed,
      });

      rt.feedback = payload.passed
        ? {
            tone: 'good',
            message: usedHints
              ? 'أنجزت التمرين المشابه بعد التلميح — ممتاز! نضعه في خطة التثبيت لتعيده غداً بمفردك.'
              : 'ممتاز! نجحت في التمرين المشابه بمفردك دون أي تلميح.',
          }
        : {
            tone: 'warn',
            message: 'تم تسجيل هذا الدرس في خطة المراجعة الخاصة بك مع نصيحة واضحة.',
          };
      rt.phase = 'resolved';
      break;
    }

    case 'skip_item': {
      if (!session.outcomes[skill.skillId]) {
        recordOutcome(session, skill.skillId, prompt.stepId, { state: 'untested' });
      }
      advanceToNext();
      break;
    }

    case 'next_item': {
      advanceToNext();
      break;
    }

    case 'finish_early': {
      session.completedAt = Date.now();
      break;
    }
  }

  return persistAndSerializeSession(session);
}

/**
 * Educator-only inspection of the current diagnostic item (expected answer,
 * misconception trap, prerequisite link). Caller MUST enforce requireEducatorAuth.
 */
export function inspectDiagnosticSessionForEducator(token: string) {
  const session = resolveSession(token);
  if (!session) return null;
  const index = loadPrivateIndex();
  const ctx = getActiveItemContext(index, session);
  if (!ctx) return null;

  const { skill, prompt, primaryBacktrack, primaryMisconception } = ctx;
  return {
    skillId: skill.skillId,
    skillNameAr: skill.skillNameAr,
    expectedAnswerAr: prompt.expectedAnswerAr,
    acceptedAlternativesAr: prompt.acceptedAlternativesAr,
    commonTrapAr: prompt.commonTrapAr,
    misconceptionAnalysisAr: primaryMisconception?.analysisAndCounterexampleAr ?? '',
    triggerClueAr: prompt.triggerClueAr,
    sympyVerified: Boolean(skill.phase1InitialDiagnostic?.sympyVerified),
    prereqTitleAr: primaryBacktrack?.sourcePrereqNameAr ?? null,
    prereqTrack: primaryBacktrack?.sourceTrack ?? null,
    probePromptAr: prompt.probePromptAr,
    probeExpectedAr: prompt.probeExpectedAr,
  };
}

export type EducatorDecisionAction =
  | 'independent_mastery'
  | 'first_error_probe'
  | 'remediation_hints'
  | 'dag_backtrack';

/**
 * Educator-only direct QED protocol decision control for live assessment.
 * Caller MUST enforce requireEducatorAuth.
 */
export function applyEducatorDiagnosticDecision(
  token: string,
  decision: EducatorDecisionAction
) {
  const session = resolveSession(token);
  if (!session) return null;
  session.lastTouchedAt = Date.now();
  if (session.completedAt) return persistAndSerializeSession(session);

  const index = loadPrivateIndex();
  const ctx = getActiveItemContext(index, session);
  if (!ctx) return persistAndSerializeSession(session);

  const { skill, prompt, primaryBacktrack, backtrackSkill, primaryMisconception } = ctx;
  const rt = session.runtime;

  if (decision === 'independent_mastery') {
    recordOutcome(session, skill.skillId, prompt.stepId, {
      state: 'demonstrated',
      hintsUsed: 0,
      phase1Answer: rt.phase1Answer,
    });
    rt.feedback = {
      tone: 'good',
      message: 'تم تسجيل نجاح مستقل (0 تلميحات) بواسطة الأستاذ المقيّم.',
    };
    rt.phase = 'resolved';
  } else if (decision === 'first_error_probe') {
    recordOutcome(session, skill.skillId, prompt.stepId, {
      state: 'insufficient_evidence',
      hintsUsed: 0,
      phase1Answer: rt.phase1Answer,
    });
    rt.feedback = {
      tone: 'warn',
      message: 'قرار المقيّم: خطأ أول ← تفعيل المسبار الفارق السريع (دقيقة واحدة).',
    };
    rt.phase = 'phase2_probe';
  } else if (decision === 'remediation_hints') {
    rt.revealedHints = Math.max(1, rt.revealedHints);
    recordOutcome(session, skill.skillId, prompt.stepId, {
      state: 'assisted_practice',
      hintsUsed: rt.revealedHints,
      confirmedMisconceptionId: primaryMisconception?.misconceptionId ?? null,
    });
    rt.feedback = {
      tone: 'info',
      message: 'قرار المقيّم: بدء العلاج بـ 4 تلميحات متدرجة (المساعدة ≠ إتقان).',
    };
    rt.phase = 'phase3_remediation';
  } else if (decision === 'dag_backtrack') {
    if (primaryBacktrack && backtrackSkill) {
      recordOutcome(session, skill.skillId, prompt.stepId, {
        state: 'misconception_confirmed',
        confirmedMisconceptionId: primaryMisconception?.misconceptionId ?? null,
      });
      rt.feedback = {
        tone: 'warn',
        message: `قرار المقيّم: تراجع قبلي عبر DAG لفحص «${primaryBacktrack.sourcePrereqNameAr}».`,
      };
      rt.phase = 'backtrack';
    } else {
      rt.feedback = {
        tone: 'info',
        message: 'لا توجد مهارة قبلية سابقة مسجلة لهذه النقطة — تم الانتقال للعلاج المتدرج.',
      };
      rt.phase = 'phase3_remediation';
    }
  }

  return persistAndSerializeSession(session);
}

/* ============================================================================
   PRINTABLE PAPER DIAGNOSTIC PACKET GENERATOR (A4 Student + Educator A6 Cards)
   - Student pack strictly uses concrete solvable items & sanitized prompts
     (ZERO answer leakage, ZERO traps, ZERO probes).
   - Educator pack (expected answers, traps, A6 discriminating probes, DAG
     prerequisite backtrack cards, 4 progressive hints, transfer variant)
     is ONLY included when caller passes includeEducatorPack: true after
     server-side Educator Bearer authentication.
   ============================================================================ */

export type PaperPacketMode = 'diagnostic' | 'bem_20';

export interface PaperStudentItem {
  questionNumber: number;
  exerciseId?: string | null;
  sectionRole?: 'exercise' | 'situation';
  lessonTitleAr: string;
  unit: number;
  domainAr: string;
  sourceLabelAr: string;
  textbookRefAr?: string | null;
  titleAr: string;
  statementAr: string;
  promptLatex?: string | null;
  isolatedEntryGivensAr: string | null;
  hasFigure: boolean;
  figureSvg?: string | null;
  figureCaptionAr?: string | null;
  actionVerbAr: string;
  points: number | null;
  qaGate?: string;
  qaBadgeAr?: string;
}

export interface PaperSubQuestionSkillTarget {
  subQuestionId: string;
  marker: string;
  promptPreviewAr: string;
  targetSkillId: string;
  targetSkillNameAr: string;
  domainAr: string;
  prereqSkills: Array<{ skillId: string; titleAr: string }>;
  cognitiveActionAr: string;
  textbookRefAr: string | null;
  textbookPageId: string | null;
  points: number | null;
}

export interface PaperEducatorItem {
  questionNumber: number;
  skillId: string;
  stepId: string | null;
  exerciseId: string | null;
  qaGate: string;
  qaBadgeAr: string;
  lessonTitleAr: string;
  unit: number;
  textbookRefAr?: string | null;
  textbookPageId?: string | null;
  subQuestionSkills: PaperSubQuestionSkillTarget[];
  expectedAnswerAr: string;
  expectedLatex?: string | null;
  solutionFigureSvg?: string | null;
  acceptedAlternativesAr: string;
  commonTrapAr: string;
  misconceptionAnalysisAr: string;
  triggerClueAr: string;
  sympyVerified: boolean;
  probe: {
    durationMin: number;
    promptAr: string;
    expectedAnswerAr: string;
  };
  backtrack: {
    prereqTitleAr: string;
    prereqTrack: string;
    rationaleAr: string;
    promptAr: string;
    expectedAnswerAr: string;
  } | null;
  hints: Array<{
    level: number;
    roleLabelAr: string;
    textAr: string;
  }>;
  transferPromptAr: string;
  remediationLoop: RemediationLoopPlan;
}

export interface PaperDiagnosticPacket {
  variantCode: string;
  packetMode: PaperPacketMode;
  totalPoints: number | null;
  track: string;
  grade: string;
  cycle: 'Primary' | 'Middle' | 'High';
  cycleAr: string;
  ageTier: 'T1' | 'T2' | 'T3' | 'T4';
  trackLabelAr: string;
  termLabelAr: string;
  schoolYearAr: string;
  studentName: string;
  generatedAtIso: string;
  totalQuestions: number;
  publicationGate: PublicationGateMeta;
  preflightReport: PacketPreflightReport;
  scientificNeutralityAr: string;
  studentItems: PaperStudentItem[];
  educatorItems: PaperEducatorItem[] | null;
}

function resolveAgeTier(grade: string, cycle: 'Primary' | 'Middle' | 'High'): 'T1' | 'T2' | 'T3' | 'T4' {
  if (grade === '1AP' || grade === '2AP') return 'T1';
  if (cycle === 'Primary') return 'T2';
  if (cycle === 'Middle') return 'T3';
  return 'T4';
}

function classifyCognitiveActionAr(prompt: string): string {
  const t = prompt.trim();
  if (/بيّن|أثبت|برهن|علّل|برّر|تحقّق/.test(t)) return 'برهان وتعليل';
  if (/حلّ?\s*المعادلة|حلّ?\s*المتراجحة|حلّ?\s*الجملة/.test(t)) return 'حل معادلة / متراجحة';
  if (/انشر|بسّط|حلّل/.test(t)) return 'حساب حرفي (نشر / تحليل)';
  if (/أنشئ|ارسم|علّم|مثّل/.test(t)) return 'إنشاء وتمثيل هندسي';
  if (/استنتج|أي\s+المحطتين|الأقرب|الأفضل|المساحة|التكلفة|قارن/.test(t)) return 'استنتاج ونمذجة';
  if (/اكتب.*مقامها.*ناطق|على\s+الشكل|غير\s+قابل\s+للاختزال/.test(t)) return 'تحويل وتمثيل عددي';
  if (/احسب|أوجد|عيّن/.test(t)) return 'حساب وتطبيق مباشر';
  return 'تطبيق منهجي';
}

function infer4amSubQuestionSkillId(prompt: string, fallbackSkillId: string): string {
  const t = prompt.toLowerCase();
  if (/pgcd|إقليدس|قاسم\s+مشترك|أوليان\s+فيما\s+بينهما|غير\s+قابل\s+للاختزال/.test(t)) {
    return '4AM-001';
  }
  if (/x²|x\^2|المعادلة.*=\s*\d/.test(t) && !/\)\(/.test(t)) {
    return '4AM-002';
  }
  if (/√|جذر|مقامها\s+عدد\s+ناطق|مقام\s+ناطق|a√/.test(t)) {
    return '4AM-003';
  }
  if (/طالس|∥|\/\/|يوازي|التوازي/.test(t)) {
    return '4AM-004';
  }
  if (/sin|cos|tan|ظل|جيب|زاوية|∠|°|فيثاغورس|قائم\s+في/.test(t)) {
    return '4AM-005';
  }
  if (/انشر|حلّل|متطابق/.test(t)) {
    return '4AM-006';
  }
  if (/=\s*0|جداء\s+معدوم|متراجحة|متراجح/.test(t)) {
    return '4AM-007';
  }
  if (/شعاع|انسحاب|شال|متوازي\s+الأضلاع/.test(t)) {
    return '4AM-008';
  }
  if (/معلم|مركبتي|إحداثيتي|منتصف|مسافة\s+بين/.test(t)) {
    return '4AM-009';
  }
  if (/جملة\s+معادلتين|ترييض/.test(t)) {
    return '4AM-010';
  }
  if (/دالة\s+خطية|تناسبية|نسبة\s+مئوية/.test(t)) {
    return '4AM-011';
  }
  if (/دالة\s+تآلفية|صيغتين|تسعيرتين/.test(t)) {
    return '4AM-012';
  }
  if (/دوران|محيطية|مركزية|مضلع\s+منتظم/.test(t)) {
    return '4AM-013';
  }
  if (/كرة|جلة|أسطوانة|مخروط|هرم|مقطع|تكبير|تصغير/.test(t)) {
    return '4AM-014';
  }
  if (/تكرار\s+مجم|تواتر\s+مجم/.test(t)) {
    return '4AM-015';
  }
  if (/وسيط|مدى|متوسط\s+متوازن/.test(t)) {
    return '4AM-016';
  }
  if (/الأقرب|المسار|مساحة\s+الرباعي|استنتج\s+المحطة/.test(t)) {
    return '4AM-017';
  }
  return fallbackSkillId;
}

function splitStatementSubQuestionsForTracking(
  statementAr: string
): Array<{ marker: string; text: string; points: number | null }> {
  const clean = statementAr.replace(/\s+/g, ' ').trim();
  const matches: Array<{ index: number; marker: string; length: number; partPrefix: string }> = [];
  let currentPart = '';

  const partRegex = /(الجزء\s*(?:الأول|الثاني|1|2)\s*:?)/g;
  const partPositions: Array<{ index: number; label: string }> = [];
  let pm: RegExpExecArray | null;
  while ((pm = partRegex.exec(clean)) !== null) {
    partPositions.push({
      index: pm.index,
      label: pm[1].replace(/[:：]\s*$/, '').trim(),
    });
  }

  // Track open parenthesis depth so digits closing algebraic groups like (2x − 3) or (x + 1)
  // are never mistaken for sub-question markers 1), 2), 3).
  const openDepthAt = (pos: number): number => {
    let depth = 0;
    for (let i = 0; i < pos; i++) {
      const ch = clean[i];
      if (ch === '(' || ch === '[') depth++;
      else if ((ch === ')' || ch === ']') && depth > 0) depth--;
    }
    return depth;
  };

  const subRegex = /(?:^|[\s،؛:.])([1-9])\)\s+/g;
  let m: RegExpExecArray | null;
  while ((m = subRegex.exec(clean)) !== null) {
    const leadingSep = m[0].startsWith(m[1]) ? 0 : 1;
    const startIdx = m.index + leadingSep;
    if (openDepthAt(startIdx) > 0) continue;
    const prevNonSpace = clean.slice(0, startIdx).trimEnd().slice(-1);
    if (/[+\-−×÷=/(]/.test(prevNonSpace)) continue;

    for (const pp of partPositions) {
      if (pp.index <= startIdx) currentPart = pp.label;
    }
    matches.push({
      index: startIdx,
      marker: currentPart ? `${currentPart} · ${m[1]})` : `${m[1]})`,
      length: m[0].length - leadingSep,
      partPrefix: currentPart,
    });
  }

  if (matches.length === 0) {
    return [{ marker: 'س1', text: clean, points: null }];
  }

  return matches.map((entry, idx) => {
    const bodyStart = entry.index + entry.length;
    let bodyEnd = idx + 1 < matches.length ? matches[idx + 1].index : clean.length;
    // Trim trailing "الجزء 2:" heading if it begins right before the next sub-question
    for (const pp of partPositions) {
      if (pp.index > bodyStart && pp.index < bodyEnd) {
        bodyEnd = pp.index;
      }
    }
    const rawBody = clean.slice(bodyStart, bodyEnd).trim();
    const ptsMatch = rawBody.match(/\(\s*(\d+(?:[.,]\d+)?)\s*ن\s*\)/);
    const pts = ptsMatch ? Number(ptsMatch[1].replace(',', '.')) : null;
    const text = rawBody.replace(/\(\s*\d+(?:[.,]\d+)?\s*ن\s*\)/g, '').replace(/\s+/g, ' ').trim();
    return {
      marker: entry.marker,
      text: text || rawBody,
      points: Number.isFinite(pts) ? pts : null,
    };
  });
}

function buildSubQuestionSkills(params: {
  index: DiagnosticIndex;
  track: string;
  questionNumber: number;
  exerciseId: string | null;
  statementAr: string;
  defaultSkillId: string;
  defaultDomainAr: string;
  explicitSkillIds?: string[];
  explicitPoints?: Array<number | null>;
}): PaperSubQuestionSkillTarget[] {
  const {
    index,
    track,
    questionNumber,
    exerciseId,
    statementAr,
    defaultSkillId,
    defaultDomainAr,
    explicitSkillIds,
    explicitPoints,
  } = params;

  const extracted = splitStatementSubQuestionsForTracking(statementAr);

  // Look up sibling realExamDiagnosticBank steps belonging to the same exerciseId
  const siblingSteps = exerciseId
    ? index.dataset.realExamDiagnosticBank.filter((st) => st.exerciseId === exerciseId)
    : [];

  return extracted.map((sub, sIdx) => {
    const numMatch = sub.marker.match(/(\d+)\)/);
    const subNum = numMatch ? numMatch[1] : String(sIdx + 1);
    const matchedSibling =
      siblingSteps.find((st) => {
        const sq = String(st.subQuestion || '').trim();
        return sq === subNum || sq === `${subNum})` || sq.endsWith(`.${subNum}`) || sq.endsWith(`-${subNum}`);
      }) ?? null;

    let resolvedSkillId =
      explicitSkillIds?.[sIdx] ||
      matchedSibling?.skillId ||
      (track === '4AM' ? infer4amSubQuestionSkillId(sub.text, defaultSkillId) : defaultSkillId);

    if (!index.skillById.has(resolvedSkillId)) {
      resolvedSkillId = defaultSkillId;
    }

    const skillRec = index.skillById.get(resolvedSkillId) ?? index.skillById.get(defaultSkillId);
    const prereqIds = Array.from(
      new Set([
        ...(matchedSibling?.prereqSkillIds ?? []),
        ...(skillRec?.prereqSkillIds ?? []),
      ])
    ).slice(0, 3);

    const prereqSkills = prereqIds.map((pid) => {
      const pSkill = index.skillById.get(pid);
      return {
        skillId: pid,
        titleAr: pSkill ? `${pSkill.skillNameAr} (${pSkill.track})` : pid,
      };
    });

    const tbRef = track === '4AM' ? TEXTBOOK_4AM_BY_SKILL[resolvedSkillId] ?? null : null;
    const preview =
      sub.text.length > 96 ? `${sub.text.slice(0, 93).trim()}…` : sub.text;

    return {
      subQuestionId: `EX${questionNumber}-Q${sIdx + 1}`,
      marker: sub.marker,
      promptPreviewAr: preview,
      targetSkillId: resolvedSkillId,
      targetSkillNameAr: skillRec?.skillNameAr || resolvedSkillId,
      domainAr: skillRec?.domainAr || defaultDomainAr,
      prereqSkills,
      cognitiveActionAr: classifyCognitiveActionAr(sub.text),
      textbookRefAr: tbRef ? tbRef.shortLabelAr : null,
      textbookPageId: tbRef ? tbRef.methodsPageId : null,
      points: explicitPoints?.[sIdx] ?? sub.points ?? null,
    };
  });
}

function buildOfficial4amBem20Packet(params: {
  index: DiagnosticIndex;
  trackMeta: DiagnosticTrackMeta;
  autoPeriod: ReturnType<typeof getCurrentAcademicPeriod>;
  studentName: string;
  includeEducatorPack: boolean;
}): PaperDiagnosticPacket {
  const { index, trackMeta, autoPeriod, studentName, includeEducatorPack } = params;
  const pickSituationGas = Math.random() < 0.5;

  const gasFigure = getCanonical4amFigure('DZ-4AM-T1-M22-E05')!;
  const rectFigure = getCanonical4amFigure('DZ-4AM-T1-M12-E05')!;
  const thalesFigure = getCanonical4amFigure('BEM-4AM-EX04-THALES')!;

  const situationChoice = pickSituationGas
    ? {
        exerciseId: 'DZ-4AM-T1-M22-E05',
        skillId: '4AM-017',
        lessonTitleAr: 'الوضعية الإدماجية (طالس والنسب المثلثية)',
        unit: 2,
        domainAr: 'الأنشطة الهندسية · إدماج',
        textbookRefAr: 'الكتاب المدرسي 4AM · الباب 9 ص 110 والباب 10 ص 122',
        titleAr: 'ربط المتوسطة E بالغاز الطبيعي (المسار الأقرب)',
        statementAr:
          'محطتان للغاز D و S لربط متوسطة E عبر المسار 1 (D → F → H → E) والمسار 2 (S → M → N → E)، حيث المثلث HFD قائم في F وفيه DH = 12 km و ∠D = 50°، والنقط M، S، H في استقامية وكذلك M، N، E في استقامية حيث MS = 18 km، HS = 25 km، MN = 15 km، NS = 10 km و (NS) ∥ (EH). 1) احسب الطولين FD و FH مدوّرين إلى الوحدة. 2) احسب الطولين NE و EH مدوّرين إلى الوحدة. 3) استنتج المحطة الأقرب إلى المتوسطة E مع التبرير.',
        figure: gasFigure,
        expectedAnswerAr:
          '1) في المثلث القائم HFD في F: FD = 12 × cos 50° ≈ 8 km | FH = 12 × sin 50° ≈ 9 km (أو بفيثاغورس √(12² − 8²) ≈ 9 km) | 2) MH = 18 + 25 = 43 km؛ بخاصية طالس لأن (NS) ∥ (EH): 18/43 = 15/ME = 10/EH ⇒ ME ≈ 36 km ⇒ NE = 36 − 15 = 21 km | EH = 430/18 ≈ 24 km | 3) المسار 1 = 8 + 9 + 24 = 41 km؛ المسار 2 = 18 + 15 + 21 = 54 km ⇒ المحطة D (المسار 1) هي الأقرب بفارق 13 km.',
        commonTrapAr: 'تطبيق النسب المثلثية دون تحديد المثلث القائم أو نسيان جمع MS + HS لحساب MH = 43 km قبل طالس.',
      }
    : {
        exerciseId: 'DZ-4AM-T1-M12-E05',
        skillId: '4AM-017',
        lessonTitleAr: 'الوضعية الإدماجية (المستطيل + طالس والنسب المثلثية)',
        unit: 2,
        domainAr: 'الأنشطة الهندسية · إدماج',
        textbookRefAr: 'الكتاب المدرسي 4AM · الباب 9 ص 111 والباب 10 ص 123',
        titleAr: 'تهيئة قطعة أرض مستطيلة ABCD ومثلث مجاور SMB',
        statementAr:
          'الجزء 1: ABCD مستطيل بعداه AB = 790 m و AD = 580 m، حيث S ∈ [AB] مع AS = 150 m و L ∈ [AD] مع ∠ASL = 38°. 1) احسب الطول AL مدوّراً إلى الوحدة. 2) احسب مساحتي المثلثين ASL و BCD ثم استنتج مساحة الرباعي SLDB. الجزء 2: المستقيم (LS) يقطع المستقيم (BC) في النقطة M حيث SB = 640 m (النقط L، S، M في استقامية وكذلك A، S، B في استقامية). 1) احسب الطول SL مدوّراً إلى 0,01. 2) بيّن أن (MB) ∥ (AL). 3) احسب الطولين SM و MB.',
        figure: rectFigure,
        expectedAnswerAr:
          'ج1: 1) في ASL القائم في A: AL = 150 × tan 38° ≈ 117 m | 2) S(ASL) = (150 × 117)/2 = 8775 m²؛ S(BCD) = (790 × 580)/2 = 229100 m²؛ S(SLDB) = 229100 − 8775 = 220325 m² | ج2: 1) SL = √(150² + 117²) ≈ 190,23 m | 2) في المستطيل (BC) ∥ (AD) ومنه (MB) ∥ (AL) | 3) بطالس من S: 640/150 = SM/190,23 = MB/117 ⇒ SM ≈ 811,65 m و MB = 499,2 m.',
        commonTrapAr: 'الخلط بين المقابل والمجاور في tan 38° أو نسيان أن (AD) ∥ (BC) لإثبات (MB) ∥ (AL).',
      };

  const bemItemsSpec: Array<{
    exerciseId: string;
    skillId: string;
    sectionRole: 'exercise' | 'situation';
    lessonTitleAr: string;
    unit: number;
    domainAr: string;
    textbookRefAr: string;
    titleAr: string;
    statementAr: string;
    points: number;
    hasFigure: boolean;
    figureSvg: string | null;
    figureCaptionAr: string | null;
    expectedAnswerAr: string;
    commonTrapAr: string;
  }> = [
    {
      exerciseId: 'BEM-4AM-EX01-PGCD',
      skillId: '4AM-001',
      sectionRole: 'exercise',
      lessonTitleAr: 'الأعداد الطبيعية والأعداد الناطقة (PGCD)',
      unit: 1,
      domainAr: 'الأنشطة العددية',
      textbookRefAr: 'الكتاب المدرسي 4AM · الباب 1 ص 14–16',
      titleAr: 'حساب PGCD واختزال كسر وتبسيط عدد ناطق',
      statementAr:
        '1) احسب PGCD(2024 ; 1144) بخوارزمية إقليدس (1 ن). 2) اكتب الكسر 2024/1144 على شكل كسر غير قابل للاختزال (1 ن). 3) احسب العدد A = 25/3 − (1144/2024) × (23/3) ثم استنتج أنه عدد طبيعي (1 ن).',
      points: 3,
      hasFigure: false,
      figureSvg: null,
      figureCaptionAr: null,
      expectedAnswerAr:
        '1) PGCD(2024 ; 1144) = 88 | 2) 2024/1144 = 23/13 (بالقسمة على 88) | 3) A = 25/3 − (13/23) × (23/3) = 25/3 − 13/3 = 12/3 = 4 ∈ ℕ.',
      commonTrapAr: 'إعطاء آخر حاصل بدل آخر باقٍ غير معدوم (88)، أو نسيان أولوية الضرب على الطرح في حساب A.',
    },
    {
      exerciseId: 'BEM-4AM-EX02-RADICALS',
      skillId: '4AM-003',
      sectionRole: 'exercise',
      lessonTitleAr: 'الحساب على الجذور التربيعية والمعادلة x² = a',
      unit: 1,
      domainAr: 'الأنشطة العددية',
      textbookRefAr: 'الكتاب المدرسي 4AM · الباب 2 ص 23–28',
      titleAr: 'تبسيط الجذور وحل x² = a وتنطيق المقام',
      statementAr:
        'ليكن العددان B = 3√20 + √45 − 3√125 و G = (1 + √5) / (2√5). 1) اكتب B على الشكل a√5 حيث a عدد صحيح (1 ن). 2) حلّ المعادلة 4x² − 1 = 15 (1 ن). 3) اكتب G على شكل نسبة مقامها عدد ناطق (1 ن).',
      points: 3,
      hasFigure: false,
      figureSvg: null,
      figureCaptionAr: null,
      expectedAnswerAr:
        '1) B = 6√5 + 3√5 − 15√5 = −6√5 | 2) 4x² = 16 ⇒ x² = 4 ⇒ للمعادلة حلان هما x = 2 و x = −2 | 3) G = (1 + √5)√5 / (2 × 5) = (√5 + 5) / 10.',
      commonTrapAr: 'نسيان الحل السالب x = −2 في المعادلة x² = 4، أو ضرب المقام فقط في √5 دون ضرب البسط كاملاً.',
    },
    {
      exerciseId: 'BEM-4AM-EX03-ALGEBRA',
      skillId: '4AM-006',
      sectionRole: 'exercise',
      lessonTitleAr: 'الحساب الحرفي والمعادلات (نشر، تحليل، جداء معدوم)',
      unit: 3,
      domainAr: 'الأنشطة العددية',
      textbookRefAr: 'الكتاب المدرسي 4AM · الباب 3 ص 37 والباب 4 ص 50',
      titleAr: 'النشر بالمتطابقات الشهيرة والتحليل وحل معادلة جداء معدوم',
      statementAr:
        'لتكن العبارة الجبرية E = (2x − 3)² − (2x − 3)(x + 1). 1) انشر وبسّط العبارة E (1 ن). 2) حلّل العبارة E إلى جداء عاملين من الدرجة الأولى (1 ن). 3) حلّ المعادلة (2x − 3)(x − 4) = 0 (1 ن).',
      points: 3,
      hasFigure: false,
      figureSvg: null,
      figureCaptionAr: null,
      expectedAnswerAr:
        '1) E = (4x² − 12x + 9) − (2x² − x − 3) = 2x² − 11x + 12 | 2) E = (2x − 3)[(2x − 3) − (x + 1)] = (2x − 3)(x − 4) | 3) إما 2x − 3 = 0 أي x = 3/2، أو x − 4 = 0 أي x = 4.',
      commonTrapAr: 'نسيان توزيع الإشارة السالبة على الحد الثاني في النشر أو إهمال الحد المضاعف −12x في المتطابقة الشهيرة.',
    },
    {
      exerciseId: 'BEM-4AM-EX04-THALES',
      skillId: '4AM-004',
      sectionRole: 'exercise',
      lessonTitleAr: 'خاصية طالس وعكسها',
      unit: 2,
      domainAr: 'الأنشطة الهندسية',
      textbookRefAr: 'الكتاب المدرسي 4AM · الباب 9 ص 110–112',
      titleAr: 'تطبيق خاصية طالس في المثلث RST',
      statementAr:
        'RST مثلث حيث RS = 6 cm، RT = 7,5 cm و ST = 9 cm. لتكن النقطتان E ∈ [RS] و F ∈ [RT] حيث RE = 2 cm و (EF) ∥ (ST). 1) احسب الطولين RF و EF (1.5 ن). 2) لتكن النقطة G ∈ [ST] حيث SG = 3 cm؛ بيّن أن (FG) ∥ (RS) (1.5 ن).',
      points: 3,
      hasFigure: true,
      figureSvg: thalesFigure.svg,
      figureCaptionAr: thalesFigure.captionAr,
      expectedAnswerAr:
        '1) بما أن E ∈ [RS] و F ∈ [RT] و (EF) ∥ (ST)، فحسب خاصية طالس: RE/RS = RF/RT = EF/ST ⇒ 2/6 = RF/7,5 = EF/9 ⇒ RF = 2,5 cm و EF = 3 cm | 2) TF = 7,5 − 2,5 = 5 cm و TG = 9 − 3 = 6 cm؛ نحسب النسبتين: TF/TR = 5/7,5 = 2/3 و TG/TS = 6/9 = 2/3؛ بما أن TF/TR = TG/TS والنقط T، F، R و T، G، S في استقامية وبنفس الترتيب فحسب الخاصية العكسية لطالس (FG) ∥ (RS).',
      commonTrapAr: 'عكس نسبتي طالس أو نسيان شرط ترتيب النقط على الاستقامية في الخاصية العكسية لطالس.',
    },
    {
      exerciseId: situationChoice.exerciseId,
      skillId: situationChoice.skillId,
      sectionRole: 'situation',
      lessonTitleAr: situationChoice.lessonTitleAr,
      unit: situationChoice.unit,
      domainAr: situationChoice.domainAr,
      textbookRefAr: situationChoice.textbookRefAr,
      titleAr: situationChoice.titleAr,
      statementAr: situationChoice.statementAr,
      points: 8,
      hasFigure: true,
      figureSvg: situationChoice.figure.svg,
      figureCaptionAr: situationChoice.figure.captionAr,
      expectedAnswerAr: situationChoice.expectedAnswerAr,
      commonTrapAr: situationChoice.commonTrapAr,
    },
  ];

  const studentItems: PaperStudentItem[] = [];
  const educatorItems: PaperEducatorItem[] = [];
  const preflightItems: Array<{
    exerciseId: string;
    stepId: string;
    statementAr: string;
    skillId: string;
    figureSvg?: string | null;
    points?: number | null;
  }> = [];

  bemItemsSpec.forEach((spec, idx) => {
    const skill = index.skillById.get(spec.skillId);
    studentItems.push({
      questionNumber: idx + 1,
      exerciseId: spec.exerciseId,
      sectionRole: spec.sectionRole,
      lessonTitleAr: spec.lessonTitleAr,
      unit: spec.unit,
      domainAr: spec.domainAr,
      sourceLabelAr: spec.textbookRefAr,
      textbookRefAr: spec.textbookRefAr,
      titleAr: spec.titleAr,
      statementAr: spec.statementAr,
      isolatedEntryGivensAr: null,
      hasFigure: spec.hasFigure,
      figureSvg: spec.figureSvg,
      figureCaptionAr: spec.figureCaptionAr,
      actionVerbAr: '',
      points: spec.points,
    });

    preflightItems.push({
      exerciseId: spec.exerciseId,
      stepId: `${spec.exerciseId}-S1`,
      statementAr: spec.statementAr,
      skillId: spec.skillId,
      figureSvg: spec.figureSvg,
      points: spec.points,
    });

    if (includeEducatorPack) {
      const backtrackRoutes = index.backtracksByTargetSkill.get(spec.skillId) ?? [];
      const primaryBacktrack = backtrackRoutes[0] ?? null;
      const backtrackSkill = primaryBacktrack
        ? index.skillById.get(primaryBacktrack.sourcePrereqSkillId) ?? null
        : null;
      const rawHints = skill?.phase3RemediationAndTransfer.hints ?? [];

      const explicitSubSkillsMap: Record<string, { skills: string[]; points?: Array<number | null> }> = {
        'BEM-4AM-EX01-PGCD': { skills: ['4AM-001', '4AM-001', '4AM-001'], points: [1, 1, 1] },
        'BEM-4AM-EX02-RADICALS': { skills: ['4AM-003', '4AM-002', '4AM-003'], points: [1, 1, 1] },
        'BEM-4AM-EX03-ALGEBRA': { skills: ['4AM-006', '4AM-006', '4AM-007'], points: [1, 1, 1] },
        'BEM-4AM-EX04-THALES': { skills: ['4AM-004', '4AM-004'], points: [1.5, 1.5] },
        'DZ-4AM-T1-M22-E05': { skills: ['4AM-005', '4AM-004', '4AM-017'], points: [3, 3, 2] },
        'DZ-4AM-T1-M12-E05': { skills: ['4AM-005', '4AM-017', '4AM-005', '4AM-004', '4AM-004'], points: [1.5, 2, 1.5, 1, 2] },
      };
      const explicitSpec = explicitSubSkillsMap[spec.exerciseId];
      const tbPrimaryRef = TEXTBOOK_4AM_BY_SKILL[spec.skillId] ?? null;

      educatorItems.push({
        questionNumber: idx + 1,
        skillId: spec.skillId,
        stepId: `${spec.exerciseId}-S1`,
        exerciseId: spec.exerciseId,
        qaGate: 'published',
        qaBadgeAr: getQAGateBadgeAr('published'),
        lessonTitleAr: spec.lessonTitleAr,
        unit: spec.unit,
        textbookRefAr: spec.textbookRefAr || tbPrimaryRef?.shortLabelAr || null,
        textbookPageId: tbPrimaryRef?.methodsPageId || null,
        subQuestionSkills: buildSubQuestionSkills({
          index,
          track: '4AM',
          questionNumber: idx + 1,
          exerciseId: spec.exerciseId,
          statementAr: spec.statementAr,
          defaultSkillId: spec.skillId,
          defaultDomainAr: spec.domainAr,
          explicitSkillIds: explicitSpec?.skills,
          explicitPoints: explicitSpec?.points,
        }),
        expectedAnswerAr: spec.expectedAnswerAr,
        acceptedAlternativesAr: '',
        commonTrapAr: spec.commonTrapAr,
        misconceptionAnalysisAr: '',
        triggerClueAr: spec.textbookRefAr,
        sympyVerified: true,
        probe: {
          durationMin: 1,
          promptAr: sanitizeStudentPrompt(skill?.phase2DiscriminatingProbe.promptAr || spec.titleAr),
          expectedAnswerAr: skill?.phase2DiscriminatingProbe.expectedAnswerAr || spec.expectedAnswerAr,
        },
        backtrack:
          primaryBacktrack && backtrackSkill
            ? {
                prereqTitleAr: primaryBacktrack.sourcePrereqNameAr,
                prereqTrack: primaryBacktrack.sourceTrack,
                rationaleAr: primaryBacktrack.rationaleAr,
                promptAr: sanitizeStudentPrompt(
                  backtrackSkill.phase2DiscriminatingProbe.promptAr ||
                    backtrackSkill.phase1InitialDiagnostic.statementAr
                ),
                expectedAnswerAr:
                  backtrackSkill.phase2DiscriminatingProbe.expectedAnswerAr ||
                  backtrackSkill.phase1InitialDiagnostic.expectedAnswerAr,
              }
            : null,
        hints: rawHints.slice(0, 4).map((h, hIdx) => ({
          level: h.level ?? hIdx + 1,
          roleLabelAr: HINT_ROLE_LABELS_AR[h.role] || `تلميح ${hIdx + 1}`,
          textAr: h.textAr,
        })),
        transferPromptAr: sanitizeStudentPrompt(
          skill?.phase3RemediationAndTransfer.independentTransferTask.promptAr || spec.titleAr
        ),
        remediationLoop: skill
          ? buildRemediationLoopPlan(skill, null)
          : {
              workedExampleAr: spec.expectedAnswerAr,
              guidedPracticeHints: [],
              independentTransferTaskAr: spec.titleAr,
              delayedRetentionCheckAr: spec.titleAr,
            },
      });
    }
  });

  const preflightReport = validatePacketPreflight(
    preflightItems,
    index.validSkillIds,
    index.validMisconceptionIds,
    { enforceTwentyPointScale: true }
  );

  return {
    variantCode: `BEM4-${generateVariantCode()}`,
    packetMode: 'bem_20',
    totalPoints: 20,
    track: trackMeta.track,
    grade: trackMeta.grade,
    cycle: trackMeta.cycle,
    cycleAr: trackMeta.cycleAr,
    ageTier: 'T3',
    trackLabelAr: formatTrackLabelAr(trackMeta, trackMeta.track),
    termLabelAr: 'موضوع تجريبي موثّق (20/20 · الكتاب المدرسي 4AM)',
    schoolYearAr: autoPeriod.schoolYearAr,
    studentName,
    generatedAtIso: new Date().toISOString(),
    totalQuestions: studentItems.length,
    publicationGate: {
      previewMode: 'student_published_only',
      totalInScope: studentItems.length,
      publishedCount: studentItems.length,
      blockedCount: 0,
      blockedByState: { draft: 0, rejected: 0, retired: 0, other: 0 },
      noticeAr: null,
    },
    preflightReport,
    scientificNeutralityAr: SCIENTIFIC_NEUTRALITY_AR,
    studentItems,
    educatorItems: includeEducatorPack ? educatorItems : null,
  };
}

export function generatePaperDiagnosticPacket(params: {
  studentName?: string;
  track: string;
  scope?: DiagnosticScopeMode;
  term?: RequestedTermCode;
  selectedUnit?: number | null;
  packetMode?: PaperPacketMode;
  includeEducatorPack?: boolean;
  includeKbDrafts?: boolean;
  includeUnpublished?: boolean;
}): PaperDiagnosticPacket {
  const index = loadPrivateIndex();
  const trackMeta = index.trackById.get(params.track);
  if (!trackMeta) {
    throw new Error('المستوى الدراسي المطلوب غير متوفر.');
  }

  const autoPeriod = getCurrentAcademicPeriod();
  const includeEducatorPack = params.includeEducatorPack === true;
  const studentName = (params.studentName || '').trim().slice(0, 80);

  if (trackMeta.track === '4AM' && params.packetMode === 'bem_20') {
    return buildOfficial4amBem20Packet({
      index,
      trackMeta,
      autoPeriod,
      studentName,
      includeEducatorPack,
    });
  }

  const scope: DiagnosticScopeMode =
    params.scope === 'unit' || params.scope === 'full' || params.scope === 'quick'
      ? params.scope
      : 'term';

  const resolvedTerm: AcademicTermCode =
    scope === 'full' || scope === 'quick'
      ? 'all'
      : params.term === 'T1' || params.term === 'T2' || params.term === 'T3' || params.term === 'all'
        ? params.term
        : autoPeriod.term;

  const includeUnpublished =
    includeEducatorPack &&
    (params.includeUnpublished === true || params.includeKbDrafts === true);

  const availablePool = getConcreteSkillsForTrack(index, trackMeta.track, includeUnpublished);
  const availableUnits = Array.from(new Set(availablePool.map((s) => s.unit))).sort((a, b) => a - b);
  const unitSource = availableUnits.length > 0 ? availableUnits : trackMeta.units;

  const selectedUnit =
    scope === 'unit' && typeof params.selectedUnit === 'number' && unitSource.includes(params.selectedUnit)
      ? params.selectedUnit
      : unitSource[0] ?? null;

  const { queue, initialStepOffsetBySkill, publicationGate } = buildDiversePrivateQueue(
    index,
    trackMeta.track,
    scope,
    resolvedTerm,
    selectedUnit,
    true,
    includeUnpublished
  );
  if (queue.length === 0) {
    const blockedDetail =
      publicationGate.blockedCount > 0
        ? ` (تم حجب ${publicationGate.blockedCount} بنداً غير معتمد: مسودة ${publicationGate.blockedByState.draft}، مرفوض ${publicationGate.blockedByState.rejected}، مؤرشف ${publicationGate.blockedByState.retired})`
        : '';
    throw new Error(`لا توجد بنود معتمدة للطباعة في هذا المسار${blockedDetail}.`);
  }

  const termLabelAr =
    scope === 'unit' && selectedUnit !== null
      ? `المقطع ${selectedUnit}`
      : scope === 'full'
        ? 'كل السنة'
        : scope === 'quick'
          ? 'مراجعة عامة'
          : params.term && params.term !== 'auto'
            ? getTermLabelAr(resolvedTerm)
            : autoPeriod.shortLabelAr;

  const studentItems: PaperStudentItem[] = [];
  const educatorItems: PaperEducatorItem[] = [];
  const preflightItems: Array<{
    exerciseId: string;
    stepId: string;
    statementAr: string;
    isolatedEntryGivensAr?: string;
    skillId: string;
    prereqSkillIds?: string[];
    figureSvg?: string | null;
    points?: number | null;
  }> = [];

  queue.forEach((skill, idx) => {
    const linkedSteps = getLinkedStepsForSkill(index, skill, includeUnpublished);
    const offset = initialStepOffsetBySkill[skill.skillId] ?? 0;
    const activeStep = linkedSteps.length > 0 ? linkedSteps[offset % linkedSteps.length] : null;
    const effectiveGate = resolveEffectiveQAGate(skill.qaGate, activeStep?.qaGate);

    const rawStatement = activeStep
      ? activeStep.statementAr
      : skill.phase1InitialDiagnostic.statementAr;
    const rawIsolated = activeStep
      ? activeStep.isolatedEntryGivensAr
      : skill.phase1InitialDiagnostic.isolatedEntryGivensAr;
    const cascadeRisk = activeStep
      ? activeStep.cascadeRisk
      : skill.phase1InitialDiagnostic.cascadeRisk;

    const cleanStatement = sanitizeStudentPrompt(rawStatement);
    const cleanIsolated =
      cascadeRisk && rawIsolated?.trim() ? sanitizeStudentPrompt(rawIsolated) : null;
    const resolvedExerciseId =
      activeStep?.exerciseId || skill.phase1InitialDiagnostic.exerciseId || skill.skillId;
    const canonicalFig =
      trackMeta.track === '4AM'
        ? getCanonical4amFigure(resolvedExerciseId, cleanStatement)
        : null;
    const resolvedPromptSvg = canonicalFig?.svg ?? activeStep?.canonicalFigureSvg ?? null;
    const resolvedSolutionSvg = activeStep?.solutionFigureSvg ?? null;

    preflightItems.push({
      exerciseId: resolvedExerciseId,
      stepId: activeStep?.stepId || skill.phase1InitialDiagnostic.itemId || skill.skillId,
      statementAr: cleanStatement,
      isolatedEntryGivensAr: cleanIsolated || undefined,
      skillId: skill.skillId,
      prereqSkillIds: activeStep?.prereqSkillIds || skill.prereqSkillIds,
      figureSvg: resolvedPromptSvg,
      points: null,
    });

    studentItems.push({
      questionNumber: idx + 1,
      exerciseId: resolvedExerciseId,
      sectionRole: 'exercise',
      lessonTitleAr: skill.skillNameAr,
      unit: skill.unit,
      domainAr: skill.domainAr,
      sourceLabelAr: activeStep ? activeStep.sourceAr : skill.phase1InitialDiagnostic.sourceLabelAr,
      textbookRefAr: canonicalFig?.textbookRefAr ?? null,
      titleAr: activeStep
        ? activeStep.titleAr
        : skill.phase1InitialDiagnostic.titleAr || skill.skillNameAr,
      statementAr: cleanStatement,
      promptLatex: activeStep?.promptLatex ?? null,
      isolatedEntryGivensAr: cleanIsolated,
      hasFigure: Boolean(resolvedPromptSvg) || (activeStep ? activeStep.hasFigure : false),
      figureSvg: resolvedPromptSvg,
      figureCaptionAr: canonicalFig?.captionAr ?? null,
      actionVerbAr: activeStep ? activeStep.actionVerbAr : '',
      // Diagnostic packets do not display partial micro-step exam weights (which summed to 7.5/20);
      // official 20/20 grading is strictly enforced in `bem_20` mode.
      points: null,
      ...(includeUnpublished
        ? {
            qaGate: effectiveGate,
            qaBadgeAr: getQAGateBadgeAr(effectiveGate),
          }
        : {}),
    });

    if (includeEducatorPack) {
      const backtrackRoutes = index.backtracksByTargetSkill.get(skill.skillId) ?? [];
      const primaryBacktrack = backtrackRoutes[0] ?? null;
      const backtrackSkill = primaryBacktrack
        ? index.skillById.get(primaryBacktrack.sourcePrereqSkillId) ?? null
        : null;

      const linkedMisconceptions = index.misconceptionsBySkillId.get(skill.skillId) ?? [];
      const primaryMisconception =
        (skill.phase2DiscriminatingProbe.misconceptionId
          ? index.misconceptionById.get(skill.phase2DiscriminatingProbe.misconceptionId)
          : null) ??
        linkedMisconceptions[0] ??
        null;

      const rawHints =
        activeStep && activeStep.hints && activeStep.hints.length > 0
          ? activeStep.hints
          : skill.phase3RemediationAndTransfer.hints;

      const tbPrimaryRef =
        trackMeta.track === '4AM' ? TEXTBOOK_4AM_BY_SKILL[skill.skillId] ?? null : null;

      educatorItems.push({
        questionNumber: idx + 1,
        skillId: skill.skillId,
        stepId: activeStep?.stepId ?? null,
        exerciseId: activeStep?.exerciseId ?? skill.phase1InitialDiagnostic.exerciseId ?? null,
        qaGate: effectiveGate,
        qaBadgeAr: getQAGateBadgeAr(effectiveGate),
        lessonTitleAr: skill.skillNameAr,
        unit: skill.unit,
        textbookRefAr: canonicalFig?.textbookRefAr ?? tbPrimaryRef?.shortLabelAr ?? null,
        textbookPageId: tbPrimaryRef?.methodsPageId ?? null,
        subQuestionSkills: buildSubQuestionSkills({
          index,
          track: trackMeta.track,
          questionNumber: idx + 1,
          exerciseId: activeStep?.exerciseId ?? skill.phase1InitialDiagnostic.exerciseId ?? null,
          statementAr: cleanStatement,
          defaultSkillId: skill.skillId,
          defaultDomainAr: skill.domainAr,
        }),
        expectedAnswerAr: activeStep
          ? activeStep.expectedAnswerAr
          : skill.phase1InitialDiagnostic.expectedAnswerAr,
        expectedLatex: activeStep?.expectedLatex ?? null,
        solutionFigureSvg: resolvedSolutionSvg,
        acceptedAlternativesAr: activeStep
          ? activeStep.acceptedAlternativesAr
          : skill.phase1InitialDiagnostic.acceptedAlternativesAr,
        commonTrapAr: activeStep
          ? activeStep.commonTrapAr || skill.phase2DiscriminatingProbe.commonTrapAr
          : skill.phase2DiscriminatingProbe.commonTrapAr,
        misconceptionAnalysisAr: primaryMisconception?.analysisAndCounterexampleAr ?? '',
        triggerClueAr: activeStep
          ? activeStep.triggerClueAr
          : skill.phase1InitialDiagnostic.triggerClueAr,
        sympyVerified: Boolean(
          activeStep ? activeStep.sympyVerified : skill.phase1InitialDiagnostic.sympyVerified
        ),
        probe: {
          durationMin: skill.phase2DiscriminatingProbe.durationMin || 1,
          promptAr: sanitizeStudentPrompt(
            activeStep?.discriminatingProbe?.promptAr || skill.phase2DiscriminatingProbe.promptAr
          ),
          expectedAnswerAr:
            activeStep?.discriminatingProbe?.answerAr ||
            skill.phase2DiscriminatingProbe.expectedAnswerAr,
        },
        backtrack:
          primaryBacktrack && backtrackSkill
            ? {
                prereqTitleAr: primaryBacktrack.sourcePrereqNameAr,
                prereqTrack: primaryBacktrack.sourceTrack,
                rationaleAr: primaryBacktrack.rationaleAr,
                promptAr: sanitizeStudentPrompt(
                  backtrackSkill.phase2DiscriminatingProbe.promptAr ||
                    backtrackSkill.phase1InitialDiagnostic.statementAr
                ),
                expectedAnswerAr:
                  backtrackSkill.phase2DiscriminatingProbe.expectedAnswerAr ||
                  backtrackSkill.phase1InitialDiagnostic.expectedAnswerAr,
              }
            : null,
        hints: rawHints.slice(0, 4).map((h, hIdx) => ({
          level: h.level ?? hIdx + 1,
          roleLabelAr: HINT_ROLE_LABELS_AR[h.role] || `تلميح ${hIdx + 1}`,
          textAr: h.textAr,
        })),
        transferPromptAr: sanitizeStudentPrompt(
          activeStep?.transferVariantAr ||
            skill.phase3RemediationAndTransfer.independentTransferTask.promptAr
        ),
        remediationLoop: buildRemediationLoopPlan(skill, activeStep),
      });
    }
  });

  const preflightReport = validatePacketPreflight(
    preflightItems,
    index.validSkillIds,
    index.validMisconceptionIds
  );

  return {
    variantCode: `P-${generateVariantCode()}`,
    packetMode: 'diagnostic',
    totalPoints: null,
    track: trackMeta.track,
    grade: trackMeta.grade,
    cycle: trackMeta.cycle,
    cycleAr: trackMeta.cycleAr,
    ageTier: resolveAgeTier(trackMeta.grade, trackMeta.cycle),
    trackLabelAr: formatTrackLabelAr(trackMeta, trackMeta.track),
    termLabelAr,
    schoolYearAr: autoPeriod.schoolYearAr,
    studentName,
    generatedAtIso: new Date().toISOString(),
    totalQuestions: studentItems.length,
    publicationGate,
    preflightReport,
    scientificNeutralityAr: SCIENTIFIC_NEUTRALITY_AR,
    studentItems,
    educatorItems: includeEducatorPack ? educatorItems : null,
  };
}


