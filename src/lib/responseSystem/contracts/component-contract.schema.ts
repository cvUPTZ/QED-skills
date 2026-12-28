/**
 * Milestone 2: Component Registry Schema (QED-COMPONENT-REGISTRY.json)
 * Formal technical contracts for the 14 QED math response input components.
 *
 * Development priority order:
 * - Priority 1 (implemented): numeric_input, choice_input, math_editor
 * - Priority 2 (implemented): step_editor, table_editor, text_reasoning
 * - Priority 3 (planned):     number_line, geometry_editor, coordinate_editor, graph_editor
 * - Priority 4 (planned):     measurement_editor, visual_manipulation, probability_editor
 * - Later (planned):          integrated_workspace
 */

export type ComponentId =
  | 'numeric_input'
  | 'choice_input'
  | 'math_editor'
  | 'step_editor'
  | 'table_editor'
  | 'text_reasoning'
  | 'number_line'
  | 'geometry_editor'
  | 'coordinate_editor'
  | 'graph_editor'
  | 'measurement_editor'
  | 'visual_manipulation'
  | 'probability_editor'
  | 'integrated_workspace';

export type ComponentPriorityTier =
  | 'priority_1'
  | 'priority_2'
  | 'priority_3'
  | 'priority_4'
  | 'later';

export type ComponentImplementationStatus = 'implemented' | 'planned_contract';

export interface ComponentFieldPropertySpec {
  name: string;
  type: string;
  required: boolean;
  description_ar: string;
}

export interface ComponentAccessibilityContract {
  supports_touch: boolean;
  supports_mobile_viewport: boolean;
  supports_keyboard_only: boolean;
  min_touch_target_px: number;
  rtl_with_ltr_math: boolean;
  aria_pattern: string;
}

export interface ComponentEvaluationReadability {
  machine_readable: boolean;
  canonical_output_type: string;
  supported_evaluation_modes: string[];
  never_raw_visual_only: boolean;
  notes_ar: string;
}

export interface QedComponentContract {
  component_id: ComponentId;
  display_name_en: string;
  display_name_ar: string;
  priority: ComponentPriorityTier;
  implementation_status: ComponentImplementationStatus;
  summary_ar: string;
  /** 1. What data does this component receive (props/config from response_contract)? */
  input_props: ComponentFieldPropertySpec[];
  /** 2. What structured data does it produce? */
  output_schema: {
    schema_id: string;
    fields: ComponentFieldPropertySpec[];
  };
  /** 3. How is the answer persisted? */
  persistence_contract: {
    storage_format: 'json_v1';
    version: string;
    max_payload_bytes: number;
    serializable_deterministic: boolean;
    notes_ar: string;
  };
  /** 4. What are its invalid / incomplete states? */
  invalid_states: Array<{
    code: string;
    condition_ar: string;
    blocks_submission: boolean;
  }>;
  /** 5. How is a saved response restored and edited? */
  restore_and_edit_contract: {
    idempotent_restore: boolean;
    preserves_user_display_and_canonical: boolean;
    allows_partial_draft_resume: boolean;
    notes_ar: string;
  };
  /** 6. Touch, mobile, and keyboard support */
  accessibility_and_input: ComponentAccessibilityContract;
  /** 7. Evaluation engine readability */
  evaluation_readability: ComponentEvaluationReadability;
}

export interface QedComponentRegistry {
  registry_version: string;
  architectural_note_ar: string;
  total_components: number;
  priority_order: Record<ComponentPriorityTier, ComponentId[]>;
  components: QedComponentContract[];
}

export const ALL_14_COMPONENT_IDS: ReadonlyArray<ComponentId> = [
  'numeric_input',
  'choice_input',
  'math_editor',
  'step_editor',
  'table_editor',
  'text_reasoning',
  'number_line',
  'geometry_editor',
  'coordinate_editor',
  'graph_editor',
  'measurement_editor',
  'visual_manipulation',
  'probability_editor',
  'integrated_workspace',
];

export const IMPLEMENTED_COMPONENT_IDS: ReadonlySet<ComponentId> = new Set<ComponentId>([
  'numeric_input',
  'choice_input',
  'math_editor',
  'step_editor',
  'table_editor',
  'text_reasoning',
]);

export function validateComponentRegistry(registry: QedComponentRegistry): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!registry || !Array.isArray(registry.components)) {
    return { valid: false, errors: ['Component registry missing components array.'] };
  }
  if (registry.components.length !== 14) {
    errors.push(`Expected exactly 14 components, found ${registry.components.length}.`);
  }
  const seen = new Set<string>();
  for (const comp of registry.components) {
    if (seen.has(comp.component_id)) {
      errors.push(`Duplicate component_id: ${comp.component_id}`);
    }
    seen.add(comp.component_id);
    if (!comp.input_props.length) {
      errors.push(`Component ${comp.component_id} missing input_props.`);
    }
    if (!comp.output_schema?.fields?.length) {
      errors.push(`Component ${comp.component_id} missing output_schema.fields.`);
    }
    if (!comp.invalid_states?.length) {
      errors.push(`Component ${comp.component_id} missing invalid_states.`);
    }
    if (comp.accessibility_and_input.min_touch_target_px < 44) {
      errors.push(
        `Component ${comp.component_id} violates 44px minimum mobile touch target (${comp.accessibility_and_input.min_touch_target_px}px).`
      );
    }
    if (comp.component_id === 'math_editor' && !comp.evaluation_readability.never_raw_visual_only) {
      errors.push('math_editor must enforce never_raw_visual_only=true.');
    }
  }
  for (const expectedId of ALL_14_COMPONENT_IDS) {
    if (!seen.has(expectedId)) {
      errors.push(`Missing required component contract: ${expectedId}`);
    }
  }
  return { valid: errors.length === 0, errors };
}
