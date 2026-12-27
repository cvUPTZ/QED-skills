import { deriveAllStatuses, type AdaptiveReport } from './engine.js';
import type {
  Adaptive4amBank,
  Item,
  PracticeExercise,
  PrerequisiteGraph,
  Response,
  SkillStatus,
} from './types.js';
import { detectPlaceholderText, filterStudentReadyItems } from './validator.js';

export const MAX_REMEDIATION_GAPS = 3;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const RETENTION_MIN_DAYS = 5;
export const RETENTION_TARGET_DAYS = 6;
export const RETENTION_MAX_DAYS = 7;

export interface RemediationTextbookRef {
  shortLabelAr: string;
  methodsPageNumber: number;
  methodsPageId: string;
  exercisesPageNumber: number;
  exercisesPageId: string;
}

export interface RemediationSchedule {
  day1DateIso: string;
  day3DateIso: string;
  retentionEarliestIso: string;
  retentionTargetIso: string;
  retentionLatestIso: string;
}

export interface RemediationGapPlan {
  rank: number;
  skillId: string;
  skillNameAr: string;
  isPrerequisiteForOtherGap: boolean;
  observedMistakeAr: string;
  workedExample: {
    problemAr: string;
    stepsAr: string[];
    finalAnswerAr: string;
  };
  practiceExercises: [PracticeExercise, PracticeExercise];
  textbookRef: RemediationTextbookRef;
  transferItemId: string;
  retentionItemId: string;
  schedule: RemediationSchedule;
}

export type RemediationBlockerCode =
  | 'MISSING_WORKED_EXAMPLE'
  | 'UNREVIEWED_WORKED_EXAMPLE'
  | 'PLACEHOLDER_CONTENT'
  | 'MISSING_PRACTICE_EXERCISES'
  | 'MISSING_TEXTBOOK_PAGE'
  | 'MISSING_TRANSFER_ITEM'
  | 'MISSING_RETENTION_ITEM'
  | 'MISSING_MISTAKE_DESCRIPTION';

export interface RemediationExportBlocker {
  skillId: string;
  code: RemediationBlockerCode;
  message: string;
}

export interface PrintableRemediationSheet {
  studentPseudoId: string;
  track: string;
  generatedAtIso: string;
  totalConfirmedGaps: number;
  gaps: RemediationGapPlan[];
  schedule: RemediationSchedule;
}

export type RemediationSheetResult =
  | { ok: true; sheet: PrintableRemediationSheet }
  | { ok: false; blockers: RemediationExportBlocker[] };

function toDateOnlyIso(epochMs: number): string {
  return new Date(epochMs).toISOString().slice(0, 10);
}

export function buildRemediationSchedule(baseEpochMs: number): RemediationSchedule {
  return {
    day1DateIso: toDateOnlyIso(baseEpochMs + 1 * DAY_MS),
    day3DateIso: toDateOnlyIso(baseEpochMs + 3 * DAY_MS),
    retentionEarliestIso: toDateOnlyIso(baseEpochMs + RETENTION_MIN_DAYS * DAY_MS),
    retentionTargetIso: toDateOnlyIso(baseEpochMs + RETENTION_TARGET_DAYS * DAY_MS),
    retentionLatestIso: toDateOnlyIso(baseEpochMs + RETENTION_MAX_DAYS * DAY_MS),
  };
}

export interface BuildRemediationSheetParams {
  report: AdaptiveReport;
  bank: Adaptive4amBank;
  studentPseudoId: string;
  nowMs: number;
  lookupTextbookRef: (skillId: string) => RemediationTextbookRef | null;
}

/**
 * Builds a parent-readable A4 remediation sheet covering at most 3 confirmed gaps,
 * ordered prerequisites-first. Strictly blocks export if ANY required content
 * (worked example, 2 practice exercises, textbook page, transfer/retention item,
 * or non-placeholder mistake description) is missing or contains placeholder text.
 */
