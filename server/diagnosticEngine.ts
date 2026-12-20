import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const nodeRequire = createRequire(import.meta.url);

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
  gOrd: number;
  skillCount: number;
  examSkillCount: number;
  examStepCount: number;
  units: number[];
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
}

interface Phase3RemediationAndTransfer {
  activityId: string;
  assistedNeqMastery: boolean;
  hints: DiagnosticHintItem[];
  independentTransferTask: {
    hintsAllowed: number;
    promptAr: string;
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
  topoDepth: number;
  estimatedMinutes: number;
  primaryDiagnosticSource: string;
  examStepCount: number;
  prereqSkillIds: string[];
  dependentSkillIds: string[];
  backtrackRule: string;
  qaGate: string;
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
  exerciseId: string;
  sourceAr: string;
  subQuestion: string;
  actionVerbAr: string;
  points: number;
  titleAr: string;
  statementAr: string;
  hasFigure: boolean;
  cascadeRisk: boolean;
  isolatedEntryGivensAr: string;
  prereqSkillIds: string[];
  cognitiveDemand: string;
  triggerClueAr: string;
  expectedAnswerAr: string;
  acceptedAlternativesAr: string;
  commonTrapAr: string;
  errorCategory: string;
  discriminatingProbe: {
    promptAr: string;
    answerAr: string;
  };
  hints: DiagnosticHintItem[];
  transferVariantAr: string;
  sympyVerified: boolean;
  assistedNeqMastery: boolean;
  qaGate: string;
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
  updatedAt: number;
}

interface ActiveItemRuntime {
  phase: ActiveItemPhase;
  altStepOffset: number;
  useIsolatedGivens: boolean;
  revealedHints: number;
  phase1Answer: string;
  probeAnswer: string;
  backtrackAnswer: string;
  transferAnswer: string;
  feedback: { tone: 'good' | 'warn' | 'info'; message: string } | null;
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
  { labelAr: string; shortAr: string; tone: 'green' | 'amber' | 'violet' | 'crimson' | 'neutral' }
> = {
  untested: { labelAr: 'لم يُفحص بعد', shortAr: 'لم يُفحص', tone: 'neutral' },
  demonstrated: { labelAr: 'متقن بمفرده', shortAr: 'متقن', tone: 'green' },
  assisted_practice: { labelAr: 'أنجزه بتلميح (يحتاج تثبيتاً)', shortAr: 'بتلميح', tone: 'amber' },
  insufficient_evidence: { labelAr: 'خطأ أول — قيد التحقق', shortAr: 'قيد التحقق', tone: 'violet' },
  misconception_confirmed: { labelAr: 'خلط في هذا الدرس', shortAr: 'يحتاج مراجعة', tone: 'crimson' },
  prereq_gap: { labelAr: 'نقص في قاعدة سابقة', shortAr: 'قاعدة سابقة', tone: 'crimson' },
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
  };
  return cachedIndex;
}

/**
 * Only for authenticated Educator Studio access (never exposed on student routes).
 */
export function getEducatorRawDiagnosticDataset(): DiagnosticRunnerDataset {
  return loadPrivateIndex().dataset;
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
 * Maps each track's ordered syllabus units to Algerian trimesters (T1 / T2 / T3).
 * Uses explicit alignment for key exam tracks and balanced 3-term splits for all others.
 */
const EXPLICIT_TERM_UNITS: Record<string, Record<'T1' | 'T2' | 'T3', number[]>> = {
  '1AM': { T1: [1, 2, 3], T2: [4, 5, 6], T3: [6, 7, 8] },
  '2AM': { T1: [1, 2, 3], T2: [3, 4, 5], T3: [5, 6, 7] },
  '3AM': { T1: [1, 2, 3], T2: [3, 4, 5], T3: [5, 6, 7] },
  '4AM': { T1: [1, 2], T2: [3, 4, 5], T3: [5, 6, 7] },
  '3AS-SE': { T1: [1, 2], T2: [3, 4, 5], T3: [5, 6, 7] },
  '3AS-M': { T1: [1, 2, 3], T2: [4, 5, 6], T3: [6, 7, 8] },
  '3AS-TM': { T1: [1, 2], T2: [3, 4, 5], T3: [5, 6, 7] },
};

function getUnitsForTerm(trackId: string, allUnits: number[], term: AcademicTermCode): number[] {
  const sorted = [...allUnits].sort((a, b) => a - b);
  if (term === 'all' || sorted.length <= 2) return sorted;

  const explicit = EXPLICIT_TERM_UNITS[trackId]?.[term];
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

function getLinkedStepsForSkill(
  index: DiagnosticIndex,
  skill: DiagnosticMasterSkill
): RealExamDiagnosticStep[] {
  const fromIds = skill.linkedExamStepIds
    .map((id) => index.examStepById.get(id))
    .filter((s): s is RealExamDiagnosticStep => Boolean(s));
  return fromIds.length > 0 ? fromIds : (index.examStepsBySkillId.get(skill.skillId) ?? []);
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

function getConcreteSkillsForTrack(index: DiagnosticIndex, trackId: string): DiagnosticMasterSkill[] {
  const own = index.skillsByTrack.get(trackId) ?? [];
  const ownConcrete = own.filter((sk) =>
    isConcreteSolvableItem(sk, getLinkedStepsForSkill(index, sk))
  );
  if (ownConcrete.length > 0) return ownConcrete;

  const fallbackTrack = CONCRETE_SIBLING_TRACK_FALLBACK[trackId];
  if (fallbackTrack) {
    const sibling = index.skillsByTrack.get(fallbackTrack) ?? [];
    const siblingConcrete = sibling.filter((sk) =>
      isConcreteSolvableItem(sk, getLinkedStepsForSkill(index, sk))
    );
    if (siblingConcrete.length > 0) return siblingConcrete;
  }
  return ownConcrete;
}

/**
 * Public-safe catalog metadata for the Student Diagnostic Setup screen.
 * Contains ONLY level/track names, unit numbers, and current academic period.
 */
export function getPublicDiagnosticCatalog() {
  const index = loadPrivateIndex();
  const currentPeriod = getCurrentAcademicPeriod();

  return {
    currentPeriod,
    tracks: index.dataset.tracks.map((t) => {
      const concreteSkills = getConcreteSkillsForTrack(index, t.track);
      const effectivePool = concreteSkills.length > 0 ? concreteSkills : index.skillsByTrack.get(t.track) ?? [];
      const effectiveUnits = Array.from(new Set(effectivePool.map((s) => s.unit))).sort((a, b) => a - b);
      const termUnits = getUnitsForTerm(t.track, effectiveUnits.length ? effectiveUnits : t.units, currentPeriod.term);
      const termSkillCount = effectivePool.filter((s) => termUnits.includes(s.unit)).length;
      const effectiveTermCount = Math.min(7, Math.max(termSkillCount, Math.min(4, effectivePool.length)));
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
  includeKbDrafts = false
): {
  queue: DiagnosticMasterSkill[];
  initialStepOffsetBySkill: Record<string, number>;
} {
  const rawTrackSkills = index.skillsByTrack.get(trackId) ?? [];
  const all = includeKbDrafts
    ? rawTrackSkills
    : getConcreteSkillsForTrack(index, trackId);
  if (all.length === 0) return { queue: [], initialStepOffsetBySkill: {} };

  const allUnits = Array.from(new Set(all.map((s) => s.unit))).sort((a, b) => a - b);
  const bucketKey = `${trackId}::${scope === 'unit' ? `U${selectedUnit}` : resolvedTerm}${includeKbDrafts ? '::edu' : ''}`;
  const { skillExposure, stepExposure, lastFirstSkillId } = getRecentExposureMaps(bucketKey);

  // Determine eligible skill pool
  let eligible: DiagnosticMasterSkill[];
  if (scope === 'unit' && selectedUnit !== null) {
    eligible = all.filter((s) => s.unit === selectedUnit);
    if (eligible.length === 0) eligible = [...all];
  } else if (scope === 'term' && resolvedTerm !== 'all') {
    const termUnits = getUnitsForTerm(trackId, allUnits, resolvedTerm);
    eligible = all.filter((s) => termUnits.includes(s.unit));
    // Ensure small tracks (e.g. 4 total skills) still get at least 3–4 skills
    if (eligible.length < Math.min(4, all.length)) {
      const remaining = all.filter((s) => !eligible.some((e) => e.skillId === s.skillId));
      eligible = [...eligible, ...remaining.slice(0, Math.min(4, all.length) - eligible.length)];
    }
  } else {
    eligible = [...all];
  }

  let selectedSkills: DiagnosticMasterSkill[];

  if (scope === 'full' || scope === 'unit') {
    // Full year or single unit: include all skills in scope, but randomize ordering gently per user
    selectedSkills = [...eligible];
  } else {
    // Stratified anti-collision sampling across units for 'term' and 'quick' modes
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
          // Slight bonus for skills that have multiple real exam steps (more per-user variety!)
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

  // Order questions in two gentle difficulty bands (foundational first, then integrative),
  // cryptographically shuffled inside each band so two students never share the same sequence!
  const sortedByDepth = [...selectedSkills].sort(
    (a, b) => a.topoDepth - b.topoDepth || a.unit - b.unit || a.order - b.order
  );
  const splitIdx = Math.ceil(sortedByDepth.length / 2);
  const firstBand = cryptoShuffle(sortedByDepth.slice(0, splitIdx));
  const secondBand = cryptoShuffle(sortedByDepth.slice(splitIdx));
  let finalQueue = [...firstBand, ...secondBand];

  // Guarantee Question #1 is different from the immediately preceding student when possible
  if (finalQueue.length > 1 && lastFirstSkillId && finalQueue[0].skillId === lastFirstSkillId) {
    const swapCandidates = finalQueue
      .map((sk, i) => ({ sk, i }))
      .filter((x) => x.i > 0 && x.sk.skillId !== lastFirstSkillId);
    if (swapCandidates.length > 0) {
      const pick = swapCandidates[crypto.randomInt(0, Math.min(3, swapCandidates.length))];
      const tmp = finalQueue[0];
      finalQueue[0] = finalQueue[pick.i];
      finalQueue[pick.i] = tmp;
    }
  }

  // Pre-assign a distinct exam exercise offset for every skill in this session
  const initialStepOffsetBySkill: Record<string, number> = {};
  const assignedStepIds: string[] = [];
  const localStepExposure = new Map(stepExposure);

  for (const sk of finalQueue) {
    const linkedSteps = getLinkedStepsForSkill(index, sk);
    const offset = pickAntiCollisionStepOffset(linkedSteps, resolvedTerm, localStepExposure);
    initialStepOffsetBySkill[sk.skillId] = offset;
    const chosenStep = linkedSteps[offset];
    if (chosenStep) {
      assignedStepIds.push(chosenStep.stepId);
      localStepExposure.set(chosenStep.stepId, (localStepExposure.get(chosenStep.stepId) ?? 0) + 10);
    }
  }

  recordRecentAssignment(
    bucketKey,
    finalQueue.map((s) => s.skillId),
    assignedStepIds
  );

  return { queue: finalQueue, initialStepOffsetBySkill };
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
  };
}

function getActiveItemContext(index: DiagnosticIndex, session: ServerDiagnosticSession) {
  const skillId = session.queueSkillIds[session.currentIndex];
  if (!skillId) return null;
  const skill = index.skillById.get(skillId);
  if (!skill) return null;

  const linkedSteps = getLinkedStepsForSkill(index, skill);
  const activeStep =
    linkedSteps.length > 0 ? linkedSteps[session.runtime.altStepOffset % linkedSteps.length] : null;

  const prompt = activeStep
    ? {
        stepId: activeStep.stepId,
        sourceLabelAr: activeStep.sourceAr,
        points: activeStep.points,
        titleAr: activeStep.titleAr,
        statementAr: activeStep.statementAr,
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

function buildSanitizedReport(index: DiagnosticIndex, session: ServerDiagnosticSession) {
  let demonstrated = 0;
  let assisted = 0;
  let misconception = 0;
  let prereqGap = 0;
  let tested = 0;

  for (const sid of session.queueSkillIds) {
    const out = session.outcomes[sid];
    if (!out || out.state === 'untested') continue;
    tested += 1;
    if (out.state === 'demonstrated') demonstrated += 1;
    else if (out.state === 'assisted_practice') assisted += 1;
    else if (out.state === 'misconception_confirmed' || out.state === 'insufficient_evidence')
      misconception += 1;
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
    noteAr: string;
    prereqNeededAr: string | null;
    alternativeTipAr: string | null;
  }> = [];

  for (const out of Object.values(session.outcomes)) {
    if (out.state === 'demonstrated' || out.state === 'untested') continue;
    const skill = index.skillById.get(out.skillId);
    if (!skill) continue;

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
      noteAr:
        out.state === 'prereq_gap'
          ? (out.backtrackRationaleAr || backtrack?.rationaleAr || 'راجع القاعدة السابقة أولاً ثم أعد التطبيق.')
          : misc?.analysisAndCounterexampleAr ||
            (out.state === 'assisted_practice'
              ? 'أنجزت التمرين بمساعدة؛ أعد حله بمفردك غداً لتثبيته.'
              : 'راجع القاعدة الأساسية وأعد تطبيقاً مشابهاً بمفردك.'),
      prereqNeededAr:
        out.state === 'prereq_gap' && backtrack
          ? `${backtrack.sourcePrereqNameAr} (${backtrack.sourceTrack})`
          : null,
      alternativeTipAr: misc?.alternativeExplanationsAr || null,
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
    noteAr: item.noteAr,
    prereqNeededAr: item.prereqNeededAr,
    alternativeTipAr: item.alternativeTipAr,
  }));

  const allItems = session.queueSkillIds.map((sid, idx) => {
    const sk = index.skillById.get(sid);
    const out = session.outcomes[sid];
    const st: DiagnosticStateCode = out?.state ?? 'untested';
    const meta = STATE_META[st];
    return {
      index: idx + 1,
      titleAr: sk?.skillNameAr || `تمرين ${idx + 1}`,
      unit: sk?.unit ?? 1,
      domainAr: sk?.domainAr || '',
      statusCode: st,
      statusLabelAr: meta.labelAr,
      statusShortAr: meta.shortAr,
      statusTone: meta.tone,
      hintsUsed: out?.hintsUsed ?? 0,
    };
  });

  const endMs = session.completedAt ?? Date.now();
  const durationMinutes = Math.max(1, Math.round((endMs - session.startedAt) / 60000));

  return {
    studentName: session.studentName,
    completedAt: session.completedAt,
    durationMinutes,
    summary: {
      total: session.queueSkillIds.length,
      tested,
      untested: Math.max(0, session.queueSkillIds.length - tested),
      demonstrated,
      assisted,
      misconception,
      prereqGap,
    },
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

  if (session.completedAt) {
    return {
      sessionToken: session.token,
      variantCode: session.variantCode,
      termLabelAr: session.termLabelAr,
      screen: 'report' as const,
      studentName: session.studentName,
      track: session.track,
      trackLabelAr: trackMeta ? `${trackMeta.grade}${trackMeta.streamAr ? ` · ${trackMeta.streamAr}` : ''}` : session.track,
      totalQuestions: session.queueSkillIds.length,
      currentIndex: session.currentIndex,
      progressPips,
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
    trackLabelAr: trackMeta ? `${trackMeta.grade}${trackMeta.streamAr ? ` · ${trackMeta.streamAr}` : ''}` : session.track,
    totalQuestions: session.queueSkillIds.length,
    currentIndex: session.currentIndex,
    progressPips,
    currentItem: {
      questionNumber: session.currentIndex + 1,
      lessonTitleAr: skill.skillNameAr,
      unit: skill.unit,
      domainAr: skill.domainAr,
      phase,
      sourceLabelAr: prompt.sourceLabelAr,
      primaryDiagnosticSource: skill.primaryDiagnosticSource,
      isKbDraftStub: !isConcreteSolvableItem(skill, linkedSteps),
      points: prompt.points,
      titleAr: prompt.titleAr,
      statementAr: sanitizeStudentPrompt(
        rt.useIsolatedGivens && prompt.isolatedEntryGivensAr
          ? prompt.isolatedEntryGivensAr
          : prompt.statementAr
      ),
      hasFigure: prompt.hasFigure,
      actionVerbAr: prompt.actionVerbAr,
      cascadeRisk: prompt.cascadeRisk && Boolean(prompt.isolatedEntryGivensAr),
      useIsolatedGivens: rt.useIsolatedGivens,
      altCount: linkedSteps.length,
      altIndex: linkedSteps.length > 0 ? (rt.altStepOffset % linkedSteps.length) + 1 : 1,
      feedback: rt.feedback,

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

  const includeKbDrafts = params.includeKbDrafts === true;
  const availablePool = includeKbDrafts
    ? index.skillsByTrack.get(trackMeta.track) ?? []
    : getConcreteSkillsForTrack(index, trackMeta.track);
  const availableUnits = Array.from(new Set(availablePool.map((s) => s.unit))).sort((a, b) => a - b);
  const unitSource = availableUnits.length > 0 ? availableUnits : trackMeta.units;

  const selectedUnit =
    scope === 'unit' && typeof params.selectedUnit === 'number' && unitSource.includes(params.selectedUnit)
      ? params.selectedUnit
      : unitSource[0] ?? null;
  const preferExamBacked = params.preferExamBacked !== false;

  const { queue, initialStepOffsetBySkill } = buildDiversePrivateQueue(
    index,
    trackMeta.track,
    scope,
    resolvedTerm,
    selectedUnit,
    preferExamBacked,
    includeKbDrafts
  );
  if (queue.length === 0) {
    throw new Error('لا توجد أسئلة متوفرة لهذا الاختيار.');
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
  | { action: 'submit_phase1'; answer?: string; hasDrawing?: boolean }
  | { action: 'rubric_phase1'; passed: boolean }
  | { action: 'submit_probe'; answer?: string }
  | { action: 'rubric_probe'; passed: boolean }
  | { action: 'submit_backtrack'; answer?: string }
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
      rt.phase1Answer = answer;

      const check = checkStudentResponseServer(answer, prompt.expectedAnswerAr, prompt.acceptedAlternativesAr);
      if (check.verdict === 'exact_match' && !hasDrawing) {
        recordOutcome(session, skill.skillId, prompt.stepId, {
          state: 'demonstrated',
          hintsUsed: 0,
          phase1Answer: answer,
        });
        rt.feedback = {
          tone: 'good',
          message: `أحسنت! إجابتك صحيحة تماماً (${check.matchedCandidate ?? prompt.expectedAnswerAr}) وبمفردك دون أي تلميح.`,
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
      if (payload.passed) {
        recordOutcome(session, skill.skillId, prompt.stepId, {
          state: 'demonstrated',
          hintsUsed: 0,
          phase1Answer: rt.phase1Answer,
        });
        rt.feedback = {
          tone: 'good',
          message: 'ممتاز! هذا الدرس متقن بمفردك.',
        };
        rt.phase = 'resolved';
      } else {
        recordOutcome(session, skill.skillId, prompt.stepId, {
          state: 'insufficient_evidence',
          hintsUsed: 0,
          phase1Answer: rt.phase1Answer,
        });
        rt.feedback = {
          tone: 'warn',
          message: 'خطأ واحد لا يكفي للحكم — جرّب هذا السؤال القصير لنتأكد إن كانت مجرد زلة حسابية أو قاعدة تحتاج مراجعة.',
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

export interface PaperStudentItem {
  questionNumber: number;
  lessonTitleAr: string;
  unit: number;
  domainAr: string;
  sourceLabelAr: string;
  titleAr: string;
  statementAr: string;
  isolatedEntryGivensAr: string | null;
  hasFigure: boolean;
  actionVerbAr: string;
  points: number | null;
}

export interface PaperEducatorItem {
  questionNumber: number;
  skillId: string;
  lessonTitleAr: string;
  unit: number;
  expectedAnswerAr: string;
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
}

export interface PaperDiagnosticPacket {
  variantCode: string;
  track: string;
  grade: string;
  cycle: 'Primary' | 'Middle' | 'High';
  cycleAr: string;
  trackLabelAr: string;
  termLabelAr: string;
  schoolYearAr: string;
  studentName: string;
  generatedAtIso: string;
  totalQuestions: number;
  studentItems: PaperStudentItem[];
  educatorItems: PaperEducatorItem[] | null;
}

export function generatePaperDiagnosticPacket(params: {
  studentName?: string;
  track: string;
  scope?: DiagnosticScopeMode;
  term?: RequestedTermCode;
  selectedUnit?: number | null;
  includeEducatorPack?: boolean;
  includeKbDrafts?: boolean;
}): PaperDiagnosticPacket {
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

  const includeEducatorPack = params.includeEducatorPack === true;
  const includeKbDrafts = includeEducatorPack && params.includeKbDrafts === true;

  const availablePool = includeKbDrafts
    ? index.skillsByTrack.get(trackMeta.track) ?? []
    : getConcreteSkillsForTrack(index, trackMeta.track);
  const availableUnits = Array.from(new Set(availablePool.map((s) => s.unit))).sort((a, b) => a - b);
  const unitSource = availableUnits.length > 0 ? availableUnits : trackMeta.units;

  const selectedUnit =
    scope === 'unit' && typeof params.selectedUnit === 'number' && unitSource.includes(params.selectedUnit)
      ? params.selectedUnit
      : unitSource[0] ?? null;

  const { queue, initialStepOffsetBySkill } = buildDiversePrivateQueue(
    index,
    trackMeta.track,
    scope,
    resolvedTerm,
    selectedUnit,
    true,
    includeKbDrafts
  );
  if (queue.length === 0) {
    throw new Error('لا توجد أسئلة متوفرة لهذا الاختيار.');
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

  queue.forEach((skill, idx) => {
    const linkedSteps = getLinkedStepsForSkill(index, skill);
    const offset = initialStepOffsetBySkill[skill.skillId] ?? 0;
    const activeStep = linkedSteps.length > 0 ? linkedSteps[offset % linkedSteps.length] : null;

    const rawStatement = activeStep
      ? activeStep.statementAr
      : skill.phase1InitialDiagnostic.statementAr;
    const rawIsolated = activeStep
      ? activeStep.isolatedEntryGivensAr
      : skill.phase1InitialDiagnostic.isolatedEntryGivensAr;
    const cascadeRisk = activeStep
      ? activeStep.cascadeRisk
      : skill.phase1InitialDiagnostic.cascadeRisk;

    studentItems.push({
      questionNumber: idx + 1,
      lessonTitleAr: skill.skillNameAr,
      unit: skill.unit,
      domainAr: skill.domainAr,
      sourceLabelAr: activeStep ? activeStep.sourceAr : skill.phase1InitialDiagnostic.sourceLabelAr,
      titleAr: activeStep
        ? activeStep.titleAr
        : skill.phase1InitialDiagnostic.titleAr || skill.skillNameAr,
      statementAr: sanitizeStudentPrompt(rawStatement),
      isolatedEntryGivensAr:
        cascadeRisk && rawIsolated?.trim() ? sanitizeStudentPrompt(rawIsolated) : null,
      hasFigure: activeStep ? activeStep.hasFigure : false,
      actionVerbAr: activeStep ? activeStep.actionVerbAr : '',
      points: activeStep ? activeStep.points : skill.phase1InitialDiagnostic.points,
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

      educatorItems.push({
        questionNumber: idx + 1,
        skillId: skill.skillId,
        lessonTitleAr: skill.skillNameAr,
        unit: skill.unit,
        expectedAnswerAr: activeStep
          ? activeStep.expectedAnswerAr
          : skill.phase1InitialDiagnostic.expectedAnswerAr,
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
      });
    }
  });

  return {
    variantCode: `P-${generateVariantCode()}`,
    track: trackMeta.track,
    grade: trackMeta.grade,
    cycle: trackMeta.cycle,
    cycleAr: trackMeta.cycleAr,
    trackLabelAr: `${trackMeta.grade}${trackMeta.streamAr ? ` · ${trackMeta.streamAr}` : ''}`,
    termLabelAr,
    schoolYearAr: autoPeriod.schoolYearAr,
    studentName: (params.studentName || '').trim().slice(0, 80),
    generatedAtIso: new Date().toISOString(),
    totalQuestions: studentItems.length,
    studentItems,
    educatorItems: includeEducatorPack ? educatorItems : null,
  };
}


