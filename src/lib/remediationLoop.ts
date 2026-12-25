/**
 * QED Diagnostic Charter — Priority 3
 * Closed-Loop Prerequisite-First Remediation Plan & 3–7 Day Delayed Retention Scheduler.
 *
 * Pure TypeScript module persisted in localStorage (`qed_remediation_loop_v1`).
 */

export const REMEDIATION_LOOP_STORAGE_KEY = 'qed_remediation_loop_v1';
export const DELAYED_RETENTION_DAYS = 4; // Within the 3–7 day delayed retention window
const DAY_MS = 24 * 60 * 60 * 1000;

export interface DiagnosticSkillOutcomeInput {
  skillId: string;
  titleAr: string;
  state: string;
  prereqTitleAr?: string | null;
  prereqTrack?: string | null;
  delayedRetentionCheckAr?: string | null;
  transferPromptAr?: string | null;
}

export interface RemediationStepItem {
  skillId: string;
  titleAr: string;
  priority: 1 | 2 | 3;
  reasonAr: string;
  prerequisiteFirst: boolean;
  prereqLabelAr?: string | null;
  status: 'pending' | 'practiced' | 'retained';
}

export interface RetentionCheckItem {
  id: string;
  track: string;
  skillId: string;
  titleAr: string;
  promptAr: string;
  dueAtIso: string;
  createdAtIso: string;
  completedAtIso: string | null;
}

export interface InsufficientEvidenceItem {
  skillId: string;
  titleAr: string;
  noteAr: string;
}

export interface StoredTrackRemediationPlan {
  track: string;
  updatedAtIso: string;
  steps: RemediationStepItem[];
  insufficientEvidence: InsufficientEvidenceItem[];
}

export interface StoredRemediationState {
  version: 1;
  tracks: Record<string, StoredTrackRemediationPlan>;
  retentionChecks: RetentionCheckItem[];
}

export interface SaveRemediationSessionResult {
  plan: RemediationStepItem[];
  insufficientEvidence: InsufficientEvidenceItem[];
  scheduledChecks: RetentionCheckItem[];
  state: StoredRemediationState;
}

function normalizeState(rawState: string): string {
  return String(rawState || '')
    .trim()
    .toLowerCase();
}

function isPrereqGapState(state: string): boolean {
  const s = normalizeState(state);
  return s === 'prereq_gap' || s === 'prerequisite_gap';
}

function isMisconceptionState(state: string): boolean {
  const s = normalizeState(state);
  return s === 'misconception_confirmed' || s === 'misconception';
}

function isAssistedPracticeState(state: string): boolean {
  const s = normalizeState(state);
  return s === 'assisted_practice' || s === 'assisted';
}

export function isInsufficientEvidenceState(state: string): boolean {
  const s = normalizeState(state);
  return s === 'insufficient_evidence';
}

function isMasteredOrTransferPassedState(state: string): boolean {
  const s = normalizeState(state);
  return (
    s === 'demonstrated' ||
    s === 'mastered' ||
    s === 'transfer_passed' ||
    s === 'demonstrated_transfer' ||
    s === 'mastered_transfer' ||
    s === 'independent_mastery'
  );
}

function createEmptyState(): StoredRemediationState {
  return {
    version: 1,
    tracks: {},
    retentionChecks: [],
  };
}

function readRawStateFromStorage(): StoredRemediationState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createEmptyState();
  }
  try {
    const raw = window.localStorage.getItem(REMEDIATION_LOOP_STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as Partial<StoredRemediationState>;
    if (!parsed || typeof parsed !== 'object') return createEmptyState();
    return {
      version: 1,
      tracks: parsed.tracks && typeof parsed.tracks === 'object' ? parsed.tracks : {},
      retentionChecks: Array.isArray(parsed.retentionChecks) ? parsed.retentionChecks : [],
    };
  } catch {
    return createEmptyState();
  }
}

function writeRawStateToStorage(state: StoredRemediationState): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(REMEDIATION_LOOP_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-browsing errors gracefully
  }
}

function formatPrereqLabel(outcome: DiagnosticSkillOutcomeInput): string | null {
  const title = outcome.prereqTitleAr?.trim();
  const prereqTrack = outcome.prereqTrack?.trim();
  if (title && prereqTrack) {
    return `${title} (${prereqTrack})`;
  }
  if (title) {
    return title;
  }
  if (prereqTrack) {
    return `متطلب قبلي من مسار ${prereqTrack}`;
  }
  return null;
}

