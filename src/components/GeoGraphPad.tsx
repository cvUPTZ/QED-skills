import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdaptiveBoardType,
  AdaptiveToolId,
  AdaptiveWorkspaceProfile,
  BOARD_LABELS_AR,
} from '../lib/geoWorkspaceProfile';

/* =========================================================================
   Adaptive Geometry, Coordinate, Solid & Statistics Drawing Studio (1AP–3AS)
   Adapts automatically to every Algerian curriculum question:
   - 6 paper boards: Orthonormal plane, Squared grid, Geometry drafting sheet,
     Graduated number line, 3D Isometric dot sheet, Statistics/Chart grid
   - Adaptive bounds + zoom fitted to question coordinates/values
   - Grade & topic-tailored tool palette: point, segment (with live ruler
     length), line, vector (with components), compass circle (with radius),
     closed polygon, 3-point protractor angle (with live degrees), right-angle
     square ∟, bar chart column, freehand pen, and 1AS–3AS function plotter
   - Solid / dashed line style, grid snap toggle, 4 student pen inks,
     optional reference overlay of question givens, and 1-tap answer insertion
   ========================================================================= */

export type GeoBoardType = AdaptiveBoardType;
export type GeoTool = AdaptiveToolId;
export const DRAW_TAB_LABEL = 'رسم هندسي ومعلم';

export type PenInk = 'blue' | 'teal' | 'red' | 'ink';

const INK_COLOR: Record<PenInk, string> = {
  blue: 'var(--blue,#164E9F)',
  teal: 'var(--teal,#25788C)',
  red: 'var(--red,#B83227)',
  ink: 'var(--ink,#141C1A)',
};

export interface GeoPointItem {
  id: string;
  label: string;
  gx: number;
  gy: number;
  ink?: PenInk;
}

export interface GeoShapeItem {
  id: string;
  kind: 'segment' | 'line' | 'vector' | 'circle' | 'rightangle' | 'bar';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  dashed?: boolean;
  ink?: PenInk;
}

export interface GeoPolygonItem {
  id: string;
  vertices: Array<{ gx: number; gy: number }>;
  dashed?: boolean;
  ink?: PenInk;
}

export interface GeoAngleItem {
  id: string;
  ax: number;
  ay: number;
  vx: number;
  vy: number;
  bx: number;
  by: number;
  deg: number;
  ink?: PenInk;
}

export interface GeoCurveItem {
  id: string;
  expr: string;
  ink?: PenInk;
  dashed?: boolean;
}

export interface GeoStrokeItem {
  id: string;
  pts: Array<{ x: number; y: number }>;
  ink?: PenInk;
  dashed?: boolean;
}

export interface GeoDrawingSnapshot {
  board: GeoBoardType;
  points: GeoPointItem[];
  shapes: GeoShapeItem[];
  strokes: GeoStrokeItem[];
  polygons?: GeoPolygonItem[];
  angles?: GeoAngleItem[];
  curves?: GeoCurveItem[];
}

export const EMPTY_GEO_DRAWING: GeoDrawingSnapshot = {
  board: 'plane',
  points: [],
  shapes: [],
  strokes: [],
  polygons: [],
  angles: [],
  curves: [],
};

export function hasGeoDrawingContent(d?: GeoDrawingSnapshot | null): boolean {
  if (!d) return false;
  return (
    d.points.length > 0 ||
    d.shapes.length > 0 ||
    d.strokes.length > 0 ||
    (d.polygons?.length ?? 0) > 0 ||
    (d.angles?.length ?? 0) > 0 ||
    (d.curves?.length ?? 0) > 0
  );
}

const LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'M', 'N', 'P', 'R', 'S', 'T', 'K', 'I', 'J'];

const TOOL_LABELS: Record<GeoTool, string> = {
  point: 'نقطة',
  segment: 'قطعة',
  line: 'مستقيم',
  vector: 'شعاع',
  circle: 'دائرة',
  polygon: 'مضلّع',
  angle: 'زاوية °',
  rightangle: 'قائمة ∟',
  bar: 'عمود',
  pen: 'قلم حر',
};

const W = 560;
const H = 360;

const fmtCoord = (v: number) => {
  const rounded = Math.round(v * 10) / 10;
  return String(Object.is(rounded, -0) ? 0 : rounded).replace('.', ',');
};

/** Safe lightweight evaluator for plotted student curves f(x) */
function evalStudentCurve(rawExpr: string, xVal: number): number | null {
  try {
    let s = rawExpr
      .replace(/^[a-zA-Z]\s*\(\s*x\s*\)\s*=/, '')
      .replace(/^y\s*=/, '')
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

    if (!s) return null;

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
          left /= right;
        } else {
          left *= right;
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
    return Number.isFinite(out) ? out : null;
  } catch {
    return null;
  }
}

function buildCurvePolylines(
  expr: string,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  toSvgX: (x: number) => number,
  toSvgY: (y: number) => number
): string[] {
  const segments: string[] = [];
  let current: string[] = [];
  const steps = 220;
  const spanY = yMax - yMin;
  let prevY: number | null = null;

  for (let i = 0; i <= steps; i++) {
    const x = xMin + ((xMax - xMin) * i) / steps;
    const y = evalStudentCurve(expr, x);
    if (
      y === null ||
      y < yMin - spanY * 0.5 ||
      y > yMax + spanY * 0.5 ||
      (prevY !== null && Math.abs(y - prevY) > spanY * 0.9)
    ) {
      if (current.length > 1) segments.push(current.join(' '));
      current = [];
      prevY = null;
      continue;
    }
    current.push(`${toSvgX(x).toFixed(1)},${toSvgY(y).toFixed(1)}`);
    prevY = y;
  }
  if (current.length > 1) segments.push(current.join(' '));
  return segments;
}

function computeAngleDeg(
  ax: number,
  ay: number,
  vx: number,
  vy: number,
  bx: number,
  by: number
): number {
  const v1x = ax - vx;
  const v1y = ay - vy;
  const v2x = bx - vx;
  const v2y = by - vy;
  const n1 = Math.hypot(v1x, v1y);
  const n2 = Math.hypot(v2x, v2y);
  if (n1 < 1e-6 || n2 < 1e-6) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (n1 * n2)));
  return Math.round((Math.acos(cos) * 180) / Math.PI);
}

