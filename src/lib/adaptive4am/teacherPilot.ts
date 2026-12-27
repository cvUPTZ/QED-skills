import {
  DEFAULT_MAX_DURATION_MS,
  DEFAULT_MAX_ITEMS,
  computeTopologicalDepths,
  deriveAllStatuses,
  nextStep,
  type StopReason,
} from './engine.js';
import { appendSessionResponse, type AdaptiveSessionRecord } from './storage.js';
import type { Adaptive4amBank, Item, Response, Role } from './types.js';

export interface PendingOpenAnswer {
  sessionId: string;
  studentPseudoId: string;
  classId: string;
  itemId: string;
  skillId: string;
  skillNameAr: string;
  role: 'transfer' | 'retention';
  stem: string;
  expectedAnswer: string;
  studentAnswer: string;
  submittedAt: string;
  responseIndex: number;
}

export interface MisconceptionCount {
  misconceptionId: string;
  labelAr: string;
  count: number;
}

export interface ClassGapSummary {
  skillId: string;
  skillNameAr: string;
  prereqDepth: number;
  confirmedCount: number;
  suspectedCount: number;
  unstableCount: number;
  pendingRetentionCount: number;
  masteredCount: number;
  assessedCount: number;
  confirmedRatePct: number;
  topMisconceptions: MisconceptionCount[];
}

export interface SessionPilotSummary {
  sessionId: string;
  studentPseudoId: string;
  classId: string;
  startedAt: string;
  updatedAt: string;
  itemBankVersion: string;
  engineVersion: string;
  itemsServed: number;
  elapsedMs: number;
  completed: boolean;
  stopReason: StopReason | 'in_progress';
  dropOffItemIndex: number | null;
  dropOffItemId: string | null;
  dropOffSkillId: string | null;
  confirmedGaps: string[];
  retentionCheckedCount: number;
  retentionPassedCount: number;
  retentionFailedCount: number;
  pendingOpenCount: number;
}

export interface ClassTeacherOverview {
  classId: string;
  totalSessions: number;
  completedSessions: number;
  completionRatePct: number;
  medianElapsedMs: number;
  retentionCheckedTotal: number;
  retentionPassedTotal: number;
  retentionPassRatePct: number | null;
  commonGaps: ClassGapSummary[];
  pendingOpenAnswers: PendingOpenAnswer[];
  sessions: SessionPilotSummary[];
}

export const PILOT_CSV_HEADERS = [
  'class_id',
  'session_id',
  'student_pseudo_id',
  'item_bank_version',
  'engine_version',
  'session_started_at',
  'session_elapsed_ms',
  'session_completed',
  'stop_reason',
  'drop_off_item_index',
  'drop_off_skill_id',
  'event_index',
  'item_id',
  'skill_id',
  'item_role',
  'item_format',
  'choice_id',
  'misconception_id',
  'confidence',
  'correct',
  'item_ms',
  'event_at',
  'retention_outcome',
] as const;

export function normalizeClassId(raw: string | undefined | null): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, 64);
}

/**
 * Strictly scopes sessions to a single classId. Never returns sessions from
 * other classes or unscoped sessions without a classId.
 */
export function filterSessionsByClass(
  sessions: readonly AdaptiveSessionRecord[],
  classId: string
): AdaptiveSessionRecord[] {
  const target = normalizeClassId(classId);
  if (!target) return [];
  return sessions.filter((s) => normalizeClassId(s.classId) === target);
}

/**
 * Appends a teacher marking decision (`correct: true | false`) for an open
 * transfer or retention answer while preserving the strictly append-only log.
 * Enforces class scoping when `expectedClassId` is provided.
 */
