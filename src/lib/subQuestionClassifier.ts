import { detectGeoContext, GeoDetection } from '../components/GeoGraphFigure';
import { AdaptiveWorkspaceProfile, analyzeQuestionWorkspace } from './geoWorkspaceProfile';

/* =========================================================================
   QED v2.0 Sub-Question Classifier & Composable Input Selector (1AP – 3AS)
   Analyzes any individual sub-question and returns:
   1. The exact Answer Primitive:
      - 'math_slot'    (Euclidean, fraction, interval, time, unit numeric, symbolic)
      - 'select_order' (tactile compare < > = ∈ ∉ ∥ ⊥, order chips, true/false)
      - 'grid_table'   (approximation/rounding, divisibility ✓/✗, variation/sign, proportionality, generic)
      - 'direct_svg'   (ONLY when drawing/plotting/constructing/shading is actually required)
   2. A single compact contextual symbol strip (5–8 symbols, strictly scoped to
      the active sub-question — NEVER geometry symbols on arithmetic items)
   3. Optional adaptive GeoGraphPad workspace profile for Direct-on-SVG mode
   ========================================================================= */

export type AnswerPrimitiveKind =
  | 'math_slot'
  | 'operations_list'
  | 'select_order'
  | 'grid_table'
  | 'structured_proof'
  | 'direct_svg';

export interface OperationItemSpec {
  id: string;
  index: number;
  expression: string;
  blankCount: number;
  unitHint?: string;
  compareChoices?: string[];
}

export type MathSlotVariant =
  | 'euclidean'
  | 'fraction'
  | 'interval'
  | 'time'
  | 'unit_numeric'
  | 'symbolic';

export interface ContextualSymbolKey {
  label: string;
  insert: string;
  titleAr?: string;
  back?: number;
}

export interface GridTableColumn {
  id: string;
  labelAr: string;
  isMath?: boolean;
  cellType: 'text' | 'check_x' | 'sign_var';
}

export interface GridTableRow {
  id: string;
  label: string;
  isMath?: boolean;
  lockedCells?: Record<string, string>;
}

export interface GridTablePreset {
  kind: 'approximation' | 'divisibility' | 'variation' | 'proportionality' | 'generic';
  titleAr: string;
  instructionAr: string;
  expressionExpr?: string;
  columns: GridTableColumn[];
  rows: GridTableRow[];
}

export interface SelectOrderConfig {
  mode: 'compare' | 'order' | 'tf';
  titleAr: string;
  choices: string[];
  pairs?: Array<{ id: string; left: string; right: string }>;
  items?: string[];
  directionLabelAr?: string;
}

export interface ProofCardConfig {
  titleAr: string;
  stage1LabelAr: string;
  stage1PlaceholderAr: string;
  stage2LabelAr: string;
  stage2PlaceholderAr: string;
  stage3LabelAr: string;
  stage3PlaceholderAr: string;
}

export interface DecompositionSpec {
  numberStr: string;
  templateExpr: string;
}

export interface SubQuestionClassification {
  primitive: AnswerPrimitiveKind;
  mathVariant: MathSlotVariant;
  contextualSymbols: ContextualSymbolKey[];
  suggestedUnits: string[];
  hasWordQuestion: boolean;
  wordQuestionHintAr?: string;
  euclideanHint?: { dividend: string; divisor: string } | null;
  tablePreset?: GridTablePreset;
  selectConfig?: SelectOrderConfig;
  proofConfig?: ProofCardConfig;
  operationItems?: OperationItemSpec[];
  decompositionSpec?: DecompositionSpec;
  isMultiQuantityWordProblem?: boolean;
  workspaceProfile: AdaptiveWorkspaceProfile;
  geoDetection: GeoDetection;
  shouldRenderPromptFigure: boolean;
}

const SYMBOL_SETS: Record<string, ContextualSymbolKey[]> = {
  euclidean: [
    { label: '=', insert: ' = ', titleAr: 'يساوي' },
    { label: '×', insert: ' × ', titleAr: 'ضرب' },
    { label: '+', insert: ' + ', titleAr: 'جمع' },
    { label: '÷', insert: ' ÷ ', titleAr: 'قسمة' },
    { label: ',', insert: ',', titleAr: 'فاصلة عشرية' },
    { label: '<', insert: ' < ', titleAr: 'أصغر من' },
    { label: '( )', insert: '()', back: 1, titleAr: 'أقواس' },
  ],
  arithmetic: [
    { label: '=', insert: ' = ', titleAr: 'يساوي' },
    { label: '+', insert: ' + ', titleAr: 'جمع' },
    { label: '−', insert: ' − ', titleAr: 'طرح' },
    { label: '×', insert: ' × ', titleAr: 'ضرب' },
    { label: '÷', insert: ' ÷ ', titleAr: 'قسمة' },
    { label: ',', insert: ',', titleAr: 'فاصلة عشرية' },
    { label: '( )', insert: '()', back: 1, titleAr: 'أقواس' },
  ],
  fraction: [
    { label: 'a/b', insert: '/', titleAr: 'كسر' },
    { label: '=', insert: ' = ', titleAr: 'يساوي' },
    { label: '+', insert: ' + ', titleAr: 'جمع' },
    { label: '−', insert: ' − ', titleAr: 'طرح' },
    { label: '×', insert: ' × ', titleAr: 'ضرب' },
    { label: '÷', insert: ' ÷ ', titleAr: 'قسمة' },
    { label: '( )', insert: '()', back: 1, titleAr: 'أقواس' },
  ],
  interval: [
    { label: '[', insert: '[', titleAr: 'مجال مغلق يساراً' },
    { label: ']', insert: ']', titleAr: 'مجال مغلق يميناً' },
    { label: ';', insert: ' ; ', titleAr: 'فاصل المجال' },
    { label: '∪', insert: ' ∪ ', titleAr: 'اتحاد' },
    { label: '−∞', insert: '−∞', titleAr: 'ناقص ما لا نهاية' },
    { label: '+∞', insert: '+∞', titleAr: 'زائد ما لا نهاية' },
    { label: '≤', insert: ' ≤ ', titleAr: 'أصغر أو يساوي' },
    { label: '≥', insert: ' ≥ ', titleAr: 'أكبر أو يساوي' },
  ],
  algebra: [
    { label: 'x', insert: 'x', titleAr: 'المجهول x' },
    { label: 'x²', insert: '²', titleAr: 'مربع' },
    { label: '√', insert: '√()', back: 1, titleAr: 'جذر تربيعي' },
    { label: '/', insert: '/', titleAr: 'كسر' },
    { label: '=', insert: ' = ', titleAr: 'يساوي' },
    { label: '+', insert: ' + ', titleAr: 'زائد' },
    { label: '−', insert: ' − ', titleAr: 'ناقص' },
    { label: '( )', insert: '()', back: 1, titleAr: 'أقواس' },
  ],
  calculus: [
    { label: 'x', insert: 'x', titleAr: 'المتغير x' },
    { label: 'x²', insert: '²', titleAr: 'مربع' },
    { label: 'eˣ', insert: 'e^', titleAr: 'أسية' },
    { label: 'ln', insert: 'ln()', back: 1, titleAr: 'لوغاريتم نيبيري' },
    { label: '√', insert: '√()', back: 1, titleAr: 'جذر تربيعي' },
    { label: '∞', insert: '∞', titleAr: 'ما لا نهاية' },
    { label: '/', insert: '/', titleAr: 'كسر' },
    { label: '=', insert: ' = ', titleAr: 'يساوي' },
  ],
  geometryText: [
    { label: '=', insert: ' = ', titleAr: 'يساوي' },
    { label: '°', insert: '°', titleAr: 'درجة' },
    { label: '⊥', insert: ' ⊥ ', titleAr: 'يعامد' },
    { label: '∥', insert: ' ∥ ', titleAr: 'يوازي' },
    { label: '∈', insert: ' ∈ ', titleAr: 'ينتمي' },
    { label: '∉', insert: ' ∉ ', titleAr: 'لا ينتمي' },
    { label: '√', insert: '√()', back: 1, titleAr: 'جذر' },
  ],
  time: [
    { label: 'h', insert: ' h ', titleAr: 'ساعة' },
    { label: 'min', insert: ' min ', titleAr: 'دقيقة' },
    { label: 's', insert: ' s', titleAr: 'ثانية' },
    { label: '+', insert: ' + ', titleAr: 'جمع' },
    { label: '−', insert: ' − ', titleAr: 'طرح' },
    { label: '=', insert: ' = ', titleAr: 'يساوي' },
  ],
  proof: [
    { label: '⇒', insert: ' ⇒ ', titleAr: 'يستلزم' },
    { label: '⇔', insert: ' ⇔ ', titleAr: 'يكافئ' },
    { label: '∈', insert: ' ∈ ', titleAr: 'ينتمي' },
    { label: '≤', insert: ' ≤ ', titleAr: 'أصغر أو يساوي' },
    { label: '≥', insert: ' ≥ ', titleAr: 'أكبر أو يساوي' },
    { label: '≠', insert: ' ≠ ', titleAr: 'لا يساوي' },
    { label: '∞', insert: '∞', titleAr: 'ما لا نهاية' },
  ],
};

