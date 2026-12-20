import rawGraph from '../data/curriculumGraph.json';

export type DomainCode = 'NUM' | 'GEO' | 'MEA' | 'DAT';
export type StreamCode = 'ALL' | 'SE' | 'M' | 'TM' | 'GE' | 'LP';

export interface SkillNode {
  id: string;
  g: string;
  u: number;
  n: number;
  t: 'atomic' | 'composite' | string;
  d: DomainCode;
  name: string;
  desc: string;
  st?: StreamCode;
  so?: number;
  ka?: number[];
  ks?: number[];
}

export interface SkillEdge {
  s: string;
  t: string;
  w?: 'n' | 'c' | string;
}

export type ActivityTuple = [string, string, string]; // [typeAr, bodyAr, hintsPipe]
export type StepTuple = [number, number, string, string, string]; // [phase, mins, phaseLabelAr, refAr, detailAr]
export type GradeTuple = [string, string, string]; // [code, labelAr, hex]

interface RawCurriculumGraph {
  D: {
    nodes: SkillNode[];
    edges: SkillEdge[];
  };
  ACT: ActivityTuple[];
  STP: StepTuple[];
  GR: GradeTuple[];
}

const typedGraph = rawGraph as unknown as RawCurriculumGraph;

export const SKILL_NODES: SkillNode[] = typedGraph.D.nodes;
export const SKILL_EDGES: SkillEdge[] = typedGraph.D.edges;
export const ACTIVITIES: ActivityTuple[] = typedGraph.ACT;
export const LESSON_STEPS: StepTuple[] = typedGraph.STP;
export const GRADES_META: GradeTuple[] = typedGraph.GR;

export const GRADE_ORDER = [
  '1AP', '2AP', '3AP', '4AP', '5AP',
  '1AM', '2AM', '3AM', '4AM',
  '1AS', '2AS', '3AS',
] as const;

export const GRADE_INDEX: Record<string, number> = Object.fromEntries(
  GRADE_ORDER.map((g, i) => [g, i])
);

export const GRADE_LABELS_AR: Record<string, string> = {
  '1AP': 'السنة الأولى ابتدائي',
  '2AP': 'السنة الثانية ابتدائي',
  '3AP': 'السنة الثالثة ابتدائي',
  '4AP': 'السنة الرابعة ابتدائي',
  '5AP': 'السنة الخامسة ابتدائي',
  '1AM': 'السنة الأولى متوسط',
  '2AM': 'السنة الثانية متوسط',
  '3AM': 'السنة الثالثة متوسط',
  '4AM': 'السنة الرابعة متوسط (BEM)',
  '1AS': 'السنة الأولى ثانوي (ج.م.ع.ت)',
  '2AS': 'السنة الثانية ثانوي',
  '3AS': 'السنة الثالثة ثانوي (البكالوريا BAC)',
};

export const DOMAIN_META: Record<
  DomainCode,
  { code: DomainCode; fullCode: string; labelAr: string; shortAr: string; colorLight: string; colorDark: string }
> = {
  NUM: {
    code: 'NUM',
    fullCode: 'DOM-NUM',
    labelAr: 'الأعداد والحساب',
    shortAr: 'الأعداد',
    colorLight: '#6C22A6',
    colorDark: '#C084FC',
  },
  GEO: {
    code: 'GEO',
    fullCode: 'DOM-GEO',
    labelAr: 'الفضاء والهندسة',
    shortAr: 'الهندسة',
    colorLight: '#0F6CBD',
    colorDark: '#60A5FA',
  },
  MEA: {
    code: 'MEA',
    fullCode: 'DOM-MEA',
    labelAr: 'المقادير والقياس',
    shortAr: 'القياس',
    colorLight: '#7C3AED',
    colorDark: '#C9A0F0',
  },
  DAT: {
    code: 'DAT',
    fullCode: 'DOM-DAT',
    labelAr: 'تنظيم المعطيات والدوال',
    shortAr: 'الدوال والمعطيات',
    colorLight: '#A16207',
    colorDark: '#FBBF24',
  },
};

export const STREAM_META: Record<
  StreamCode,
  { code: StreamCode; labelAr: string; coeff: number; durationMin: number; points: number }
