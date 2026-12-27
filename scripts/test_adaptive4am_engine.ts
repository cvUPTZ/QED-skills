import test from 'node:test';
import assert from 'node:assert/strict';

import {
  nextStep,
  deriveStatus,
  deriveAllStatuses,
  computeTopologicalDepths,
  validateAdaptive4amBank,
  type AdaptiveReport,
  type Confidence,
  type Item,
  type PrerequisiteGraph,
  type Response,
} from '../src/lib/adaptive4am/index.ts';

/** Real 17-skill 4AM prerequisite topology from diagnostic_runner.json */
function make4amGraph(): PrerequisiteGraph {
  return {
    track: '4AM',
    nodes: [
      { skillId: '4AM-001', nameAr: 'PGCD', trimester: 1, prereqSkillIds: ['3AM-002'] },
      { skillId: '4AM-002', nameAr: 'x^2 = a', trimester: 1, prereqSkillIds: ['3AM-007', '4AM-001'] },
      { skillId: '4AM-003', nameAr: 'الجذور التربيعية', trimester: 1, prereqSkillIds: ['3AM-009', '4AM-002'] },
      { skillId: '4AM-004', nameAr: 'مبرهنة طالس', trimester: 1, prereqSkillIds: ['3AM-005'] },
      { skillId: '4AM-005', nameAr: 'النسب المثلثية', trimester: 1, prereqSkillIds: ['3AM-010', '4AM-003', '4AM-004'] },
      { skillId: '4AM-006', nameAr: 'المتطابقات والتحليل', trimester: 2, prereqSkillIds: ['3AM-011', '4AM-003'] },
      { skillId: '4AM-007', nameAr: 'الجداء المعدوم والمتراجحات', trimester: 2, prereqSkillIds: ['3AM-012', '4AM-006'] },
      { skillId: '4AM-008', nameAr: 'الأشعة وعلاقة شال', trimester: 2, prereqSkillIds: ['3AM-013'] },
      { skillId: '4AM-009', nameAr: 'المركبات والمسافة', trimester: 2, prereqSkillIds: ['3AM-009', '4AM-003', '4AM-008'] },
      { skillId: '4AM-010', nameAr: 'جملة معادلتين', trimester: 2, prereqSkillIds: ['3AM-012'] },
      { skillId: '4AM-011', nameAr: 'الدالة الخطية', trimester: 2, prereqSkillIds: ['3AM-015', '4AM-010'] },
      { skillId: '4AM-012', nameAr: 'الدالة التآلفية', trimester: 2, prereqSkillIds: ['4AM-007', '4AM-010', '4AM-011'] },
      { skillId: '4AM-013', nameAr: 'الدوران والزوايا', trimester: 3, prereqSkillIds: ['2AM-004', '3AM-013'] },
      { skillId: '4AM-014', nameAr: 'الكرة والمقاطع', trimester: 3, prereqSkillIds: ['3AM-014', '4AM-004', '4AM-013'] },
      { skillId: '4AM-015', nameAr: 'التكرار المجمع', trimester: 3, prereqSkillIds: ['3AM-016'] },
      { skillId: '4AM-016', nameAr: 'الوسيط والمدى', trimester: 3, prereqSkillIds: ['4AM-015'] },
      { skillId: '4AM-017', nameAr: 'الوضعية الإدماجية BEM', trimester: 3, prereqSkillIds: ['4AM-012', '4AM-016'] },
    ],
  };
}