const CSS = `
.gp{border:1px solid var(--border-strong,#B6C2BC);border-top:2px solid var(--ink,#141C1A);border-radius:3px;overflow:hidden;background:var(--sheet,#fff);font-family:'Tajawal',system-ui,sans-serif}
.gp-tip{padding:7px 12px;border-bottom:1px solid var(--border,#D9E0DC);background:color-mix(in srgb,var(--teal,#25788C) 5%,var(--sheet,#fff));font-size:13.5px;color:var(--muted,#4D5D57);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.gp-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;
  border-bottom:1px solid var(--border,#D9E0DC);background:var(--band,#F3F5F2)}
.gp-subbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:7px 12px;
  border-bottom:1px solid var(--border,#D9E0DC);background:var(--sheet,#fff)}
.gp-grp{display:flex;flex-wrap:wrap;align-items:center;gap:4px}
.gp-btn{min-height:34px;padding:0 10px;border:1px solid var(--border-strong,#B6C2BC);border-radius:3px;background:var(--sheet,#fff);color:var(--ink,#141C1A);
  font-family:'Alexandria',sans-serif;font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;
  transition:background-color 110ms ease,color 110ms ease,border-color 110ms ease}
.gp-btn:hover{border-color:var(--teal,#25788C);color:var(--teal,#25788C)}
.gp-btn[aria-pressed=true]{background:var(--teal,#25788C);border-color:var(--teal,#25788C);color:var(--teal-ink,#FDFCF9)}
.gp-btn.sub{min-height:30px;padding:0 9px;font-size:11.5px}
.gp-btn.danger{border-color:color-mix(in srgb,var(--red,#B83227) 42%,var(--border-strong,#B6C2BC));color:var(--red,#B83227);background:transparent}
.gp-btn.danger:hover{background:var(--red,#B83227);border-color:var(--red,#B83227);color:#fff}
.gp-ink{width:22px;height:22px;border-radius:3px;border:2px solid transparent;cursor:pointer;padding:0;display:inline-flex;align-items:center;justify-content:center}
.gp-ink[aria-pressed=true]{border-color:var(--ink,#141C1A);box-shadow:inset 0 0 0 2px var(--sheet,#fff)}
.gp-fn-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:7px 12px;border-bottom:1px solid var(--border,#D9E0DC);background:var(--band,#F3F5F2)}
.gp-fn-input{min-height:32px;flex:1 1 160px;max-width:260px;padding:0 10px;border:1px solid var(--border-strong,#B6C2BC);border-radius:3px;background:var(--sheet,#fff);color:var(--ink,#141C1A);font-family:'STIX Two Text',serif;font-size:15px;direction:ltr;text-align:left}
.gp-fn-input:focus{outline:none;border-color:var(--teal,#25788C)}
.gp-canvas-wrap{position:relative;width:100%;overflow:hidden;touch-action:none;user-select:none;background:var(--sheet,#fff)}
.gp-svg{display:block;width:100%;height:auto;cursor:crosshair}
.gp-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:9px 14px;
  border-top:1px solid var(--border,#D9E0DC);background:var(--band,#F3F5F2);font-size:14px}
.gp-coords{font-family:'STIX Two Text',serif;direction:ltr;color:var(--blue,#164E9F);font-weight:700}
.gp-measure{font-family:'STIX Two Text',serif;direction:ltr;color:var(--teal,#25788C);font-weight:700;font-variant-numeric:tabular-nums}
.gp-ins{font-family:'Alexandria',sans-serif;font-size:12.5px;font-weight:600;color:var(--teal,#25788C);
  border-bottom:1.5px solid color-mix(in srgb,var(--teal,#25788C) 45%,transparent);padding:2px 0;background:none;cursor:pointer}
.gp-ins:hover{border-bottom-color:var(--teal,#25788C)}
`;

let styled = false;
function ensureStyle() {
  if (styled || typeof document === 'undefined') return;
  if (!document.getElementById('qed-geopad-css')) {
    const el = document.createElement('style');
    el.id = 'qed-geopad-css';
    el.textContent = CSS;
    document.head.appendChild(el);
  }
  styled = true;
}

interface GeoGraphPadProps {
  initialBoard?: GeoBoardType;
  profile?: AdaptiveWorkspaceProfile | null;
  value?: GeoDrawingSnapshot;
  onChange?: (next: GeoDrawingSnapshot) => void;
  onInsertText?: (line: string) => void;
  readOnly?: boolean;
}