> = {
  ALL: { code: 'ALL', labelAr: 'جذع مشترك / عام', coeff: 2, durationMin: 60, points: 20 },
  SE: { code: 'SE', labelAr: 'علوم تجريبية', coeff: 5, durationMin: 180, points: 20 },
  M: { code: 'M', labelAr: 'رياضيات', coeff: 7, durationMin: 240, points: 20 },
  TM: { code: 'TM', labelAr: 'تقني رياضي', coeff: 6, durationMin: 210, points: 20 },
  GE: { code: 'GE', labelAr: 'تسيير واقتصاد', coeff: 5, durationMin: 180, points: 20 },
  LP: { code: 'LP', labelAr: 'آداب وفلسفة ولغات', coeff: 2, durationMin: 120, points: 20 },
};

export const NODE_BY_ID: Map<string, SkillNode> = new Map(
  SKILL_NODES.map((n) => [n.id, n])
);

// Build adjacency maps once
export const PREREQS_MAP: Map<string, SkillEdge[]> = new Map();
export const UNLOCKS_MAP: Map<string, SkillEdge[]> = new Map();

for (const n of SKILL_NODES) {
  PREREQS_MAP.set(n.id, []);
  UNLOCKS_MAP.set(n.id, []);
}
for (const e of SKILL_EDGES) {
  PREREQS_MAP.get(e.t)?.push(e);
  UNLOCKS_MAP.get(e.s)?.push(e);
}

export function getSkillAncestors(skillId: string): Set<string> {
  const seen = new Set<string>();
  const stack = (PREREQS_MAP.get(skillId) ?? []).map((e) => e.s);
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (!seen.has(cur)) {
      seen.add(cur);
      for (const e of PREREQS_MAP.get(cur) ?? []) {
        stack.push(e.s);
      }
    }
  }
  return seen;
}

export function getSkillDescendants(skillId: string): Set<string> {
  const seen = new Set<string>();
  const stack = (UNLOCKS_MAP.get(skillId) ?? []).map((e) => e.t);
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (!seen.has(cur)) {
      seen.add(cur);
      for (const e of UNLOCKS_MAP.get(cur) ?? []) {
        stack.push(e.t);
      }
    }
  }
  return seen;
}

export function getNodeActivities(node: SkillNode): Array<{
  kind: string;
  body: string;
  hints: string[];
}> {
  return (node.ka ?? [])
    .map((idx) => ACTIVITIES[idx])
    .filter(Boolean)
    .map(([kind, body, hintsPipe]) => ({
      kind,
      body,
      hints: hintsPipe ? hintsPipe.split('|').map((s) => s.trim()).filter(Boolean) : [],
    }));
}

export function getNodeSteps(node: SkillNode): Array<{
  phase: number;
  minutes: number;
  phaseLabel: string;
  ref: string;
  detail: string;
}> {
  return (node.ks ?? [])
    .map((idx) => LESSON_STEPS[idx])
    .filter(Boolean)
    .map(([phase, minutes, phaseLabel, ref, detail]) => ({
      phase,
      minutes,
      phaseLabel,
      ref,
      detail,
    }));
}

/**
 * Deterministic concentric orbital layout for all 284 skills across 12 grade rings.
 * Grouping nodes by (grade, domain/stream) around each ring keeps prerequisites
 * spatially coherent and prevents overlapping without frame-jitter.
 */
export interface PositionedNode {
  node: SkillNode;
  x: number;
  y: number;
  radius: number;
  ringRadius: number;
  angle: number;
  degree: number;
}

export interface SectorLayout {
  domain: DomainCode;
  labelAr: string;
  startAngle: number;
  endAngle: number;
  midAngle: number;
  count: number;
  palette: {
    wedgeLight: string;
    wedgeDark: string;
    orbHighlight: string;
    orbMid: string;
    orbDeep: string;
    orbRing: string;
    stroke: string;
  };
}

export interface OrbitalLayout {
  nodes: PositionedNode[];
  byId: Map<string, PositionedNode>;
  rings: Array<{ grade: string; labelAr: string; radius: number; count: number }>;
  sectors: SectorLayout[];
  outerRadius: number;
  innerRadius: number;
}

let cachedLayout: OrbitalLayout | null = null;

/**
 * Proportional 4-domain radial atlas layout:
 * - Clean vertical spine gap at 12-o'clock (-90°) for the 1AP..3AS grade axis labels.
 * - Clockwise from right of 12-o'clock:
 *   NUM (Amber-Copper, right half) -> GEO (Emerald-Teal, bottom-left) ->
 *   MEA (Sapphire-Cobalt, mid-left) -> DAT (Ruby-Garnet, top-left).
 * - Skills stay strictly inside their domain wedge so prerequisite curves sweep organically outward.
 */
