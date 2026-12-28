/**
 * Milestone 4: ComponentResolver, Field Validator & Persistence Helper.
 *
 * Maps any question's `response_contract.fields` to:
 * 1. Its registered component contract from QED-COMPONENT-REGISTRY.json
 * 2. An initialized empty structured payload matching `response_schema`
 * 3. Deterministic validation against all declared invalid states
 * 4. Lossless JSON persistence + restore round-trip
 */

import {
  IMPLEMENTED_COMPONENT_IDS,
  type ComponentId,
  type QedComponentContract,
  type QedComponentRegistry,
} from '../contracts/component-contract.schema.js';
import type {
  ChoiceFieldValue,
  FieldResponseValue,
  FieldValidationIssue,
  MathEditorFieldValue,
  NumericFieldValue,
  PersistedQuestionSubmission,
  QuestionResponseContract,
  ResponseContractField,
  StepEditorFieldValue,
  SubmissionValidationResult,
  TableEditorFieldValue,
  TextReasoningFieldValue,
} from '../contracts/response-contract.schema.js';
import { buildMathEditorValue, parseNumericValue } from '../math/mathEquivalence.js';

export type ContractCarrier = Pick<
  QuestionResponseContract,
  'question_id' | 'response_contract'
>;

export interface ResolvedFieldDescriptor {
  field: ResponseContractField;
  componentContract: QedComponentContract | null;
  implemented: boolean;
}

export function resolveContractFields(
  question: ContractCarrier,
  componentRegistry: QedComponentRegistry
): ResolvedFieldDescriptor[] {
  const byId = new Map<ComponentId, QedComponentContract>(
    componentRegistry.components.map((c) => [c.component_id, c])
  );
  return question.response_contract.fields.map((field) => ({
    field,
    componentContract: byId.get(field.component) ?? null,
    implemented: IMPLEMENTED_COMPONENT_IDS.has(field.component),
  }));
}

export function createInitialFieldValue(field: ResponseContractField): FieldResponseValue {
  const schema = field.response_schema;
  switch (schema.schema_kind) {
    case 'numeric_value':
      return {
        kind: 'numeric_value',
        raw_text: '',
        parsed_number: null,
        unit: schema.expected_unit ?? '',
        dont_know: false,
      };
    case 'choice_selection':
      return {
        kind: 'choice_selection',
        selected_choice_id: null,
        dont_know: false,
        confidence: null,
      };
    case 'structured_math_expression':
      return buildMathEditorValue('');
    case 'ordered_solution_steps': {
      const initialCount = Math.max(1, schema.min_steps ?? 1);
      const steps = Array.from({ length: initialCount }, (_, idx) => ({
        step_id: `${field.field_id}_s${idx + 1}`,
        order: idx + 1,
        expression_raw: '',
        canonical_expr: '',
        justification_ar: '',
      }));
      return {
        kind: 'ordered_solution_steps',
        steps,
      };
    }
    case 'structured_table_grid': {
      const cells: Record<string, Record<string, string>> = {};
      for (const row of schema.table_initial_rows ?? []) {
        cells[row.row_id] = { ...row.cells };
      }
      return {
        kind: 'structured_table_grid',
        cells,
      };
    }
    case 'structured_text_reasoning':
      return {
        kind: 'structured_text_reasoning',
        text_ar: '',
        word_count: 0,
      };
  }
}

export function createInitialSubmissionFields(
  question: ContractCarrier
): Record<string, FieldResponseValue> {
  const fields: Record<string, FieldResponseValue> = {};
  for (const field of question.response_contract.fields) {
    fields[field.field_id] = createInitialFieldValue(field);
  }
  return fields;
}

