import React, { useMemo } from 'react';
import { DRAW_TAB_LABEL } from './GeoGraphPad';

/* =========================================================================
   Automatic Mathematical Figure & Function Graph Renderer (1AP – 3AS)
   Inspects an exam prompt's real mathematical content (statement + skill title)
   and draws crisp, authentic Algerian exam-paper SVG figures with REAL extracted
   vertex letters, side lengths, angle markings, and `?` on the unknown segment.
   Strictly prompt-only: ZERO answer leakage.
   ========================================================================= */

export type GeoQuestionKind =
  | 'none'
  | 'function_graph'
  | 'coordinate_plane'
  | 'number_line'
  | 'grid_copy'
  | 'geometry_figure';

export type SchematicKind =
  | 'house_facade'
  | 'mosque_compound'
  | 'roof_compound'
  | 'grid_arrays'
  | 'circle_square'
  | 'thales_butterfly'
  | 'thales_triangle'
  | 'right_triangle'
  | 'triangle_general'
  | 'parallelogram'
  | 'rectangle_diag'
  | 'square_shape'
  | 'circle_angle'
  | 'angle_line'
  | 'segment_mid'
  | 'solid_3d'
  | 'clock_faces'
  | 'fraction_bars';

export interface SchematicMeta {
  /** Extracted map of segment name (e.g. "AB") -> formatted measurement (e.g. "2,5 cm") */
  lengths: Record<string, string>;
  /** Requested unknown segment(s), e.g. "AK" from "احسب الطول AK" */
  unknownSegments: string[];
  /** Extracted named angle measurements, e.g. { "ABC": "40°" } */
  angles: Record<string, string>;
  /** Equal angle pair, e.g. ["ABC", "DKA"] */
  equalAngles: [string, string] | null;
  /** Thales butterfly parsed points */
  butterfly?: {
    center: string;
    topLeft: string;
    botLeft: string;
    topRight: string;
    botRight: string;
    parallelMark: boolean;
    rightAngleAt?: string | null;
  };
  /** Thales triangle parsed points: apex A, base B-C, inner cut M on [AB] and N on [AC] */
  thalesTri?: {
    apex: string;
    baseLeft: string;
    baseRight: string;
    cutLeft: string;
    cutRight: string;
    rightAtApex: boolean;
  };
  /** Triangle parsed vertices (for right_triangle or triangle_general) */
  triangle?: {
    v1: string;
    v2: string;
    v3: string;
    rightAt: string | null;
  };
  /** Quadrilateral 4 vertices */
  quad?: {
    v: [string, string, string, string];
    hasDiagonal: boolean;
    diagLabel?: [string, string] | null;
  };
  /** Circle parsed vertices */
  circle?: {
    center: string;
    diamA: string;
    diamB: string;
    pointC: string | null;
    radiusLabel?: string | null;
  };
  /** Segment + midpoint */
  segment?: {
    a: string;
    b: string;
    mid: string;
    hasPerp: boolean;
    perpName?: string | null;
  };
  /** Angle / collinear points */
  angleData?: {
    vertex: string;
    left: string;
    right: string;
    ray: string;
    degText: string | null;
    isStraight: boolean;
  };
  /** 3D solid subtype */
  solidKind?: 'cuboid' | 'cube' | 'pyramid' | 'cone' | 'cylinder';
  /** Clock times like ["04:00", "07:00"] */
  clocks?: Array<{ h: number; m: number; raw: string }>;
  /** Fraction strips like ["1/4", "2/3"] */
  fractions?: Array<{ num: number; den: number }>;
  /** Multiplication grids like (3×5), (4×5), (2×6) */
  grids?: Array<{ rows: number; cols: number }>;
}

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
  schematic: SchematicKind | null;
  dimensions: string[];
  meta: SchematicMeta;
}

const GEO_SYMBOLS_RE = /∈|∉|⊥|∥|\/\/|زاوية|مثلث|دائرة|مربع|مستطيل|متوازي|شعاع|أشعة|قطعة|مستقيم|تناظر|محور|منصف|قائم|انسحاب|دوران|مرجح|طالس|فيثاغورس|بيان|منحن|مجال|مقارب/;
const DRAWING_VERB_RE = /ارسم|أنشئ|علّم|علم على|مثّل|مثل بيانياً|انقل رسم|التّمثيل البياني|التمثيل البياني|على المرصوفة|على مستقيم مدر|في معلم|بيانياً|نظير|انسحاب|دوران|منتصف|بالمنقلة|بالمسطرة|بالمدور|بالكوس/;

/** True only if GeoGraphFigure will actually render a concrete SVG visual. */
export function hasRenderableGeoVisual(detection: GeoDetection): boolean {
  return (
    detection.functions.length > 0 ||
    detection.points2D.length >= 2 ||
    detection.points1D.length >= 2 ||
    detection.schematic !== null
  );
}

function parseNum(raw: string): number {
  const cleaned = raw
    .replace(/[−–—]/g, '-')
    .replace(/,/g, '.')
    .replace(/\+/g, '')
    .trim();
  return Number(cleaned);
}

/** Formats axis tick / coordinate numbers with true mathematical minus sign (−) for LTR display. */
function formatAxisNum(n: number): string {
  const s = Number.isInteger(n) ? String(n) : String(n).replace('.', ',');
  return s.replace(/-/g, '−');
}

const GRAPH_READING_RE =
  /بقراءة\s+بيانية|من\s+(?:البيان|المنحنى|التمثيل\s+البياني)|المنحنى\s+(?:المقابل|المعطى|المرفق)|التمثيل\s+البياني\s+(?:المقابل|المعطى|المرفق)|انطلاقاً\s+من\s+(?:البيان|المنحنى)|الشكل\s+المقابل/;

const CURVE_CONSTRUCTION_RE =
  /(?:ارسم|أنشئ|انشئ|مثّل\s+بيانياً|مثل\s+بيانياً)\s+[^.\n؛،]{0,45}(?:المنحن|التمثيل\s+البياني|\(?C_?[fgh]?\)?|البيان)/;

const PURE_CONSTRUCTION_RE =
  /^(?:ارسم|أنشئ|انشئ)\s+(?:قطعة|مثلث|مربع|مستطيل|دائرة|زاوية|متوازي|المستقيم|المثلث)/;

/** Look up a segment length regardless of letter order (AB === BA). */
function getSegLength(lengths: Record<string, string>, a: string, b: string): string | null {
  if (!a || !b) return null;
  return lengths[`${a}${b}`] ?? lengths[`${b}${a}`] ?? null;
}

/** Check if segment a-b is asked as an unknown in the prompt. */
function isUnknownSeg(unknowns: string[], a: string, b: string): boolean {
  if (!a || !b) return false;
  const k1 = `${a}${b}`;
  const k2 = `${b}${a}`;
  return unknowns.includes(k1) || unknowns.includes(k2);
}

/**
 * Safe recursive-descent math evaluator for real single-variable functions f(x).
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
  const re = /\b([fgh])\s*\(\s*x\s*\)\s*=\s*([^\n،؛.:]+?)(?=\s+(?:على|حيث|و\s+[fgh]\(x\))|[،؛]|\.(?:\s|$)|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const label = m[1];
    const expr = m[2].trim().replace(/[.)،؛]+$/, (end) => {
      const opens = (m![2].match(/\(/g) || []).length;
      const closes = (m![2].match(/\)/g) || []).length;
      return closes > opens ? end.slice(0, end.length - (closes - opens)) : end;
    });
    if (!expr || seen.has(label) || !/x/.test(expr)) continue;
    if (/[abmknuv]/i.test(expr.replace(/(?:sqrt|sin|cos|tan|ln|log|exp|abs|pi)/gi, ''))) {
      continue;
    }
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

/* --------------------- Geometric Metadata Extractor ---------------------- */