export function markOpenAnswerAppendOnly(
  session: AdaptiveSessionRecord,
  bank: Adaptive4amBank,
  params: {
    itemId: string;
    correct: boolean;
    expectedClassId?: string;
    now?: number;
  }
): AdaptiveSessionRecord {
  if (params.expectedClassId !== undefined) {
    const expected = normalizeClassId(params.expectedClassId);
    const actual = normalizeClassId(session.classId);
    if (!expected || actual !== expected) {
      throw new Error('Class scope mismatch: cannot mark a session outside the authorized class.');
    }
  }

  const item = bank.items.find((it) => it.id === params.itemId);
  if (!item) {
    throw new Error(`Item "${params.itemId}" not found in bank.`);
  }
  if (item.format !== 'open' && item.role !== 'transfer' && item.role !== 'retention') {
    throw new Error(`Item "${params.itemId}" is not an open/follow-up item.`);
  }

  let latest: Response | null = null;
  for (const r of session.responses) {
    if (r.itemId === params.itemId) {
      latest = r;
    }
  }
  if (!latest) {
    throw new Error(`No student submission found for item "${params.itemId}" in session "${session.sessionId}".`);
  }
  if (latest.correct !== null) {
    throw new Error(`Item "${params.itemId}" in session "${session.sessionId}" is already marked.`);
  }

  const nowMs = params.now ?? Date.now();
  const markedEvent: Response = {
    itemId: item.id,
    choiceId: latest.choiceId,
    correct: params.correct,
    ...(latest.confidence ? { confidence: latest.confidence } : {}),
    ms: latest.ms,
    at: new Date(nowMs).toISOString(),
  };

  return appendSessionResponse(session, markedEvent, nowMs);
}

function computeSessionElapsedMs(session: AdaptiveSessionRecord): number {
  const startMs = Date.parse(session.startedAt);
  const sumItemMs = session.responses.reduce(
    (acc, r) => acc + (Number.isFinite(r.ms) && r.ms >= 0 ? r.ms : 0),
    0
  );
  if (session.responses.length === 0) return 0;

  // Use timestamps of diagnostic responses (screening/confirm) when available,
  // falling back to cumulative item durations so delayed follow-up days later
  // don't distort diagnostic test duration.
  const firstAt = Date.parse(session.responses[0].at);
  const lastAt = Date.parse(session.responses[session.responses.length - 1].at);
  if (Number.isFinite(startMs) && Number.isFinite(lastAt) && lastAt >= startMs) {
    const span = lastAt - startMs;
    if (span <= DEFAULT_MAX_DURATION_MS * 2) {
      return span;
    }
  }
  if (Number.isFinite(firstAt) && Number.isFinite(lastAt) && lastAt >= firstAt) {
    const span = lastAt - firstAt;
    if (span <= DEFAULT_MAX_DURATION_MS * 2) {
      return span;
    }
  }
  return sumItemMs;
}

