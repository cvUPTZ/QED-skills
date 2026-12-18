// ============================================================================
// QED Decortiqueur <-> Skill Universe Live Map Bridge
// 1. Maps every step across the 65 decomposed 4AM exercises to real curriculum
//    skill IDs (4AM-* / 3AM-* / 2AM-*) + prerequisite skill IDs.
// 2. Persists live step judgments in localStorage ('qed_step_evidence_v1')
//    and broadcasts changes via BroadcastChannel('qed-sync').
// 3. Aggregates per-skill measured status for radial map halos and computes
//    Exercise-Trace Mode arcs, prerequisite paths, and step badges.
// ============================================================================

import {
  DecortiqueurExercise,
  DecortiqueurStep,
  ProbeVerdict,
  StepRawStatus,
  loadMergedLibrary,
} from './decortiqueur';

export const STEP_EVIDENCE_STORAGE_KEY = 'qed_step_evidence_v1';
export const QED_SYNC_CHANNEL = 'qed-sync';

export interface StoredExerciseEvidence {
  st: Record<string, StepRawStatus>;
  verdict: Record<string, ProbeVerdict>;
  updatedAt?: number;
}

export interface StepSkillLink {
  step: DecortiqueurStep;
  skillId: string;
  prereqSkillId: string | null;
  prereqSkillIds: string[];
}

export interface LinkedExerciseSummary {
  exercise: DecortiqueurExercise;
  exerciseIndex: number;
  steps: StepSkillLink[];
  touchedSkillIds: string[];
}

export interface SkillEvidenceCounts {
  mastered: number;
  assisted: number;
  failed: number;
  gap: number;
}

export interface ExerciseTraceArc {
  fromSkillId: string;
  toSkillId: string;
  kind: 'prereq' | 'dep';
  isGap: boolean;
}

export interface ExerciseTraceOverlay {
  exerciseId: string;
  exerciseTitle: string;
  exerciseIndex: number;
  litSkillIds: Set<string>;
  prereqSkillIds: Set<string>;
  stepBadgesBySkill: Map<
    string,
    Array<{ stepId: string; num: string; status: StepRawStatus }>
  >;
  arcs: ExerciseTraceArc[];
  steps: Array<{
    stepId: string;
    num: string;
    title: string;
    skillId: string;
    prereqSkillId: string | null;
    status: StepRawStatus;
  }>;
  focusSkillId: string;
}

const VALID_SKILL_ID_RE = /^[1-5]AP-|^[1-4]AM-|^[1-3]AS-/;

