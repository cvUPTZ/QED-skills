/**
 * Milestone 1: Skill Registry Schema (QED-SKILL-REGISTRY.json)
 * Source of truth: server/data/diagnostic_runner.json (314 real K-12 skills).
 *
 * Architectural invariant:
 * - Never invent a new skill for a wording variation or difficulty variant.
 * - Skills NEVER choose their answer UI directly; questions declare response contracts.
 */

export type SkillDocumentationStatus =
  | 'verified'
  | 'inferred'
  | 'pending_review'
  | 'rejected';

export interface SkillSourceEvidence {
  primary_source: 'real_exam_sympy' | 'kb_probe' | string;
  qa_gate: string;
  onps_reference_ar: string;
  exam_step_count: number;
  documented_misconception_ids: string[];
  evidence_summary_ar: string;
}

export interface QedSkillRecord {
  skill_id: string;
  name_ar: string;
  description_ar: string;
  cycle: string;
  grade: string;
  stream: string;
  track: string;
  domain_code: string;
  domain_ar: string;
  unit: number;
  order: number;
  skill_type: string;
  prerequisites: string[];
  dependents: string[];
  source_evidence: SkillSourceEvidence;
  linked_exam_step_ids: string[];
  documentation_status: SkillDocumentationStatus;
}

export interface QedSkillRegistry {
  registry_version: string;
  generated_from: string;
  source_schema_version: string;
  source_kb_version: string;
  source_exams_version: string;
  architectural_invariants: string[];
  status_definitions: Record<SkillDocumentationStatus, string>;
  stats: {
    total_skills: number;
    by_status: Record<SkillDocumentationStatus, number>;
    tracks_count: number;
    total_linked_exam_steps: number;
    total_documented_misconceptions: number;
  };
  skills: QedSkillRecord[];
}

export interface SkillRegistryValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

const VALID_STATUSES = new Set<SkillDocumentationStatus>([
  'verified',
  'inferred',
  'pending_review',
  'rejected',
]);

export function validateSkillRegistry(registry: QedSkillRegistry): SkillRegistryValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!registry || !Array.isArray(registry.skills)) {
    return { valid: false, errors: ['Skill registry missing skills array.'], warnings };
  }

  const seenIds = new Set<string>();
  const allIds = new Set<string>(registry.skills.map((s) => s.skill_id));

  for (const skill of registry.skills) {
    if (!skill.skill_id || typeof skill.skill_id !== 'string') {
      errors.push('Encountered skill without valid skill_id.');
      continue;
    }
    if (seenIds.has(skill.skill_id)) {
      errors.push(`Duplicate skill_id in registry: ${skill.skill_id}`);
    }
    seenIds.add(skill.skill_id);

    if (!skill.name_ar?.trim()) {
      errors.push(`Skill ${skill.skill_id} is missing name_ar.`);
    }
    if (!skill.grade?.trim() || !skill.track?.trim()) {
      errors.push(`Skill ${skill.skill_id} is missing grade or track.`);
    }
    if (!skill.domain_code?.trim() || !skill.domain_ar?.trim()) {
      errors.push(`Skill ${skill.skill_id} is missing domain_code or domain_ar.`);
    }
    if (!VALID_STATUSES.has(skill.documentation_status)) {
      errors.push(
        `Skill ${skill.skill_id} has invalid documentation_status: ${String(skill.documentation_status)}`
      );
    }
    if (
      skill.documentation_status === 'verified' &&
      skill.linked_exam_step_ids.length === 0 &&
      skill.source_evidence.exam_step_count === 0
    ) {
      errors.push(
        `Skill ${skill.skill_id} is marked verified without documented exam step evidence.`
      );
    }
    for (const prereqId of skill.prerequisites) {
      if (!allIds.has(prereqId)) {
        errors.push(`Skill ${skill.skill_id} references unknown prerequisite ${prereqId}.`);
      }
      if (prereqId === skill.skill_id) {
        errors.push(`Skill ${skill.skill_id} lists itself as a prerequisite.`);
      }
    }
  }

  if (registry.stats.total_skills !== registry.skills.length) {
    errors.push(
      `Registry stats.total_skills (${registry.stats.total_skills}) does not match skills.length (${registry.skills.length}).`
    );
  }

  return { valid: errors.length === 0, errors, warnings };
}