function extractGeometryMeta(statementAr: string, full: string): {
  schematic: SchematicKind | null;
  dimensions: string[];
  meta: SchematicMeta;
} {
  // 1. Lengths like AB = 2,5 cm or [AB]=8cm
  const lengths: Record<string, string> = {};
  const dimList: string[] = [];
  const lenRe = /\[?([A-Z]{2})\]?\s*=\s*(\d+(?:[.,]\d+)?)\s*(cm|mm|dm|dam|hm|km|m)?/g;
  let ml: RegExpExecArray | null;
  while ((ml = lenRe.exec(statementAr)) !== null) {
    const seg = ml[1];
    const val = ml[2] + (ml[3] ? ` ${ml[3]}` : '');
    if (!lengths[seg]) {
      lengths[seg] = val;
      dimList.push(`${seg} = ${val}`);
    }
  }

  // 2. Requested unknown segments like "احسب الطول AK" or "احسب OC" or "احسب RF و EF"
  const unknownSet = new Set<string>();
  const unkRe = /(?:احسب|أوجد|جد|أحسب)\s+(?:الطولين?|الطول|قيمة|طول)?\s*\[?([A-Z]{2})\]?(?:\s*و\s*\[?([A-Z]{2})\]?)?/g;
  let mu: RegExpExecArray | null;
  while ((mu = unkRe.exec(statementAr)) !== null) {
    if (mu[1] && !lengths[mu[1]]) unknownSet.add(mu[1]);
    if (mu[2] && !lengths[mu[2]]) unknownSet.add(mu[2]);
  }
  const unknownSegments = Array.from(unknownSet);

  // 3. Angles like ABC = 40° or xOy = 45° or D = 50°
  const angles: Record<string, string> = {};
  const angRe = /\b([A-Za-z]{1,3})\s*=\s*(\d+(?:[.,]\d+)?°)/g;
  let ma: RegExpExecArray | null;
  while ((ma = angRe.exec(statementAr)) !== null) {
    angles[ma[1]] = ma[2];
  }

  // 4. Equal angle pairs like ABC = DKA
  let equalAngles: [string, string] | null = null;
  const eqAngMatch = /\b([A-Z]{3})\s*=\s*([A-Z]{3})\b/.exec(statementAr);
  if (eqAngMatch) {
    equalAngles = [eqAngMatch[1], eqAngMatch[2]];
  }

  const meta: SchematicMeta = {
    lengths,
    unknownSegments,
    angles,
    equalAngles,
  };

  // --- Detect specific schematic in strict specificity order ---

  // 0a. House facade with door + two square windows (Ex 5: 8 m × 4 m facade, 2 m × 1 m door, 2 × 1,5 m windows)
  if (/واجهة\s+منزل/.test(statementAr) && /باب/.test(statementAr) && /نافذت/.test(statementAr)) {
    return { schematic: 'house_facade', dimensions: [], meta };
  }

  // 0b. Partitioned mosque compound rectangle (Ex 7: 45 m × 24 m with square musalla A₂, right-triangle wudu A₃, courtyard A₁)
  if (/مصلى/.test(statementAr) && /ميضأة/.test(statementAr)) {
    return { schematic: 'mosque_compound', dimensions: [], meta };
  }

  // 0c. Composite roof plan (1AM: square garage 60 m × 60 m + rectangular house 120 m × 80 m + right-triangle entrance 60 m × 80 m)
  if (/مساحة\s+السقف/.test(statementAr) && /مرآب/.test(statementAr)) {
    return { schematic: 'roof_compound', dimensions: [], meta };
  }

  // 0d. Primary multiplication grid arrays (3AP: "عدد مربعات كل مرصوفة ... (3 × 5)، (4 × 5)، (2 × 6)")
  if (/مربعات\s+كل\s+مرصوفة/.test(statementAr)) {
    const grids: Array<{ rows: number; cols: number }> = [];
    const gRe = /\(\s*(\d{1,2})\s*[×x]\s*(\d{1,2})\s*\)/g;
    let gm: RegExpExecArray | null;
    while ((gm = gRe.exec(statementAr)) !== null) {
      const r = Number(gm[1]);
      const c = Number(gm[2]);
      if (r >= 2 && r <= 8 && c >= 2 && c <= 10 && grids.length < 3) {
        grids.push({ rows: r, cols: c });
      }
    }
    if (grids.length > 0) {
      meta.grids = grids;
      return { schematic: 'grid_arrays', dimensions: [], meta };
    }
  }

  // A. Clock reading questions (Primary)
  if (/الساعة|ساعة|التوقيت/.test(statementAr)) {
    const timeRe = /\b(\d{1,2}):(\d{2})\b/g;
    const clocks: Array<{ h: number; m: number; raw: string }> = [];
    let mt: RegExpExecArray | null;
    while ((mt = timeRe.exec(statementAr)) !== null) {
      const h = Number(mt[1]);
      const m = Number(mt[2]);
      if (h >= 0 && h <= 24 && m >= 0 && m < 60 && clocks.length < 3) {
        clocks.push({ h, m, raw: mt[0] });
      }
    }
    if (clocks.length > 0) {
      meta.clocks = clocks;
      return { schematic: 'clock_faces', dimensions: dimList.slice(0, 4), meta };
    }
  }

  // B. Fraction shading bars (Primary)
  if (/لوّن\s+الجزء|يعبّر\s+عنه\s+الكسر/.test(statementAr)) {
    const frRe = /\b(\d)\s*\/\s*(\d{1,2})\b/g;
    const fractions: Array<{ num: number; den: number }> = [];
    let mf: RegExpExecArray | null;
    while ((mf = frRe.exec(statementAr)) !== null) {
      const num = Number(mf[1]);
      const den = Number(mf[2]);
      if (den >= 2 && den <= 12 && num > 0 && num <= den && fractions.length < 3) {
        fractions.push({ num, den });
      }
    }
    if (fractions.length > 0) {
      meta.fractions = fractions;
      return { schematic: 'fraction_bars', dimensions: [], meta };
    }
  }

  // C. Circle + inscribed square
  if (/دائرة.*مربع|مربع.*دائرة/.test(statementAr)) {
    const sqMatch = /مربع[اً]?\s+([A-Z]{4})/.exec(statementAr);
    const v = sqMatch
      ? (sqMatch[1].split('') as [string, string, string, string])
      : (['A', 'B', 'C', 'D'] as [string, string, string, string]);
    const cMatch = /مركزها\s+([A-Z])/.exec(statementAr);
    meta.quad = { v, hasDiagonal: true };
    meta.circle = { center: cMatch ? cMatch[1] : 'M', diamA: v[0], diamB: v[2], pointC: null };
    return { schematic: 'circle_square', dimensions: dimList.slice(0, 4), meta };
  }

  // D. Thales Butterfly:
  // Matches: "المستقيمان (CD) و (KB) متقاطعان في A", "شكل فراشة متقاطع في O", "في شكل فراشة (AB)//(CD)", "متقاطعة في M"
  const interMatch = /المستقيمان\s*\(([A-Z]{2})\)\s*و\s*\(([A-Z]{2})\)\s*متقاطعان\s*في\s*([A-Z])/.exec(statementAr);
  const butterflyWord = /فراشة|متقاطع(?:ان|ة)?\s+في\s+[A-Z]/.test(statementAr);
  if (interMatch || butterflyWord) {
    let center = 'O';
    let topLeft = 'B';
    let botLeft = 'C';
    let topRight = 'D';
    let botRight = 'A';
    let parallelMark = /\/\/|∥|متوازي/.test(statementAr);

    if (interMatch) {
      const line1 = interMatch[1]; // e.g. CD -> C and D on opposite wings of same diagonal
      const line2 = interMatch[2]; // e.g. KB -> K and B on opposite wings of other diagonal
      center = interMatch[3];      // e.g. A
      // Diagonal 1: botLeft <-> topRight (line1[0] <-> line1[1])
      // Diagonal 2: topLeft <-> botRight (line2[1] <-> line2[0])
      // Check equalAngles or lengths to group same-wing pairs cleanly!
      const p1 = line1[0];
      const p2 = line1[1];
      const q1 = line2[0];
      const q2 = line2[1];
      // Default wing 1 = (q2, p1) e.g. (B, C); wing 2 = (p2, q1) e.g. (D, K)
      topLeft = q2;
      botLeft = p1;
      topRight = p2;
      botRight = q1;
      // If lengths mention a wing pair like p1+q1 instead of p1+q2, swap line2 endpoints
      if (
        (getSegLength(lengths, p1, q1) || (equalAngles && equalAngles[0].includes(p1) && equalAngles[0].includes(q1))) &&
        !getSegLength(lengths, p1, q2)
      ) {
        topLeft = q1;
        botRight = q2;
      }
    } else {
      const cm = /متقاطع(?:ان|ة)?\s+في\s+([A-Z])/.exec(statementAr);
      if (cm) center = cm[1];
      else if (/\bO[A-Z]\s*=/.test(statementAr)) center = 'O';
      else if (/\bM[A-Z]\s*=/.test(statementAr)) center = 'M';

      const par = /\(([A-Z]{2})\)\s*(?:\/\/|∥)\s*\(([A-Z]{2})\)/.exec(statementAr);
      if (par) {
        parallelMark = true;
        topLeft = par[1][0];
        botLeft = par[1][1];
        topRight = par[2][1];
        botRight = par[2][0];
      } else {
        const perp = /\(([A-Z]{2})\)\s*⊥\s*\(([A-Z]{2})\)/.exec(statementAr);
        if (perp) {
          topLeft = perp[1][0];
          botLeft = perp[1][1];
          // second parallel segment
          const perp2 = /\(([A-Z]{2})\)\s*⊥/g;
          const segs: string[] = [];
          let pm: RegExpExecArray | null;
          while ((pm = perp2.exec(statementAr)) !== null) segs.push(pm[1]);
          if (segs.length >= 2) {
            topRight = segs[1][1];
            botRight = segs[1][0];
          }
        }
      }
    }

    meta.butterfly = {
      center,
      topLeft,
      botLeft,
      topRight,
      botRight,
      parallelMark,
      rightAngleAt: /⊥/.test(statementAr) ? botLeft : null,
    };
    return { schematic: 'thales_butterfly', dimensions: dimList.slice(0, 5), meta };
  }

  // E. Thales Triangle: triangle + parallel interior segment "(EF) // (ST)" or "(TN)//(RS)" or "(KN) ∥ (AC)" or "طالس"
  const triParMatch = /\(([A-Z]{2})\)\s*(?:\/\/|∥)\s*\(([A-Z]{2})\)/.exec(statementAr);
  const triNameMatch = /(?:مثلث[اً]?\s+|في\s+المثلث\s+)?\b([A-Z]{3})\b(?=\s+(?:مثلث|قائم|حيث|فيه|:))/.exec(statementAr) ||
    /(?:مثلث[اً]?|المثلث)\s+([A-Z]{3})\b/.exec(statementAr);
  if (
    triParMatch ||
    (/طالس/.test(full) && triNameMatch) ||
    (triNameMatch && /[A-Z]\s*∈\s*\[[A-Z]{2}\]/.test(statementAr) && /[A-Z]\s*∈\s*\[[A-Z]{2}\]/.test(statementAr.slice(statementAr.indexOf('∈') + 1)))
  ) {
    const triLetters = triNameMatch ? triNameMatch[1].split('') : null;
    let apex = triLetters ? triLetters[0] : '';
    let baseLeft = triLetters ? triLetters[1] : '';
    let baseRight = triLetters ? triLetters[2] : '';
    let cutLeft = '';
    let cutRight = '';

    if (triParMatch) {
      const s1 = triParMatch[1];
      const s2 = triParMatch[2];
      if (triLetters) {
        const s2InTri = triLetters.includes(s2[0]) && triLetters.includes(s2[1]);
        const s1InTri = triLetters.includes(s1[0]) && triLetters.includes(s1[1]);
        const baseSeg = s2InTri ? s2 : s1InTri ? s1 : s2;
        const cutSeg = baseSeg === s2 ? s1 : s2;
        baseLeft = baseSeg[0];
        baseRight = baseSeg[1];
        const rem = triLetters.find((l) => l !== baseLeft && l !== baseRight && l !== cutSeg[0] && l !== cutSeg[1]);
        apex = rem || '';
        cutLeft = cutSeg[0];
        cutRight = cutSeg[1];
      } else {
        // Without an explicit 3-letter triangle name, infer apex ONLY from explicit ∈ statements
        const memRe = /([A-Z])\s*∈\s*\[([A-Z]{2})\]/g;
        const cuts: Array<{ pt: string; seg: string }> = [];
        let mm: RegExpExecArray | null;
        while ((mm = memRe.exec(statementAr)) !== null) {
          cuts.push({ pt: mm[1], seg: mm[2] });
        }
        if (cuts.length >= 2) {
          const sA = cuts[0].seg;
          const sB = cuts[1].seg;
          const common = [sA[0], sA[1]].find((ch) => sB.includes(ch));
          if (common) {
            apex = common;
            baseLeft = sA[0] === common ? sA[1] : sA[0];
            baseRight = sB[0] === common ? sB[1] : sB[0];
            cutLeft = cuts[0].pt;
            cutRight = cuts[1].pt;
          }
        }
      }
      if (
        apex &&
        cutLeft &&
        cutRight &&
        (statementAr.includes(`${cutRight} ∈ [${apex}${baseLeft}]`) ||
          statementAr.includes(`${cutRight}∈[${apex}${baseLeft}]`) ||
          statementAr.includes(`${cutRight} ∈ [${baseLeft}${apex}]`))
      ) {
        const tmp = cutLeft;
        cutLeft = cutRight;
        cutRight = tmp;
      }
    } else if (triLetters) {
      const memRe = /([A-Z])\s*∈\s*\[([A-Z]{2})\]/g;
      const cuts: Array<{ pt: string; seg: string }> = [];
      let mm: RegExpExecArray | null;
      while ((mm = memRe.exec(statementAr)) !== null) {
        cuts.push({ pt: mm[1], seg: mm[2] });
      }
      if (cuts.length >= 2) {
        const sA = cuts[0].seg;
        const sB = cuts[1].seg;
        const common = [sA[0], sA[1]].find((ch) => sB.includes(ch));
        if (common) {
          apex = common;
          baseLeft = sA[0] === common ? sA[1] : sA[0];
          baseRight = sB[0] === common ? sB[1] : sB[0];
          cutLeft = cuts[0].pt;
          cutRight = cuts[1].pt;
        }
      }
    }

    const fiveVerts = [apex, baseLeft, baseRight, cutLeft, cutRight].filter(Boolean);
    const hasFiveDistinctVerts = fiveVerts.length === 5 && new Set(fiveVerts).size === 5;
    if (hasFiveDistinctVerts) {
      const rightMatch = /قائم\s+في\s+([A-Z])/.exec(statementAr);
      meta.thalesTri = {
        apex,
        baseLeft,
        baseRight,
        cutLeft,
        cutRight,
        rightAtApex: Boolean(rightMatch && rightMatch[1] === apex),
      };
      return { schematic: 'thales_triangle', dimensions: dimList.slice(0, 5), meta };
    }
  }

  // F. 3D Solids (Cuboid, Cube, Pyramid, Cone, Cylinder)
  if (/متوازي\s+مستطيلات|بلاطة\s+قائمة|مكعب|هرم|مخروط|أسطوانة/.test(statementAr)) {
    let solidKind: SchematicMeta['solidKind'] = 'cuboid';
    if (/مخروط|دوران.*مثلث/.test(statementAr)) solidKind = 'cone';
    else if (/هرم/.test(statementAr)) solidKind = 'pyramid';
    else if (/أسطوانة/.test(statementAr)) solidKind = 'cylinder';
    else if (/مكعب/.test(statementAr) && !/متوازي\s+مستطيلات/.test(statementAr)) solidKind = 'cube';
    meta.solidKind = solidKind;
    return { schematic: 'solid_3d', dimensions: dimList.slice(0, 4), meta };
  }

  // G. Parallelogram (متوازي أضلاع)
  if (/متوازي\s+أضلاع/.test(statementAr)) {
    const qm = /\b([A-Z]{4})\b/.exec(statementAr);
    const v = qm
      ? (qm[1].split('') as [string, string, string, string])
      : (['A', 'B', 'C', 'D'] as [string, string, string, string]);
    meta.quad = { v, hasDiagonal: /قطر/.test(statementAr) };
    return { schematic: 'parallelogram', dimensions: dimList.slice(0, 4), meta };
  }

  // H. Right Triangle (مثلث قائم / فيثاغورس — or sin/cos/tan ONLY inside geometric triangle context, never unit-circle/real-number trig)
  const hasExplicitRightTri = /مثلث(?:اً|ا)?\s+قائم(?:اً|ا)?|قائم(?:اً|ا)?\s+في|فيثاغورس/.test(statementAr);
  const hasTrigFn = /sin\(|cos\(|tan\(/.test(statementAr);
  const isUnitCircleOrRealTrig = /المجال\s*\[|عدداً?\s+حقيقياً?|الدائرة\s+المثلثية|π\/|راديان|cos\(x\)|sin\(x\)|tan\(x\)/.test(statementAr);
  const hasTriangleContext = /مثلث|الوتر|الضلع|زاوية\s+حادة|\b[A-Z]{3}\b/.test(statementAr);
  if (hasExplicitRightTri || (hasTrigFn && hasTriangleContext && !isUnitCircleOrRealTrig)) {
    const triM = /\b([A-Z]{3})\b(?=\s+(?:مثلث|قائم(?:اً|ا)?|حيث|فيه))|(?:مثلث(?:اً|ا)?|المثلث)\s+([A-Z]{3})\b/.exec(statementAr);
    const letters = (triM?.[1] || triM?.[2] || 'ABC').split('');
    const rAtM = /قائم(?:اً|ا)?\s+في\s+([A-Z])/.exec(statementAr);
    const rightAt = rAtM && letters.includes(rAtM[1]) ? rAtM[1] : letters[0];
    const others = letters.filter((l) => l !== rightAt);
    // Position rightAt at bottom-left corner (v1), others[0] at top-left (v2), others[1] at bottom-right (v3)
    meta.triangle = {
      v1: rightAt,
      v2: others[0] ?? 'A',
      v3: others[1] ?? 'B',
      rightAt,
    };
    return { schematic: 'right_triangle', dimensions: dimList.slice(0, 4), meta };
  }

  // I. Circle with center / diameter / inscribed angle
  if (/دائرة.*قطر|زاوية\s+محيطية|القطر\s+\[?[A-Z]{2}\]?|دائرة.*نصف\s+قطرها|دائرة\s*\([A-Za-z]\)/.test(statementAr)) {
    const cM = /مركزها\s+([A-Z])/.exec(statementAr);
    const dM = /قطرها\s*\[?([A-Z]{2})\]?/.exec(statementAr);
    const pM = /\b([A-Z])\s*∈\s*\([A-Za-z]\)|عيّن\s+([A-Z])\s+عليها/.exec(statementAr);
    const rM = /نصف\s+قطرها\s*(?:[A-Z]{2}\s*=\s*)?(\d+(?:[.,]\d+)?\s*(?:cm|m|mm)?)/.exec(statementAr);
    const diamA = dM ? dM[1][0] : 'A';
    const diamB = dM ? dM[1][1] : 'B';
    const pointC = pM ? (pM[1] || pM[2]) : (/مثلث|زاوية/.test(statementAr) ? 'M' : null);
    meta.circle = {
      center: cM ? cM[1] : 'O',
      diamA,
      diamB,
      pointC: pointC && pointC !== diamA && pointC !== diamB ? pointC : null,
      radiusLabel: rM ? rM[1].trim() : null,
    };
    return { schematic: 'circle_angle', dimensions: dimList.slice(0, 4), meta };
  }

  // J. Rectangle (مستطيل / مستطيلة)
  if (/مستطيل|مستطيلة/.test(statementAr) && !/متوازي\s+مستطيلات/.test(statementAr)) {
    const qm = /\b([A-Z]{4})\b/.exec(statementAr);
    const v = qm
      ? (qm[1].split('') as [string, string, string, string])
      : (['A', 'B', 'C', 'D'] as [string, string, string, string]);
    meta.quad = { v, hasDiagonal: /قطر/.test(statementAr) };
    return { schematic: 'rectangle_diag', dimensions: dimList.slice(0, 4), meta };
  }

  // K. Square (مربع هندسي فقط — يستثني "مربع العدد" و"متر مربع" و"مربعات المرصوفة")
  if (
    /(?:^|[\s،؛:(])(?:مربعاً|مربع\s+[A-Z]{4}|مربع\s+طول\s+ضلعه|مربعة\s+الشكل|قطعة\s+مربعة|أرض\s+مربعة)/.test(
      statementAr
    ) &&
    !/مربع(?:ات|ين)\s+كل\s+مرصوفة|مربع\s+(?:العدد|مجموع|فرق|طول|كل)|متر\s+مربع/.test(statementAr)
  ) {
    const qm = /\b([A-Z]{4})\b/.exec(statementAr);
    const v = qm
      ? (qm[1].split('') as [string, string, string, string])
      : (['A', 'B', 'C', 'D'] as [string, string, string, string]);
    const diagM = /القطر\s*\[?([A-Z]{2})\]?/.exec(statementAr);
    meta.quad = {
      v,
      hasDiagonal: Boolean(diagM || /قطر/.test(statementAr)),
      diagLabel: diagM ? [diagM[1][0], diagM[1][1]] : null,
    };
    return { schematic: 'square_shape', dimensions: dimList.slice(0, 4), meta };
  }

  // L. General Triangle (مثلث ABC / مثلثاً)
  if (triNameMatch || /مثلث[اً]?\s+[A-Z]{3}|المثلث\s+[A-Z]{3}/.test(statementAr)) {
    const letters = (triNameMatch?.[1] || triNameMatch?.[2] || 'ABC').split('');
    meta.triangle = {
      v1: letters[0],
      v2: letters[1],
      v3: letters[2],
      rightAt: null,
    };
    return { schematic: 'triangle_general', dimensions: dimList.slice(0, 4), meta };
  }

  // M. Angles / Collinear points
  if (/على\s+استقامة\s+واحدة.*°|زاوية.*°|بالمنقلة|منصف\s+الزاوية/.test(statementAr)) {
    const degM = /\b([A-Za-z]{3})\s*=\s*(\d+°)/.exec(statementAr);
    const isStraight = /استقامة\s+واحدة|180°/.test(statementAr);
    const left = degM ? degM[1][0] : 'A';
    const vertex = degM ? degM[1][1] : 'O';
    const ray = degM ? degM[1][2] : 'B';
    meta.angleData = {
      vertex,
      left,
      right: isStraight ? (left === 'A' ? 'B' : 'y') : '',
      ray,
      degText: degM ? degM[2] : null,
      isStraight,
    };
    return { schematic: 'angle_line', dimensions: dimList.slice(0, 4), meta };
  }

  // N. Segment with midpoint / perpendicular bisector (matches both [AB] ... منتصف and منتصف [AB] and [MT]=5 cm ... ⊥)
  if (
    /(?:قطعة\s+مستقيم|\[[A-Za-z]{2}\]).*(?:منتصف|محور|⊥)|منتصف\s+\[[A-Za-z]{2}\]/.test(statementAr)
  ) {
    const segM = /\[([A-Za-z]{2})\]/.exec(statementAr);
    const midM = /منتصف(?:ها)?\s+([A-Za-z])|([A-Za-z])\s+منتصف\s+\[|([A-Za-z])\s*∈\s*\[[A-Za-z]{2}\]/.exec(statementAr);
    const perpM = /\(([^)]+)\)\s*⊥|محور(?:ها)?\s*\(([^)]+)\)/.exec(statementAr);
    meta.segment = {
      a: segM ? segM[1][0] : 'A',
      b: segM ? segM[1][1] : 'B',
      mid: midM ? (midM[1] || midM[2] || midM[3]) : 'M',
      hasPerp: /⊥|عمودي|محور/.test(statementAr),
      perpName: perpM ? (perpM[1] || perpM[2]) : null,
    };
    return { schematic: 'segment_mid', dimensions: dimList.slice(0, 4), meta };
  }

  return { schematic: null, dimensions: dimList.slice(0, 4), meta };
}

export function detectGeoContext(
  statementAr: string,
  domainCode?: string,
  hasFigure?: boolean,
  actionVerbAr?: string,
  skillTitleAr?: string
): GeoDetection {
  const full = `${statementAr} ${actionVerbAr ?? ''} ${skillTitleAr ?? ''}`;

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

  // 3. Extract plottable functions f(x) = ... ONLY when the prompt genuinely requires
  //    reading a given curve — NEVER on purely algebraic tasks or curve-construction prompts!
  const isCurveConstruction = CURVE_CONSTRUCTION_RE.test(statementAr);
  const isGraphReading = GRAPH_READING_RE.test(statementAr);
  const functions =
    !isCurveConstruction && isGraphReading ? extractFunctions(statementAr) : [];

  // 4. Extract asymptotes if explicitly mentioned alongside a plotted graph
  const verticalAsymptotes: number[] = [];
  if (functions.length > 0) {
    const vaRe = /مقارب\s*عمودي\s*x\s*=\s*([+\-−]?\d+(?:[.,]\d+)?)/g;
    let mva: RegExpExecArray | null;
    while ((mva = vaRe.exec(statementAr)) !== null) {
      const v = parseNum(mva[1]);
      if (Number.isFinite(v)) verticalAsymptotes.push(v);
    }
  }
  const obMatch = functions.length > 0 ? /مقارب\s*مائل\s*y\s*=\s*([^\n،؛.]+)/.exec(statementAr) : null;
  const obliqueAsymptote = obMatch ? obMatch[1].trim() : null;

  // 5. Extract schematic & rich geometry metadata, suppressing mismatched or construction-spoiler figures
  const extractedGeo = extractGeometryMeta(statementAr, full);
  let schematic = extractedGeo.schematic;
  const dimensions = extractedGeo.dimensions;
  const meta = extractedGeo.meta;

  // Guard: Enforce strict vertex coherence on procedural schematics.
  // Never render a schematic with duplicated vertex labels, invented vertices absent
  // from the statement, or a 3–5 vertex fallback over a complex 6+ vertex compound figure.
  if (schematic && !['house_facade', 'mosque_compound', 'roof_compound', 'grid_arrays', 'clock_faces', 'fraction_bars', 'solid_3d'].includes(schematic)) {
    const promptPoints = new Set(
      (statementAr.match(/\b[A-Z]{1,4}\b/g) || [])
        .filter((w) => !['DA', 'CM', 'MM', 'KM', 'DM', 'HM', 'ML', 'CL', 'DL', 'HL', 'KG', 'MG', 'PGCD', 'PPCM', 'TVI', 'BAC', 'BEM', 'ONPS', 'COS', 'SIN', 'TAN', 'II', 'III', 'IV'].includes(w))
        .flatMap((w) => w.split(''))
    );
    const metaVerts: string[] = [];
    if (meta.triangle) metaVerts.push(meta.triangle.v1, meta.triangle.v2, meta.triangle.v3);
    if (meta.quad) metaVerts.push(...meta.quad.v);
    if (meta.butterfly) metaVerts.push(meta.butterfly.center, meta.butterfly.topLeft, meta.butterfly.botLeft, meta.butterfly.topRight, meta.butterfly.botRight);
    if (meta.thalesTri) metaVerts.push(meta.thalesTri.apex, meta.thalesTri.baseLeft, meta.thalesTri.baseRight, meta.thalesTri.cutLeft, meta.thalesTri.cutRight);
    if (meta.circle) {
      metaVerts.push(meta.circle.center, meta.circle.diamA, meta.circle.diamB);
      if (meta.circle.pointC) metaVerts.push(meta.circle.pointC);
    }
    if (meta.segment) metaVerts.push(meta.segment.a, meta.segment.b, meta.segment.mid);

    const hasDuplicateVerts = metaVerts.length > 0 && new Set(metaVerts).size < metaVerts.length;
    if (hasDuplicateVerts) {
      schematic = null;
    } else if (promptPoints.size >= 2 && metaVerts.length > 0) {
      const inventedVerts = metaVerts.filter((v) => !promptPoints.has(v));
      const missingPromptVerts = Array.from(promptPoints).filter((v) => !metaVerts.includes(v));
      // Reject if any schematic vertex was invented out of thin air, OR if a complex figure (6+ vertices)
      // has >= 2 vertices completely omitted from the procedural schematic.
      if (inventedVerts.length > 0 || (promptPoints.size >= 6 && missingPromptVerts.length >= 2)) {
        schematic = null;
      }
    }
    // Suppress schematic when the sub-question itself is a pure from-scratch construction
    // (student draws on PrintableGeoCanvas rather than copying a revealed figure).
    if (
      schematic &&
      PURE_CONSTRUCTION_RE.test(statementAr.trim()) &&
      !/الشكل\s+المقابل|كما\s+في\s+الشكل|انظر\s+الشكل|احسب|برهن|بيّن|استنتج|أثبت/.test(statementAr)
    ) {
      schematic = null;
    }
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
    meta,
  };
}

/* ----------------------------- SVG Renderers ----------------------------- */

const FunctionGraphSvg: React.FC<{
  functions: GeoDetection['functions'];
  verticalAsymptotes: number[];
  obliqueAsymptote: string | null;
  monochrome?: boolean;
}> = ({ functions, verticalAsymptotes, obliqueAsymptote, monochrome = false }) => {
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
    <svg viewBox={`0 0 ${W} ${H}`} direction="ltr" style={{ direction: 'ltr', unicodeBidi: 'isolate' }} className="w-full max-w-[480px] border border-current/20 bg-[var(--sheet,#fff)]" role="img" aria-label="التمثيل البياني للدالة">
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

      {[-4, -2, 1, 2, 4].map((tx) => (
        <text key={`tx-${tx}`} x={toX(tx)} y={toY(0) + 13} fontSize="10" textAnchor="middle" fill="currentColor" opacity={0.78} direction="ltr" unicodeBidi="isolate">
          {formatAxisNum(tx)}
        </text>
      ))}
      {[-4, -2, 1, 2, 4].map((ty) => (
        <text key={`ty-${ty}`} x={toX(0) - 8} y={toY(ty) + 3.5} fontSize="10" textAnchor="end" fill="currentColor" opacity={0.78} direction="ltr" unicodeBidi="isolate">
          {formatAxisNum(ty)}
        </text>
      ))}
      <text x={toX(0) - 7} y={toY(0) + 12} fontSize="10" fontStyle="italic" fill="currentColor" direction="ltr">O</text>
      <text x={W - 12} y={toY(0) - 6} fontSize="11" fontStyle="italic" fill="currentColor" direction="ltr">x</text>
      <text x={toX(0) + 8} y={14} fontSize="11" fontStyle="italic" fill="currentColor" direction="ltr">y</text>

      {verticalAsymptotes.map((vx, i) => (
        <line
          key={`va-${i}`}
          x1={toX(vx)}
          y1={0}
          x2={toX(vx)}
          y2={H}
          stroke={monochrome ? '#000000' : 'var(--red,#B83227)'}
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
          stroke={monochrome ? '#000000' : 'var(--red,#B83227)'}
          strokeDasharray="5 4"
          strokeWidth={1.3}
        />
      )}

      {paths.map((fn) => (
        <g key={fn.label}>
          {fn.segments.map((d, si) => (
            <path
              key={si}
              d={d}
              fill="none"
              stroke={
                monochrome
                  ? '#000000'
                  : fn.color === 'blue'
                    ? 'var(--blue,#164E9F)'
                    : 'var(--ink,#141C1A)'
              }
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          ))}
        </g>
      ))}
    </svg>
  );
};

const CoordinatePointsSvg: React.FC<{
  points: Array<{ name: string; x: number; y: number }>;
  monochrome?: boolean;
}> = ({ points, monochrome = false }) => {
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
    <svg viewBox={`0 0 ${W} ${H}`} direction="ltr" style={{ direction: 'ltr', unicodeBidi: 'isolate' }} className="w-full max-w-[440px] border border-current/20 bg-[var(--sheet,#fff)]" role="img" aria-label="معلم متعامد ومتجانس">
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
      <text x={toX(0) - 8} y={toY(0) + 13} fontSize="11" fontStyle="italic" fill="currentColor" direction="ltr">O</text>
      <text x={toX(1)} y={toY(0) + 13} fontSize="10" textAnchor="middle" fill="currentColor" opacity={0.75} direction="ltr">1</text>
      <text x={toX(0) - 8} y={toY(1) + 4} fontSize="10" textAnchor="end" fill="currentColor" opacity={0.75} direction="ltr">1</text>
      {points.map((pt) => (
        <g key={pt.name}>
          <circle cx={toX(pt.x)} cy={toY(pt.y)} r={4.2} fill={monochrome ? '#000000' : 'var(--teal,#25788C)'} />
          <text
            x={toX(pt.x) + 7}
            y={toY(pt.y) - 6}
            fontSize="12"
            fontWeight="700"
            fontFamily="'STIX Two Text', serif"
            fill={monochrome ? '#000000' : 'var(--teal,#25788C)'}
            direction="ltr"
            unicodeBidi="isolate"
          >
            {pt.name}({formatAxisNum(pt.x)};{formatAxisNum(pt.y)})
          </text>
        </g>
      ))}
    </svg>
  );
};

const NumberLineSvg: React.FC<{
  points: Array<{ name: string; x: number }>;
  monochrome?: boolean;
}> = ({ points, monochrome = false }) => {
  const W = 440;
  const H = 88;
  const minVal = Math.min(-5, ...points.map((p) => Math.floor(p.x) - 1));
  const maxVal = Math.max(5, ...points.map((p) => Math.ceil(p.x) + 1));
  const toX = (x: number) => 24 + ((x - minVal) / (maxVal - minVal)) * (W - 48);
  const y = 48;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} direction="ltr" style={{ direction: 'ltr', unicodeBidi: 'isolate' }} className="w-full max-w-[480px] border border-current/20 bg-[var(--sheet,#fff)]" role="img" aria-label="مستقيم مدرّج">
      <line x1={14} y1={y} x2={W - 14} y2={y} stroke="currentColor" strokeWidth={1.6} />
      <polygon points={`${W - 10},${y} ${W - 18},${y - 4} ${W - 18},${y + 4}`} fill="currentColor" />
      {Array.from({ length: maxVal - minVal + 1 }).map((_, i) => {
        const v = minVal + i;
        return (
          <g key={v}>
            <line x1={toX(v)} y1={y - 5} x2={toX(v)} y2={y + 5} stroke="currentColor" strokeWidth={v === 0 ? 1.8 : 1} />
            <text x={toX(v)} y={y + 19} fontSize="11" textAnchor="middle" fill="currentColor" fontFamily="'STIX Two Text',serif" direction="ltr" unicodeBidi="isolate">
              {formatAxisNum(v)}
            </text>
          </g>
        );
      })}
      {points.map((pt) => (
        <g key={pt.name}>
          <circle cx={toX(pt.x)} cy={y} r={4} fill={monochrome ? '#000000' : 'var(--teal,#25788C)'} />
          <text x={toX(pt.x)} y={y - 12} fontSize="12" fontWeight="700" textAnchor="middle" fill={monochrome ? '#000000' : 'var(--teal,#25788C)'} fontFamily="'STIX Two Text',serif" direction="ltr" unicodeBidi="isolate">
            {pt.name}
          </text>
        </g>
      ))}
    </svg>
  );
};

/** Small pill-less exam-sheet edge measurement label (monochrome black in print, accent on screen). */
const EdgeLabel: React.FC<{
  x: number;
  y: number;
  text: string;
  isUnknown?: boolean;
  anchor?: 'start' | 'middle' | 'end';
  monochrome?: boolean;
}> = ({ x, y, text, isUnknown = false, anchor = 'middle', monochrome = false }) => (
  <text
    x={x}
    y={y}
    textAnchor={anchor}
    fontSize="11"
    fontWeight={isUnknown ? '700' : '600'}
    fontFamily="'STIX Two Text', Georgia, serif"
    fill={monochrome ? '#000000' : isUnknown ? 'var(--red, #B83227)' : 'var(--teal, #25788C)'}
    stroke={monochrome ? '#FFFFFF' : 'var(--sheet, #FFFFFF)'}
    strokeWidth="3"
    paintOrder="stroke"
    direction="ltr"
  >
    {text}
  </text>
);

const GeometrySchematicSvg: React.FC<{
  schematic: SchematicKind;
  dimensions: string[];
  meta: SchematicMeta;
  monochrome?: boolean;
}> = ({ schematic, dimensions, meta, monochrome = false }) => {
  const { lengths, unknownSegments, angles, equalAngles } = meta;
  const ink = monochrome ? '#000000' : 'var(--ink, #141C1A)';
  const muted = monochrome ? '#333333' : 'var(--muted, #4D5D57)';

  const segTag = (a: string, b: string): { text: string; unk: boolean } | null => {
    const val = getSegLength(lengths, a, b);
    if (val) return { text: val, unk: false };
    if (isUnknownSeg(unknownSegments, a, b)) return { text: `${a}${b} = ?`, unk: true };
    return null;
  };

  const inlineDimsRendered =
    schematic === 'house_facade' ||
    schematic === 'mosque_compound' ||
    schematic === 'roof_compound' ||
    schematic === 'grid_arrays' ||
    schematic === 'triangle_general' ||
    schematic === 'right_triangle' ||
    schematic === 'segment_mid';

  return (
    <svg
      viewBox="0 0 380 212"
      className={
        monochrome
          ? 'w-full max-w-[420px] border border-[#111111] bg-white qp-mono-svg'
          : 'w-full max-w-[420px] border border-[var(--border,#D9E0DC)] bg-[var(--sheet,#FFFFFF)]'
      }
      style={{
        borderRadius: monochrome ? 0 : 3,
        ...(monochrome
          ? ({
              ['--ink' as string]: '#000000',
              ['--teal' as string]: '#000000',
              ['--red' as string]: '#000000',
              ['--blue' as string]: '#000000',
              ['--muted' as string]: '#222222',
              ['--sheet' as string]: '#FFFFFF',
            } as React.CSSProperties)
          : {}),
      }}
      role="img"
      aria-label="شكل هندسي توضيحي للمعطيات"
    >
      {/* 0a. HOUSE FACADE (Ex 5: 8 m × 4 m rectangle with 2 m × 1 m door + two 1,5 m square windows) */}
      {schematic === 'house_facade' && (
        <g stroke={ink} fill="none" strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round">
          {/* Outer facade wall 8 m × 4 m */}
          <rect x="62" y="42" width="256" height="128" fill="#FFFFFF" />
          {/* Right-angle marker at top-left */}
          <polyline points="62,54 74,54 74,42" stroke={ink} strokeWidth={1.15} />

          {/* Bottom-center rectangular door 2 m × 1 m */}
          <rect x="174" y="106" width="32" height="64" fill="#F5F5F5" strokeWidth={1.45} />
          <circle cx="200" cy="140" r="1.8" fill={ink} stroke="none" />

          {/* Two square windows 1,5 m × 1,5 m */}
          <rect x="92" y="70" width="48" height="48" fill="#FFFFFF" strokeWidth={1.45} />
          <line x1="116" y1="70" x2="116" y2="118" stroke={muted} strokeWidth={0.85} strokeDasharray="3 2" />
          <line x1="92" y1="94" x2="140" y2="94" stroke={muted} strokeWidth={0.85} strokeDasharray="3 2" />

          <rect x="240" y="70" width="48" height="48" fill="#FFFFFF" strokeWidth={1.45} />
          <line x1="264" y1="70" x2="264" y2="118" stroke={muted} strokeWidth={0.85} strokeDasharray="3 2" />
          <line x1="240" y1="94" x2="288" y2="94" stroke={muted} strokeWidth={0.85} strokeDasharray="3 2" />

          {/* Equal-side ticks on windows */}
          <line x1="113" y1="67" x2="119" y2="73" strokeWidth={1.1} />
          <line x1="89" y1="91" x2="95" y2="97" strokeWidth={1.1} />
          <line x1="261" y1="67" x2="267" y2="73" strokeWidth={1.1} />
          <line x1="285" y1="91" x2="291" y2="97" strokeWidth={1.1} />

          {/* Outer dimension lines: 8 m (top) & 4 m (left) */}
          <line x1="62" y1="26" x2="318" y2="26" stroke={muted} strokeWidth={0.9} />
          <line x1="62" y1="22" x2="62" y2="30" stroke={muted} strokeWidth={0.9} />
          <line x1="318" y1="22" x2="318" y2="30" stroke={muted} strokeWidth={0.9} />
          <EdgeLabel x={190} y={20} text="8 m" monochrome={monochrome} />

          <line x1="44" y1="42" x2="44" y2="170" stroke={muted} strokeWidth={0.9} />
          <line x1="40" y1="42" x2="48" y2="42" stroke={muted} strokeWidth={0.9} />
          <line x1="40" y1="170" x2="48" y2="170" stroke={muted} strokeWidth={0.9} />
          <EdgeLabel x={25} y={110} text="4 m" monochrome={monochrome} />

          {/* Window & Door dimensions */}
          <EdgeLabel x={116} y={64} text="1,5 m" monochrome={monochrome} />
          <EdgeLabel x={264} y={64} text="1,5 m" monochrome={monochrome} />
          <EdgeLabel x={190} y={185} text="1 m" monochrome={monochrome} />
          <EdgeLabel x={222} y={142} text="2 m" monochrome={monochrome} />

          {/* Arabic region captions */}
          <text x="190" y="135" textAnchor="middle" fontSize="10.5" fontFamily="'Amiri', serif" fontWeight="700" fill={ink} stroke="none">باب</text>
          <text x="116" y="133" textAnchor="middle" fontSize="10" fontFamily="'Amiri', serif" fill={muted} stroke="none">نافذة 1</text>
          <text x="264" y="133" textAnchor="middle" fontSize="10" fontFamily="'Amiri', serif" fill={muted} stroke="none">نافذة 2</text>
        </g>
      )}

      {/* 0b. MOSQUE COMPOUND (Ex 7: 45 m × 24 m partitioned into square musalla A₂ 15m, right-triangle wudu A₃ 20m×15m, remaining A₁) */}
      {schematic === 'mosque_compound' && (
        <g stroke={ink} fill="none" strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round">
          {/* Outer rectangular plot: 45 m (270 px, 6px/m) × 24 m (144 px, 6px/m) -> x: 54..324, y: 38..182 */}
          <rect x="54" y="38" width="270" height="144" fill="#FFFFFF" />
          {/* Top-right right-angle marker */}
          <polyline points="312,38 312,50 324,50" stroke={ink} strokeWidth={1.1} />

          {/* Square Musalla A₂ (15 m × 15 m = 90 × 90 px) at bottom-left: x: 54..144, y: 92..182 */}
          <rect x="54" y="92" width="90" height="90" fill="#F4F4F4" strokeWidth={1.55} />
          <polyline points="54,170 66,170 66,182" stroke={ink} strokeWidth={1.1} />
          {/* Equal side ticks on square */}
          <line x1="96" y1="89" x2="102" y2="95" strokeWidth={1.15} />
          <line x1="141" y1="134" x2="147" y2="140" strokeWidth={1.15} />

          {/* Right-triangle Wudu A₃ (legs 20 m = 120 px along bottom, 15 m = 90 px along right): vertices (204,182), (324,182), (324,92) */}
          <polygon points="204,182 324,182 324,92" fill="#ECECEC" strokeWidth={1.55} />
          <polyline points="312,182 312,170 324,170" stroke={ink} strokeWidth={1.1} />

          {/* Region labels: A₂ (musalla), A₃ (wudu), A₁ (remaining courtyard) */}
          <text x="99" y="133" textAnchor="middle" fontSize="13.5" fontWeight="700" fontFamily="'STIX Two Text', serif" fill={ink} stroke="none">
            A₂
          </text>
          <text x="99" y="151" textAnchor="middle" fontSize="11.5" fontFamily="'Amiri', serif" fill={muted} stroke="none">
            (مصلى)
          </text>

          <text x="284" y="152" textAnchor="middle" fontSize="13.5" fontWeight="700" fontFamily="'STIX Two Text', serif" fill={ink} stroke="none">
            A₃
          </text>
          <text x="284" y="169" textAnchor="middle" fontSize="11" fontFamily="'Amiri', serif" fill={muted} stroke="none">
            (ميضأة)
          </text>

          <text x="195" y="72" textAnchor="middle" fontSize="14" fontWeight="700" fontFamily="'STIX Two Text', serif" fill={ink} stroke="none">
            A₁
          </text>
          <text x="195" y="88" textAnchor="middle" fontSize="11" fontFamily="'Amiri', serif" fill={muted} stroke="none">
            (الساحة المتبقية)
          </text>

          {/* Outer dimension lines */}
          {/* Top length: 45 m */}
          <line x1="54" y1="24" x2="324" y2="24" stroke={muted} strokeWidth={0.9} />
          <line x1="54" y1="20" x2="54" y2="28" stroke={muted} strokeWidth={0.9} />
          <line x1="324" y1="20" x2="324" y2="28" stroke={muted} strokeWidth={0.9} />
          <EdgeLabel x={189} y={19} text="45 m" monochrome={monochrome} />

          {/* Left side split: 9 m (top) + 15 m (square) */}
          <EdgeLabel x={30} y={68} text="9 m" monochrome={monochrome} />
          <EdgeLabel x={30} y={140} text="15 m" monochrome={monochrome} />

          {/* Right height: 15 m on triangle leg, 24 m total */}
          <EdgeLabel x={350} y={140} text="15 m" monochrome={monochrome} />
          <EdgeLabel x={350} y={68} text="9 m" monochrome={monochrome} />

          {/* Bottom dimensions: 15 m (square) & 20 m (triangle base) */}
          <EdgeLabel x={99} y={199} text="15 m" monochrome={monochrome} />
          <EdgeLabel x={264} y={199} text="20 m" monochrome={monochrome} />
        </g>
      )}

      {/* 0c. COMPOSITE ROOF PLAN (1AM: square garage 60×60 + rectangular house 120×80 + right-triangle entrance 60×80) */}
      {schematic === 'roof_compound' && (
        <g stroke={ink} fill="none" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
          {/* Square garage 60×60 (60px × 60px) */}
          <rect x="44" y="88" width="60" height="60" fill="#F4F4F4" />
          {/* Rectangular house 120×80 (120px × 80px) */}
          <rect x="104" y="68" width="120" height="80" fill="#FFFFFF" />
          {/* Right-triangle entrance 60×80 (60px base × 80px height) */}
          <polygon points="224,148 284,148 224,68" fill="#ECECEC" />
          <polyline points="224,136 236,136 236,148" stroke={ink} strokeWidth={1.1} />

          <text x="74" y="122" textAnchor="middle" fontSize="11" fontFamily="'Amiri', serif" fontWeight="700" fill={ink} stroke="none">مرآب</text>
          <text x="164" y="112" textAnchor="middle" fontSize="11.5" fontFamily="'Amiri', serif" fontWeight="700" fill={ink} stroke="none">منزل</text>
          <text x="245" y="132" textAnchor="middle" fontSize="10.5" fontFamily="'Amiri', serif" fill={muted} stroke="none">مدخل</text>

          <EdgeLabel x={74} y={165} text="60 m" monochrome={monochrome} />
          <EdgeLabel x={25} y={122} text="60 m" monochrome={monochrome} />
          <EdgeLabel x={164} y={58} text="120 m" monochrome={monochrome} />
          <EdgeLabel x={164} y={165} text="120 m" monochrome={monochrome} />
          <EdgeLabel x={254} y={165} text="60 m" monochrome={monochrome} />
          <EdgeLabel x={306} y={108} text="80 m" monochrome={monochrome} />
        </g>
      )}

      {/* 0d. PRIMARY MULTIPLICATION GRID ARRAYS (3AP) */}
      {schematic === 'grid_arrays' && meta.grids && (
        <g stroke={ink} fill="none" strokeWidth={1.2}>
          {meta.grids.map((gr, idx) => {
            const count = meta.grids!.length;
            const slotW = 360 / count;
            const cell = 15;
            const gw = gr.cols * cell;
            const gh = gr.rows * cell;
            const x0 = 10 + idx * slotW + (slotW - gw) / 2;
            const y0 = 36 + (130 - gh) / 2;
            return (
              <g key={idx}>
                <rect x={x0} y={y0} width={gw} height={gh} strokeWidth={1.5} />
                {Array.from({ length: gr.cols - 1 }).map((_, c) => (
                  <line key={`c-${c}`} x1={x0 + (c + 1) * cell} y1={y0} x2={x0 + (c + 1) * cell} y2={y0 + gh} />
                ))}
                {Array.from({ length: gr.rows - 1 }).map((_, r) => (
                  <line key={`r-${r}`} x1={x0} y1={y0 + (r + 1) * cell} x2={x0 + gw} y2={y0 + (r + 1) * cell} />
                ))}
                <text x={x0 + gw / 2} y={y0 + gh + 20} textAnchor="middle" fontSize="11.5" fontFamily="'Amiri', serif" fontWeight="700" fill={ink} stroke="none">
                  المرصوفة {idx + 1}
                </text>
              </g>
            );
          })}
        </g>
      )}
      {/* 1. THALES BUTTERFLY — Dynamic vertices, equal angle arcs, segment measurements & ? unknown */}
      {schematic === 'thales_butterfly' && (() => {
        const bf = meta.butterfly ?? {
          center: 'M',
          topLeft: 'B',
          botLeft: 'C',
          topRight: 'D',
          botRight: 'A',
          parallelMark: true,
        };
        const { center, topLeft, botLeft, topRight, botRight, parallelMark, rightAngleAt } = bf;
        // Left wing slightly smaller for visual clarity (authentic Algerian exam figure proportions)
        // Center = (176, 102)
        // Line 1: botLeft(74, 152) -> center(176, 102) -> topRight(306, 38)
        // Line 2: topLeft(74, 48) -> center(176, 102) -> botRight(306, 170)
        const lx = 76;
        const rx = 304;
        const cx = 176;
        const cy = 102;
        const tlY = 48;
        const blY = 152;
        const trY = 38;
        const brY = 168;

        const tagTL_C = segTag(topLeft, center);
        const tagBL_C = segTag(botLeft, center);
        const tagTR_C = segTag(topRight, center);
        const tagBR_C = segTag(botRight, center);
        const tagLeft = segTag(topLeft, botLeft);
        const tagRight = segTag(topRight, botRight);
        const tagDiag1 = segTag(botLeft, topRight);
        const tagDiag2 = segTag(topLeft, botRight);

        const hasEqAngles = Boolean(equalAngles);

        return (
          <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.65} strokeLinecap="round">
            {/* Two intersecting lines */}
            <line x1={lx} y1={tlY} x2={rx} y2={brY} />
            <line x1={lx} y1={blY} x2={rx} y2={trY} />

            {/* Two opposite segments (parallel or opposite wings) */}
            <line x1={lx} y1={tlY} x2={lx} y2={blY} stroke="var(--teal, #25788C)" strokeWidth={1.9} />
            <line x1={rx} y1={trY} x2={rx} y2={brY} stroke="var(--teal, #25788C)" strokeWidth={1.9} />

            {/* Equal alternate-interior angle arcs if ABC = DKA etc. */}
            {hasEqAngles && (
              <>
                <path d={`M ${lx} ${tlY + 24} A 24 24 0 0 0 ${lx + 21} ${tlY + 11}`} stroke="var(--red, #B83227)" strokeWidth={1.5} />
                <path d={`M ${rx} ${brY - 24} A 24 24 0 0 0 ${rx - 21} ${brY - 11}`} stroke="var(--red, #B83227)" strokeWidth={1.5} />
              </>
            )}

            {/* Parallel chevrons when // or ∥ */}
            {parallelMark && !hasEqAngles && (
              <>
                <polyline points={`${lx - 4},104 ${lx},97 ${lx + 4},104`} stroke="var(--teal, #25788C)" strokeWidth={1.3} />
                <polyline points={`${rx - 4},106 ${rx},99 ${rx + 4},106`} stroke="var(--teal, #25788C)" strokeWidth={1.3} />
              </>
            )}

            {/* Right-angle markers if perpendicular to transversal */}
            {rightAngleAt && (
              <>
                <polyline points={`${lx},${blY - 12} ${lx + 11},${blY - 12} ${lx + 11},${blY - 5}`} stroke="var(--red, #B83227)" strokeWidth={1.3} />
                <polyline points={`${rx},${trY + 12} ${rx - 11},${trY + 12} ${rx - 11},${trY + 5}`} stroke="var(--red, #B83227)" strokeWidth={1.3} />
              </>
            )}

            {/* Vertices */}
            <circle cx={cx} cy={cy} r={3.2} fill="var(--red, #B83227)" stroke="none" />
            <circle cx={lx} cy={tlY} r={2.5} fill="var(--ink, #141C1A)" stroke="none" />
            <circle cx={lx} cy={blY} r={2.5} fill="var(--ink, #141C1A)" stroke="none" />
            <circle cx={rx} cy={trY} r={2.5} fill="var(--ink, #141C1A)" stroke="none" />
            <circle cx={rx} cy={brY} r={2.5} fill="var(--ink, #141C1A)" stroke="none" />

            {/* Vertex letters */}
            <text x={cx} y={cy - 12} textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="'STIX Two Text',serif" fill="var(--red, #B83227)" stroke="none">{center}</text>
            <text x={lx - 14} y={tlY + 4} textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="'STIX Two Text',serif" fill="var(--ink, #141C1A)" stroke="none">{topLeft}</text>
            <text x={lx - 14} y={blY + 5} textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="'STIX Two Text',serif" fill="var(--ink, #141C1A)" stroke="none">{botLeft}</text>
            <text x={rx + 14} y={trY + 4} textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="'STIX Two Text',serif" fill="var(--ink, #141C1A)" stroke="none">{topRight}</text>
            <text x={rx + 14} y={brY + 5} textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="'STIX Two Text',serif" fill="var(--ink, #141C1A)" stroke="none">{botRight}</text>

            {/* On-edge measurements & ? unknown */}
            {tagTL_C && <EdgeLabel x={(lx + cx) / 2 + 6} y={(tlY + cy) / 2 - 8} text={tagTL_C.text} isUnknown={tagTL_C.unk} />}
            {tagBL_C && <EdgeLabel x={(lx + cx) / 2 + 8} y={(blY + cy) / 2 + 16} text={tagBL_C.text} isUnknown={tagBL_C.unk} />}
            {tagTR_C && <EdgeLabel x={(cx + rx) / 2 - 4} y={(cy + trY) / 2 - 9} text={tagTR_C.text} isUnknown={tagTR_C.unk} />}
            {tagBR_C && <EdgeLabel x={(cx + rx) / 2 - 6} y={(cy + brY) / 2 + 17} text={tagBR_C.text} isUnknown={tagBR_C.unk} />}
            {tagLeft && <EdgeLabel x={lx - 26} y={(tlY + blY) / 2 + 4} text={tagLeft.text} isUnknown={tagLeft.unk} anchor="end" />}
            {tagRight && <EdgeLabel x={rx + 26} y={(trY + brY) / 2 + 4} text={tagRight.text} isUnknown={tagRight.unk} anchor="start" />}
            {tagDiag1 && !tagBL_C && !tagTR_C && (
              <EdgeLabel x={cx + 26} y={cy - 28} text={`${botLeft}${topRight} = ${tagDiag1.text}`} isUnknown={tagDiag1.unk} />
            )}
            {tagDiag2 && !tagTL_C && !tagBR_C && (
              <EdgeLabel x={cx + 26} y={cy + 34} text={`${topLeft}${botRight} = ${tagDiag2.text}`} isUnknown={tagDiag2.unk} />
            )}
          </g>
        );
      })()}

      {/* 2. THALES TRIANGLE — Triangle with interior parallel line */}
      {schematic === 'thales_triangle' && (() => {
        const tt = meta.thalesTri ?? {
          apex: 'A',
          baseLeft: 'B',
          baseRight: 'C',
          cutLeft: 'M',
          cutRight: 'N',
          rightAtApex: false,
        };
        const ax = tt.rightAtApex ? 90 : 178;
        const ay = 30;
        const blx = 90;
        const bly = 166;
        const brx = 304;
        const bry = 166;
        const ratio = 0.48;
        const clx = ax + (blx - ax) * ratio;
        const cly = ay + (bly - ay) * ratio;
        const crx = ax + (brx - ax) * ratio;
        const cry = ay + (bry - ay) * ratio;

        const tagCL = segTag(tt.apex, tt.cutLeft);
        const tagCR = segTag(tt.apex, tt.cutRight);
        const tagCut = segTag(tt.cutLeft, tt.cutRight);
        const tagBase = segTag(tt.baseLeft, tt.baseRight);
        const tagLeftFull = segTag(tt.apex, tt.baseLeft);
        const tagRightFull = segTag(tt.apex, tt.baseRight);

        return (
          <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.65} strokeLinecap="round">
            <polygon points={`${ax},${ay} ${blx},${bly} ${brx},${bry}`} />
            <line x1={clx} y1={cly} x2={crx} y2={cry} stroke="var(--teal, #25788C)" strokeWidth={1.9} />
            <line x1={blx} y1={bly} x2={brx} y2={bry} stroke="var(--teal, #25788C)" strokeWidth={1.9} />
            {tt.rightAtApex && (
              <polyline points={`${ax},${ay + 14} ${ax + 14},${ay + 14} ${ax + 14},${ay}`} stroke="var(--red, #B83227)" strokeWidth={1.3} />
            )}

            <circle cx={clx} cy={cly} r={2.8} fill="var(--teal, #25788C)" stroke="none" />
            <circle cx={crx} cy={cry} r={2.8} fill="var(--teal, #25788C)" stroke="none" />

            <text x={ax} y={ay - 9} textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="'STIX Two Text',serif" fill="var(--ink, #141C1A)" stroke="none">{tt.apex}</text>
            <text x={blx - 13} y={bly + 6} textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="'STIX Two Text',serif" fill="var(--ink, #141C1A)" stroke="none">{tt.baseLeft}</text>
            <text x={brx + 13} y={bry + 6} textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="'STIX Two Text',serif" fill="var(--ink, #141C1A)" stroke="none">{tt.baseRight}</text>
            <text x={clx - 14} y={cly + 4} textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="'STIX Two Text',serif" fill="var(--teal, #25788C)" stroke="none">{tt.cutLeft}</text>
            <text x={crx + 14} y={cry + 4} textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="'STIX Two Text',serif" fill="var(--teal, #25788C)" stroke="none">{tt.cutRight}</text>

            {tagCL && <EdgeLabel x={(ax + clx) / 2 - 22} y={(ay + cly) / 2} text={tagCL.text} isUnknown={tagCL.unk} />}
            {tagCR && <EdgeLabel x={(ax + crx) / 2 + 24} y={(ay + cry) / 2} text={tagCR.text} isUnknown={tagCR.unk} />}
            {tagCut && <EdgeLabel x={(clx + crx) / 2} y={cly - 7} text={tagCut.text} isUnknown={tagCut.unk} />}
            {tagBase && <EdgeLabel x={(blx + brx) / 2} y={bly + 16} text={tagBase.text} isUnknown={tagBase.unk} />}
            {tagLeftFull && !tagCL && <EdgeLabel x={(ax + blx) / 2 - 26} y={(ay + bly) / 2} text={tagLeftFull.text} isUnknown={tagLeftFull.unk} />}
            {tagRightFull && !tagCR && <EdgeLabel x={(ax + brx) / 2 + 28} y={(ay + bry) / 2} text={tagRightFull.text} isUnknown={tagRightFull.unk} />}
          </g>
        );
      })()}

      {/* 3. CIRCLE + INSCRIBED SQUARE */}
      {schematic === 'circle_square' && (() => {
        const v = meta.quad?.v ?? ['A', 'B', 'C', 'D'];
        const center = meta.circle?.center ?? 'M';
        return (
          <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.6}>
            <circle cx="190" cy="98" r="70" />
            <rect x="140.5" y="48.5" width="99" height="99" stroke="var(--teal, #25788C)" />
            <line x1="140.5" y1="48.5" x2="239.5" y2="147.5" strokeDasharray="4 3" opacity={0.7} />
            <line x1="239.5" y1="48.5" x2="140.5" y2="147.5" strokeDasharray="4 3" opacity={0.7} />
            <circle cx="190" cy="98" r="2.8" fill="var(--red,#B83227)" stroke="none" />
            <text x="196" y="95" fontSize="12" fill="var(--red,#B83227)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{center}</text>
            <text x="126" y="46" fontSize="12.5" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[0]}</text>
            <text x="244" y="46" fontSize="12.5" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[1]}</text>
            <text x="244" y="159" fontSize="12.5" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[2]}</text>
            <text x="126" y="159" fontSize="12.5" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[3]}</text>
            <text x="268" y="98" fontSize="12" fill="var(--ink,#141C1A)" stroke="none" fontFamily="'STIX Two Text',serif">(C)</text>
          </g>
        );
      })()}

      {/* 4. RIGHT TRIANGLE — Right angle strictly at real vertex! */}
      {schematic === 'right_triangle' && (() => {
        const tr = meta.triangle ?? { v1: 'A', v2: 'B', v3: 'C', rightAt: 'A' };
        const tagLegV = segTag(tr.v1, tr.v2);
        const tagLegH = segTag(tr.v1, tr.v3);
        const tagHyp = segTag(tr.v2, tr.v3);
        const angEntry = Object.entries(angles)[0];
        return (
          <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.7} strokeLinecap="round">
            <polygon points="94,160 286,160 94,44" />
            <polyline points="94,143 111,143 111,160" stroke="var(--red,#B83227)" strokeWidth={1.5} />
            <text x="79" y="170" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{tr.v1}</text>
            <text x="80" y="39" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{tr.v2}</text>
            <text x="292" y="170" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{tr.v3}</text>
            {tagLegV && <EdgeLabel x={64} y={104} text={tagLegV.text} isUnknown={tagLegV.unk} />}
            {tagLegH && <EdgeLabel x={190} y={176} text={tagLegH.text} isUnknown={tagLegH.unk} />}
            {tagHyp && <EdgeLabel x={208} y={92} text={tagHyp.text} isUnknown={tagHyp.unk} />}
            {angEntry && (
              <>
                <path d="M 252 160 A 34 34 0 0 1 258 143" stroke="var(--teal,#25788C)" strokeWidth={1.4} />
                <EdgeLabel x={236} y={150} text={angEntry[1]} />
              </>
            )}
          </g>
        );
      })()}

      {/* 5. GENERAL TRIANGLE */}
      {schematic === 'triangle_general' && (() => {
        const tr = meta.triangle ?? { v1: 'A', v2: 'B', v3: 'C', rightAt: null };
        const t12 = segTag(tr.v1, tr.v2);
        const t23 = segTag(tr.v2, tr.v3);
        const t13 = segTag(tr.v1, tr.v3);
        return (
          <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.7} strokeLinecap="round">
            <polygon points="175,38 78,160 296,160" />
            <text x="175" y="29" textAnchor="middle" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{tr.v1}</text>
            <text x="64" y="168" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{tr.v2}</text>
            <text x="302" y="168" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{tr.v3}</text>
            {t12 && <EdgeLabel x={106} y={94} text={t12.text} isUnknown={t12.unk} />}
            {t13 && <EdgeLabel x={258} y={94} text={t13.text} isUnknown={t13.unk} />}
            {t23 && <EdgeLabel x={187} y={176} text={t23.text} isUnknown={t23.unk} />}
          </g>
        );
      })()}

      {/* 6. PARALLELOGRAM */}
      {schematic === 'parallelogram' && (() => {
        const v = meta.quad?.v ?? ['A', 'B', 'C', 'D'];
        const tTop = segTag(v[0], v[1]);
        const tRight = segTag(v[1], v[2]);
        const tBot = segTag(v[2], v[3]);
        const tLeft = segTag(v[3], v[0]);
        return (
          <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.7} strokeLinecap="round">
            <polygon points="104,46 300,46 266,158 70,158" />
            {meta.quad?.hasDiagonal && (
              <line x1="104" y1="46" x2="266" y2="158" stroke="var(--teal,#25788C)" strokeDasharray="4 3" />
            )}
            <text x="92" y="42" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[0]}</text>
            <text x="306" y="42" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[1]}</text>
            <text x="272" y="172" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[2]}</text>
            <text x="56" y="172" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[3]}</text>
            {tTop && <EdgeLabel x={202} y={37} text={tTop.text} isUnknown={tTop.unk} />}
            {tRight && <EdgeLabel x={306} y={106} text={tRight.text} isUnknown={tRight.unk} />}
            {tBot && <EdgeLabel x={168} y={176} text={tBot.text} isUnknown={tBot.unk} />}
            {tLeft && <EdgeLabel x={64} y={106} text={tLeft.text} isUnknown={tLeft.unk} />}
          </g>
        );
      })()}

      {/* 7. RECTANGLE */}
      {schematic === 'rectangle_diag' && (() => {
        const v = meta.quad?.v ?? ['A', 'B', 'C', 'D'];
        const tTop = segTag(v[0], v[1]);
        const tRight = segTag(v[1], v[2]);
        const tLeft = segTag(v[3], v[0]);
        return (
          <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.65}>
            <rect x="74" y="42" width="232" height="118" />
            <polyline points="74,56 88,56 88,42" stroke="var(--red,#B83227)" strokeWidth={1.2} />
            {meta.quad?.hasDiagonal && (
              <line x1="74" y1="160" x2="306" y2="42" stroke="var(--teal,#25788C)" strokeDasharray="4 3" />
            )}
            <text x="61" y="38" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[0]}</text>
            <text x="311" y="38" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[1]}</text>
            <text x="311" y="172" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[2]}</text>
            <text x="61" y="172" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[3]}</text>
            {tTop && <EdgeLabel x={190} y={33} text={tTop.text} isUnknown={tTop.unk} />}
            {tRight && <EdgeLabel x={336} y={104} text={tRight.text} isUnknown={tRight.unk} />}
            {tLeft && !tRight && <EdgeLabel x={46} y={104} text={tLeft.text} isUnknown={tLeft.unk} />}
          </g>
        );
      })()}

      {/* 8. SQUARE */}
      {schematic === 'square_shape' && (() => {
        const v = meta.quad?.v ?? ['A', 'B', 'C', 'D'];
        return (
          <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.65}>
            <rect x="132" y="42" width="116" height="116" />
            <polyline points="132,56 146,56 146,42" stroke="var(--red,#B83227)" strokeWidth={1.3} />
            {/* Equal side ticks */}
            <line x1="187" y1="37" x2="193" y2="47" stroke="var(--teal,#25788C)" strokeWidth={1.3} />
            <line x1="187" y1="153" x2="193" y2="163" stroke="var(--teal,#25788C)" strokeWidth={1.3} />
            <line x1="127" y1="97" x2="137" y2="103" stroke="var(--teal,#25788C)" strokeWidth={1.3} />
            <line x1="243" y1="97" x2="253" y2="103" stroke="var(--teal,#25788C)" strokeWidth={1.3} />
            {meta.quad?.hasDiagonal && (
              <line x1="248" y1="42" x2="132" y2="158" stroke="var(--teal,#25788C)" strokeDasharray="4 3" />
            )}
            <text x="119" y="39" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[0]}</text>
            <text x="254" y="39" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[1]}</text>
            <text x="254" y="170" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[2]}</text>
            <text x="119" y="170" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{v[3]}</text>
          </g>
        );
      })()}

      {/* 9. CIRCLE WITH DIAMETER & OPTIONAL INSCRIBED POINT */}
      {schematic === 'circle_angle' && (() => {
        const c = meta.circle ?? { center: 'O', diamA: 'A', diamB: 'B', pointC: 'M', radiusLabel: null };
        return (
          <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.6}>
            <circle cx="190" cy="100" r="68" />
            <line x1="122" y1="100" x2="258" y2="100" stroke="var(--teal,#25788C)" strokeWidth={1.8} />
            {c.pointC && (
              <>
                <line x1="122" y1="100" x2="225" y2="42" />
                <line x1="258" y1="100" x2="225" y2="42" />
                <line x1="190" y1="100" x2="225" y2="42" stroke="var(--red,#B83227)" strokeDasharray="4 3" />
                <circle cx="225" cy="42" r="2.6" fill="var(--ink,#141C1A)" stroke="none" />
                <text x="231" y="37" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{c.pointC}</text>
              </>
            )}
            <circle cx="190" cy="100" r="2.8" fill="var(--red,#B83227)" stroke="none" />
            <text x="186" y="118" fontSize="12.5" fill="var(--red,#B83227)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{c.center}</text>
            <text x="108" y="104" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{c.diamA}</text>
            <text x="265" y="104" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{c.diamB}</text>
            {c.radiusLabel && <EdgeLabel x={156} y={93} text={`r = ${c.radiusLabel}`} />}
          </g>
        );
      })()}

      {/* 10. ANGLE / STRAIGHT LINE */}
      {schematic === 'angle_line' && (() => {
        const a = meta.angleData ?? { vertex: 'C', left: 'A', right: 'B', ray: 'E', degText: null, isStraight: true };
        return (
          <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.7} strokeLinecap="round">
            <line x1={a.isStraight ? 52 : 190} y1="146" x2="328" y2="146" />
            <line x1="190" y1="146" x2="274" y2="62" stroke="var(--teal,#25788C)" />
            <path d="M 228 146 A 38 38 0 0 0 217 119" stroke="var(--red,#B83227)" strokeWidth={1.5} />
            <circle cx="190" cy="146" r="2.8" fill="var(--ink,#141C1A)" stroke="none" />
            {a.isStraight && (
              <text x="54" y="166" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{a.left}</text>
            )}
            <text x="186" y="166" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{a.vertex}</text>
            <text x="318" y="166" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{a.isStraight ? a.right : a.left}</text>
            <text x="280" y="58" fontSize="13" fill="var(--teal,#25788C)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{a.ray}</text>
            {a.degText && <EdgeLabel x={246} y={132} text={a.degText} />}
          </g>
        );
      })()}

      {/* 11. SEGMENT + MIDPOINT (+ PERPENDICULAR BISECTOR) */}
      {schematic === 'segment_mid' && (() => {
        const sg = meta.segment ?? { a: 'A', b: 'B', mid: 'M', hasPerp: false, perpName: null };
        const fullTag = segTag(sg.a, sg.b);
        return (
          <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.8}>
            <line x1="64" y1="106" x2="316" y2="106" stroke="var(--teal,#25788C)" />
            <line x1="64" y1="97" x2="64" y2="115" />
            <line x1="316" y1="97" x2="316" y2="115" />
            {sg.hasPerp ? (
              <>
                <line x1="190" y1="30" x2="190" y2="178" stroke="var(--red,#B83227)" strokeDasharray="5 3" strokeWidth={1.5} />
                <polyline points="190,94 202,94 202,106" stroke="var(--red,#B83227)" strokeWidth={1.3} />
                {sg.perpName && (
                  <text x="200" y="42" fontSize="12" fill="var(--red,#B83227)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">({sg.perpName})</text>
                )}
              </>
            ) : (
              <line x1="190" y1="97" x2="190" y2="115" stroke="var(--red,#B83227)" />
            )}
            <line x1="124" y1="100" x2="130" y2="112" stroke="var(--red,#B83227)" strokeWidth={1.3} />
            <line x1="250" y1="100" x2="256" y2="112" stroke="var(--red,#B83227)" strokeWidth={1.3} />
            <text x="60" y="134" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{sg.a}</text>
            <text x="176" y="134" fontSize="13" fill="var(--red,#B83227)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{sg.mid}</text>
            <text x="310" y="134" fontSize="13" fill="var(--ink,#141C1A)" stroke="none" fontWeight="700" fontFamily="'STIX Two Text',serif">{sg.b}</text>
            {fullTag && <EdgeLabel x={190} y={82} text={`${sg.a}${sg.b} = ${fullTag.text}`} />}
          </g>
        );
      })()}

      {/* 12. 3D SOLIDS (Cuboid, Cube, Pyramid, Cone, Cylinder) */}
      {schematic === 'solid_3d' && (() => {
        const sk = meta.solidKind ?? 'cuboid';
        if (sk === 'cone') {
          return (
            <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.6}>
              <ellipse cx="190" cy="148" rx="68" ry="20" strokeDasharray="4 3" opacity={0.65} />
              <path d="M 122 148 A 68 20 0 0 0 258 148" />
              <line x1="190" y1="36" x2="122" y2="148" />
              <line x1="190" y1="36" x2="258" y2="148" />
              <line x1="190" y1="36" x2="190" y2="148" stroke="var(--red,#B83227)" strokeDasharray="4 3" />
              <line x1="190" y1="148" x2="258" y2="148" stroke="var(--teal,#25788C)" strokeDasharray="4 3" />
              <polyline points="190,136 202,136 202,148" stroke="var(--red,#B83227)" strokeWidth={1.2} />
            </g>
          );
        }
        if (sk === 'pyramid') {
          return (
            <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.6}>
              <polygon points="104,158 240,158 282,126 146,126" strokeDasharray="4 3" opacity={0.65} />
              <polyline points="104,158 240,158 282,126" />
              <line x1="193" y1="36" x2="104" y2="158" />
              <line x1="193" y1="36" x2="240" y2="158" />
              <line x1="193" y1="36" x2="282" y2="126" />
              <line x1="193" y1="36" x2="146" y2="126" strokeDasharray="4 3" opacity={0.65} />
              <line x1="193" y1="36" x2="193" y2="142" stroke="var(--red,#B83227)" strokeDasharray="4 3" />
            </g>
          );
        }
        if (sk === 'cylinder') {
          return (
            <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.6}>
              <ellipse cx="190" cy="54" rx="58" ry="18" />
              <ellipse cx="190" cy="148" rx="58" ry="18" strokeDasharray="4 3" opacity={0.6} />
              <path d="M 132 148 A 58 18 0 0 0 248 148" />
              <line x1="132" y1="54" x2="132" y2="148" />
              <line x1="248" y1="54" x2="248" y2="148" />
              <line x1="190" y1="54" x2="190" y2="148" stroke="var(--red,#B83227)" strokeDasharray="4 3" />
            </g>
          );
        }
        const w = sk === 'cube' ? 104 : 152;
        const h = sk === 'cube' ? 104 : 84;
        const x0 = sk === 'cube' ? 116 : 92;
        const y0 = 66;
        const dx = 46;
        const dy = -30;
        return (
          <g stroke="var(--ink, #141C1A)" fill="none" strokeWidth={1.6}>
            <rect x={x0} y={y0} width={w} height={h} />
            <polyline points={`${x0},${y0} ${x0 + dx},${y0 + dy} ${x0 + w + dx},${y0 + dy} ${x0 + w},${y0}`} />
            <polyline points={`${x0 + w + dx},${y0 + dy} ${x0 + w + dx},${y0 + h + dy} ${x0 + w},${y0 + h}`} />
            <line x1={x0} y1={y0 + h} x2={x0 + dx} y2={y0 + h + dy} strokeDasharray="4 3" opacity={0.55} />
            <line x1={x0 + dx} y1={y0 + dy} x2={x0 + dx} y2={y0 + h + dy} strokeDasharray="4 3" opacity={0.55} />
            <line x1={x0 + dx} y1={y0 + h + dy} x2={x0 + w + dx} y2={y0 + h + dy} strokeDasharray="4 3" opacity={0.55} />
          </g>
        );
      })()}

      {/* 13. ANALOG CLOCK FACES (Primary) */}
      {schematic === 'clock_faces' && meta.clocks && (
        <g stroke="var(--ink, #141C1A)" fill="none">
          {meta.clocks.map((ck, idx) => {
            const count = meta.clocks!.length;
            const cx = (380 / (count + 1)) * (idx + 1);
            const cy = 98;
            const r = 46;
            const minAngle = (ck.m / 60) * 2 * Math.PI - Math.PI / 2;
            const hrAngle = (((ck.h % 12) + ck.m / 60) / 12) * 2 * Math.PI - Math.PI / 2;
            return (
              <g key={idx}>
                <circle cx={cx} cy={cy} r={r} strokeWidth={1.7} />
                {[12, 3, 6, 9].map((n) => {
                  const a = ((n % 12) / 12) * 2 * Math.PI - Math.PI / 2;
                  return (
                    <text key={n} x={cx + Math.cos(a) * (r - 11)} y={cy + Math.sin(a) * (r - 11) + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--ink,#141C1A)" stroke="none">
                      {n}
                    </text>
                  );
                })}
                <line x1={cx} y1={cy} x2={cx + Math.cos(hrAngle) * 24} y2={cy + Math.sin(hrAngle) * 24} stroke="var(--ink,#141C1A)" strokeWidth={2.5} strokeLinecap="round" />
                <line x1={cx} y1={cy} x2={cx + Math.cos(minAngle) * 34} y2={cy + Math.sin(minAngle) * 34} stroke="var(--teal,#25788C)" strokeWidth={1.7} strokeLinecap="round" />
                <circle cx={cx} cy={cy} r={2.8} fill="var(--red,#B83227)" stroke="none" />
              </g>
            );
          })}
        </g>
      )}

      {/* 14. FRACTION BARS (Unshaded prompt-only) */}
      {schematic === 'fraction_bars' && meta.fractions && (
        <g stroke="var(--ink, #141C1A)" fill="none">
          {meta.fractions.map((fr, idx) => {
            const y = 32 + idx * 54;
            const barW = 240;
            const cellW = barW / fr.den;
            return (
              <g key={idx}>
                <text x="48" y={y + 22} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--teal,#25788C)" stroke="none" fontFamily="'STIX Two Text',serif">
                  {fr.num}/{fr.den}
                </text>
                <rect x="86" y={y} width={barW} height={32} strokeWidth={1.6} />
                {Array.from({ length: fr.den - 1 }).map((_, k) => (
                  <line key={k} x1={86 + cellW * (k + 1)} y1={y} x2={86 + cellW * (k + 1)} y2={y + 32} strokeWidth={1.2} />
                ))}
              </g>
            );
          })}
        </g>
      )}

      {/* Compact dimensions footnote at bottom (omitted when dimensions are already drawn on edges) */}
      {dimensions.length > 0 && !inlineDimsRendered && (
        <text
          x="190"
          y="202"
          textAnchor="middle"
          fontSize="10.5"
          fill={muted}
          fontFamily="'STIX Two Text', Georgia, serif"
          direction="ltr"
        >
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
  canDrawNow?: boolean;
  onOpenDrawing?: () => void;
  bare?: boolean;
  monochrome?: boolean;
}> = ({ detection, hasFigure, canDrawNow = true, onOpenDrawing, bare = false, monochrome = false }) => {
  const hasVisual = hasRenderableGeoVisual(detection);
  if (!hasVisual && !hasFigure) return null;

  const svgElement = (
    <>
      {detection.functions.length > 0 && (
        <FunctionGraphSvg
          functions={detection.functions}
          verticalAsymptotes={detection.verticalAsymptotes}
          obliqueAsymptote={detection.obliqueAsymptote}
          monochrome={monochrome}
        />
      )}

      {detection.functions.length === 0 && detection.points2D.length >= 2 && (
        <CoordinatePointsSvg points={detection.points2D} monochrome={monochrome} />
      )}

      {detection.functions.length === 0 &&
        detection.points2D.length < 2 &&
        detection.points1D.length >= 2 && (
          <NumberLineSvg points={detection.points1D} monochrome={monochrome} />
        )}

      {detection.functions.length === 0 &&
        detection.points2D.length < 2 &&
        detection.points1D.length < 2 &&
        detection.schematic && (
          <GeometrySchematicSvg
            schematic={detection.schematic}
            dimensions={detection.dimensions}
            meta={detection.meta}
            monochrome={monochrome}
          />
        )}
    </>
  );

  // Bare mode (used inside PromptFigureWithZoom & PaperDiagnosticSheet — zero double boxes)
  if (bare) {
    if (!hasVisual) return null;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
        {svgElement}
        {!monochrome &&
          detection.schematic &&
          detection.schematic !== 'clock_faces' &&
          detection.schematic !== 'fraction_bars' && (
            <span style={{ fontSize: 12, color: 'var(--muted, #4D5D57)' }}>
              رسم تخطيطي للمعطيات (الأبعاد غير حقيقية)
            </span>
          )}
      </div>
    );
  }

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
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: hasVisual ? 10 : 0,
          fontSize: 14,
        }}
      >
        <strong style={{ color: 'var(--ink, #141C1A)' }}>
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
        <div style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          {detection.functions.length > 0 && (
            <span style={{ color: 'var(--muted, #4D5D57)', fontSize: 13.5, direction: 'ltr' }}>
              {detection.functions.map((f) => `${f.label}(x) = ${f.expr}`).join('  ·  ')}
            </span>
          )}
          {hasVisual && canDrawNow && onOpenDrawing && (
            <button
              type="button"
              onClick={onOpenDrawing}
              style={{
                minHeight: 32,
                padding: '0 12px',
                borderRadius: 3,
                border: '1px solid var(--teal, #25788C)',
                background: 'var(--sheet, #fff)',
                color: 'var(--teal, #25788C)',
                fontFamily: "'Alexandria', sans-serif",
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              افتح لوحة الرسم الهندسي
            </button>
          )}
        </div>
      </div>

      {svgElement}

      {!hasVisual && hasFigure && (
        <div style={{ marginTop: 8 }}>
          <p style={{ margin: 0, fontSize: 15.5, color: 'var(--muted,#4D5D57)', lineHeight: 1.75 }}>
            {canDrawNow
              ? `يتضمّن هذا التمرين شكلاً أو مرصوفة. يمكنك الرسم مباشرة في تبويب «${DRAW_TAB_LABEL}» بالأسفل، أو إنجاز الشكل على ورقتك ثم مقارنة خطواتك بالحل النموذجي.`
              : 'يتضمّن هذا التمرين شكلاً أو مرصوفة — قارن رسمك بالخطوات الموضّحة في الحل النموذجي.'}
          </p>
          {canDrawNow && onOpenDrawing && (
            <button
              type="button"
              onClick={onOpenDrawing}
              style={{
                marginTop: 10,
                minHeight: 38,
                padding: '0 16px',
                borderRadius: 3,
                border: '1px solid var(--teal, #25788C)',
                background: 'var(--teal, #25788C)',
                color: 'var(--teal-ink, #FDFCF9)',
                fontFamily: "'Alexandria', sans-serif",
                fontSize: 13.5,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              افتح لوحة الرسم الهندسي الآن
            </button>
          )}
        </div>
      )}
    </div>
  );
};
