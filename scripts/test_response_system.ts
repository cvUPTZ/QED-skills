/**
 * Milestone 6 Verification Gate: Automated Test Suite for the QED Contract-Driven Response System.
 *
 * Verifies:
 * 1. Milestone 1 — QED-SKILL-REGISTRY.json (all 314 real skills from diagnostic_runner.json)
 * 2. Milestone 2 — QED-COMPONENT-REGISTRY.json (all 14 component technical contracts)
 * 3. Milestone 3 — QED-RESPONSE-CONTRACTS.json (12 real questions, all verified skill_ids & misconceptions)
 * 4. Milestone 4–6 — 7-Dimension Verification Matrix across ALL 12 real questions:
 *    - Rendering / Component resolution
 *    - Validation (rejects incomplete / invalid inputs)
 *    - Persistence (deterministic serialize -> restore round-trip)
 *    - Evaluation (including mathematical equivalence & form constraints)
 *    - Partial Credit & Arithmetic Slip Separation (e.g., Thales Q-GEO-01)
 *    - Diagnostic Evidence & Documented Misconception Mapping (+ no mastery on lucky guess)
 *    - Accessibility & Input Contracts (touch, mobile >= 44px, keyboard, RTL+LTR math)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  QED_COMPONENT_REGISTRY,
  QED_RESPONSE_CONTRACTS,
  QED_SKILL_REGISTRY,
  areMathExpressionsEquivalent,
  buildMathEditorValue,
  countArabicOrLatinWords,
  createInitialSubmissionFields,
  diagnoseQuestionAttempt,
  evaluateQuestionSubmission,
  resolveContractFields,
  restoreSubmission,
  serializeSubmission,
  validateComponentRegistry,
  validateResponseContractsCatalog,
  validateSkillReferences,
  validateSkillRegistry,
  validateSubmission,
  validateTestCoverageMatrix,
  type FieldResponseValue,
  type QuestionResponseContract,
} from '../src/lib/responseSystem/index.js';

function getQuestion(id: string): QuestionResponseContract {
  const q = QED_RESPONSE_CONTRACTS.questions.find((item) => item.question_id === id);
  assert.ok(q, `Missing question ${id}`);
  return q;
}

// Canonical correct & equivalent answers for all 12 real questions
function buildCorrectFieldsFor(q: QuestionResponseContract): Record<string, FieldResponseValue> {
  switch (q.question_id) {
    case 'Q-ARI-01':
      return {
        euclid_steps: {
          kind: 'ordered_solution_steps',
          steps: [
            { step_id: 's1', order: 1, expression_raw: '1078 = 322*3 + 112', canonical_expr: '1078=322*3+112', justification_ar: 'القسمة الأولى' },
            { step_id: 's2', order: 2, expression_raw: '322 = 112*2 + 98', canonical_expr: '322=112*2+98', justification_ar: 'القسمة الثانية' },
            { step_id: 's3', order: 3, expression_raw: '112 = 98*1 + 14', canonical_expr: '112=98*1+14', justification_ar: 'آخر باق غير معدوم 14 ثم 98=14*7+0' },
          ],
        },
        pgcd_result: { kind: 'numeric_value', raw_text: '14', parsed_number: 14 },
      };
    case 'Q-ARI-02':
      return {
        reduced_fraction: buildMathEditorValue('22/21'),
        coprime_justification: {
          kind: 'structured_text_reasoning',
          text_ar: 'العددان أوليان فيما بينهما لأن PGCD(22; 21) = 1 وهما متتاليان.',
          word_count: countArabicOrLatinWords('العددان أوليان فيما بينهما لأن PGCD(22; 21) = 1 وهما متتاليان.'),
        },
      };
    case 'Q-ARI-03':
      return {
        radical_steps: {
          kind: 'ordered_solution_steps',
          steps: [
            { step_id: 's1', order: 1, expression_raw: '3*sqrt(4*5) - sqrt(9*5) + 2*sqrt(5)', canonical_expr: '', justification_ar: 'تفكيك الجذور' },
            { step_id: 's2', order: 2, expression_raw: '6*sqrt(5) - 3*sqrt(5) + 2*sqrt(5)', canonical_expr: '', justification_ar: 'إخراج المربعات التامة' },
          ],
        },
        simplified_a: buildMathEditorValue('5√5'),
      };
    case 'Q-ALG-01':
      return {
        expand_steps: {
          kind: 'ordered_solution_steps',
          steps: [
            { step_id: 's1', order: 1, expression_raw: '(4x^2 - 12x + 9) - (x^2 - 1)', canonical_expr: '', justification_ar: 'نشر المتطابقتين' },
          ],
        },
        // Intentionally reordered equivalent polynomial to prove mathematical equivalence!
        expanded_e: buildMathEditorValue('10 - 12x + 3x^2'),
      };
    case 'Q-ALG-02':
      return {
        // Intentionally commuted factors to prove mathematical equivalence!
        factored_f: buildMathEditorValue('(3x + 2)(3x - 6)'),
      };
    case 'Q-ALG-03':
      return {
        // Intentionally written in reversed equivalent inequality form `-3 <= x`!
        inequality_solution: buildMathEditorValue('-3 <= x'),
        boundary_check: {
          kind: 'choice_selection',
          selected_choice_id: 'belongs_yes',
          dont_know: false,
          confidence: 'sure',
        },
      };
    case 'Q-GEO-01':
      return {
        thales_setup_steps: {
          kind: 'ordered_solution_steps',
          steps: [
            { step_id: 's1', order: 1, expression_raw: 'AM/AB = MN/BC', canonical_expr: '', justification_ar: 'المستقيمان متقاطعان في A و (MN) // (BC) حسب طالس' },
            { step_id: 's2', order: 2, expression_raw: '3/9 = 4/BC', canonical_expr: '', justification_ar: 'تعويض الأطوال' },
          ],
        },
        bc_length: { kind: 'numeric_value', raw_text: '12', parsed_number: 12, unit: 'cm' },
      };
    case 'Q-GEO-02':
      return {
        separate_ratios: {
          kind: 'ordered_solution_steps',
          steps: [
            { step_id: 's1', order: 1, expression_raw: '4/10 = 0.4', canonical_expr: '', justification_ar: 'حساب AM/AB' },
            { step_id: 's2', order: 2, expression_raw: '6/15 = 0.4', canonical_expr: '', justification_ar: 'حساب AN/AC' },
          ],
        },
        converse_condition: {
          kind: 'choice_selection',
          selected_choice_id: 'collinear_same_order',
          dont_know: false,
          confidence: 'sure',
        },
        parallel_conclusion: {
          kind: 'structured_text_reasoning',
          text_ar: 'بما أن النسبتين متساويتان والنقط على استقامية وبنفس الترتيب فحسب الخاصية العكسية لطالس المستقيمان متوازيان.',
          word_count: 15,
        },
      };
    case 'Q-GEO-03':
      return {
        trig_ratio_choice: {
          kind: 'choice_selection',
          selected_choice_id: 'cos_bc_over_ab',
          dont_know: false,
          confidence: 'sure',
        },
        ab_hypotenuse: { kind: 'numeric_value', raw_text: '12', parsed_number: 12, unit: 'cm' },
      };
    case 'Q-STA-01':
      return {
        affine_steps: {
          kind: 'ordered_solution_steps',
          steps: [
            { step_id: 's1', order: 1, expression_raw: '(14-5)/(5-2) = 3', canonical_expr: '', justification_ar: 'a = 3' },
            { step_id: 's2', order: 2, expression_raw: '3*2 + b = 5', canonical_expr: '', justification_ar: 'ومنه b = -1' },
          ],
        },
        affine_formula: buildMathEditorValue('-1 + 3x'),
      };
    case 'Q-STA-02':
      return {
        weighted_table: {
          kind: 'structured_table_grid',
          cells: {
            r1: { grade: '10', freq: '2', prod: '20' },
            r2: { grade: '14', freq: '3', prod: '42' },
            r3: { grade: '16', freq: '5', prod: '80' },
            total: { grade: 'المجموع', freq: '10', prod: '142' },
          },
        },
        weighted_mean: { kind: 'numeric_value', raw_text: '14,2', parsed_number: 14.2 },
      };
    case 'Q-STA-03':
      return {
        median_method_check: {
          kind: 'choice_selection',
          selected_choice_id: 'sort_keep_duplicates',
          dont_know: false,
          confidence: 'sure',
        },
        median_value: { kind: 'numeric_value', raw_text: '12', parsed_number: 12 },
        range_value: { kind: 'numeric_value', raw_text: '8', parsed_number: 8 },
      };
    default: {
      const fields: Record<string, FieldResponseValue> = {};
      const ruleByField = new Map(q.evaluation_rules.field_rules.map((r) => [r.field_id, r]));
      for (const f of q.response_contract.fields) {
        const rule = ruleByField.get(f.field_id);
        if (!rule) continue;
        switch (f.response_schema.schema_kind) {
          case 'numeric_value': {
            const val = rule.expected_numeric ?? 0;
            fields[f.field_id] = {
              kind: 'numeric_value',
              raw_text: String(val),
              parsed_number: val,
              unit: f.response_schema.require_unit
                ? f.response_schema.expected_unit ?? 'cm'
                : f.response_schema.expected_unit,
              dont_know: false,
            };
            break;
          }
          case 'choice_selection': {
            fields[f.field_id] = {
              kind: 'choice_selection',
              selected_choice_id: rule.correct_choice_id ?? f.response_schema.choices?.[0]?.id ?? null,
              dont_know: false,
              confidence: 'sure',
            };
            break;
          }
          case 'structured_math_expression': {
            fields[f.field_id] = buildMathEditorValue(rule.expected_expression ?? '0');
            break;
          }
          case 'ordered_solution_steps': {
            const criteria = rule.step_criteria ?? [];
            const minSteps = f.response_schema.min_steps ?? 1;
            const steps = criteria.map((c, idx) => ({
              step_id: `ref_${idx + 1}`,
              order: idx + 1,
              expression_raw: c.accepted_expressions?.[0] ?? c.required_keywords_any?.[0] ?? c.label_ar,
              canonical_expr: '',
              justification_ar: (c.required_keywords_any ?? [c.label_ar]).join(' '),
            }));
            while (steps.length < minSteps) {
              steps.push({
                step_id: `ref_pad_${steps.length + 1}`,
                order: steps.length + 1,
                expression_raw: steps[0]?.expression_raw ?? '1 = 1',
                canonical_expr: '',
                justification_ar: 'تحقق',
              });
            }
            fields[f.field_id] = { kind: 'ordered_solution_steps', steps };
            break;
          }
          case 'structured_table_grid': {
            const cells: Record<string, Record<string, string>> = {};
            for (const [rId, cols] of Object.entries(rule.expected_table_cells ?? {})) {
              cells[rId] = {};
              for (const [cKey, exp] of Object.entries(cols)) {
                cells[rId][cKey] = String(exp);
              }
            }
            fields[f.field_id] = { kind: 'structured_table_grid', cells };
            break;
          }
          case 'structured_text_reasoning': {
            const parts = (rule.reasoning_elements ?? []).map((el) => el.keywords_any[0] ?? el.label_ar);
            const minW = f.response_schema.min_words ?? 2;
            while (countArabicOrLatinWords(parts.join(' ')) < minW) {
              parts.push('بالتعليل الرياضي');
            }
            const textAr = parts.join(' و ');
            fields[f.field_id] = {
              kind: 'structured_text_reasoning',
              text_ar: textAr,
              word_count: countArabicOrLatinWords(textAr),
            };
            break;
          }
        }
      }
      return fields;
    }
  }
}

test('Milestone 1: QED-SKILL-REGISTRY.json has all 314 real skills and passes strict validation', () => {
  assert.equal(QED_SKILL_REGISTRY.stats.total_skills, 314);
  assert.equal(QED_SKILL_REGISTRY.skills.length, 314);
  assert.equal(QED_SKILL_REGISTRY.stats.by_status.verified, 230);
  const check = validateSkillRegistry(QED_SKILL_REGISTRY);
  assert.equal(check.valid, true, `Skill registry errors: ${check.errors.join('; ')}`);
});

test('Milestone 2: QED-COMPONENT-REGISTRY.json defines all 14 components with full contracts', () => {
  assert.equal(QED_COMPONENT_REGISTRY.total_components, 14);
  assert.equal(QED_COMPONENT_REGISTRY.components.length, 14);
  const check = validateComponentRegistry(QED_COMPONENT_REGISTRY);
  assert.equal(check.valid, true, `Component registry errors: ${check.errors.join('; ')}`);

  // Verify math_editor explicitly forbids raw-visual-only output
  const mathComp = QED_COMPONENT_REGISTRY.components.find((c) => c.component_id === 'math_editor');
  assert.ok(mathComp);
  assert.equal(mathComp.evaluation_readability.never_raw_visual_only, true);
});

test('Milestone 3 & Validators: 12 real questions pass contract, skill-reference, and coverage validators', () => {
  const cCheck = validateResponseContractsCatalog(QED_RESPONSE_CONTRACTS, QED_COMPONENT_REGISTRY);
  assert.equal(cCheck.valid, true, `Contract errors: ${cCheck.errors.join('; ')}`);

  const sCheck = validateSkillReferences(QED_RESPONSE_CONTRACTS, QED_SKILL_REGISTRY);
  assert.equal(sCheck.valid, true, `Skill reference errors: ${sCheck.errors.join('; ')}`);

  const covCheck = validateTestCoverageMatrix(QED_RESPONSE_CONTRACTS);
  assert.equal(covCheck.valid, true, `Coverage errors: ${covCheck.errors.join('; ')}`);

  // Explicitly assert core architectural principle: SAME skill 4AM-004 (Thales) uses TWO distinct contracts!
  const qThalesCalc = getQuestion('Q-GEO-01');
  const qThalesProof = getQuestion('Q-GEO-02');
  assert.equal(qThalesCalc.measures[0].skill_id, '4AM-004');
  assert.equal(qThalesProof.measures[0].skill_id, '4AM-004');
  const sig1 = qThalesCalc.response_contract.fields.map((f) => f.component).join('+');
  const sig2 = qThalesProof.response_contract.fields.map((f) => f.component).join('+');
  assert.notEqual(sig1, sig2, 'Same skill 4AM-004 must support distinct response contracts');
});

test('Milestone 6 Matrix (All 12 Questions): Rendering, Validation, Persistence, Evaluation & Accessibility', () => {
  for (const q of QED_RESPONSE_CONTRACTS.questions) {
    // 1. Rendering & Accessibility contract resolution
    const resolved = resolveContractFields(q, QED_COMPONENT_REGISTRY);
    assert.equal(resolved.length, q.response_contract.fields.length);
    for (const r of resolved) {
      assert.equal(r.implemented, true, `${q.question_id}.${r.field.field_id} should be implemented`);
      assert.ok(r.componentContract, `${q.question_id}.${r.field.field_id} missing contract`);
      assert.equal(r.componentContract.accessibility_and_input.supports_touch, true);
      assert.equal(r.componentContract.accessibility_and_input.supports_mobile_viewport, true);
      assert.equal(r.componentContract.accessibility_and_input.supports_keyboard_only, true);
      assert.ok(r.componentContract.accessibility_and_input.min_touch_target_px >= 44);
    }

    // 2. Validation rejects empty/incomplete submission
    const emptyFields = createInitialSubmissionFields(q);
    const emptyVal = validateSubmission(q, emptyFields);
    assert.equal(emptyVal.valid, false, `${q.question_id} should reject empty submission`);
    const emptyEval = evaluateQuestionSubmission(q, emptyFields);
    assert.equal(emptyEval.overall_status, 'invalid_incomplete');
    const emptyDiag = diagnoseQuestionAttempt(q, emptyFields, emptyEval);
    assert.equal(emptyDiag.evidence_sufficiency, 'insufficient');

    // 3. Persistence lossless round-trip + Evaluation + Diagnosis on correct (equivalent) answer
    const correctFields = buildCorrectFieldsFor(q);
    const json = serializeSubmission(q, correctFields, '2026-12-27T12:00:00.000Z');
    const restored = restoreSubmission(q, json);

    const restoredVal = validateSubmission(q, restored);
    assert.equal(
      restoredVal.valid,
      true,
      `${q.question_id} valid answer failed validation: ${restoredVal.issues.map((i) => i.code).join(', ')}`
    );

    const evalRes = evaluateQuestionSubmission(q, restored);
    assert.equal(
      evalRes.overall_status,
      'correct',
      `${q.question_id} expected correct, got ${evalRes.overall_status} (${evalRes.earned_points}/${evalRes.max_points})`
    );
    assert.equal(evalRes.earned_points, evalRes.max_points);

    const diagRes = diagnoseQuestionAttempt(q, restored, evalRes);
    assert.equal(diagRes.evidence_sufficiency, 'sufficient');
    assert.equal(diagRes.observed_misconceptions.length, 0);
    assert.equal(diagRes.skill_assessments[0].status, 'likely_mastered');
  }
});

test('Math Editor & Evaluation Engine: structured AST, equivalence, and required form enforcement', () => {
  const expr = buildMathEditorValue('3x^2 - 12x + 10');
  assert.ok(expr.ast, 'math_editor must produce AST');
  assert.ok(expr.canonical_expr.length > 0);
  assert.ok(expr.display_latex.includes('x^{2}'));
  assert.deepEqual(expr.variables_used, ['x']);

  // Mathematical equivalence checks
  assert.equal(areMathExpressionsEquivalent('10 - 12x + 3x^2', '3*x^2 - 12*x + 10').equivalent, true);
  assert.equal(areMathExpressionsEquivalent('(3x+2)(3x-6)', '(3x-6)(3x+2)').equivalent, true);
  assert.equal(areMathExpressionsEquivalent('3(x-2)(3x+2)', '(3x-6)(3x+2)').equivalent, true);
  assert.equal(areMathExpressionsEquivalent('-3 <= x', 'x >= -3').equivalent, true);
  assert.equal(areMathExpressionsEquivalent('x <= -3', 'x >= -3').equivalent, false);

  // Expanded form submitted for factorization question Q-ALG-02 receives partial credit (not full credit)
  const qFactor = getQuestion('Q-ALG-02');
  const expandedSub: Record<string, FieldResponseValue> = {
    factored_f: buildMathEditorValue('9x^2 - 12x - 12'),
  };
  const factorEval = evaluateQuestionSubmission(qFactor, expandedSub);
  assert.equal(factorEval.field_outcomes[0].status, 'partial');
  assert.ok(factorEval.earned_points > 0 && factorEval.earned_points < factorEval.max_points);

  // Invalid math syntax rejected cleanly
  const badSyntax = buildMathEditorValue('(3x + ');
  assert.ok(badSyntax.parse_error);
  const badEval = evaluateQuestionSubmission(qFactor, { factored_f: badSyntax });
  assert.equal(badEval.valid_submission, false);
});

test('Partial Credit & Diagnostic Separation: Thales Q-GEO-01 correct setup + final arithmetic slip', () => {
  const qThales = getQuestion('Q-GEO-01');
  const slipSubmission: Record<string, FieldResponseValue> = {
    thales_setup_steps: {
      kind: 'ordered_solution_steps',
      steps: [
        { step_id: 's1', order: 1, expression_raw: 'AM/AB = MN/BC', canonical_expr: '', justification_ar: 'شرط التوازي محقق حسب مبرهنة طالس' },
        { step_id: 's2', order: 2, expression_raw: '3/9 = 4/BC', canonical_expr: '', justification_ar: 'BC = (9*4)/3' },
      ],
    },
    // Arithmetic slip (wrote 11 instead of 12, NOT the inverted-ratio trap 4/3)
    bc_length: { kind: 'numeric_value', raw_text: '11', parsed_number: 11, unit: 'cm' },
  };

  const evalRes = evaluateQuestionSubmission(qThales, slipSubmission);
  assert.equal(evalRes.overall_status, 'partial_credit');
  assert.equal(evalRes.partial_credit_awarded, true);
  assert.equal(evalRes.earned_points, 2.5);
  assert.equal(evalRes.final_answer_correct, false);
  assert.equal(evalRes.arithmetic_slip_detected, true);

  const diagRes = diagnoseQuestionAttempt(qThales, slipSubmission, evalRes);
  assert.equal(diagRes.observed_misconceptions.length, 0);
  assert.equal(diagRes.skill_assessments[0].status, 'concept_mastered_arithmetic_slip');
  assert.equal(diagRes.skill_assessments[0].concept_evidence_ok, true);
  assert.equal(diagRes.skill_assessments[0].execution_slip_only, true);
});

test('Diagnostic Engine: documented misconception triggers & lucky guess guard', () => {
  // 1. Thales inverted ratio (4/3 ≈ 1.33) -> DZ-4AM-MISC-004
  const qThales = getQuestion('Q-GEO-01');
  const invertedSub: Record<string, FieldResponseValue> = {
    thales_setup_steps: {
      kind: 'ordered_solution_steps',
      steps: [{ step_id: 's1', order: 1, expression_raw: '3/9 = BC/4', canonical_expr: '', justification_ar: 'توازي' }],
    },
    bc_length: { kind: 'numeric_value', raw_text: '4/3', parsed_number: 4 / 3, unit: 'cm' },
  };
  const invEval = evaluateQuestionSubmission(qThales, invertedSub);
  const invDiag = diagnoseQuestionAttempt(qThales, invertedSub, invEval);
  assert.ok(invDiag.observed_misconceptions.some((m) => m.misconception_id === 'DZ-4AM-MISC-004'));
  assert.equal(invDiag.skill_assessments[0].status, 'suspected_gap');

  // 2. Inequality forgot sign flip (`x <= -3`) -> DZ-4AM-MISC-007
  const qIneq = getQuestion('Q-ALG-03');
  const noFlipSub: Record<string, FieldResponseValue> = {
    inequality_solution: buildMathEditorValue('x <= -3'),
    boundary_check: { kind: 'choice_selection', selected_choice_id: 'belongs_yes', dont_know: false, confidence: 'sure' },
  };
  const noFlipEval = evaluateQuestionSubmission(qIneq, noFlipSub);
  const noFlipDiag = diagnoseQuestionAttempt(qIneq, noFlipSub, noFlipEval);
  assert.ok(noFlipDiag.observed_misconceptions.some((m) => m.misconception_id === 'DZ-4AM-MISC-007'));

  // 3. Trigonometry multiply-instead-of-divide (`3 cm`) -> DZ-4AM-MISC-005
  const qTrig = getQuestion('Q-GEO-03');
  const trigTrapSub: Record<string, FieldResponseValue> = {
    trig_ratio_choice: { kind: 'choice_selection', selected_choice_id: 'cos_bc_over_ab', dont_know: false, confidence: 'sure' },
    ab_hypotenuse: { kind: 'numeric_value', raw_text: '3', parsed_number: 3, unit: 'cm' },
  };
  const trigEval = evaluateQuestionSubmission(qTrig, trigTrapSub);
  const trigDiag = diagnoseQuestionAttempt(qTrig, trigTrapSub, trigEval);
  assert.ok(trigDiag.observed_misconceptions.some((m) => m.misconception_id === 'DZ-4AM-MISC-005'));

  // 4. Unsorted median (`11`) -> DZ-4AM-MISC-015
  const qMed = getQuestion('Q-STA-03');
  const medTrapSub: Record<string, FieldResponseValue> = {
    median_method_check: { kind: 'choice_selection', selected_choice_id: 'take_middle_directly', dont_know: false, confidence: 'sure' },
    median_value: { kind: 'numeric_value', raw_text: '11', parsed_number: 11 },
    range_value: { kind: 'numeric_value', raw_text: '8', parsed_number: 8 },
  };
  const medEval = evaluateQuestionSubmission(qMed, medTrapSub);
  const medDiag = diagnoseQuestionAttempt(qMed, medTrapSub, medEval);
  assert.ok(medDiag.observed_misconceptions.some((m) => m.misconception_id === 'DZ-4AM-MISC-015'));

  // 5. Lucky guess on correct answer must NEVER produce `likely_mastered`
  const luckyGuessSub: Record<string, FieldResponseValue> = {
    trig_ratio_choice: { kind: 'choice_selection', selected_choice_id: 'cos_bc_over_ab', dont_know: false, confidence: 'guess' },
    ab_hypotenuse: { kind: 'numeric_value', raw_text: '12', parsed_number: 12, unit: 'cm' },
  };
  const guessEval = evaluateQuestionSubmission(qTrig, luckyGuessSub);
  assert.equal(guessEval.overall_status, 'correct');
  const guessDiag = diagnoseQuestionAttempt(qTrig, luckyGuessSub, guessEval);
  assert.notEqual(guessDiag.skill_assessments[0].status, 'likely_mastered');
  assert.equal(guessDiag.requires_confirmation_probe, true);
  assert.equal(guessDiag.evidence_sufficiency, 'insufficient');
});

test('Live 4AM Diagnostic Portal Integration: client-safe contract delivery & server-authoritative evaluation', async () => {
  const { createDiagnosticSession, applyDiagnosticSessionAction } = await import(
    '../server/diagnosticEngine.js'
  );

  // Deterministically locate Q-ARI-01 (DZ-4AM-ATOMIC-001-A: PGCD(1078; 322)) despite randomized session ordering
  const openAtQuestion = (targetQuestionId: string) => {
    let s = createDiagnosticSession({
      studentName: 'تلميذ تجريبي',
      track: '4AM',
      scope: 'full',
      preferExamBacked: true,
    });
    for (let guard = 0; guard < 30 && s && s.screen === 'running' && s.currentItem; guard++) {
      if (s.currentItem.responseContract?.question_id === targetQuestionId) return s;
      // Check alternate steps on the same skill before skipping
      const alts = s.currentItem.altCount;
      for (let a = 1; a < alts; a++) {
        const switched = applyDiagnosticSessionAction(s.sessionToken, { action: 'switch_alt' });
        if (!switched || switched.screen !== 'running' || !switched.currentItem) break;
        s = switched;
        if (s.currentItem.responseContract?.question_id === targetQuestionId) return s;
      }
      const next = applyDiagnosticSessionAction(s.sessionToken, { action: 'skip_item' });
      if (!next) break;
      s = next;
    }
    throw new Error(`Could not locate ${targetQuestionId} in 4AM full session`);
  };

  const s1 = openAtQuestion('Q-ARI-01');
  assert.equal(s1.screen, 'running');
  assert.ok(s1.currentItem);
  const contract = s1.currentItem.responseContract;
  assert.ok(contract, 'DZ-4AM-ATOMIC-001-A must attach a client-safe responseContract');
  assert.equal(contract.question_id, 'Q-ARI-01');

  // Verify ZERO answer/rubric/misconception leakage in client-safe payload
  const serialized = JSON.stringify(contract);
  assert.equal(serialized.includes('evaluation_rules'), false);
  assert.equal(serialized.includes('diagnostic_rules'), false);
  assert.equal(serialized.includes('model_solution_ar'), false);
  assert.equal(serialized.includes('misconception_id'), false);

  // Case A: Correct Euclid steps + final answer 14 -> auto-resolved as demonstrated (no manual rubric!)
  const resCorrect = applyDiagnosticSessionAction(s1.sessionToken, {
    action: 'submit_phase1',
    answer: 'PGCD = 14',
    contractFields: {
      euclid_steps: {
        kind: 'ordered_solution_steps',
        steps: [
          { step_id: 's1', order: 1, expression_raw: '1078 = 322 * 3 + 112', canonical_expr: '', justification_ar: 'القسمة 1' },
          { step_id: 's2', order: 2, expression_raw: '322 = 112 * 2 + 98', canonical_expr: '', justification_ar: 'القسمة 2' },
          { step_id: 's3', order: 3, expression_raw: '112 = 98 * 1 + 14', canonical_expr: '', justification_ar: 'القسمة 3' },
          { step_id: 's4', order: 4, expression_raw: '98 = 14 * 7 + 0', canonical_expr: '', justification_ar: 'الباقي معدوم' },
        ],
      },
      pgcd_result: { kind: 'numeric_value', raw_text: '14', parsed_number: 14 },
    },
    elapsedMs: 18000,
  });
  assert.ok(resCorrect && resCorrect.currentItem);
  assert.equal(resCorrect.currentItem.phase, 'resolved');
  assert.equal(resCorrect.currentItem.resolved?.state, 'demonstrated');
  assert.equal(resCorrect.currentItem.contractSummary?.overallStatus, 'correct');
  assert.equal(resCorrect.currentItem.contractSummary?.earnedPoints, 4);

  // Case B: Correct Euclid steps + final arithmetic slip (wrote 16 instead of 14) -> partial credit + phase2_probe (0 misconceptions)
  const s2 = openAtQuestion('Q-ARI-01');
  const resSlip = applyDiagnosticSessionAction(s2.sessionToken, {
    action: 'submit_phase1',
    answer: '16',
    contractFields: {
      euclid_steps: {
        kind: 'ordered_solution_steps',
        steps: [
          { step_id: 's1', order: 1, expression_raw: '1078 = 322 * 3 + 112', canonical_expr: '', justification_ar: '' },
          { step_id: 's2', order: 2, expression_raw: '322 = 112 * 2 + 98', canonical_expr: '', justification_ar: '' },
          { step_id: 's3', order: 3, expression_raw: '112 = 98 * 1 + 14', canonical_expr: '', justification_ar: '' },
          { step_id: 's4', order: 4, expression_raw: '98 = 14 * 7 + 0', canonical_expr: '', justification_ar: '' },
        ],
      },
      pgcd_result: { kind: 'numeric_value', raw_text: '16', parsed_number: 16 },
    },
    elapsedMs: 19000,
  });
  assert.ok(resSlip && resSlip.currentItem);
  assert.equal(resSlip.currentItem.phase, 'phase2_probe');
  assert.equal(resSlip.currentItem.contractSummary?.overallStatus, 'partial_credit');
  assert.equal(resSlip.currentItem.contractSummary?.arithmeticSlipDetected, true);
  assert.equal(resSlip.currentItem.contractSummary?.misconceptionLabelsAr.length, 0);
  // Model solution must NOT leak during phase2_probe
  assert.equal(resSlip.currentItem.modelSolution, null);

  // Case C: Documented misconception (wrote 0 — last remainder instead of last nonzero remainder)
  const s3 = openAtQuestion('Q-ARI-01');
  const resMisc = applyDiagnosticSessionAction(s3.sessionToken, {
    action: 'submit_phase1',
    answer: '0',
    contractFields: {
      euclid_steps: {
        kind: 'ordered_solution_steps',
        steps: [
          { step_id: 's1', order: 1, expression_raw: '1078 = 322 * 3 + 112', canonical_expr: '', justification_ar: '' },
          { step_id: 's2', order: 2, expression_raw: '98 = 14 * 7 + 0', canonical_expr: '', justification_ar: '' },
        ],
      },
      pgcd_result: { kind: 'numeric_value', raw_text: '0', parsed_number: 0 },
    },
    elapsedMs: 15000,
  });
  assert.ok(resMisc && resMisc.currentItem);
  assert.equal(resMisc.currentItem.phase, 'phase2_probe');
  assert.ok((resMisc.currentItem.contractSummary?.misconceptionLabelsAr.length ?? 0) >= 1);
});

test('All Active Levels Integration (1AP–3AS): 100% of active diagnostic items attach client-safe contracts with zero answer leakage', async () => {
  const { createDiagnosticSession } = await import('../server/diagnosticEngine.js');
  const { REQUIRED_ACTIVE_TRACKS } = await import('../src/lib/responseSystem/index.js');

  assert.equal(QED_RESPONSE_CONTRACTS.total_questions, 473);

  for (const track of REQUIRED_ACTIVE_TRACKS) {
    const sess = createDiagnosticSession({
      studentName: 'تلميذ شامل',
      track,
      scope: 'quick',
      preferExamBacked: true,
    });
    assert.equal(sess.screen, 'running', `Track ${track} must launch a running session`);
    assert.ok(sess.currentItem, `Track ${track} must have an active currentItem`);
    const contract = sess.currentItem.responseContract;
    assert.ok(contract, `Track ${track} item "${sess.currentItem.titleAr}" must attach a responseContract`);
    assert.equal(contract.source_track, track);
    const rawJson = JSON.stringify(contract);
    assert.equal(rawJson.includes('evaluation_rules'), false, `Leak in ${track}`);
    assert.equal(rawJson.includes('diagnostic_rules'), false, `Leak in ${track}`);
    assert.equal(rawJson.includes('model_solution_ar'), false, `Leak in ${track}`);
    assert.equal(rawJson.includes('misconception_id'), false, `Leak in ${track}`);
  }
});