/**
 * Fix 1 — Strict Physical/Currency Unit Detection.
 * NEVER matches standalone single letters (`m`, `g`, `h`, `s`, `a`, `L`) when
 * they appear as algebraic variables, function parameters (`f(x)=m`, `g(x)`),
 * or geometric labels (`[AB]`, `point A`).
 * Only returns a unit if:
 *   1. `explicitUnit` is defined in item schema, OR
 *   2. A leading digit immediately precedes a real unit, OR
 *   3. An unambiguous Arabic physical/currency unit word appears.
 */
export function extractSuggestedUnits(text: string, explicitUnit?: string): string[] {
  const found: string[] = [];
  const push = (u: string) => {
    const clean = u.trim();
    if (clean && !found.includes(clean)) found.push(clean);
  };

  if (explicitUnit && explicitUnit.trim()) {
    push(explicitUnit);
  }

  // 1. Multi-character / unambiguous physical & currency units strictly preceded by a digit
  const multiUnitRe =
    /\b\d+(?:[.,]\d+)?\s*(cm²|m²|dm²|km²|cm³|m³|dm³|km\/h|DA|km|hm|dam|dm|cm|mm|kg|hg|dag|dg|cg|mg|hL|daL|dL|cL|mL|min|ha|°|%)(?![A-Za-z²³])/g;
  let m: RegExpExecArray | null;
  while ((m = multiUnitRe.exec(text)) !== null) {
    push(m[1]);
  }

  // 2. Single-letter units STRICTLY requiring a leading digit (never bare `m`, `g`, `L`, `h`, `s`)
  const singleUnitRe = /\b\d+(?:[.,]\d+)?\s*(m|g|L|h|s)(?![A-Za-z²³])/g;
  while ((m = singleUnitRe.exec(text)) !== null) {
    push(m[1]);
  }

  // 3. Unambiguous full Arabic physical/currency unit words (never ambiguous single letters or `قطعة`)
  if (/سنتيمتر\s+مربع/.test(text)) push('cm²');
  else if (/سنتيمتر/.test(text)) push('cm');
  if (/متر\s+مربع/.test(text)) push('m²');
  if (/متر\s+مكعب/.test(text)) push('m³');
  if (/سنتيمتر\s+مكعب/.test(text)) push('cm³');
  if (/كيلومتر/.test(text)) push('km');
  if (/ميليمتر|مليمتر/.test(text)) push('mm');
  if (/كيلوغرام/.test(text)) push('kg');
  if (/(?<!كيلو)غرام/.test(text)) push('g');
  if (/ميليلتر|مليلتر/.test(text)) push('mL');
  else if (/سنتيلتر/.test(text)) push('cL');
  else if (/\bلتر(?:ا|اً|ات)?\b/.test(text)) push('L');
  if (/دينار|دج(?![أ-ي])/.test(text)) push('DA');
  if (/نسبة\s+مئوية/.test(text)) push('%');
  if (/(?:قيس|زاوية|الزاوية)[^.\n]{0,40}درجة|بالدرجات/.test(text)) push('°');

  return found.slice(0, 5);
}

function buildProofConfig(text: string, track: string): ProofCardConfig {
  const isHigh = /^[1-3]AS/i.test(track);
  const isTvi =
    isHigh &&
    /مبرهنة\s+القيم\s+المتوسطة|\bTVI\b|حلاً\s+وحيداً|حلا\s+وحيدا|تقبل\s+حلاً/.test(text);
  const isParametric =
    isHigh &&
    /مناقشة\s+بيانية|ناقش\s+بيانياً|ناقش\s+حسب\s+قيم\s+الوسيط|f\(x\)\s*=\s*m/.test(text);

  if (isTvi) {
    return {
      titleAr: 'بطاقة برهان مبرهنة القيم المتوسطة (TVI)',
      stage1LabelAr: '1. المعطيات والشروط (الاستمرارية والرتابة)',
      stage1PlaceholderAr: 'مثال: الدالة مستمرة ورتيبة تماماً على المجال [a ; b]، ونحسب f(a)×f(b) < 0...',
      stage2LabelAr: '2. الخاصية / المبرهنة الموظّفة',
      stage2PlaceholderAr: 'حسب مبرهنة القيم المتوسطة (TVI)...',
      stage3LabelAr: '3. الاستنتاج (وجود ووحدانية الحل α)',
      stage3PlaceholderAr: 'ومنه المعادلة تقبل حلاً وحيداً α في المجال المفتوح ]a ; b[...',
    };
  }

  if (isParametric) {
    return {
      titleAr: 'بطاقة المناقشة البيانية حسب قيم الوسيط',
      stage1LabelAr: '1. المعطيات وتأويل المعادلة بيانياً',
      stage1PlaceholderAr: 'حلول المعادلة هي فواصل نقط تقاطع (Cf) مع المستقيم ذي المعادلة y = ...',
      stage2LabelAr: '2. تقسيم المجالات والقيم الحدية للوسيط',
      stage2PlaceholderAr: 'نحدّد القيم الحدية للوسيط m (الذروة، المقاربات، المماسات)...',
      stage3LabelAr: '3. الاستنتاج / حالات المناقشة (عدد وإشارة الحلول)',
      stage3PlaceholderAr: 'من أجل m < ... لا توجد حلول؛ من أجل m = ... حل مضاعف؛ من أجل m > ...',
    };
  }

  return {
    titleAr: 'بطاقة البرهان والتعليل المنظّم',
    stage1LabelAr: isHigh ? '1. المعطيات والشروط' : '1. المعطيات',
    stage1PlaceholderAr: 'اذكر المعطيات الأساسية من نص التمرين...',
    stage2LabelAr: isHigh ? '2. الخاصية / المبرهنة' : '2. الخاصية أو المبرهنة',
    stage2PlaceholderAr: 'اذكر الخاصية أو المبرهنة أو القاعدة الموظّفة مع التطبيق...',
    stage3LabelAr: '3. الاستنتاج',
    stage3PlaceholderAr: 'اكتب النتيجة النهائية المطلوب إثباتها أو خلاصة التعليل...',
  };
}

