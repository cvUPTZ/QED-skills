// ============================================================================
// QED Diagnostic Charter — Priority 4: Automated Authoring & Publication
// Preflight Gate (`server/charterGate.ts`)
//
// Enforces all 5 Design & Authoring Charter Rules on diagnostic skills and
// steps from `server/data/diagnostic_runner.json`:
//   Rule 1: Explicit Skill + Prereq Mapping & Atomic Separation
//   Rule 2: Error-Revealing Context & Justified Traps (0-hint probe)
//   Rule 3: Isolated Clean Media / No Unsolvable Missing Figures
//   Rule 4: Symbolic Verification & Accepted Alternatives (non-leaking probes)
//   Rule 5: Mastery & Retention Spec (independent transfer + delayed retention)
// ============================================================================

import { getCanonical4amFigure } from '../src/lib/textbook4amFigures.js';
import { checkStepPacingAlignment } from './curriculumPacing.js';

export type CharterRuleId =
  | 'RULE_1_SKILL_MAPPING_AND_ATOMICITY'
  | 'RULE_2_ERROR_REVEALING_CONTEXT'
  | 'RULE_3_ISOLATED_CLEAN_MEDIA'
  | 'RULE_4_SYMBOLIC_VERIFICATION'
  | 'RULE_5_MASTERY_AND_RETENTION'
  | 'RULE_6_CURRICULUM_PACING';

export type CharterSeverity = 'BLOCKER' | 'WARNING';

export interface CharterViolation {
  rule: CharterRuleId;
  ruleNumber: 1 | 2 | 3 | 4 | 5 | 6;
  severity: CharterSeverity;
  track: string;
  recordType: 'skill' | 'step';
  recordId: string;
  skillId?: string;
  code: string;
  message: string;
  evidence?: string;
}

export interface TrackCharterSummary {
  skills: number;
  publishedSteps: number;
  blockers: number;
  warnings: number;
}

export interface CharterAuditReport {
  ok: boolean;
  checkedAt: string;
  trackFilter: string | null;
  summaryByTrack: Record<string, TrackCharterSummary>;
  blockers: CharterViolation[];
  warnings: CharterViolation[];
}

export interface CharterAuditOptions {
  track?: string;
}

interface LooseRecord {
  [key: string]: unknown;
}

const EXTERNAL_FIGURE_REF_REGEX =
  /(الشكل\s+المقابل|بالاعتماد\s+على\s+التمثيل\s+البياني|بقراءة\s+بيانية|المنحنى\s+المقابل|الجدول\s+المقابل)/u;

const INTEGRATIVE_EXERCISE_ID_REGEX = /-E05\b/i;

const INTEGRATIVE_SECTION_MARKER_REGEX = /(?:الجزء\s*(?:2|٢|الثاني)|ثالث[ااً])(?:\s|[:：\-–—]|$)/u;

const SYNTHESIS_SKILL_REGEX =
  /(?:وضعية\s+إدماجية|الوضعية\s+الإدماجية|integrative|synthesis)/iu;

const DIRECT_PROBE_LEAK_REGEX =
  /(?:\(?\s*(?:الجواب\s*(?:الصحيح|النهائي)?|الإجابة\s*(?:الصحيحة|النهائية)?|الحل\s*النهائي)\s*[:：]|✓|✔|✅|(?:⇒|=>)\s*[-−+]?\d)/u;

const CHOICE_PROBE_SEPARATOR_REGEX = /(?:^|[\s،:؛])أم(?=$|[\s،:؛؟?])/u;

function asRecord(value: unknown): LooseRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as LooseRecord)
    : null;
}