/** Deterministic Arabic pedagogical mapper: honors verified K-12 skillId/prereqSkillIds first, then falls back to text inference */
export function inferStepSkillMapping(
  step: DecortiqueurStep,
  exercise: DecortiqueurExercise
): { skillId: string; prereqSkillId: string | null; prereqSkillIds: string[] } {
  if (step.skillId && VALID_SKILL_ID_RE.test(step.skillId)) {
    const rawPrereqs = [
      ...(step.prereqSkillIds ?? []),
      ...(step.prereqSkillId ? [step.prereqSkillId] : []),
    ].filter((sid) => VALID_SKILL_ID_RE.test(sid) && sid !== step.skillId);
    const uniquePrereqs = Array.from(new Set(rawPrereqs));
    return {
      skillId: step.skillId,
      prereqSkillId: uniquePrereqs[0] ?? null,
      prereqSkillIds: uniquePrereqs,
    };
  }

  const txt = `${step.title} ${step.result} ${step.clue} ${step.prereq} ${exercise.chapter}`.toLowerCase();

  // 1. Primary skill inference (ordered from most specific to broadest)
  let skillId = '4AM-017';
  let prereqSkillId: string | null = null;

  if (/pgcd|قاسم مشترك|أوليان|إقليدس|اختزال كسر|توزيع|تشكيلات|مربعات/.test(txt)) {
    skillId = '4AM-001';
    prereqSkillId = /قسمة|قواسم/.test(step.prereq) ? '1AM-005' : '3AM-002';
  } else if (/x²\s*=|معادلة.*مربع|حلول المعادلة.*x²|ناطق|غير ناطق/.test(txt)) {
    skillId = '4AM-002';
    prereqSkillId = '3AM-012';
  } else if (/تنطيق|جذر|√|a√b/.test(txt)) {
    skillId = '4AM-003';
    prereqSkillId = /قوى|مربع/.test(step.prereq) ? '3AM-006' : '3AM-003';
  } else if (/طالس|عكس طالس|توازي|نسب.*متساوي/.test(txt)) {
    skillId = '4AM-004';
    prereqSkillId = /تناسب|رابع متناسب|منتصفين/.test(step.prereq) ? '3AM-005' : '3AM-004';
  } else if (/sin|cos|tan|مثلثي|زاوية.*قائم|مقابل|مجاور/.test(txt)) {
    skillId = '4AM-005';
    prereqSkillId = '3AM-010';
  } else if (/فيثاغورس|وتر|مثلث قائم|الدائرة المحيطة|قطر الدائرة/.test(txt)) {
    skillId = '3AM-009';
    prereqSkillId = '3AM-008';
  } else if (/متطابقة|نشر|تحليل|عامل مشترك|حساب حرفي/.test(txt)) {
    skillId = '4AM-006';
    prereqSkillId = '3AM-011';
  } else if (/جداء معدوم|متراجح/.test(txt)) {
    skillId = '4AM-007';
    prereqSkillId = '3AM-012';
  } else if (/شال|شعاع|انسحاب/.test(txt)) {
    skillId = /مركبت|معلم|منتصف|مسافة/.test(txt) ? '4AM-009' : '4AM-008';
    prereqSkillId = '3AM-013';
  } else if (/جملة معادلت/.test(txt)) {
    skillId = '4AM-010';
    prereqSkillId = '3AM-012';
  } else if (/دالة تآلفية|تقاطع المستقيم|صيغت/.test(txt)) {
    skillId = '4AM-012';
    prereqSkillId = '4AM-011';
  } else if (/دالة خطية|نسبة مئوية/.test(txt)) {
    skillId = '4AM-011';
    prereqSkillId = '3AM-015';
  } else if (/دوران|محيطية|مركزية|مضلع منتظم/.test(txt)) {
    skillId = '4AM-013';
    prereqSkillId = '2AM-008';
  } else if (/كرة|جلّة|مقطع مستو|تكبير|تصغير/.test(txt)) {
    skillId = '4AM-014';
    prereqSkillId = '3AM-014';
  } else if (/كتابة علمية|قوى 10|أسس|رتبة مقدار/.test(txt)) {
    skillId = '3AM-007';
    prereqSkillId = '3AM-006';
  } else if (/كسر|أولوية|عمليات على الكسور|ناطقة/.test(txt)) {
    skillId = '3AM-003';
    prereqSkillId = '3AM-002';
  } else if (/وسيط|مدى|تكرار مجمع|إحصاء/.test(txt)) {
    skillId = '4AM-016';
    prereqSkillId = '4AM-015';
  }

  return {
    skillId,
    prereqSkillId,
    prereqSkillIds: prereqSkillId ? [prereqSkillId] : [],
  };
}

let cachedIndex: {
  byExId: Map<string, LinkedExerciseSummary>;
  bySkillId: Map<string, LinkedExerciseSummary[]>;
  coveredSkillIds: Set<string>;
} | null = null;

export function invalidateDecortiqueurBridgeCache(): void {
  cachedIndex = null;
}

if (typeof window !== 'undefined') {
  window.addEventListener('qed-library-changed', () => {
    cachedIndex = null;
  });
}

export function getDecortiqueurBridgeIndex() {
  if (cachedIndex) return cachedIndex;

  const byExId = new Map<string, LinkedExerciseSummary>();
  const bySkillId = new Map<string, LinkedExerciseSummary[]>();
  const coveredSkillIds = new Set<string>();
  const allExercises = loadMergedLibrary().exercises;

  allExercises.forEach((exercise, exerciseIndex) => {
    const steps: StepSkillLink[] = exercise.steps.map((step) => {
      const { skillId, prereqSkillId, prereqSkillIds } = inferStepSkillMapping(step, exercise);
      return { step, skillId, prereqSkillId, prereqSkillIds };
    });

    const touchedSet = new Set<string>();
    steps.forEach((st) => {
      touchedSet.add(st.skillId);
      coveredSkillIds.add(st.skillId);
      st.prereqSkillIds.forEach((pid) => coveredSkillIds.add(pid));
    });

    const summary: LinkedExerciseSummary = {
      exercise,
      exerciseIndex,
      steps,
      touchedSkillIds: [...touchedSet],
    };

    byExId.set(exercise.id, summary);
    for (const sid of touchedSet) {
      const list = bySkillId.get(sid) ?? [];
      list.push(summary);
      bySkillId.set(sid, list);
    }
  });

  cachedIndex = { byExId, bySkillId, coveredSkillIds };
  return cachedIndex;
}

