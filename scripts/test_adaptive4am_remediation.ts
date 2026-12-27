import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DAY_MS,
  PILOT_BANK_4AM,
  buildRemediationSheet,
  computeRetentionFollowUps,
  deriveStatus,
  nextStep,
  type Adaptive4amBank,
  type RemediationTextbookRef,
  type Response,
} from '../src/lib/adaptive4am/index.ts';
import { getTextbook4amRefForSkill } from '../src/lib/textbook4amMap.ts';

function lookup4amTb(skillId: string): RemediationTextbookRef | null {
  const ref = getTextbook4amRefForSkill(skillId);
  if (!ref) return null;
  return {
    shortLabelAr: ref.shortLabelAr,
    methodsPageNumber: ref.methodsPageNumber,
    methodsPageId: ref.methodsPageId,
    exercisesPageNumber: ref.exercisesPageNumber,
    exercisesPageId: ref.exercisesPageId,
  };
}

function runAllWrongReport(startMs: number) {
  let now = startMs;
  const events: Response[] = [];
  for (let i = 0; i < 30; i++) {
    const step = nextStep(PILOT_BANK_4AM.graph, PILOT_BANK_4AM.items, events, now, {
      startedAtMs: startMs,
    });
    if ('done' in step) return { events, report: step.done };
    now += 10_000;
    const wrong = step.item.choices?.find((c) => c.id !== step.item.answer);
    events.push({
      itemId: step.item.id,
      choiceId: wrong ? wrong.id : 'dont_know',
      correct: false,
      confidence: 'unsure',
      ms: 10_000,
      at: new Date(now).toISOString(),
    });
  }
  throw new Error('Did not finish');
}

test('builds a complete A4 remediation sheet capped at 3 gaps, ordered prerequisites-first, with real worked examples, 2 exercises, textbook page, and Day 1 / Day 3 / Day 5-7 dates', () => {
  const t0 = Date.UTC(2026, 11, 27, 9, 0, 0); // 2026-12-27
  const { report } = runAllWrongReport(t0);
  assert.ok(report.confirmedGaps.length >= 4, 'All-wrong pilot student has >= 4 confirmed gaps');

  const res = buildRemediationSheet({
    report,
    bank: PILOT_BANK_4AM,
    studentPseudoId: 'STU-4AM-TEST1234',
    nowMs: t0,
    lookupTextbookRef: lookup4amTb,
  });

  assert.equal(res.ok, true, !res.ok ? JSON.stringify(res.blockers, null, 2) : '');
  if (!res.ok) return;

  assert.equal(res.sheet.gaps.length, 3, 'Sheet must cap at most 3 gaps');
  assert.equal(res.sheet.schedule.day1DateIso, '2026-12-28');
  assert.equal(res.sheet.schedule.day3DateIso, '2026-12-30');
  assert.equal(res.sheet.schedule.retentionEarliestIso, '2027-01-01');
  assert.equal(res.sheet.schedule.retentionLatestIso, '2027-01-03');

  // Prerequisites must come first (4AM-001 -> 4AM-002 -> 4AM-003)
  assert.deepEqual(
    res.sheet.gaps.map((g) => g.skillId),
    ['4AM-001', '4AM-002', '4AM-003']
  );

  for (const gap of res.sheet.gaps) {
    assert.ok(gap.observedMistakeAr.length > 10);
    assert.ok(gap.workedExample.stepsAr.length >= 2);
    assert.equal(gap.practiceExercises.length, 2);
    assert.ok(gap.textbookRef.methodsPageNumber > 0);
  }
});

test('missing or placeholder content strictly BLOCKS remediation export instead of printing a placeholder', () => {
  const t0 = Date.UTC(2026, 11, 27, 9, 0, 0);
  const { report } = runAllWrongReport(t0);

  // 1. Missing worked example blocks export
  const bankNoWe: Adaptive4amBank = {
    ...PILOT_BANK_4AM,
    workedExamples: (PILOT_BANK_4AM.workedExamples ?? []).filter((w) => w.skillId !== '4AM-001'),
  };
  const r1 = buildRemediationSheet({
    report,
    bank: bankNoWe,
    studentPseudoId: 'STU-4AM-TEST1234',
    nowMs: t0,
    lookupTextbookRef: lookup4amTb,
  });
  assert.equal(r1.ok, false);
  if (!r1.ok) assert.ok(r1.blockers.some((b) => b.code === 'MISSING_WORKED_EXAMPLE'));

  // 2. Placeholder text inside worked example blocks export
  const bankPlaceholder: Adaptive4amBank = {
    ...PILOT_BANK_4AM,
    workedExamples: (PILOT_BANK_4AM.workedExamples ?? []).map((w) =>
      w.skillId === '4AM-001'
        ? { ...w, problemAr: 'مثال موازٍ بدون كشف الحل: راجع متطلب المهارة ثم أعد المحاولة بأرقام أبسط.' }
        : w
    ),
  };
  const r2 = buildRemediationSheet({
    report,
    bank: bankPlaceholder,
    studentPseudoId: 'STU-4AM-TEST1234',
    nowMs: t0,
    lookupTextbookRef: lookup4amTb,
  });
  assert.equal(r2.ok, false);
  if (!r2.ok) assert.ok(r2.blockers.some((b) => b.code === 'PLACEHOLDER_CONTENT'));

  // 3. Fewer than 2 practice exercises blocks export
  const bankOneExercise: Adaptive4amBank = {
    ...PILOT_BANK_4AM,
    practiceExercises: (PILOT_BANK_4AM.practiceExercises ?? []).filter(
      (ex) => ex.id !== '4AM-001-PRAC-2'
    ),
  };
  const r3 = buildRemediationSheet({
    report,
    bank: bankOneExercise,
    studentPseudoId: 'STU-4AM-TEST1234',
    nowMs: t0,
    lookupTextbookRef: lookup4amTb,
  });
  assert.equal(r3.ok, false);
  if (!r3.ok) assert.ok(r3.blockers.some((b) => b.code === 'MISSING_PRACTICE_EXERCISES'));

  // 4. Missing textbook page blocks export
  const r4 = buildRemediationSheet({
    report,
    bank: PILOT_BANK_4AM,
    studentPseudoId: 'STU-4AM-TEST1234',
    nowMs: t0,
    lookupTextbookRef: (sid) => (sid === '4AM-002' ? null : lookup4amTb(sid)),
  });
  assert.equal(r4.ok, false);
  if (!r4.ok) assert.ok(r4.blockers.some((b) => b.code === 'MISSING_TEXTBOOK_PAGE'));
});

