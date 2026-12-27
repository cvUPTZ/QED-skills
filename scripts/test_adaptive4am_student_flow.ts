import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PILOT_BANK_4AM,
  isNumericAnswerCorrect,
  nextStep,
  shuffleChoicesForSession,
  validateAdaptive4amBank,
  type Response,
} from '../src/lib/adaptive4am/index.ts';

test('PILOT_BANK_4AM passes strict adaptive4am bank validation with zero errors', () => {
  const res = validateAdaptive4amBank(PILOT_BANK_4AM);
  assert.equal(res.ok, true, JSON.stringify(res.errors, null, 2));
  assert.equal(res.errors.length, 0);
});

test('shuffleChoicesForSession is deterministic per (sessionId, itemId) and varies answer position across sessions', () => {
  const item = PILOT_BANK_4AM.items.find((i) => i.id === '4AM-001-SCR-1')!;
  const firstRun = shuffleChoicesForSession('SES-4AM-AAAA1111', item);
  const reloadRun = shuffleChoicesForSession('SES-4AM-AAAA1111', item);
  assert.deepEqual(
    firstRun.map((c) => c.id),
    reloadRun.map((c) => c.id),
    'Reloading the same session must keep identical choice order'
  );

  // Across 20 distinct sessions, the correct answer must not stay locked to index 0
  const answerPositions = new Set<number>();
  for (let i = 0; i < 20; i++) {
    const shuffled = shuffleChoicesForSession(`SES-4AM-SESSION${String(i).padStart(2, '0')}`, item);
    answerPositions.add(shuffled.findIndex((c) => c.id === item.answer));
  }
  assert.ok(
    answerPositions.size >= 3,
    `Expected varied answer positions across sessions, saw ${JSON.stringify([...answerPositions])}`
  );
});

test('isNumericAnswerCorrect accepts Western digits, Arabic-Indic digits, and decimal commas', () => {
  assert.equal(isNumericAnswerCorrect('15', '15'), true);
  assert.equal(isNumericAnswerCorrect('١٥', '15'), true);
  assert.equal(isNumericAnswerCorrect(' -3 ', '-3'), true);
  assert.equal(isNumericAnswerCorrect('−٣', '-3'), true);
  assert.equal(isNumericAnswerCorrect('2,5', '2.5'), true);
  assert.equal(isNumericAnswerCorrect('2٫5', '2.5'), true);
  assert.equal(isNumericAnswerCorrect('14', '15'), false);
  assert.equal(isNumericAnswerCorrect('', '15'), false);
});

test('full adaptive student session runs cleanly end-to-end on PILOT_BANK_4AM', () => {
  const startMs = Date.UTC(2026, 11, 27, 15, 0, 0);
  let now = startMs;
  const events: Response[] = [];

  for (let i = 0; i < 30; i++) {
    const step = nextStep(PILOT_BANK_4AM.graph, PILOT_BANK_4AM.items, events, now, {
      startedAtMs: startMs,
    });
    if ('done' in step) {
      assert.equal(step.done.stopReason, 'all_priority_resolved');
      assert.equal(step.done.confirmedGaps.includes('4AM-003'), true);
      assert.equal(step.done.likelySkills.includes('4AM-002'), true);
      return;
    }
    const item = step.item;
    now += 14_000;
    // Plant a gap on 4AM-003 and 4AM-006; pass everything else confidently
    if (item.skillId === '4AM-003' || item.skillId === '4AM-006') {
      const wrong = item.choices?.find((c) => c.id !== item.answer);
      events.push({
        itemId: item.id,
        choiceId: wrong ? wrong.id : 'dont_know',
        correct: false,
        confidence: 'unsure',
        ms: 14_000,
        at: new Date(now).toISOString(),
      });
    } else {
      events.push({
        itemId: item.id,
        choiceId: item.answer,
        correct: true,
        confidence: 'sure',
        ms: 14_000,
        at: new Date(now).toISOString(),
      });
    }
  }
  assert.fail('Pilot bank session did not finish within 30 steps');
});
