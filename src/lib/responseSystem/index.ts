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
import type { QedResponseContractsCatalog } from './contracts/response-contract.schema.js';

export const QED_SKILL_REGISTRY = skillRegistryJson as unknown as QedSkillRegistry;
export const QED_COMPONENT_REGISTRY = componentRegistryJson as unknown as QedComponentRegistry;
export const QED_RESPONSE_CONTRACTS = responseContractsJson as unknown as QedResponseContractsCatalog;

export * from './contracts/skill-registry.schema.js';
export * from './contracts/component-contract.schema.js';
export * from './contracts/response-contract.schema.js';
export * from './math/mathEquivalence.js';
export * from './renderer/ComponentResolver.js';
export * from './evaluation/EvaluationEngine.js';
export * from './diagnostic/DiagnosticEngine.js';
export * from './validators/contractValidators.js';
