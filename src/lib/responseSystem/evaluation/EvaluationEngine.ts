/**
 * Milestone 5A: Evaluation Engine
 *
 * Architectural principles:
 * 1. Never compare math expressions using naive string equality; uses structured AST +
 *    mathematical equivalence (`areMathExpressionsEquivalent`) and form verification.
 * 2. Separates final-answer correctness from intermediate solution steps to award partial credit.
 * 3. Detects `arithmetic_slip` when conceptual setup/steps succeed (`>= min_setup_ratio`)
 *    but the final numeric/algebraic value slips.
 * 4. Explicitly rejects incomplete/invalid inputs without awarding false credit.
 */

import type {
  ChoiceFieldValue,
  FieldEvaluationOutcome,
  FieldEvaluationRule,
  FieldResponseValue,
  MathEditorFieldValue,
  NumericFieldValue,
  QuestionEvaluationResult,
  QuestionResponseContract,
  ResponseContractField,
  StepEditorFieldValue,
  TableEditorFieldValue,
  TextReasoningFieldValue,
} from '../contracts/response-contract.schema.js';
import {
  areMathExpressionsEquivalent,
  buildMathEditorValue,
  checkRequiredMathForm,
  normalizeMathText,
  parseNumericValue,
} from '../math/mathEquivalence.js';
import { validateSubmission } from '../renderer/ComponentResolver.js';