export function getOrbitalLayout(): OrbitalLayout {
  if (cachedLayout) return cachedLayout;

  const SECTOR_ORDER: DomainCode[] = ['NUM', 'GEO', 'MEA', 'DAT'];
  const SECTOR_PALETTES: Record<DomainCode, SectorLayout['palette']> = {
    NUM: {
      wedgeLight: '#F7EFE4',
      wedgeDark: 'rgba(180, 108, 42, 0.11)',
      orbHighlight: '#FCD299',
      orbMid: '#B96B1E',
      orbDeep: '#5C2E09',
      orbRing: '#D98E38',
      stroke: '#8A4B12',
    },
    GEO: {
      wedgeLight: '#EBF4F0',
      wedgeDark: 'rgba(20, 134, 104, 0.12)',
      orbHighlight: '#9DF0DA',
      orbMid: '#18886E',
      orbDeep: '#093D32',
      orbRing: '#2BB594',
      stroke: '#0F5E4C',
    },
    MEA: {
      wedgeLight: '#EEF1F8',
      wedgeDark: 'rgba(42, 104, 198, 0.12)',
      orbHighlight: '#A8CBFF',
      orbMid: '#245EC4',
      orbDeep: '#0F2A61',
      orbRing: '#4C89EE',
      stroke: '#1A4491',
    },
    DAT: {
      wedgeLight: '#F8EEF1',
      wedgeDark: 'rgba(190, 48, 86, 0.12)',
      orbHighlight: '#FBB4C8',
      orbMid: '#B82952',
      orbDeep: '#580D24',
      orbRing: '#DF4E76',
      stroke: '#8C1B3C',
    },
  };

  // Count per domain to allocate proportional wedge spans (with comfortable minimums)
  const domainCounts: Record<DomainCode, number> = { NUM: 0, GEO: 0, MEA: 0, DAT: 0 };
  for (const n of SKILL_NODES) {
    domainCounts[n.d] = (domainCounts[n.d] ?? 0) + 1;
  }

  const spineGapRad = (14 * Math.PI) / 180; // 12-o'clock grade-axis corridor
  const interSectorGapRad = (4.5 * Math.PI) / 180;
  const totalUsableRad = Math.PI * 2 - spineGapRad - interSectorGapRad * (SECTOR_ORDER.length - 1);

  // Weight slightly with sqrt blend so smaller domains (DAT/MEA) remain generous & legible
  const rawWeights: Record<DomainCode, number> = {
    NUM: domainCounts.NUM * 0.88,
    GEO: domainCounts.GEO * 1.08,
    MEA: Math.max(domainCounts.MEA * 1.32, 34),
    DAT: Math.max(domainCounts.DAT * 1.15, 36),
  };
  const sumW = SECTOR_ORDER.reduce((a, d) => a + rawWeights[d], 0);

  let cursor = -Math.PI / 2 + spineGapRad / 2;
  const sectors: SectorLayout[] = [];
  const sectorByDomain = new Map<DomainCode, SectorLayout>();

  SECTOR_ORDER.forEach((domain, idx) => {
    const span = (rawWeights[domain] / sumW) * totalUsableRad;
    const startAngle = cursor;
    const endAngle = cursor + span;
    const midAngle = (startAngle + endAngle) / 2;
    const sec: SectorLayout = {
      domain,
      labelAr: DOMAIN_META[domain].labelAr,
      startAngle,
      endAngle,
      midAngle,
      count: domainCounts[domain],
      palette: SECTOR_PALETTES[domain],
    };
    sectors.push(sec);
    sectorByDomain.set(domain, sec);
    cursor = endAngle + (idx < SECTOR_ORDER.length - 1 ? interSectorGapRad : 0);
  });

  const STREAM_ORDER: Record<string, number> = {
    M: 0,
    TM: 1,
    SE: 2,
    GE: 3,
    LP: 4,
  };

  const innerRadius = 92;
  const rings: Array<{ grade: string; labelAr: string; radius: number; count: number }> = [];
  const positioned: PositionedNode[] = [];
  const byId = new Map<string, PositionedNode>();

  GRADE_ORDER.forEach((grade, gIdx) => {
    const baseR = innerRadius + 34 + gIdx * 50 + (grade === '3AS' ? 24 : 0);
    const gradeNodes = SKILL_NODES.filter((n) => n.g === grade);
    rings.push({
      grade,
      labelAr: GRADE_LABELS_AR[grade] ?? grade,
      radius: baseR,
      count: gradeNodes.length,
    });

    // Place each domain's nodes cleanly inside its dedicated angular sector
    for (const domain of SECTOR_ORDER) {
      const sec = sectorByDomain.get(domain)!;
      const group = gradeNodes
        .filter((n) => n.d === domain)
        .sort((a, b) => {
          if (grade === '3AS') {
            const sa = STREAM_ORDER[a.st ?? 'SE'] ?? 9;
            const sb = STREAM_ORDER[b.st ?? 'SE'] ?? 9;
            if (sa !== sb) return sa - sb;
          }
          return a.n - b.n;
        });

      if (group.length === 0) continue;

      const pad = Math.min(0.065, (sec.endAngle - sec.startAngle) * 0.14);
      const a0 = sec.startAngle + pad;
      const a1 = sec.endAngle - pad;
      const span = Math.max(0.01, a1 - a0);

      group.forEach((node, idx) => {
        // Center single nodes in the wedge, evenly distribute multiple nodes
        const t = group.length === 1 ? 0.5 : idx / (group.length - 1);
        // Subtle ring-to-ring phase stagger so nodes never stack into rigid spokes
        const stagger = group.length > 2 ? ((gIdx % 2) * 0.014 - 0.007) : 0;
        const angle = a0 + Math.min(1, Math.max(0, t + stagger)) * span;

        // Gentle radial stagger on very dense outer arcs (e.g. 3AS NUM) to prevent orb collision
        const arcLengthPerNode = (span * baseR) / Math.max(1, group.length);
        const radialOffset =
          arcLengthPerNode < 26
            ? idx % 3 === 0
              ? -12
              : idx % 3 === 1
                ? 12
                : 0
            : arcLengthPerNode < 36
              ? idx % 2 === 0
                ? -7
                : 7
              : 0;

        const r = baseR + radialOffset;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        const degree =
          (PREREQS_MAP.get(node.id)?.length ?? 0) + (UNLOCKS_MAP.get(node.id)?.length ?? 0);
        const radius = Math.min(11.5, Math.max(6.8, 6.8 + Math.sqrt(degree) * 1.15));

        const p: PositionedNode = {
          node,
          x,
          y,
          radius,
          ringRadius: baseR,
          angle,
          degree,
        };
        positioned.push(p);
        byId.set(node.id, p);
      });
    }
  });

  const outerRadius = (rings[rings.length - 1]?.radius ?? 680) + 52;
  cachedLayout = { nodes: positioned, byId, rings, sectors, outerRadius, innerRadius };
  return cachedLayout;
}