export const GeoGraphPad: React.FC<GeoGraphPadProps> = ({
  initialBoard = 'plane',
  profile,
  value,
  onChange,
  onInsertText,
  readOnly = false,
}) => {
  ensureStyle();
  const effectiveInitialBoard = profile?.recommendedBoard ?? initialBoard;
  const [internal, setInternal] = useState<GeoDrawingSnapshot>({
    ...EMPTY_GEO_DRAWING,
    board: effectiveInitialBoard,
  });
  const state = value ?? internal;
  const polygons = state.polygons ?? [];
  const angles = state.angles ?? [];
  const curves = state.curves ?? [];

  const setState = (updater: (prev: GeoDrawingSnapshot) => GeoDrawingSnapshot) => {
    const next = updater(state);
    if (!value) setInternal(next);
    onChange?.(next);
  };

  const [tool, setTool] = useState<GeoTool>(profile?.defaultTool ?? 'point');
  const [ink, setInk] = useState<PenInk>('blue');
  const [dashed, setDashed] = useState<boolean>(false);
  const [snapToGrid, setSnapToGrid] = useState<boolean>(true);
  const [showSymmetryAxis, setShowSymmetryAxis] = useState<boolean>(
    Boolean(profile?.reference.hasSymmetryAxis)
  );
  const [showRefOverlay, setShowRefOverlay] = useState<boolean>(true);
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [fnInput, setFnInput] = useState<string>('');
  const [pendingPts, setPendingPts] = useState<Array<{ gx: number; gy: number }>>([]);
  const [hoverPt, setHoverPt] = useState<{ gx: number; gy: number } | null>(null);
  const [activeStroke, setActiveStroke] = useState<Array<{ x: number; y: number }> | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Adapt active tool when profile changes for a new question/sub-question
  useEffect(() => {
    if (profile?.defaultTool) {
      setTool(profile.defaultTool);
    }
    setShowSymmetryAxis(Boolean(profile?.reference.hasSymmetryAxis));
    setZoomScale(1);
    setPendingPts([]);
  }, [profile?.recommendedBoard, profile?.defaultTool, profile?.reference.hasSymmetryAxis]);

  // Compute dynamic bounds from board type + profile + zoom
  const bounds = useMemo(() => {
    if (state.board === 'stats') {
      const xMax = Math.max(4, Math.round(10 * zoomScale));
      const yMax = Math.max(4, Math.round(8 * zoomScale));
      return { xMin: 0, xMax, yMin: 0, yMax };
    }
    if (state.board === 'numberline') {
      const base = profile?.bounds ?? { xMin: -6, xMax: 6, yMin: -4, yMax: 4 };
      if (base.xMin === 0) {
        return { xMin: 0, xMax: Math.max(6, Math.round(base.xMax * zoomScale)), yMin: -4, yMax: 4 };
      }
      const cap = Math.max(4, Math.round(Math.max(Math.abs(base.xMin), Math.abs(base.xMax)) * zoomScale));
      return { xMin: -cap, xMax: cap, yMin: -4, yMax: 4 };
    }
    const base = profile?.bounds ?? { xMin: -6, xMax: 6, yMin: -4, yMax: 4 };
    const sx = Math.max(4, Math.round(((base.xMax - base.xMin) / 2) * zoomScale));
    const sy = Math.max(3, Math.round(((base.yMax - base.yMin) / 2) * zoomScale));
    return { xMin: -sx, xMax: sx, yMin: -sy, yMax: sy };
  }, [state.board, profile?.bounds, zoomScale]);

  const padLeft = state.board === 'stats' ? 38 : 0;
  const padBottom = state.board === 'stats' ? 30 : 0;
  const padTop = state.board === 'stats' ? 14 : 0;
  const padRight = state.board === 'stats' ? 16 : 0;
  const plotW = W - padLeft - padRight;
  const plotH = H - padTop - padBottom;

  const toSvgX = (gx: number) =>
    padLeft + ((gx - bounds.xMin) / (bounds.xMax - bounds.xMin)) * plotW;
  const toSvgY = (gy: number) =>
    padTop + plotH - ((gy - bounds.yMin) / (bounds.yMax - bounds.yMin)) * plotH;
  const fromSvgX = (sx: number) =>
    bounds.xMin + ((sx - padLeft) / plotW) * (bounds.xMax - bounds.xMin);
  const fromSvgY = (sy: number) =>
    bounds.yMin + ((padTop + plotH - sy) / plotH) * (bounds.yMax - bounds.yMin);

  const snapCoord = (v: number) => {
    if (!snapToGrid) return Math.round(v * 10) / 10;
    const step = state.board === 'stats' ? 1 : 0.5;
    return Math.round(v / step) * step;
  };

  const getSvgCoords = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0, gx: 0, gy: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    const sy = ((e.clientY - rect.top) / rect.height) * H;
    const gx = Math.max(bounds.xMin, Math.min(bounds.xMax, snapCoord(fromSvgX(sx))));
    const gy =
      state.board === 'numberline'
        ? 0
        : Math.max(bounds.yMin, Math.min(bounds.yMax, snapCoord(fromSvgY(sy))));
    return { sx, sy, gx, gy };
  };

  const closeActivePolygon = () => {
    if (pendingPts.length >= 3) {
      setState((prev) => ({
        ...prev,
        polygons: [
          ...(prev.polygons ?? []),
          {
            id: `pg-${Date.now()}-${Math.random()}`,
            vertices: pendingPts,
            dashed,
            ink,
          },
        ],
      }));
    }
    setPendingPts([]);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (readOnly) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { sx, sy, gx, gy } = getSvgCoords(e);

    if (tool === 'pen') {
      setActiveStroke([{ x: sx, y: sy }]);
      return;
    }

    if (tool === 'point') {
      const nextLabel = LABELS[state.points.length % LABELS.length];
      setState((prev) => ({
        ...prev,
        points: [
          ...prev.points,
          { id: `p-${Date.now()}-${Math.random()}`, label: nextLabel, gx, gy, ink },
        ],
      }));
      return;
    }

    if (tool === 'bar') {
      const baseY = state.board === 'stats' ? 0 : 0;
      if (Math.abs(gy - baseY) >= 0.25) {
        setState((prev) => ({
          ...prev,
          shapes: [
            ...prev.shapes,
            {
              id: `b-${Date.now()}-${Math.random()}`,
              kind: 'bar',
              x1: gx,
              y1: baseY,
              x2: gx,
              y2: gy,
              ink,
            },
          ],
        }));
      }
      return;
    }

    if (tool === 'polygon') {
      // Close polygon if student clicks near the first vertex with >= 3 vertices
      if (
        pendingPts.length >= 3 &&
        Math.hypot(pendingPts[0].gx - gx, pendingPts[0].gy - gy) <= 0.6
      ) {
        closeActivePolygon();
        return;
      }
      setPendingPts((prev) => [...prev, { gx, gy }]);
      return;
    }

    if (tool === 'angle') {
      if (pendingPts.length < 2) {
        setPendingPts((prev) => [...prev, { gx, gy }]);
      } else {
        const [a, v] = pendingPts;
        const deg = computeAngleDeg(a.gx, a.gy, v.gx, v.gy, gx, gy);
        setState((prev) => ({
          ...prev,
          angles: [
            ...(prev.angles ?? []),
            {
              id: `ang-${Date.now()}-${Math.random()}`,
              ax: a.gx,
              ay: a.gy,
              vx: v.gx,
              vy: v.gy,
              bx: gx,
              by: gy,
              deg,
              ink,
            },
          ],
        }));
        setPendingPts([]);
      }
      return;
    }

    // Two-click tools: segment, line, vector, circle, rightangle
    if (pendingPts.length === 0) {
      setPendingPts([{ gx, gy }]);
    } else {
      const start = pendingPts[0];
      if (start.gx !== gx || start.gy !== gy) {
        setState((prev) => ({
          ...prev,
          shapes: [
            ...prev.shapes,
            {
              id: `s-${Date.now()}-${Math.random()}`,
              kind: tool,
              x1: start.gx,
              y1: start.gy,
              x2: gx,
              y2: gy,
              dashed,
              ink,
            },
          ],
        }));
      }
      setPendingPts([]);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (readOnly) return;
    const { sx, sy, gx, gy } = getSvgCoords(e);
    setHoverPt({ gx, gy });
    if (tool === 'pen' && activeStroke) {
      setActiveStroke((prev) => (prev ? [...prev, { x: sx, y: sy }] : null));
    }
  };

  const handlePointerUp = () => {
    if (readOnly) return;
    if (tool === 'pen' && activeStroke && activeStroke.length > 1) {
      setState((prev) => ({
        ...prev,
        strokes: [...prev.strokes, { id: `st-${Date.now()}`, pts: activeStroke, ink, dashed }],
      }));
    }
    setActiveStroke(null);
  };

  const handleAddCurve = (exprRaw?: string) => {
    const clean = (exprRaw ?? fnInput).trim();
    if (!clean) return;
    setState((prev) => ({
      ...prev,
      curves: [
        ...(prev.curves ?? []),
        { id: `c-${Date.now()}-${Math.random()}`, expr: clean, ink, dashed },
      ],
    }));
    if (!exprRaw) setFnInput('');
  };

  const handleUndo = () => {
    if (pendingPts.length > 0) {
      setPendingPts((prev) => prev.slice(0, -1));
      return;
    }
    setState((prev) => {
      if ((prev.curves?.length ?? 0) > 0) return { ...prev, curves: prev.curves!.slice(0, -1) };
      if ((prev.angles?.length ?? 0) > 0) return { ...prev, angles: prev.angles!.slice(0, -1) };
      if ((prev.polygons?.length ?? 0) > 0) return { ...prev, polygons: prev.polygons!.slice(0, -1) };
      if (prev.strokes.length > 0) return { ...prev, strokes: prev.strokes.slice(0, -1) };
      if (prev.shapes.length > 0) return { ...prev, shapes: prev.shapes.slice(0, -1) };
      if (prev.points.length > 0) return { ...prev, points: prev.points.slice(0, -1) };
      return prev;
    });
  };

  const handleClear = () => {
    setPendingPts([]);
    setActiveStroke(null);
    setState((prev) => ({
      ...prev,
      points: [],
      shapes: [],
      strokes: [],
      polygons: [],
      angles: [],
      curves: [],
    }));
  };

  const renderExtendedLine = (x1: number, y1: number, x2: number, y2: number) => {
    const sx1 = toSvgX(x1);
    const sy1 = toSvgY(y1);
    const sx2 = toSvgX(x2);
    const sy2 = toSvgY(y2);
    const dx = sx2 - sx1;
    const dy = sy2 - sy1;
    const len = Math.hypot(dx, dy) || 1;
    const scale = 1000 / len;
    return {
      ax: sx1 - dx * scale,
      ay: sy1 - dy * scale,
      bx: sx2 + dx * scale,
      by: sy2 + dy * scale,
    };
  };

  const renderRightAngleMark = (vx: number, vy: number, tx: number, ty: number) => {
    const sx1 = toSvgX(vx);
    const sy1 = toSvgY(vy);
    const sx2 = toSvgX(tx);
    const sy2 = toSvgY(ty);
    const dx = sx2 - sx1;
    const dy = sy2 - sy1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = (dx / len) * 14;
    const uy = (dy / len) * 14;
    const px = -uy;
    const py = ux;
    return `M ${(sx1 + ux).toFixed(1)} ${(sy1 + uy).toFixed(1)} L ${(sx1 + ux + px).toFixed(1)} ${(sy1 + uy + py).toFixed(1)} L ${(sx1 + px).toFixed(1)} ${(sy1 + py).toFixed(1)}`;
  };

  const buildSummaryText = (): string => {
    const parts: string[] = [];
    if (state.points.length > 0) {
      if (state.board === 'numberline') {
        parts.push(
          state.points
            .map((p) => `${p.label}(${p.gx > 0 ? '+' : ''}${fmtCoord(p.gx)})`)
            .join(' ، ')
        );
      } else {
        parts.push(
          state.points
            .map((p) => `${p.label}(${fmtCoord(p.gx)} ; ${fmtCoord(p.gy)})`)
            .join(' ، ')
        );
      }
    }
    if (curves.length > 0) {
      parts.push(curves.map((c) => `y = ${c.expr}`).join(' ، '));
    }
    if (angles.length > 0) {
      parts.push(angles.map((a) => `زاوية ${a.deg}°`).join(' ، '));
    }
    const desc: string[] = [];
    const segCount = state.shapes.filter((s) => s.kind === 'segment').length;
    const lineCount = state.shapes.filter((s) => s.kind === 'line').length;
    const vecCount = state.shapes.filter((s) => s.kind === 'vector').length;
    const cirCount = state.shapes.filter((s) => s.kind === 'circle').length;
    const barCount = state.shapes.filter((s) => s.kind === 'bar').length;
    if (segCount) desc.push(`${segCount} قطعة`);
    if (lineCount) desc.push(`${lineCount} مستقيم`);
    if (vecCount) desc.push(`${vecCount} شعاع`);
    if (cirCount) desc.push(`${cirCount} دائرة`);
    if (polygons.length) desc.push(`${polygons.length} مضلّع`);
    if (barCount) desc.push(`${barCount} أعمدة`);
    if (desc.length) parts.push(`رسم: ${desc.join('، ')}`);
    return parts.join(' | ');
  };

  // Live ruler / protractor readout while drawing
  const liveMeasurement = useMemo(() => {
    if (readOnly || !hoverPt) return null;
    if (pendingPts.length === 1 && (tool === 'segment' || tool === 'circle' || tool === 'vector')) {
      const p0 = pendingPts[0];
      const dx = hoverPt.gx - p0.gx;
      const dy = hoverPt.gy - p0.gy;
      const dist = Math.hypot(dx, dy);
      if (tool === 'circle') return `r = ${fmtCoord(dist)}`;
      if (tool === 'vector') return `(${fmtCoord(dx)} ; ${fmtCoord(dy)}) · d = ${fmtCoord(dist)}`;
      return `d = ${fmtCoord(dist)}`;
    }
    if (pendingPts.length === 2 && tool === 'angle') {
      const [a, v] = pendingPts;
      const deg = computeAngleDeg(a.gx, a.gy, v.gx, v.gy, hoverPt.gx, hoverPt.gy);
      return `${deg}°`;
    }
    if (state.board === 'plane' || state.board === 'stats') {
      return `(${fmtCoord(hoverPt.gx)} ; ${fmtCoord(hoverPt.gy)})`;
    }
    if (state.board === 'numberline') {
      return `x = ${fmtCoord(hoverPt.gx)}`;
    }
    return null;
  }, [readOnly, hoverPt, pendingPts, tool, state.board]);

  const availableBoards: GeoBoardType[] =
    profile?.availableBoards ?? ['plane', 'geometry', 'grid', 'numberline', 'isometric', 'stats'];
  const visibleTools: GeoTool[] =
    profile?.primaryTools ?? ['point', 'segment', 'line', 'vector', 'circle', 'polygon', 'angle', 'pen'];

  const hasReferenceData = Boolean(
    profile &&
      (profile.reference.points2D.length > 0 ||
        profile.reference.points1D.length > 0 ||
        profile.reference.verticalAsymptotes.length > 0 ||
        profile.reference.obliqueAsymptote)
  );

  const summary = buildSummaryText();
  const isEmpty = !hasGeoDrawingContent(state);

  // Integer tick steps so axes never crowd when zoomed out
  const xStep = bounds.xMax - bounds.xMin > 16 ? 2 : 1;
  const yStep = bounds.yMax - bounds.yMin > 14 ? 2 : 1;

  const xTicks: number[] = [];
  for (let x = Math.ceil(bounds.xMin); x <= Math.floor(bounds.xMax); x++) {
    xTicks.push(x);
  }
  const yTicks: number[] = [];
  for (let y = Math.ceil(bounds.yMin); y <= Math.floor(bounds.yMax); y++) {
    yTicks.push(y);
  }

  return (
    <div className="gp">
      {!readOnly && profile?.tipAr && (
        <div className="gp-tip">
          <span>{profile.tipAr}</span>
          {liveMeasurement && <span className="gp-measure">{liveMeasurement}</span>}
        </div>
      )}

      {!readOnly && (
        <>
          {/* Row 1: Adaptive paper selector + core geometry tools */}
          <div className="gp-bar">
            <div className="gp-grp" role="group" aria-label="نوع ورقة الرسم">
              {availableBoards.map((b) => (
                <button
                  key={b}
                  type="button"
                  className="gp-btn"
                  aria-pressed={state.board === b}
                  onClick={() => {
                    setPendingPts([]);
                    setState((prev) => ({ ...prev, board: b }));
                  }}
                >
                  {BOARD_LABELS_AR[b]}
                </button>
              ))}
            </div>

            <div className="gp-grp">
              <button type="button" className="gp-btn" onClick={handleUndo}>
                تراجع
              </button>
              <button type="button" className="gp-btn danger" onClick={handleClear}>
                مسح
              </button>
            </div>
          </div>

          {/* Row 2: Tools + Line Style + Snap + Ink + Zoom */}
          <div className="gp-subbar">
            <div className="gp-grp" role="group" aria-label="أدوات الإنشاء الهندسي">
              {visibleTools.map((t) => (
                <button
                  key={t}
                  type="button"
                  className="gp-btn sub"
                  aria-pressed={tool === t}
                  onClick={() => {
                    setPendingPts([]);
                    setTool(t);
                  }}
                >
                  {TOOL_LABELS[t]}
                </button>
              ))}
              {tool === 'polygon' && pendingPts.length >= 3 && (
                <button
                  type="button"
                  className="gp-btn sub"
                  style={{ borderColor: 'var(--teal,#25788C)', color: 'var(--teal,#25788C)' }}
                  onClick={closeActivePolygon}
                >
                  أغلق المضلّع ({pendingPts.length})
                </button>
              )}
            </div>

            <div className="gp-grp">
              <button
                type="button"
                className="gp-btn sub"
                aria-pressed={dashed}
                onClick={() => setDashed((v) => !v)}
                title="تبديل بين الخط المتصل والخط المتقطع (للإنشاءات والمقاربات والأحرف المخفية)"
              >
                {dashed ? 'خط متقطع ┄' : 'خط متصل ─'}
              </button>

              <button
                type="button"
                className="gp-btn sub"
                aria-pressed={snapToGrid}
                onClick={() => setSnapToGrid((v) => !v)}
              >
                جذب للشبكة
              </button>

              {(profile?.showSymmetryToggle || state.board === 'grid') && (
                <button
                  type="button"
                  className="gp-btn sub"
                  aria-pressed={showSymmetryAxis}
                  onClick={() => setShowSymmetryAxis((v) => !v)}
                >
                  محور تناظر
                </button>
              )}

              {hasReferenceData && (
                <button
                  type="button"
                  className="gp-btn sub"
                  aria-pressed={showRefOverlay}
                  onClick={() => setShowRefOverlay((v) => !v)}
                >
                  معطيات التمرين
                </button>
              )}

              {(state.board === 'plane' || state.board === 'numberline' || state.board === 'stats') && (
                <>
                  <button
                    type="button"
                    className="gp-btn sub"
                    onClick={() => setZoomScale((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}
                    title="تكبير المقياس"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    className="gp-btn sub"
                    onClick={() => setZoomScale((z) => Math.min(2.25, Math.round((z + 0.25) * 100) / 100))}
                    title="تصغير المقياس"
                  >
                    −
                  </button>
                </>
              )}

              <div className="gp-grp" role="group" aria-label="لون القلم" style={{ marginRight: 4 }}>
                {(
                  [
                    { id: 'blue', label: 'أزرق', bg: '#4F46E5' },
                    { id: 'teal', label: 'بنفسجي', bg: '#25788C' },
                    { id: 'red', label: 'أحمر', bg: '#C83E2B' },
                    { id: 'ink', label: 'أسود', bg: '#0A0E1A' },
                  ] as Array<{ id: PenInk; label: string; bg: string }>
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="gp-ink"
                    aria-label={`قلم ${c.label}`}
                    aria-pressed={ink === c.id}
                    style={{ background: c.bg }}
                    onClick={() => setInk(c.id)}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Row 3 (Adaptive for 1AS–3AS / Function questions): Function curve plotter */}
          {profile?.allowFunctionPlot && state.board === 'plane' && (
            <div className="gp-fn-bar">
              <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--muted,#4D5D57)' }}>
                رسم دالة / مستقيم:
              </span>
              <input
                type="text"
                className="gp-fn-input"
                value={fnInput}
                onChange={(e) => setFnInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCurve();
                  }
                }}
                placeholder="مثال: x^2 - 2x أو 2x - 1"
                aria-label="عبارة الدالة للرسم"
              />
              <button
                type="button"
                className="gp-btn sub"
                onClick={() => handleAddCurve()}
                style={{ borderColor: 'var(--teal,#25788C)', color: 'var(--teal,#25788C)' }}
              >
                ارسم المنحنى
              </button>
              {profile.reference.functions.slice(0, 2).map((fn, idx) => (
                <button
                  key={`ref-fn-${idx}`}
                  type="button"
                  className="gp-btn sub"
                  onClick={() => handleAddCurve(fn.expr)}
                  style={{ direction: 'ltr', fontFamily: "'STIX Two Text',serif" }}
                >
                  + {fn.label}(x)
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div className="gp-canvas-wrap">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="gp-svg"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            setHoverPt(null);
            if (activeStroke) handlePointerUp();
          }}
        >
          <defs>
            {(['blue', 'teal', 'red', 'ink'] as PenInk[]).map((c) => (
              <marker
                key={c}
                id={`qed-arrow-${c}`}
                markerWidth="8"
                markerHeight="8"
                refX="6.5"
                refY="3.5"
                orient="auto"
              >
                <polygon points="0 0, 7 3.5, 0 7" fill={INK_COLOR[c]} />
              </marker>
            ))}
          </defs>

          {/* ==================== ADAPTIVE PAPER BACKGROUNDS ==================== */}

          {state.board === 'numberline' && (
            <g>
              <line
                x1={18}
                y1={toSvgY(0)}
                x2={W - 18}
                y2={toSvgY(0)}
                stroke="currentColor"
                strokeWidth={1.8}
              />
              <polygon
                points={`${W - 12},${toSvgY(0)} ${W - 22},${toSvgY(0) - 5} ${W - 22},${toSvgY(0) + 5}`}
                fill="currentColor"
              />
              {xTicks.map((v) => (
                <g key={`nl-${v}`}>
                  <line
                    x1={toSvgX(v)}
                    y1={toSvgY(0) - (v === 0 ? 10 : 7)}
                    x2={toSvgX(v)}
                    y2={toSvgY(0) + (v === 0 ? 10 : 7)}
                    stroke="currentColor"
                    strokeWidth={v === 0 ? 2.1 : 1.1}
                  />
                  {v % xStep === 0 && (
                    <text
                      x={toSvgX(v)}
                      y={toSvgY(0) + 25}
                      fontSize="12"
                      textAnchor="middle"
                      fill="currentColor"
                      fontFamily="'STIX Two Text',serif"
                    >
                      {v}
                    </text>
                  )}
                </g>
              ))}
            </g>
          )}

          {state.board === 'geometry' && (
            <g>
              {/* Crisp subtle drafting dots for geometry ruler/compass sheet */}
              {xTicks.map((gx) =>
                yTicks.map((gy) => (
                  <circle
                    key={`gd-${gx}-${gy}`}
                    cx={toSvgX(gx)}
                    cy={toSvgY(gy)}
                    r={1.15}
                    fill="currentColor"
                    opacity={0.22}
                  />
                ))
              )}
            </g>
          )}

          {state.board === 'isometric' && (
            <g>
              {/* Authentic 3D isometric dot lattice for cubes, prisms, pyramids, cones */}
              {Array.from({ length: 17 }).map((_, row) => {
                const y = (row * H) / 16;
                const shift = row % 2 === 0 ? 0 : 17;
                return Array.from({ length: 17 }).map((__, col) => {
                  const x = col * 34 + shift;
                  if (x > W - 6) return null;
                  return (
                    <circle
                      key={`iso-${row}-${col}`}
                      cx={x}
                      cy={y}
                      r={1.35}
                      fill="currentColor"
                      opacity={0.28}
                    />
                  );
                });
              })}
              {/* Faint 30° isometric guide diagonals */}
              <g stroke="currentColor" strokeOpacity={0.07} strokeWidth={0.8}>
                {Array.from({ length: 14 }).map((_, i) => {
                  const x0 = -160 + i * 68;
                  return (
                    <React.Fragment key={`isol-${i}`}>
                      <line x1={x0} y1={0} x2={x0 + H * 1.732} y2={H} />
                      <line x1={x0 + H * 1.732} y1={0} x2={x0} y2={H} />
                    </React.Fragment>
                  );
                })}
              </g>
            </g>
          )}

          {(state.board === 'plane' || state.board === 'grid') && (
            <g>
              {xTicks.map((gx) => {
                const isAxis = state.board === 'plane' && gx === 0;
                return (
                  <line
                    key={`vx-${gx}`}
                    x1={toSvgX(gx)}
                    y1={0}
                    x2={toSvgX(gx)}
                    y2={H}
                    stroke="currentColor"
                    strokeOpacity={isAxis ? 0.85 : 0.16}
                    strokeWidth={isAxis ? 1.8 : 0.9}
                  />
                );
              })}
              {yTicks.map((gy) => {
                const isAxis = state.board === 'plane' && gy === 0;
                return (
                  <line
                    key={`hy-${gy}`}
                    x1={0}
                    y1={toSvgY(gy)}
                    x2={W}
                    y2={toSvgY(gy)}
                    stroke="currentColor"
                    strokeOpacity={isAxis ? 0.85 : 0.16}
                    strokeWidth={isAxis ? 1.8 : 0.9}
                  />
                );
              })}

              {state.board === 'plane' && (
                <g fill="currentColor" fontFamily="'STIX Two Text',serif">
                  <polygon
                    points={`${W - 4},${toSvgY(0)} ${W - 13},${toSvgY(0) - 4} ${W - 13},${toSvgY(0) + 4}`}
                  />
                  <polygon
                    points={`${toSvgX(0)},4 ${toSvgX(0) - 4},13 ${toSvgX(0) + 4},13`}
                  />
                  <text x={toSvgX(0) - 10} y={toSvgY(0) + 15} fontSize="12" fontStyle="italic">
                    O
                  </text>
                  <text x={W - 14} y={toSvgY(0) - 8} fontSize="12" fontStyle="italic">
                    x
                  </text>
                  <text x={toSvgX(0) + 10} y={16} fontSize="12" fontStyle="italic">
                    y
                  </text>
                  {xTicks
                    .filter((n) => n !== 0 && n % xStep === 0 && n > bounds.xMin && n < bounds.xMax)
                    .map((n) => (
                      <text
                        key={`nx-${n}`}
                        x={toSvgX(n)}
                        y={toSvgY(0) + 15}
                        fontSize="11"
                        textAnchor="middle"
                        opacity={0.72}
                      >
                        {n}
                      </text>
                    ))}
                  {yTicks
                    .filter((n) => n !== 0 && n % yStep === 0 && n > bounds.yMin && n < bounds.yMax)
                    .map((n) => (
                      <text
                        key={`ny-${n}`}
                        x={toSvgX(0) - 9}
                        y={toSvgY(n) + 4}
                        fontSize="11"
                        textAnchor="end"
                        opacity={0.72}
                      >
                        {n}
                      </text>
                    ))}
                </g>
              )}

              {showSymmetryAxis && state.board === 'grid' && (
                <g>
                  <line
                    x1={toSvgX(0)}
                    y1={0}
                    x2={toSvgX(0)}
                    y2={H}
                    stroke="var(--red,#B83227)"
                    strokeWidth={1.8}
                    strokeDasharray="6 4"
                  />
                  <text
                    x={toSvgX(0) + 8}
                    y={18}
                    fontSize="12"
                    fontWeight="700"
                    fill="var(--red,#B83227)"
                    fontFamily="'Alexandria',sans-serif"
                  >
                    (d) محور التناظر
                  </text>
                </g>
              )}
            </g>
          )}

          {state.board === 'stats' && (
            <g>
              {xTicks.map((gx) => (
                <line
                  key={`sx-${gx}`}
                  x1={toSvgX(gx)}
                  y1={padTop}
                  x2={toSvgX(gx)}
                  y2={padTop + plotH}
                  stroke="currentColor"
                  strokeOpacity={gx === 0 ? 0.85 : 0.14}
                  strokeWidth={gx === 0 ? 1.8 : 0.9}
                />
              ))}
              {yTicks.map((gy) => (
                <line
                  key={`sy-${gy}`}
                  x1={padLeft}
                  y1={toSvgY(gy)}
                  x2={padLeft + plotW}
                  y2={toSvgY(gy)}
                  stroke="currentColor"
                  strokeOpacity={gy === 0 ? 0.85 : 0.14}
                  strokeWidth={gy === 0 ? 1.8 : 0.9}
                />
              ))}
              <g fill="currentColor" fontFamily="'STIX Two Text',serif" fontSize="11">
                {xTicks.map((n) => (
                  <text key={`stx-${n}`} x={toSvgX(n)} y={padTop + plotH + 16} textAnchor="middle" opacity={0.78}>
                    {n}
                  </text>
                ))}
                {yTicks.map((n) => (
                  <text key={`sty-${n}`} x={padLeft - 8} y={toSvgY(n) + 4} textAnchor="end" opacity={0.78}>
                    {n}
                  </text>
                ))}
              </g>
            </g>
          )}

          {/* ==================== OPTIONAL QUESTION REFERENCE OVERLAY ==================== */}
          {showRefOverlay && profile && (
            <g opacity={0.48}>
              {state.board === 'plane' &&
                profile.reference.verticalAsymptotes.map((va, i) => (
                  <line
                    key={`rva-${i}`}
                    x1={toSvgX(va)}
                    y1={0}
                    x2={toSvgX(va)}
                    y2={H}
                    stroke="var(--red,#B83227)"
                    strokeWidth={1.4}
                    strokeDasharray="6 4"
                  />
                ))}
              {state.board === 'plane' &&
                profile.reference.obliqueAsymptote &&
                buildCurvePolylines(
                  profile.reference.obliqueAsymptote,
                  bounds.xMin,
                  bounds.xMax,
                  bounds.yMin,
                  bounds.yMax,
                  toSvgX,
                  toSvgY
                ).map((pts, idx) => (
                  <polyline
                    key={`roa-${idx}`}
                    fill="none"
                    stroke="var(--red,#B83227)"
                    strokeWidth={1.4}
                    strokeDasharray="6 4"
                    points={pts}
                  />
                ))}
              {state.board === 'plane' &&
                profile.reference.points2D.map((pt) => (
                  <g key={`rp2-${pt.name}`}>
                    <circle
                      cx={toSvgX(pt.x)}
                      cy={toSvgY(pt.y)}
                      r={4}
                      fill="none"
                      stroke="var(--teal,#25788C)"
                      strokeWidth={1.8}
                    />
                    <text
                      x={toSvgX(pt.x) + 7}
                      y={toSvgY(pt.y) - 7}
                      fontSize="12"
                      fontWeight="700"
                      fontFamily="'STIX Two Text',serif"
                      fill="var(--teal,#25788C)"
                    >
                      {pt.name}({fmtCoord(pt.x)};{fmtCoord(pt.y)})
                    </text>
                  </g>
                ))}
              {state.board === 'numberline' &&
                profile.reference.points1D.map((pt) => (
                  <g key={`rp1-${pt.name}`}>
                    <circle
                      cx={toSvgX(pt.x)}
                      cy={toSvgY(0)}
                      r={4}
                      fill="none"
                      stroke="var(--teal,#25788C)"
                      strokeWidth={1.8}
                    />
                    <text
                      x={toSvgX(pt.x)}
                      y={toSvgY(0) - 12}
                      fontSize="12"
                      fontWeight="700"
                      textAnchor="middle"
                      fontFamily="'STIX Two Text',serif"
                      fill="var(--teal,#25788C)"
                    >
                      {pt.name}
                    </text>
                  </g>
                ))}
            </g>
          )}

          {/* ==================== STUDENT PLOTTED FUNCTION CURVES ==================== */}
          {state.board === 'plane' &&
            curves.map((cv) => {
              const color = INK_COLOR[cv.ink ?? 'teal'];
              const segs = buildCurvePolylines(
                cv.expr,
                bounds.xMin,
                bounds.xMax,
                bounds.yMin,
                bounds.yMax,
                toSvgX,
                toSvgY
              );
              return (
                <g key={cv.id}>
                  {segs.map((pts, i) => (
                    <polyline
                      key={i}
                      fill="none"
                      stroke={color}
                      strokeWidth={2.3}
                      strokeDasharray={cv.dashed ? '6 4' : undefined}
                      points={pts}
                    />
                  ))}
                </g>
              );
            })}

          {/* ==================== STUDENT POLYGONS ==================== */}
          {polygons.map((pg) => {
            const color = INK_COLOR[pg.ink ?? 'blue'];
            const ptsStr = pg.vertices
              .map((v) => `${toSvgX(v.gx).toFixed(1)},${toSvgY(v.gy).toFixed(1)}`)
              .join(' ');
            return (
              <polygon
                key={pg.id}
                points={ptsStr}
                fill={color}
                fillOpacity={0.08}
                stroke={color}
                strokeWidth={2.2}
                strokeDasharray={pg.dashed ? '6 4' : undefined}
                strokeLinejoin="round"
              />
            );
          })}

          {/* ==================== STUDENT SHAPES ==================== */}
          {state.shapes.map((sh) => {
            const color = INK_COLOR[sh.ink ?? 'blue'];
            const dash = sh.dashed ? '6 4' : undefined;

            if (sh.kind === 'bar') {
              const barW = Math.max(14, Math.min(34, plotW / (bounds.xMax - bounds.xMin + 1) * 0.65));
              const xTop = toSvgX(sh.x1) - barW / 2;
              const yZero = toSvgY(0);
              const yVal = toSvgY(sh.y2);
              const top = Math.min(yZero, yVal);
              const height = Math.abs(yZero - yVal);
              return (
                <g key={sh.id}>
                  <rect
                    x={xTop}
                    y={top}
                    width={barW}
                    height={height}
                    fill={color}
                    fillOpacity={0.22}
                    stroke={color}
                    strokeWidth={1.8}
                  />
                  <text
                    x={toSvgX(sh.x1)}
                    y={top - 6}
                    fontSize="11.5"
                    fontWeight="700"
                    textAnchor="middle"
                    fill={color}
                    fontFamily="'STIX Two Text',serif"
                  >
                    {fmtCoord(sh.y2)}
                  </text>
                </g>
              );
            }

            if (sh.kind === 'rightangle') {
              return (
                <path
                  key={sh.id}
                  d={renderRightAngleMark(sh.x1, sh.y1, sh.x2, sh.y2)}
                  fill="none"
                  stroke={color}
                  strokeWidth={2}
                />
              );
            }

            if (sh.kind === 'segment') {
              return (
                <line
                  key={sh.id}
                  x1={toSvgX(sh.x1)}
                  y1={toSvgY(sh.y1)}
                  x2={toSvgX(sh.x2)}
                  y2={toSvgY(sh.y2)}
                  stroke={color}
                  strokeWidth={2.3}
                  strokeDasharray={dash}
                  strokeLinecap="round"
                />
              );
            }
            if (sh.kind === 'line') {
              const ext = renderExtendedLine(sh.x1, sh.y1, sh.x2, sh.y2);
              return (
                <line
                  key={sh.id}
                  x1={ext.ax}
                  y1={ext.ay}
                  x2={ext.bx}
                  y2={ext.by}
                  stroke={color}
                  strokeWidth={2}
                  strokeDasharray={dash}
                />
              );
            }
            if (sh.kind === 'vector') {
              const inkId = sh.ink ?? 'blue';
              return (
                <line
                  key={sh.id}
                  x1={toSvgX(sh.x1)}
                  y1={toSvgY(sh.y1)}
                  x2={toSvgX(sh.x2)}
                  y2={toSvgY(sh.y2)}
                  stroke={color}
                  strokeWidth={2.3}
                  strokeDasharray={dash}
                  markerEnd={`url(#qed-arrow-${inkId})`}
                />
              );
            }
            const r = Math.hypot(
              toSvgX(sh.x2) - toSvgX(sh.x1),
              toSvgY(sh.y2) - toSvgY(sh.y1)
            );
            return (
              <g key={sh.id}>
                <circle
                  cx={toSvgX(sh.x1)}
                  cy={toSvgY(sh.y1)}
                  r={r}
                  fill="none"
                  stroke={color}
                  strokeWidth={2}
                  strokeDasharray={dash}
                />
                <circle cx={toSvgX(sh.x1)} cy={toSvgY(sh.y1)} r={2.5} fill="var(--red,#B83227)" />
              </g>
            );
          })}

          {/* ==================== MEASURED ANGLES ==================== */}
          {angles.map((ang) => {
            const color = INK_COLOR[ang.ink ?? 'teal'];
            const sxV = toSvgX(ang.vx);
            const syV = toSvgY(ang.vy);
            const sxA = toSvgX(ang.ax);
            const syA = toSvgY(ang.ay);
            const sxB = toSvgX(ang.bx);
            const syB = toSvgY(ang.by);
            const a1 = Math.atan2(syA - syV, sxA - sxV);
            const a2 = Math.atan2(syB - syV, sxB - sxV);
            let diff = a2 - a1;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const r = 24;
            const p1x = sxV + Math.cos(a1) * r;
            const p1y = syV + Math.sin(a1) * r;
            const p2x = sxV + Math.cos(a1 + diff) * r;
            const p2y = syV + Math.sin(a1 + diff) * r;
            const sweep = diff >= 0 ? 1 : 0;
            const mid = a1 + diff / 2;
            return (
              <g key={ang.id}>
                <line x1={sxV} y1={syV} x2={sxA} y2={syA} stroke={color} strokeWidth={2} />
                <line x1={sxV} y1={syV} x2={sxB} y2={syB} stroke={color} strokeWidth={2} />
                <path
                  d={`M ${p1x.toFixed(1)} ${p1y.toFixed(1)} A ${r} ${r} 0 0 ${sweep} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`}
                  fill="none"
                  stroke="var(--red,#B83227)"
                  strokeWidth={1.8}
                />
                <text
                  x={sxV + Math.cos(mid) * 38}
                  y={syV + Math.sin(mid) * 38 + 4}
                  fontSize="12.5"
                  fontWeight="700"
                  textAnchor="middle"
                  fill="var(--red,#B83227)"
                  fontFamily="'STIX Two Text',serif"
                >
                  {ang.deg}°
                </text>
              </g>
            );
          })}

          {/* ==================== FREEHAND STROKES ==================== */}
          {state.strokes.map((st) => (
            <polyline
              key={st.id}
              fill="none"
              stroke={INK_COLOR[st.ink ?? 'blue']}
              strokeWidth={2.2}
              strokeDasharray={st.dashed ? '6 4' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={st.pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
            />
          ))}
          {activeStroke && (
            <polyline
              fill="none"
              stroke={INK_COLOR[ink]}
              strokeWidth={2.2}
              strokeDasharray={dashed ? '6 4' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={activeStroke.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
            />
          )}

          {/* ==================== PENDING CONSTRUCTION PREVIEW ==================== */}
          {!readOnly && pendingPts.length > 0 && hoverPt && (
            <g opacity={0.78}>
              {pendingPts.map((pt, i) => (
                <circle
                  key={`pp-${i}`}
                  cx={toSvgX(pt.gx)}
                  cy={toSvgY(pt.gy)}
                  r={4}
                  fill="var(--red,#B83227)"
                />
              ))}
              {tool === 'circle' && (
                <circle
                  cx={toSvgX(pendingPts[0].gx)}
                  cy={toSvgY(pendingPts[0].gy)}
                  r={Math.hypot(
                    toSvgX(hoverPt.gx) - toSvgX(pendingPts[0].gx),
                    toSvgY(hoverPt.gy) - toSvgY(pendingPts[0].gy)
                  )}
                  fill="none"
                  stroke="var(--red,#B83227)"
                  strokeDasharray="5 4"
                  strokeWidth={1.6}
                />
              )}
              {tool === 'polygon' && (
                <polyline
                  fill="none"
                  stroke="var(--red,#B83227)"
                  strokeDasharray="5 4"
                  strokeWidth={1.8}
                  points={[...pendingPts, hoverPt]
                    .map((p) => `${toSvgX(p.gx).toFixed(1)},${toSvgY(p.gy).toFixed(1)}`)
                    .join(' ')}
                />
              )}
              {tool === 'angle' && pendingPts.length === 1 && (
                <line
                  x1={toSvgX(pendingPts[0].gx)}
                  y1={toSvgY(pendingPts[0].gy)}
                  x2={toSvgX(hoverPt.gx)}
                  y2={toSvgY(hoverPt.gy)}
                  stroke="var(--red,#B83227)"
                  strokeDasharray="5 4"
                  strokeWidth={1.8}
                />
              )}
              {tool === 'angle' && pendingPts.length === 2 && (
                <>
                  <line
                    x1={toSvgX(pendingPts[1].gx)}
                    y1={toSvgY(pendingPts[1].gy)}
                    x2={toSvgX(pendingPts[0].gx)}
                    y2={toSvgY(pendingPts[0].gy)}
                    stroke="var(--red,#B83227)"
                    strokeWidth={1.8}
                  />
                  <line
                    x1={toSvgX(pendingPts[1].gx)}
                    y1={toSvgY(pendingPts[1].gy)}
                    x2={toSvgX(hoverPt.gx)}
                    y2={toSvgY(hoverPt.gy)}
                    stroke="var(--red,#B83227)"
                    strokeDasharray="5 4"
                    strokeWidth={1.8}
                  />
                </>
              )}
              {(tool === 'segment' || tool === 'line' || tool === 'vector' || tool === 'rightangle') && (
                <line
                  x1={toSvgX(pendingPts[0].gx)}
                  y1={toSvgY(pendingPts[0].gy)}
                  x2={toSvgX(hoverPt.gx)}
                  y2={toSvgY(hoverPt.gy)}
                  stroke="var(--red,#B83227)"
                  strokeDasharray="5 4"
                  strokeWidth={1.8}
                />
              )}
            </g>
          )}

          {/* ==================== PLOTTED POINTS ==================== */}
          {state.points.map((pt) => {
            const color = INK_COLOR[pt.ink ?? 'blue'];
            return (
              <g key={pt.id}>
                <circle cx={toSvgX(pt.gx)} cy={toSvgY(pt.gy)} r={4.5} fill={color} />
                <text
                  x={toSvgX(pt.gx) + 8}
                  y={toSvgY(pt.gy) - 8}
                  fontSize="13"
                  fontWeight="700"
                  fontFamily="'STIX Two Text',serif"
                  fill={color}
                >
                  {state.board === 'plane' || state.board === 'stats'
                    ? `${pt.label}(${fmtCoord(pt.gx)};${fmtCoord(pt.gy)})`
                    : state.board === 'numberline'
                      ? `${pt.label}(${pt.gx > 0 ? '+' : ''}${fmtCoord(pt.gx)})`
                      : pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="gp-foot">
        <div>
          {pendingPts.length > 0 ? (
            <span style={{ color: 'var(--red,#B83227)', fontWeight: 700 }}>
              {tool === 'polygon'
                ? pendingPts.length < 3
                  ? `اختر الرأس التالي للمضلّع (${pendingPts.length} محدد)…`
                  : 'أضف رأساً آخر أو اضغط على النقطة الأولى / «أغلق المضلّع»…'
                : tool === 'angle'
                  ? pendingPts.length === 1
                    ? 'اختر رأس الزاوية (النقطة الوسطى)…'
                    : 'اختر النقطة الثالثة لإتمام الزاوية وقراءة قياسها…'
                  : 'اختر النقطة الثانية لإتمام الرسم…'}
            </span>
          ) : summary ? (
            <span className="gp-coords">{summary}</span>
          ) : (
            <span style={{ color: 'var(--muted,#4D5D57)' }}>
              {tool === 'point'
                ? 'اضغط على الورقة لتعليم نقطة.'
                : tool === 'pen'
                  ? 'اسحب بالإصبع أو الفأرة لرسم المنحنى أو الشكل.'
                  : tool === 'bar'
                    ? 'اضغط عند الارتفاع المطلوب لإضافة عمود في المخطط.'
                    : tool === 'polygon'
                      ? 'اضغط لتحديد رؤوس المضلّع (مثلث، مربع، مستطيل…).'
                      : tool === 'angle'
                        ? 'اضغط 3 نقاط (ضلع ← رأس ← ضلع) لرسم زاوية وقياسها بالدرجات.'
                        : tool === 'rightangle'
                          ? 'اضغط عند رأس الزاوية القائمة ثم باتجاه أحد الضلعين.'
                          : 'اضغط على نقطة البداية ثم نقطة النهاية.'}
            </span>
          )}
        </div>

        {!readOnly && onInsertText && !isEmpty && summary && (
          <button
            type="button"
            className="gp-ins"
            onClick={() => onInsertText(summary)}
          >
            أضف هذا الرسم إلى سطر الإجابة
          </button>
        )}
      </div>
    </div>
  );
};