export function buildRemediationSheet(
  params: BuildRemediationSheetParams
): RemediationSheetResult {
  const { report, bank, studentPseudoId, nowMs, lookupTextbookRef } = params;
  const schedule = buildRemediationSchedule(nowMs);
  const targetGapIds = report.confirmedGaps.slice(0, MAX_REMEDIATION_GAPS);
  const targetGapSet = new Set(targetGapIds);

  const nodeMap = new Map(bank.graph.nodes.map((n) => [n.skillId, n]));
  const miscMap = new Map((bank.misconceptions ?? []).map((m) => [m.id, m]));
  const workedMap = new Map((bank.workedExamples ?? []).map((w) => [w.skillId, w]));
  const readyItems = filterStudentReadyItems(bank.items, {
    graph: bank.graph,
    misconceptions: bank.misconceptions,
  });

  const blockers: RemediationExportBlocker[] = [];
  const gaps: RemediationGapPlan[] = [];

  for (let i = 0; i < targetGapIds.length; i++) {
    const skillId = targetGapIds[i];
    const node = nodeMap.get(skillId);
    const skillNameAr = node?.nameAr?.trim() || skillId;

    // 1. Observed mistake in plain parent-readable language
    const skillMiscEvents = report.observedMisconceptions.filter((m) => m.skillId === skillId);
    let observedMistakeAr = '';
    if (skillMiscEvents.length > 0) {
      const entry = miscMap.get(skillMiscEvents[0].misconceptionId);
      if (entry && entry.labelAr.trim() && entry.explanationAr.trim()) {
        observedMistakeAr = `${entry.labelAr.trim()}: ${entry.explanationAr.trim()}`;
      }
    }
    if (!observedMistakeAr) {
      observedMistakeAr = `تعثّر التلميذ أو اختار «لا أعرف» في مهارة «${skillNameAr}»، ما يستدعي مراجعة القاعدة الأساسية والتدرّب على تطبيقين بسيطين.`;
    }
    const mistakePh = detectPlaceholderText(observedMistakeAr);
    if (mistakePh) {
      blockers.push({
        skillId,
        code: 'PLACEHOLDER_CONTENT',
        message: `Skill ${skillId} mistake description contains placeholder text ("${mistakePh}").`,
      });
    }

    // 2. Real step-by-step worked example (reviewed, non-placeholder)
    const we = workedMap.get(skillId);
    if (!we || !we.problemAr?.trim() || !we.finalAnswerAr?.trim() || !we.stepsAr || we.stepsAr.length < 2) {
      blockers.push({
        skillId,
        code: 'MISSING_WORKED_EXAMPLE',
        message: `Skill ${skillId} is missing a complete step-by-step worked example (at least 2 steps).`,
      });
    } else {
      if (!we.reviewedBy?.trim()) {
        blockers.push({
          skillId,
          code: 'UNREVIEWED_WORKED_EXAMPLE',
          message: `Worked example for ${skillId} has no teacher review.`,
        });
      }
      const fields = [we.problemAr, we.finalAnswerAr, ...we.stepsAr];
      for (const f of fields) {
        const ph = detectPlaceholderText(f);
        if (ph) {
          blockers.push({
            skillId,
            code: 'PLACEHOLDER_CONTENT',
            message: `Worked example for ${skillId} contains placeholder text ("${ph}").`,
          });
        }
      }
    }

    // 3. Exactly 2 reviewed, non-placeholder practice exercises
    const exercises = (bank.practiceExercises ?? []).filter(
      (ex) =>
        ex.skillId === skillId &&
        Boolean(ex.promptAr?.trim()) &&
        Boolean(ex.answerAr?.trim()) &&
        Boolean(ex.reviewedBy?.trim())
    );
    for (const ex of exercises) {
      const ph = detectPlaceholderText(ex.promptAr) || detectPlaceholderText(ex.answerAr);
      if (ph) {
        blockers.push({
          skillId,
          code: 'PLACEHOLDER_CONTENT',
          message: `Practice exercise ${ex.id} for ${skillId} contains placeholder text ("${ph}").`,
        });
      }
    }
    if (exercises.length < 2) {
      blockers.push({
        skillId,
        code: 'MISSING_PRACTICE_EXERCISES',
        message: `Skill ${skillId} requires 2 reviewed practice exercises (found ${exercises.length}).`,
      });
    }

    // 4. Official textbook page for the rule
    const tbRef = lookupTextbookRef(skillId);
    if (!tbRef || !tbRef.methodsPageNumber || tbRef.methodsPageNumber <= 0) {
      blockers.push({
        skillId,
        code: 'MISSING_TEXTBOOK_PAGE',
        message: `Skill ${skillId} is missing an official 4AM textbook rule page reference.`,
      });
    }

    // 5. Reviewed transfer + retention items for follow-up
    const transferItem = readyItems.find((it) => it.skillId === skillId && it.role === 'transfer');
    if (!transferItem) {
      blockers.push({
        skillId,
        code: 'MISSING_TRANSFER_ITEM',
        message: `Skill ${skillId} is missing a teacher-reviewed transfer item.`,
      });
    }
    const retentionItem = readyItems.find((it) => it.skillId === skillId && it.role === 'retention');
    if (!retentionItem) {
      blockers.push({
        skillId,
        code: 'MISSING_RETENTION_ITEM',
        message: `Skill ${skillId} is missing a teacher-reviewed delayed retention item.`,
      });
    }

    // Check if another selected gap depends on this skill
    const isPrerequisiteForOtherGap = bank.graph.nodes.some(
      (other) =>
        other.skillId !== skillId &&
        targetGapSet.has(other.skillId) &&
        other.prereqSkillIds.includes(skillId)
    );

    if (we && exercises.length >= 2 && tbRef && transferItem && retentionItem) {
      gaps.push({
        rank: i + 1,
        skillId,
        skillNameAr,
        isPrerequisiteForOtherGap,
        observedMistakeAr,
        workedExample: {
          problemAr: we.problemAr,
          stepsAr: [...we.stepsAr],
          finalAnswerAr: we.finalAnswerAr,
        },
        practiceExercises: [exercises[0], exercises[1]],
        textbookRef: tbRef,
        transferItemId: transferItem.id,
        retentionItemId: retentionItem.id,
        schedule,
      });
    }
  }

  if (blockers.length > 0) {
    return { ok: false, blockers };
  }

  return {
    ok: true,
    sheet: {
      studentPseudoId,
      track: bank.track,
      generatedAtIso: toDateOnlyIso(nowMs),
      totalConfirmedGaps: report.confirmedGaps.length,
      gaps,
      schedule,
    },
  };
}

