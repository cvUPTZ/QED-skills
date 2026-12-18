import rawExercises from '../data/decortiqueur4am.json';

export type ActionFamily = 'calc' | 'prove' | 'write';
export type StepRawStatus = 'neutral' | 'mastered' | 'assisted' | 'failed';
export type StepComputedStatus = StepRawStatus | 'blocked';
export type ProbeVerdict = 'slip' | 'gap' | null;
export type ScenarioPreset = 'cascade' | 'partial' | 'blank' | null;

export interface DecortiqueurStep {
  id: string;
  num: string;
  verb: string;
  pts: string;
  row: number;
  title: string;
  result: string;
  prereq: string;
  skillId?: string;
  prereqSkillId?: string | null;
  deps: string[];
  iso: string | null;
  clue: string;
  alternatives: string;
  trap: string;
  probe: string;
  hints: string[];
}

export interface DecortiqueurExercise {
  id: string;
  level: string;
  chapter: string;
  indexLabel: string;
  title: string;
  points: number;
  statement: string;
  transferVariant: string;
  sourceFile?: string;
  sourceDriveId?: string;
  lanes?: Array<[string, string[]]>;
  steps: DecortiqueurStep[];
}

export interface ExerciseStats {
  depth: number;
  fams: Set<ActionFamily>;
  n: number;
  pts: number;
}

export interface ItineraryItem {
  id: string;
  tone: 'crimson' | 'violet' | 'ink';
  kind: string;
  title: string;
  detail: string;
}

export interface NodeTypeMeta {
  family: ActionFamily;
  glyph: string;
  label: string;
  accent: string;
  path: string;
  fold?: string;
}

export const ACTION_FAMILIES: Record<ActionFamily, NodeTypeMeta> = {
  calc: {
    family: 'calc',
    glyph: '=',
    label: 'حساب',
    accent: '#1B8A8F',
    path: 'M8 0H240A8 8 0 0 1 248 8V108A8 8 0 0 1 240 116H8A8 8 0 0 1 0 108V8A8 8 0 0 1 8 0Z',
  },
  prove: {
    family: 'prove',
    glyph: '∴',
    label: 'برهان',
    accent: '#6C22A6',
    path: 'M14 0H234L248 14V102L234 116H14L0 102V14Z',
  },
  write: {
    family: 'write',
    glyph: '✎',
    label: 'كتابة',
    accent: '#B8860B',
    path: 'M8 0H240A8 8 0 0 1 248 8V108A8 8 0 0 1 240 116H16L0 100V8A8 8 0 0 1 8 0Z',
    fold: 'M0 100H16V116Z',
  },
};

export const VERB_TO_FAMILY: Record<string, ActionFamily> = {
  احسب: 'calc',
  أوجد: 'calc',
  عيّن: 'calc',
  'حلّ': 'calc',
  'بيّن': 'prove',
  برهن: 'prove',
  استنتج: 'prove',
  اكتب: 'write',
  اجعل: 'write',
};

export const STATUS_LABELS: Record<StepComputedStatus, string> = {
  neutral: 'محايد',
  mastered: 'متقن مستقل ✓ — يُتجاوز',
  failed: 'تعثّر ✕ — فرضية فقط',
  assisted: 'بمساعدة — ليس إتقاناً',
  blocked: 'معطَّل بتتالي الخطأ',
};

export const STATUS_SHORT_LABELS: Record<StepRawStatus, string> = {
  neutral: 'محايد',
  mastered: 'متقن',
  assisted: 'بمساعدة',
  failed: 'تعثّر',
};

export const HINT_STAGE_NAMES = [
  'انتباه',
  'استراتيجية',
  'الخطوة الموالية',
  'دعم ملموس',
] as const;

