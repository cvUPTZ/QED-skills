import React, { useMemo } from 'react';

/* =========================================================================
   Automatic Mathematical Figure & Function Graph Renderer (1AP – 3AS)
   Inspects an exam prompt's real mathematical content and draws crisp,
   authentic exam-paper SVG figures:
   1. Function graphs y = f(x) (and optional g(x)) with axes, grid & asymptotes
   2. Orthonormal coordinate plane (O; I; J) with extracted named points A(x;y)
   3. Graduated number line with extracted abscissas A(+2,5), B(-3)...
   4. Geometric schematics (right triangle, Thales butterfly, rectangle with
      diagonal & parallel line, circle with center/diameter/square, angle)
   ========================================================================= */

export type GeoQuestionKind =
  | 'none'
  | 'function_graph'
  | 'coordinate_plane'
  | 'number_line'
  | 'grid_copy'
  | 'geometry_figure';

export interface GeoDetection {
  kind: GeoQuestionKind;
  needsDrawing: boolean;
  needsGeoSymbols: boolean;
  preferredBoard: 'plane' | 'grid' | 'numberline';
  points2D: Array<{ name: string; x: number; y: number }>;
  points1D: Array<{ name: string; x: number }>;
  functions: Array<{ label: string; expr: string; color: 'ink' | 'blue' }>;
  verticalAsymptotes: number[];
  obliqueAsymptote: string | null;
  schematic:
    | 'circle_square'
    | 'thales_butterfly'
    | 'right_triangle'
    | 'rectangle_diag'
    | 'circle_angle'
    | 'angle_line'
    | 'segment_mid'
    | null;
  dimensions: string[];
}

const GEO_SYMBOLS_RE = /∈|∉|⊥|∥|\/\/|زاوية|مثلث|دائرة|مربع|مستطيل|متوازي|شعاع|أشعة|قطعة|مستقيم|تناظر|محور|منصف|قائم|انسحاب|دوران|مرجح|طالس|فيثاغورس|بيان|منحن|مجال|مقارب/;
const DRAWING_VERB_RE = /ارسم|أنشئ|علّم|علم على|مثّل|مثل بيانياً|انقل رسم|التّمثيل البياني|التمثيل البياني|على المرصوفة|على مستقيم مدر|في معلم|بيانياً|نظير|انسحاب|دوران|منتصف|بالمنقلة|بالمسطرة|بالمدور|بالكوس/;

function parseNum(raw: string): number {
  const cleaned = raw
    .replace(/[−–—]/g, '-')
    .replace(/,/g, '.')
    .replace(/\+/g, '')
    .trim();
  return Number(cleaned);
}

/**
 * Safe recursive-descent math evaluator for real single-variable functions f(x).
 * Supports +, -, *, /, ^, (), x, e, pi, sqrt, ln, exp, sin, cos, tan, abs.
 */
