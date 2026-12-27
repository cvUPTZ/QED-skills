import type {
  Item,
  PrerequisiteGraph,
  Response,
  SkillNode,
  SkillStatus,
} from './types.js';
import { filterStudentReadyItems } from './validator.js';

export const ADAPTIVE_ENGINE_VERSION = '1.0.0';

export const DEFAULT_MAX_ITEMS = 20;
export const DEFAULT_MAX_DURATION_MS = 20 * 60 * 1000; // 20 minutes

export interface EngineConfig {
  maxItems?: number;
  maxDurationMs?: number;
  /** Optional explicit session start timestamp (epoch ms). Falls back to first event timestamp. */
  startedAtMs?: number;
  /** Optional subset of priority skill IDs to assess (defaults to all nodes in graph). */
  prioritySkillIds?: readonly string[];
}

export type StopReason =
  | 'all_priority_resolved'
  | 'item_limit'
  | 'time_limit'
  | 'no_eligible_items';

export interface ObservedMisconception {
  skillId: string;
  itemId: string;
  choiceId: string;
  misconceptionId: string;
}

export interface ExternalPrereqRecommendation {
  forSkillId: string;
  externalPrereqSkillId: string;
}

export interface AdaptiveReport {
  engineVersion: string;
  track: string;
  stopReason: StopReason;
  itemsServed: number;
  elapsedMs: number;
  statuses: Record<string, SkillStatus>;
  confirmedGaps: string[];
  suspectedGaps: string[];
  unstableSkills: string[];
  likelySkills: string[];
  inferredSkills: string[];
  notAssessedSkills: string[];
  observedMisconceptions: ObservedMisconception[];
  externalPrereqRecommendations: ExternalPrereqRecommendation[];
}

export type NextStepResult = { item: Item } | { done: AdaptiveReport };

/**
 * Computes topological depth for every node inside the local prerequisite graph.
 * Depth 0 = no in-graph prerequisites; higher depth = more advanced skill.
 */
export function computeTopologicalDepths(graph: PrerequisiteGraph): Map<string, number> {
  const nodeMap = new Map<string, SkillNode>();
  for (const n of graph.nodes) {
    nodeMap.set(n.skillId, n);
  }

  const memo = new Map<string, number>();
  const visiting = new Set<string>();

  const depthOf = (skillId: string): number => {
    const cached = memo.get(skillId);
    if (cached !== undefined) return cached;
    if (visiting.has(skillId)) return 0; // cycle safety guard

    visiting.add(skillId);
    const node = nodeMap.get(skillId);
    let maxParent = -1;
    for (const prereq of node?.prereqSkillIds ?? []) {
      if (nodeMap.has(prereq)) {
        const d = depthOf(prereq);
        if (d > maxParent) maxParent = d;
      }
    }
    visiting.delete(skillId);
    const depth = maxParent + 1;
    memo.set(skillId, depth);
    return depth;
  };

  for (const n of graph.nodes) {
    depthOf(n.skillId);
  }
  return memo;
}

/**
 * Computes the direct status of a single skill solely from responses directly
 * targeting that skill (before prerequisite inference is applied).
 */
