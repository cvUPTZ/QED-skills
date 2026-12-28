/**
 * Milestone 3–5: Response Contract, Structured Payloads, Evaluation & Diagnostic Schemas.
 *
 * Core architectural separation:
 * 1. `component`       — which UI input component renders the field
 * 2. `response_schema` — what structured payload shape is produced, validated, and persisted
 * 3. `evaluation_rule` — how the Evaluation Engine scores it (exact, numeric tolerance,
 *                        mathematical equivalence, partial-credit steps, table cells, reasoning rubric)
 * 4. `diagnostic_rules`— how the Diagnostic Engine separates conceptual mastery from arithmetic
 *                        slips and maps observed errors strictly to documented misconception IDs.
 */

import type { ComponentId } from './component-contract.schema.js';

export type QuestionFamily = 'arithmetic' | 'algebra' | 'geometry' | 'graphs_statistics';

export type SkillRole = 'primary' | 'secondary';

export interface QuestionSkillMeasure {
  skill_id: string;
  role: SkillRole;
  weight: number;
  note_ar: string;
}

export interface ChoiceOptionContract {
  id: string;
  label_ar: string;
  math_latex?: string;
  misconception_id?: string;
}

export interface TableColumnSpec {
  key: string;
  header_ar: string;
  editable: boolean;
  value_type: 'label' | 'number' | 'expression' | 'text';
}

export interface TableRowSpec {
  row_id: string;
  cells: Record<string, string>;
}

export interface ResponseSchemaConstraint {
  schema_kind:
    | 'numeric_value'
    | 'choice_selection'
    | 'structured_math_expression'
    | 'ordered_solution_steps'
    | 'structured_table_grid'
    | 'structured_text_reasoning';
  allow_negative?: boolean;
  allow_decimal?: boolean;
  allow_fraction?: boolean;
  expected_unit?: string;
  require_unit?: boolean;
  min_steps?: number;
  max_steps?: number;
  step_prompts_ar?: string[];
  allow_dont_know?: boolean;
  record_confidence?: boolean;
  choices?: ChoiceOptionContract[];
  allowed_variables?: string[];
  expected_form_hint_ar?: string;
  table_columns?: TableColumnSpec[];
  table_initial_rows?: TableRowSpec[];
  min_words?: number;
  sentence_frames_ar?: string[];
  placeholder_ar?: string;
}

export interface ResponseContractField {
  field_id: string;
  label_ar: string;
  helper_ar?: string;
  /** 1. UI Component */
  component: ComponentId;
  /** 2. Structured Response Schema & Constraints */
  response_schema: ResponseSchemaConstraint;
  required: boolean;
  /** Separates intermediate reasoning/setup from final answer for partial credit & diagnosis */
  field_role: 'setup_steps' | 'intermediate_table' | 'concept_check' | 'final_answer' | 'justification';
}

export type EvaluationRuleType =
  | 'numeric_equivalence'
  | 'choice_match'
  | 'algebraic_equivalence'
  | 'step_rubric'
  | 'table_cell_equivalence'
  | 'reasoning_rubric';

export interface StepCriterionSpec {
  criterion_id: string;
  label_ar: string;
  weight: number;
  /** Matches if ANY of these canonical expressions / normalized patterns appear in any step */
  accepted_expressions?: string[];
  required_keywords_any?: string[];
  is_conceptual_anchor: boolean;
}

export interface FieldEvaluationRule {
  field_id: string;
  rule_type: EvaluationRuleType;
  max_points: number;
  /** Numeric rule */
  expected_numeric?: number;
  tolerance?: number;
  accepted_units?: string[];
  /** Choice rule */
  correct_choice_id?: string;
  /** Algebraic / math expression rule */
  expected_expression?: string;
  accepted_equivalent_expressions?: string[];
  variables?: string[];
  /** Required syntactic form check (e.g. factored form or a*sqrt(5), not unsimplified) */
  required_form?: 'any_equivalent' | 'factored_product' | 'a_sqrt_b' | 'irreducible_fraction' | 'pair_ordered';
  /** Step rubric rule */
  step_criteria?: StepCriterionSpec[];
  /** Table rule: row_id -> col_key -> expected numeric or string value */
  expected_table_cells?: Record<string, Record<string, number | string>>;
  table_tolerance?: number;
  /** Reasoning rubric rule */
  reasoning_elements?: Array<{
    element_id: string;
    label_ar: string;
    weight: number;
    keywords_any: string[];
  }>;
}

export interface DiagnosticTriggerRule {
  rule_id: string;
  misconception_id: string;
  skill_id: string;
  label_ar: string;
  description_ar: string;
  remediation_hint_ar: string;
  /** Deterministic trigger condition evaluated over structured student response */
  trigger: {
    field_id: string;
    kind:
      | 'choice_equals'
      | 'numeric_equals'
      | 'expression_equivalent_to'
      | 'missing_step_criterion'
      | 'missing_reasoning_element'
      | 'table_cell_equals';
    value: string | number;
    tolerance?: number;
    row_id?: string;
    col_key?: string;
  };
}

