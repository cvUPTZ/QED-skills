import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isAdaptive4amEnabled,
  validateAdaptive4amBank,
  filterStudentReadyItems,
  findPrerequisiteCycles,
  type Adaptive4amBank,
  type Item,
} from '../src/lib/adaptive4am/index.ts';

function makeValidSkillItems(skillId: string, trimester: 1 | 2 | 3 = 1): Item[] {
  return [
    {
      id: `${skillId}-SCR-1`,
      skillId,
      role: 'screening',
      format: 'qcm',
      stem: `احسب القاسم المشترك الأكبر للعددين $84$ و $36$ (${skillId} نموذج أ).`,
      choices: [
        { id: 'a', text: '$12$' },
        { id: 'b', text: '$6$', misconceptionId: `M-${skillId}-SUBMULTIPLE` },
        { id: 'c', text: '$4$', misconceptionId: `M-${skillId}-LAST_DIVISOR` },
      ],
      answer: 'a',
      trimester,
      reviewedBy: 'Prof. Benali',
    },
    {
      id: `${skillId}-SCR-2`,
      skillId,
      role: 'screening',
      format: 'qcm',
      stem: `ما هو القاسم المشترك الأكبر للعددين $90$ و $54$ (${skillId} نموذج ب)؟`,
      choices: [
        { id: 'a', text: '$9$', misconceptionId: `M-${skillId}-SUBMULTIPLE` },
        { id: 'b', text: '$18$' },
        { id: 'c', text: '$6$', misconceptionId: `M-${skillId}-LAST_DIVISOR` },
      ],
      answer: 'b',
      trimester,
      reviewedBy: 'Prof. Benali',
    },
    {
      id: `${skillId}-CONF-1`,
      skillId,
      role: 'confirm',
      format: 'numeric',
      stem: `أوجد القاسم المشترك الأكبر للعددين $75$ و $45$.`,
      answer: '15',
      trimester,
      reviewedBy: 'Prof. Benali',
    },
    {
      id: `${skillId}-TRF-1`,
      skillId,
      role: 'transfer',
      format: 'open',
      stem: `لدى بائع $120$ قلمًا و $96$ كراسًا، يريد توزيعها في علب متماثلة بأكبر عدد ممكن. ما عدد العلب؟`,
      answer: '24 علبة',
      trimester,
      reviewedBy: 'Prof. Benali',
    },
    {
      id: `${skillId}-RET-1`,
      skillId,
      role: 'retention',
      format: 'numeric',
      stem: `احسب $\\text{PGCD}(108; 72)$ ثم اختزل الكسر $\\dfrac{72}{108}$.`,
      answer: '36 ; 2/3',
      trimester,
      reviewedBy: 'Prof. Benali',
    },
  ];
}

function makeValidBank(): Adaptive4amBank {
  return {
    version: '2026.12-test',
    track: '4AM',
    graph: {
      track: '4AM',
      nodes: [
        { skillId: '4AM-001', nameAr: 'حساب PGCD', trimester: 1, prereqSkillIds: ['3AM-002'] },
        { skillId: '4AM-002', nameAr: 'حل x^2 = a', trimester: 1, prereqSkillIds: ['4AM-001'] },
      ],
    },
    misconceptions: [
      {
        id: 'M-4AM-001-SUBMULTIPLE',
        skillId: '4AM-001',
        labelAr: 'قاسم مشترك غير أكبر',
        explanationAr: 'أخذ قاسماً مشتركاً وتوقف قبل إيجاد القاسم الأكبر.',
      },
      {
        id: 'M-4AM-001-LAST_DIVISOR',
        skillId: '4AM-001',
        labelAr: 'الخلط بين الباقي والحاصل',
        explanationAr: 'أخذ الحاصل الأخير بدل آخر باقٍ غير معدوم.',
      },
      {
        id: 'M-4AM-002-SUBMULTIPLE',
        skillId: '4AM-002',
        labelAr: 'نسيان الحل السالب',
        explanationAr: 'اكتفى بالجذر الموجب فقط.',
      },
      {
        id: 'M-4AM-002-LAST_DIVISOR',
        skillId: '4AM-002',
        labelAr: 'قسمة على 2 بدل الجذر',
        explanationAr: 'قسم العدد على 2 بدل حساب جذره التربيعي.',
      },
    ],
    items: [...makeValidSkillItems('4AM-001', 1), ...makeValidSkillItems('4AM-002', 1)],
    workedExamples: [
      {
        skillId: '4AM-001',
        problemAr: 'احسب $\\text{PGCD}(84; 36)$ بخوارزمية إقليدس.',
        stepsAr: ['$84 = 36 \\times 2 + 12$', '$36 = 12 \\times 3 + 0$'],
        finalAnswerAr: '$\\text{PGCD}(84; 36) = 12$.',
        reviewedBy: 'Prof. Benali',
      },
    ],
  };
}