/**
 * Extracts `insufficient_evidence` outcomes separately so the UI can flag them
 * without prescribing an unjustified long remediation plan (QED Charter Rule 3).
 */
export function extractInsufficientEvidenceItems(
  outcomes: DiagnosticSkillOutcomeInput[]
): InsufficientEvidenceItem[] {
  const seen = new Set<string>();
  const items: InsufficientEvidenceItem[] = [];

  for (const outcome of outcomes) {
    if (!isInsufficientEvidenceState(outcome.state)) continue;
    if (seen.has(outcome.skillId)) continue;
    seen.add(outcome.skillId);
    items.push({
      skillId: outcome.skillId,
      titleAr: outcome.titleAr,
      noteAr:
        'أدلة غير كافية للحكم التشخيصي — يُوصى ببند تحقّق قصير إضافي بدلاً من فرض خطة معالجة طويلة.',
    });
  }

  return items;
}

/**
 * Strictly enforces QED Diagnostic Charter Rule 3:
 * - Priority 1: `prereq_gap` — remediate prerequisite BEFORE grade skill (`prerequisiteFirst: true`).
 * - Priority 2: `misconception_confirmed` — targeted misconception correction (`prerequisiteFirst: false`).
 * - Priority 3: `assisted_practice` — NOT mastery! Requires independent practice without hints.
 * - `insufficient_evidence` is excluded from the remediation plan and flagged separately.
 */
export function buildPrerequisiteFirstPlan(
  _track: string,
  outcomes: DiagnosticSkillOutcomeInput[]
): RemediationStepItem[] {
  const bestBySkill = new Map<string, { item: RemediationStepItem; order: number }>();

  outcomes.forEach((outcome, index) => {
    const state = outcome.state;
    if (isInsufficientEvidenceState(state)) {
      return;
    }

    let step: RemediationStepItem | null = null;

    if (isPrereqGapState(state)) {
      const prereqLabel = formatPrereqLabel(outcome);
      step = {
        skillId: outcome.skillId,
        titleAr: outcome.titleAr,
        priority: 1,
        prerequisiteFirst: true,
        prereqLabelAr: prereqLabel,
        reasonAr: prereqLabel
          ? `فجوة في المتطلب القبلي: يجب معالجة «${prereqLabel}» أولاً قبل العودة إلى مهارة المستوى الحالي.`
          : 'فجوة في المتطلب القبلي: يجب تثبيت المتطلب الأساسي أولاً قبل معالجة مهارة المستوى الحالي.',
        status: 'pending',
      };
    } else if (isMisconceptionState(state)) {
      step = {
        skillId: outcome.skillId,
        titleAr: outcome.titleAr,
        priority: 2,
        prerequisiteFirst: false,
        prereqLabelAr: null,
        reasonAr:
          'تصوّر خاطئ مؤكد: يتطلّب تفكيك الخطأ المنهجي ثم إعادة التطبيق على مثال جديد مستقل.',
        status: 'pending',
      };
    } else if (isAssistedPracticeState(state)) {
      step = {
        skillId: outcome.skillId,
        titleAr: outcome.titleAr,
        priority: 3,
        prerequisiteFirst: false,
        prereqLabelAr: null,
        reasonAr:
          'بمساعدة — يحتاج ممارسة مستقلة بدون تلميحات (لا يُعدّ إتقاناً بعد).',
        status: 'pending',
      };
    }

    if (!step) return;

    const existing = bestBySkill.get(outcome.skillId);
    if (!existing || step.priority < existing.item.priority) {
      bestBySkill.set(outcome.skillId, { item: step, order: index });
    }
  });

  return Array.from(bestBySkill.values())
    .sort((a, b) => {
      if (a.item.priority !== b.item.priority) {
        return a.item.priority - b.item.priority;
      }
      return a.order - b.order;
    })
    .map((entry) => entry.item);
}

/**
 * Persists the prerequisite-first remediation plan for a track and schedules
 * 3–7 day delayed retention checks (`now + 4 days`) for mastered/transfer-passed skills.
 */