export type FollowUpAction =
  | 'needs_transfer'
  | 'transfer_pending_teacher_mark'
  | 'retention_scheduled'
  | 'retention_due'
  | 'mastered';

export interface SkillFollowUpEntry {
  skillId: string;
  skillNameAr: string;
  status: SkillStatus;
  action: FollowUpAction;
  transferItem: Item | null;
  retentionItem: Item | null;
  retentionWindowEarliestIso: string | null;
  retentionWindowLatestIso: string | null;
  daysUntilRetentionDue: number | null;
}

/**
 * Derives the remediation follow-up & 5–7 day delayed retention schedule
 * directly from the append-only response log.
 * A skill moves to 'mastered' ONLY after a confirmed transfer (correct === true)
 * and a subsequent passed retention check; a failed retention returns it to 'confirmed'.
 */
export function computeRetentionFollowUps(
  graph: PrerequisiteGraph,
  items: readonly Item[],
  responses: readonly Response[],
  nowMs: number
): SkillFollowUpEntry[] {
  const readyItems = filterStudentReadyItems(items, { graph });
  const itemById = new Map(items.map((it) => [it.id, it]));
  const statuses = deriveAllStatuses(graph, items, responses);

  const out: SkillFollowUpEntry[] = [];

  for (const node of graph.nodes) {
    const status = statuses[node.skillId] ?? 'not_assessed';
    const skillResponses = responses.filter(
      (r) => itemById.get(r.itemId)?.skillId === node.skillId
    );
    let lastTransferResponse: Response | null = null;
    for (const r of skillResponses) {
      if (itemById.get(r.itemId)?.role === 'transfer') {
        lastTransferResponse = r;
      }
    }
    const hasTransferSubmittedUnmarked =
      lastTransferResponse !== null && lastTransferResponse.correct === null;
    // Find latest passed transfer timestamp
    let lastPassedTransferMs: number | null = null;
    for (const r of skillResponses) {
      if (itemById.get(r.itemId)?.role === 'transfer' && r.correct === true) {
        const ts = Date.parse(r.at);
        if (Number.isFinite(ts)) lastPassedTransferMs = ts;
      }
    }

    if (status !== 'confirmed' && status !== 'pending_retention' && status !== 'mastered') {
      continue;
    }

    const transferItem =
      readyItems.find((it) => it.skillId === node.skillId && it.role === 'transfer') ?? null;
    const retentionItem =
      readyItems.find((it) => it.skillId === node.skillId && it.role === 'retention') ?? null;

    if (status === 'mastered') {
      out.push({
        skillId: node.skillId,
        skillNameAr: node.nameAr,
        status,
        action: 'mastered',
        transferItem,
        retentionItem,
        retentionWindowEarliestIso: null,
        retentionWindowLatestIso: null,
        daysUntilRetentionDue: 0,
      });
      continue;
    }

    if (status === 'confirmed') {
      out.push({
        skillId: node.skillId,
        skillNameAr: node.nameAr,
        status,
        action: hasTransferSubmittedUnmarked ? 'transfer_pending_teacher_mark' : 'needs_transfer',
        transferItem,
        retentionItem,
        retentionWindowEarliestIso: null,
        retentionWindowLatestIso: null,
        daysUntilRetentionDue: null,
      });
      continue;
    }

    // status === 'pending_retention'
    const baseMs = lastPassedTransferMs ?? nowMs;
    const earliestMs = baseMs + RETENTION_MIN_DAYS * DAY_MS;
    const latestMs = baseMs + RETENTION_MAX_DAYS * DAY_MS;
    const isDue = nowMs >= earliestMs;
    const daysLeft = isDue ? 0 : Math.ceil((earliestMs - nowMs) / DAY_MS);

    out.push({
      skillId: node.skillId,
      skillNameAr: node.nameAr,
      status,
      action: isDue ? 'retention_due' : 'retention_scheduled',
      transferItem,
      retentionItem,
      retentionWindowEarliestIso: toDateOnlyIso(earliestMs),
      retentionWindowLatestIso: toDateOnlyIso(latestMs),
      daysUntilRetentionDue: daysLeft,
    });
  }

  return out;
}
