import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { MathText } from '../MathText';
import {
  buildMathEditorValue,
  countArabicOrLatinWords,
  normalizeMathText,
  parseNumericValue,
  type ChoiceFieldValue,
  type FieldValidationIssue,
  type MathEditorFieldValue,
  type NumericFieldValue,
  type ResponseContractField,
  type StepEditorFieldValue,
  type StudentConfidence,
  type TableEditorFieldValue,
  type TextReasoningFieldValue,
} from '../../lib/responseSystem';

const ARABIC_CHOICE_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ'] as const;

const CONFIDENCE_OPTIONS: ReadonlyArray<{ value: StudentConfidence; labelAr: string }> = [
  { value: 'sure', labelAr: 'متأكد' },
  { value: 'unsure', labelAr: 'غير متأكد' },
  { value: 'guess', labelAr: 'تخمين' },
];

const MATH_KEYPAD_TOKENS: ReadonlyArray<{ label: string; insert: string; aria: string }> = [
  { label: 'x', insert: 'x', aria: 'المتغير x' },
  { label: 'x²', insert: 'x^2', aria: 'مربع x' },
  { label: '√( )', insert: 'sqrt()', aria: 'جذر تربيعي' },
  { label: '/', insert: '/', aria: 'كسر أو قسمة' },
  { label: '( )', insert: '()', aria: 'قوسان' },
  { label: '+', insert: ' + ', aria: 'جمع' },
  { label: '−', insert: ' - ', aria: 'طرح' },
  { label: '×', insert: '*', aria: 'ضرب' },
  { label: '≤', insert: ' <= ', aria: 'أصغر أو يساوي' },
  { label: '≥', insert: ' >= ', aria: 'أكبر أو يساوي' },
];

function FieldIssuesList({ issues }: { issues: FieldValidationIssue[] }) {
  if (!issues.length) return null;
  return (
    <div className="mt-2 space-y-1" role="alert">
      {issues.map((iss, idx) => (
        <p
          key={`${iss.code}-${idx}`}
          className={`text-[13px] font-medium ${
            iss.blocking ? 'text-[#C8372D]' : 'text-[#8C5B00]'
          }`}
        >
          <MathText text={iss.message_ar} inlineOnly />
        </p>
      ))}
    </div>
  );
}

// ============================================================================
// PRIORITY 1.1 — NUMERIC INPUT
// ============================================================================

export function NumericInputField({
  field,
  value,
  onChange,
  issues,
  disabled,
}: {
  field: ResponseContractField;
  value: NumericFieldValue;
  onChange: (next: NumericFieldValue) => void;
  issues: FieldValidationIssue[];
  disabled?: boolean;
}) {
  const schema = field.response_schema;
  const hasBlocking = issues.some((i) => i.blocking);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <input
            type="text"
            dir="ltr"
            inputMode="decimal"
            disabled={disabled || value.dont_know}
            value={value.raw_text}
            aria-label={field.label_ar}
            aria-invalid={hasBlocking}
            placeholder={schema.placeholder_ar ?? 'أدخل القيمة العددية...'}
            onChange={(e) => {
              const raw = e.target.value;
              onChange({
                kind: 'numeric_value',
                raw_text: raw,
                parsed_number: parseNumericValue(raw),
                unit: value.unit ?? schema.expected_unit ?? '',
                dont_know: false,
              });
            }}
            className={`w-full min-h-[48px] rounded-lg border bg-white px-3.5 text-[16px] font-medium tabular-nums text-[#14201A] transition-colors focus:outline-none disabled:bg-[#F3F1EC] disabled:text-[#5C655F] ${
              hasBlocking
                ? 'border-[#C8372D] focus:border-[#C8372D]'
                : 'border-[#DDD9D0] focus:border-[#1F6F80]'
            }`}
          />
        </div>

        {schema.expected_unit && (
          <div className="flex min-h-[48px] items-center rounded-lg border border-[#DDD9D0] bg-[#FAF9F6] px-3.5 text-[14px] font-semibold text-[#14201A]">
            <MathText text={schema.expected_unit} inlineOnly />
          </div>
        )}

        <button
          type="button"
          disabled={disabled}
          aria-pressed={Boolean(value.dont_know)}
          onClick={() =>
            onChange({
              kind: 'numeric_value',
              raw_text: value.dont_know ? value.raw_text : '',
              parsed_number: value.dont_know ? parseNumericValue(value.raw_text) : null,
              unit: value.unit ?? schema.expected_unit ?? '',
              dont_know: !value.dont_know,
            })
          }
          className={`min-h-[48px] rounded-lg border px-4 text-[14px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            value.dont_know
              ? 'border-[#14201A] bg-[#EBE5DC] text-[#14201A]'
              : 'border-[#DDD9D0] bg-white text-[#5C655F] hover:border-[#14201A] hover:text-[#14201A]'
          }`}
        >
          لا أعرف
        </button>
      </div>

      {value.parsed_number !== null && !value.dont_know && (
        <p className="text-[12.5px] text-[#5C655F] tabular-nums">
          القيمة المقروءة لمحرك التقييم:{' '}
          <span className="font-semibold text-[#14201A]">
            <MathText
              text={`${value.parsed_number}${value.unit ? ` ${value.unit}` : ''}`}
              inlineOnly
            />
          </span>
        </p>
      )}
      <FieldIssuesList issues={issues} />
    </div>
  );
}

