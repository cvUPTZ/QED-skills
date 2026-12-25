import { GeoDetection } from '../components/GeoGraphFigure';

/* =========================================================================
   Adaptive Drawing & Construction Workspace Profiler (1AP – 3AS)
   Inspects ANY Algerian math question (or sub-question) + grade track and
   adapts the drawing workspace automatically:
   - Paper/board type (Coordinate plane, Squared grid, Graduated number line,
     Drafting geometry sheet with live ruler/protractor, Isometric 3D sheet,
     First-quadrant Statistics/Chart sheet)
   - Axis scale & bounds fitted to the real numbers/points in the prompt
   - Student-level tool palette (simple for 1AP–5AP, geometric/vector/angle
     tools for 1AM–4AM, function & asymptote plotter for 1AS–3AS)
   - Optional reference overlay (pre-extracted points, asymptotes, symmetry
     axis) so the student never wastes time re-copying givens
   ========================================================================= */

export type AdaptiveBoardType =
  | 'plane'
  | 'grid'
  | 'geometry'
  | 'numberline'
  | 'isometric'
  | 'stats';

export type AdaptiveToolId =
  | 'point'
  | 'segment'
  | 'line'
  | 'vector'
  | 'circle'
  | 'polygon'
  | 'angle'
  | 'rightangle'
  | 'bar'
  | 'pen';

export interface AdaptiveWorkspaceProfile {
  /** Recommended paper board for this exact question/sub-question */
  recommendedBoard: AdaptiveBoardType;
  /** Ordered list of boards most relevant to this grade/question */
  availableBoards: AdaptiveBoardType[];
  /** Default active drawing tool */
  defaultTool: AdaptiveToolId;
  /** Primary tools shown directly in the toolbar (adapted to grade + question) */
  primaryTools: AdaptiveToolId[];
  /** Whether the function curve input (f(x)=...) should be exposed in the toolbar */
  allowFunctionPlot: boolean;
  /** Whether the symmetry axis guide toggle is relevant */
  showSymmetryToggle: boolean;
  /** Whether live ruler/cm & protractor/degree readouts should be emphasized */
  showMeasurements: boolean;
  /** Adaptive axis/grid bounds fitted to the question's coordinates/values */
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number };
  /** Whether the question specifically invites or requires drawing/graphing */
  isDrawingFocused: boolean;
  /** Concise Arabic helper tip tailored to this question type */
  tipAr: string;
  /** Extracted reference items that can optionally be shown as faint guides */
  reference: {
    points2D: Array<{ name: string; x: number; y: number }>;
    points1D: Array<{ name: string; x: number }>;
    functions: Array<{ label: string; expr: string }>;
    verticalAsymptotes: number[];
    obliqueAsymptote: string | null;
    hasSymmetryAxis: boolean;
  };
}

export const BOARD_LABELS_AR: Record<AdaptiveBoardType, string> = {
  plane: 'معلم (O;I;J)',
  grid: 'مرصوفة',
  geometry: 'ورقة هندسية',
  numberline: 'مستقيم مدرّج',
  isometric: 'مجسمات (3D)',
  stats: 'أعمدة ومخطط',
};

function isPrimaryTrack(track?: string): boolean {
  return Boolean(track && /^[1-5]AP$/i.test(track));
}

function isHighTrack(track?: string): boolean {
  return Boolean(track && /^[1-3]AS/i.test(track));
}

function computeAdaptiveBounds(
  board: AdaptiveBoardType,
  primary: boolean,
  points2D: Array<{ x: number; y: number }>,
  points1D: Array<{ x: number }>,
  verticalAsymptotes: number[],
  text: string
): { xMin: number; xMax: number; yMin: number; yMax: number } {
  if (board === 'numberline') {
    const xs = points1D.map((p) => p.x);
    const hasNeg = xs.some((x) => x < 0) || /نسبي|سال|−\d|-\d/.test(text);
    if (primary && !hasNeg) {
      const maxVal = Math.max(10, ...xs.map((x) => Math.ceil(x + 2)));
      return { xMin: 0, xMax: Math.min(24, maxVal), yMin: -4, yMax: 4 };
    }
    const maxAbs = Math.max(6, ...xs.map((x) => Math.ceil(Math.abs(x) + 1.5)));
    const cap = Math.min(16, maxAbs);
    return { xMin: -cap, xMax: cap, yMin: -4, yMax: 4 };
  }

  if (board === 'stats') {
    return { xMin: 0, xMax: 10, yMin: 0, yMax: 8 };
  }

  // Coordinate plane / grid / geometry / isometric
  const xs = [...points2D.map((p) => p.x), ...verticalAsymptotes];
  const ys = points2D.map((p) => p.y);
  const maxX = Math.max(6, ...xs.map((v) => Math.ceil(Math.abs(v) + 2)));
  const maxY = Math.max(4, ...ys.map((v) => Math.ceil(Math.abs(v) + 2)));
  const spanX = Math.min(14, maxX);
  const spanY = Math.min(10, Math.max(4, Math.round((spanX * 2) / 3), maxY));
  return { xMin: -spanX, xMax: spanX, yMin: -spanY, yMax: spanY };
}