function deriveDirectStatus(
  skillId: string,
  events: readonly Response[],
  itemById: ReadonlyMap<string, Item>
): SkillStatus {
  const skillEvents: Array<{ event: Response; item: Item }> = [];
  for (const ev of events) {
    const item = itemById.get(ev.itemId);
    if (item && item.skillId === skillId) {
      skillEvents.push({ event: ev, item });
    }
  }

  if (skillEvents.length === 0) {
    return 'not_assessed';
  }

  let status: SkillStatus = 'not_assessed';
  let dontKnowCount = 0;
  let failureCount = 0;

  for (const { event, item } of skillEvents) {
    const isDontKnow = event.choiceId === 'dont_know';
    const isWrong = isDontKnow || event.correct === false;
    const isCorrect = !isDontKnow && event.correct === true;
    const isSure = event.confidence === 'sure';
    const isGuess = event.confidence === 'guess';

    if (isDontKnow) {
      dontKnowCount += 1;
    }

    if (item.role === 'screening') {
      if (isWrong) {
        failureCount += 1;
        // Second failure or second "لا أعرف" confirms the gap; first failure makes it suspected.
        if (dontKnowCount >= 2 || failureCount >= 2 || status === 'unstable' || status === 'suspected') {
          status = 'confirmed';
        } else {
          status = 'suspected';
        }
      } else if (isCorrect) {
        if (isSure) {
          status = 'likely';
        } else {
          // Correct while guessing or unsure must never yield 'likely' or 'mastered'.
          status = status === 'unstable' ? 'unstable' : 'unknown';
        }
      }
    } else if (item.role === 'confirm') {
      if (isWrong) {
        failureCount += 1;
        status = 'confirmed';
      } else if (isCorrect) {
        // Confirmation probe passed after an initial miss/dont_know -> unstable (revisit at end).
        status = 'unstable';
      }
    } else if (item.role === 'transfer') {
      // Open transfer item with correct === null is provisional/unmarked -> do not promote.
      if (isWrong) {
        failureCount += 1;
        status = 'confirmed';
      } else if (isCorrect && !isGuess) {
        status = 'pending_retention';
      }
    } else if (item.role === 'retention') {
      // Failed retention check returns the skill to confirmed.
      if (isWrong) {
        failureCount += 1;
        status = 'confirmed';
      } else if (isCorrect && !isGuess && status === 'pending_retention') {
        status = 'mastered';
      }
    }
  }

  return status;
}

const INFERENCE_SOURCE_STATUSES: ReadonlySet<SkillStatus> = new Set([
  'likely',
  'pending_retention',
  'mastered',
]);

/**
 * Derives the status for every skill in the prerequisite graph.
 * Direct evidence always overrides prerequisite inference.
 * Prerequisites of a likely/pending_retention/mastered skill become 'inferred' (never 'mastered').
 */
export function deriveAllStatuses(
  graph: PrerequisiteGraph,
  items: readonly Item[],
  events: readonly Response[]
): Record<string, SkillStatus> {
  const itemById = new Map<string, Item>();
  for (const item of items) {
    itemById.set(item.id, item);
  }

  const nodeMap = new Map<string, SkillNode>();
  for (const node of graph.nodes) {
    nodeMap.set(node.skillId, node);
  }

  const statuses: Record<string, SkillStatus> = {};
  for (const node of graph.nodes) {
    statuses[node.skillId] = deriveDirectStatus(node.skillId, events, itemById);
  }

  // Propagate 'inferred' to direct (1-hop) prerequisites of likely/pending_retention/mastered skills
  // that have NO direct evidence ('not_assessed'). Multi-hop transitive leaps are avoided so a single
  // synthesis item cannot blindly skip distant foundational skills.
  for (const node of graph.nodes) {
    if (!INFERENCE_SOURCE_STATUSES.has(statuses[node.skillId])) continue;
    for (const prereqId of node.prereqSkillIds) {
      if (!nodeMap.has(prereqId)) continue;
      if (statuses[prereqId] === 'not_assessed') {
        statuses[prereqId] = 'inferred';
      }
    }
  }

  return statuses;
}

/**
 * Derives the current status of a single skill.
 * When `graph` is provided, also accounts for prerequisite inference ('inferred')
 * while guaranteeing that direct evidence always overrides inference.
 */
export function deriveStatus(
  skillId: string,
  events: readonly Response[],
  items: readonly Item[],
  graph?: PrerequisiteGraph
): SkillStatus {
  if (graph) {
    const all = deriveAllStatuses(graph, items, events);
    return all[skillId] ?? 'not_assessed';
  }
  const itemById = new Map<string, Item>();
  for (const item of items) {
    itemById.set(item.id, item);
  }
  return deriveDirectStatus(skillId, events, itemById);
}