export interface QuestionResponseContract {
  question_id: string;
  source_step_id: string;
  source_track: string;
  family: QuestionFamily;
  action_verb_ar: string;
  title_ar: string;
  statement_ar: string;
  model_solution_ar: string;
  /** Skills measured by this question (all verified against QED-SKILL-REGISTRY.json) */
  measures: QuestionSkillMeasure[];
  /** Formal response contract separating component, response_schema, and field role */
  response_contract: {
    contract_version: string;
    layout: 'single_column' | 'steps_then_final' | 'table_then_final' | 'proof_structured';
    fields: ResponseContractField[];
  };
  /** Formal evaluation rules separated from UI component */
  evaluation_rules: {
    total_points: number;
    partial_credit_enabled: boolean;
    /** If conceptual steps pass but final numeric answer slips, flag as arithmetic_slip instead of concept failure */
    arithmetic_slip_detection?: {
      setup_field_id: string;
      final_field_id: string;
      min_setup_ratio: number;
    };
    field_rules: FieldEvaluationRule[];
  };
  /** Diagnostic rules mapped strictly to documented misconception IDs */
  diagnostic_rules: {
    min_fields_for_sufficient_evidence: number;
    documented_misconceptions: DiagnosticTriggerRule[];
  };
}

export interface QedResponseContractsCatalog {
  catalog_version: string;
  generated_from: string;
  architectural_principle_ar: string;
  total_questions: number;
  family_counts: Record<QuestionFamily, number>;
  questions: QuestionResponseContract[];
}

// ============================================================================
// RUNTIME STRUCTURED FIELD PAYLOADS (Produced by Components & Read by Engine)
// ============================================================================

export type StudentConfidence = 'sure' | 'unsure' | 'guess';

export interface NumericFieldValue {
  kind: 'numeric_value';
  raw_text: string;
  parsed_number: number | null;
  unit?: string;
  dont_know?: boolean;
}

export interface ChoiceFieldValue {
  kind: 'choice_selection';
  selected_choice_id: string | null;
  dont_know: boolean;
  confidence: StudentConfidence | null;
}

export interface MathAstNode {
  type: 'number' | 'variable' | 'binary_op' | 'unary_op' | 'func' | 'tuple' | 'relation';
  value?: string | number;
  op?: string;
  name?: string;
  left?: MathAstNode;
  right?: MathAstNode;
  arg?: MathAstNode;
  items?: MathAstNode[];
}

export interface MathEditorFieldValue {
  kind: 'structured_math_expression';
  raw_input: string;
  display_latex: string;
  canonical_expr: string;
  ast: MathAstNode | null;
  variables_used: string[];
  parse_error: string | null;
}

export interface SolutionStepEntry {
  step_id: string;
  order: number;
  expression_raw: string;
  canonical_expr: string;
  justification_ar: string;
}

export interface StepEditorFieldValue {
  kind: 'ordered_solution_steps';
  steps: SolutionStepEntry[];
}

export interface TableEditorFieldValue {
  kind: 'structured_table_grid';
  cells: Record<string, Record<string, string>>;
}

export interface TextReasoningFieldValue {
  kind: 'structured_text_reasoning';
  text_ar: string;
  word_count: number;
}

export type FieldResponseValue =
  | NumericFieldValue
  | ChoiceFieldValue
  | MathEditorFieldValue
  | StepEditorFieldValue
  | TableEditorFieldValue
  | TextReasoningFieldValue;

export interface PersistedQuestionSubmission {
  schema_version: 'qed-response-submission-v1';
  question_id: string;
  contract_version: string;
  saved_at: string;
  fields: Record<string, FieldResponseValue>;
}

export interface FieldValidationIssue {
  field_id: string;
  code: string;
  message_ar: string;
  blocking: boolean;
}

export interface SubmissionValidationResult {
  valid: boolean;
  complete: boolean;
  issues: FieldValidationIssue[];
}

export interface FieldEvaluationOutcome {
  field_id: string;
  field_role: ResponseContractField['field_role'];
  earned_points: number;
  max_points: number;
  status: 'correct' | 'partial' | 'incorrect' | 'invalid' | 'dont_know';
  equivalence_used?: string;
  matched_criteria?: string[];
  missing_criteria?: string[];
  feedback_ar: string;
}

export interface QuestionEvaluationResult {
  question_id: string;
  valid_submission: boolean;
  validation_issues: FieldValidationIssue[];
  earned_points: number;
  max_points: number;
  score_ratio: number;
  final_answer_correct: boolean;
  steps_mastered_ratio: number;
  partial_credit_awarded: boolean;
  arithmetic_slip_detected: boolean;
  overall_status: 'correct' | 'partial_credit' | 'incorrect' | 'invalid_incomplete' | 'dont_know';
  field_outcomes: FieldEvaluationOutcome[];
}

export type EvidenceSufficiency = 'sufficient' | 'insufficient';

export type SkillDiagnosticStatus =
  | 'likely_mastered'
  | 'concept_mastered_arithmetic_slip'
  | 'suspected_gap'
  | 'insufficient_evidence';

export interface ObservedMisconceptionEvidence {
  rule_id: string;
  misconception_id: string;
  skill_id: string;
  label_ar: string;
  description_ar: string;
  remediation_hint_ar: string;
  source_field_id: string;
}

export interface SkillDiagnosticAssessment {
  skill_id: string;
  role: SkillRole;
  status: SkillDiagnosticStatus;
  concept_evidence_ok: boolean;
  execution_slip_only: boolean;
  evidence_sufficiency: EvidenceSufficiency;
  note_ar: string;
}

export interface QuestionDiagnosticResult {
  question_id: string;
  evidence_sufficiency: EvidenceSufficiency;
  requires_confirmation_probe: boolean;
  skill_assessments: SkillDiagnosticAssessment[];
  observed_misconceptions: ObservedMisconceptionEvidence[];
  summary_ar: string;
}