export function countArabicOrLatinWords(text: string): number {
  const trimmed = (text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function validateFieldValue(
  field: ResponseContractField,
  value: FieldResponseValue | undefined
): FieldValidationIssue[] {
  const issues: FieldValidationIssue[] = [];
  const schema = field.response_schema;

  if (!value) {
    if (field.required) {
      issues.push({
        field_id: field.field_id,
        code: 'FIELD_MISSING',
        message_ar: `الحقل «${field.label_ar}» مطلوب قبل التسليم.`,
        blocking: true,
      });
    }
    return issues;
  }

  if (value.kind !== schema.schema_kind) {
    issues.push({
      field_id: field.field_id,
      code: 'SCHEMA_KIND_MISMATCH',
      message_ar: `نوع البيانات (${value.kind}) لا يطابق عقد الحقل (${schema.schema_kind}).`,
      blocking: true,
    });
    return issues;
  }

  switch (value.kind) {
    case 'numeric_value': {
      const v = value as NumericFieldValue;
      if (v.dont_know) return issues;
      if (!v.raw_text.trim()) {
        if (field.required) {
          issues.push({
            field_id: field.field_id,
            code: 'NUMERIC_EMPTY',
            message_ar: 'يرجى إدخال قيمة عددية أو اختيار «لا أعرف».',
            blocking: true,
          });
        }
        return issues;
      }
      const parsed = v.parsed_number ?? parseNumericValue(v.raw_text);
      if (parsed === null || !Number.isFinite(parsed)) {
        issues.push({
          field_id: field.field_id,
          code: 'NUMERIC_UNPARSEABLE',
          message_ar: 'القيمة المدخلة ليست عدداً صالحاً (أو تحتوي قسمة على صفر).',
          blocking: true,
        });
        return issues;
      }
      if (schema.allow_negative === false && parsed < 0) {
        issues.push({
          field_id: field.field_id,
          code: 'NUMERIC_NEGATIVE_DISALLOWED',
          message_ar: 'لا يُسمح بقيمة سالبة في هذا الحقل.',
          blocking: true,
        });
      }
      if (schema.allow_decimal === false && !Number.isInteger(parsed)) {
        issues.push({
          field_id: field.field_id,
          code: 'NUMERIC_DECIMAL_DISALLOWED',
          message_ar: 'المطلوب عدد صحيح طبيعي دون فاصلة.',
          blocking: true,
        });
      }
      if (schema.require_unit && !(v.unit || '').trim()) {
        issues.push({
          field_id: field.field_id,
          code: 'NUMERIC_UNIT_MISSING',
          message_ar: `يرجى ذكر الوحدة المناسبة (${schema.expected_unit ?? ''}).`,
          blocking: true,
        });
      }
      break;
    }

    case 'choice_selection': {
      const v = value as ChoiceFieldValue;
      const validIds = new Set((schema.choices ?? []).map((c) => c.id));
      if (!v.dont_know && !v.selected_choice_id) {
        if (field.required) {
          issues.push({
            field_id: field.field_id,
            code: 'CHOICE_UNSELECTED',
            message_ar: 'يرجى تحديد إجابة أو اختيار «لا أعرف».',
            blocking: true,
          });
        }
        return issues;
      }
      if (v.selected_choice_id && !validIds.has(v.selected_choice_id)) {
        issues.push({
          field_id: field.field_id,
          code: 'CHOICE_UNKNOWN_ID',
          message_ar: 'معرّف الاختيار غير موجود في عقد السؤال.',
          blocking: true,
        });
      }
      if (schema.record_confidence && !v.dont_know && v.selected_choice_id && !v.confidence) {
        issues.push({
          field_id: field.field_id,
          code: 'CHOICE_CONFIDENCE_MISSING',
          message_ar: 'يرجى تحديد درجة ثقتك في الإجابة (متأكد / غير متأكد / تخمين).',
          blocking: true,
        });
      }
      break;
    }

    case 'structured_math_expression': {
      const v = value as MathEditorFieldValue;
      if (!v.raw_input.trim()) {
        if (field.required) {
          issues.push({
            field_id: field.field_id,
            code: 'MATH_EMPTY',
            message_ar: 'يرجى كتابة التعبير الرياضي المطلوب.',
            blocking: true,
          });
        }
        return issues;
      }
      const reparsed = v.ast ? v : buildMathEditorValue(v.raw_input);
      if (reparsed.parse_error || !reparsed.ast) {
        issues.push({
          field_id: field.field_id,
          code: 'MATH_SYNTAX_ERROR',
          message_ar: reparsed.parse_error ?? 'صيغة التعبير الرياضي غير مكتملة أو غير صالحة.',
          blocking: true,
        });
        return issues;
      }
      if (schema.allowed_variables && schema.allowed_variables.length >= 0) {
        const allowed = new Set(schema.allowed_variables);
        const disallowed = reparsed.variables_used.filter((vr) => !allowed.has(vr));
        if (disallowed.length > 0) {
          issues.push({
            field_id: field.field_id,
            code: 'MATH_DISALLOWED_VARIABLE',
            message_ar: `المتغير (${disallowed.join(', ')}) غير متوقع في هذا السؤال.`,
            blocking: false,
          });
        }
      }
      break;
    }

    case 'ordered_solution_steps': {
      const v = value as StepEditorFieldValue;
      const nonEmpty = v.steps.filter(
        (st) => st.expression_raw.trim().length > 0 || st.justification_ar.trim().length > 0
      );
      if (nonEmpty.length === 0 && field.required) {
        issues.push({
          field_id: field.field_id,
          code: 'STEPS_ALL_BLANK',
          message_ar: 'يرجى كتابة خطوات الحل قبل التسليم.',
          blocking: true,
        });
        return issues;
      }
      const minSteps = schema.min_steps ?? 1;
      if (field.required && nonEmpty.length < minSteps) {
        issues.push({
          field_id: field.field_id,
          code: 'STEPS_TOO_FEW',
          message_ar: `يرجى كتابة ما لا يقل عن ${minSteps} خطوة غير فارغة.`,
          blocking: true,
        });
      }
      break;
    }

    case 'structured_table_grid': {
      const v = value as TableEditorFieldValue;
      const editableCols = (schema.table_columns ?? []).filter((c) => c.editable);
      const rows = schema.table_initial_rows ?? [];
      for (const row of rows) {
        for (const col of editableCols) {
          const rawCell = (v.cells?.[row.row_id]?.[col.key] ?? '').trim();
          if (!rawCell) {
            if (field.required) {
              issues.push({
                field_id: field.field_id,
                code: 'TABLE_INCOMPLETE_CELLS',
                message_ar: `الخلية (${row.row_id} / ${col.header_ar}) ما زالت فارغة.`,
                blocking: true,
              });
            }
          } else if (col.value_type === 'number') {
            const num = parseNumericValue(rawCell);
            if (num === null) {
              issues.push({
                field_id: field.field_id,
                code: 'TABLE_INVALID_NUMERIC_CELL',
                message_ar: `القيمة "${rawCell}" في عمود «${col.header_ar}» ليست عدداً صالحاً.`,
                blocking: true,
              });
            }
          }
        }
      }
      break;
    }

    case 'structured_text_reasoning': {
      const v = value as TextReasoningFieldValue;
      const wc = countArabicOrLatinWords(v.text_ar);
      if (wc === 0) {
        if (field.required) {
          issues.push({
            field_id: field.field_id,
            code: 'REASONING_EMPTY',
            message_ar: 'يرجى كتابة التعليل أو الاستنتاج الرياضي.',
            blocking: true,
          });
        }
        return issues;
      }
      const minWords = schema.min_words ?? 1;
      if (wc < minWords) {
        issues.push({
          field_id: field.field_id,
          code: 'REASONING_TOO_SHORT',
          message_ar: `التعليل قصير جداً (${wc} كلمات؛ المطلوب ${minWords} كلمات على الأقل).`,
          blocking: true,
        });
      }
      break;
    }
  }

  return issues;
}

export function validateSubmission(
  question: ContractCarrier,
  fields: Record<string, FieldResponseValue>
): SubmissionValidationResult {
  const issues: FieldValidationIssue[] = [];
  for (const field of question.response_contract.fields) {
    issues.push(...validateFieldValue(field, fields[field.field_id]));
  }
  const hasBlocking = issues.some((i) => i.blocking);
  return {
    valid: !hasBlocking,
    complete: !hasBlocking,
    issues,
  };
}

export function serializeSubmission(
  question: ContractCarrier,
  fields: Record<string, FieldResponseValue>,
  savedAt = new Date().toISOString()
): string {
  const payload: PersistedQuestionSubmission = {
    schema_version: 'qed-response-submission-v1',
    question_id: question.question_id,
    contract_version: question.response_contract.contract_version,
    saved_at: savedAt,
    fields,
  };
  return JSON.stringify(payload);
}

export function restoreSubmission(
  question: ContractCarrier,
  serializedJson: string
): Record<string, FieldResponseValue> {
  const base = createInitialSubmissionFields(question);
  if (!serializedJson) return base;
  try {
    const parsed = JSON.parse(serializedJson) as Partial<PersistedQuestionSubmission>;
    if (
      parsed.schema_version !== 'qed-response-submission-v1' ||
      parsed.question_id !== question.question_id ||
      !parsed.fields ||
      typeof parsed.fields !== 'object'
    ) {
      return base;
    }

    for (const field of question.response_contract.fields) {
      const saved = parsed.fields[field.field_id];
      if (!saved || saved.kind !== field.response_schema.schema_kind) continue;

      if (saved.kind === 'structured_math_expression') {
        // Rehydrate AST & LaTeX deterministically from raw_input
        base[field.field_id] = buildMathEditorValue(saved.raw_input);
      } else if (saved.kind === 'numeric_value') {
        base[field.field_id] = {
          ...saved,
          parsed_number: saved.dont_know ? null : parseNumericValue(saved.raw_text),
        };
      } else if (saved.kind === 'structured_text_reasoning') {
        base[field.field_id] = {
          kind: 'structured_text_reasoning',
          text_ar: saved.text_ar ?? '',
          word_count: countArabicOrLatinWords(saved.text_ar ?? ''),
        };
      } else {
        base[field.field_id] = saved;
      }
    }
    return base;
  } catch {
    return base;
  }
}