export function saveSessionToRemediationLoop(
  track: string,
  outcomes: DiagnosticSkillOutcomeInput[],
  nowMs: number = Date.now()
): SaveRemediationSessionResult {
  const normalizedTrack = track.trim() || 'default';
  const nowIso = new Date(nowMs).toISOString();
  const dueAtIso = new Date(nowMs + DELAYED_RETENTION_DAYS * DAY_MS).toISOString();

  const state = readRawStateFromStorage();
  const plan = buildPrerequisiteFirstPlan(normalizedTrack, outcomes);
  const insufficientEvidence = extractInsufficientEvidenceItems(outcomes);

  state.tracks[normalizedTrack] = {
    track: normalizedTrack,
    updatedAtIso: nowIso,
    steps: plan,
    insufficientEvidence,
  };

  const scheduledChecks: RetentionCheckItem[] = [];
  const seenMastered = new Set<string>();

  for (const outcome of outcomes) {
    if (!isMasteredOrTransferPassedState(outcome.state)) continue;
    if (seenMastered.has(outcome.skillId)) continue;
    seenMastered.add(outcome.skillId);

    const promptAr =
      outcome.delayedRetentionCheckAr?.trim() ||
      outcome.transferPromptAr?.trim() ||
      `فحص احتفاظ مؤجّل لمهارة «${outcome.titleAr}»: أنجز مسألة مكافئة بشكل مستقل دون تلميحات للتحقّق من ثبات التعلّم.`;

    const existingPendingIndex = state.retentionChecks.findIndex(
      (check) =>
        check.track === normalizedTrack &&
        check.skillId === outcome.skillId &&
        check.completedAtIso === null
    );

    if (existingPendingIndex >= 0) {
      const updatedCheck: RetentionCheckItem = {
        ...state.retentionChecks[existingPendingIndex],
        titleAr: outcome.titleAr,
        promptAr,
      };
      state.retentionChecks[existingPendingIndex] = updatedCheck;
      scheduledChecks.push(updatedCheck);
    } else {
      const newCheck: RetentionCheckItem = {
        id: `ret_${normalizedTrack}_${outcome.skillId}_${nowMs}`,
        track: normalizedTrack,
        skillId: outcome.skillId,
        titleAr: outcome.titleAr,
        promptAr,
        dueAtIso,
        createdAtIso: nowIso,
        completedAtIso: null,
      };
      state.retentionChecks.push(newCheck);
      scheduledChecks.push(newCheck);
    }
  }

  writeRawStateToStorage(state);

  return {
    plan,
    insufficientEvidence,
    scheduledChecks,
    state,
  };
}

/**
 * Retrieves the stored remediation state. When `track` is supplied, returns
 * a scoped view containing only that track's remediation plan and retention checks.
 */
export function getStoredRemediationState(track?: string): StoredRemediationState {
  const fullState = readRawStateFromStorage();
  if (!track) {
    return fullState;
  }

  const normalizedTrack = track.trim();
  const trackRecord = fullState.tracks[normalizedTrack];
  return {
    version: 1,
    tracks: trackRecord ? { [normalizedTrack]: trackRecord } : {},
    retentionChecks: fullState.retentionChecks.filter(
      (check) => check.track === normalizedTrack
    ),
  };
}

/**
 * Returns all incomplete delayed retention checks whose due date has arrived.
 */
export function getDueRetentionChecks(nowMs: number = Date.now()): RetentionCheckItem[] {
  const state = readRawStateFromStorage();
  return state.retentionChecks
    .filter((check) => {
      if (check.completedAtIso !== null) return false;
      const dueMs = Date.parse(check.dueAtIso);
      return Number.isFinite(dueMs) && dueMs <= nowMs;
    })
    .sort((a, b) => Date.parse(a.dueAtIso) - Date.parse(b.dueAtIso));
}

/**
 * Marks a scheduled retention check as completed and closes the loop by marking
 * any matching remediation step as `retained`.
 */
export function markRetentionCompleted(
  id: string,
  nowMs: number = Date.now()
): StoredRemediationState {
  const state = readRawStateFromStorage();
  const completedAtIso = new Date(nowMs).toISOString();
  let matchedCheck: RetentionCheckItem | null = null;

  state.retentionChecks = state.retentionChecks.map((check) => {
    if (check.id !== id) return check;
    matchedCheck = {
      ...check,
      completedAtIso,
    };
    return matchedCheck;
  });

  if (matchedCheck) {
    const checkRef: RetentionCheckItem = matchedCheck;
    const trackPlan = state.tracks[checkRef.track];
    if (trackPlan) {
      trackPlan.steps = trackPlan.steps.map((step) =>
        step.skillId === checkRef.skillId ? { ...step, status: 'retained' } : step
      );
      trackPlan.updatedAtIso = completedAtIso;
    }
  }

  writeRawStateToStorage(state);
  return state;
}