function evaluateDiagnosticCompletion(
  session: AdaptiveSessionRecord,
  bank: Adaptive4amBank,
  nowMs: number
): {
  completed: boolean;
  stopReason: StopReason | 'in_progress';
  dropOffItemId: string | null;
  dropOffSkillId: string | null;
  dropOffItemIndex: number | null;
  diagnosticItemsServed: number;
} {
  const itemById = new Map<string, Item>(bank.items.map((it) => [it.id, it]));
  const diagnosticResponses = session.responses.filter((r) => {
    const role = itemById.get(r.itemId)?.role;
    return role === 'screening' || role === 'confirm';
  });

  const startedAtMs = Date.parse(session.startedAt);
  const lastDiagAt =
    diagnosticResponses.length > 0
      ? Date.parse(diagnosticResponses[diagnosticResponses.length - 1].at)
      : startedAtMs;
  const evalNow = Number.isFinite(lastDiagAt) ? lastDiagAt : nowMs;

  const probe = nextStep(bank.graph, bank.items, diagnosticResponses, evalNow, {
    startedAtMs: Number.isFinite(startedAtMs) ? startedAtMs : undefined,
    maxItems: DEFAULT_MAX_ITEMS,
    maxDurationMs: DEFAULT_MAX_DURATION_MS,
  });

  if ('done' in probe) {
    return {
      completed: true,
      stopReason: probe.done.stopReason,
      dropOffItemId: null,
      dropOffSkillId: null,
      dropOffItemIndex: null,
      diagnosticItemsServed: diagnosticResponses.length,
    };
  }

  return {
    completed: false,
    stopReason: 'in_progress',
    dropOffItemId: probe.item.id,
    dropOffSkillId: probe.item.skillId,
    dropOffItemIndex: diagnosticResponses.length + 1,
    diagnosticItemsServed: diagnosticResponses.length,
  };
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/**
 * Builds the teacher overview for ONE class:
 * - Most common confirmed gaps (with observed misconceptions)
 * - Queue of unmarked open answers (`correct === null`) awaiting teacher mark
 * - Pilot metrics (completion rate, median time, retention pass rate, drop-off)
 * Never includes student real names or cross-class sessions.
 */
export function buildClassTeacherOverview(
  allSessions: readonly AdaptiveSessionRecord[],
  bank: Adaptive4amBank,
  classId: string,
  nowMs = Date.now()
): ClassTeacherOverview {
  const cleanClassId = normalizeClassId(classId);
  const scoped = filterSessionsByClass(allSessions, cleanClassId);

  const itemById = new Map<string, Item>(bank.items.map((it) => [it.id, it]));
  const nodeMap = new Map(bank.graph.nodes.map((n) => [n.skillId, n]));
  const miscMap = new Map((bank.misconceptions ?? []).map((m) => [m.id, m]));
  const depths = computeTopologicalDepths(bank.graph);

  const gapAgg = new Map<
    string,
    {
      confirmed: number;
      suspected: number;
      unstable: number;
      pendingRetention: number;
      mastered: number;
      assessed: number;
      miscCounts: Map<string, number>;
    }
  >();

  for (const node of bank.graph.nodes) {
    gapAgg.set(node.skillId, {
      confirmed: 0,
      suspected: 0,
      unstable: 0,
      pendingRetention: 0,
      mastered: 0,
      assessed: 0,
      miscCounts: new Map<string, number>(),
    });
  }

  const pendingOpenAnswers: PendingOpenAnswer[] = [];
  const sessionSummaries: SessionPilotSummary[] = [];
  const elapsedSamples: number[] = [];

  let completedSessions = 0;
  let retentionCheckedTotal = 0;
  let retentionPassedTotal = 0;

  for (const session of scoped) {
    const statuses = deriveAllStatuses(bank.graph, bank.items, session.responses);
    const completion = evaluateDiagnosticCompletion(session, bank, nowMs);
    const elapsedMs = computeSessionElapsedMs(session);
    if (completion.completed) {
      completedSessions += 1;
      elapsedSamples.push(elapsedMs);
    }

    const confirmedGaps: string[] = [];
    for (const node of bank.graph.nodes) {
      const st = statuses[node.skillId] ?? 'not_assessed';
      const bucket = gapAgg.get(node.skillId)!;
      if (st !== 'not_assessed') {
        bucket.assessed += 1;
      }
      if (st === 'confirmed') {
        bucket.confirmed += 1;
        confirmedGaps.push(node.skillId);
      } else if (st === 'suspected') {
        bucket.suspected += 1;
      } else if (st === 'unstable') {
        bucket.unstable += 1;
      } else if (st === 'pending_retention') {
        bucket.pendingRetention += 1;
      } else if (st === 'mastered') {
        bucket.mastered += 1;
      }
    }

    // Track misconceptions picked and latest event per open/follow-up item
    const latestByItem = new Map<string, { response: Response; index: number }>();
    let retentionChecked = 0;
    let retentionPassed = 0;
    let retentionFailed = 0;

    session.responses.forEach((resp, idx) => {
      const item = itemById.get(resp.itemId);
      if (!item) return;
      latestByItem.set(resp.itemId, { response: resp, index: idx });

      if (item.format === 'qcm' && resp.correct === false && resp.choiceId !== 'dont_know') {
        const picked = item.choices?.find((c) => c.id === resp.choiceId);
        if (picked?.misconceptionId) {
          const bucket = gapAgg.get(item.skillId);
          if (bucket) {
            bucket.miscCounts.set(
              picked.misconceptionId,
              (bucket.miscCounts.get(picked.misconceptionId) ?? 0) + 1
            );
          }
        }
      }

      if (item.role === 'retention' && resp.correct !== null) {
        retentionChecked += 1;
        if (resp.correct === true) retentionPassed += 1;
        else retentionFailed += 1;
      }
    });

    retentionCheckedTotal += retentionChecked;
    retentionPassedTotal += retentionPassed;

    let sessionPendingOpen = 0;
    for (const [itemId, { response, index }] of latestByItem.entries()) {
      const item = itemById.get(itemId);
      if (!item) continue;
      if (
        response.correct === null &&
        (item.format === 'open' || item.role === 'transfer' || item.role === 'retention')
      ) {
        sessionPendingOpen += 1;
        pendingOpenAnswers.push({
          sessionId: session.sessionId,
          studentPseudoId: session.studentPseudoId,
          classId: cleanClassId,
          itemId: item.id,
          skillId: item.skillId,
          skillNameAr: nodeMap.get(item.skillId)?.nameAr || item.skillId,
          role: item.role === 'retention' ? 'retention' : 'transfer',
          stem: item.stem,
          expectedAnswer: item.answer,
          studentAnswer: response.choiceId,
          submittedAt: response.at,
          responseIndex: index,
        });
      }
    }

    sessionSummaries.push({
      sessionId: session.sessionId,
      studentPseudoId: session.studentPseudoId,
      classId: cleanClassId,
      startedAt: session.startedAt,
      updatedAt: session.updatedAt,
      itemBankVersion: session.itemBankVersion,
      engineVersion: session.engineVersion,
      itemsServed: completion.diagnosticItemsServed,
      elapsedMs,
      completed: completion.completed,
      stopReason: completion.stopReason,
      dropOffItemIndex: completion.dropOffItemIndex,
      dropOffItemId: completion.dropOffItemId,
      dropOffSkillId: completion.dropOffSkillId,
      confirmedGaps,
      retentionCheckedCount: retentionChecked,
      retentionPassedCount: retentionPassed,
      retentionFailedCount: retentionFailed,
      pendingOpenCount: sessionPendingOpen,
    });
  }

  const commonGaps: ClassGapSummary[] = bank.graph.nodes
    .map((node) => {
      const b = gapAgg.get(node.skillId)!;
      const topMisconceptions: MisconceptionCount[] = Array.from(b.miscCounts.entries())
        .map(([misconceptionId, count]) => ({
          misconceptionId,
          labelAr: miscMap.get(misconceptionId)?.labelAr || misconceptionId,
          count,
        }))
        .sort((x, y) => y.count - x.count)
        .slice(0, 3);
      return {
        skillId: node.skillId,
        skillNameAr: node.nameAr,
        prereqDepth: depths.get(node.skillId) ?? 0,
        confirmedCount: b.confirmed,
        suspectedCount: b.suspected,
        unstableCount: b.unstable,
        pendingRetentionCount: b.pendingRetention,
        masteredCount: b.mastered,
        assessedCount: b.assessed,
        confirmedRatePct:
          scoped.length > 0 ? Math.round((b.confirmed / scoped.length) * 100) : 0,
        topMisconceptions,
      };
    })
    .sort((a, b) => {
      if (b.confirmedCount !== a.confirmedCount) return b.confirmedCount - a.confirmedCount;
      if (b.suspectedCount !== a.suspectedCount) return b.suspectedCount - a.suspectedCount;
      return a.prereqDepth - b.prereqDepth;
    });

  pendingOpenAnswers.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));

  return {
    classId: cleanClassId,
    totalSessions: scoped.length,
    completedSessions,
    completionRatePct:
      scoped.length > 0 ? Math.round((completedSessions / scoped.length) * 100) : 0,
    medianElapsedMs: computeMedian(elapsedSamples),
    retentionCheckedTotal,
    retentionPassedTotal,
    retentionPassRatePct:
      retentionCheckedTotal > 0
        ? Math.round((retentionPassedTotal / retentionCheckedTotal) * 100)
        : null,
    commonGaps,
    pendingOpenAnswers,
    sessions: sessionSummaries,
  };
}