export const JSON_IMPORT_SAMPLE = `{ "exercises": [ {
  "id": "M99-E01", "title": "عنوان التمرين", "points": 3, "level": "نموذج مخصص", "chapter": "الكسور",
  "statement": "نص التمرين…",
  "lanes": [["سؤال 1",["S1"]],["سؤال 2",["S2","S3"]]],
  "steps": [
    {"id":"S1","verb":"احسب","pts":"1 ن","title":"…","result":"…","prereq":"…","deps":[]},
    {"id":"S2","verb":"بيّن","pts":"1 ن","title":"…","deps":["S1"]},
    {"id":"S3","verb":"استنتج","pts":"1 ن","title":"…","deps":["S2"]}
  ] } ] }`;

export function parseStepPoints(step: Pick<DecortiqueurStep, 'pts'>): number {
  const n = parseFloat(String(step.pts).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

export function getFamilyForVerb(verb: string): ActionFamily {
  return VERB_TO_FAMILY[(verb || '').trim()] ?? 'calc';
}

export function getNodeTypeForStep(step: Pick<DecortiqueurStep, 'verb'>): NodeTypeMeta {
  return ACTION_FAMILIES[getFamilyForVerb(step.verb)];
}

export function getStepsById(ex: DecortiqueurExercise): Record<string, DecortiqueurStep> {
  const map: Record<string, DecortiqueurStep> = {};
  for (const s of ex.steps) {
    map[s.id] = s;
  }
  return map;
}

/**
 * Recursively computes effective step statuses including cascade blocking.
 */
export function computeStepStatuses(
  ex: DecortiqueurExercise,
  rawState: Record<string, StepRawStatus>
): Record<string, StepComputedStatus> {
  const byId = getStepsById(ex);
  const memo: Record<string, boolean> = {};

  const isBlocked = (id: string): boolean => {
    if (id in memo) return memo[id];
    memo[id] = false;
    const step = byId[id];
    if (!step) return false;
    const blocked = step.deps.some(
      (d) => rawState[d] === 'failed' || (rawState[d] !== 'mastered' && isBlocked(d))
    );
    memo[id] = blocked;
    return blocked;
  };

  const out: Record<string, StepComputedStatus> = {};
  for (const s of ex.steps) {
    const raw = rawState[s.id] ?? 'neutral';
    out[s.id] = raw === 'neutral' && isBlocked(s.id) ? 'blocked' : raw;
  }
  return out;
}

/**
 * Generates one of the 3 instant student diagnostic scenarios.
 */
export function buildScenarioPreset(
  ex: DecortiqueurExercise,
  preset: Exclude<ScenarioPreset, null>
): {
  rawState: Record<string, StepRawStatus>;
  verdicts: Record<string, ProbeVerdict>;
  selectedId: string;
} {
  const rawState: Record<string, StepRawStatus> = {};
  const verdicts: Record<string, ProbeVerdict> = {};
  for (const s of ex.steps) {
    rawState[s.id] = 'neutral';
  }
  let selectedId = ex.steps[0]?.id ?? 'S1';

  if (preset === 'cascade') {
    if ((ex.id === 'E05' || ex.id === 'M01-E05') && rawState.S1 && rawState.S2 && rawState.S3) {
      rawState.S1 = 'failed';
      rawState.S3 = 'failed';
      rawState.S2 = 'mastered';
      selectedId = 'S1';
    } else if (ex.steps[0]) {
      rawState[ex.steps[0].id] = 'failed';
      selectedId = ex.steps[0].id;
    }
  } else if (preset === 'partial') {
    const arr = ex.steps;
    const failIdx = arr.length >= 4 ? 2 : Math.min(1, arr.length - 1);
    if (arr[0]) rawState[arr[0].id] = 'mastered';
    if (arr.length >= 4 && arr[1]) rawState[arr[1].id] = 'mastered';
    if (arr[failIdx]) {
      rawState[arr[failIdx].id] = 'failed';
      verdicts[arr[failIdx].id] = 'gap';
      selectedId = arr[failIdx].id;
    }
  }

  return { rawState, verdicts, selectedId };
}

/**
 * Builds the ordered adaptive intervention path from current step statuses & probe verdicts.
 */
export function buildAdaptiveItinerary(
  ex: DecortiqueurExercise,
  rawState: Record<string, StepRawStatus>,
  verdicts: Record<string, ProbeVerdict>
): ItineraryItem[] {
  const items: ItineraryItem[] = [];

  for (const s of ex.steps) {
    if (rawState[s.id] === 'failed' && verdicts[s.id] !== 'gap') {
      items.push({
        id: s.id,
        tone: 'crimson',
        kind: 'مسبار فارق (دقيقة واحدة)',
        title: `التحقق من فرضية الخطأ في الخطوة ${s.num}: ${s.title}`,
        detail: s.probe || `تحقق سريع من المفهوم القبلي: ${s.prereq}`,
      });
    }
  }

  for (const s of ex.steps) {
    if (rawState[s.id] === 'failed' && verdicts[s.id] === 'gap') {
      items.push({
        id: s.id,
        tone: 'crimson',
        kind: 'تراجع قبلي مؤكد',
        title: `سد الفجوة القبلية: ${s.prereq || s.title}`,
        detail: `مهمة تمهيدية سريعة قبل إعادة محاولة الخطوة ${s.num}.`,
      });
    }
  }

  for (const s of ex.steps) {
    if (rawState[s.id] === 'assisted') {
      items.push({
        id: s.id,
        tone: 'violet',
        kind: 'تحقق مستقل (0 تلميحات)',
        title: `تثبيت الاستقلالية في الخطوة ${s.num}: ${s.title}`,
        detail: 'نجاح التلميذ بالتلميح لا يساوي إتقاناً؛ يُعاد التحقق بنسخة موازية دون تلميحات.',
      });
    } else if (rawState[s.id] === 'failed') {
      items.push({
        id: s.id,
        tone: 'crimson',
        kind: 'تدريب موجّه',
        title: `إعادة بناء الخطوة ${s.num}: ${s.title}`,
        detail: s.trap ? `معالجة الفخ: ${s.trap}` : `إعادة تثبيت النتيجة: ${s.result}`,
      });
    }
  }

  for (const s of ex.steps) {
    if ((rawState[s.id] ?? 'neutral') === 'neutral') {
      const blockedByFailed = s.deps.some((d) => rawState[d] === 'failed');
      items.push({
        id: s.id,
        tone: blockedByFailed ? 'violet' : 'ink',
        kind: blockedByFailed ? 'دخول معزول (تجاوز فخ التراكم)' : 'خطوة قيد الإنجاز',
        title: `الخطوة ${s.num}: ${s.title}`,
        detail:
          blockedByFailed && s.iso
            ? s.iso
            : `النتيجة المستهدفة: ${s.result || s.title}`,
      });
    }
  }

  if (ex.steps[0]) {
    items.push({
      id: ex.steps[0].id,
      tone: 'violet',
      kind: 'التحويل المستقل (أرقام جديدة · 0 تلميحات)',
      title: 'نسخة إعادة التقويم البارامترية',
      detail:
        ex.transferVariant ||
        'إعادة طرح نفس البنية الرياضية بأعداد جديدة دون تلميحات للتحقق من الانتقال.',
    });
  }

  return items;
}

/**
 * Computes depth, action families, step count, and total points for library cards & sorting.
 */
export function computeExerciseStats(ex: DecortiqueurExercise): ExerciseStats {
  const byId = getStepsById(ex);
  const memo: Record<string, number> = {};
  const getDepth = (id: string, stack = new Set<string>()): number => {
    if (id in memo) return memo[id];
    if (stack.has(id)) return 1;
    stack.add(id);
    const s = byId[id];
    if (!s || s.deps.length === 0) {
      memo[id] = 1;
      return 1;
    }
    const d = 1 + Math.max(...s.deps.map((dep) => getDepth(dep, stack)));
    memo[id] = d;
    return d;
  };

  const fams = new Set<ActionFamily>();
  for (const s of ex.steps) {
    fams.add(getFamilyForVerb(s.verb));
  }

  const depth = ex.steps.length ? Math.max(...ex.steps.map((s) => getDepth(s.id))) : 0;
  return {
    depth,
    fams,
    n: ex.steps.length,
    pts: ex.points || ex.steps.reduce((acc, s) => acc + parseStepPoints(s), 0),
  };
}

/**
 * Computes downstream reachability, critical step ids, deepest chain, and points at risk.
 */
export interface CascadeImpactRow {
  step: DecortiqueurStep;
  downstreamIds: string[];
  downstreamCount: number;
  pointsAtRisk: number;
}

export function computeCascadeAnalytics(ex: DecortiqueurExercise): {
  reachById: Record<string, number>;
  maxReach: number;
  deepestChain: number;
  impactRows: CascadeImpactRow[];
  downstreamMap: Record<string, Set<string>>;
} {
  const byId = getStepsById(ex);
  const children: Record<string, string[]> = {};
  for (const s of ex.steps) {
    for (const d of s.deps) {
      if (!children[d]) children[d] = [];
      children[d].push(s.id);
    }
  }

  const downstreamMap: Record<string, Set<string>> = {};
  const reachById: Record<string, number> = {};

  for (const s of ex.steps) {
    const seen = new Set<string>();
    const queue = [...(children[s.id] ?? [])];
    while (queue.length > 0) {
      const cur = queue.pop()!;
      if (!seen.has(cur)) {
        seen.add(cur);
        for (const nxt of children[cur] ?? []) {
          queue.push(nxt);
        }
      }
    }
    downstreamMap[s.id] = seen;
    reachById[s.id] = seen.size;
  }

  const maxReach = Math.max(0, ...Object.values(reachById));

  const depthMemo: Record<string, number> = {};
  const getDepth = (id: string): number => {
    if (id in depthMemo) return depthMemo[id];
    const s = byId[id];
    if (!s || s.deps.length === 0) {
      depthMemo[id] = 1;
      return 1;
    }
    depthMemo[id] = 1 + Math.max(...s.deps.map(getDepth));
    return depthMemo[id];
  };
  const deepestChain = ex.steps.length ? Math.max(...ex.steps.map((s) => getDepth(s.id))) : 0;

  const impactRows: CascadeImpactRow[] = ex.steps
    .map((step) => {
      const downstreamIds = Array.from(downstreamMap[step.id]);
      const pointsAtRisk = downstreamIds.reduce(
        (sum, id) => sum + (byId[id] ? parseStepPoints(byId[id]) : 0),
        0
      );
      return {
        step,
        downstreamIds,
        downstreamCount: downstreamIds.length,
        pointsAtRisk,
      };
    })
    .filter((r) => r.downstreamCount > 0)
    .sort((a, b) => b.downstreamCount - a.downstreamCount || b.pointsAtRisk - a.pointsAtRisk);

  return { reachById, maxReach, deepestChain, impactRows, downstreamMap };
}

/**
 * Deterministic RTL swimlane layout matching QED_decortiqueur_4AM_T1_65ex.html:
 * - Horizontal lanes grouped by exam question
 * - Columns ordered right-to-left by dependency depth
 * - Compact vertical stacking within each lane
 */
export const SWIM_NODE_W = 248;
export const SWIM_NODE_H = 116;
export const SWIM_COL_PITCH = 306;
export const SWIM_ROW_PITCH = 132;
export const SWIM_LANE_GUTTER = 92;

export interface SwimlaneBox {
  label: string;
  y: number;
  h: number;
}

export interface SwimlaneLayoutResult {
  pos: Record<string, { x: number; y: number }>;
  boxes: SwimlaneBox[];
  width: number;
  height: number;
  maxCol: number;
}

export function computeSwimlaneLayout(ex: DecortiqueurExercise): SwimlaneLayoutResult {
  const byId = getStepsById(ex);
  const depthMemo: Record<string, number> = {};
  const getDepth = (id: string, stack = new Set<string>()): number => {
    if (id in depthMemo) return depthMemo[id];
    if (stack.has(id)) return 0;
    stack.add(id);
    const s = byId[id];
    if (!s || s.deps.length === 0) {
      depthMemo[id] = 0;
      return 0;
    }
    const d = 1 + Math.max(...s.deps.map((dep) => getDepth(dep, stack)));
    depthMemo[id] = d;
    return d;
  };

  for (const s of ex.steps) {
    getDepth(s.id);
  }

  const maxCol = Math.max(0, ...Object.values(depthMemo));
  const rawLanes: Array<[string, string[]]> =
    ex.lanes && ex.lanes.length > 0
      ? ex.lanes
      : [['التمرين', ex.steps.map((s) => s.id)]];

  // Ensure any step missing from declared lanes is still placed
  const placed = new Set<string>();
  const lanes: Array<[string, string[]]> = rawLanes.map(([label, ids]) => {
    const valid = ids.filter((id) => Boolean(byId[id]));
    valid.forEach((id) => placed.add(id));
    return [label, valid];
  });
  const orphanIds = ex.steps.map((s) => s.id).filter((id) => !placed.has(id));
  if (orphanIds.length > 0) {
    lanes.push(['خطوات إضافية', orphanIds]);
  }

  const pos: Record<string, { x: number; y: number }> = {};
  const boxes: SwimlaneBox[] = [];
  const leftPad = 20;
  let y = 12;

  for (const [label, ids] of lanes) {
    if (ids.length === 0) continue;
    const cols: Record<number, string[]> = {};
    for (const id of ids) {
      const c = depthMemo[id] ?? 0;
      if (!cols[c]) cols[c] = [];
      cols[c].push(id);
    }

    let maxInCol = 1;
    for (const [colStr, colIds] of Object.entries(cols)) {
      const c = Number(colStr);
      // Preserve natural step order or row hint within the same column
      colIds.sort((a, b) => {
        const sa = byId[a];
        const sb = byId[b];
        if (sa.row !== sb.row) return sa.row - sb.row;
        return parseInt(sa.num, 10) - parseInt(sb.num, 10);
      });
      maxInCol = Math.max(maxInCol, colIds.length);
      colIds.forEach((id, k) => {
        pos[id] = {
          x: leftPad + (maxCol - c) * SWIM_COL_PITCH,
          y: y + 14 + k * SWIM_ROW_PITCH,
        };
      });
    }

    const h = 28 + (maxInCol - 1) * SWIM_ROW_PITCH + SWIM_NODE_H;
    boxes.push({ label, y, h });
    y += h + 6;
  }

  const width = leftPad + maxCol * SWIM_COL_PITCH + SWIM_NODE_W + SWIM_LANE_GUTTER + 18;
  const height = Math.max(200, y + 8);
  return { pos, boxes, width, height, maxCol };
}

/**
 * Safely splits statement HTML into plain text and LTR math tokens (no dangerouslySetInnerHTML).
 */
export interface StatementSegment {
  text: string;
  isMath: boolean;
}

export function parseStatementSegments(rawHtml: string): StatementSegment[] {
  const segments: StatementSegment[] = [];
  const regex = /<span[^>]*class=['"]?math['"]?[^>]*>([\s\S]*?)<\/span>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(rawHtml)) !== null) {
    if (match.index > lastIndex) {
      const plain = rawHtml.slice(lastIndex, match.index).replace(/<[^>]*>/g, '');
      if (plain) segments.push({ text: plain, isMath: false });
    }
    const mathContent = match[1].replace(/<[^>]*>/g, '');
    if (mathContent) segments.push({ text: mathContent, isMath: true });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < rawHtml.length) {
    const tail = rawHtml.slice(lastIndex).replace(/<[^>]*>/g, '');
    if (tail) segments.push({ text: tail, isMath: false });
  }

  return segments;
}

export function stripHtml(raw: string): string {
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Validates, normalizes, and checks for cycles in imported exercise JSON.
 */
export function normalizeExercise(
  raw: unknown,
  index: number
): { ex?: DecortiqueurExercise; err?: string } {
  if (!raw || typeof raw !== 'object') {
    return { err: `#${index + 1}: ليس تمريناً صالحاً` };
  }
  const obj = raw as Record<string, unknown>;
  const id = String(obj.id || `X${index + 1}`);
  if (!Array.isArray(obj.steps) || obj.steps.length === 0) {
    return { err: `${id}: لا توجد خطوات` };
  }

  const rawSteps = obj.steps as Array<Record<string, unknown>>;
  const ids = rawSteps.map((s) => (s && typeof s.id === 'string' ? s.id : null));
  if (ids.some((x) => !x) || new Set(ids).size !== ids.length) {
    return { err: `${id}: معرّفات الخطوات ناقصة أو مكررة` };
  }

  const idSet = new Set(ids as string[]);
  const steps: DecortiqueurStep[] = rawSteps.map((s, k) => ({
    id: String(s.id),
    num: typeof s.num === 'string' && s.num ? s.num : String(k + 1).padStart(2, '0'),
    verb: typeof s.verb === 'string' && s.verb ? s.verb : 'احسب',
    pts: typeof s.pts === 'string' && s.pts ? s.pts : '1 ن',
    row: typeof s.row === 'number' ? s.row : 0,
    title: typeof s.title === 'string' && s.title ? s.title : `خطوة ${k + 1}`,
    result: typeof s.result === 'string' ? s.result : '',
    prereq: typeof s.prereq === 'string' ? s.prereq : '',
    skillId: typeof s.skillId === 'string' && s.skillId.trim() ? s.skillId.trim() : undefined,
    prereqSkillId:
      typeof s.prereqSkillId === 'string' && s.prereqSkillId.trim()
        ? s.prereqSkillId.trim()
        : null,
    deps: Array.isArray(s.deps)
      ? (s.deps.filter((d) => typeof d === 'string' && idSet.has(d) && d !== s.id) as string[])
      : [],
    iso: typeof s.iso === 'string' && s.iso.trim() ? s.iso : null,
    clue: typeof s.clue === 'string' ? s.clue : '',
    alternatives: typeof s.alternatives === 'string' ? s.alternatives : '',
    trap: typeof s.trap === 'string' ? s.trap : '',
    probe: typeof s.probe === 'string' ? s.probe : '',
    hints: Array.isArray(s.hints) ? s.hints.map((h) => String(h)) : [],
  }));

  // Cycle detection via 3-color DFS
  const byId: Record<string, DecortiqueurStep> = {};
  steps.forEach((s) => {
    byId[s.id] = s;
  });
  const color: Record<string, number> = {};
  const hasCycle = (x: string): boolean => {
    if (color[x] === 1) return true;
    if (color[x] === 2) return false;
    color[x] = 1;
    const cyc = byId[x].deps.some(hasCycle);
    color[x] = 2;
    return cyc;
  };
  if (steps.some((s) => hasCycle(s.id))) {
    return { err: `${id}: تبعيات دائرية بين الخطوات` };
  }

  const rawLanes = Array.isArray(obj.lanes)
    ? (obj.lanes.filter(
        (l) => Array.isArray(l) && l.length === 2 && typeof l[0] === 'string' && Array.isArray(l[1])
      ) as Array<[string, string[]]>)
    : undefined;

  const totalPts = steps.reduce((acc, s) => acc + parseStepPoints(s), 0);

  return {
    ex: {
      id,
      level: typeof obj.level === 'string' ? obj.level : '',
      chapter: typeof obj.chapter === 'string' ? obj.chapter : '',
      indexLabel:
        typeof obj.indexLabel === 'string' && obj.indexLabel
          ? obj.indexLabel
          : typeof obj.title === 'string' && obj.title
            ? obj.title
            : id,
      title: typeof obj.title === 'string' && obj.title ? obj.title : id,
      points: typeof obj.points === 'number' && obj.points > 0 ? obj.points : totalPts,
      statement: typeof obj.statement === 'string' ? obj.statement : '',
      transferVariant: typeof obj.transferVariant === 'string' ? obj.transferVariant : '',
      sourceFile: typeof obj.sourceFile === 'string' && obj.sourceFile ? obj.sourceFile : undefined,
      sourceDriveId:
        typeof obj.sourceDriveId === 'string' && obj.sourceDriveId ? obj.sourceDriveId : undefined,
      lanes: rawLanes,
      steps,
    },
  };
}

export function parseImportedLibrary(json: unknown): {
  ok: DecortiqueurExercise[];
  bad: string[];
  total: number;
} {
  const arr: unknown[] = Array.isArray(json)
    ? json
    : json && typeof json === 'object' && Array.isArray((json as Record<string, unknown>).exercises)
      ? ((json as Record<string, unknown>).exercises as unknown[])
      : [];
  const ok: DecortiqueurExercise[] = [];
  const bad: string[] = [];
  arr.forEach((item, idx) => {
    const res = normalizeExercise(item, idx);
    if (res.ex) ok.push(res.ex);
    else if (res.err) bad.push(res.err);
  });
  return { ok, bad, total: arr.length };
}

export const DEFAULT_DECORTIQUEUR_EXERCISES: DecortiqueurExercise[] = (
  rawExercises as unknown[]
)
  .map((item, idx) => normalizeExercise(item, idx).ex)
  .filter((ex): ex is DecortiqueurExercise => Boolean(ex));

const CUSTOM_LIBRARY_KEY = 'qed_decortiqueur_custom_exercises_v1';

export function loadMergedLibrary(): {
  exercises: DecortiqueurExercise[];
  customCount: number;
} {
  try {
    const raw = localStorage.getItem(CUSTOM_LIBRARY_KEY);
    if (!raw) return { exercises: DEFAULT_DECORTIQUEUR_EXERCISES, customCount: 0 };
    const parsed = JSON.parse(raw) as unknown;
    const { ok } = parseImportedLibrary(parsed);
    if (!ok.length) return { exercises: DEFAULT_DECORTIQUEUR_EXERCISES, customCount: 0 };
    const merged = [...DEFAULT_DECORTIQUEUR_EXERCISES];
    for (const item of ok) {
      const idx = merged.findIndex((x) => x.id === item.id);
      if (idx >= 0) merged[idx] = item;
      else merged.push(item);
    }
    return { exercises: merged, customCount: ok.length };
  } catch {
    return { exercises: DEFAULT_DECORTIQUEUR_EXERCISES, customCount: 0 };
  }
}

export function saveCustomImportedExercises(imported: DecortiqueurExercise[]): void {
  try {
    const raw = localStorage.getItem(CUSTOM_LIBRARY_KEY);
    const existing = raw ? parseImportedLibrary(JSON.parse(raw)).ok : [];
    const merged = [...existing];
    for (const item of imported) {
      const idx = merged.findIndex((x) => x.id === item.id);
      if (idx >= 0) merged[idx] = item;
      else merged.push(item);
    }
    localStorage.setItem(CUSTOM_LIBRARY_KEY, JSON.stringify(merged));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('qed-library-changed'));
    }
  } catch {
    // ignore storage limits
  }
}

export function clearCustomImportedExercises(): void {
  try {
    localStorage.removeItem(CUSTOM_LIBRARY_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('qed-library-changed'));
    }
  } catch {
    // ignore
  }
}

/**
 * Helper to compute SVG arc path for the 4-segment hint usage ring around the step number.
 */
export function buildArcPath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const pt = (deg: number): [number, number] => [
    cx + r * Math.cos((deg * Math.PI) / 180),
    cy + r * Math.sin((deg * Math.PI) / 180),
  ];
  const [x0, y0] = pt(startDeg);
  const [x1, y1] = pt(endDeg);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

/**
 * Wraps Arabic step titles cleanly into at most `maxLines` lines inside SVG cards.
 */
export function wrapArabicTitle(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const lines: string[] = [''];
  for (const word of text.split(/\s+/)) {
    const current = lines[lines.length - 1];
    const joined = current ? `${current} ${word}` : word;
    if (joined.length <= maxCharsPerLine) {
      lines[lines.length - 1] = joined;
    } else if (!current) {
      lines[lines.length - 1] = word;
    } else {
      lines.push(word);
    }
  }
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, Math.max(1, maxCharsPerLine - 1))}…`;
  }
  return lines;
}