// ============================================================================
// PRIORITY 1.2 — CHOICE INPUT (QCM + "لا أعرف" + CONFIDENCE)
// ============================================================================

export function ChoiceInputField({
  field,
  value,
  onChange,
  issues,
  disabled,
}: {
  field: ResponseContractField;
  value: ChoiceFieldValue;
  onChange: (next: ChoiceFieldValue) => void;
  issues: FieldValidationIssue[];
  disabled?: boolean;
}) {
  const choices = field.response_schema.choices ?? [];

  return (
    <div className="space-y-3">
      <div className="space-y-2" role="radiogroup" aria-label={field.label_ar}>
        {choices.map((choice, idx) => {
          const selected = !value.dont_know && value.selected_choice_id === choice.id;
          return (
            <button
              key={choice.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() =>
                onChange({
                  kind: 'choice_selection',
                  selected_choice_id: choice.id,
                  dont_know: false,
                  confidence: value.confidence,
                })
              }
              className={`flex w-full min-h-[48px] items-center gap-3 rounded-lg border px-4 py-3 text-right transition-colors ${
                selected
                  ? 'border-[#1F6F80] bg-[#EBE5DC] text-[#14201A]'
                  : 'border-[#DDD9D0] bg-white text-[#14201A] hover:border-[#5C655F]'
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded border text-[13px] font-bold ${
                  selected
                    ? 'border-[#1F6F80] bg-[#1F6F80] text-white'
                    : 'border-[#DDD9D0] bg-[#FAF9F6] text-[#5C655F]'
                }`}
              >
                {ARABIC_CHOICE_LETTERS[idx] ?? idx + 1}
              </span>
              <span className="flex-1 text-[15px] leading-relaxed">
                <MathText text={choice.label_ar} inlineOnly />
                {choice.math_latex && (
                  <span className="mr-2 inline-block">
                    <MathText text={`$${choice.math_latex}$`} inlineOnly />
                  </span>
                )}
              </span>
            </button>
          );
        })}

        {field.response_schema.allow_dont_know && (
          <button
            type="button"
            role="radio"
            aria-checked={value.dont_know}
            disabled={disabled}
            onClick={() =>
              onChange({
                kind: 'choice_selection',
                selected_choice_id: null,
                dont_know: true,
                confidence: null,
              })
            }
            className={`flex w-full min-h-[48px] items-center gap-3 rounded-lg border px-4 py-3 text-right transition-colors ${
              value.dont_know
                ? 'border-[#14201A] bg-[#EBE5DC] text-[#14201A] font-semibold'
                : 'border-[#DDD9D0] bg-[#FAF9F6] text-[#5C655F] hover:border-[#14201A] hover:text-[#14201A]'
            }`}
          >
            <span className="text-[14px]">لا أعرف (لا أريد التخمين)</span>
          </button>
        )}
      </div>

      {field.response_schema.record_confidence && !value.dont_know && value.selected_choice_id && (
        <div className="pt-1">
          <p className="mb-2 text-[13px] font-semibold text-[#5C655F]">
            ما درجة ثقتك في هذا الاختيار؟
          </p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="درجة الثقة">
            {CONFIDENCE_OPTIONS.map((opt) => {
              const active = value.confidence === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={disabled}
                  onClick={() =>
                    onChange({
                      ...value,
                      confidence: opt.value,
                    })
                  }
                  className={`min-h-[44px] rounded-lg border px-4 text-[14px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#1F6F80] bg-[#1F6F80] text-white'
                      : 'border-[#DDD9D0] bg-white text-[#14201A] hover:border-[#1F6F80]'
                  }`}
                >
                  {opt.labelAr}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <FieldIssuesList issues={issues} />
    </div>
  );
}

// ============================================================================
// PRIORITY 1.3 — MATH EDITOR (STRUCTURED AST + CANONICAL + LIVE KATEX)
// ============================================================================

export function MathEditorField({
  field,
  value,
  onChange,
  issues,
  disabled,
}: {
  field: ResponseContractField;
  value: MathEditorFieldValue;
  onChange: (next: MathEditorFieldValue) => void;
  issues: FieldValidationIssue[];
  disabled?: boolean;
}) {
  const hasBlocking = issues.some((i) => i.blocking) || Boolean(value.parse_error);

  const appendToken = (tok: string) => {
    const nextRaw = `${value.raw_input}${tok}`;
    onChange(buildMathEditorValue(nextRaw));
  };

  return (
    <div className="space-y-2.5">
      {field.response_schema.expected_form_hint_ar && (
        <p className="text-[13px] text-[#5C655F]">
          الشكل المطلوب: <MathText text={field.response_schema.expected_form_hint_ar} inlineOnly />
        </p>
      )}

      <input
        type="text"
        dir="ltr"
        disabled={disabled}
        value={value.raw_input}
        aria-label={field.label_ar}
        aria-invalid={hasBlocking}
        placeholder="مثال: 3x^2 - 12x + 10 أو 5*sqrt(5) أو (3x-6)(3x+2)"
        onChange={(e) => onChange(buildMathEditorValue(e.target.value))}
        className={`w-full min-h-[48px] rounded-lg border bg-white px-3.5 font-mono text-[16px] text-[#14201A] transition-colors focus:outline-none ${
          hasBlocking
            ? 'border-[#C8372D] focus:border-[#C8372D]'
            : 'border-[#DDD9D0] focus:border-[#1F6F80]'
        }`}
      />

      {/* Touch & keyboard accessible math keypad (>=44px targets) */}
      <div className="flex flex-wrap gap-1.5" role="toolbar" aria-label="لوحة الرموز الرياضية">
        {MATH_KEYPAD_TOKENS.map((btn) => (
          <button
            key={btn.label}
            type="button"
            disabled={disabled}
            aria-label={btn.aria}
            onClick={() => appendToken(btn.insert)}
            className="min-h-[44px] min-w-[44px] rounded-lg border border-[#DDD9D0] bg-[#FAF9F6] px-2.5 font-mono text-[14px] font-semibold text-[#14201A] transition-colors hover:border-[#1F6F80] hover:bg-[#EBE5DC] disabled:opacity-50"
            dir="ltr"
          >
            {btn.label}
          </button>
        ))}
      </div>

      {/* Structured output preview: Live KaTeX / MathText */}
      {value.raw_input.trim().length > 0 && (
        <div className="rounded-lg border border-[#DDD9D0] bg-[#FAF9F6] px-4 py-3 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[#5C655F]">المعاينة الرياضية</span>
            {!value.parse_error && value.canonical_expr && (
              <span dir="ltr" className="font-mono text-[12px] text-[#5C655F]">
                canonical: {value.canonical_expr}
              </span>
            )}
          </div>
          <div className="py-1 text-[18px] text-[#14201A]" dir="ltr">
            <MathText
              text={!value.parse_error && value.display_latex ? `$${value.display_latex}$` : value.raw_input}
              inlineOnly
            />
          </div>
        </div>
      )}

      <FieldIssuesList issues={issues} />
    </div>
  );
}

// ============================================================================
// PRIORITY 2.1 — STEP EDITOR (ORDERED STEPS FOR PARTIAL CREDIT & SLIP SPLIT)
// ============================================================================

export function StepEditorField({
  field,
  value,
  onChange,
  issues,
  disabled,
}: {
  field: ResponseContractField;
  value: StepEditorFieldValue;
  onChange: (next: StepEditorFieldValue) => void;
  issues: FieldValidationIssue[];
  disabled?: boolean;
}) {
  const maxSteps = field.response_schema.max_steps ?? 6;
  const prompts = field.response_schema.step_prompts_ar ?? [];

  const updateStep = (
    idx: number,
    patch: Partial<{ expression_raw: string; justification_ar: string }>
  ) => {
    const nextSteps = value.steps.map((st, i) => {
      if (i !== idx) return st;
      const exprRaw = patch.expression_raw ?? st.expression_raw;
      const parsed = buildMathEditorValue(exprRaw);
      return {
        ...st,
        expression_raw: exprRaw,
        canonical_expr: parsed.canonical_expr || normalizeMathText(exprRaw),
        justification_ar: patch.justification_ar ?? st.justification_ar,
      };
    });
    onChange({ kind: 'ordered_solution_steps', steps: nextSteps });
  };

  const addStep = () => {
    if (value.steps.length >= maxSteps) return;
    const nextOrder = value.steps.length + 1;
    onChange({
      kind: 'ordered_solution_steps',
      steps: [
        ...value.steps,
        {
          step_id: `${field.field_id}_s${Date.now()}_${nextOrder}`,
          order: nextOrder,
          expression_raw: '',
          canonical_expr: '',
          justification_ar: '',
        },
      ],
    });
  };

  const removeStep = (idx: number) => {
    if (value.steps.length <= 1) return;
    const nextSteps = value.steps
      .filter((_, i) => i !== idx)
      .map((st, i) => ({ ...st, order: i + 1 }));
    onChange({ kind: 'ordered_solution_steps', steps: nextSteps });
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2.5">
        {value.steps.map((st, idx) => (
          <div
            key={st.step_id}
            className="rounded-lg border border-[#DDD9D0] bg-[#FAF9F6] p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#14201A] tabular-nums">
                الخطوة {idx + 1}
                {prompts[idx] ? (
                  <>
                    {' · '}
                    <MathText text={prompts[idx]} inlineOnly />
                  </>
                ) : null}
              </span>
              {value.steps.length > 1 && !disabled && (
                <button
                  type="button"
                  onClick={() => removeStep(idx)}
                  aria-label={`حذف الخطوة ${idx + 1}`}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#5C655F] hover:bg-[#EBE5DC] hover:text-[#C8372D]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="grid gap-2.5 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] text-[#5C655F]">
                  العبارة أو العلاقة الرياضية
                </label>
                <input
                  type="text"
                  dir="ltr"
                  disabled={disabled}
                  value={st.expression_raw}
                  placeholder="مثال: 3/9 = 4/BC"
                  onChange={(e) => updateStep(idx, { expression_raw: e.target.value })}
                  className="w-full min-h-[44px] rounded-lg border border-[#DDD9D0] bg-white px-3 font-mono text-[14px] text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                />
                {st.expression_raw.trim().length > 0 && (
                  <div
                    dir="ltr"
                    className="mt-1.5 rounded border border-[#EFECE6] bg-white px-2.5 py-1 text-[15px] text-[#14201A]"
                  >
                    <MathText text={st.expression_raw} inlineOnly />
                  </div>
                )}
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#5C655F]">
                  القاعدة أو التبرير (اختياري أو حسب السؤال)
                </label>
                <input
                  type="text"
                  dir="rtl"
                  disabled={disabled}
                  value={st.justification_ar}
                  placeholder="مثال: حسب مبرهنة طالس لأن (MN) // (BC)"
                  onChange={(e) => updateStep(idx, { justification_ar: e.target.value })}
                  className="w-full min-h-[44px] rounded-lg border border-[#DDD9D0] bg-white px-3 text-[14px] text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {value.steps.length < maxSteps && !disabled && (
        <button
          type="button"
          onClick={addStep}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#DDD9D0] bg-white px-4 text-[14px] font-medium text-[#1F6F80] hover:border-[#1F6F80] hover:bg-[#FAF9F6]"
        >
          <Plus className="h-4 w-4" />
          إضافة خطوة
        </button>
      )}

      <FieldIssuesList issues={issues} />
    </div>
  );
}

// ============================================================================
// PRIORITY 2.2 — TABLE EDITOR
// ============================================================================

export function TableEditorField({
  field,
  value,
  onChange,
  issues,
  disabled,
}: {
  field: ResponseContractField;
  value: TableEditorFieldValue;
  onChange: (next: TableEditorFieldValue) => void;
  issues: FieldValidationIssue[];
  disabled?: boolean;
}) {
  const cols = field.response_schema.table_columns ?? [];
  const rows = field.response_schema.table_initial_rows ?? [];

  const handleCellChange = (rowId: string, colKey: string, nextText: string) => {
    onChange({
      kind: 'structured_table_grid',
      cells: {
        ...value.cells,
        [rowId]: {
          ...(value.cells[rowId] ?? {}),
          [colKey]: nextText,
        },
      },
    });
  };

  return (
    <div className="space-y-2.5">
      <div className="overflow-x-auto rounded-lg border border-[#DDD9D0] bg-white">
        <table className="w-full border-collapse text-right text-[14px]">
          <thead>
            <tr className="border-b border-[#DDD9D0] bg-[#FAF9F6]">
              {cols.map((col) => (
                <th
                  key={col.key}
                  className="px-3.5 py-3 text-[13px] font-semibold text-[#14201A]"
                >
                  <MathText text={col.header_ar} inlineOnly />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.row_id} className="border-b border-[#DDD9D0] last:border-b-0">
                {cols.map((col) => {
                  const cellVal = value.cells?.[row.row_id]?.[col.key] ?? row.cells[col.key] ?? '';
                  if (!col.editable) {
                    return (
                      <td
                        key={col.key}
                        className="px-3.5 py-2.5 font-medium text-[#14201A] tabular-nums"
                      >
                        <MathText text={cellVal} inlineOnly />
                      </td>
                    );
                  }
                  return (
                    <td key={col.key} className="px-2.5 py-2">
                      <input
                        type="text"
                        dir={col.value_type === 'number' ? 'ltr' : 'rtl'}
                        inputMode={col.value_type === 'number' ? 'decimal' : 'text'}
                        disabled={disabled}
                        value={cellVal}
                        aria-label={`${row.row_id} - ${col.header_ar}`}
                        onChange={(e) => handleCellChange(row.row_id, col.key, e.target.value)}
                        placeholder="…"
                        className="w-full min-h-[44px] min-w-[96px] rounded border border-[#DDD9D0] bg-[#FAF9F6] px-3 text-[15px] tabular-nums text-[#14201A] focus:border-[#1F6F80] focus:bg-white focus:outline-none"
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <FieldIssuesList issues={issues} />
    </div>
  );
}

// ============================================================================
// PRIORITY 2.3 — TEXT REASONING
// ============================================================================

export function TextReasoningField({
  field,
  value,
  onChange,
  issues,
  disabled,
}: {
  field: ResponseContractField;
  value: TextReasoningFieldValue;
  onChange: (next: TextReasoningFieldValue) => void;
  issues: FieldValidationIssue[];
  disabled?: boolean;
}) {
  const frames = field.response_schema.sentence_frames_ar ?? [];
  const minWords = field.response_schema.min_words ?? 1;
  const hasBlocking = issues.some((i) => i.blocking);

  const updateText = (txt: string) => {
    onChange({
      kind: 'structured_text_reasoning',
      text_ar: txt,
      word_count: countArabicOrLatinWords(txt),
    });
  };

  return (
    <div className="space-y-2.5">
      <textarea
        rows={3}
        dir="rtl"
        disabled={disabled}
        value={value.text_ar}
        aria-label={field.label_ar}
        aria-invalid={hasBlocking}
        placeholder={field.response_schema.placeholder_ar ?? 'اكتب تعليلك الرياضي بوضوح...'}
        onChange={(e) => updateText(e.target.value)}
        className={`w-full rounded-lg border bg-white p-3.5 text-[15px] leading-relaxed text-[#14201A] focus:outline-none ${
          hasBlocking
            ? 'border-[#C8372D] focus:border-[#C8372D]'
            : 'border-[#DDD9D0] focus:border-[#1F6F80]'
        }`}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#5C655F]">
        <span className="tabular-nums">
          عدد الكلمات: {value.word_count} (الحد الأدنى: {minWords})
        </span>
      </div>

      {frames.length > 0 && !disabled && (
        <div className="space-y-1.5">
          <p className="text-[12.5px] text-[#5C655F]">قالب صياغة اختياري:</p>
          <div className="flex flex-wrap gap-2">
            {frames.map((frame, i) => (
              <button
                key={i}
                type="button"
                onClick={() => updateText(value.text_ar ? `${value.text_ar} ${frame}` : frame)}
                className="min-h-[44px] rounded-lg border border-[#DDD9D0] bg-[#FAF9F6] px-3 py-2 text-right text-[13px] text-[#14201A] hover:border-[#1F6F80]"
              >
                <MathText text={frame} inlineOnly />
              </button>
            ))}
          </div>
        </div>
      )}

      <FieldIssuesList issues={issues} />
    </div>
  );
}