function extractDivisionPair(text: string): { dividend: string; divisor: string } | null {
  const m = text.match(/(\d+(?:[.,]\d+)?)\s*(?:÷|\/|على)\s*(\d+(?:[.,]\d+)?)/);
  if (!m) return null;
  return { dividend: m[1], divisor: m[2] };
}

function extractAllDivisionPairs(text: string): Array<{ dividend: string; divisor: string }> {
  const out: Array<{ dividend: string; divisor: string }> = [];
  const seen = new Set<string>();
  const re = /(\d+(?:[.,]\d+)?)\s*(?:÷|\/)\s*(\d+(?:[.,]\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const key = `${m[1]}÷${m[2]}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ dividend: m[1], divisor: m[2] });
    }
  }
  return out;
}

function extractDecompositionSpec(text: string): DecompositionSpec | undefined {
  if (!/(?:التفكيك|المفكوك)\s+النموذجي/.test(text)) return undefined;
  const m = text.match(/\b(\d+(?:[.,]\d+)?)\b/);
  if (!m) return undefined;
  const numberStr = m[1];
  const [intPart, fracPart = ''] = numberStr.split(/[.,]/);
  const terms: string[] = [];

  for (let i = 0; i < intPart.length; i++) {
    const place = Math.pow(10, intPart.length - 1 - i);
    terms.push(`(... × ${place})`);
  }
  for (let k = 1; k <= fracPart.length; k++) {
    const decPlace = `0,${'0'.repeat(k - 1)}1`;
    terms.push(`(... × ${decPlace})`);
  }

  if (terms.length === 0) return undefined;
  return {
    numberStr,
    templateExpr: `${numberStr} = ${terms.join(' + ')}`,
  };
}

function buildDivisibilityTable(text: string): GridTablePreset {
  // Split around "على" to cleanly separate target numbers (rows) and divisors (columns)
  const splitIdx = text.indexOf('على');
  let rowNums: string[] = [];
  let colNums: string[] = [];

  if (splitIdx > 0) {
    const before = text.slice(0, splitIdx);
    const after = text.slice(splitIdx + 3);
    rowNums = (before.match(/\d{2,6}/g) || []).filter((v, i, a) => a.indexOf(v) === i);
    colNums = (after.match(/\d{1,2}/g) || []).filter((v, i, a) => a.indexOf(v) === i);
  } else {
    const allNums = (text.match(/\d+/g) || []).filter((v, i, a) => a.indexOf(v) === i);
    rowNums = allNums.filter((n) => Number(n) >= 12);
    colNums = allNums.filter((n) => Number(n) >= 2 && Number(n) <= 11);
  }

  if (rowNums.length === 0) rowNums = ['110', '2025', '512'];
  if (colNums.length === 0) colNums = ['2', '3', '4', '5', '9', '10'];

  return {
    kind: 'divisibility',
    titleAr: 'جدول قابلية القسمة',
    instructionAr: 'انقر على كل خانة للتبديل بين يقبل القسمة (✓) ولا يقبل (✗).',
    columns: colNums.map((d) => ({
      id: `d_${d}`,
      labelAr: d,
      isMath: true,
      cellType: 'check_x',
    })),
    rows: rowNums.map((n, idx) => ({
      id: `r_${idx}_${n}`,
      label: n,
      isMath: true,
    })),
  };
}

function buildApproximationTable(
  text: string,
  fullExerciseText?: string,
  subItems: string[] = []
): GridTablePreset {
  const combinedLocal = [text, ...subItems].join(' ');
  let divs = extractAllDivisionPairs(combinedLocal);
  if (divs.length === 0 && fullExerciseText) {
    divs = extractAllDivisionPairs(fullExerciseText);
  }
  const singleFallback = divs.length === 0 ? extractDivisionPair(combinedLocal) : null;
  if (singleFallback) {
    divs = [singleFallback];
  }

  const mentionsUnit = /إلى\s+الوحدة|للوحدة/.test(text);
  const precisionLabel = /0[.,]1|العُشر|عُشر/.test(text)
    ? 'إلى 0,1'
    : /0[.,]01|المئة/.test(text)
      ? 'إلى 0,01'
      : mentionsUnit
        ? 'إلى الوحدة'
        : 'إلى الوحدة';

  let rows: GridTableRow[];
  if (divs.length > 0) {
    rows = divs.map((d, idx) => ({
      id: `row_${idx}`,
      label: `${d.dividend} ÷ ${d.divisor}`,
      isMath: true,
    }));
  } else {
    // Check explicit subItems or decimal values listed in the prompt (e.g. 11,44 ؛ 315,51 ؛ 17,7)
    const decSource = subItems.length > 0 ? subItems.join(' ') : combinedLocal;
    const decs = (decSource.match(/\d+[.,]\d+/g) || [])
      .filter((v) => v !== '0,1' && v !== '0,01' && v !== '0.1' && v !== '0.01')
      .filter((v, i, a) => a.indexOf(v) === i);
    if (decs.length > 0) {
      rows = decs.slice(0, 6).map((num, idx) => ({
        id: `row_${idx}`,
        label: num,
        isMath: true,
      }));
    } else {
      rows = [
        {
          id: 'row_0',
          label: 'الحاصل',
          isMath: false,
        },
      ];
    }
  }

  return {
    kind: 'approximation',
    titleAr: `جدول الحصر والتقريب والمدوّر (${precisionLabel})`,
    instructionAr: `أنجز القسمة أولاً ثم أتمم خانات الحصر والقيم المقربة والمدوّر ${precisionLabel}.`,
    expressionExpr: divs.length === 1 ? `${divs[0].dividend} ÷ ${divs[0].divisor}` : undefined,
    columns: [
      { id: 'quotient', labelAr: 'الحاصل', cellType: 'text', isMath: false },
      { id: 'framing', labelAr: `الحصر ${precisionLabel}`, cellType: 'text', isMath: false },
      { id: 'floor', labelAr: 'بالنقصان', cellType: 'text', isMath: false },
      { id: 'ceil', labelAr: 'بالزيادة', cellType: 'text', isMath: false },
      { id: 'rounded', labelAr: `المدوّر ${precisionLabel}`, cellType: 'text', isMath: false },
    ],
    rows,
  };
}

function buildVariationTable(text: string): GridTablePreset {
  const isSignOnly = /جدول\s+الإشارة|إشارة/.test(text) && !/تغيرات/.test(text);
  const cols: GridTableColumn[] = [
    { id: 'c1', labelAr: '−∞ … x₁', isMath: true, cellType: 'sign_var' },
    { id: 'c2', labelAr: 'x₁', isMath: true, cellType: 'sign_var' },
    { id: 'c3', labelAr: 'x₁ … x₂', isMath: true, cellType: 'sign_var' },
    { id: 'c4', labelAr: 'x₂', isMath: true, cellType: 'sign_var' },
    { id: 'c5', labelAr: 'x₂ … +∞', isMath: true, cellType: 'sign_var' },
  ];
  const rows: GridTableRow[] = isSignOnly
    ? [{ id: 'sign', label: 'إشارة العبارة', isMath: false }]
    : [
        { id: 'deriv', label: "f'(x)", isMath: true },
        { id: 'var', label: 'f(x)', isMath: true },
      ];
  return {
    kind: 'variation',
    titleAr: isSignOnly ? 'جدول الإشارة' : 'جدول التغيّرات والإشارة',
    instructionAr: 'انقر على الخانات لتدوير الرموز (+ ، − ، 0 ، || ، ↗ ، ↘).',
    columns: cols,
    rows,
  };
}

function buildGenericTable(
  text: string,
  subItems: string[] = [],
  fullExerciseText = ''
): GridTablePreset {
  const src = `${text} ${subItems.join(' ')}`.trim();

  // 1. Arrow-based proportionality pairs: e.g. "5→160، 8→...، ...→480، 20→..."
  const arrowPairs: Array<{ top: string; bot: string }> = [];
  const arrowRe = /(\d+(?:[.,]\d+)?|\.{2,}|…|[a-zA-Z])\s*→\s*(\d+(?:[.,]\d+)?|\.{2,}|…|[a-zA-Z])/g;
  let am: RegExpExecArray | null;
  while ((am = arrowRe.exec(src)) !== null) {
    arrowPairs.push({ top: am[1], bot: am[2] });
  }
  if (arrowPairs.length >= 2) {
    const columns: GridTableColumn[] = arrowPairs.map((_, i) => ({
      id: `c${i}`,
      labelAr: `${i + 1}`,
      isMath: true,
      cellType: 'text',
    }));
    const r1Locks: Record<string, string> = {};
    const r2Locks: Record<string, string> = {};
    arrowPairs.forEach((p, i) => {
      if (!/^\.{2,}|…$/.test(p.top)) r1Locks[`c${i}`] = p.top;
      if (!/^\.{2,}|…$/.test(p.bot)) r2Locks[`c${i}`] = p.bot;
    });
    const isTrees = /أشجار|شجر/.test(src);
    return {
      kind: 'proportionality',
      titleAr: 'جدول التناسبية',
      instructionAr: 'أتمم الخانات الناقصة في جدول التناسبية.',
      columns,
      rows: [
        { id: 'r1', label: isTrees ? 'عدد الأشجار' : 'المقدار 1', isMath: false, lockedCells: r1Locks },
        { id: 'r2', label: isTrees ? 'كمية الماء (L)' : 'المقدار 2', isMath: false, lockedCells: r2Locks },
      ],
    };
  }

  // 2. Paired proportionality: "عدد الأقلام 5، 10، y مقابل الثمن 175، x، 525 DA"
  const pairedProp = /([^(:]+?)\s+([0-9a-zA-Z.,،\s]+?)\s+مقابل\s+([^):]+?)\s+([0-9a-zA-Z.,،\s]+?)(?:\s*DA)?[).]/.exec(src);
  if (pairedProp) {
    const label1 = pairedProp[1].replace(/^.*(?:جدول\s+التناسبية\s*\(?)/, '').trim() || 'الكمية';
    const vals1 = pairedProp[2].split(/[،,]+/).map((s) => s.trim()).filter(Boolean);
    const label2 = pairedProp[3].trim() || 'الثمن';
    const vals2 = pairedProp[4].split(/[،,]+/).map((s) => s.trim()).filter(Boolean);
    const colCount = Math.max(vals1.length, vals2.length);
    if (colCount >= 2) {
      const columns: GridTableColumn[] = Array.from({ length: colCount }, (_, i) => ({
        id: `c${i}`,
        labelAr: `${i + 1}`,
        isMath: true,
        cellType: 'text',
      }));
      const r1Locks: Record<string, string> = {};
      const r2Locks: Record<string, string> = {};
      for (let i = 0; i < colCount; i++) {
        if (vals1[i] && !/^[a-zA-Z]$/.test(vals1[i])) r1Locks[`c${i}`] = vals1[i];
        if (vals2[i] && !/^[a-zA-Z]$/.test(vals2[i])) r2Locks[`c${i}`] = vals2[i];
      }
      return {
        kind: 'proportionality',
        titleAr: 'جدول التناسبية',
        instructionAr: 'أوجد القيم المجهولة وأتمم جدول التناسبية.',
        columns,
        rows: [
          { id: 'r1', label: label1, isMath: false, lockedCells: r1Locks },
          { id: 'r2', label: /DA/.test(src) ? `${label2} (DA)` : label2, isMath: false, lockedCells: r2Locks },
        ],
      };
    }
  }

  // 3. Word-problem proportionality: "5 قطع بـ 250 DA: جد ثمن 4 قطع وعدد قطع بـ 1000 DA"
  const unitRateMatch = /(\d+)\s*قطع\s*بـ\s*(\d+)\s*DA/.exec(src);
  if (unitRateMatch) {
    const qty2 = /ثمن\s*(\d+)\s*قطع/.exec(src)?.[1];
    const price3 = /بـ\s*(\d+)\s*DA(?![^]*بـ\s*\d+\s*DA)/.exec(src)?.[1];
    const columns: GridTableColumn[] = [
      { id: 'c0', labelAr: '1', isMath: true, cellType: 'text' },
      { id: 'c1', labelAr: '2', isMath: true, cellType: 'text' },
      { id: 'c2', labelAr: '3', isMath: true, cellType: 'text' },
    ];
    return {
      kind: 'proportionality',
      titleAr: 'جدول التناسبية',
      instructionAr: 'أتمم جدول التناسبية أدناه.',
      columns,
      rows: [
        {
          id: 'r1',
          label: 'عدد القطع',
          isMath: false,
          lockedCells: { c0: unitRateMatch[1], ...(qty2 ? { c1: qty2 } : {}) },
        },
        {
          id: 'r2',
          label: 'الثمن (DA)',
          isMath: false,
          lockedCells: { c0: unitRateMatch[2], ...(price3 && price3 !== unitRateMatch[2] ? { c2: price3 } : {}) },
        },
      ],
    };
  }

  // 4. Ratio proportionality: "من النسبة 9/11" with unknowns a, b, c
  const ratioMatch = /النسبة\s*(\d+)\s*\/\s*(\d+)/.exec(src);
  if (ratioMatch && /تناسبية/.test(src)) {
    return {
      kind: 'proportionality',
      titleAr: 'جدول التناسبية',
      instructionAr: 'أكمل الجدول باستعمال معامل التناسبية.',
      columns: [
        { id: 'c0', labelAr: 'النسبة المرجعية', isMath: false, cellType: 'text' },
        { id: 'c1', labelAr: 'a', isMath: true, cellType: 'text' },
        { id: 'c2', labelAr: 'b', isMath: true, cellType: 'text' },
        { id: 'c3', labelAr: 'c', isMath: true, cellType: 'text' },
      ],
      rows: [
        { id: 'r1', label: 'السطر الأول', isMath: false, lockedCells: { c0: ratioMatch[1] } },
        { id: 'r2', label: 'السطر الثاني', isMath: false, lockedCells: { c0: ratioMatch[2] } },
      ],
    };
  }

  // 5. Angle classification table (e.g. 1AM: xOy = 45°, ABC = 125°, EFG = 180°)
  if (/جدول\s+الزوايا/.test(src)) {
    const anglePairs: Array<{ name: string; deg: string }> = [];
    const angRe = /\b([A-Za-z]{3})\s*=\s*(\d+(?:[.,]\d+)?°)/g;
    let m: RegExpExecArray | null;
    while ((m = angRe.exec(src)) !== null) {
      anglePairs.push({ name: m[1], deg: m[2] });
    }
    if (anglePairs.length > 0) {
      return {
        kind: 'generic',
        titleAr: 'جدول الزوايا',
        instructionAr: 'حدّد نوع كل زاوية حسب قيسها.',
        columns: [
          { id: 'sym', labelAr: 'الترميز', isMath: false, cellType: 'text' },
          { id: 'deg', labelAr: 'القيس', isMath: false, cellType: 'text' },
          { id: 'type', labelAr: 'النوع (حادة / قائمة / منفرجة / مستقيمة)', isMath: false, cellType: 'text' },
        ],
        rows: anglePairs.map((a, i) => ({
          id: `ang_${i}`,
          label: `${i + 1}`,
          isMath: true,
          lockedCells: { sym: a.name, deg: a.deg },
        })),
      };
    }
  }

  // 6. Slash-separated explicit headers: e.g. "(عشري / كسري / مفكوك نموذجي)"
  const slashHeadersMatch = /\(([^()]+\/[^()]+)\)/.exec(text);
  if (slashHeadersMatch && !/\d\s*\/\s*\d/.test(slashHeadersMatch[1])) {
    const hdrs = slashHeadersMatch[1].split('/').map((h) => h.trim()).filter(Boolean);
    if (hdrs.length >= 2) {
      const rowCount = Math.max(subItems.length, 3);
      return {
        kind: 'generic',
        titleAr: 'إتمام الجدول',
        instructionAr: 'أتمم كل سطر بالكتابة المناسبة.',
        columns: hdrs.map((h, i) => ({
          id: `c${i}`,
          labelAr: h,
          isMath: false,
          cellType: 'text',
        })),
        rows: Array.from({ length: rowCount }, (_, idx) => {
          const item = subItems[idx];
          const lockedCells: Record<string, string> = {};
          if (item) {
            if (/\+|×/.test(item)) lockedCells[`c${hdrs.length - 1}`] = item;
            else if (/\//.test(item)) lockedCells[hdrs.length >= 2 ? 'c1' : 'c0'] = item;
            else lockedCells['c0'] = item;
          }
          return {
            id: `r${idx}`,
            label: `${idx + 1}`,
            isMath: true,
            lockedCells,
          };
        }),
      };
    }
  }

  // 7. Conversion & framing table (e.g. 3AP: "5325 (m→km/m)، 4065 (g→kg/g)، 9876 (cL→L/cL): بالحروف، الحصر بين عشرتين، والتحويل")
  if (/بالحروف/.test(src) && /التحويل|الحصر/.test(src)) {
    const convRows: Array<{ num: string; target: string }> = [];
    const convRe = /(\d+)\s*\(([^)]+→[^)]+)\)/g;
    let cm: RegExpExecArray | null;
    while ((cm = convRe.exec(src)) !== null) {
      convRows.push({ num: cm[1], target: cm[2] });
    }
    if (convRows.length > 0) {
      return {
        kind: 'generic',
        titleAr: 'جدول القراءة والحصر والتحويل',
        instructionAr: 'أتمم الجدول بالكتابة بالحروف والحصر بين عشرتين متتاليتين والتحويل.',
        columns: [
          { id: 'words', labelAr: 'الكتابة بالحروف', isMath: false, cellType: 'text' },
          { id: 'frame', labelAr: 'الحصر بين عشرتين', isMath: false, cellType: 'text' },
          { id: 'conv', labelAr: 'التحويل', isMath: false, cellType: 'text' },
        ],
        rows: convRows.map((r, i) => ({
          id: `conv_${i}`,
          label: `${r.num} (${r.target})`,
          isMath: true,
        })),
      };
    }
  }

  // 8. Primary price table: "جدول الأسعار" / "جدول أسعار البضائع"
  if (/جدول\s*(?:ال)?أسعار|سجلها\s+في\s+الجدول/.test(src)) {
    const namedPrices: Array<{ name: string; price: string }> = [];
    const npRe = /([\u0600-\u06FF]+)\s*\(\s*(\d+)\s*DA\s*\)/g;
    let nm: RegExpExecArray | null;
    while ((nm = npRe.exec(src)) !== null) {
      namedPrices.push({ name: nm[1], price: `${nm[2]} DA` });
    }
    if (namedPrices.length >= 2) {
      return {
        kind: 'generic',
        titleAr: 'جدول الأسعار',
        instructionAr: 'سجّل سعر كل بضاعة في الخانة المناسبة.',
        columns: namedPrices.map((p, i) => ({
          id: `p${i}`,
          labelAr: p.name,
          isMath: false,
          cellType: 'text',
        })),
        rows: [{ id: 'price', label: 'السعر (DA)', isMath: false }],
      };
    }
  }

  // 9. Frequency / statistics table if fullExerciseText mentions التكرار
  if (/التكرار|الفئات|الجدول\s+الإحصائي/.test(fullExerciseText)) {
    return {
      kind: 'generic',
      titleAr: 'الجدول الإحصائي',
      instructionAr: 'أتمم خانات التكرار والتكرار النسبي.',
      columns: [
        { id: 'c1', labelAr: 'القيمة / الفئة', isMath: false, cellType: 'text' },
        { id: 'c2', labelAr: 'التكرار', isMath: false, cellType: 'text' },
        { id: 'c3', labelAr: 'التكرار النسبي', isMath: false, cellType: 'text' },
        { id: 'c4', labelAr: 'النسبة المئوية (%)', isMath: false, cellType: 'text' },
      ],
      rows: [
        { id: 'r1', label: '1', isMath: true },
        { id: 'r2', label: '2', isMath: true },
        { id: 'r3', label: 'المجموع', isMath: false },
      ],
    };
  }

  const isProp = /تناسبية|متناسب/.test(src);
  return {
    kind: isProp ? 'proportionality' : 'generic',
    titleAr: isProp ? 'جدول التناسبية' : 'إتمام الجدول',
    instructionAr: 'املأ الخانات الناقصة في الجدول أدناه.',
    columns: [
      { id: 'c1', labelAr: '1', isMath: true, cellType: 'text' },
      { id: 'c2', labelAr: '2', isMath: true, cellType: 'text' },
      { id: 'c3', labelAr: '3', isMath: true, cellType: 'text' },
      { id: 'c4', labelAr: '4', isMath: true, cellType: 'text' },
    ],
    rows: [
      { id: 'r1', label: isProp ? 'المقدار 1' : 'أ', isMath: false },
      { id: 'r2', label: isProp ? 'المقدار 2' : 'ب', isMath: false },
    ],
  };
}

function buildCompareOrOrder(text: string): SelectOrderConfig | null {
  if (/صحيح\s*(?:أم|أو)\s*خطأ|أجب\s+بصحيح\s+أو\s+خطأ/.test(text)) {
    return {
      mode: 'tf',
      titleAr: 'صحيح أم خطأ',
      choices: ['صحيح', 'خطأ'],
    };
  }

  if (
    /رتّب|رتب\s+(?:تصاعدياً|تنازلياً|الأعداد|الكسور)/.test(text) &&
    !/احسب|أحسب|مساحة|محيط|جد\s+الكسر|ثم\s+احسب/.test(text)
  ) {
    const desc = /تنازلي/.test(text);
    const matches =
      text.match(/[−+-]?\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?/g)?.filter((v, i, a) => a.indexOf(v) === i) ??
      [];
    if (matches.length >= 3 && matches.length <= 8) {
      return {
        mode: 'order',
        titleAr: desc ? 'رتّب تنازلياً (من الأكبر إلى الأصغر)' : 'رتّب تصاعدياً (من الأصغر إلى الأكبر)',
        choices: [],
        items: matches,
        directionLabelAr: desc ? 'من الأكبر ← إلى الأصغر' : 'من الأصغر ← إلى الأكبر',
      };
    }
  }

  const wantsJustification =
    /مع\s+التعليل|علّل|علل|برّر|برر|مع\s+التبرير|باتجاه\s+تغير|باستعمال\s+اتجاه/.test(text);
  const wantsCompare =
    /ضع\s+(?:الرمز|الإشارة|العلامة)|قارن\s+بين|أكمل\s+بالرمز|اختر\s+الرمز/.test(text) &&
    !wantsJustification &&
    !/احسب|أنجز|برهن|جدول/.test(text);
  if (wantsCompare) {
    const isMembership = /∈|∉|ينتمي/.test(text);
    const isParallel = /∥|⊥|متوازي|متعامد/.test(text);
    const choices = isMembership ? ['∈', '∉'] : isParallel ? ['∥', '⊥'] : ['<', '=', '>'];
    // Extract one or more complete pairs (supporting parentheses, powers, and decimal-comma fractions like 1/3,2)
    const operandPat = '(?:\\([^()]+\\)[²³]?|[−+-]?\\d+(?:[.,]\\d+)?(?:\\/\\d+(?:[.,]\\d+)?)?[²³]?)';
    const pairRe = new RegExp(
      `(?<![\\d.,/])(${operandPat})(?![\\d.,/])\\s*(?:و\\s+|؛\\s*|\\.\\.\\.\\s*)(?<![\\d.,/])(${operandPat})(?![\\d.,/])`,
      'g'
    );
    const pairs: Array<{ id: string; left: string; right: string }> = [];
    let pm: RegExpExecArray | null;
    while ((pm = pairRe.exec(text)) !== null) {
      pairs.push({ id: `p${pairs.length}`, left: pm[1].trim(), right: pm[2].trim() });
    }
    return {
      mode: 'compare',
      titleAr: 'اختر الرمز المناسب للمقارنة',
      choices,
      pairs: pairs.length > 0 ? pairs : [{ id: 'p0', left: 'الطرف الأول', right: 'الطرف الثاني' }],
    };
  }

  return null;
}

const BLANK_TOKEN_RE = /\.{2,}|…|_{2,}/g;

function countBlanksInExpr(expr: string): number {
  const m = expr.match(BLANK_TOKEN_RE);
  return m ? m.length : 0;
}

function detectUnitAfterBlank(expr: string): string | undefined {
  const m = expr.match(/(?:\.{2,}|…|_{2,})\s*(km²|km|hm|dam|dm²|dm³|dm|cm²|cm³|cm|mm|m²|m³|m|kg|hg|dag|dg|cg|mg|g|hL|daL|dL|cL|mL|ml|cl|dl|L|min|h|s|DA|q)(?![A-Za-z])/);
  return m ? m[1] : undefined;
}

function buildOperationItems(
  subItems: string[],
  localText: string
): OperationItemSpec[] | null {
  // Determine if the sub-question asks to fill comparison/geometry symbols per operation
  const isCompareLead =
    /قارن|ضع\s+(?:الرمز|الإشارة|العلامة)|أكمل\s+ب(?:الرمز|ـ)/.test(localText);
  const compareChoices = isCompareLead
    ? /∈|∉|⊥|\/\/|∥/.test(localText)
      ? [
          '∈',
          '∉',
          '⊥',
          '∥',
          ...(/نصف\s+قطر/.test(localText) ? ['نصف قطر'] : []),
          ...(/(?<!نصف\s)قطر/.test(localText) ? ['قطر'] : []),
          ...(/وتر/.test(localText) ? ['وتر'] : []),
        ]
      : /متوازي|متعامد/.test(localText)
        ? ['متوازيان', 'متعامدان', 'غير متوازيين']
        : ['<', '=', '>']
    : undefined;

  if (subItems.length >= 2) {
    return subItems.map((expr, idx) => {
      const blankCount = countBlanksInExpr(expr);
      const itemCompare =
        compareChoices && (blankCount > 0 || !/=/.test(expr)) ? compareChoices : undefined;
      return {
        id: `op-${idx}`,
        index: idx,
        expression: expr,
        blankCount,
        unitHint: blankCount === 1 ? detectUnitAfterBlank(expr) : undefined,
        compareChoices: itemCompare,
      };
    });
  }

  // Even for a single-line fill-in-the-blank prompt with multiple blanks (e.g. "للمكعب ... رؤوس، و ... وجوه")
  if (subItems.length === 1 && countBlanksInExpr(subItems[0]) >= 1) {
    const expr = subItems[0];
    const blankCount = countBlanksInExpr(expr);
    return [
      {
        id: 'op-0',
        index: 0,
        expression: expr,
        blankCount,
        unitHint: blankCount === 1 ? detectUnitAfterBlank(expr) : undefined,
        compareChoices: compareChoices && !/=/.test(expr) ? compareChoices : undefined,
      },
    ];
  }

  // Inline fill-in-the-blank without colon split (e.g. "أكمل: MA = ...cm، MB = ...cm" or single equation with ...)
  const inlineBlanks = countBlanksInExpr(localText);
  if (inlineBlanks >= 1 && !/جدول|ارسم|أنشئ/.test(localText)) {
    return [
      {
        id: 'op-0',
        index: 0,
        expression: localText,
        blankCount: inlineBlanks,
        unitHint: inlineBlanks === 1 ? detectUnitAfterBlank(localText) : undefined,
        compareChoices: compareChoices && !/=/.test(localText) ? compareChoices : undefined,
      },
    ];
  }

  return null;
}

/**
 * Classifies an active sub-question and selects the exact QED v2.0 composable
 * answer primitive + contextual symbol strip.
 */
export function classifySubQuestion(params: {
  subText: string;
  subItems?: string[];
  sharedIntro?: string;
  fullExerciseText?: string;
  domainAr?: string;
  track?: string;
  hasFigure?: boolean;
  actionVerbAr?: string;
  isMultiPart?: boolean;
  explicitUnit?: string;
}): SubQuestionClassification {
  const {
    subText,
    subItems = [],
    sharedIntro = '',
    fullExerciseText = '',
    domainAr = '',
    track = '',
    hasFigure = false,
    actionVerbAr = '',
    isMultiPart = false,
    explicitUnit,
  } = params;

  const localText = subText.trim();
  const fullText = [sharedIntro, localText].filter(Boolean).join('\n');
  const exerciseContext = fullExerciseText || fullText;
  const isHigh = /^[1-3]AS/i.test(track);
  const isPrimary = /^[1-5]AP$/i.test(track);

  const geoDetection = detectGeoContext(
    isMultiPart ? localText : fullText,
    /هندسة|أشكال|فضاء/.test(domainAr) ? 'GEO' : undefined,
    hasFigure && !isMultiPart,
    actionVerbAr
  );

  const workspaceProfile = analyzeQuestionWorkspace({
    statementAr: isMultiPart ? `${sharedIntro || ''} ${localText}`.trim() : fullText,
    domainAr,
    track,
    hasFigure: hasFigure && !isMultiPart,
    actionVerbAr,
    detection: geoDetection,
  });

  const suggestedUnits = extractSuggestedUnits(localText, explicitUnit);

  // 1. Check GRID TABLE COMPOSER first (divisibility, approximation/rounding, variation/sign, generic table)
  const isDivisibilityTable =
    /قابلية\s+القسمة|جدول\s+قابلية|يقبل\s+القسمة/.test(localText) &&
    (/جدول|أتمم|أكمل|على\s+2|على\s*2/.test(localText) || (localText.match(/\d+/g)?.length ?? 0) >= 5);

  // Guard strictly against `بالمدور` / `بالمدوّر` (with a compass!) so 2AM-4AM compass constructions NEVER become rounding tables
  const isApproximationTable =
    !/(?:بالمدوّر|بالمدور|ارسم|أنشئ|أنجز\s+مثيلاً)/.test(localText) &&
    /(?:جدول\s+الحصر|الحصر\s+والتقريب|القيم(?:ة)?\s+المقربة|التقريب\s+بالنقصان|(?<![بـ])المدوّر|(?<![بـ])المدور\s+(?:إلى|للوحدة))/.test(
      localText
    );

  const isVariationTable =
    /جدول\s+(?:التغيرات|التغيّرات|الإشارة)|شكّل\s+جدول\s+(?:تغيرات|إشارة)/.test(localText);

  const isGenericTable =
    /أتمم\s+الجدول|أكمل\s+الجدول|انقل\s+وأتمم\s+الجدول|جدول\s+التناسبية|جدول\s+الزوايا|جدول\s*(?:ال)?أسعار|سجلها\s+في\s+الجدول/.test(
      localText
    );

  if (isDivisibilityTable) {
    return {
      primitive: 'grid_table',
      mathVariant: 'unit_numeric',
      contextualSymbols: SYMBOL_SETS.arithmetic,
      suggestedUnits: [],
      hasWordQuestion: false,
      tablePreset: buildDivisibilityTable(localText),
      workspaceProfile,
      geoDetection,
      shouldRenderPromptFigure: false,
    };
  }

  if (isApproximationTable) {
    return {
      primitive: 'grid_table',
      mathVariant: 'unit_numeric',
      contextualSymbols: SYMBOL_SETS.euclidean,
      suggestedUnits: [],
      hasWordQuestion: false,
      tablePreset: buildApproximationTable(localText, exerciseContext, subItems),
      workspaceProfile,
      geoDetection,
      shouldRenderPromptFigure: false,
    };
  }

  if (isVariationTable) {
    return {
      primitive: 'grid_table',
      mathVariant: 'symbolic',
      contextualSymbols: SYMBOL_SETS.calculus,
      suggestedUnits: [],
      hasWordQuestion: false,
      tablePreset: buildVariationTable(localText),
      workspaceProfile,
      geoDetection,
      shouldRenderPromptFigure: false,
    };
  }

  if (isGenericTable) {
    return {
      primitive: 'grid_table',
      mathVariant: 'unit_numeric',
      contextualSymbols: SYMBOL_SETS.arithmetic,
      suggestedUnits: [],
      hasWordQuestion: false,
      tablePreset: buildGenericTable(localText, subItems, exerciseContext),
      workspaceProfile,
      geoDetection,
      shouldRenderPromptFigure: false,
    };
  }

  // 2. Check DIRECT-ON-SVG WORKSPACE (ONLY when actual drawing / plotting / geometric construction / shading is requested)
  const explicitDrawAction =
    /ارسم|أنشئ|علّم\s+(?:النقط|على|الفواصل)|علم\s+على|انقل\s+رسم|مثّل\s+بيانياً|التمثيل\s+البياني|التّمثيل\s+البياني|لوّن\s+(?:الكسر|الجزء)|أعمدة\s+بيانية|مدرج\s+تكراري|على\s+المرصوفة|على\s+مستقيم\s+مدر|في\s+معلم\s+متعامد|نظير(?:ة)?\s+الشكل|بالمدور|بالمنقلة|بالكوس/.test(
      localText
    );
  const pureArithmeticGuard =
    /القسمة\s+الإقليدية|أنجز\s+(?:القسمة|العمليات|العملية)|احسب\s+(?:ما\s+يلي|العبارة|المجموع|الفرق|الجداء|PGCD|القاسم)|اختزل|انشر\s+وبسّط|حلّل\s+العبارة/.test(
      localText
    );

  if (explicitDrawAction && !pureArithmeticGuard) {
    const isGeoDomain = /هندسة|أشكال|معلم|زاوية|مثلث|دائرة|شعاع|مرصوفة|تناظر/.test(
      `${localText} ${domainAr}`
    );
    return {
      primitive: 'direct_svg',
      mathVariant: 'symbolic',
      contextualSymbols: isGeoDomain ? SYMBOL_SETS.geometryText : SYMBOL_SETS.algebra,
      suggestedUnits,
      hasWordQuestion: false,
      workspaceProfile: { ...workspaceProfile, isDrawingFocused: true },
      geoDetection,
      shouldRenderPromptFigure: geoDetection.kind !== 'none',
    };
  }

  // 2.5. Check PER-OPERATION LIST COMPOSER (each direct operation or fill-in-the-blank gets its own answer input underneath)
  const operationItems = buildOperationItems(subItems, localText);
  if (operationItems && operationItems.length > 0) {
    const opCombined = [localText, ...subItems].join(' ');
    const isOpFraction = /\/|كسر|اختزل/.test(opCombined);
    const isOpAlgebra = /معادلة|انشر|بسّط|حلّل|√|x\b|y\b/.test(opCombined);
    const isOpGeo = /∈|∉|⊥|∥|\/\/|زاوية|مثلث|مستقيم/.test(opCombined);
    const isOpTime = /\bh\b|\bmin\b|سا|دقيقة/.test(opCombined);
    const contextualSymbols = isOpGeo
      ? SYMBOL_SETS.geometryText
      : isOpTime
        ? SYMBOL_SETS.time
        : isOpAlgebra
          ? SYMBOL_SETS.algebra
          : isOpFraction
            ? SYMBOL_SETS.fraction
            : SYMBOL_SETS.arithmetic;

    return {
      primitive: 'operations_list',
      mathVariant: isOpAlgebra ? 'symbolic' : 'unit_numeric',
      contextualSymbols,
      suggestedUnits,
      hasWordQuestion: false,
      operationItems,
      workspaceProfile,
      geoDetection,
      shouldRenderPromptFigure: geoDetection.kind !== 'none' && isOpGeo,
    };
  }

  // 3. Check SELECT / ORDER BOARD (compare, order chips, true/false)
  const selectConfig = buildCompareOrOrder(localText);
  if (selectConfig) {
    return {
      primitive: 'select_order',
      mathVariant: 'unit_numeric',
      contextualSymbols: SYMBOL_SETS.arithmetic,
      suggestedUnits,
      hasWordQuestion: false,
      selectConfig,
      workspaceProfile,
      geoDetection,
      shouldRenderPromptFigure: false,
    };
  }

  // 3.5. Check STRUCTURED PROOF / TVI / JUSTIFICATION / PARAMETRIC DISCUSSION
  // Strictly reserved for geometric or theorem-based deductive proofs (Thales, Pythagoras,
  // vectors, circles, TVI, induction, parametric discussion). NEVER apply the 3-stage
  // geometry proof frame ("1. المعطيات / 2. الخاصية أو المبرهنة / 3. الاستنتاج") to a
  // 1-line parity check ("برّر دون حساب", "أوليان فيما بينهما") or direct numerical
  // calculation ("بيّن أن A عدد طبيعي", "بيّن أن A = ...").
  const isShortArithmeticCheck =
    /دون\s+حساب|أوليان\s+فيما\s+بينهما|عدد\s+(?:طبيعي|ناطق|صحيح|عشري)|عدد\s+أولي|يساوي\s+\d|تساوي\s+\d|النشر|التحليل|التبسيط|المتطابقة|القسمة\s+الإقليدية|أنجز\s+(?:القسمة|العمليات)/.test(
      localText
    );
  const hasDeductiveTheoremDomain =
    /زاوية|مثلث|طالس|فيثاغورس|دائرة|مماس|متوازي|متعامد|∥|⊥|\/\/|شعاع|استقامية|منتصف|معين|مستطيل|مربع|دوران|انسحاب|مبرهنة|TVI|مناقشة\s+بيانية|ناقش\s+بيانياً|ناقش\s+حسب\s+قيم\s+الوسيط|f\(x\)\s*=\s*m|استمرارية|رتيبة|حلاً\s+وحيداً|مقارب|بالتراجع|متتالية\s+(?:حسابية|هندسية)/i.test(
      localText
    );
  const isProofOrDiscussion =
    !isPrimary &&
    !isShortArithmeticCheck &&
    hasDeductiveTheoremDomain &&
    /برهن|أثبت|بيّن|بين\s+أن|علّل|برّر|مبرهنة\s+القيم\s+المتوسطة|\bTVI\b|مناقشة\s+بيانية|ناقش\s+بيانياً|ناقش\s+حسب\s+قيم\s+الوسيط|f\(x\)\s*=\s*m/i.test(
      localText
    );

  if (isProofOrDiscussion) {
    const isGeoProof = /زاوية|مثلث|طالس|فيثاغورس|دائرة|متوازي|متعامد|∥|⊥|\/\/|شعاع|استقامية|منتصف|معين|مستطيل|مربع|دوران|انسحاب/.test(
      localText
    );
    return {
      primitive: 'structured_proof',
      mathVariant: 'symbolic',
      contextualSymbols: isGeoProof ? SYMBOL_SETS.geometryText : SYMBOL_SETS.proof,
      suggestedUnits: [],
      hasWordQuestion: false,
      proofConfig: buildProofConfig(localText, track),
      workspaceProfile,
      geoDetection,
      shouldRenderPromptFigure: geoDetection.kind !== 'none' && (isGeoProof || geoDetection.functions.length > 0 || hasFigure),
    };
  }

  // 4. Default: MATH SLOT INPUT (pick exact specialized variant)
  const isEuclidean =
    /القسمة\s+الإقليدية|قسمة\s+إقليدية|الحاصل\s+والباقي|اكتب\s+المساواة\s+المعبّرة/.test(localText);

  if (isEuclidean) {
    const hasWordQuestion = /هل\s+|كم\s+لكل|فكم\s+|ما\s+هو\s+نصيب|؟/.test(localText);
    return {
      primitive: 'math_slot',
      mathVariant: 'euclidean',
      contextualSymbols: SYMBOL_SETS.euclidean,
      suggestedUnits,
      hasWordQuestion,
      wordQuestionHintAr: hasWordQuestion ? 'إجابة المسألة والتعليل المختصر' : undefined,
      euclideanHint: extractDivisionPair(localText),
      workspaceProfile,
      geoDetection,
      shouldRenderPromptFigure: false,
    };
  }

  const isTime =
    /المدّة|المدة\s+الزمنية|الساعة|توقيت|ساعة\s+و|دقيقة|\d+\s*h\s*\d+\s*min|\d+\s*سا/.test(localText) &&
    !/دالة|معادلة/.test(localText);
  if (isTime) {
    return {
      primitive: 'math_slot',
      mathVariant: 'time',
      contextualSymbols: SYMBOL_SETS.time,
      suggestedUnits: ['h', 'min', 's'],
      hasWordQuestion: false,
      workspaceProfile,
      geoDetection,
      shouldRenderPromptFigure: false,
    };
  }

  const isInterval =
    /مجال|المجال|متراجحة|مجموعة\s+التعريف|مجموعة\s+الحلول|حصر\s+العدد|\]\s*[^[\]]+;/.test(localText) &&
    !isPrimary;
  if (isInterval) {
    return {
      primitive: 'math_slot',
      mathVariant: 'interval',
      contextualSymbols: SYMBOL_SETS.interval,
      suggestedUnits: [],
      hasWordQuestion: false,
      workspaceProfile,
      geoDetection,
      shouldRenderPromptFigure: geoDetection.kind !== 'none',
    };
  }

  const isFraction =
    /كسر\s+غير\s+قابل\s+للاختزال|اختزل\s+الكسر|على\s+شكل\s+كسر|احسب\s+الكسر|اكتب\s+على\s+شكل\s+كسر/.test(
      localText
    );
  if (isFraction) {
    return {
      primitive: 'math_slot',
      mathVariant: 'fraction',
      contextualSymbols: SYMBOL_SETS.fraction,
      suggestedUnits,
      hasWordQuestion: false,
      workspaceProfile,
      geoDetection,
      shouldRenderPromptFigure: false,
    };
  }

  const isCalculus =
    isHigh && /نهاية|مشتقة|أصلية|تكامل|ln|exp|e\^|أسية|لوغاريتم|متتالية|حد\s+عام/.test(localText);
  const isAlgebra =
    /معادلة|انشر|بسّط|حلّل|متطابقة|دالة|جذر|√|نطّق|مقام|ناطق|\/|PGCD|PPCM|x|y|عبارة\s+حرفية/.test(
      localText
    );
  const isGeometryCalc =
    /زاوية|مثلث|طالس|فيثاغورس|دائرة|مساحة|محيط|حجم|قطعة|طول|شعاع|معلم|مستقيم/.test(localText);

  const mathVariant: MathSlotVariant =
    isCalculus || isAlgebra ? 'symbolic' : suggestedUnits.length > 0 ? 'unit_numeric' : 'symbolic';

  const contextualSymbols = isCalculus
    ? SYMBOL_SETS.calculus
    : isGeometryCalc
      ? SYMBOL_SETS.geometryText
      : isAlgebra
        ? SYMBOL_SETS.algebra
        : SYMBOL_SETS.arithmetic;

  const shouldRenderPromptFigure =
    geoDetection.kind !== 'none' && (isGeometryCalc || geoDetection.functions.length > 0 || hasFigure);

  const decompositionSpec = extractDecompositionSpec(localText);
  const isMultiQuantityWordProblem =
    /(?:احسب|أوجد|جد)\s+[^.\n]{0,80}(?:،|و\s*(?:التكلفة|المساحة|الباقي|المتبقي|المصاريف|استنتج|الكمية|كل\s+حصة|المحيط|السعر|نسبته|بعديها|ثمن|نصيب|القنطار|الهكتار|الآر))/.test(
      localText
    ) ||
    /(?:ثم\s+بالـ|ثم\s+استنتج|واشرح|ونسبته\s+المئوية|والسعر\s+الجديد|اشترى|يحتاج|خزان|قطعة|واجهة|تكلفة|مبلغ|كم\s+تبقى|بعديها)/.test(
      localText
    );

  return {
    primitive: 'math_slot',
    mathVariant,
    contextualSymbols,
    suggestedUnits,
    hasWordQuestion: false,
    decompositionSpec,
    isMultiQuantityWordProblem,
    workspaceProfile,
    geoDetection,
    shouldRenderPromptFigure,
  };
}
