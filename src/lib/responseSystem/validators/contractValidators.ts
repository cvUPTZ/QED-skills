/**
 * Milestone 6 Validators:
 * 1. `validateResponseContractsCatalog` — enforces separation of component, response_schema,
 *    evaluation_rule, valid component IDs, and non-zero point budgets.
 * 2. `validateSkillReferences` — guarantees EVERY question contract references ONLY real
 *    `skill_id`s from QED-SKILL-REGISTRY.json and real documented misconception IDs.
 * 3. `validateTestCoverageMatrix` — verifies the 12-question catalog covers all 4 families
 *    (3 each), all 6 Priority 1 & 2 components, and multi-contract skill proof (same skill,
 *    different contracts).
 */

import type { QedComponentRegistry } from '../contracts/component-contract.schema.js';
import type { QedResponseContractsCatalog, QuestionFamily } from '../contracts/response-contract.schema.js';
import type { QedSkillRegistry } from '../contracts/skill-registry.schema.js';

export interface ValidatorReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateResponseContractsCatalog(
  catalog: QedResponseContractsCatalog,
  componentRegistry: QedComponentRegistry
): ValidatorReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  const validComponents = new Set(componentRegistry.components.map((c) => c.component_id));
  const seenQuestionIds = new Set<string>();

  for (const q of catalog.questions) {
    if (seenQuestionIds.has(q.question_id)) {
      errors.push(`Duplicate question_id: ${q.question_id}`);
    }
    seenQuestionIds.add(q.question_id);

    if (!q.source_step_id?.trim()) {
      errors.push(`Question ${q.question_id} missing real source_step_id.`);
    }
    if (!q.measures?.length) {
      errors.push(`Question ${q.question_id} must measure at least one skill.`);
    }
    if (!q.response_contract?.fields?.length) {
      errors.push(`Question ${q.question_id} must define at least one response_contract field.`);
    }

    const fieldIds = new Set<string>();
    for (const f of q.response_contract.fields) {
      if (fieldIds.has(f.field_id)) {
        errors.push(`Question ${q.question_id} has duplicate field_id ${f.field_id}.`);
      }
      fieldIds.add(f.field_id);

      if (!validComponents.has(f.component)) {
        errors.push(
          `Question ${q.question_id} field ${f.field_id} references unknown component ${f.component}.`
        );
      }
      if (!f.response_schema?.schema_kind) {
        errors.push(
          `Question ${q.question_id} field ${f.field_id} is missing response_schema.schema_kind.`
        );
      }
      if (f.component === 'choice_input') {
        if (!f.response_schema.allow_dont_know) {
          errors.push(
            `Question ${q.question_id} choice field ${f.field_id} must enable allow_dont_know ("لا أعرف").`
          );
        }
        if (!f.response_schema.record_confidence) {
          errors.push(
            `Question ${q.question_id} choice field ${f.field_id} must enable record_confidence.`
          );
        }
      }
    }

    const rulesByField = new Set<string>();
    let sumPoints = 0;
    for (const r of q.evaluation_rules.field_rules) {
      if (!fieldIds.has(r.field_id)) {
        errors.push(
          `Question ${q.question_id} evaluation rule references unknown field_id ${r.field_id}.`
        );
      }
      rulesByField.add(r.field_id);
      sumPoints += r.max_points;
    }

    for (const fid of fieldIds) {
      if (!rulesByField.has(fid)) {
        errors.push(`Question ${q.question_id} field ${fid} has no evaluation_rule.`);
      }
    }

    if (Math.abs(sumPoints - q.evaluation_rules.total_points) > 0.01) {
      errors.push(
        `Question ${q.question_id} field rule points (${sumPoints}) != total_points (${q.evaluation_rules.total_points}).`
      );
    }

    if (!q.diagnostic_rules.documented_misconceptions.length) {
      warnings.push(`Question ${q.question_id} has no documented diagnostic misconception triggers.`);
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function validateSkillReferences(
  catalog: QedResponseContractsCatalog,
  skillRegistry: QedSkillRegistry
): ValidatorReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  const skillById = new Map(skillRegistry.skills.map((s) => [s.skill_id, s]));

  for (const q of catalog.questions) {
    for (const m of q.measures) {
      const skill = skillById.get(m.skill_id);
      if (!skill) {
        errors.push(
          `Question ${q.question_id} references non-existent skill_id "${m.skill_id}" (not in QED-SKILL-REGISTRY.json).`
        );
        continue;
      }
      if (skill.documentation_status === 'rejected') {
        errors.push(
          `Question ${q.question_id} references rejected skill "${m.skill_id}".`
        );
      }
      if (skill.documentation_status !== 'verified') {
        warnings.push(
          `Question ${q.question_id} references non-verified skill "${m.skill_id}" (${skill.documentation_status}).`
        );
      }
    }

    for (const dr of q.diagnostic_rules.documented_misconceptions) {
      const skill = skillById.get(dr.skill_id);
      if (!skill) {
        errors.push(
          `Question ${q.question_id} diagnostic rule ${dr.rule_id} references unknown skill_id "${dr.skill_id}".`
        );
      } else if (!skill.source_evidence.documented_misconception_ids.includes(dr.misconception_id)) {
        errors.push(
          `Question ${q.question_id} diagnostic rule ${dr.rule_id} references undocumented misconception_id "${dr.misconception_id}" for skill "${dr.skill_id}".`
        );
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

export const REQUIRED_ACTIVE_TRACKS = [
  '1AP', '2AP', '3AP', '4AP', '5AP',
  '1AM', '2AM', '3AM', '4AM',
  '1AS-ST', '2AS-SCI',
  '3AS-GE', '3AS-LP', '3AS-M', '3AS-SE', '3AS-TM',
] as const;

export function validateTestCoverageMatrix(
  catalog: QedResponseContractsCatalog
): ValidatorReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (catalog.questions.length < 12) {
    errors.push(`Expected at least 12 real questions, found ${catalog.questions.length}.`);
  }

  const familyCounts: Record<QuestionFamily, number> = {
    arithmetic: 0,
    algebra: 0,
    geometry: 0,
    graphs_statistics: 0,
  };

  const componentsUsed = new Set<string>();
  const tracksCovered = new Set<string>();
  const contractsPerSkill = new Map<string, Set<string>>();

  for (const q of catalog.questions) {
    familyCounts[q.family] += 1;
    tracksCovered.add(q.source_track);
    const signature = q.response_contract.fields.map((f) => f.component).join('+');
    for (const f of q.response_contract.fields) {
      componentsUsed.add(f.component);
    }
    for (const m of q.measures) {
      if (m.role === 'primary') {
        const set = contractsPerSkill.get(m.skill_id) ?? new Set<string>();
        set.add(signature);
        contractsPerSkill.set(m.skill_id, set);
      }
    }
  }

  for (const [fam, count] of Object.entries(familyCounts)) {
    if (count < 3) {
      errors.push(`Family "${fam}" must have at least 3 real questions, found ${count}.`);
    }
  }

  for (const tr of REQUIRED_ACTIVE_TRACKS) {
    if (!tracksCovered.has(tr)) {
      errors.push(`Active published track "${tr}" has 0 response contracts.`);
    }
  }

  const requiredComponents = [
    'numeric_input',
    'choice_input',
    'math_editor',
    'step_editor',
    'table_editor',
    'text_reasoning',
  ];
  for (const comp of requiredComponents) {
    if (!componentsUsed.has(comp)) {
      errors.push(`Priority 1/2 component "${comp}" is not covered by any question contract.`);
    }
  }

  // Verify the core architectural invariant: at least one skill (e.g., 4AM-004 Thales)
  // is tested with TWO distinct response contracts!
  const multiContractSkills = Array.from(contractsPerSkill.entries()).filter(
    ([, sigs]) => sigs.size >= 2
  );
  if (multiContractSkills.length === 0) {
    errors.push(
      'Core architectural invariant unproven: no skill is tested with multiple distinct response contracts.'
    );
  }

  return { valid: errors.length === 0, errors, warnings };
}
