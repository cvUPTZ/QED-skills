// ============================================================================
// QED Official Algerian Annual Curriculum Pacing Map (1AP–3AS)
// Single Source of Truth for Trimester Alignment (T1 / T2 / T3) & PACING_MISMATCH
// ============================================================================

export type CurriculumTerm = 'T1' | 'T2' | 'T3';

/**
 * Official Algerian trimester-to-unit progression across all 20 QED tracks.
 * T1 = الفصل الأول (Sept–Dec), T2 = الفصل الثاني (Jan–Mar), T3 = الفصل الثالث (Apr–Jun).
 */
export const OFFICIAL_TRACK_TERM_UNITS: Record<string, Record<CurriculumTerm, number[]>> = {
  // Primary (الابتدائي)
  '1AP': { T1: [1, 2], T2: [3, 4], T3: [4, 5] },
  '2AP': { T1: [1, 2], T2: [2, 3], T3: [3, 4] },
  '3AP': { T1: [1, 2], T2: [2, 3], T3: [3, 4] },
  '4AP': { T1: [1, 2], T2: [2, 3], T3: [3, 4] },
  '5AP': { T1: [1, 2], T2: [2, 3], T3: [3, 4] },
  // Middle (المتوسط)
  '1AM': { T1: [1, 2, 3], T2: [4, 5, 6], T3: [6, 7, 8] },
  '2AM': { T1: [1, 2, 3], T2: [3, 4, 5], T3: [5, 6, 7] },
  '3AM': { T1: [1, 2, 3], T2: [3, 4, 5], T3: [5, 6, 7] },
  '4AM': { T1: [1, 2], T2: [3, 4, 5], T3: [5, 6, 7] },
  // High School (الثانوي)
  '1AS-L': { T1: [1, 2], T2: [2, 3], T3: [3, 4] },
  // 1AS-ST: T1 = Numbers/Primes/Powers + Order/Intervals/Bounds/AbsValue (NO cos/sin yet)
  // T2 = General & Reference Functions + Unit Circle (cos/sin) + Quadratics + Vectors/Lines
  // T3 = Plane/Space Geometry + Descriptive Statistics & Sampling
  '1AS-ST': { T1: [1, 2], T2: [3, 4, 6], T3: [4, 5, 7] },
  '2AS-GE': { T1: [1, 2], T2: [3, 4], T3: [5, 6] },
  '2AS-LP': { T1: [1, 2], T2: [3, 4], T3: [4, 5] },
  '2AS-MT': { T1: [1, 2], T2: [2, 3], T3: [3, 4] },
  '2AS-SCI': { T1: [1, 2], T2: [3, 4, 5], T3: [5, 6, 7] },
  '3AS-GE': { T1: [1, 2], T2: [3, 4], T3: [5, 6] },
  '3AS-LP': { T1: [1, 2], T2: [2, 3], T3: [3, 4] },
  '3AS-M': { T1: [1, 2, 3], T2: [4, 5, 6], T3: [6, 7, 8] },
  '3AS-SE': { T1: [1, 2], T2: [3, 4, 5], T3: [5, 6, 7] },
  '3AS-TM': { T1: [1, 2], T2: [3, 4, 5], T3: [5, 6, 7] },
};

export interface TopicPacingRule {
  trackPattern: RegExp;
  forbiddenInTerms: CurriculumTerm[];
  topicRegex: RegExp;
  topicLabelAr: string;
}

/**
 * Topic-level annual progression guards (catches premature content even if tagged with an earlier unit).
 */
