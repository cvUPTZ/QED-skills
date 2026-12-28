/**
 * QED Contract-Driven Response System — Public Barrel Export.
 *
 * 6-Layer Architecture:
 * 1. Skill Registry      (QED-SKILL-REGISTRY.json — 314 real K-12 skills)
 * 2. Component Registry  (QED-COMPONENT-REGISTRY.json — 14 input component contracts)
 * 3. Response Contracts  (QED-RESPONSE-CONTRACTS.json — 12 real pilot questions)
 * 4. Component Resolver  (ComponentResolver.ts + ResponseRenderer.tsx)
 * 5. Evaluation Engine   (EvaluationEngine.ts — equivalence, partial credit, slip detection)
 * 6. Diagnostic Engine   (DiagnosticEngine.ts — concept vs slip, documented misconceptions)
 */

import skillRegistryJson from './registry/skills/QED-SKILL-REGISTRY.json' with { type: 'json' };
import componentRegistryJson from './registry/components/QED-COMPONENT-REGISTRY.json' with { type: 'json' };
import responseContractsJson from './registry/contracts/QED-RESPONSE-CONTRACTS.json' with { type: 'json' };

import type { QedSkillRegistry } from './contracts/skill-registry.schema.js';
import type { QedComponentRegistry } from './contracts/component-contract.schema.js';
import type {
  QedResponseContractsCatalog,
  QuestionResponseContract,
} from './contracts/response-contract.schema.js';

export const QED_SKILL_REGISTRY = skillRegistryJson as unknown as QedSkillRegistry;
export const QED_COMPONENT_REGISTRY = componentRegistryJson as unknown as QedComponentRegistry;
export const QED_RESPONSE_CONTRACTS = responseContractsJson as unknown as QedResponseContractsCatalog;

/**
 * Client-safe subset of a QuestionResponseContract sent to the student browser BEFORE submission.
 * Strips evaluation_rules, diagnostic_rules, model_solution_ar, and choice misconception_ids so
 * zero answer keys or rubrics leak over the network.
 */
export type ClientSafeResponseContract = Pick<
  QuestionResponseContract,
  | 'question_id'
  | 'source_step_id'
  | 'source_track'
  | 'family'
  | 'action_verb_ar'
  | 'title_ar'
  | 'response_contract'
>;

const CONTRACT_BY_STEP_ID = new Map<string, QuestionResponseContract>(
  QED_RESPONSE_CONTRACTS.questions.map((q) => [q.source_step_id, q])
);

export function findResponseContractByStepId(
  stepId: string | null | undefined
): QuestionResponseContract | null {
  if (!stepId) return null;
  return CONTRACT_BY_STEP_ID.get(stepId) ?? null;
}

export function toClientSafeResponseContract(
  q: QuestionResponseContract
): ClientSafeResponseContract {
  return {
    question_id: q.question_id,
    source_step_id: q.source_step_id,
    source_track: q.source_track,
    family: q.family,
    action_verb_ar: q.action_verb_ar,
    title_ar: q.title_ar,
    response_contract: {
      contract_version: q.response_contract.contract_version,
      layout: q.response_contract.layout,
      fields: q.response_contract.fields.map((f) => ({
        ...f,
        response_schema: {
          ...f.response_schema,
          choices: f.response_schema.choices?.map(({ id, label_ar, math_latex }) => ({
            id,
            label_ar,
            math_latex,
          })),
        },
      })),
    },
  };
}

export * from './contracts/skill-registry.schema.js';
export * from './contracts/component-contract.schema.js';
export * from './contracts/response-contract.schema.js';
export * from './math/mathEquivalence.js';
export * from './renderer/ComponentResolver.js';
export * from './evaluation/EvaluationEngine.js';
export * from './diagnostic/DiagnosticEngine.js';
export * from './validators/contractValidators.js';