/** Realistic simulated student mastery profile for 4AM BEM demo */
export function buildDefaultDemoMastery(): { student: string; mastery: Record<string, number> } {
  const mastery: Record<string, number> = {};
  for (const n of SKILL_NODES) {
    const gi = GRADE_INDEX[n.g] ?? 0;
    if (gi <= 4) {
      // Primary: strong mastery with 2 subtle foundational gaps
      mastery[n.id] = n.id === '5AP-011' || n.id === '4AP-008' ? 0.55 : 0.88;
    } else if (gi <= 7) {
      // 1AM-3AM: mostly mastered, key algebra/sign gaps
      if (['3AM-002', '3AM-007', '3AM-011', '2AM-009'].includes(n.id)) {
        mastery[n.id] = 0.32;
      } else if (n.d === 'GEO') {
        mastery[n.id] = 0.78;
      } else {
        mastery[n.id] = 0.72;
      }
    } else if (gi === 8) {
      // 4AM: active learning frontier
      if (['4AM-007', '4AM-003', '4AM-012'].includes(n.id)) {
        mastery[n.id] = 0.28;
      } else if (n.n <= 6) {
        mastery[n.id] = 0.62;
      } else {
        mastery[n.id] = 0.45;
      }
    }
  }
  return { student: 'أمين بن علي · 4AM (نموذج تجريبي)', mastery };
}

export interface MasteryGraphAnalysis {
  direct: Record<string, number>;
  effective: Record<string, number>;
  rootGaps: Set<string>;
  readyNext: Set<string>;
  masteredCount: number;
  inProgressCount: number;
  gapCount: number;
}

