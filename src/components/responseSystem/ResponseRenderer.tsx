/**
 * Milestone 4: Contract-Driven ResponseRenderer
 *
 * Reads ANY question's `response_contract` dynamically, resolves each field to its registered
 * Priority 1 / Priority 2 component, auto-saves & restores structured JSON payloads, validates
 * against contract constraints, and emits structured submissions to the Evaluation & Diagnostic engines.
 *
 * Zero per-question hardcoded React pages.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  QED_COMPONENT_REGISTRY,
  createInitialSubmissionFields,
  resolveContractFields,
  restoreSubmission,
  serializeSubmission,
  validateSubmission,
  type ChoiceFieldValue,
  type FieldResponseValue,
  type FieldValidationIssue,
  type MathEditorFieldValue,
  type NumericFieldValue,
  type QuestionResponseContract,
  type StepEditorFieldValue,
  type TableEditorFieldValue,
  type TextReasoningFieldValue,
} from '../../lib/responseSystem';
import {
  ChoiceInputField,
  MathEditorField,
  NumericInputField,
  StepEditorField,
  TableEditorField,
  TextReasoningField,
} from './ResponseFields';

export interface ResponseRendererProps {
  question: QuestionResponseContract;
  storageKeyPrefix?: string;
  onSubmit: (fields: Record<string, FieldResponseValue>) => void;
  onReset?: () => void;
  externalFields?: Record<string, FieldResponseValue> | null;
}

const ROLE_LABELS_AR: Record<string, string> = {
  setup_steps: 'مراحل البناء والحل',
  intermediate_table: 'جدول منظم',
  concept_check: 'تحقق مفاهيمي',
  final_answer: 'النتيجة النهائية',
  justification: 'التبرير والاستنتاج',
};

export const ResponseRenderer: React.FC<ResponseRendererProps> = ({
  question,
  storageKeyPrefix = 'qed_response_contract_draft_v1',
  onSubmit,
  onReset,
  externalFields,
}) => {
  const storageKey = `${storageKeyPrefix}:${question.question_id}`;

  const [fields, setFields] = useState<Record<string, FieldResponseValue>>(() => {
    if (externalFields) return externalFields;
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(storageKey);
        if (saved) return restoreSubmission(question, saved);
      } catch {
        // ignore storage restrictions
      }
    }
    return createInitialSubmissionFields(question);
  });

  const [showValidation, setShowValidation] = useState(false);

  // Rehydrate whenever the active question changes
  useEffect(() => {
    setShowValidation(false);
    if (externalFields) {
      setFields(externalFields);
      return;
    }
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(storageKey);
        if (saved) {
          setFields(restoreSubmission(question, saved));
          return;
        }
      } catch {
        // ignore
      }
    }
    setFields(createInitialSubmissionFields(question));
  }, [question, storageKey, externalFields]);

  // Persist structured draft automatically on change
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(storageKey, serializeSubmission(question, fields));
    } catch {
      // ignore storage quota errors
    }
  }, [question, fields, storageKey]);

  const resolvedFields = useMemo(
    () => resolveContractFields(question, QED_COMPONENT_REGISTRY),
    [question]
  );

  const validation = useMemo(() => validateSubmission(question, fields), [question, fields]);

  const issuesByField = useMemo(() => {
    const map = new Map<string, FieldValidationIssue[]>();
    if (!showValidation) return map;
    for (const issue of validation.issues) {
      const list = map.get(issue.field_id) ?? [];
      list.push(issue);
      map.set(issue.field_id, list);
    }
    return map;
  }, [showValidation, validation.issues]);

  const handleFieldChange = (fieldId: string, nextValue: FieldResponseValue) => {
    setFields((prev) => ({ ...prev, [fieldId]: nextValue }));
  };

  const handleClear = () => {
    const fresh = createInitialSubmissionFields(question);
    setFields(fresh);
    setShowValidation(false);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(storageKey);
      } catch {
        // ignore
      }
    }
    onReset?.();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowValidation(true);
    onSubmit(fields);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {resolvedFields.map(({ field, componentContract, implemented }, index) => {
        const val = fields[field.field_id];
        const fieldIssues = issuesByField.get(field.field_id) ?? [];

        return (
          <section
            key={field.field_id}
            className="rounded-xl border border-[#DDD9D0] bg-white p-5 space-y-3"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-[16px] font-semibold text-[#14201A]">
                  {index + 1}. {field.label_ar}
                </h3>
                <span className="text-[12.5px] text-[#5C655F]">
                  {componentContract?.display_name_ar ?? field.component} ·{' '}
                  {ROLE_LABELS_AR[field.field_role] ?? field.field_role}
                </span>
              </div>
              {field.helper_ar && (
                <p className="text-[13.5px] text-[#5C655F]">{field.helper_ar}</p>
              )}
            </div>

            {!implemented ? (
              <div className="rounded-lg border border-[#DDD9D0] bg-[#FAF9F6] p-4 text-[14px] text-[#5C655F]">
                المكون «{componentContract?.display_name_ar ?? field.component}» معرّف في سجل
                العقود (أولوية لاحقة) وجاهز للتنفيذ دون تغيير بنية السؤال.
              </div>
            ) : (
              <>
                {field.component === 'numeric_input' && val?.kind === 'numeric_value' && (
                  <NumericInputField
                    field={field}
                    value={val as NumericFieldValue}
                    onChange={(next) => handleFieldChange(field.field_id, next)}
                    issues={fieldIssues}
                  />
                )}
                {field.component === 'choice_input' && val?.kind === 'choice_selection' && (
                  <ChoiceInputField
                    field={field}
                    value={val as ChoiceFieldValue}
                    onChange={(next) => handleFieldChange(field.field_id, next)}
                    issues={fieldIssues}
                  />
                )}
                {field.component === 'math_editor' && val?.kind === 'structured_math_expression' && (
                  <MathEditorField
                    field={field}
                    value={val as MathEditorFieldValue}
                    onChange={(next) => handleFieldChange(field.field_id, next)}
                    issues={fieldIssues}
                  />
                )}
                {field.component === 'step_editor' && val?.kind === 'ordered_solution_steps' && (
                  <StepEditorField
                    field={field}
                    value={val as StepEditorFieldValue}
                    onChange={(next) => handleFieldChange(field.field_id, next)}
                    issues={fieldIssues}
                  />
                )}
                {field.component === 'table_editor' && val?.kind === 'structured_table_grid' && (
                  <TableEditorField
                    field={field}
                    value={val as TableEditorFieldValue}
                    onChange={(next) => handleFieldChange(field.field_id, next)}
                    issues={fieldIssues}
                  />
                )}
                {field.component === 'text_reasoning' && val?.kind === 'structured_text_reasoning' && (
                  <TextReasoningField
                    field={field}
                    value={val as TextReasoningFieldValue}
                    onChange={(next) => handleFieldChange(field.field_id, next)}
                    issues={fieldIssues}
                  />
                )}
              </>
            )}
          </section>
        );
      })}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex min-h-[46px] items-center gap-2 rounded-lg border border-[#DDD9D0] bg-white px-4 text-[14px] font-medium text-[#5C655F] hover:border-[#14201A] hover:text-[#14201A] whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-4 w-4" />
          إعادة تعيين الإجابة
        </button>

        <button
          type="submit"
          className="min-h-[48px] rounded-lg bg-[#1F6F80] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#195a68] whitespace-nowrap shrink-0"
        >
          تقييم وتشخيص الإجابة
        </button>
      </div>
    </form>
  );
};