test('feature flag: adaptive4am is OFF by default and respects explicit opt-in', () => {
  assert.equal(isAdaptive4amEnabled({ search: '', storage: null, envValue: undefined }), false);
  assert.equal(isAdaptive4amEnabled({ search: '?adaptive4am=1', storage: null }), true);
  assert.equal(isAdaptive4amEnabled({ search: '?adaptive4am=0', storage: null }), false);
  assert.equal(
    isAdaptive4amEnabled({
      search: '',
      storage: { getItem: (k: string) => (k === 'adaptive4am' ? '1' : null) },
    }),
    true
  );
  assert.equal(isAdaptive4amEnabled({ override: true }), true);
  assert.equal(isAdaptive4amEnabled({ override: false, search: '?adaptive4am=1' }), false);
});

test('validates a complete, teacher-reviewed bank with zero errors', () => {
  const res = validateAdaptive4amBank(makeValidBank());
  assert.equal(res.ok, true, JSON.stringify(res.errors, null, 2));
  assert.equal(res.errors.length, 0);
});

test('rejects a wrong QCM choice with no misconceptionId', () => {
  const bank = makeValidBank();
  delete bank.items[0].choices![1].misconceptionId;
  const res = validateAdaptive4amBank(bank);
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.code === 'WRONG_CHOICE_NO_MISCONCEPTION' && e.choiceId === 'b'));
});

test('rejects a wrong QCM choice referencing an unknown misconceptionId', () => {
  const bank = makeValidBank();
  bank.items[0].choices![1].misconceptionId = 'M-DOES-NOT-EXIST';
  const res = validateAdaptive4amBank(bank);
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.code === 'UNKNOWN_MISCONCEPTION_ID'));
});

test('rejects a correct QCM choice carrying a misconceptionId', () => {
  const bank = makeValidBank();
  bank.items[0].choices![0].misconceptionId = 'M-4AM-001-SUBMULTIPLE';
  const res = validateAdaptive4amBank(bank);
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.code === 'CORRECT_CHOICE_HAS_MISCONCEPTION'));
});

test('rejects duplicate choices (both duplicate id and duplicate normalized text)', () => {
  const bankDupId = makeValidBank();
  bankDupId.items[0].choices![2].id = 'b';
  const resId = validateAdaptive4amBank(bankDupId);
  assert.equal(resId.ok, false);
  assert.ok(resId.errors.some((e) => e.code === 'DUPLICATE_CHOICE'));

  const bankDupText = makeValidBank();
  bankDupText.items[0].choices![2].text = '  $6$  ';
  const resText = validateAdaptive4amBank(bankDupText);
  assert.equal(resText.ok, false);
  assert.ok(resText.errors.some((e) => e.code === 'DUPLICATE_CHOICE'));
});

test('rejects an item whose answer is not among the choices', () => {
  const bank = makeValidBank();
  bank.items[0].answer = 'z';
  const res = validateAdaptive4amBank(bank);
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.code === 'ANSWER_NOT_IN_CHOICES'));
});