/**
 * Normalizes a student mastery map and classifies:
 * - Root Gaps: skills < 0.45 whose prerequisites are either unassessed or >= 0.45
 * - Ready Next: skills < 0.70 whose direct prerequisites are all mastered (>= 0.70)
 */
export function analyzeMasteryGraph(rawMastery: Record<string, number>): MasteryGraphAnalysis {
  const direct: Record<string, number> = {};
  for (const [id, val] of Object.entries(rawMastery || {})) {
    const n = Number(val);
    if (!Number.isNaN(n)) {
      direct[id] = Math.max(0, Math.min(1, n > 1 ? n / 100 : n));
    }
  }

  const effective: Record<string, number> = { ...direct };

  // Gentle prerequisite propagation for unassessed nodes whose children were mastered
  for (const node of SKILL_NODES) {
    if (effective[node.id] == null) {
      const unlocks = UNLOCKS_MAP.get(node.id) ?? [];
      const masteredChildren = unlocks.filter((e) => (direct[e.t] ?? 0) >= 0.8);
      if (masteredChildren.length > 0) {
        effective[node.id] = 0.78;
      }
    }
  }

  const rootGaps = new Set<string>();
  const readyNext = new Set<string>();
  let masteredCount = 0;
  let inProgressCount = 0;
  let gapCount = 0;

  for (const node of SKILL_NODES) {
    const score = effective[node.id];
    if (score != null) {
      if (score >= 0.7) masteredCount++;
      else if (score >= 0.45) inProgressCount++;
      else gapCount++;
    }

    const prereqs = PREREQS_MAP.get(node.id) ?? [];
    if (score != null && score < 0.45) {
      const hasWeakPrereq = prereqs.some((e) => {
        const ps = effective[e.s];
        return ps != null && ps < 0.45;
      });
      if (!hasWeakPrereq) {
        rootGaps.add(node.id);
      }
    }

    if ((score == null || score < 0.7) && prereqs.length > 0) {
      const allPrereqsReady = prereqs.every((e) => (effective[e.s] ?? 0) >= 0.7);
      if (allPrereqsReady) {
        readyNext.add(node.id);
      }
    }
  }

  return {
    direct,
    effective,
    rootGaps,
    readyNext,
    masteredCount,
    inProgressCount,
    gapCount,
  };
}

export interface ClassStudentRecord {
  id: string;
  name: string;
  mastery: Record<string, number>;
}

export interface ClassSkillStats {
  skill: SkillNode;
  mean: number;
  bins: [number, number, number, number, number]; // [0-20, 20-40, 40-60, 60-80, 80-100]
  strugglingCount: number;
  downstreamImpact: number;
  priorityScore: number;
}

export interface ClassAnalyticsReport {
  grade: string;
  classLabel: string;
  studentCount: number;
  classAverage: number;
  skillStats: Map<string, ClassSkillStats>;
  bottlenecks: ClassSkillStats[];
  studentsAtRisk: Array<{
    student: ClassStudentRecord;
    average: number;
    weakestSkill: SkillNode | null;
    weakCount: number;
  }>;
}

const ALGERIAN_STUDENT_NAMES = [
  'أمين بن علي',
  'مريم بوزيد',
  'يوسف بلقاسم',
  'سارة منصوري',
  'إياد قاسمي',
  'لينا حداد',
  'آدم شريف',
  'نور الهدى زروقي',
  'ريان مرابط',
  'إيناس بوعلام',
  'محمد لمين طاهر',
  'ياسمين خالدي',
  'وسيم بركات',
  'آية دحماني',
  'أنس عيساوي',
  'شيماء بن يحيى',
  'طارق صالحي',
  'ملاك بن عمر',
  'عبد الرحمان تواتي',
  'دعاء مزياني',
  'بلال حمدي',
  'هبة كمال',
  'إلياس معزوز',
  'كنزة بوبكر',
];

function seededHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/** Deterministic 24-student classroom generator for any grade (1AP..3AS) */
export function simulateClassForGrade(grade: string): {
  classLabel: string;
  grade: string;
  students: ClassStudentRecord[];
} {
  const gIdx = GRADE_INDEX[grade] ?? 8;
  const relevantSkills = SKILL_NODES.filter((n) => {
    const ni = GRADE_INDEX[n.g] ?? 0;
    return ni === gIdx || ni === Math.max(0, gIdx - 1);
  });

  // Identify 3 realistic bottleneck skills in the target grade
  const gradeSkills = SKILL_NODES.filter((n) => n.g === grade);
  const bottleneckIds = new Set(
    gradeSkills
      .slice()
      .sort((a, b) => getSkillDescendants(b.id).size - getSkillDescendants(a.id).size)
      .slice(0, 3)
      .map((s) => s.id)
  );

  const students: ClassStudentRecord[] = ALGERIAN_STUDENT_NAMES.map((name, sIdx) => {
    // Student baseline ability spreads realistically across 0.36 .. 0.94
    const baseAbility = 0.4 + ((sIdx * 17 + gIdx * 7) % 24) / 42;
    const mastery: Record<string, number> = {};
    for (const sk of relevantSkills) {
      const noise = (seededHash(`${grade}-${sIdx}-${sk.id}`) - 0.5) * 0.28;
      const isBottleneck = bottleneckIds.has(sk.id);
      const isPrevGrade = sk.g !== grade;
      let val = baseAbility + noise + (isPrevGrade ? 0.14 : 0) - (isBottleneck ? 0.24 : 0);
      val = Math.round(Math.max(0.08, Math.min(0.98, val)) * 100) / 100;
      mastery[sk.id] = val;
    }
    return {
      id: `STU-${grade}-${String(sIdx + 1).padStart(2, '0')}`,
      name,
      mastery,
    };
  });

  return {
    classLabel: `قسم ${grade} — الفوج 1 (${students.length} تلميذاً)`,
    grade,
    students,
  };
}

export function computeClassAnalytics(
  students: ClassStudentRecord[],
  grade: string,
  classLabel?: string
): ClassAnalyticsReport {
  const gradeSkills = SKILL_NODES.filter((n) => n.g === grade);
  const skillStats = new Map<string, ClassSkillStats>();
  let totalSum = 0;
  let totalCount = 0;

  for (const sk of gradeSkills) {
    const bins: [number, number, number, number, number] = [0, 0, 0, 0, 0];
    let sum = 0;
    let cnt = 0;
    let struggling = 0;

    for (const stu of students) {
      const raw = stu.mastery[sk.id];
      if (raw == null) continue;
      const v = raw > 1 ? raw / 100 : raw;
      sum += v;
      cnt++;
      if (v < 0.5) struggling++;
      const bi = Math.min(4, Math.max(0, Math.floor(v * 5)));
      bins[bi]++;
    }

    const mean = cnt > 0 ? sum / cnt : 0;
    if (cnt > 0) {
      totalSum += mean;
      totalCount++;
    }
    const downstreamImpact = getSkillDescendants(sk.id).size;
    // Priority combines how many students struggle and how many future skills depend on it
    const priorityScore = (1 - mean) * (1 + Math.log2(downstreamImpact + 2));

    skillStats.set(sk.id, {
      skill: sk,
      mean,
      bins,
      strugglingCount: struggling,
      downstreamImpact,
      priorityScore,
    });
  }

  const bottlenecks = [...skillStats.values()]
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .slice(0, 6);

  const studentsAtRisk = students
    .map((stu) => {
      let sum = 0;
      let cnt = 0;
      let weakCount = 0;
      let weakest: { sk: SkillNode; v: number } | null = null;
      for (const sk of gradeSkills) {
        const raw = stu.mastery[sk.id];
        if (raw == null) continue;
        const v = raw > 1 ? raw / 100 : raw;
        sum += v;
        cnt++;
        if (v < 0.5) weakCount++;
        if (!weakest || v < weakest.v) weakest = { sk, v };
      }
      return {
        student: stu,
        average: cnt > 0 ? sum / cnt : 0,
        weakestSkill: weakest?.sk ?? null,
        weakCount,
      };
    })
    .sort((a, b) => a.average - b.average);

  return {
    grade,
    classLabel: classLabel || `قسم ${grade} (${students.length} تلميذاً)`,
    studentCount: students.length,
    classAverage: totalCount > 0 ? totalSum / totalCount : 0,
    skillStats,
    bottlenecks,
    studentsAtRisk,
  };
}

export interface ParentReportData {
  studentName: string;
  masteredCount: number;
  inProgressCount: number;
  gapCount: number;
  totalTracked: number;
  strongestDomain: { code: DomainCode; labelAr: string; pct: number } | null;
  weakestDomain: { code: DomainCode; labelAr: string; pct: number } | null;
  gradeProgress: Array<{
    grade: string;
    labelAr: string;
    total: number;
    mastered: number;
    pct: number;
  }>;
  focusNext: Array<{
    skill: SkillNode;
    score: number | null;
    reasonAr: string;
    homeTipAr: string;
  }>;
}