/**
 * Analyzes a question or sub-question statement and returns a fully adapted
 * drawing workspace configuration for any grade (1AP–3AS) and math domain.
 */
export function analyzeQuestionWorkspace(params: {
  statementAr: string;
  domainAr?: string;
  track?: string;
  hasFigure?: boolean;
  actionVerbAr?: string;
  detection?: GeoDetection | null;
}): AdaptiveWorkspaceProfile {
  const { statementAr, domainAr = '', track, hasFigure = false, actionVerbAr = '', detection } = params;
  const full = `${statementAr} ${actionVerbAr} ${domainAr}`;
  const primary = isPrimaryTrack(track);
  const high = isHighTrack(track);

  const is3DSolid =
    /مجسم|مكعب|بلاطة قائمة|متوازي مستطيلات|أسطوانة|موشور|هرم|مخروط|كرة|منظور|الفضاء|مستوٍ/.test(
      statementAr
    );
  const isStatsOrChart =
    /أعمدة|مدرج تكراري|مخطط|قطاعات دائرية|تمثيل بالأعمدة|شجرة الاحتمالات|سلسلة إحصائية/.test(
      statementAr
    );
  const isFunctionStudy =
    (detection?.functions.length ?? 0) > 0 ||
    /منحن|مقارب|تغيرات|شفعية|تقاطع مع محور|بيانياً|التمثيل البياني|f\(x\)|g\(x\)/.test(
      statementAr
    ) ||
    (/مماس/.test(statementAr) && !/دائرة|للدائرة/.test(statementAr));
  const isCoordinatePlane =
    (detection?.points2D.length ?? 0) >= 2 ||
    /معلم\s+متعامد|معلم\s*\(|إحداثي|مركبتي|انسحاب.*معلم|(?:شعاع|أشعة).*معلم/.test(statementAr);
  const isNumberLine =
    (detection?.points1D.length ?? 0) >= 2 ||
    /مستقيم\s+مدر|الشريط العددي|فاصلة|فواصل|حصر|مجال|متراجحة|الأعداد النسبية/.test(statementAr);
  const isSymmetryOrGrid = /مرصوفة|المرصوفة|انقل رسم|تناظر|نظير|محور تناظر/.test(statementAr);
  const isAngleOrConstruction =
    /زاوية|منقلة|°|عمودي|متعامد|متوازي|مثلث|دائرة|قطر|مدور|كوس|مسطرة|منتصف|منصف|قطعة مستقيم|مربع|مستطيل|معيّن|متوازي أضلاع|طالس|فيثاغورس|دوران/.test(
      statementAr
    );
  const isDrawingVerb =
    /ارسم|أنشئ|علّم|علم على|مثّل|انقل|بيّن على|لَوّن|شطّب|شجرة/.test(`${statementAr} ${actionVerbAr}`);

  // 1. Choose the optimal paper board
  let recommendedBoard: AdaptiveBoardType = 'grid';
  if (isFunctionStudy || isCoordinatePlane) {
    recommendedBoard = 'plane';
  } else if (isNumberLine) {
    recommendedBoard = 'numberline';
  } else if (is3DSolid) {
    recommendedBoard = 'isometric';
  } else if (isStatsOrChart) {
    recommendedBoard = 'stats';
  } else if (isSymmetryOrGrid) {
    recommendedBoard = 'grid';
  } else if (isAngleOrConstruction) {
    recommendedBoard = 'geometry';
  } else if (primary) {
    recommendedBoard = 'grid';
  } else {
    recommendedBoard = 'geometry';
  }

  // 2. Choose the optimal default tool
  let defaultTool: AdaptiveToolId = 'point';
  if (isStatsOrChart) {
    defaultTool = 'bar';
  } else if (/دائرة|مدور|نصف قطر|قطرها/.test(statementAr)) {
    defaultTool = 'circle';
  } else if (/زاوية|منقلة|°/.test(statementAr)) {
    defaultTool = 'angle';
  } else if (/شعاع|أشعة|انسحاب/.test(statementAr)) {
    defaultTool = 'vector';
  } else if (/مثلث|مربع|مستطيل|مضلع|رباعي|متوازي أضلاع|معيّن|مجسم|مكعب|هرم/.test(statementAr)) {
    defaultTool = 'segment';
  } else if (isFunctionStudy) {
    defaultTool = 'pen';
  } else if (isSymmetryOrGrid) {
    defaultTool = 'segment';
  } else if (isNumberLine || isCoordinatePlane) {
    defaultTool = 'point';
  }

  // 3. Adapt available boards to grade level (keep primary clean & simple)
  const availableBoards: AdaptiveBoardType[] = primary
    ? ['grid', 'geometry', 'numberline', 'stats']
    : ['plane', 'geometry', 'grid', 'numberline', 'isometric', 'stats'];

  // Ensure recommendedBoard is always included
  if (!availableBoards.includes(recommendedBoard)) {
    availableBoards.unshift(recommendedBoard);
  }

  // 4. Adapt primary tool palette to grade & topic
  let primaryTools: AdaptiveToolId[];
  if (primary) {
    primaryTools = isStatsOrChart
      ? ['bar', 'segment', 'point', 'pen']
      : ['point', 'segment', 'line', 'circle', 'polygon', 'pen'];
  } else if (isStatsOrChart) {
    primaryTools = ['bar', 'point', 'segment', 'line', 'pen'];
  } else if (is3DSolid) {
    primaryTools = ['segment', 'polygon', 'point', 'circle', 'pen'];
  } else if (isAngleOrConstruction) {
    primaryTools = ['point', 'segment', 'line', 'circle', 'angle', 'rightangle', 'polygon', 'pen'];
  } else if (isFunctionStudy || isCoordinatePlane) {
    primaryTools = ['point', 'segment', 'line', 'vector', 'circle', 'pen'];
  } else if (isNumberLine) {
    primaryTools = ['point', 'segment', 'pen'];
  } else {
    primaryTools = ['point', 'segment', 'line', 'vector', 'circle', 'angle', 'polygon', 'pen'];
  }

  const allowFunctionPlot = high || isFunctionStudy || /دالة|تآلفية|خطية|معادلة مستقيم/.test(full);
  const showSymmetryToggle = isSymmetryOrGrid || recommendedBoard === 'grid';
  const showMeasurements =
    isAngleOrConstruction || recommendedBoard === 'geometry' || recommendedBoard === 'grid';

  const points2D = detection?.points2D ?? [];
  const points1D = detection?.points1D ?? [];
  const functions = (detection?.functions ?? []).map((f) => ({ label: f.label, expr: f.expr }));
  const verticalAsymptotes = detection?.verticalAsymptotes ?? [];
  const obliqueAsymptote = detection?.obliqueAsymptote ?? null;

  const bounds = computeAdaptiveBounds(
    recommendedBoard,
    primary,
    points2D,
    points1D,
    verticalAsymptotes,
    statementAr
  );

  // 5. Tailored Arabic guidance line
  let tipAr = 'استعمل الأدوات أعلاه للرسم أو التوضيح، ويمكنك التبديل بين الورقة الهندسية والمعلم والمرصوفة.';
  if (isFunctionStudy) {
    tipAr = 'يمكنك رسم المقاربات بخط متقطع، أو إضافة معادلة الدالة مباشرة، ثم تعيين النقاط والمماسات على المعلم.';
  } else if (is3DSolid) {
    tipAr = 'استعمل الخط المتصل للأحرف الظاهرة والخط المتقطع للأحرف المخفية على الورقة المنظورية للمجسمات.';
  } else if (isStatsOrChart) {
    tipAr = 'استعمل أداة «عمود» لبناء المخطط بالأعمدة مباشرة، أو «قطعة» لرسم شجرة الاحتمالات أو المنحنى.';
  } else if (isSymmetryOrGrid) {
    tipAr = 'فعّل «محور تناظر» أو ارسمه بخط متقطع، ثم انقل الشكل على المرصوفة بنفس عدد الخانات.';
  } else if (/زاوية|منقلة|°/.test(statementAr)) {
    tipAr = 'أداة «زاوية» تقيس الزاوية بالدرجات مباشرة أثناء الرسم، وأداة «قائمة ∟» تُظهر رمز التعامد.';
  } else if (isNumberLine) {
    tipAr = 'اضغط على المستقيم المدرّج لتعليم الفواصل بدقة أو استعمل أداة «قطعة» لتمثيل المجالات.';
  } else if (isCoordinatePlane) {
    tipAr = 'اضغط لتعليم النقاط بإحداثياتها التلقائية، ثم صلها بقطعة أو مستقيم أو شعاع.';
  } else if (isAngleOrConstruction) {
    tipAr = 'تُعرض أطوال القطع والزوايا مباشرة أثناء الإنشاء — يمكنك التبديل بين الخط المتصل والمتقطع للإنشاءات المساعدة.';
  }

  const isDrawingFocused = Boolean(
    hasFigure ||
      detection?.needsDrawing ||
      isDrawingVerb ||
      is3DSolid ||
      isStatsOrChart ||
      isFunctionStudy ||
      isSymmetryOrGrid ||
      isAngleOrConstruction ||
      isNumberLine
  );

  return {
    recommendedBoard,
    availableBoards,
    defaultTool,
    primaryTools,
    allowFunctionPlot,
    showSymmetryToggle,
    showMeasurements,
    bounds,
    isDrawingFocused,
    tipAr,
    reference: {
      points2D,
      points1D,
      functions,
      verticalAsymptotes,
      obliqueAsymptote,
      hasSymmetryAxis: isSymmetryOrGrid,
    },
  };
}