function asNonEmptyString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeForLeakCheck(text: string): string {
  return String(text || '')
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isPublishedGate(qaGate: unknown): boolean {
  const normalized = asNonEmptyString(qaGate).toLowerCase();
  return normalized === 'published' || normalized === 'approved';
}

function isSynthesisSkill(skill: LooseRecord | null): boolean {
  if (!skill) return false;
  if (skill.isSynthesis === true) return true;
  const skillType = asNonEmptyString(skill.skillType).toLowerCase();
  if (skillType === 'synthesis' || skillType === 'integrative') return true;
  const combinedTitle = [
    asNonEmptyString(skill.titleAr),
    asNonEmptyString(skill.skillNameAr),
    asNonEmptyString(skill.descriptionAr),
  ].join(' ');
  return SYNTHESIS_SKILL_REGEX.test(combinedTitle);
}

function hasCanonicalFigure(step: LooseRecord): boolean {
  if (
    asNonEmptyString(step.canonicalFigureSvg) ||
    asNonEmptyString(step.figureSvg) ||
    asNonEmptyString(step.canonicalFigureId) ||
    asNonEmptyString(step.figureUrl)
  ) {
    return true;
  }
  const canonicalFigureObj = asRecord(step.canonicalFigure);
  if (canonicalFigureObj && (asNonEmptyString(canonicalFigureObj.svg) || asNonEmptyString(canonicalFigureObj.figureId))) {
    return true;
  }
  const exerciseId = asNonEmptyString(step.exerciseId) || null;
  const statementAr = asNonEmptyString(step.statementAr);
  return getCanonical4amFigure(exerciseId, statementAr) !== null;
}

function hasExplicitVerificationFlag(step: LooseRecord): boolean {
  return (
    step.sympyVerified === true ||
    step.symbolicVerified === true ||
    step.mathVerified === true ||
    step.verified === true
  );
}

function detectProbeLeak(
  probePrompt: string,
  probeAnswer: string,
  stepExpectedAnswer?: string
): string | null {
  const rawPrompt = probePrompt.trim();
  if (!rawPrompt) return null;

  const directLeak = rawPrompt.match(DIRECT_PROBE_LEAK_REGEX);
  if (directLeak) {
    return `Direct answer leak marker in probe: "${directLeak[0]}"`;
  }

  const normPrompt = normalizeForLeakCheck(rawPrompt);
  const isChoiceQuestion = CHOICE_PROBE_SEPARATOR_REGEX.test(rawPrompt);

  if (stepExpectedAnswer) {
    const normStepAnswer = normalizeForLeakCheck(stepExpectedAnswer);
    if (normStepAnswer.length >= 4 && !isChoiceQuestion && normPrompt.includes(normStepAnswer)) {
      return `Probe prompt leaks step expectedAnswerAr: "${stepExpectedAnswer.slice(0, 60)}"`;
    }
  }

  if (probeAnswer) {
    const normProbeAnswer = normalizeForLeakCheck(probeAnswer);
    if (normProbeAnswer.length >= 3 && !isChoiceQuestion && normPrompt.includes(normProbeAnswer)) {
      return `Probe prompt leaks exact final probe answer: "${probeAnswer.slice(0, 60)}"`;
    }
  }

  return null;
}

function ensureTrackSummary(
  summaryByTrack: Record<string, TrackCharterSummary>,
  track: string
): TrackCharterSummary {
  if (!summaryByTrack[track]) {
    summaryByTrack[track] = {
      skills: 0,
      publishedSteps: 0,
      blockers: 0,
      warnings: 0,
    };
  }
  return summaryByTrack[track];
}

export function auditDiagnosticCharter(
  dataset: unknown,
  options?: CharterAuditOptions
): CharterAuditReport {
  const checkedAt = new Date().toISOString();
  const trackFilter = options?.track ? options.track.trim() : null;
  const root = asRecord(dataset);

  const summaryByTrack: Record<string, TrackCharterSummary> = {};
  const blockers: CharterViolation[] = [];
  const warnings: CharterViolation[] = [];

  const pushViolation = (v: CharterViolation) => {
    const bucket = ensureTrackSummary(summaryByTrack, v.track);
    if (v.severity === 'BLOCKER') {
      blockers.push(v);
      bucket.blockers += 1;
    } else {
      warnings.push(v);
      bucket.warnings += 1;
    }
  };

  if (!root) {
    pushViolation({
      rule: 'RULE_1_SKILL_MAPPING_AND_ATOMICITY',
      ruleNumber: 1,
      severity: 'BLOCKER',
      track: trackFilter || 'UNKNOWN',
      recordType: 'skill',
      recordId: 'DATASET_ROOT',
      code: 'R1_INVALID_DATASET',
      message: 'Dataset payload is not a valid JSON object.',
    });
    return {
      ok: false,
      checkedAt,
      trackFilter,
      summaryByTrack,
      blockers,
      warnings,
    };
  }

  const rawSkills = Array.isArray(root.diagnosticMaster)
    ? root.diagnosticMaster
    : Array.isArray(root.skills)
      ? root.skills
      : [];

  const rawSteps = Array.isArray(root.realExamDiagnosticBank)
    ? root.realExamDiagnosticBank
    : Array.isArray(root.steps)
      ? root.steps
      : [];

  const rawMisconceptions = Array.isArray(root.misconceptionsBank)
    ? root.misconceptionsBank
    : [];

  // Index misconceptions by skillId and misconceptionId for Rule 2 resolution
  const misconceptionBySkillId = new Map<string, LooseRecord>();
  const misconceptionById = new Map<string, LooseRecord>();
  for (const item of rawMisconceptions) {
    const rec = asRecord(item);
    if (!rec) continue;
    const mcId = asNonEmptyString(rec.misconceptionId);
    const skId = asNonEmptyString(rec.skillId);
    if (mcId) misconceptionById.set(mcId, rec);
    if (skId && !misconceptionBySkillId.has(skId)) misconceptionBySkillId.set(skId, rec);
  }

  // Index all skills by skillId (even outside track filter for cross-track FK resolution)
  const allSkillsById = new Map<string, LooseRecord>();
  for (const item of rawSkills) {
    const rec = asRecord(item);
    if (!rec) continue;
    const skillId = asNonEmptyString(rec.skillId);
    if (skillId) allSkillsById.set(skillId, rec);
  }

  const matchesTrack = (track: string): boolean => {
    if (!trackFilter) return true;
    return track.toLowerCase() === trackFilter.toLowerCase();
  };

  // --------------------------------------------------------------------------
  // Audit Skills (Rules 1, 2, 4[probe leak], 5)
  // --------------------------------------------------------------------------
  for (let i = 0; i < rawSkills.length; i += 1) {
    const skill = asRecord(rawSkills[i]);
    if (!skill) continue;

    const track = asNonEmptyString(skill.track) || 'UNKNOWN';
    if (!matchesTrack(track)) continue;

    const skillId = asNonEmptyString(skill.skillId);
    const recordId = skillId || `skill[${i}]`;
    const bucket = ensureTrackSummary(summaryByTrack, track);
    bucket.skills += 1;

    const phase1 = asRecord(skill.phase1InitialDiagnostic);
    const phase2 = asRecord(skill.phase2DiscriminatingProbe);
    const phase3 = asRecord(skill.phase3RemediationAndTransfer);

    // --- Rule 1: Explicit Skill + Prereq Mapping ---
    const titleAr =
      asNonEmptyString(skill.titleAr) ||
      asNonEmptyString(skill.skillNameAr) ||
      asNonEmptyString(phase1?.titleAr);

    if (!skillId || track === 'UNKNOWN' || !titleAr) {
      const missingFields: string[] = [];
      if (!skillId) missingFields.push('skillId');
      if (track === 'UNKNOWN') missingFields.push('track');
      if (!titleAr) missingFields.push('titleAr/skillNameAr');
      pushViolation({
        rule: 'RULE_1_SKILL_MAPPING_AND_ATOMICITY',
        ruleNumber: 1,
        severity: 'BLOCKER',
        track,
        recordType: 'skill',
        recordId,
        skillId: skillId || undefined,
        code: 'R1_MISSING_SKILL_METADATA',
        message: `Skill is missing required identity/mapping fields: ${missingFields.join(', ')}.`,
      });
    }

    if (!Array.isArray(skill.prereqSkillIds)) {
      pushViolation({
        rule: 'RULE_1_SKILL_MAPPING_AND_ATOMICITY',
        ruleNumber: 1,
        severity: 'WARNING',
        track,
        recordType: 'skill',
        recordId,
        skillId: skillId || undefined,
        code: 'R1_MISSING_PREREQ_MAPPING',
        message: 'Skill does not declare an explicit prereqSkillIds array.',
      });
    }

    // --- Rule 2: Error-Revealing Context & Justified Traps ---
    const linkedMcId =
      asNonEmptyString(skill.misconceptionId) || asNonEmptyString(phase2?.misconceptionId);
    const linkedMc =
      (linkedMcId ? misconceptionById.get(linkedMcId) : undefined) ||
      (skillId ? misconceptionBySkillId.get(skillId) : undefined);

    const commonTrapAr =
      asNonEmptyString(skill.commonTrapAr) ||
      asNonEmptyString(skill.misconceptionAnalysisAr) ||
      asNonEmptyString(phase2?.commonTrapAr) ||
      asNonEmptyString(linkedMc?.analysisAndCounterexampleAr);

    if (!commonTrapAr) {
      pushViolation({
        rule: 'RULE_2_ERROR_REVEALING_CONTEXT',
        ruleNumber: 2,
        severity: 'BLOCKER',
        track,
        recordType: 'skill',
        recordId,
        skillId: skillId || undefined,
        code: 'R2_MISSING_COMMON_TRAP',
        message: 'Skill is missing commonTrapAr / misconceptionAnalysisAr.',
      });
    }

    const probeObj = asRecord(skill.probe) || phase2 || asRecord(skill.discriminatingProbe);
    const probePrompt =
      asNonEmptyString(skill.probe) ||
      asNonEmptyString(probeObj?.promptAr) ||
      asNonEmptyString(linkedMc?.discriminatingProbeAr);

    if (!probePrompt) {
      pushViolation({
        rule: 'RULE_2_ERROR_REVEALING_CONTEXT',
        ruleNumber: 2,
        severity: 'BLOCKER',
        track,
        recordType: 'skill',
        recordId,
        skillId: skillId || undefined,
        code: 'R2_MISSING_DISCRIMINATING_PROBE',
        message: 'Skill is missing a discriminating probe (0 hints).',
      });
    } else if (
      probeObj &&
      typeof probeObj.hintsAllowed === 'number' &&
      probeObj.hintsAllowed !== 0
    ) {
      pushViolation({
        rule: 'RULE_2_ERROR_REVEALING_CONTEXT',
        ruleNumber: 2,
        severity: 'BLOCKER',
        track,
        recordType: 'skill',
        recordId,
        skillId: skillId || undefined,
        code: 'R2_PROBE_HINTS_NONZERO',
        message: `Discriminating probe must enforce 0 hints (found hintsAllowed=${probeObj.hintsAllowed}).`,
      });
    }

    // Check skill-level probe for answer leaks (Rule 4)
    if (probePrompt) {
      const probeAns =
        asNonEmptyString(probeObj?.expectedAnswerAr) || asNonEmptyString(probeObj?.answerAr);
      const phase1Ans = asNonEmptyString(phase1?.expectedAnswerAr);
      const leak = detectProbeLeak(probePrompt, probeAns, phase1Ans);
      if (leak) {
        pushViolation({
          rule: 'RULE_4_SYMBOLIC_VERIFICATION',
          ruleNumber: 4,
          severity: 'BLOCKER',
          track,
          recordType: 'skill',
          recordId,
          skillId: skillId || undefined,
          code: 'R4_PROBE_ANSWER_LEAK',
          message: leak,
          evidence: probePrompt.slice(0, 120),
        });
      }
    }

    // --- Rule 5: Mastery & Retention Spec ---
    const transferObj = asRecord(phase3?.independentTransferTask);
    const transferPrompt =
      asNonEmptyString(skill.transferVariantAr) ||
      asNonEmptyString(transferObj?.promptAr) ||
      asNonEmptyString(phase3?.transferVariantAr);

    if (!transferPrompt) {
      pushViolation({
        rule: 'RULE_5_MASTERY_AND_RETENTION',
        ruleNumber: 5,
        severity: 'BLOCKER',
        track,
        recordType: 'skill',
        recordId,
        skillId: skillId || undefined,
        code: 'R5_MISSING_TRANSFER_TASK',
        message:
          'Skill is missing an independent transfer task (transferVariantAr / phase3RemediationAndTransfer.independentTransferTask).',
      });
    } else if (
      transferObj &&
      typeof transferObj.hintsAllowed === 'number' &&
      transferObj.hintsAllowed !== 0
    ) {
      pushViolation({
        rule: 'RULE_5_MASTERY_AND_RETENTION',
        ruleNumber: 5,
        severity: 'BLOCKER',
        track,
        recordType: 'skill',
        recordId,
        skillId: skillId || undefined,
        code: 'R5_TRANSFER_HINTS_NONZERO',
        message: `Independent transfer task must enforce 0 hints (found hintsAllowed=${transferObj.hintsAllowed}).`,
      });
    }

    const retentionObj =
      asRecord(phase3?.delayedRetentionCheck) || asRecord(skill.delayedRetentionCheck);
    const retentionPrompt =
      asNonEmptyString(skill.delayedRetentionCheck) ||
      asNonEmptyString(retentionObj?.promptAr);

    if (!retentionPrompt) {
      pushViolation({
        rule: 'RULE_5_MASTERY_AND_RETENTION',
        ruleNumber: 5,
        severity: 'BLOCKER',
        track,
        recordType: 'skill',
        recordId,
        skillId: skillId || undefined,
        code: 'R5_MISSING_DELAYED_RETENTION',
        message:
          'Skill is missing a delayed retention check specification (delayedRetentionCheck).',
      });
    }
  }

  // --------------------------------------------------------------------------
  // Audit Published Steps (Rules 1, 2, 3, 4)
  // --------------------------------------------------------------------------
  for (let i = 0; i < rawSteps.length; i += 1) {
    const step = asRecord(rawSteps[i]);
    if (!step) continue;

    const track = asNonEmptyString(step.track) || 'UNKNOWN';
    if (!matchesTrack(track)) continue;

    // Charter publication gate applies to published steps
    if (!isPublishedGate(step.qaGate)) continue;

    const stepId = asNonEmptyString(step.stepId) || `step[${i}]`;
    const skillId = asNonEmptyString(step.skillId);
    const exerciseId = asNonEmptyString(step.exerciseId);
    const statementAr = asNonEmptyString(step.statementAr);

    const bucket = ensureTrackSummary(summaryByTrack, track);
    bucket.publishedSteps += 1;

    const ownerSkill = skillId ? allSkillsById.get(skillId) ?? null : null;

    // --- Rule 1: Skill mapping & Atomic Separation ---
    if (!skillId || (allSkillsById.size > 0 && !ownerSkill)) {
      pushViolation({
        rule: 'RULE_1_SKILL_MAPPING_AND_ATOMICITY',
        ruleNumber: 1,
        severity: 'BLOCKER',
        track,
        recordType: 'step',
        recordId: stepId,
        skillId: skillId || undefined,
        code: 'R1_UNMAPPED_STEP_SKILL',
        message: `Published step references missing/unknown skillId "${skillId || '(empty)'}".`,
      });
    }

    if (!isSynthesisSkill(ownerSkill)) {
      const reasons: string[] = [];
      if (INTEGRATIVE_EXERCISE_ID_REGEX.test(exerciseId) || INTEGRATIVE_EXERCISE_ID_REGEX.test(stepId)) {
        reasons.push(`integrative exercise ID (${exerciseId || stepId})`);
      }
      const sectionMatch = statementAr.match(INTEGRATIVE_SECTION_MARKER_REGEX);
      if (sectionMatch) {
        reasons.push(`multi-part integrative marker ("${sectionMatch[0].trim()}")`);
      }
      if (typeof step.points === 'number' && step.points >= 8) {
        reasons.push(`8+ point integrative weight (points=${step.points})`);
      }

      if (reasons.length > 0) {
        pushViolation({
          rule: 'RULE_1_SKILL_MAPPING_AND_ATOMICITY',
          ruleNumber: 1,
          severity: 'BLOCKER',
          track,
          recordType: 'step',
          recordId: stepId,
          skillId: skillId || undefined,
          code: 'R1_NON_SYNTHESIS_INTEGRATIVE_STEP',
          message: `Non-synthesis published step is coupled to an 8-point multi-skill integrative situation: ${reasons.join('; ')}.`,
          evidence: statementAr.slice(0, 120),
        });
      }
    }

    // --- Rule 2: Step-level trap & probe completeness (warnings) ---
    if (!asNonEmptyString(step.commonTrapAr)) {
      pushViolation({
        rule: 'RULE_2_ERROR_REVEALING_CONTEXT',
        ruleNumber: 2,
        severity: 'WARNING',
        track,
        recordType: 'step',
        recordId: stepId,
        skillId: skillId || undefined,
        code: 'R2_STEP_MISSING_COMMON_TRAP',
        message: 'Published step is missing step-level commonTrapAr.',
      });
    }

    const stepProbeObj = asRecord(step.discriminatingProbe);
    const stepProbePrompt = asNonEmptyString(stepProbeObj?.promptAr);
    const stepProbeAnswer =
      asNonEmptyString(stepProbeObj?.answerAr) || asNonEmptyString(stepProbeObj?.expectedAnswerAr);

    if (!stepProbePrompt) {
      pushViolation({
        rule: 'RULE_2_ERROR_REVEALING_CONTEXT',
        ruleNumber: 2,
        severity: 'WARNING',
        track,
        recordType: 'step',
        recordId: stepId,
        skillId: skillId || undefined,
        code: 'R2_STEP_MISSING_PROBE',
        message: 'Published step is missing a step-level discriminatingProbe.',
      });
    }

    // --- Rule 3: Isolated Clean Media / No Unsolvable Missing Figures ---
    const figureMatch = statementAr.match(EXTERNAL_FIGURE_REF_REGEX);
    if (figureMatch && !hasCanonicalFigure(step)) {
      pushViolation({
        rule: 'RULE_3_ISOLATED_CLEAN_MEDIA',
        ruleNumber: 3,
        severity: 'BLOCKER',
        track,
        recordType: 'step',
        recordId: stepId,
        skillId: skillId || undefined,
        code: 'R3_MISSING_CANONICAL_FIGURE',
        message: `Published step references an external figure/graph ("${figureMatch[1]}") without an attached canonical figure.`,
        evidence: statementAr.slice(0, 140),
      });
    }

    // --- Rule 4: Symbolic Verification & Accepted Alternatives ---
    const expectedAnswerAr = asNonEmptyString(step.expectedAnswerAr);
    if (!expectedAnswerAr) {
      pushViolation({
        rule: 'RULE_4_SYMBOLIC_VERIFICATION',
        ruleNumber: 4,
        severity: 'BLOCKER',
        track,
        recordType: 'step',
        recordId: stepId,
        skillId: skillId || undefined,
        code: 'R4_MISSING_EXPECTED_ANSWER',
        message: 'Published step is missing expectedAnswerAr.',
      });
    }

    if (!hasExplicitVerificationFlag(step)) {
      pushViolation({
        rule: 'RULE_4_SYMBOLIC_VERIFICATION',
        ruleNumber: 4,
        severity: 'BLOCKER',
        track,
        recordType: 'step',
        recordId: stepId,
        skillId: skillId || undefined,
        code: 'R4_UNVERIFIED_STEP',
        message: 'Published step lacks symbolic verification (sympyVerified !== true).',
      });
    }

    if (stepProbePrompt) {
      const leak = detectProbeLeak(stepProbePrompt, stepProbeAnswer, expectedAnswerAr);
      if (leak) {
        pushViolation({
          rule: 'RULE_4_SYMBOLIC_VERIFICATION',
          ruleNumber: 4,
          severity: 'BLOCKER',
          track,
          recordType: 'step',
          recordId: stepId,
          skillId: skillId || undefined,
          code: 'R4_PROBE_ANSWER_LEAK',
          message: leak,
          evidence: stepProbePrompt.slice(0, 120),
        });
      }
    }

    if (!asNonEmptyString(step.acceptedAlternativesAr)) {
      pushViolation({
        rule: 'RULE_4_SYMBOLIC_VERIFICATION',
        ruleNumber: 4,
        severity: 'WARNING',
        track,
        recordType: 'step',
        recordId: stepId,
        skillId: skillId || undefined,
        code: 'R4_MISSING_ACCEPTED_ALTERNATIVES',
        message: 'Published step is missing acceptedAlternativesAr.',
      });
    }

    // --- Rule 6: Official Annual Curriculum Pacing Alignment (PACING_MISMATCH) ---
    const stepUnit = typeof step.unit === 'number' ? step.unit : Number(step.unit);
    const stepTerm = asNonEmptyString(step.term);
    if (stepTerm && Number.isFinite(stepUnit)) {
      const pacing = checkStepPacingAlignment({
        track,
        unit: stepUnit,
        term: stepTerm,
        statementAr,
      });
      if (!pacing.ok) {
        pushViolation({
          rule: 'RULE_6_CURRICULUM_PACING',
          ruleNumber: 6,
          severity: 'BLOCKER',
          track,
          recordType: 'step',
          recordId: stepId,
          skillId: skillId || undefined,
          code: 'PACING_MISMATCH',
          message: pacing.reasonAr || 'Published step violates official Algerian trimester progression.',
          evidence: pacing.evidence,
        });
      }
    }
  }

  return {
    ok: blockers.length === 0,
    checkedAt,
    trackFilter,
    summaryByTrack,
    blockers,
    warnings,
  };
}