export function computeParentReport(
  studentName: string,
  rawMastery: Record<string, number>
): ParentReportData {
  const analysis = analyzeMasteryGraph(rawMastery);

  const domainScores: Array<{ code: DomainCode; labelAr: string; pct: number }> = (
    ['NUM', 'GEO', 'MEA', 'DAT'] as DomainCode[]
  )
    .map((code) => {
      const nodes = SKILL_NODES.filter((n) => n.d === code && analysis.effective[n.id] != null);
      if (nodes.length === 0) return null;
      const avg =
        nodes.reduce((acc, n) => acc + (analysis.effective[n.id] ?? 0), 0) / nodes.length;
      return {
        code,
        labelAr: DOMAIN_META[code].labelAr,
        pct: Math.round(avg * 100),
      };
    })
    .filter((x): x is { code: DomainCode; labelAr: string; pct: number } => x !== null)
    .sort((a, b) => b.pct - a.pct);

  const gradeProgress = GRADE_ORDER.map((g) => {
    const list = SKILL_NODES.filter((n) => n.g === g);
    const mastered = list.filter((n) => (analysis.effective[n.id] ?? 0) >= 0.7).length;
    return {
      grade: g,
      labelAr: GRADE_LABELS_AR[g] ?? g,
      total: list.length,
      mastered,
      pct: list.length > 0 ? Math.round((mastered / list.length) * 100) : 0,
    };
  });

  // Top 3 focus next: prioritize root gaps first, then ready-next skills
  const focusCandidates: Array<{ skill: SkillNode; score: number | null; reasonAr: string }> = [];

  for (const id of analysis.rootGaps) {
    const sk = NODE_BY_ID.get(id);
    if (sk) {
      focusCandidates.push({
        skill: sk,
        score: analysis.effective[id] ?? null,
        reasonAr: 'فجوة جذرية ينبغي تثبيتها قبل الانتقال لما بعدها',
      });
    }
  }
  for (const id of analysis.readyNext) {
    if (focusCandidates.some((f) => f.skill.id === id)) continue;
    const sk = NODE_BY_ID.get(id);
    if (sk) {
      focusCandidates.push({
        skill: sk,
        score: analysis.effective[id] ?? null,
        reasonAr: 'جاهز لتعلّمها الآن (جميع المتطلبات القبلية مكتسبة)',
      });
    }
  }

  const focusNext = focusCandidates.slice(0, 3).map((item) => {
    const acts = getNodeActivities(item.skill);
    const tip =
      acts[0]?.body ||
      `خصّص 10 دقائق في المنزل لتطبيق مثالين بسيطين على «${item.skill.name}» ومناقشة الخطوات شفهياً.`;
    return {
      ...item,
      homeTipAr: tip,
    };
  });

  return {
    studentName,
    masteredCount: analysis.masteredCount,
    inProgressCount: analysis.inProgressCount,
    gapCount: analysis.gapCount,
    totalTracked: analysis.masteredCount + analysis.inProgressCount + analysis.gapCount,
    strongestDomain: domainScores[0] ?? null,
    weakestDomain: domainScores.length > 1 ? domainScores[domainScores.length - 1] : null,
    gradeProgress,
    focusNext,
  };
}

/** Computes the longest prerequisite dependency chain across the 12-year Algerian curriculum */
export function getLongestPrerequisiteChain(): SkillNode[] {
  const memo = new Map<string, string[]>();
  const dfs = (id: string, visiting: Set<string>): string[] => {
    if (memo.has(id)) return memo.get(id)!;
    if (visiting.has(id)) return [id];
    visiting.add(id);
    let best: string[] = [];
    for (const edge of UNLOCKS_MAP.get(id) ?? []) {
      const sub = dfs(edge.t, visiting);
      if (sub.length > best.length) best = sub;
    }
    visiting.delete(id);
    const res = [id, ...best];
    memo.set(id, res);
    return res;
  };

  let longest: string[] = [];
  for (const n of SKILL_NODES) {
    const chain = dfs(n.id, new Set());
    if (chain.length > longest.length) longest = chain;
  }
  return longest.map((id) => NODE_BY_ID.get(id)!).filter(Boolean);
}