function getSessionElapsedMs(
  events: readonly Response[],
  now: number,
  startedAtMs?: number
): number {
  const cumulativeMs = events.reduce((acc, ev) => acc + Math.max(0, ev.ms || 0), 0);
  if (typeof startedAtMs === 'number' && Number.isFinite(startedAtMs)) {
    return Math.max(cumulativeMs, Math.max(0, now - startedAtMs));
  }
  if (events.length === 0) return 0;
  const firstAt = Date.parse(events[0].at);
  if (Number.isFinite(firstAt)) {
    return Math.max(cumulativeMs, Math.max(0, now - firstAt));
  }
  return cumulativeMs;
}

function buildReport(
  graph: PrerequisiteGraph,
  items: readonly Item[],
  events: readonly Response[],
  statuses: Record<string, SkillStatus>,
  depths: ReadonlyMap<string, number>,
  stopReason: StopReason,
  elapsedMs: number
): AdaptiveReport {
  const itemById = new Map<string, Item>();
  for (const it of items) {
    itemById.set(it.id, it);
  }
  const nodeMap = new Map<string, SkillNode>();
  for (const n of graph.nodes) {
    nodeMap.set(n.skillId, n);
  }

  const topoSort = (ids: string[]): string[] =>
    [...ids].sort((a, b) => {
      const da = depths.get(a) ?? 0;
      const db = depths.get(b) ?? 0;
      if (da !== db) return da - db;
      const ta = nodeMap.get(a)?.trimester ?? 1;
      const tb = nodeMap.get(b)?.trimester ?? 1;
      if (ta !== tb) return ta - tb;
      return a.localeCompare(b);
    });

  const confirmedGaps: string[] = [];
  const suspectedGaps: string[] = [];
  const unstableSkills: string[] = [];
  const likelySkills: string[] = [];
  const inferredSkills: string[] = [];
  const notAssessedSkills: string[] = [];

  for (const node of graph.nodes) {
    const st = statuses[node.skillId] ?? 'not_assessed';
    if (st === 'confirmed') confirmedGaps.push(node.skillId);
    else if (st === 'suspected') suspectedGaps.push(node.skillId);
    else if (st === 'unstable') unstableSkills.push(node.skillId);
    else if (st === 'likely' || st === 'pending_retention' || st === 'mastered') {
      likelySkills.push(node.skillId);
    } else if (st === 'inferred') inferredSkills.push(node.skillId);
    else if (st === 'not_assessed' || st === 'unknown') notAssessedSkills.push(node.skillId);
  }

  const observedMisconceptions: ObservedMisconception[] = [];
  for (const ev of events) {
    if (ev.choiceId === 'dont_know' || ev.correct === true) continue;
    const item = itemById.get(ev.itemId);
    if (!item?.choices) continue;
    const picked = item.choices.find((c) => c.id === ev.choiceId);
    if (picked?.misconceptionId) {
      observedMisconceptions.push({
        skillId: item.skillId,
        itemId: item.id,
        choiceId: picked.id,
        misconceptionId: picked.misconceptionId,
      });
    }
  }

  const sortedConfirmed = topoSort(confirmedGaps);
  const externalPrereqRecommendations: ExternalPrereqRecommendation[] = [];
  for (const gapSkillId of sortedConfirmed) {
    const node = nodeMap.get(gapSkillId);
    if (!node) continue;
    for (const prereqId of node.prereqSkillIds) {
      if (!nodeMap.has(prereqId)) {
        externalPrereqRecommendations.push({
          forSkillId: gapSkillId,
          externalPrereqSkillId: prereqId,
        });
      }
    }
  }

  return {
    engineVersion: ADAPTIVE_ENGINE_VERSION,
    track: graph.track,
    stopReason,
    itemsServed: events.length,
    elapsedMs,
    statuses,
    confirmedGaps: sortedConfirmed,
    suspectedGaps: topoSort(suspectedGaps),
    unstableSkills: topoSort(unstableSkills),
    likelySkills: topoSort(likelySkills),
    inferredSkills: topoSort(inferredSkills),
    notAssessedSkills: topoSort(notAssessedSkills),
    observedMisconceptions,
    externalPrereqRecommendations,
  };
}

