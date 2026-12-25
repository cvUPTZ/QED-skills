/**
 * QED Diagnostic Charter — Priority 1
 * Per-Item Response Latency Tracking (elapsedMs) & Impulsive-Slip Detector.
 *
 * Pure TypeScript, ESM-safe module with zero runtime side effects.
 */

export type TimingSignal =
  | 'impulsive_slip'
  | 'fluent_mastery'
  | 'normal'
  | 'deliberate'
  | 'stalled';

export interface ResponseTimingParams {
  elapsedMs: number | null;
  isCorrect: boolean;
  hintsUsed: number;
  track?: string;
}

export interface ResponseTimingClassification {
  signal: TimingSignal;
  elapsedMs: number | null;
  noteAr: string | null;
  requiresProbe: boolean;
}

export interface SessionTimingItem {
  elapsedMs?: number | null;
  timingSignal?: TimingSignal;
}

export interface SessionTimingSummary {
  avgElapsedMs: number | null;
  impulsiveSlipCount: number;
  stalledCount: number;
}

export const IMPULSIVE_SLIP_THRESHOLD_MS = 4500;
export const FLUENT_MASTERY_THRESHOLD_MS = 8000;
export const DELIBERATE_THRESHOLD_MS = 60000;
export const STALLED_THRESHOLD_MS = 180000;

export const IMPULSIVE_SLIP_NOTE_AR =
  'إجابة سريعة جداً — يُرجّح أنها سهو/تسرّع لا فجوة مفاهيمية؛ يُلزم المسبار الفارق قبل التأكيد.';

export function classifyResponseTiming(
  params: ResponseTimingParams
): ResponseTimingClassification {
  const { elapsedMs, isCorrect, hintsUsed } = params;

  if (
    elapsedMs === null ||
    elapsedMs === undefined ||
    !Number.isFinite(elapsedMs) ||
    elapsedMs < 0
  ) {
    return {
      signal: 'normal',
      elapsedMs: null,
      noteAr: null,
      requiresProbe: false,
    };
  }

  const normalizedMs = Math.round(elapsedMs);

  if (!isCorrect && normalizedMs < IMPULSIVE_SLIP_THRESHOLD_MS) {
    return {
      signal: 'impulsive_slip',
      elapsedMs: normalizedMs,
      noteAr: IMPULSIVE_SLIP_NOTE_AR,
      requiresProbe: true,
    };
  }

  if (isCorrect && hintsUsed === 0 && normalizedMs < FLUENT_MASTERY_THRESHOLD_MS) {
    return {
      signal: 'fluent_mastery',
      elapsedMs: normalizedMs,
      noteAr: null,
      requiresProbe: false,
    };
  }

  if (normalizedMs > STALLED_THRESHOLD_MS) {
    return {
      signal: 'stalled',
      elapsedMs: normalizedMs,
      noteAr: null,
      requiresProbe: false,
    };
  }

  if (normalizedMs > DELIBERATE_THRESHOLD_MS) {
    return {
      signal: 'deliberate',
      elapsedMs: normalizedMs,
      noteAr: null,
      requiresProbe: false,
    };
  }

  return {
    signal: 'normal',
    elapsedMs: normalizedMs,
    noteAr: null,
    requiresProbe: false,
  };
}

export function summarizeSessionTiming(
  items: Array<SessionTimingItem>
): SessionTimingSummary {
  let totalElapsedMs = 0;
  let validElapsedCount = 0;
  let impulsiveSlipCount = 0;
  let stalledCount = 0;

  for (const item of items) {
    if (
      typeof item.elapsedMs === 'number' &&
      Number.isFinite(item.elapsedMs) &&
      item.elapsedMs >= 0
    ) {
      totalElapsedMs += item.elapsedMs;
      validElapsedCount += 1;
    }

    if (item.timingSignal === 'impulsive_slip') {
      impulsiveSlipCount += 1;
    } else if (item.timingSignal === 'stalled') {
      stalledCount += 1;
    }
  }

  return {
    avgElapsedMs: validElapsedCount > 0 ? Math.round(totalElapsedMs / validElapsedCount) : null,
    impulsiveSlipCount,
    stalledCount,
  };
}