function evalMathExpr(rawExpr: string, xVal: number): number | null {
  try {
    let s = rawExpr
      .replace(/[−–—]/g, '-')
      .replace(/[×·]/g, '*')
      .replace(/÷/g, '/')
      .replace(/²/g, '^2')
      .replace(/³/g, '^3')
      .replace(/(\d),(\d)/g, '$1.$2')
      .replace(/\^\{([^{}]+)\}/g, '^($1)')
      .replace(/√\(/g, 'sqrt(')
      .replace(/√(\d+)/g, 'sqrt($1)')
      .replace(/π/g, 'pi')
      .replace(/\s+/g, '');

    // Insert implicit multiplication: 2x -> 2*x, 3( -> 3*(, x( -> x*(, )x -> )*x, )( -> )*(, 2e -> 2*e, 4ln -> 4*ln
    s = s
      .replace(/(\d)([a-zA-Z(])/g, '$1*$2')
      .replace(/([x)])(\d)/g, '$1*$2')
      .replace(/\)([a-zA-Z(])/g, ')*$1')
      .replace(/(x)(ln|sin|cos|tan|exp|sqrt|abs|e\^)/g, '$1*$2')
      .replace(/([x])(\()/g, '$1*$2');

    let pos = 0;

    const parseExpr = (): number => {
      let left = parseTerm();
      while (pos < s.length && (s[pos] === '+' || s[pos] === '-')) {
        const op = s[pos++];
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };

    const parseTerm = (): number => {
      let left = parsePower();
      while (pos < s.length && (s[pos] === '*' || s[pos] === '/')) {
        const op = s[pos++];
        const right = parsePower();
        if (op === '/') {
          if (Math.abs(right) < 1e-9) return NaN;
          left = left / right;
        } else {
          left = left * right;
        }
      }
      return left;
    };

    const parsePower = (): number => {
      let base = parseUnary();
      if (pos < s.length && s[pos] === '^') {
        pos++;
        const exp = parsePower();
        base = Math.pow(base, exp);
      }
      return base;
    };

    const parseUnary = (): number => {
      if (s[pos] === '+') {
        pos++;
        return parseUnary();
      }
      if (s[pos] === '-') {
        pos++;
        return -parseUnary();
      }
      return parsePrimary();
    };

    const parsePrimary = (): number => {
      if (s[pos] === '(') {
        pos++;
        const val = parseExpr();
        if (s[pos] === ')') pos++;
        return val;
      }
      const numMatch = /^\d+(?:\.\d+)?/.exec(s.slice(pos));
      if (numMatch) {
        pos += numMatch[0].length;
        return parseFloat(numMatch[0]);
      }
      const fnMatch = /^(sqrt|ln|log|exp|sin|cos|tan|abs|pi|e|x)/.exec(s.slice(pos));
      if (fnMatch) {
        const name = fnMatch[1];
        pos += name.length;
        if (name === 'x') return xVal;
        if (name === 'e') return Math.E;
        if (name === 'pi') return Math.PI;
        let arg: number;
        if (s[pos] === '(') {
          pos++;
          arg = parseExpr();
          if (s[pos] === ')') pos++;
        } else {
          arg = parsePrimary();
        }
        if (name === 'sqrt') return arg < 0 ? NaN : Math.sqrt(arg);
        if (name === 'ln') return arg <= 0 ? NaN : Math.log(arg);
        if (name === 'log') return arg <= 0 ? NaN : Math.log10(arg);
        if (name === 'exp') return Math.exp(arg);
        if (name === 'sin') return Math.sin(arg);
        if (name === 'cos') return Math.cos(arg);
        if (name === 'tan') return Math.tan(arg);
        if (name === 'abs') return Math.abs(arg);
      }
      return NaN;
    };

    const out = parseExpr();
    if (!Number.isFinite(out)) return null;
    return out;
  } catch {
    return null;
  }
}

function extractFunctions(text: string): Array<{ label: string; expr: string; color: 'ink' | 'blue' }> {
  const found: Array<{ label: string; expr: string; color: 'ink' | 'blue' }> = [];
  const seen = new Set<string>();
  const re = /\b([fgh])\s*\(\s*x\s*\)\s*=\s*([^\n،؛.:]+?)(?=(?:\s+(?:على|حيث|و\s+[fgh]\(x\)|،|؛|$|\.(?:\s|$))))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const label = m[1];
    const expr = m[2].trim().replace(/[.)،؛]+$/, (end) => {
      // Keep balanced closing parens
      const opens = (m![2].match(/\(/g) || []).length;
      const closes = (m![2].match(/\)/g) || []).length;
      return closes > opens ? end.slice(0, end.length - (closes - opens)) : end;
    });
    if (!expr || seen.has(label) || !/x/.test(expr)) continue;
    // Skip symbolic/unknown-parameter expressions like ax+b or m
    if (/[abmknuv]/i.test(expr.replace(/(?:sqrt|sin|cos|tan|ln|log|exp|abs|pi)/gi, ''))) {
      continue;
    }
    // Verify it evaluates cleanly on at least 3 test points
    let validCount = 0;
    for (const tx of [-2, -0.5, 0.5, 1.5, 2.5, 3]) {
      const v = evalMathExpr(expr, tx);
      if (v !== null && Math.abs(v) < 1e4) validCount++;
    }
    if (validCount >= 3) {
      seen.add(label);
      found.push({ label, expr, color: found.length === 0 ? 'blue' : 'ink' });
    }
    if (found.length >= 2) break;
  }
  return found;
}

export function detectGeoContext(
  statementAr: string,
  domainCode?: string,
  hasFigure?: boolean,
  actionVerbAr?: string
): GeoDetection {
  const full = `${statementAr} ${actionVerbAr ?? ''}`;

  // 1. Extract 2D points like M(-2;3) or A(1,5 ; -2)
  const points2D: Array<{ name: string; x: number; y: number }> = [];
  const p2Re = /\b([A-Z])\s*\(\s*([+\-−]?\d+(?:[.,]\d+)?)\s*[;؛]\s*([+\-−]?\d+(?:[.,]\d+)?)\s*\)/g;
  let m2: RegExpExecArray | null;
  const seen2 = new Set<string>();
  while ((m2 = p2Re.exec(statementAr)) !== null) {
    const x = parseNum(m2[2]);
    const y = parseNum(m2[3]);
    if (Number.isFinite(x) && Number.isFinite(y) && !seen2.has(m2[1])) {
      seen2.add(m2[1]);
      points2D.push({ name: m2[1], x, y });
    }
  }

  // 2. Extract 1D number-line points like A(+2,5), C(-3)
  const points1D: Array<{ name: string; x: number }> = [];
  if (/مستقيم\s+مدر|فاصلة|فواصل|الأعداد النسبية/.test(full)) {
    const p1Re = /\b([A-Z])\s*\(\s*([+\-−]?\d+(?:[.,]\d+)?)\s*\)/g;
    let m1: RegExpExecArray | null;
    const seen1 = new Set<string>();
    while ((m1 = p1Re.exec(statementAr)) !== null) {
      const x = parseNum(m1[2]);
      if (Number.isFinite(x) && !seen1.has(m1[1])) {
        seen1.add(m1[1]);
        points1D.push({ name: m1[1], x });
      }
    }
  }

  // 3. Extract plottable functions f(x) = ...
  const functions = extractFunctions(statementAr);

  // 4. Extract asymptotes if explicitly mentioned
  const verticalAsymptotes: number[] = [];
  const vaRe = /مقارب\s*عمودي\s*x\s*=\s*([+\-−]?\d+(?:[.,]\d+)?)/g;
  let mva: RegExpExecArray | null;
  while ((mva = vaRe.exec(statementAr)) !== null) {
    const v = parseNum(mva[1]);
    if (Number.isFinite(v)) verticalAsymptotes.push(v);
  }
  const obMatch = /مقارب\s*مائل\s*y\s*=\s*([^\n،؛.]+)/.exec(statementAr);
  const obliqueAsymptote = obMatch ? obMatch[1].trim() : null;

  // 5. Extract geometric dimensions for schematic callouts
  const dimMatches = statementAr.match(/[A-Z]{2}\s*=\s*\d+(?:[.,]\d+)?\s*(?:cm|m|mm|km)?/g) ?? [];
  const dimensions = Array.from(new Set(dimMatches)).slice(0, 4);

  // 6. Identify classic Algerian exam geometry schematic
  let schematic: GeoDetection['schematic'] = null;
  if (/دائرة.*مربع|مربع.*دائرة/.test(statementAr)) {
    schematic = 'circle_square';
  } else if (/فراشة|طالس|متقاطعة\s+في\s+M/.test(statementAr)) {
    schematic = 'thales_butterfly';
  } else if (/مستطيل.*القطر|مستطيل\s+[A-Z]{4}/.test(statementAr)) {
    schematic = 'rectangle_diag';
  } else if (/مثلث\s+قائم|مثلثاً?\s+قائماً?|قائم\s+في|فيثاغورس|sin\(|cos\(|tan\(/.test(statementAr)) {
    schematic = 'right_triangle';
  } else if (/دائرة.*قطر|زاوية\s+محيطية|القطر\s+[A-Z]{2}|دائرة.*نصف\s+قطرها/.test(statementAr)) {
    schematic = 'circle_angle';
  } else if (/على\s+استقامة\s+واحدة.*°|زاوية.*°|بالمنقلة/.test(statementAr)) {
    schematic = 'angle_line';
  } else if (/قطعة\s+مستقيم.*منتصف/.test(statementAr)) {
    schematic = 'segment_mid';
  }

  const isGridCopy = /مرصوفة|المرصوفة|تناظر\s+محوري|نظير/.test(full);
  const needsGeoSymbols = domainCode === 'GEO' || GEO_SYMBOLS_RE.test(full);
  const needsDrawing =
    Boolean(hasFigure) ||
    domainCode === 'GEO' ||
    DRAWING_VERB_RE.test(full) ||
    functions.length > 0 ||
    points2D.length >= 2 ||
    points1D.length >= 2;

  let kind: GeoQuestionKind = 'none';
  if (functions.length > 0) kind = 'function_graph';
  else if (points2D.length >= 2 || /معلم\s+متعامد/.test(full)) kind = 'coordinate_plane';
  else if (points1D.length >= 2 || /مستقيم\s+مدر/.test(full)) kind = 'number_line';
  else if (isGridCopy) kind = 'grid_copy';
  else if (schematic || domainCode === 'GEO' || hasFigure) kind = 'geometry_figure';

  const preferredBoard: 'plane' | 'grid' | 'numberline' =
    kind === 'number_line'
      ? 'numberline'
      : kind === 'function_graph' || kind === 'coordinate_plane'
        ? 'plane'
        : 'grid';

  return {
    kind,
    needsDrawing,
    needsGeoSymbols,
    preferredBoard,
    points2D,
    points1D,
    functions,
    verticalAsymptotes,
    obliqueAsymptote,
    schematic,
    dimensions,
  };
}

/* ----------------------------- SVG Renderers ----------------------------- */

const FunctionGraphSvg: React.FC<{
  functions: GeoDetection['functions'];
  verticalAsymptotes: number[];
  obliqueAsymptote: string | null;
}> = ({ functions, verticalAsymptotes, obliqueAsymptote }) => {
  const W = 440;
  const H = 260;
  const xMin = -5;
  const xMax = 6;
  const yMin = -6;
  const yMax = 6;
  const toX = (x: number) => ((x - xMin) / (xMax - xMin)) * W;
  const toY = (y: number) => H - ((y - yMin) / (yMax - yMin)) * H;

  const paths = useMemo(() => {
    return functions.map((fn) => {
      const segments: string[] = [];
      let current: string[] = [];
      let prevY: number | null = null;
      const steps = 260;
      for (let i = 0; i <= steps; i++) {
        const x = xMin + (i / steps) * (xMax - xMin);
        const y = evalMathExpr(fn.expr, x);
        if (y === null || y < yMin - 2 || y > yMax + 2 || (prevY !== null && Math.abs(y - prevY) > 6)) {
          if (current.length > 1) segments.push('M ' + current.join(' L '));
          current = [];
          prevY = null;
          continue;
        }
        current.push(`${toX(x).toFixed(1)} ${toY(y).toFixed(1)}`);
        prevY = y;
      }
      if (current.length > 1) segments.push('M ' + current.join(' L '));
      return { ...fn, segments };
    });
  }, [functions]);

  const obliqueLine = useMemo(() => {
    if (!obliqueAsymptote) return null;
    const y1 = evalMathExpr(obliqueAsymptote, xMin);
    const y2 = evalMathExpr(obliqueAsymptote, xMax);
    if (y1 === null || y2 === null) return null;
    return { x1: toX(xMin), y1: toY(y1), x2: toX(xMax), y2: toY(y2) };
  }, [obliqueAsymptote]);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[480px] border border-current/25 bg-[var(--sheet,#fff)]" role="img" aria-label="التمثيل البياني للدالة">
      {/* Grid */}
      {Array.from({ length: xMax - xMin + 1 }).map((_, i) => {
        const gx = xMin + i;
        return (
          <line
            key={`gx-${gx}`}
            x1={toX(gx)}
            y1={0}
            x2={toX(gx)}
            y2={H}
            stroke="currentColor"
            strokeOpacity={gx === 0 ? 0.85 : 0.14}
            strokeWidth={gx === 0 ? 1.5 : 0.8}
          />
        );
      })}
      {Array.from({ length: yMax - yMin + 1 }).map((_, i) => {
        const gy = yMin + i;
        return (
          <line
            key={`gy-${gy}`}
            x1={0}
            y1={toY(gy)}
            x2={W}
            y2={toY(gy)}
            stroke="currentColor"
            strokeOpacity={gy === 0 ? 0.85 : 0.14}
            strokeWidth={gy === 0 ? 1.5 : 0.8}
          />
        );
      })}

      {/* Tick numbers */}
      {[-4, -2, 1, 2, 4].map((tx) => (
        <text key={`tx-${tx}`} x={toX(tx)} y={toY(0) + 13} fontSize="10" textAnchor="middle" fill="currentColor" opacity={0.7}>
          {tx}
        </text>
      ))}
      {[-4, -2, 1, 2, 4].map((ty) => (
        <text key={`ty-${ty}`} x={toX(0) - 8} y={toY(ty) + 3.5} fontSize="10" textAnchor="end" fill="currentColor" opacity={0.7}>
          {ty}
        </text>
      ))}
      <text x={toX(0) - 7} y={toY(0) + 12} fontSize="10" fontStyle="italic" fill="currentColor">O</text>
      <text x={W - 12} y={toY(0) - 6} fontSize="11" fontStyle="italic" fill="currentColor">x</text>
      <text x={toX(0) + 8} y={14} fontSize="11" fontStyle="italic" fill="currentColor">y</text>

      {/* Asymptotes */}
      {verticalAsymptotes.map((vx, i) => (
        <line
          key={`va-${i}`}
          x1={toX(vx)}
          y1={0}
          x2={toX(vx)}
          y2={H}
          stroke="var(--red,#C81E1E)"
          strokeDasharray="5 4"
          strokeWidth={1.4}
        />
      ))}
      {obliqueLine && (
        <line
          x1={obliqueLine.x1}
          y1={obliqueLine.y1}
          x2={obliqueLine.x2}
          y2={obliqueLine.y2}
          stroke="var(--red,#C81E1E)"
          strokeDasharray="5 4"
          strokeWidth={1.3}
        />
      )}

      {/* Plotted curves */}
      {paths.map((fn) => (
        <g key={fn.label}>
          {fn.segments.map((d, si) => (
            <path
              key={si}
              d={d}
              fill="none"
              stroke={fn.color === 'blue' ? 'var(--blue,#1A3DB8)' : 'var(--ink,#111)'}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          ))}
        </g>
      ))}
    </svg>
  );
};

const CoordinatePointsSvg: React.FC<{ points: Array<{ name: string; x: number; y: number }> }> = ({
  points,
}) => {
  const W = 400;
  const H = 250;
  const xs = points.map((p) => p.x).concat([-3, 4]);
  const ys = points.map((p) => p.y).concat([-3, 4]);
  const xMin = Math.floor(Math.min(...xs)) - 1;
  const xMax = Math.ceil(Math.max(...xs)) + 1;
  const yMin = Math.floor(Math.min(...ys)) - 1;
  const yMax = Math.ceil(Math.max(...ys)) + 1;

  const toX = (x: number) => ((x - xMin) / (xMax - xMin)) * (W - 28) + 14;
  const toY = (y: number) => H - 14 - ((y - yMin) / (yMax - yMin)) * (H - 28);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[440px] border border-current/25 bg-[var(--sheet,#fff)]" role="img" aria-label="معلم متعامد ومتجانس">
      {Array.from({ length: xMax - xMin + 1 }).map((_, i) => {
        const gx = xMin + i;
        return (
          <line
            key={`gx-${gx}`}
            x1={toX(gx)}
            y1={0}
            x2={toX(gx)}
            y2={H}
            stroke="currentColor"
            strokeOpacity={gx === 0 ? 0.85 : 0.14}
            strokeWidth={gx === 0 ? 1.6 : 0.8}
          />
        );
      })}
      {Array.from({ length: yMax - yMin + 1 }).map((_, i) => {
        const gy = yMin + i;
        return (
          <line
            key={`gy-${gy}`}
            x1={0}
            y1={toY(gy)}
            x2={W}
            y2={toY(gy)}
            stroke="currentColor"
            strokeOpacity={gy === 0 ? 0.85 : 0.14}
            strokeWidth={gy === 0 ? 1.6 : 0.8}
          />
        );
      })}
      <text x={toX(0) - 8} y={toY(0) + 13} fontSize="11" fontStyle="italic" fill="currentColor">O</text>
      <text x={toX(1)} y={toY(0) + 13} fontSize="10" textAnchor="middle" fill="currentColor" opacity={0.75}>1</text>
      <text x={toX(0) - 8} y={toY(1) + 4} fontSize="10" textAnchor="end" fill="currentColor" opacity={0.75}>1</text>
      {points.map((pt) => (
        <g key={pt.name}>
          <circle cx={toX(pt.x)} cy={toY(pt.y)} r={4.2} fill="var(--blue,#1A3DB8)" />
          <text
            x={toX(pt.x) + 7}
            y={toY(pt.y) - 6}
            fontSize="12"
            fontWeight="700"
            fontFamily="'STIX Two Text', serif"
            fill="var(--blue,#1A3DB8)"
          >
            {pt.name}({pt.x};{pt.y})
          </text>
        </g>
      ))}
    </svg>
  );
};

const NumberLineSvg: React.FC<{ points: Array<{ name: string; x: number }> }> = ({ points }) => {
  const W = 440;
  const H = 88;
  const minVal = Math.min(-5, ...points.map((p) => Math.floor(p.x) - 1));
  const maxVal = Math.max(5, ...points.map((p) => Math.ceil(p.x) + 1));
  const toX = (x: number) => 24 + ((x - minVal) / (maxVal - minVal)) * (W - 48);
  const y = 48;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[480px] border border-current/25 bg-[var(--sheet,#fff)]" role="img" aria-label="مستقيم مدرّج">
      <line x1={14} y1={y} x2={W - 14} y2={y} stroke="currentColor" strokeWidth={1.6} />
      <polygon points={`${W - 10},${y} ${W - 18},${y - 4} ${W - 18},${y + 4}`} fill="currentColor" />
      {Array.from({ length: maxVal - minVal + 1 }).map((_, i) => {
        const v = minVal + i;
        return (
          <g key={v}>
            <line x1={toX(v)} y1={y - 5} x2={toX(v)} y2={y + 5} stroke="currentColor" strokeWidth={v === 0 ? 1.8 : 1} />
            <text x={toX(v)} y={y + 19} fontSize="11" textAnchor="middle" fill="currentColor" fontFamily="'STIX Two Text',serif">
              {v}
            </text>
          </g>
        );
      })}
      {points.map((pt) => (
        <g key={pt.name}>
          <circle cx={toX(pt.x)} cy={y} r={4} fill="var(--blue,#1A3DB8)" />
          <text x={toX(pt.x)} y={y - 12} fontSize="12" fontWeight="700" textAnchor="middle" fill="var(--blue,#1A3DB8)" fontFamily="'STIX Two Text',serif">
            {pt.name}
          </text>
        </g>
      ))}
    </svg>
  );
};

const GeometrySchematicSvg: React.FC<{
  schematic: NonNullable<GeoDetection['schematic']>;
  dimensions: string[];
}> = ({ schematic, dimensions }) => {
  return (
    <svg viewBox="0 0 360 190" className="w-full max-w-[380px] border border-current/25 bg-[var(--sheet,#fff)]" role="img" aria-label="شكل هندسي توضيحي">
      {schematic === 'circle_square' && (
        <g stroke="currentColor" fill="none" strokeWidth={1.6}>
          <circle cx="180" cy="95" r="70" />
          <rect x="130.5" y="45.5" width="99" height="99" stroke="var(--blue,#1A3DB8)" />
          <line x1="130.5" y1="45.5" x2="229.5" y2="144.5" strokeDasharray="4 3" />
          <line x1="229.5" y1="45.5" x2="130.5" y2="144.5" strokeDasharray="4 3" />
          <circle cx="180" cy="95" r="2.8" fill="var(--red,#C81E1E)" stroke="none" />
          <text x="186" y="92" fontSize="12" fill="var(--red,#C81E1E)" stroke="none" fontWeight="700">M</text>
          <text x="118" y="44" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">A</text>
          <text x="234" y="44" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">B</text>
          <text x="234" y="156" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">C</text>
          <text x="118" y="156" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">D</text>
          <text x="258" y="95" fontSize="12" fill="currentColor" stroke="none">(C)</text>
        </g>
      )}

      {schematic === 'thales_butterfly' && (
        <g stroke="currentColor" fill="none" strokeWidth={1.6}>
          <line x1="70" y1="40" x2="290" y2="150" />
          <line x1="70" y1="150" x2="290" y2="40" />
          <line x1="70" y1="40" x2="70" y2="150" stroke="var(--blue,#1A3DB8)" strokeWidth={1.8} />
          <line x1="290" y1="40" x2="290" y2="150" stroke="var(--blue,#1A3DB8)" strokeWidth={1.8} />
          <circle cx="180" cy="95" r="3" fill="var(--red,#C81E1E)" stroke="none" />
          <text x="176" y="84" fontSize="12" fill="var(--red,#C81E1E)" stroke="none" fontWeight="700">M</text>
          <text x="56" y="38" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">B</text>
          <text x="56" y="162" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">C</text>
          <text x="296" y="38" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">D</text>
          <text x="296" y="162" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">A</text>
        </g>
      )}

      {schematic === 'right_triangle' && (
        <g stroke="currentColor" fill="none" strokeWidth={1.7}>
          <polygon points="85,150 275,150 85,42" />
          <polyline points="85,134 101,134 101,150" stroke="var(--red,#C81E1E)" strokeWidth={1.5} />
          <text x="72" y="162" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">C</text>
          <text x="280" y="162" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">B</text>
          <text x="74" y="36" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">A</text>
        </g>
      )}

      {schematic === 'rectangle_diag' && (
        <g stroke="currentColor" fill="none" strokeWidth={1.6}>
          <rect x="65" y="36" width="230" height="118" />
          <line x1="65" y1="154" x2="295" y2="36" stroke="var(--blue,#1A3DB8)" />
          <line x1="65" y1="115" x2="142" y2="115" stroke="var(--red,#C81E1E)" strokeDasharray="4 3" />
          <polyline points="65,127 77,127 77,115" stroke="var(--red,#C81E1E)" strokeWidth={1.2} />
          <text x="52" y="34" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">A</text>
          <text x="300" y="34" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">B</text>
          <text x="300" y="164" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">C</text>
          <text x="52" y="164" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">D</text>
          <text x="52" y="119" fontSize="11" fill="var(--red,#C81E1E)" stroke="none" fontWeight="700">E</text>
          <text x="145" y="128" fontSize="11" fill="var(--red,#C81E1E)" stroke="none" fontWeight="700">F</text>
        </g>
      )}

      {schematic === 'circle_angle' && (
        <g stroke="currentColor" fill="none" strokeWidth={1.6}>
          <circle cx="180" cy="95" r="68" />
          <line x1="112" y1="95" x2="248" y2="95" stroke="var(--blue,#1A3DB8)" />
          <line x1="112" y1="95" x2="215" y2="37" />
          <line x1="248" y1="95" x2="215" y2="37" />
          <line x1="180" y1="95" x2="215" y2="37" stroke="var(--red,#C81E1E)" strokeDasharray="4 3" />
          <circle cx="180" cy="95" r="2.6" fill="var(--red,#C81E1E)" stroke="none" />
          <text x="176" y="112" fontSize="12" fill="var(--red,#C81E1E)" stroke="none" fontWeight="700">O</text>
          <text x="98" y="99" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">E</text>
          <text x="254" y="99" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">M</text>
          <text x="220" y="34" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">B</text>
        </g>
      )}

      {schematic === 'angle_line' && (
        <g stroke="currentColor" fill="none" strokeWidth={1.7}>
          <line x1="45" y1="138" x2="315" y2="138" />
          <line x1="180" y1="138" x2="262" y2="56" stroke="var(--blue,#1A3DB8)" />
          <path d="M 218 138 A 38 38 0 0 0 207 111" stroke="var(--red,#C81E1E)" strokeWidth={1.5} />
          <circle cx="180" cy="138" r="2.6" fill="currentColor" stroke="none" />
          <text x="48" y="156" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">A</text>
          <text x="176" y="156" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">C</text>
          <text x="302" y="156" fontSize="12" fill="currentColor" stroke="none" fontWeight="700">B</text>
          <text x="268" y="54" fontSize="12" fill="var(--blue,#1A3DB8)" stroke="none" fontWeight="700">E</text>
        </g>
      )}

      {schematic === 'segment_mid' && (
        <g stroke="currentColor" fill="none" strokeWidth={1.8}>
          <line x1="55" y1="95" x2="305" y2="95" stroke="var(--blue,#1A3DB8)" />
          <line x1="55" y1="86" x2="55" y2="104" />
          <line x1="305" y1="86" x2="305" y2="104" />
          <line x1="180" y1="86" x2="180" y2="104" stroke="var(--red,#C81E1E)" />
          <line x1="114" y1="89" x2="120" y2="101" stroke="var(--red,#C81E1E)" strokeWidth={1.3} />
          <line x1="240" y1="89" x2="246" y2="101" stroke="var(--red,#C81E1E)" strokeWidth={1.3} />
          <text x="50" y="122" fontSize="13" fill="currentColor" stroke="none" fontWeight="700">A</text>
          <text x="175" y="122" fontSize="13" fill="var(--red,#C81E1E)" stroke="none" fontWeight="700">M</text>
          <text x="300" y="122" fontSize="13" fill="currentColor" stroke="none" fontWeight="700">B</text>
        </g>
      )}

      {dimensions.length > 0 && (
        <text x="10" y="182" fontSize="10.5" fill="currentColor" opacity={0.72} fontFamily="'STIX Two Text',serif">
          {dimensions.join('   ·   ')}
        </text>
      )}
    </svg>
  );
};

/* ----------------------------- Public Widget ----------------------------- */

export const GeoGraphFigure: React.FC<{
  detection: GeoDetection;
  hasFigure?: boolean;
}> = ({ detection, hasFigure }) => {
  if (detection.kind === 'none' && !hasFigure) return null;

  const hasVisual =
    detection.functions.length > 0 ||
    detection.points2D.length >= 2 ||
    detection.points1D.length >= 2 ||
    detection.schematic !== null;

  if (!hasVisual && !hasFigure) return null;

  return (
    <div
      style={{
        marginTop: 14,
        padding: '14px 16px',
        borderRadius: 3,
        border: '1px solid var(--border, #D9E0DC)',
        background: 'var(--band, #F3F5F2)',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: hasVisual ? 10 : 0,
          fontSize: 14,
        }}
      >
        <strong style={{ color: 'var(--ink, #0F172A)' }}>
          {detection.functions.length > 0
            ? 'التمثيل البياني المساعد'
            : detection.points2D.length >= 2
              ? 'المعلم المتعامد والمتجانس'
              : detection.points1D.length >= 2
                ? 'المستقيم المدرّج'
                : detection.schematic
                  ? 'رسم تخطيطي مساعد (الأبعاد غير حقيقية)'
                  : 'ملاحظة حول الشكل المرفق'}
        </strong>
        {detection.functions.length > 0 && (
          <span style={{ color: 'var(--muted, #475569)', fontSize: 13.5, direction: 'ltr' }}>
            {detection.functions.map((f) => `${f.label}(x) = ${f.expr}`).join('  ·  ')}
          </span>
        )}
      </div>

      {detection.functions.length > 0 && (
        <FunctionGraphSvg
          functions={detection.functions}
          verticalAsymptotes={detection.verticalAsymptotes}
          obliqueAsymptote={detection.obliqueAsymptote}
        />
      )}

      {detection.functions.length === 0 && detection.points2D.length >= 2 && (
        <CoordinatePointsSvg points={detection.points2D} />
      )}

      {detection.functions.length === 0 &&
        detection.points2D.length < 2 &&
        detection.points1D.length >= 2 && <NumberLineSvg points={detection.points1D} />}

      {detection.functions.length === 0 &&
        detection.points2D.length < 2 &&
        detection.points1D.length < 2 &&
        detection.schematic && (
          <GeometrySchematicSvg schematic={detection.schematic} dimensions={detection.dimensions} />
        )}

      {!hasVisual && hasFigure && (
        <p style={{ margin: '6px 0 0', fontSize: 15.5, color: 'var(--muted,#4A4A46)', lineHeight: 1.75 }}>
          يتضمّن هذا التمرين شكلاً أو مرصوفة. يمكنك الرسم مباشرة في تبويب «رسم ومعلم بياني» بالأسفل، أو إنجاز الشكل على ورقتك ثم مقارنة خطواتك بالحل النموذجي.
        </p>
      )}
    </div>
  );
};