/**
 * Pure adaptive session decision function (no UI, no storage, no side effects).
 * Given the prerequisite graph, available items, append-only response history,
 * and current timestamp `now`, deterministically returns either the next item
 * to serve or the completed diagnostic report.
 */
export function nextStep(
  graph: PrerequisiteGraph,
  items: readonly Item[],
  events: readonly Response[],
  now: number,
  config: EngineConfig = {}
): NextStepResult {
  const maxItems = config.maxItems ?? DEFAULT_MAX_ITEMS;
  const maxDurationMs = config.maxDurationMs ?? DEFAULT_MAX_DURATION_MS;

  // Hard student safety filter: unreviewed or invalid items can never be served.
  const eligibleItems = filterStudentReadyItems(items, { graph });
  const itemById = new Map<string, Item>();
  for (const it of items) {
    itemById.set(it.id, it);
  }

  const depths = computeTopologicalDepths(graph);
  const statuses = deriveAllStatuses(graph, items, events);
  const elapsedMs = getSessionElapsedMs(events, now, config.startedAtMs);

  // Stop checks (limits take precedence before serving another item)
  if (events.length >= maxItems) {
    return {
      done: buildReport(graph, items, events, statuses, depths, 'item_limit', elapsedMs),
    };
  }
  if (events.length > 0 && elapsedMs >= maxDurationMs) {
    return {
      done: buildReport(graph, items, events, statuses, depths, 'time_limit', elapsedMs),
    };
  }

  const servedItemIds = new Set(events.map((e) => e.itemId));
  const unservedBySkillRole = (skillId: string, role: Item['role']): Item | null => {
    const candidates = eligibleItems
      .filter((it) => it.skillId === skillId && it.role === role && !servedItemIds.has(it.id))
      .sort((a, b) => a.id.localeCompare(b.id));
    return candidates[0] ?? null;
  };

  // Track recency order of touched skills (most recent first)
  const touchedOrder: string[] = [];
  for (let i = events.length - 1; i >= 0; i--) {
    const sk = itemById.get(events[i].itemId)?.skillId;
    if (sk && !touchedOrder.includes(sk)) {
      touchedOrder.push(sk);
    }
  }

  const nodeMap = new Map<string, SkillNode>();
  for (const n of graph.nodes) {
    nodeMap.set(n.skillId, n);
  }

  const prioritySet = config.prioritySkillIds
    ? new Set(config.prioritySkillIds)
    : new Set(graph.nodes.map((n) => n.skillId));

  // Build reverse dependency lookup (skillId -> skills that depend on it)
  const dependentsOf = new Map<string, string[]>();
  for (const n of graph.nodes) {
    for (const prereq of n.prereqSkillIds) {
      if (!nodeMap.has(prereq)) continue;
      const list = dependentsOf.get(prereq) ?? [];
      list.push(n.skillId);
      dependentsOf.set(prereq, list);
    }
  }

  // 1. Immediate confirmation probe for any 'suspected' skill (most recently touched first)
  for (const sk of touchedOrder) {
    if (statuses[sk] === 'suspected') {
      const probe = unservedBySkillRole(sk, 'confirm');
      if (probe) return { item: probe };
    }
  }

  // 2. Immediate second screening variant for any 'unknown' skill (correct while guessing/unsure)
  for (const sk of touchedOrder) {
    if (statuses[sk] === 'unknown') {
      const secondScr = unservedBySkillRole(sk, 'screening');
      if (secondScr) return { item: secondScr };
    }
  }

  // 3. Backtrack to direct in-graph prerequisites of any 'confirmed' skill
  //    Direct evidence overrides inference, so prerequisites in 'not_assessed' OR 'inferred' are queued.
  const directTestedSkills = new Set(
    events
      .map((e) => itemById.get(e.itemId)?.skillId)
      .filter((s): s is string => Boolean(s))
  );

  for (const sk of touchedOrder) {
    if (statuses[sk] !== 'confirmed') continue;
    const node = nodeMap.get(sk);
    if (!node) continue;
    const directPrereqs = node.prereqSkillIds
      .filter((p) => nodeMap.has(p) && !directTestedSkills.has(p))
      .sort((a, b) => {
        const da = depths.get(a) ?? 0;
        const db = depths.get(b) ?? 0;
        if (da !== db) return db - da; // closest direct prerequisite first
        return a.localeCompare(b);
      });
    for (const prereqId of directPrereqs) {
      const scr = unservedBySkillRole(prereqId, 'screening');
      if (scr) return { item: scr };
    }
  }

  // 4. Adaptive selection among remaining 'not_assessed' priority skills
  const unassessedPriority = graph.nodes
    .filter((n) => prioritySet.has(n.skillId) && statuses[n.skillId] === 'not_assessed')
    .filter((n) => unservedBySkillRole(n.skillId, 'screening') !== null);

  if (unassessedPriority.length > 0) {
    const lastSkillId = touchedOrder[0] ?? null;
    const lastStatus = lastSkillId ? statuses[lastSkillId] : null;
    const lastDepth = lastSkillId ? (depths.get(lastSkillId) ?? 0) : 0;

    // If the student just succeeded confidently ('likely'), step UP to a more advanced skill.
    if (lastSkillId && lastStatus === 'likely') {
      const directDeps = new Set(dependentsOf.get(lastSkillId) ?? []);
      const advanced = unassessedPriority.filter((n) => {
        const d = depths.get(n.skillId) ?? 0;
        return directDeps.has(n.skillId) || d > lastDepth;
      });
      if (advanced.length > 0) {
        advanced.sort((a, b) => {
          const aDirect = directDeps.has(a.skillId) ? 0 : 1;
          const bDirect = directDeps.has(b.skillId) ? 0 : 1;
          if (aDirect !== bDirect) return aDirect - bDirect;
          const da = depths.get(a.skillId) ?? 0;
          const db = depths.get(b.skillId) ?? 0;
          if (da !== db) return da - db; // step up one level at a time
          if (a.trimester !== b.trimester) return a.trimester - b.trimester;
          return a.skillId.localeCompare(b.skillId);
        });
        const nextItem = unservedBySkillRole(advanced[0].skillId, 'screening');
        if (nextItem) return { item: nextItem };
      }
    }

    // Start mid-graph (or continue from mid-graph anchor on remaining disconnected branches).
    const allDepths = graph.nodes.map((n) => depths.get(n.skillId) ?? 0);
    const maxDepth = allDepths.length > 0 ? Math.max(...allDepths) : 0;
    const midDepth = Math.floor(maxDepth / 2);

    const rankedMid = [...unassessedPriority].sort((a, b) => {
      const da = depths.get(a.skillId) ?? 0;
      const db = depths.get(b.skillId) ?? 0;
      const distA = Math.abs(da - midDepth);
      const distB = Math.abs(db - midDepth);
      if (distA !== distB) return distA - distB;
      // Prefer skills with more dependents/prerequisites (higher information gain)
      const degA = (dependentsOf.get(a.skillId)?.length ?? 0) + a.prereqSkillIds.length;
      const degB = (dependentsOf.get(b.skillId)?.length ?? 0) + b.prereqSkillIds.length;
      if (degA !== degB) return degB - degA;
      if (a.trimester !== b.trimester) return a.trimester - b.trimester;
      return a.skillId.localeCompare(b.skillId);
    });

    const pickItem = unservedBySkillRole(rankedMid[0].skillId, 'screening');
    if (pickItem) return { item: pickItem };
  }

  // 5. Revisit 'unstable' skills at the end if an unused screening variant exists
  const unstableToRevisit = graph.nodes
    .filter((n) => statuses[n.skillId] === 'unstable')
    .sort((a, b) => a.skillId.localeCompare(b.skillId));

  for (const node of unstableToRevisit) {
    const revisitItem = unservedBySkillRole(node.skillId, 'screening');
    if (revisitItem) return { item: revisitItem };
  }

  const stopReason: StopReason =
    eligibleItems.length === 0 ? 'no_eligible_items' : 'all_priority_resolved';
  return {
    done: buildReport(graph, items, events, statuses, depths, stopReason, elapsedMs),
  };
}