export const TOPIC_PACING_RULES: TopicPacingRule[] = [
  {
    trackPattern: /^1AS-ST$/i,
    forbiddenInTerms: ['T1'],
    topicRegex: /(?:الدائرة\s+المثلثية|\bcos\s*\(|\bsin\s*\(|راديان|π\s*\/\s*[2346])/iu,
    topicLabelAr: 'الدائرة المثلثية والدوال cos/sin (مقرّرة بدءاً من الفصل 2 في 1AS-ST)',
  },
  {
    trackPattern: /^1AS-ST$/i,
    forbiddenInTerms: ['T1'],
    topicRegex: /(?:التباين\s*\(?V\)?|الانحراف\s+المعياري|تذبذب\s+العينات)/iu,
    topicLabelAr: 'الإحصاء المتقدم وتذبذب العينات (مقرّر في الفصل 3 في 1AS-ST)',
  },
  {
    trackPattern: /^4AM$/i,
    forbiddenInTerms: ['T1'],
    topicRegex: /(?:الدالة\s+الخطية|الدالة\s+التآلفية|جملة\s+معادلتين|التكرار\s+المجمع|الانسحاب\s+الذي\s+شعاعه)/iu,
    topicLabelAr: 'الدوال وجمل المعادلات والأشعة والإحصاء (مقرّرة بدءاً من الفصل 2 في 4AM)',
  },
  {
    trackPattern: /^3AS-(?:SE|M|TM)$/i,
    forbiddenInTerms: ['T1'],
    topicRegex: /(?:التكامل\s+بالتجزئة|دالة\s+أصلية|الأعداد\s+المركبة|الشكل\s+الأسي|الاحتمالات\s+الشرطية)/iu,
    topicLabelAr: 'التكامل والأعداد المركبة والاحتمالات (مقرّرة بدءاً من الفصل 2 في 3AS)',
  },
];

export function normalizeTermCode(raw: unknown): CurriculumTerm | null {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'T1' || s === '1') return 'T1';
  if (s === 'T2' || s === '2') return 'T2';
  if (s === 'T3' || s === '3') return 'T3';
  return null;
}

/**
 * Infers the earliest official trimester in which a given `(track, unit)` is taught.
 */
export function inferUnitPrimaryTerm(track: string, unit: number): CurriculumTerm {
  const map = OFFICIAL_TRACK_TERM_UNITS[track];
  if (map) {
    if (map.T1.includes(unit)) return 'T1';
    if (map.T2.includes(unit)) return 'T2';
    if (map.T3.includes(unit)) return 'T3';
  }
  if (unit <= 2) return 'T1';
  if (unit <= 4) return 'T2';
  return 'T3';
}

/**
 * Returns the cumulative units taught up to and including `term` (since T2 exams can spiral T1 skills,
 * while T1 diagnostics must NEVER leak T2/T3 units).
 */
export function getCumulativeAllowedUnits(track: string, term: CurriculumTerm): Set<number> | null {
  const map = OFFICIAL_TRACK_TERM_UNITS[track];
  if (!map) return null;
  const allowed = new Set<number>(map.T1);
  if (term === 'T2' || term === 'T3') {
    for (const u of map.T2) allowed.add(u);
  }
  if (term === 'T3') {
    for (const u of map.T3) allowed.add(u);
  }
  return allowed;
}

export interface PacingCheckResult {
  ok: boolean;
  reasonAr?: string;
  evidence?: string;
}

/**
 * Checks whether a diagnostic step's `(track, term, unit, statementAr)` obeys the
 * official Algerian annual progression (التدرّج السنوي الرسمي).
 */
export function checkStepPacingAlignment(input: {
  track: string;
  unit: number;
  term?: string | null;
  statementAr?: string;
}): PacingCheckResult {
  const term = normalizeTermCode(input.term);
  if (!term) return { ok: true };

  const allowedUnits = getCumulativeAllowedUnits(input.track, term);
  if (allowedUnits && Number.isFinite(input.unit) && input.unit > 0 && !allowedUnits.has(input.unit)) {
    const primaryTerm = inferUnitPrimaryTerm(input.track, input.unit);
    return {
      ok: false,
      reasonAr: `عدم توافق مع التدرّج السنوي: الوحدة ${input.unit} في مسار ${input.track} مقرّرة بدءاً من ${primaryTerm} ولا يجوز إدراجها في تشخيص ${term}.`,
      evidence: `track=${input.track}, term=${term}, unit=${input.unit} (expected >= ${primaryTerm})`,
    };
  }

  const text = String(input.statementAr || '');
  if (text) {
    for (const rule of TOPIC_PACING_RULES) {
      if (rule.trackPattern.test(input.track) && rule.forbiddenInTerms.includes(term)) {
        const match = text.match(rule.topicRegex);
        if (match) {
          return {
            ok: false,
            reasonAr: `محتوى سابق لأوانه في ${term} (${input.track}): ${rule.topicLabelAr}.`,
            evidence: match[0],
          };
        }
      }
    }
  }

  return { ok: true };
}
