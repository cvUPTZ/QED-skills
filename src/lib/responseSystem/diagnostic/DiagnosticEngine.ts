/**
 * Milestone 5B: Diagnostic Engine
 *
 * Architectural principles:
 * 1. Separates conceptual skill mastery from execution/arithmetic slips:
 *    e.g., if a student sets up Thales ratios correctly (`3/9 = 4/BC`) and only makes an
 *    arithmetic slip in the final multiplication, the skill is classified as
 *    `concept_mastered_arithmetic_slip` (NOT a conceptual gap in Thales!).
 * 2. Maps errors strictly to documented misconception IDs from `question.diagnostic_rules`
 *    (backed by `diagnostic_runner.json`) — never invents undocumented heuristics.
 * 3. Checks evidence sufficiency (`sufficient | insufficient`) and flags lucky guesses
 *    or single wrong responses as requiring a confirmation probe (`requires_confirmation_probe`).
 */

import type {
  ChoiceFieldValue,
  DiagnosticTriggerRule,
  FieldResponseValue,
  MathEditorFieldValue,
  NumericFieldValue,
  ObservedMisconceptionEvidence,
  QuestionDiagnosticResult,
  QuestionEvaluationResult,
  QuestionResponseContract,
  SkillDiagnosticAssessment,
  TableEditorFieldValue,
} from '../contracts/response-contract.schema.js';
import { areMathExpressionsEquivalent, parseNumericValue } from '../math/mathEquivalence.js';

function matchesDiagnosticTrigger(
  rule: DiagnosticTriggerRule,
  fields: Record<string, FieldResponseValue>,
  evaluation: QuestionEvaluationResult
): boolean {
  const { field_id, kind, value, tolerance, row_id, col_key } = rule.trigger;
  const fieldVal = fields[field_id];
  const outcome = evaluation.field_outcomes.find((o) => o.field_id === field_id);

  switch (kind) {
    case 'choice_equals': {
      if (!fieldVal || fieldVal.kind !== 'choice_selection') return false;
      return !fieldVal.dont_know && fieldVal.selected_choice_id === String(value);
    }
    case 'numeric_equals': {
      if (!fieldVal || fieldVal.kind !== 'numeric_value') return false;
      const v = fieldVal as NumericFieldValue;
      if (v.dont_know) return false;
      const num = v.parsed_number ?? parseNumericValue(v.raw_text);
      if (num === null) return false;
      return Math.abs(num - Number(value)) <= (tolerance ?? 1e-4);
    }
    case 'expression_equivalent_to': {
      if (!fieldVal || fieldVal.kind !== 'structured_math_expression') return false;
      const v = fieldVal as MathEditorFieldValue;
      if (!v.raw_input.trim()) return false;
      // Only trigger misconception if the expression was NOT already marked fully correct
      if (outcome?.status === 'correct') return false;
      return areMathExpressionsEquivalent(v.ast ?? v.raw_input, String(value)).equivalent;
    }
    case 'missing_step_criterion': {
      return Boolean(outcome?.missing_criteria?.includes(String(value)));
    }
    case 'missing_reasoning_element': {
      return Boolean(outcome?.missing_criteria?.includes(String(value)));
    }
    case 'table_cell_equals': {
      if (!fieldVal || fieldVal.kind !== 'structured_table_grid' || !row_id || !col_key) return false;
      const v = fieldVal as TableEditorFieldValue;
      const raw = (v.cells?.[row_id]?.[col_key] ?? '').trim();
      const parsed = parseNumericValue(raw);
      if (typeof value === 'number') {
        return parsed !== null && Math.abs(parsed - value) <= (tolerance ?? 1e-4);
      }
      return raw === String(value);
    }
  }
}