function make4amItems(graph: PrerequisiteGraph): Item[] {
  const items: Item[] = [];
  for (const n of graph.nodes) {
    items.push(
      {
        id: `${n.skillId}-SCR-1`,
        skillId: n.skillId,
        role: 'screening',
        format: 'qcm',
        stem: `سؤال فرز أ لمهارة ${n.nameAr}.`,
        choices: [
          { id: 'a', text: `إجابة صحيحة ${n.skillId}` },
          { id: 'b', text: `خطأ شائع 1 ${n.skillId}`, misconceptionId: `M-${n.skillId}-1` },
          { id: 'c', text: `خطأ شائع 2 ${n.skillId}`, misconceptionId: `M-${n.skillId}-2` },
        ],
        answer: 'a',
        trimester: n.trimester,
        reviewedBy: 'Prof. Reviewer',
      },
      {
        id: `${n.skillId}-SCR-2`,
        skillId: n.skillId,
        role: 'screening',
        format: 'qcm',
        stem: `سؤال فرز ب لمهارة ${n.nameAr}.`,
        choices: [
          { id: 'a', text: `خطأ شائع 1 ${n.skillId}`, misconceptionId: `M-${n.skillId}-1` },
          { id: 'b', text: `إجابة صحيحة ${n.skillId}` },
          { id: 'c', text: `خطأ شائع 2 ${n.skillId}`, misconceptionId: `M-${n.skillId}-2` },
        ],
        answer: 'b',
        trimester: n.trimester,
        reviewedBy: 'Prof. Reviewer',
      },
      {
        id: `${n.skillId}-CONF-1`,
        skillId: n.skillId,
        role: 'confirm',
        format: 'qcm',
        stem: `مسبار تأكيد لمهارة ${n.nameAr}.`,
        choices: [
          { id: 'a', text: `خطأ مسبار 1 ${n.skillId}`, misconceptionId: `M-${n.skillId}-1` },
          { id: 'b', text: `خطأ مسبار 2 ${n.skillId}`, misconceptionId: `M-${n.skillId}-2` },
          { id: 'c', text: `جواب مسبار صحيح ${n.skillId}` },
        ],
        answer: 'c',
        trimester: n.trimester,
        reviewedBy: 'Prof. Reviewer',
      },
      {
        id: `${n.skillId}-TRF-1`,
        skillId: n.skillId,
        role: 'transfer',
        format: 'open',
        stem: `مهمة تحويل مفتوحة لمهارة ${n.nameAr}.`,
        answer: `حل نموذجي ${n.skillId}`,
        trimester: n.trimester,
        reviewedBy: 'Prof. Reviewer',
      },
      {
        id: `${n.skillId}-RET-1`,
        skillId: n.skillId,
        role: 'retention',
        format: 'numeric',
        stem: `تحقق احتفاظ مؤجّل لمهارة ${n.skillId}.`,
        answer: '42',
        trimester: n.trimester,
        reviewedBy: 'Prof. Reviewer',
      }
    );
  }
  return items;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function runScriptedSession(
  graph: PrerequisiteGraph,
  items: Item[],
  respond: (item: Item, stepIdx: number) => Omit<Response, 'itemId' | 'at'>
): { events: Response[]; report: AdaptiveReport } {
  const startMs = Date.UTC(2026, 11, 27, 9, 0, 0);
  let now = startMs;
  const events: Response[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < 100; i++) {
    const step = nextStep(graph, items, events, now, { startedAtMs: startMs });
    if ('done' in step) {
      return { events, report: step.done };
    }
    assert.ok(!seen.has(step.item.id), `Engine served duplicate item ${step.item.id}`);
    seen.add(step.item.id);
    const ans = respond(step.item, i);
    now += ans.ms;
    events.push({
      itemId: step.item.id,
      ...ans,
      at: new Date(now).toISOString(),
    });
  }
  throw new Error('Session did not terminate within safety bound');
}

test('test fixture 4AM bank passes strict validator', () => {
  const graph = make4amGraph();
  const items = make4amItems(graph);
  const res = validateAdaptive4amBank({ version: 'test', track: '4AM', graph, items });
  assert.equal(res.ok, true, JSON.stringify(res.errors, null, 2));
});

test('scripted student: ALL CORRECT & SURE starts mid-graph, infers prerequisites (never mastered), finishes faster than full 17 items', () => {
  const graph = make4amGraph();
  const items = make4amItems(graph);
  const depths = computeTopologicalDepths(graph);
  const maxDepth = Math.max(...depths.values());

  const first = nextStep(graph, items, [], Date.UTC(2026, 11, 27, 9, 0, 0));
  assert.ok('item' in first);
  const firstDepth = depths.get(first.item.skillId)!;
  assert.ok(
    firstDepth >= 1 && firstDepth < maxDepth,
    `Expected mid-graph start (1..${maxDepth - 1}), got depth ${firstDepth} (${first.item.skillId})`
  );

  const { events, report } = runScriptedSession(graph, items, (item) => ({
    choiceId: item.answer,
    correct: true,
    confidence: 'sure',
    ms: 15_000,
  }));

  assert.equal(report.stopReason, 'all_priority_resolved');
  assert.ok(
    events.length < graph.nodes.length,
    `Expected adaptive skipping (< 17 items), served ${events.length}`
  );
  assert.equal(report.confirmedGaps.length, 0);
  assert.ok(report.inferredSkills.length > 0, 'Expected skipped prerequisites to be marked inferred');
  for (const st of Object.values(report.statuses)) {
    assert.notEqual(st, 'mastered', 'Diagnostic screening must never directly grant mastered');
    assert.ok(st === 'likely' || st === 'inferred', `Unexpected status ${st} for all-correct student`);
  }
});

test('scripted student: ALL WRONG confirms gaps, backtracks prerequisites, stops cleanly at 20-item limit, marks unreached not_assessed', () => {
  const graph = make4amGraph();
  const items = make4amItems(graph);

  const { events, report } = runScriptedSession(graph, items, (item) => {
    const wrong = item.choices!.find((c) => c.id !== item.answer)!;
    return {
      choiceId: wrong.id,
      correct: false,
      confidence: 'sure',
      ms: 20_000,
    };
  });

  assert.equal(events.length, 20);
  assert.equal(report.stopReason, 'item_limit');
  assert.ok(report.confirmedGaps.length >= 9, `Expected >= 9 confirmed gaps, got ${report.confirmedGaps.length}`);
  assert.ok(report.notAssessedSkills.length > 0, 'Expected unreached skills reported as not_assessed');
  assert.ok(report.observedMisconceptions.length === 20);
  assert.ok(report.likelySkills.length === 0);
  assert.ok(report.inferredSkills.length === 0);
});

test('scripted student: ONE PLANTED GAP (4AM-003 radicals) is confirmed via prerequisite backtracking and ordered before dependents', () => {
  const graph = make4amGraph();
  const items = make4amItems(graph);
  // Student has a planted gap in 4AM-003 (radicals), causing failure on 4AM-003 and skills
  // that directly depend on radicals (4AM-005 trig, 4AM-006 identities, 4AM-009 distance)
  const weakSkills = new Set(['4AM-003', '4AM-005', '4AM-006', '4AM-009']);

  const { report } = runScriptedSession(graph, items, (item) => {
    if (weakSkills.has(item.skillId)) {
      const wrong = item.choices!.find((c) => c.id !== item.answer)!;
      return { choiceId: wrong.id, correct: false, confidence: 'unsure', ms: 25_000 };
    }
    return { choiceId: item.answer, correct: true, confidence: 'sure', ms: 15_000 };
  });

  assert.equal(report.statuses['4AM-003'], 'confirmed');
  // At least one dependent of 4AM-003 is confirmed, and prerequisite 4AM-003 appears BEFORE every dependent in confirmedGaps
  const confirmedDeps = ['4AM-005', '4AM-006', '4AM-009'].filter(
    (s) => report.statuses[s] === 'confirmed'
  );
  assert.ok(confirmedDeps.length >= 1, `Expected at least one confirmed dependent, got ${JSON.stringify(report.confirmedGaps)}`);
  for (const dep of confirmedDeps) {
    assert.ok(
      report.confirmedGaps.indexOf('4AM-003') < report.confirmedGaps.indexOf(dep),
      `Expected prerequisite 4AM-003 before ${dep} in ${JSON.stringify(report.confirmedGaps)}`
    );
  }
  // External 3AM prereq of confirmed gap 4AM-003 (3AM-009) is surfaced as recommendation
  assert.ok(
    report.externalPrereqRecommendations.some(
      (r) => r.forSkillId === '4AM-003' && r.externalPrereqSkillId === '3AM-009'
    )
  );
  // Direct prerequisite of 4AM-003 (4AM-002) was backtracked and passed -> 'likely'
  assert.equal(report.statuses['4AM-002'], 'likely');
});

test('scripted student: INTERRUPTED AND RESUMED produces exact same next item and final report', () => {
  const graph = make4amGraph();
  const items = make4amItems(graph);
  const startMs = Date.UTC(2026, 11, 27, 10, 0, 0);

  const policy = (item: Item) => {
    if (item.skillId === '4AM-010' || item.skillId === '4AM-011') {
      return { choiceId: 'dont_know' as const, correct: false, confidence: 'guess' as Confidence, ms: 12_000 };
    }
    return { choiceId: item.answer, correct: true, confidence: 'sure' as Confidence, ms: 18_000 };
  };

  // Full uninterrupted run
  const uninterrupted = runScriptedSession(graph, items, policy);

  // Split at event 5, serialize/deserialize JSON (simulating reload), and resume
  const savedEvents: Response[] = JSON.parse(JSON.stringify(uninterrupted.events.slice(0, 5)));
  const pauseTime = Date.parse(savedEvents[savedEvents.length - 1].at);

  const resumedFirst = nextStep(graph, items, savedEvents, pauseTime, { startedAtMs: startMs });
  assert.ok('item' in resumedFirst);
  assert.equal(resumedFirst.item.id, uninterrupted.events[5].itemId);

  // Complete resumed session
  let now = pauseTime;
  const resumedEvents = [...savedEvents];
  let finalReport: AdaptiveReport | null = null;
  for (let i = 0; i < 50; i++) {
    const step = nextStep(graph, items, resumedEvents, now, { startedAtMs: startMs });
    if ('done' in step) {
      finalReport = step.done;
      break;
    }
    const ans = policy(step.item);
    now += ans.ms;
    resumedEvents.push({ itemId: step.item.id, ...ans, at: new Date(now).toISOString() });
  }

  assert.ok(finalReport);
  assert.deepEqual(
    resumedEvents.map((e) => e.itemId),
    uninterrupted.events.map((e) => e.itemId)
  );
  assert.deepEqual(finalReport.statuses, uninterrupted.report.statuses);
  assert.deepEqual(finalReport.confirmedGaps, uninterrupted.report.confirmedGaps);
});

test('correct-but-guessing serves 2nd screening variant; "لا أعرف" twice confirms gap; probe-correct marks unstable and revisits at end', () => {
  const graph: PrerequisiteGraph = {
    track: '4AM',
    nodes: [
      { skillId: '4AM-001', nameAr: 'PGCD', trimester: 1, prereqSkillIds: [] },
      { skillId: '4AM-002', nameAr: 'x^2 = a', trimester: 1, prereqSkillIds: ['4AM-001'] },
    ],
  };
  const items = make4amItems(graph);
  const t0 = Date.UTC(2026, 11, 27, 11, 0, 0);

  // Case A: Correct while guessing on 4AM-002 -> status 'unknown' -> must serve 4AM-002-SCR-2 next
  const evGuess1: Response[] = [
    {
      itemId: '4AM-002-SCR-1',
      choiceId: 'a',
      correct: true,
      confidence: 'guess',
      ms: 5_000,
      at: new Date(t0 + 5_000).toISOString(),
    },
  ];
  assert.equal(deriveStatus('4AM-002', evGuess1, items, graph), 'unknown');
  const nextAfterGuess = nextStep(graph, items, evGuess1, t0 + 6_000, { startedAtMs: t0 });
  assert.ok('item' in nextAfterGuess);
  assert.equal(nextAfterGuess.item.id, '4AM-002-SCR-2');

  // Case B: "لا أعرف" twice on 4AM-002 -> 'confirmed' -> queues prerequisite 4AM-001
  const evDontKnow2: Response[] = [
    {
      itemId: '4AM-002-SCR-1',
      choiceId: 'dont_know',
      correct: false,
      ms: 4_000,
      at: new Date(t0 + 4_000).toISOString(),
    },
    {
      itemId: '4AM-002-CONF-1',
      choiceId: 'dont_know',
      correct: false,
      ms: 4_000,
      at: new Date(t0 + 8_000).toISOString(),
    },
  ];
  assert.equal(deriveStatus('4AM-002', evDontKnow2, items, graph), 'confirmed');
  const nextAfterDK = nextStep(graph, items, evDontKnow2, t0 + 9_000, { startedAtMs: t0 });
  assert.ok('item' in nextAfterDK);
  assert.equal(nextAfterDK.item.skillId, '4AM-001');

  // Case C: Wrong on screening -> suspected -> confirm probe correct -> unstable -> assess 4AM-001 -> revisit 4AM-002-SCR-2
  const evUnstable: Response[] = [
    {
      itemId: '4AM-002-SCR-1',
      choiceId: 'b',
      correct: false,
      confidence: 'sure',
      ms: 10_000,
      at: new Date(t0 + 10_000).toISOString(),
    },
    {
      itemId: '4AM-002-CONF-1',
      choiceId: 'c',
      correct: true,
      confidence: 'sure',
      ms: 10_000,
      at: new Date(t0 + 20_000).toISOString(),
    },
  ];
  assert.equal(deriveStatus('4AM-002', evUnstable, items, graph), 'unstable');
  // Next should assess remaining not_assessed skill 4AM-001 first
  const nextOther = nextStep(graph, items, evUnstable, t0 + 21_000, { startedAtMs: t0 });
  assert.ok('item' in nextOther);
  assert.equal(nextOther.item.skillId, '4AM-001');

  // Once 4AM-001 is likely, engine revisits unstable 4AM-002 with its 2nd screening variant
  const evAfterOther: Response[] = [
    ...evUnstable,
    {
      itemId: '4AM-001-SCR-1',
      choiceId: 'a',
      correct: true,
      confidence: 'sure',
      ms: 10_000,
      at: new Date(t0 + 31_000).toISOString(),
    },
  ];
  const revisit = nextStep(graph, items, evAfterOther, t0 + 32_000, { startedAtMs: t0 });
  assert.ok('item' in revisit);
  assert.equal(revisit.item.id, '4AM-002-SCR-2');
});

test('direct evidence always overrides prerequisite inference', () => {
  const graph: PrerequisiteGraph = {
    track: '4AM',
    nodes: [
      { skillId: '4AM-003', nameAr: 'Radicals', trimester: 1, prereqSkillIds: [] },
      { skillId: '4AM-005', nameAr: 'Trig', trimester: 1, prereqSkillIds: ['4AM-003'] },
      { skillId: '4AM-006', nameAr: 'Identities', trimester: 2, prereqSkillIds: ['4AM-003'] },
    ],
  };
  const items = make4amItems(graph);
  const t0 = Date.UTC(2026, 11, 27, 12, 0, 0);

  // Student passes 4AM-005 confidently -> 4AM-003 becomes 'inferred'
  const ev1: Response[] = [
    { itemId: '4AM-005-SCR-1', choiceId: 'a', correct: true, confidence: 'sure', ms: 10_000, at: new Date(t0).toISOString() },
  ];
  assert.equal(deriveStatus('4AM-003', ev1, items, graph), 'inferred');

  // Student fails 4AM-006 + confirm -> 4AM-006 is 'confirmed' -> engine MUST still backtrack to 4AM-003 even though it was inferred
  const ev2: Response[] = [
    ...ev1,
    { itemId: '4AM-006-SCR-1', choiceId: 'b', correct: false, confidence: 'sure', ms: 10_000, at: new Date(t0 + 10_000).toISOString() },
    { itemId: '4AM-006-CONF-1', choiceId: 'a', correct: false, confidence: 'sure', ms: 10_000, at: new Date(t0 + 20_000).toISOString() },
  ];
  const bt = nextStep(graph, items, ev2, t0 + 21_000, { startedAtMs: t0 });
  assert.ok('item' in bt);
  assert.equal(bt.item.skillId, '4AM-003');

  // Failing 4AM-003 directly overrides 'inferred' -> 'suspected' -> 'confirmed'
  const ev3: Response[] = [
    ...ev2,
    { itemId: '4AM-003-SCR-1', choiceId: 'b', correct: false, confidence: 'sure', ms: 10_000, at: new Date(t0 + 31_000).toISOString() },
    { itemId: '4AM-003-CONF-1', choiceId: 'a', correct: false, confidence: 'sure', ms: 10_000, at: new Date(t0 + 41_000).toISOString() },
  ];
  assert.equal(deriveStatus('4AM-003', ev3, items, graph), 'confirmed');
});

test('time limit stops session cleanly at 20 minutes', () => {
  const graph = make4amGraph();
  const items = make4amItems(graph);
  const startMs = Date.UTC(2026, 11, 27, 13, 0, 0);
  const events: Response[] = [
    {
      itemId: '4AM-006-SCR-1',
      choiceId: 'a',
      correct: true,
      confidence: 'sure',
      ms: 60_000,
      at: new Date(startMs + 60_000).toISOString(),
    },
  ];
  const res = nextStep(graph, items, events, startMs + 20 * 60 * 1000, { startedAtMs: startMs });
  assert.ok('done' in res);
  assert.equal(res.done.stopReason, 'time_limit');
  assert.ok(res.done.notAssessedSkills.length > 0);
});

test('transfer & retention lifecycle: unmarked open stays unpromoted, marked transfer -> pending_retention, passed retention -> mastered, failed retention -> confirmed', () => {
  const graph: PrerequisiteGraph = {
    track: '4AM',
    nodes: [{ skillId: '4AM-001', nameAr: 'PGCD', trimester: 1, prereqSkillIds: [] }],
  };
  const items = make4amItems(graph);
  const t0 = Date.UTC(2026, 11, 27, 14, 0, 0);

  const confirmedEvents: Response[] = [
    { itemId: '4AM-001-SCR-1', choiceId: 'b', correct: false, ms: 10_000, at: new Date(t0).toISOString() },
    { itemId: '4AM-001-CONF-1', choiceId: 'a', correct: false, ms: 10_000, at: new Date(t0 + 10_000).toISOString() },
  ];
  assert.equal(deriveStatus('4AM-001', confirmedEvents, items, graph), 'confirmed');

  // Open transfer submitted but not yet teacher-marked (correct: null) -> remains confirmed
  const unmarkedTransfer: Response[] = [
    ...confirmedEvents,
    { itemId: '4AM-001-TRF-1', choiceId: 'open_response', correct: null, ms: 90_000, at: new Date(t0 + 100_000).toISOString() },
  ];
  assert.equal(deriveStatus('4AM-001', unmarkedTransfer, items, graph), 'confirmed');

  // Teacher marks transfer correct -> pending_retention
  const passedTransfer: Response[] = [
    ...confirmedEvents,
    { itemId: '4AM-001-TRF-1', choiceId: 'open_response', correct: true, ms: 90_000, at: new Date(t0 + 100_000).toISOString() },
  ];
  assert.equal(deriveStatus('4AM-001', passedTransfer, items, graph), 'pending_retention');

  // 6 days later, retention check passed -> mastered
  const passedRetention: Response[] = [
    ...passedTransfer,
    { itemId: '4AM-001-RET-1', choiceId: '42', correct: true, ms: 40_000, at: new Date(t0 + 6 * 86_400_000).toISOString() },
  ];
  assert.equal(deriveStatus('4AM-001', passedRetention, items, graph), 'mastered');

  // Failed retention check returns the skill to confirmed
  const failedRetention: Response[] = [
    ...passedTransfer,
    { itemId: '4AM-001-RET-1', choiceId: '99', correct: false, ms: 40_000, at: new Date(t0 + 6 * 86_400_000).toISOString() },
  ];
  assert.equal(deriveStatus('4AM-001', failedRetention, items, graph), 'confirmed');
});

test('200 seeded random-guess runs NEVER yield mastered (and pure-guess runs never yield likely or mastered)', () => {
  const graph = make4amGraph();
  const items = make4amItems(graph);
  const confidences: Confidence[] = ['sure', 'unsure', 'guess'];

  // Part A: 100 runs where student randomly picks choices AND taps 'guess'
  for (let seed = 1; seed <= 100; seed++) {
    const rng = mulberry32(seed * 7919);
    const { events, report } = runScriptedSession(graph, items, (item) => {
      const choices = item.choices!;
      const pick = choices[Math.floor(rng() * choices.length)];
      return {
        choiceId: pick.id,
        correct: pick.id === item.answer,
        confidence: 'guess',
        ms: 8_000,
      };
    });
    assert.ok(events.length <= 20);
    const statuses = deriveAllStatuses(graph, items, events);
    for (const [sid, st] of Object.entries(statuses)) {
      assert.notEqual(st, 'mastered', `Seed ${seed} pure-guess yielded mastered on ${sid}`);
      assert.notEqual(st, 'likely', `Seed ${seed} pure-guess yielded likely on ${sid}`);
      assert.notEqual(st, 'inferred', `Seed ${seed} pure-guess yielded inferred on ${sid}`);
    }
    assert.equal(report.likelySkills.length, 0);
  }

  // Part B: 100 runs where student randomly picks choices AND random confidence (including 'sure')
  for (let seed = 101; seed <= 200; seed++) {
    const rng = mulberry32(seed * 104729);
    const { events, report } = runScriptedSession(graph, items, (item) => {
      const choices = item.choices!;
      const roll = rng();
      if (roll < 0.2) {
        return { choiceId: 'dont_know', correct: false, ms: 5_000 };
      }
      const pick = choices[Math.floor(rng() * choices.length)];
      const conf = confidences[Math.floor(rng() * confidences.length)];
      return {
        choiceId: pick.id,
        correct: pick.id === item.answer,
        confidence: conf,
        ms: 10_000,
      };
    });
    assert.ok(events.length <= 20);
    for (const [sid, st] of Object.entries(report.statuses)) {
      assert.notEqual(st, 'mastered', `Seed ${seed} random-choice run yielded mastered on ${sid}`);
    }
  }
});