test('schedules retention 5–7 days after passed transfer; passed retention -> mastered; failed retention -> returns skill to confirmed', () => {
  const t0 = Date.UTC(2026, 11, 27, 10, 0, 0);
  const confirmed: Response[] = [
    { itemId: '4AM-001-SCR-1', choiceId: 'b', correct: false, ms: 8_000, at: new Date(t0).toISOString() },
    { itemId: '4AM-001-CONF-1', choiceId: '9', correct: false, ms: 8_000, at: new Date(t0 + 8_000).toISOString() },
  ];

  // Step 1: Confirmed gap needs transfer
  const f1 = computeRetentionFollowUps(PILOT_BANK_4AM.graph, PILOT_BANK_4AM.items, confirmed, t0 + 10_000);
  assert.equal(f1[0].action, 'needs_transfer');

  // Step 2: Open transfer submitted (correct: null) -> provisional awaiting teacher mark
  const withOpenTransfer: Response[] = [
    ...confirmed,
    { itemId: '4AM-001-TRF-1', choiceId: '24 علبة', correct: null, ms: 60_000, at: new Date(t0 + 1 * DAY_MS).toISOString() },
  ];
  const f2 = computeRetentionFollowUps(PILOT_BANK_4AM.graph, PILOT_BANK_4AM.items, withOpenTransfer, t0 + 1 * DAY_MS);
  assert.equal(f2[0].action, 'transfer_pending_teacher_mark');
  assert.equal(deriveStatus('4AM-001', withOpenTransfer, PILOT_BANK_4AM.items, PILOT_BANK_4AM.graph), 'confirmed');

  // Step 3: Teacher confirms transfer correct on Day 1 -> retention scheduled 5–7 days later (Day 6–8)
  const transferMarkedAt = t0 + 1 * DAY_MS;
  const withMarkedTransfer: Response[] = [
    ...withOpenTransfer,
    { itemId: '4AM-001-TRF-1', choiceId: '24 علبة', correct: true, ms: 0, at: new Date(transferMarkedAt).toISOString() },
  ];
  const f3Early = computeRetentionFollowUps(
    PILOT_BANK_4AM.graph,
    PILOT_BANK_4AM.items,
    withMarkedTransfer,
    transferMarkedAt + 3 * DAY_MS
  );
  assert.equal(f3Early[0].status, 'pending_retention');
  assert.equal(f3Early[0].action, 'retention_scheduled');
  assert.equal(f3Early[0].daysUntilRetentionDue, 2);

  // Step 4: Day +5 -> retention is now due
  const f4Due = computeRetentionFollowUps(
    PILOT_BANK_4AM.graph,
    PILOT_BANK_4AM.items,
    withMarkedTransfer,
    transferMarkedAt + 5 * DAY_MS
  );
  assert.equal(f4Due[0].action, 'retention_due');

  // Step 5A: Passing retention check moves skill to mastered
  const withPassedRet: Response[] = [
    ...withMarkedTransfer,
    { itemId: '4AM-001-RET-1', choiceId: '36', correct: true, ms: 20_000, at: new Date(transferMarkedAt + 5 * DAY_MS).toISOString() },
  ];
  assert.equal(deriveStatus('4AM-001', withPassedRet, PILOT_BANK_4AM.items, PILOT_BANK_4AM.graph), 'mastered');

  // Step 5B: Failing retention check returns skill to confirmed
  const withFailedRet: Response[] = [
    ...withMarkedTransfer,
    { itemId: '4AM-001-RET-1', choiceId: '18', correct: false, ms: 20_000, at: new Date(transferMarkedAt + 5 * DAY_MS).toISOString() },
  ];
  assert.equal(deriveStatus('4AM-001', withFailedRet, PILOT_BANK_4AM.items, PILOT_BANK_4AM.graph), 'confirmed');
});
