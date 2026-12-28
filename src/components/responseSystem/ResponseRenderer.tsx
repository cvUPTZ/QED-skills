/**
 * Milestone 4: Contract-Driven ResponseRenderer
 *
 * Reads ANY question's `response_contract` dynamically (either a full QuestionResponseContract
 * or a client-safe ClientSafeResponseContract), resolves each field to its registered
 * Priority 1 / Priority 2 component, auto-saves & restores structured JSON payloads, validates
 * against contract constraints, and emits structured submissions to the Evaluation & Diagnostic engines.
 *
 * Supports both standalone mode (with built-in reset/submit buttons) and embedded controlled mode
 * inside `StudentDiagnosticPortal.tsx` (`hideActions={true}`, wired to the portal's sticky bottom bar).
 */

import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { MathText } from '../MathText';
import {
  QED_COMPONENT_REGISTRY,
  createInitialSubmissionFields,
  resolveContractFields,
  restoreSubmission,
  serializeSubmission,
  validateSubmission,
  type ChoiceFieldValue,
  type ContractCarrier,
  type FieldResponseValue,
  type FieldValidationIssue,
  type MathEditorFieldValue,
  type NumericFieldValue,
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
  question: ContractCarrier;
  storageKeyPrefix?: string;
  onSubmit?: (fields: Record<string, FieldResponseValue>) => void;
  onReset?: () => void;
  /** Controlled mode (used inside StudentDiagnosticPortal) */
  controlledFields?: Record<string, FieldResponseValue>;
  onFieldsChange?: (next: Record<string, FieldResponseValue>) => void;
  showValidationExternal?: boolean;
  hideActions?: boolean;
  disabled?: boolean;
  submitLabelAr?: string;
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
  controlledFields,
  onFieldsChange,
  showValidationExternal,
  hideActions = false,
  disabled = false,
  submitLabelAr = 'تقييم وتشخيص الإجابة',
}) => {
  const storageKey = `${storageKeyPrefix}:${question.question_id}`;
  const isControlled = controlledFields !== undefined;

  const [internalFields, setInternalFields] = useState<Record<string, FieldResponseValue>>(() => {
    if (controlledFields) return controlledFields;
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

  const [internalShowValidation, setInternalShowValidation] = useState(false);

  const fields = isControlled ? controlledFields : internalFields;
  const showValidation =
    showValidationExternal !== undefined ? showValidationExternal : internalShowValidation;

  // Rehydrate whenever the active question changes (uncontrolled mode)
  useEffect(() => {
    if (isControlled) return;
    setInternalShowValidation(false);
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(storageKey);
        if (saved) {
          setInternalFields(restoreSubmission(question, saved));
          return;
        }
      } catch {
        // ignore
      }
    }
    setInternalFields(createInitialSubmissionFields(question));
  }, [question, storageKey, isControlled]);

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
    const next = { ...fields, [fieldId]: nextValue };
    if (isControlled) {
      onFieldsChange?.(next);
    } else {
      setInternalFields(next);
    }
  };

  const handleClear = () => {
    const fresh = createInitialSubmissionFields(question);
    if (isControlled) {
      onFieldsChange?.(fresh);
    } else {
      setInternalFields(fresh);
      setInternalShowValidation(false);
    }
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
    if (!isControlled) setInternalShowValidation(true);
    onSubmit?.(fields);
  };

  const body = (
    <div className="space-y-4">
      {resolvedFields.map(({ field, componentContract, implemented }, index) => {
        const val = fields[field.field_id];
        const fieldIssues = issuesByField.get(field.field_id) ?? [];

        return (
          <section
            key={field.field_id}
            className="rounded-xl border border-[#DDD9D0] bg-white p-4 sm:p-5 space-y-3"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-[15.5px] font-semibold text-[#14201A]">
                  {index + 1}. <MathText text={field.label_ar} inlineOnly />
                </h3>
                <span className="text-[12px] text-[#5C655F]">
                  {componentContract?.display_name_ar ?? field.component} ·{' '}
                  {ROLE_LABELS_AR[field.field_role] ?? field.field_role}
                </span>
              </div>
              {field.helper_ar && (
                <p className="text-[13px] text-[#5C655F]">
                  <MathText text={field.helper_ar} inlineOnly />
                </p>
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
                    disabled={disabled}
                  />
                )}
                {field.component === 'choice_input' && val?.kind === 'choice_selection' && (
                  <ChoiceInputField
                    field={field}
                    value={val as ChoiceFieldValue}
                    onChange={(next) => handleFieldChange(field.field_id, next)}
                    issues={fieldIssues}
                    disabled={disabled}
                  />
                )}
                {field.component === 'math_editor' && val?.kind === 'structured_math_expression' && (
                  <MathEditorField
                    field={field}
                    value={val as MathEditorFieldValue}
                    onChange={(next) => handleFieldChange(field.field_id, next)}
                    issues={fieldIssues}
                    disabled={disabled}
                  />
                )}
                {field.component === 'step_editor' && val?.kind === 'ordered_solution_steps' && (
                  <StepEditorField
                    field={field}
                    value={val as StepEditorFieldValue}
                    onChange={(next) => handleFieldChange(field.field_id, next)}
                    issues={fieldIssues}
                    disabled={disabled}
                  />
                )}
                {field.component === 'table_editor' && val?.kind === 'structured_table_grid' && (
                  <TableEditorField
                    field={field}
                    value={val as TableEditorFieldValue}
                    onChange={(next) => handleFieldChange(field.field_id, next)}
                    issues={fieldIssues}
                    disabled={disabled}
                  />
                )}
                {field.component === 'text_reasoning' && val?.kind === 'structured_text_reasoning' && (
                  <TextReasoningField
                    field={field}
                    value={val as TextReasoningFieldValue}
                    onChange={(next) => handleFieldChange(field.field_id, next)}
                    issues={fieldIssues}
                    disabled={disabled}
                  />
                )}
              </>
            )}
          </section>
        );
      })}

      {!hideActions && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={disabled}
            onClick={handleClear}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-lg border border-[#DDD9D0] bg-white px-4 text-[14px] font-medium text-[#5C655F] hover:border-[#14201A] hover:text-[#14201A] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
            إعادة تعيين الإجابة
          </button>

          <button
            type="submit"
            disabled={disabled}
            className="min-h-[48px] rounded-lg bg-[#1F6F80] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#195a68] whitespace-nowrap shrink-0"
          >
            {submitLabelAr}
          </button>
        </div>
      )}
    </div>
  );

  if (hideActions) {
    return body;
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {body}
    </form>
  );
};