function normalizeArabicLoose(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[ًٌٍَُِّْ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function evaluateField(
  field: ResponseContractField,
  rule: FieldEvaluationRule,
  value: FieldResponseValue | undefined
): FieldEvaluationOutcome {
  if (!value) {
    return {
      field_id: field.field_id,
      field_role: field.field_role,
      earned_points: 0,
      max_points: rule.max_points,
      status: 'invalid',
      feedback_ar: 'حقل غير مُجاب عنه.',
    };
  }

  switch (rule.rule_type) {
    case 'numeric_equivalence': {
      const v = value as NumericFieldValue;
      if (v.dont_know) {
        return {
          field_id: field.field_id,
          field_role: field.field_role,
          earned_points: 0,
          max_points: rule.max_points,
          status: 'dont_know',
          feedback_ar: 'اختار التلميذ «لا أعرف».',
        };
      }
      const num = v.parsed_number ?? parseNumericValue(v.raw_text);
      if (num === null || rule.expected_numeric === undefined) {
        return {
          field_id: field.field_id,
          field_role: field.field_role,
          earned_points: 0,
          max_points: rule.max_points,
          status: 'invalid',
          feedback_ar: 'القيمة العددية غير صالحة.',
        };
      }
      const tol = rule.tolerance ?? 1e-6;
      const matched = Math.abs(num - rule.expected_numeric) <= tol;
      return {
        field_id: field.field_id,
        field_role: field.field_role,
        earned_points: matched ? rule.max_points : 0,
        max_points: rule.max_points,
        status: matched ? 'correct' : 'incorrect',
        equivalence_used: matched ? 'numeric_tolerance_equivalence' : undefined,
        feedback_ar: matched
          ? 'القيمة العددية صحيحة.'
          : `القيمة المدخلة (${v.raw_text}) لا تطابق القيمة المتوقعة (${rule.expected_numeric}).`,
      };
    }

    case 'choice_match': {
      const v = value as ChoiceFieldValue;
      if (v.dont_know) {
        return {
          field_id: field.field_id,
          field_role: field.field_role,
          earned_points: 0,
          max_points: rule.max_points,
          status: 'dont_know',
          feedback_ar: 'اختار التلميذ «لا أعرف» بدل التخمين.',
        };
      }
      const correct = v.selected_choice_id === rule.correct_choice_id;
      return {
        field_id: field.field_id,
        field_role: field.field_role,
        earned_points: correct ? rule.max_points : 0,
        max_points: rule.max_points,
        status: correct ? 'correct' : 'incorrect',
        feedback_ar: correct ? 'الاختيار صحيح.' : 'الاختيار غير مطابق للإجابة الصحيحة.',
      };
    }

    case 'algebraic_equivalence': {
      const v = value as MathEditorFieldValue;
      const parsed = v.ast ? v : buildMathEditorValue(v.raw_input);
      if (!parsed.ast || parsed.parse_error || !rule.expected_expression) {
        return {
          field_id: field.field_id,
          field_role: field.field_role,
          earned_points: 0,
          max_points: rule.max_points,
          status: 'invalid',
          feedback_ar: parsed.parse_error ?? 'التعبير الرياضي غير قابل للتحليل.',
        };
      }

      const eq = areMathExpressionsEquivalent(parsed.ast, rule.expected_expression);
      if (!eq.equivalent) {
        return {
          field_id: field.field_id,
          field_role: field.field_role,
          earned_points: 0,
          max_points: rule.max_points,
          status: 'incorrect',
          feedback_ar: 'التعبير الرياضي غير مكافئ رياضياً للإجابة المتوقعة.',
        };
      }

      const formCheck = checkRequiredMathForm(parsed.ast, rule.required_form);
      if (!formCheck.ok) {
        // Mathematically equivalent, but not in requested form (e.g. expanded instead of factored, or unreduced fraction): partial credit!
        const partialPts = Math.round(rule.max_points * 0.5 * 100) / 100;
        return {
          field_id: field.field_id,
          field_role: field.field_role,
          earned_points: partialPts,
          max_points: rule.max_points,
          status: 'partial',
          equivalence_used: `${eq.method} (form_mismatch)`,
          feedback_ar: `العبارة متكافئة رياضياً لكن: ${formCheck.reason_ar}`,
        };
      }

      return {
        field_id: field.field_id,
        field_role: field.field_role,
        earned_points: rule.max_points,
        max_points: rule.max_points,
        status: 'correct',
        equivalence_used: eq.method,
        feedback_ar: 'التعبير الرياضي صحيح ومكافئ رياضياً في الشكل المطلوب.',
      };
    }

    case 'step_rubric': {
      const v = value as StepEditorFieldValue;
      const criteria = rule.step_criteria ?? [];
      if (criteria.length === 0) {
        return {
          field_id: field.field_id,
          field_role: field.field_role,
          earned_points: 0,
          max_points: rule.max_points,
          status: 'incorrect',
          feedback_ar: 'لا توجد معايير خطوات معرفة.',
        };
      }

      const combinedStepsNorm = v.steps
        .map((st) => `${normalizeMathText(st.expression_raw)} ${normalizeArabicLoose(st.justification_ar)}`)
        .join(' | ');
      const compactMathSteps = v.steps
        .map((st) => normalizeMathText(st.expression_raw).replace(/\s+/g, '').toLowerCase())
        .join(' | ');

      const totalWeight = criteria.reduce((acc, c) => acc + c.weight, 0) || 1;
      let matchedWeight = 0;
      const matchedCriteria: string[] = [];
      const missingCriteria: string[] = [];

      for (const crit of criteria) {
        let hit = false;

        // 1. Check accepted mathematical expressions (either compact substring or AST equivalence per step)
        if (crit.accepted_expressions?.length) {
          for (const targetExpr of crit.accepted_expressions) {
            const targetCompact = normalizeMathText(targetExpr).replace(/\s+/g, '').toLowerCase();
            if (targetCompact && compactMathSteps.includes(targetCompact)) {
              hit = true;
              break;
            }
            for (const st of v.steps) {
              if (!st.expression_raw.trim()) continue;
              const eq = areMathExpressionsEquivalent(st.expression_raw, targetExpr);
              if (eq.equivalent) {
                hit = true;
                break;
              }
            }
            if (hit) break;
          }
        }

        // 2. Check normalized keywords in expressions or Arabic justifications
        if (!hit && crit.required_keywords_any?.length) {
          for (const kw of crit.required_keywords_any) {
            const kwNorm = normalizeArabicLoose(normalizeMathText(kw));
            const kwCompact = kwNorm.replace(/\s+/g, '');
            if (
              combinedStepsNorm.includes(kwNorm) ||
              (kwCompact && compactMathSteps.includes(kwCompact))
            ) {
              hit = true;
              break;
            }
          }
        }

        if (hit) {
          matchedWeight += crit.weight;
          matchedCriteria.push(crit.criterion_id);
        } else {
          missingCriteria.push(crit.criterion_id);
        }
      }

      const ratio = matchedWeight / totalWeight;
      const earned = Math.round(rule.max_points * ratio * 100) / 100;
      const status =
        ratio >= 0.99 ? 'correct' : ratio > 0 ? 'partial' : 'incorrect';
      return {
        field_id: field.field_id,
        field_role: field.field_role,
        earned_points: earned,
        max_points: rule.max_points,
        status,
        matched_criteria: matchedCriteria,
        missing_criteria: missingCriteria,
        feedback_ar:
          status === 'correct'
            ? 'جميع خطوات الحل المطلوبة مكتملة وصحيحة.'
            : status === 'partial'
              ? `تحققت ${matchedCriteria.length} من أصل ${criteria.length} مراحل (نقاط جزئية).`
              : 'لم تتحقق مراحل البناء المطلوبة في الخطوات.',
      };
    }

    case 'table_cell_equivalence': {
      const v = value as TableEditorFieldValue;
      const expected = rule.expected_table_cells ?? {};
      const tol = rule.table_tolerance ?? 1e-5;
      let totalCells = 0;
      let matchedCells = 0;
      const matchedList: string[] = [];
      const missingList: string[] = [];

      for (const [rowId, cols] of Object.entries(expected)) {
        for (const [colKey, expVal] of Object.entries(cols)) {
          totalCells += 1;
          const cellKey = `${rowId}.${colKey}`;
          const raw = (v.cells?.[rowId]?.[colKey] ?? '').trim();
          let ok = false;
          if (typeof expVal === 'number') {
            const parsed = parseNumericValue(raw);
            ok = parsed !== null && Math.abs(parsed - expVal) <= tol;
          } else {
            ok = normalizeArabicLoose(raw) === normalizeArabicLoose(expVal);
          }
          if (ok) {
            matchedCells += 1;
            matchedList.push(cellKey);
          } else {
            missingList.push(cellKey);
          }
        }
      }

      const ratio = totalCells > 0 ? matchedCells / totalCells : 0;
      const earned = Math.round(rule.max_points * ratio * 100) / 100;
      const status =
        ratio >= 0.99 ? 'correct' : ratio > 0 ? 'partial' : 'incorrect';
      return {
        field_id: field.field_id,
        field_role: field.field_role,
        earned_points: earned,
        max_points: rule.max_points,
        status,
        matched_criteria: matchedList,
        missing_criteria: missingList,
        feedback_ar:
          status === 'correct'
            ? 'جميع خلايا الجدول صحيحة.'
            : status === 'partial'
              ? `${matchedCells} خلايا صحيحة من أصل ${totalCells} (نقاط جزئية).`
              : 'قيم الجدول غير مطابقة للمتوقع.',
      };
    }

    case 'reasoning_rubric': {
      const v = value as TextReasoningFieldValue;
      const elements = rule.reasoning_elements ?? [];
      const normText = normalizeArabicLoose(v.text_ar);
      const totalWeight = elements.reduce((acc, el) => acc + el.weight, 0) || 1;
      let matchedWeight = 0;
      const matched: string[] = [];
      const missing: string[] = [];

      for (const el of elements) {
        const hit = el.keywords_any.some((kw) => normText.includes(normalizeArabicLoose(kw)));
        if (hit) {
          matchedWeight += el.weight;
          matched.push(el.element_id);
        } else {
          missing.push(el.element_id);
        }
      }

      const ratio = matchedWeight / totalWeight;
      const earned = Math.round(rule.max_points * ratio * 100) / 100;
      const status =
        ratio >= 0.99 ? 'correct' : ratio > 0 ? 'partial' : 'incorrect';
      return {
        field_id: field.field_id,
        field_role: field.field_role,
        earned_points: earned,
        max_points: rule.max_points,
        status,
        matched_criteria: matched,
        missing_criteria: missing,
        feedback_ar:
          status === 'correct'
            ? 'التعليل يتضمن العناصر البرهانية المطلوبة.'
            : status === 'partial'
              ? 'التعليل جزئي ويحتاج إتمام باقي العناصر.'
              : 'التعليل لم يذكر المبرر الرياضي الأساسي المطلوب.',
      };
    }
  }
}

export function evaluateQuestionSubmission(
  question: QuestionResponseContract,
  fields: Record<string, FieldResponseValue>
): QuestionEvaluationResult {
  const validation = validateSubmission(question, fields);
  const maxPoints = question.evaluation_rules.total_points;

  if (!validation.valid) {
    return {
      question_id: question.question_id,
      valid_submission: false,
      validation_issues: validation.issues,
      earned_points: 0,
      max_points: maxPoints,
      score_ratio: 0,
      final_answer_correct: false,
      steps_mastered_ratio: 0,
      partial_credit_awarded: false,
      arithmetic_slip_detected: false,
      overall_status: 'invalid_incomplete',
      field_outcomes: question.response_contract.fields.map((f) => {
        const rule = question.evaluation_rules.field_rules.find((r) => r.field_id === f.field_id);
        return {
          field_id: f.field_id,
          field_role: f.field_role,
          earned_points: 0,
          max_points: rule?.max_points ?? 0,
          status: 'invalid',
          feedback_ar: 'الإجابة غير مكتملة أو غير صالحة.',
        };
      }),
    };
  }

  const fieldMap = new Map(question.response_contract.fields.map((f) => [f.field_id, f]));
  const outcomes: FieldEvaluationOutcome[] = [];

  for (const rule of question.evaluation_rules.field_rules) {
    const field = fieldMap.get(rule.field_id);
    if (!field) continue;
    outcomes.push(evaluateField(field, rule, fields[rule.field_id]));
  }

  const earnedPoints =
    Math.round(outcomes.reduce((acc, o) => acc + o.earned_points, 0) * 100) / 100;
  const computedMax =
    Math.round(outcomes.reduce((acc, o) => acc + o.max_points, 0) * 100) / 100 || maxPoints;
  const scoreRatio = computedMax > 0 ? Math.round((earnedPoints / computedMax) * 1000) / 1000 : 0;

  const finalOutcomes = outcomes.filter(
    (o) => o.field_role === 'final_answer' || o.field_role === 'justification'
  );
  const finalAnswerCorrect =
    finalOutcomes.length > 0
      ? finalOutcomes.every((o) => o.status === 'correct')
      : outcomes.every((o) => o.status === 'correct');

  const setupOutcomes = outcomes.filter(
    (o) =>
      o.field_role === 'setup_steps' ||
      o.field_role === 'intermediate_table' ||
      o.field_role === 'concept_check'
  );
  const setupEarned = setupOutcomes.reduce((a, o) => a + o.earned_points, 0);
  const setupMax = setupOutcomes.reduce((a, o) => a + o.max_points, 0);
  const stepsMasteredRatio = setupMax > 0 ? Math.round((setupEarned / setupMax) * 1000) / 1000 : scoreRatio;

  // Check arithmetic slip separation rule (e.g. Thales ratio correct, final arithmetic wrong)
  let arithmeticSlipDetected = false;
  const slipRule = question.evaluation_rules.arithmetic_slip_detection;
  if (slipRule) {
    const setupOut = outcomes.find((o) => o.field_id === slipRule.setup_field_id);
    const finalOut = outcomes.find((o) => o.field_id === slipRule.final_field_id);
    if (setupOut && finalOut && setupOut.max_points > 0) {
      const setupRatio = setupOut.earned_points / setupOut.max_points;
      if (setupRatio >= slipRule.min_setup_ratio && finalOut.status === 'incorrect') {
        arithmeticSlipDetected = true;
      }
    }
  }

  const allDontKnow = outcomes.length > 0 && outcomes.every((o) => o.status === 'dont_know');
  const partialCreditAwarded =
    question.evaluation_rules.partial_credit_enabled &&
    earnedPoints > 0 &&
    earnedPoints < computedMax;

  let overallStatus: QuestionEvaluationResult['overall_status'];
  if (allDontKnow) {
    overallStatus = 'dont_know';
  } else if (scoreRatio >= 0.99) {
    overallStatus = 'correct';
  } else if (partialCreditAwarded) {
    overallStatus = 'partial_credit';
  } else {
    overallStatus = 'incorrect';
  }

  return {
    question_id: question.question_id,
    valid_submission: true,
    validation_issues: validation.issues,
    earned_points: earnedPoints,
    max_points: computedMax,
    score_ratio: scoreRatio,
    final_answer_correct: finalAnswerCorrect,
    steps_mastered_ratio: stepsMasteredRatio,
    partial_credit_awarded: partialCreditAwarded,
    arithmetic_slip_detected: arithmeticSlipDetected,
    overall_status: overallStatus,
    field_outcomes: outcomes,
  };
}
