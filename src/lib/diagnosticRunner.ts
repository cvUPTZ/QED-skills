// ============================================================================
// QED Educator Studio Diagnostic Runner Engine (Authenticated Studio Only)
// ============================================================================

export const DIAGNOSTIC_RUNNER_API_PATH = '/api/educator/diagnostic-dataset';

export const DIAGNOSTIC_SESSION_STORAGE_KEY = 'qed_student_diagnostic_session_v1';

export type DiagnosticStateCode =
  | 'untested'
  | 'demonstrated'
  | 'insufficient_evidence'
  | 'misconception_confirmed'
  | 'prereq_gap'
  | 'assisted_practice';

export type DiagnosticScopeMode = 'quick' | 'unit' | 'full';

export interface DiagnosticRuleStateMeta {
  code: DiagnosticStateCode;
  labelAr: string;
}

export interface DiagnosticTrackMeta {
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

export interface DiagnosticHintItem {
  level: number;
  role: string;
  textAr: string;
}

export interface Phase1InitialDiagnostic {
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

export interface Phase2DiscriminatingProbe {
  durationMin: number;
  hintsAllowed: number;
  promptAr: string;
  expectedAnswerAr: string;
  commonTrapAr: string;
  errorCategory: string;
  misconceptionId: string | null;
}

export interface Phase3RemediationAndTransfer {
  activityId: string;
  assistedNeqMastery: boolean;
  hints: DiagnosticHintItem[];
  independentTransferTask: {
    hintsAllowed: number;
    promptAr: string;
  };
}

export interface DiagnosticMasterSkill {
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
  primaryDiagnosticSource: 'real_exam_sympy' | 'kb_probe' | string;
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

export interface RealExamDiagnosticStep {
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

export interface DagBacktrackRoute {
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

export interface MisconceptionRecord {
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

export interface DiagnosticRunnerDataset {
  schemaVersion: string;
  kbVersion: string;
  examsVersion: string;
  qaGate: string;
  diagnosticRules: {
    states: DiagnosticRuleStateMeta[];
    guardrails: {
      singleErrorRule: string;
      assistedNeqMastery: boolean;
      independentMasteryRequiresZeroHints: boolean;
      cascadeIsolationEnabled: boolean;
      learningPathOrder: string;
    };
    urgencyWeights: Record<string, number>;
  };
  stats: {
    levelsCount: number;
    tracksCount: number;
    totalSkills: number;
    examBackedSkills: number;
    kbOnlySkills: number;
    totalRealExamExercises: number;
    totalRealExamSteps: number;
    totalDagBacktrackRoutes: number;
    totalMisconceptions: number;
    pendingKbSyncCount: number;
    invalidForeignKeyCount: number;
  };
  tracks: DiagnosticTrackMeta[];
  diagnosticMaster: DiagnosticMasterSkill[];
  realExamDiagnosticBank: RealExamDiagnosticStep[];
  dagBacktrackRoutes: DagBacktrackRoute[];
  misconceptionsBank: MisconceptionRecord[];
}

export interface DiagnosticRunnerIndex {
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

export interface SkillDiagnosticOutcome {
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
  exerciseId: string | null;
  usedIsolatedGivens: boolean;
  updatedAt: number;
}

export interface PersistedDiagnosticSession {
  studentName: string;
  track: string;
  scope: DiagnosticScopeMode;
  selectedUnit: number | null;
  preferExamBacked: boolean;
  queueSkillIds: string[];
  currentIndex: number;
  outcomes: Record<string, SkillDiagnosticOutcome>;
  startedAt: number;
  completedAt: number | null;
}

export const DIAGNOSTIC_STATE_META: Record<
  DiagnosticStateCode,
  { labelAr: string; shortAr: string; masteryScore: number; tone: 'green' | 'amber' | 'violet' | 'crimson' | 'neutral' }
> = {
  untested: {
    labelAr: 'لم يُفحص بعد',
    shortAr: 'لم يُفحص',
    masteryScore: 0.5,
    tone: 'neutral',
  },
  demonstrated: {
    labelAr: 'متقن بمفرده',
    shortAr: 'متقن',
    masteryScore: 0.9,
    tone: 'green',
  },
  assisted_practice: {
    labelAr: 'أنجزه بتلميح (يحتاج تثبيتاً)',
    shortAr: 'بتلميح',
    masteryScore: 0.62,
    tone: 'amber',
  },
  insufficient_evidence: {
    labelAr: 'خطأ أول — قيد التحقق',
    shortAr: 'قيد التحقق',
    masteryScore: 0.48,
    tone: 'violet',
  },
  misconception_confirmed: {
    labelAr: 'خلط في هذا الدرس',
    shortAr: 'يحتاج مراجعة',
    masteryScore: 0.25,
    tone: 'crimson',
  },
  prereq_gap: {
    labelAr: 'نقص في قاعدة سابقة',
    shortAr: 'قاعدة سابقة',
    masteryScore: 0.18,
    tone: 'crimson',
  },
};

export const HINT_ROLE_LABELS_AR: Record<string, string> = {
  attention: '1. أين تنتبه أولاً',
  tool_selection: '2. ما القاعدة المناسبة',
  next_step: '3. كيف تواصل الحل',
  parallel_model: '4. مثال قريب منه',
};

let cachedIndexPromise: Promise<DiagnosticRunnerIndex> | null = null;
let cachedTokenKey = '';

export function loadDiagnosticRunnerIndex(educatorToken?: string): Promise<DiagnosticRunnerIndex> {
  const token = (educatorToken || '').trim();
  if (cachedIndexPromise && cachedTokenKey === token) return cachedIndexPromise;
  cachedTokenKey = token;
  cachedIndexPromise = fetch(DIAGNOSTIC_RUNNER_API_PATH, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`تعذّر تحميل بيانات الاستوديو (HTTP ${res.status})`);
      }
      const dataset = (await res.json()) as DiagnosticRunnerDataset;
      return buildDiagnosticRunnerIndex(dataset);
    })
    .catch((err) => {
      cachedIndexPromise = null;
      cachedTokenKey = '';
      throw err;
    });
  return cachedIndexPromise;
}

export function buildDiagnosticRunnerIndex(dataset: DiagnosticRunnerDataset): DiagnosticRunnerIndex {
  const trackById = new Map<string, DiagnosticTrackMeta>();
  for (const t of dataset.tracks) {
    trackById.set(t.track, t);
  }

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

  return {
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
}

/**
 * Builds an ordered diagnostic skill queue for the chosen level/track and scope.
 * - 'quick': balanced 8-skill stratified sample spanning units & domains (exam-backed first)
 * - 'unit': all skills in the selected curriculum unit
 * - 'full': all skills in the track (optionally prioritizing exam-backed skills first)
 */
export function buildDiagnosticQueue(
  index: DiagnosticRunnerIndex,
  trackId: string,
  scope: DiagnosticScopeMode,
  selectedUnit: number | null,
  preferExamBacked: boolean
): DiagnosticMasterSkill[] {
  const all = index.skillsByTrack.get(trackId) ?? [];
  if (all.length === 0) return [];

  if (scope === 'unit' && selectedUnit !== null) {
    const inUnit = all.filter((s) => s.unit === selectedUnit);
    if (preferExamBacked) {
      return [...inUnit].sort(
        (a, b) =>
          (b.examStepCount > 0 ? 1 : 0) - (a.examStepCount > 0 ? 1 : 0) ||
          a.topoDepth - b.topoDepth ||
          a.order - b.order
      );
    }
    return inUnit;
  }

  if (scope === 'full') {
    if (!preferExamBacked) return [...all];
    return [...all].sort(
      (a, b) =>
        (b.examStepCount > 0 ? 1 : 0) - (a.examStepCount > 0 ? 1 : 0) ||
        a.unit - b.unit ||
        a.topoDepth - b.topoDepth
    );
  }

  // 'quick' stratified diagnostic: aim for 8 representative skills across units & domains
  const targetCount = Math.min(8, all.length);
  const candidates = preferExamBacked
    ? [
        ...all.filter((s) => s.examStepCount > 0),
        ...all.filter((s) => s.examStepCount === 0),
      ]
    : [...all];

  const picked: DiagnosticMasterSkill[] = [];
  const pickedIds = new Set<string>();
  const byUnit = new Map<number, DiagnosticMasterSkill[]>();

  for (const s of candidates) {
    const arr = byUnit.get(s.unit) ?? [];
    arr.push(s);
    byUnit.set(s.unit, arr);
  }

  const unitKeys = Array.from(byUnit.keys()).sort((a, b) => a - b);
  let round = 0;
  while (picked.length < targetCount && round < 10) {
    let addedInRound = false;
    for (const u of unitKeys) {
      if (picked.length >= targetCount) break;
      const bucket = byUnit.get(u) ?? [];
      const item = bucket[round];
      if (item && !pickedIds.has(item.skillId)) {
        picked.push(item);
        pickedIds.add(item.skillId);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }

  return picked.sort((a, b) => a.unit - b.unit || a.topoDepth - b.topoDepth || a.order - b.order);
}

/**
 * Normalizes Arabic/French/Latin math strings for fair automatic answer matching.
 */
export function normalizeMathResponse(raw: string): string {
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

/**
 * Evaluates a student's response against expectedAnswerAr & acceptedAlternativesAr.
 * Returns:
 *  - 'exact_match': high-confidence match -> can mark demonstrated automatically
 *  - 'needs_rubric': open-ended proof or partial wording -> student/teacher verifies against official SymPy solution
 */
export function checkStudentResponse(
  studentInput: string,
  expectedAnswerAr: string,
  acceptedAlternativesAr?: string
): { verdict: 'exact_match' | 'needs_rubric'; matchedCandidate?: string } {
  const normInput = compactMathToken(studentInput);
  if (!normInput) return { verdict: 'needs_rubric' };

  // Also check right-hand side and the final non-empty step line for multi-step solutions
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

  // Ignore generic KB placeholder rubrics for auto-matching
  if (
    expectedAnswerAr.includes('تحقق مستقل (0 تلميحات)') ||
    expectedAnswerAr.length > 90
  ) {
    return { verdict: 'needs_rubric' };
  }

  const rawCandidates = [
    expectedAnswerAr,
    ...(acceptedAlternativesAr ? acceptedAlternativesAr.split(/[|؛;]/) : []),
  ]
    .map((s) => s.trim())
    .filter(Boolean);

  // Also extract right-hand side of equations like "21 + 4 = 25 أرنباً" -> "25"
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

export interface RemediationPathItem {
  skill: DiagnosticMasterSkill;
  outcome: SkillDiagnosticOutcome;
  urgencyWeight: number;
  misconception: MisconceptionRecord | null;
  backtrackRoutes: DagBacktrackRoute[];
}

/**
 * Orders non-demonstrated skills strictly according to QED guardrail:
 * ascending_topoDepth_then_urgency
 */
export function buildOrderedRemediationPath(
  index: DiagnosticRunnerIndex,
  outcomes: Record<string, SkillDiagnosticOutcome>
): RemediationPathItem[] {
  const weights = index.dataset.diagnosticRules.urgencyWeights;
  const items: RemediationPathItem[] = [];

  for (const outcome of Object.values(outcomes)) {
    if (outcome.state === 'demonstrated' || outcome.state === 'untested') continue;
    const skill = index.skillById.get(outcome.skillId);
    if (!skill) continue;

    const urgencyWeight = weights[outcome.state] ?? 5;
    const misconception = outcome.confirmedMisconceptionId
      ? index.misconceptionById.get(outcome.confirmedMisconceptionId) ?? null
      : (index.misconceptionsBySkillId.get(skill.skillId)?.[0] ?? null);
    const backtrackRoutes = index.backtracksByTargetSkill.get(skill.skillId) ?? [];

    items.push({
      skill,
      outcome,
      urgencyWeight,
      misconception,
      backtrackRoutes,
    });
  }

  return items.sort(
    (a, b) =>
      a.skill.topoDepth - b.skill.topoDepth ||
      a.urgencyWeight - b.urgencyWeight ||
      a.skill.unit - b.skill.unit ||
      a.skill.order - b.skill.order
  );
}

/**
 * Converts diagnostic outcomes into QED Studio mastery probabilities (0.0 -> 1.0)
 * including any backtracked prerequisite skills that were explicitly checked.
 */
export function convertDiagnosticToMasteryPatch(
  outcomes: Record<string, SkillDiagnosticOutcome>
): Record<string, number> {
  const patch: Record<string, number> = {};
  for (const out of Object.values(outcomes)) {
    if (out.state === 'untested') continue;
    patch[out.skillId] = DIAGNOSTIC_STATE_META[out.state].masteryScore;
    if (out.backtrackCheckedSkillId && out.backtrackPassed !== null) {
      patch[out.backtrackCheckedSkillId] = out.backtrackPassed ? 0.88 : 0.22;
    }
  }
  return patch;
}

export function loadPersistedDiagnosticSession(): PersistedDiagnosticSession | null {
  try {
    const raw = localStorage.getItem(DIAGNOSTIC_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedDiagnosticSession;
    if (!parsed || !parsed.track || !Array.isArray(parsed.queueSkillIds)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function savePersistedDiagnosticSession(session: PersistedDiagnosticSession): void {
  try {
    localStorage.setItem(DIAGNOSTIC_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function clearPersistedDiagnosticSession(): void {
  try {
    localStorage.removeItem(DIAGNOSTIC_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}