test('rejects placeholder text in item stem, choice text, answer, and worked examples', () => {
  const bank1 = makeValidBank();
  bank1.items[3].stem = 'مهمة تحويل مستقلة (0 تلميحات) بأرقام جديدة تقيس PGCD.';
  assert.ok(validateAdaptive4amBank(bank1).errors.some((e) => e.code === 'PLACEHOLDER_TEXT'));

  const bank2 = makeValidBank();
  bank2.items[4].stem = 'أعِد إنجاز مهمة انتقال مماثلة بسياق مختلف للتحقق من ثبات الإتقان.';
  assert.ok(validateAdaptive4amBank(bank2).errors.some((e) => e.code === 'PLACEHOLDER_TEXT'));

  const bank3 = makeValidBank();
  bank3.items[0].choices![2].text = 'TODO fill distractor';
  assert.ok(validateAdaptive4amBank(bank3).errors.some((e) => e.code === 'PLACEHOLDER_TEXT'));

  const bank4 = makeValidBank();
  bank4.workedExamples![0].problemAr = 'مثال موازٍ بدون كشف الحل: راجع متطلب المهارة ثم أعد المحاولة بأرقام أبسط.';
  assert.ok(validateAdaptive4amBank(bank4).errors.some((e) => e.code === 'PLACEHOLDER_TEXT'));
});

test('rejects prerequisite cycles (2-cycle, 3-cycle, and self-loop)', () => {
  const bank2Cycle = makeValidBank();
  bank2Cycle.graph.nodes[0].prereqSkillIds = ['4AM-002'];
  const res2 = validateAdaptive4amBank(bank2Cycle);
  assert.equal(res2.ok, false);
  assert.ok(res2.errors.some((e) => e.code === 'PREREQ_CYCLE'));

  const selfLoopCycles = findPrerequisiteCycles({
    track: '4AM',
    nodes: [{ skillId: '4AM-001', nameAr: 'A', trimester: 1, prereqSkillIds: ['4AM-001'] }],
  });
  assert.equal(selfLoopCycles.length, 1);

  const threeCycles = findPrerequisiteCycles({
    track: '4AM',
    nodes: [
      { skillId: 'A', nameAr: 'A', trimester: 1, prereqSkillIds: ['B'] },
      { skillId: 'B', nameAr: 'B', trimester: 1, prereqSkillIds: ['C'] },
      { skillId: 'C', nameAr: 'C', trimester: 1, prereqSkillIds: ['A'] },
    ],
  });
  assert.equal(threeCycles.length, 1);
});

test('rejects a skill missing any part of its five-item set', () => {
  const bankMissingScreening = makeValidBank();
  bankMissingScreening.items = bankMissingScreening.items.filter((i) => i.id !== '4AM-001-SCR-2');
  const resScr = validateAdaptive4amBank(bankMissingScreening);
  assert.equal(resScr.ok, false);
  assert.ok(
    resScr.errors.some(
      (e) => e.code === 'MISSING_FIVE_ITEM_SET' && e.skillId === '4AM-001' && e.message.includes('screening: 1/2')
    )
  );

  const bankMissingRetention = makeValidBank();
  bankMissingRetention.items = bankMissingRetention.items.filter((i) => i.id !== '4AM-002-RET-1');
  const resRet = validateAdaptive4amBank(bankMissingRetention);
  assert.equal(resRet.ok, false);
  assert.ok(
    resRet.errors.some(
      (e) => e.code === 'MISSING_FIVE_ITEM_SET' && e.skillId === '4AM-002' && e.message.includes('retention: 0/1')
    )
  );
});

test('rejects invalid role/format combinations', () => {
  const bank = makeValidBank();
  bank.items[0].format = 'open'; // screening must be qcm
  const res = validateAdaptive4amBank(bank);
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.code === 'INVALID_ROLE_FORMAT'));
});

test('rejects unreviewed items and guarantees filterStudentReadyItems never exposes them to students', () => {
  const bank = makeValidBank();
  delete bank.items[0].reviewedBy;
  bank.items[1].reviewedBy = '   ';

  const res = validateAdaptive4amBank(bank);
  assert.equal(res.ok, false);
  const unreviewedErrors = res.errors.filter((e) => e.code === 'UNREVIEWED_ITEM');
  assert.equal(unreviewedErrors.length, 2);

  const studentSafe = filterStudentReadyItems(bank.items, {
    graph: bank.graph,
    misconceptions: bank.misconceptions,
  });
  assert.equal(studentSafe.length, bank.items.length - 2);
  assert.ok(studentSafe.every((it) => Boolean(it.reviewedBy?.trim())));
  assert.ok(!studentSafe.some((it) => it.id === bank.items[0].id || it.id === bank.items[1].id));
});
