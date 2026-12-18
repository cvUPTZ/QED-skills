import {
  GRADE_INDEX,
  NODE_BY_ID,
  PREREQS_MAP,
  SkillNode,
  getNodeActivities,
  getNodeSteps,
  getSkillAncestors,
} from './curriculum';

export type PathPhase = 'diagnosis' | 'guided' | 'verify';

export interface LearningPathNode {
  skill: SkillNode;
  role: 'prerequisite' | 'target';
  depth: number;
  mastery: number | null;
  skipped: boolean;
  phase: PathPhase;
  estimatedMinutes: number;
  steps: Array<{
    phase: number;
    minutes: number;
    phaseLabel: string;
    ref: string;
    detail: string;
  }>;
  activities: Array<{
    kind: string;
    body: string;
    hints: string[];
  }>;
  directPrereqs: string[];
}

export interface LearningPathPlan {
  target: SkillNode;
  totalChainCount: number;
  activeCount: number;
  skippedCount: number;
  totalMinutes: number;
  nodes: LearningPathNode[];
}

export const PHASE_LABELS_AR: Record<PathPhase, string> = {
  diagnosis: 'التشخيص',
  guided: 'المعالجة الموجّهة',
  verify: 'التحقق المستقل',
};

/**
 * Builds a topological prerequisite-to-target personalized learning path
 * for any of the 284 skills, optionally skipping skills already mastered (>= 0.8).
 */
export function buildLearningPath(
  targetSkillId: string,
  studentMastery?: Record<string, number>,
  skipMastered = true
): LearningPathPlan | null {
  const target = NODE_BY_ID.get(targetSkillId);
  if (!target) return null;

  const ancestorIds = getSkillAncestors(targetSkillId);
  const allIds = [...ancestorIds, targetSkillId];
  const subset = new Set(allIds);

  // Kahn's topological sort on the prerequisite subgraph
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const id of allIds) {
    inDegree.set(id, 0);
    adj.set(id, []);
  }
  for (const id of allIds) {
    for (const edge of PREREQS_MAP.get(id) ?? []) {
      if (subset.has(edge.s)) {
        adj.get(edge.s)?.push(id);
        inDegree.set(id, (inDegree.get(id) ?? 0) + 1);
      }
    }
  }

  const queue: string[] = allIds
    .filter((id) => (inDegree.get(id) ?? 0) === 0)
    .sort((a, b) => {
      const na = NODE_BY_ID.get(a)!;
      const nb = NODE_BY_ID.get(b)!;
      return (GRADE_INDEX[na.g] ?? 0) - (GRADE_INDEX[nb.g] ?? 0) || na.n - nb.n;
    });

  const ordered: string[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    ordered.push(cur);
    for (const next of adj.get(cur) ?? []) {
      const deg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, deg);
      if (deg === 0) {
        queue.push(next);
        queue.sort((a, b) => {
          const na = NODE_BY_ID.get(a)!;
          const nb = NODE_BY_ID.get(b)!;
          return (GRADE_INDEX[na.g] ?? 0) - (GRADE_INDEX[nb.g] ?? 0) || na.n - nb.n;
        });
      }
    }
  }

  // Fallback if cycle ever exists
  for (const id of allIds) {
    if (!ordered.includes(id)) ordered.push(id);
  }

  const normMastery = (id: string): number | null => {
    if (!studentMastery || studentMastery[id] == null) return null;
    const v = Number(studentMastery[id]);
    if (Number.isNaN(v)) return null;
    return v > 1 ? v / 100 : v;
  };

  const total = ordered.length;
  const nodes: LearningPathNode[] = ordered.map((id, idx) => {
    const skill = NODE_BY_ID.get(id)!;
    const isTarget = id === targetSkillId;
    const m = normMastery(id);
    const skipped = !isTarget && skipMastered && m !== null && m >= 0.8;

    const steps = getNodeSteps(skill);
    const activities = getNodeActivities(skill);
    const estMins =
      steps.length > 0
        ? Math.max(5, Math.round(steps.reduce((acc, st) => acc + st.minutes, 0)))
        : isTarget
        ? 20
        : 12;

    const phase: PathPhase = isTarget
      ? 'verify'
      : idx < Math.max(1, Math.floor(total * 0.35))
      ? 'diagnosis'
      : 'guided';

    return {
      skill,
      role: isTarget ? 'target' : 'prerequisite',
      depth: idx + 1,
      mastery: m,
      skipped,
      phase,
      estimatedMinutes: estMins,
      steps,
      activities,
      directPrereqs: (PREREQS_MAP.get(id) ?? []).map((e) => e.s),
    };
  });

  const activeNodes = nodes.filter((n) => !n.skipped);
  return {
    target,
    totalChainCount: nodes.length,
    activeCount: activeNodes.length,
    skippedCount: nodes.length - activeNodes.length,
    totalMinutes: activeNodes.reduce((acc, n) => acc + n.estimatedMinutes, 0),
    nodes,
  };
}
