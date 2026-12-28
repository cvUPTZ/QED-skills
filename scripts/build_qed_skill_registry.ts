import fs from 'node:fs';
import path from 'node:path';
import {
  validateSkillRegistry,
  type QedSkillRecord,
  type QedSkillRegistry,
  type SkillDocumentationStatus,
} from '../src/lib/responseSystem/contracts/skill-registry.schema.js';

interface RawDiagnosticRunner {
  schemaVersion: string;
  kbVersion: string;
  examsVersion: string;
  diagnosticMaster: Array<{
    skillId: string;
    cycle: string;
    grade: string;
    stream: string;
    track: string;
    unit: number;
    order: number;
    domainCode: string;
    domainAr: string;
    skillType: string;
    skillNameAr: string;
    descriptionAr: string;
    primaryDiagnosticSource: string;
    examStepCount: number;
    prereqSkillIds: string[];
    dependentSkillIds: string[];
    qaGate: string;
    linkedExamStepIds?: string[];
    onpsReferenceAr?: string;
    phase1InitialDiagnostic?: {
      itemId?: string;
      sourceLabelAr?: string;
    };
  }>;
  realExamDiagnosticBank: Array<{
    stepId: string;
    skillId: string;
    qaGate: string;
  }>;
  misconceptionsBank: Array<{
    misconceptionId: string;
    skillId: string;
  }>;
}

function classifyDocumentationStatus(
  skill: RawDiagnosticRunner['diagnosticMaster'][number],
  linkedStepsCount: number,
  misconceptionCount: number
): SkillDocumentationStatus {
  // Verified: published QA gate backed by at least one real exam step + SymPy verification
  if (
    skill.qaGate === 'published' &&
    skill.primaryDiagnosticSource === 'real_exam_sympy' &&
    (linkedStepsCount > 0 || skill.examStepCount > 0)
  ) {
    return 'verified';
  }
  // Inferred: pedagogical extraction from KB/ONPS curriculum with explicit prerequisite graph & misconception mapping
  if (
    skill.primaryDiagnosticSource === 'kb_probe' &&
    Boolean(skill.onpsReferenceAr?.trim()) &&
    (skill.prereqSkillIds.length > 0 || skill.dependentSkillIds.length > 0) &&
    misconceptionCount > 0
  ) {
    return 'inferred';
  }
  // Pending review: KB draft lacking real exam step or specialist misconception confirmation
  return 'pending_review';
}

function main() {
  const root = process.cwd();
  const srcPath = path.resolve(root, 'server/data/diagnostic_runner.json');
  const outPath = path.resolve(
    root,
    'src/lib/responseSystem/registry/skills/QED-SKILL-REGISTRY.json'
  );

  const raw = JSON.parse(fs.readFileSync(srcPath, 'utf8')) as RawDiagnosticRunner;

  const stepsBySkill = new Map<string, string[]>();
  for (const step of raw.realExamDiagnosticBank) {
    const arr = stepsBySkill.get(step.skillId) ?? [];
    if (!arr.includes(step.stepId)) arr.push(step.stepId);
    stepsBySkill.set(step.skillId, arr);
  }

  const miscBySkill = new Map<string, string[]>();
  for (const m of raw.misconceptionsBank) {
    const arr = miscBySkill.get(m.skillId) ?? [];
    if (!arr.includes(m.misconceptionId)) arr.push(m.misconceptionId);
    miscBySkill.set(m.skillId, arr);
  }

  const byStatus: Record<SkillDocumentationStatus, number> = {
    verified: 0,
    inferred: 0,
    pending_review: 0,
    rejected: 0,
  };
  const tracks = new Set<string>();
  let totalLinkedSteps = 0;

  const skills: QedSkillRecord[] = raw.diagnosticMaster.map((s) => {
    const mergedSteps = Array.from(
      new Set([...(s.linkedExamStepIds ?? []), ...(stepsBySkill.get(s.skillId) ?? [])])
    );
    const miscIds = miscBySkill.get(s.skillId) ?? [];
    const status = classifyDocumentationStatus(s, mergedSteps.length, miscIds.length);
    byStatus[status] += 1;
    tracks.add(s.track);
    totalLinkedSteps += mergedSteps.length;

    const evidenceParts: string[] = [];
    if (mergedSteps.length > 0) {
      evidenceParts.push(`موثّقة عبر ${mergedSteps.length} خطوة امتحان حقيقية`);
    }
    if (s.onpsReferenceAr) {
      evidenceParts.push(`مرجع الكتاب المدرسي: ${s.onpsReferenceAr}`);
    }
    if (miscIds.length > 0) {
      evidenceParts.push(`${miscIds.length} تصور خاطئ موثّق`);
    }
    if (s.phase1InitialDiagnostic?.sourceLabelAr) {
      evidenceParts.push(`مصدر المرحلة الأولى: ${s.phase1InitialDiagnostic.sourceLabelAr}`);
    }

    return {
      skill_id: s.skillId,
      name_ar: s.skillNameAr,
      description_ar: s.descriptionAr,
      cycle: s.cycle,
      grade: s.grade,
      stream: s.stream,
      track: s.track,
      domain_code: s.domainCode,
      domain_ar: s.domainAr,
      unit: s.unit,
      order: s.order,
      skill_type: s.skillType,
      prerequisites: [...s.prereqSkillIds],
      dependents: [...s.dependentSkillIds],
      source_evidence: {
        primary_source: s.primaryDiagnosticSource,
        qa_gate: s.qaGate,
        onps_reference_ar: s.onpsReferenceAr ?? '',
        exam_step_count: mergedSteps.length,
        documented_misconception_ids: miscIds,
        evidence_summary_ar: evidenceParts.join(' · '),
      },
      linked_exam_step_ids: mergedSteps,
      documentation_status: status,
    };
  });

  const registry: QedSkillRegistry = {
    registry_version: '1.0.0',
    generated_from: 'server/data/diagnostic_runner.json',
    source_schema_version: raw.schemaVersion,
    source_kb_version: raw.kbVersion,
    source_exams_version: raw.examsVersion,
    architectural_invariants: [
      'المهارة لا تختار واجهة الإجابة مباشرة؛ السؤال هو الذي يحدد عقد الإجابة (response_contract).',
      'ممنوع إنشاء مهارة جديدة لمجرد اختلاف صياغة السؤال أو مستوى التعقيد.',
      'كل مهارة في السجل مستخرجة مباشرة من diagnostic_runner.json دون تخمين.',
    ],
    status_definitions: {
      verified: 'لها دليل موثق من خطوات امتحانات حقيقية معتمدة (qaGate=published)',
      inferred: 'مستنتجة من التحليل البيداغوجي للمنهاج وشبكة المتطلبات والتصورات الخاطئة',
      pending_review: 'تحتاج مراجعة مختص أو إسناد بند امتحاني حقيقي',
      rejected: 'لم تُعتمد في سجل المهارات',
    },
    stats: {
      total_skills: skills.length,
      by_status: byStatus,
      tracks_count: tracks.size,
      total_linked_exam_steps: totalLinkedSteps,
      total_documented_misconceptions: raw.misconceptionsBank.length,
    },
    skills,
  };

  const check = validateSkillRegistry(registry);
  if (!check.valid) {
    console.error('Skill Registry validation failed:', check.errors);
    process.exit(1);
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(registry, null, 2)}\n`, 'utf8');
  console.log(
    `Generated ${outPath}: ${registry.stats.total_skills} skills (` +
      `verified=${byStatus.verified}, inferred=${byStatus.inferred}, pending_review=${byStatus.pending_review}, rejected=${byStatus.rejected})`
  );
}

main();