export function readStepEvidence(): Record<string, StoredExerciseEvidence> {
  try {
    const raw = localStorage.getItem(STEP_EVIDENCE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeExerciseStepEvidence(
  exerciseId: string,
  st: Record<string, StepRawStatus>,
  verdict: Record<string, ProbeVerdict>
): void {
  try {
    const all = readStepEvidence();
    all[exerciseId] = { st, verdict, updatedAt: Date.now() };
    localStorage.setItem(STEP_EVIDENCE_STORAGE_KEY, JSON.stringify(all));
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(QED_SYNC_CHANNEL);
      bc.postMessage({ type: 'step-evidence', exerciseId });
      bc.close();
    }
    window.dispatchEvent(new CustomEvent('qed-step-evidence-changed', { detail: { exerciseId } }));
  } catch {
    // ignore storage errors
  }
}

export function computeSkillEvidenceSummary(): Map<string, SkillEvidenceCounts> {
  const { byExId } = getDecortiqueurBridgeIndex();
  const evidence = readStepEvidence();
  const bySkill = new Map<string, SkillEvidenceCounts>();

  const touch = (sid: string): SkillEvidenceCounts => {
    let rec = bySkill.get(sid);
    if (!rec) {
      rec = { mastered: 0, assisted: 0, failed: 0, gap: 0 };
      bySkill.set(sid, rec);
    }
    return rec;
  };

  for (const [exId, rec] of Object.entries(evidence)) {
    const linked = byExId.get(exId);
    if (!linked || !rec || !rec.st) continue;
    const stMap = rec.st;
    const vdMap = rec.verdict ?? {};
    for (const link of linked.steps) {
      const val = stMap[link.step.id];
      if (!val || val === 'neutral') continue;
      const b = touch(link.skillId);
      if (val === 'mastered') b.mastered += 1;
      else if (val === 'assisted') b.assisted += 1;
      else if (val === 'failed') b.failed += 1;

      if (val === 'failed' && vdMap[link.step.id] === 'gap' && link.prereqSkillId) {
        touch(link.prereqSkillId).gap += 1;
      }
    }
  }

  return bySkill;
}

export function buildExerciseTraceOverlay(exerciseId: string): ExerciseTraceOverlay | null {
  const { byExId } = getDecortiqueurBridgeIndex();
  const linked = byExId.get(exerciseId);
  if (!linked) return null;

  const ev = readStepEvidence()[exerciseId] ?? { st: {}, verdict: {} };
  const stMap = ev.st ?? {};
  const linkByStepId = new Map(linked.steps.map((s) => [s.step.id, s]));

  const litSkillIds = new Set<string>();
  const prereqSkillIds = new Set<string>();
  const stepBadgesBySkill = new Map<
    string,
    Array<{ stepId: string; num: string; status: StepRawStatus }>
  >();
  const arcs: ExerciseTraceArc[] = [];
  const seenArcKeys = new Set<string>();

  for (const link of linked.steps) {
    const status: StepRawStatus = stMap[link.step.id] ?? 'neutral';
    litSkillIds.add(link.skillId);
    const badges = stepBadgesBySkill.get(link.skillId) ?? [];
    badges.push({ stepId: link.step.id, num: link.step.num, status });
    stepBadgesBySkill.set(link.skillId, badges);

    for (const pid of link.prereqSkillIds) {
      if (pid === link.skillId) continue;
      litSkillIds.add(pid);
      prereqSkillIds.add(pid);
      const ak = `pre:${pid}->${link.skillId}`;
      if (!seenArcKeys.has(ak)) {
        seenArcKeys.add(ak);
        arcs.push({
          fromSkillId: pid,
          toSkillId: link.skillId,
          kind: 'prereq',
          isGap: status === 'failed',
        });
      }
    }

    for (const depId of link.step.deps) {
      const prev = linkByStepId.get(depId);
      if (!prev || prev.skillId === link.skillId) continue;
      const ak = `dep:${prev.skillId}->${link.skillId}`;
      if (!seenArcKeys.has(ak)) {
        seenArcKeys.add(ak);
        arcs.push({
          fromSkillId: prev.skillId,
          toSkillId: link.skillId,
          kind: 'dep',
          isGap: stMap[depId] === 'failed',
        });
      }
    }
  }

  const failedLink = linked.steps.find((l) => stMap[l.step.id] === 'failed');
  const focusSkillId =
    (failedLink && (failedLink.prereqSkillId ?? failedLink.skillId)) ??
    linked.steps[0]?.skillId ??
    '4AM-001';

  return {
    exerciseId: linked.exercise.id,
    exerciseTitle: linked.exercise.title,
    exerciseIndex: linked.exerciseIndex,
    litSkillIds,
    prereqSkillIds,
    stepBadgesBySkill,
    arcs,
    steps: linked.steps.map((l) => ({
      stepId: l.step.id,
      num: l.step.num,
      title: l.step.title,
      skillId: l.skillId,
      prereqSkillId: l.prereqSkillId,
      status: stMap[l.step.id] ?? 'neutral',
    })),
    focusSkillId,
  };
}