export function diagnoseQuestionAttempt(
  question: QuestionResponseContract,
  fields: Record<string, FieldResponseValue>,
  evaluation: QuestionEvaluationResult
): QuestionDiagnosticResult {
  // Invalid/incomplete submission cannot produce diagnostic evidence
  if (!evaluation.valid_submission) {
    return {
      question_id: question.question_id,
      evidence_sufficiency: 'insufficient',
      requires_confirmation_probe: true,
      observed_misconceptions: [],
      skill_assessments: question.measures.map((m) => ({
        skill_id: m.skill_id,
        role: m.role,
        status: 'insufficient_evidence',
        concept_evidence_ok: false,
        execution_slip_only: false,
        evidence_sufficiency: 'insufficient',
        note_ar: 'الإجابة غير مكتملة؛ لا يمكن استنتاج حالة المهارة.',
      })),
      summary_ar: 'الأدلة غير كافية للتشخيص لأن الإجابة غير مكتملة أو تحتوي حقولاً غير صالحة.',
    };
  }

  // Count fields that actually provided substantive evidence (excluding dont_know)
  const answeredCount = evaluation.field_outcomes.filter(
    (o) => o.status !== 'invalid' && o.status !== 'dont_know'
  ).length;
  const hasLuckyGuess = Object.values(fields).some(
    (fv) => fv.kind === 'choice_selection' && (fv as ChoiceFieldValue).confidence === 'guess'
  );
  const sufficient =
    answeredCount >= question.diagnostic_rules.min_fields_for_sufficient_evidence && !hasLuckyGuess;

  // Evaluate documented misconception rules + choice-level distractor misconception_ids
  const observed: ObservedMisconceptionEvidence[] = [];
  const seenRuleKeys = new Set<string>();

  for (const rule of question.diagnostic_rules.documented_misconceptions) {
    if (matchesDiagnosticTrigger(rule, fields, evaluation)) {
      if (!seenRuleKeys.has(rule.rule_id)) {
        seenRuleKeys.add(rule.rule_id);
        observed.push({
          rule_id: rule.rule_id,
          misconception_id: rule.misconception_id,
          skill_id: rule.skill_id,
          label_ar: rule.label_ar,
          description_ar: rule.description_ar,
          remediation_hint_ar: rule.remediation_hint_ar,
          source_field_id: rule.trigger.field_id,
        });
      }
    }
  }

  // Also check distractor-level documented misconception_id on Choice Input fields
  for (const field of question.response_contract.fields) {
    if (field.response_schema.schema_kind !== 'choice_selection') continue;
    const val = fields[field.field_id] as ChoiceFieldValue | undefined;
    if (!val || val.dont_know || !val.selected_choice_id) continue;
    const choice = field.response_schema.choices?.find((c) => c.id === val.selected_choice_id);
    if (choice?.misconception_id) {
      const syntheticKey = `CHOICE:${field.field_id}:${choice.id}`;
      const alreadyCapturedForField = observed.some(
        (o) => o.source_field_id === field.field_id && o.misconception_id === choice.misconception_id
      );
      if (!alreadyCapturedForField && !seenRuleKeys.has(syntheticKey)) {
        seenRuleKeys.add(syntheticKey);
        const primarySkill = question.measures.find((m) => m.role === 'primary') ?? question.measures[0];
        observed.push({
          rule_id: syntheticKey,
          misconception_id: choice.misconception_id,
          skill_id: primarySkill.skill_id,
          label_ar: `اختيار مُمَوِّه يشير إلى تصور خاطئ (${choice.misconception_id})`,
          description_ar: `اختار التلميذ «${choice.label_ar}» وهو مرتبط بالتصور الخاطئ الموثّق ${choice.misconception_id}.`,
          remediation_hint_ar: 'يوصى بتمرير سؤال تحقق تأكيدي (confirmation probe) لعزل التصور الخاطئ.',
          source_field_id: field.field_id,
        });
      }
    }
  }

  // Build per-skill diagnostic assessments
  const skillAssessments: SkillDiagnosticAssessment[] = question.measures.map((m) => {
    const skillMiscs = observed.filter((o) => o.skill_id === m.skill_id);

    if (hasLuckyGuess && evaluation.overall_status === 'correct') {
      return {
        skill_id: m.skill_id,
        role: m.role,
        status: 'insufficient_evidence',
        concept_evidence_ok: false,
        execution_slip_only: false,
        evidence_sufficiency: 'insufficient',
        note_ar: 'الإجابة صحيحة لكنها بتخمين؛ يلزم سؤال موازٍ قبل تأكيد الإتقان.',
      };
    }

    if (evaluation.overall_status === 'correct') {
      return {
        skill_id: m.skill_id,
        role: m.role,
        status: 'likely_mastered',
        concept_evidence_ok: true,
        execution_slip_only: false,
        evidence_sufficiency: 'sufficient',
        note_ar: 'الأدلة تشير إلى إتقان مرجّح للمهارة في هذا السياق.',
      };
    }

    // Core architectural distinction: Concept mastered, arithmetic slip ONLY!
    if (evaluation.arithmetic_slip_detected && skillMiscs.length === 0) {
      return {
        skill_id: m.skill_id,
        role: m.role,
        status: 'concept_mastered_arithmetic_slip',
        concept_evidence_ok: true,
        execution_slip_only: true,
        evidence_sufficiency: sufficient ? 'sufficient' : 'insufficient',
        note_ar:
          'المفهوم والطريقة صحيحان في خطوات البناء، والخطأ محصور في الحساب النهائي (لا يُعدّ فشلاً في المهارة المفاهيمية).',
      };
    }

    if (evaluation.overall_status === 'dont_know' || !sufficient) {
      return {
        skill_id: m.skill_id,
        role: m.role,
        status: 'suspected_gap',
        concept_evidence_ok: false,
        execution_slip_only: false,
        evidence_sufficiency: 'insufficient',
        note_ar: 'فجوة مشتبه فيها أو دليل غير مكتمل؛ يلزم سؤال تحقق ثانٍ لتأكيد التعثر.',
      };
    }

    return {
      skill_id: m.skill_id,
      role: m.role,
      status: 'suspected_gap',
      concept_evidence_ok: false,
      execution_slip_only: false,
      evidence_sufficiency: 'sufficient',
      note_ar:
        skillMiscs.length > 0
          ? `فجوة مشتبه فيها مع رصد تصور خاطئ موثق (${skillMiscs[0].misconception_id})؛ يلزم بند تأكيدي.`
          : 'فجوة مشتبه فيها بناءً على خطأ واحد؛ لا تُؤكَّد الفجوة إلا بعد بند ثانٍ مختلف.',
    };
  });

  const requiresProbe =
    hasLuckyGuess ||
    evaluation.overall_status !== 'correct' ||
    observed.length > 0;

  let summaryAr: string;
  if (evaluation.overall_status === 'correct' && !hasLuckyGuess) {
    summaryAr = 'إجابة صحيحة وموثّقة بأدلة كافية دون مؤشرات تصور خاطئ.';
  } else if (evaluation.arithmetic_slip_detected && observed.length === 0) {
    summaryAr =
      'الطريقة المفاهيمية سليمة ومنحت نقاطاً جزئية، والخطأ يقتصر على زلّة حسابية في النتيجة النهائية (لا يُحكم بغياب المهارة).';
  } else if (observed.length > 0) {
    summaryAr = `تم رصد ${observed.length} مؤشر تصور خاطئ موثّق (${observed.map((o) => o.misconception_id).join('، ')})؛ الفجوة مشتبه فيها وتحتاج بنداً تأكيدياً ثانياً.`;
  } else if (hasLuckyGuess) {
    summaryAr = 'الإجابة صائبة لكنها مسجّلة كتخمين؛ الدليل غير كافٍ ويلزم تمرير نسخة ثانية.';
  } else {
    summaryAr = 'إجابة غير مكتملة أو خاطئة تجعل الفجوة مشتبهة إلى حين التأكيد ببند ثانٍ.';
  }

  return {
    question_id: question.question_id,
    evidence_sufficiency: sufficient ? 'sufficient' : 'insufficient',
    requires_confirmation_probe: requiresProbe,
    skill_assessments: skillAssessments,
    observed_misconceptions: observed,
    summary_ar: summaryAr,
  };
}