/**
 * Escapes a single CSV value per RFC-4180 and neutralizes spreadsheet formula
 * injection (`=`, `+`, `@`, tab, CR, or non-numeric `-` prefix).
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  const startsFormula =
    /^\s*[=+@\t\r]/.test(str) ||
    (/^\s*-/.test(str) && !/^\s*-\d+(?:\.\d+)?\s*$/.test(str));
  if (startsFormula) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an anonymized, class-scoped pilot CSV log capturing:
 * - session time (`session_elapsed_ms`, `item_ms`)
 * - completion & drop-off point (`session_completed`, `stop_reason`, `drop_off_item_index`, `drop_off_skill_id`)
 * - every item choice, misconception ID, confidence, and correctness
 * - delayed retention outcome (`passed`, `failed`, `pending_mark`, or empty)
 * Contains zero student names or personal identifiers.
 */
export function buildPilotLogsCsv(
  allSessions: readonly AdaptiveSessionRecord[],
  bank: Adaptive4amBank,
  classId: string,
  nowMs = Date.now()
): string {
  const cleanClassId = normalizeClassId(classId);
  const scoped = filterSessionsByClass(allSessions, cleanClassId);
  const itemById = new Map<string, Item>(bank.items.map((it) => [it.id, it]));

  const rows: string[] = [PILOT_CSV_HEADERS.join(',')];

  for (const session of scoped) {
    const completion = evaluateDiagnosticCompletion(session, bank, nowMs);
    const elapsedMs = computeSessionElapsedMs(session);

    if (session.responses.length === 0) {
      rows.push(
        [
          cleanClassId,
          session.sessionId,
          session.studentPseudoId,
          session.itemBankVersion,
          session.engineVersion,
          session.startedAt,
          elapsedMs,
          completion.completed,
          completion.stopReason,
          completion.dropOffItemIndex ?? '',
          completion.dropOffSkillId ?? '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
      continue;
    }

    session.responses.forEach((resp, idx) => {
      const item = itemById.get(resp.itemId);
      const role: Role | '' = item?.role ?? '';
      let misconceptionId = '';
      if (item?.format === 'qcm' && resp.correct === false && resp.choiceId !== 'dont_know') {
        misconceptionId = item.choices?.find((c) => c.id === resp.choiceId)?.misconceptionId ?? '';
      }
      let retentionOutcome = '';
      if (role === 'retention') {
        retentionOutcome =
          resp.correct === true ? 'passed' : resp.correct === false ? 'failed' : 'pending_mark';
      }

      rows.push(
        [
          cleanClassId,
          session.sessionId,
          session.studentPseudoId,
          session.itemBankVersion,
          session.engineVersion,
          session.startedAt,
          elapsedMs,
          completion.completed,
          completion.stopReason,
          completion.dropOffItemIndex ?? '',
          completion.dropOffSkillId ?? '',
          idx + 1,
          resp.itemId,
          item?.skillId ?? '',
          role,
          item?.format ?? '',
          resp.choiceId,
          misconceptionId,
          resp.confidence ?? '',
          resp.correct === null ? 'unmarked' : resp.correct,
          resp.ms,
          resp.at,
          retentionOutcome,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    });
  }

  return `${rows.join('\n')}\n`;
}
