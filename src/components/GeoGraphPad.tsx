import React, { useRef, useState } from 'react';

/* =========================================================================
   Interactive Geometry & Coordinate Graphing Pad (1AP – 3AS)
   Authentic Algerian school millimeter / squared grid / graduated number-line
   drawing sheet built for both touch phones and desktop mouse:
   - Point plotting with automatic labels (A, B, C...) & live coordinates
   - Ruler Segment, Extended Line, Vector Arrow, Compass Circle, Freehand Pen
   - 1-tap insertion of plotted coordinates into the student's answer lines
   ========================================================================= */

export type GeoBoardType = 'plane' | 'grid' | 'numberline';
export type GeoTool = 'point' | 'segment' | 'line' | 'vector' | 'circle' | 'pen';

export interface GeoPointItem {
  id: string;
  label: string;
  gx: number; // grid/math x (-6..6)
  gy: number; // grid/math y (-4..4)
}

export interface GeoShapeItem {
  id: string;
  kind: 'segment' | 'line' | 'vector' | 'circle';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface GeoStrokeItem {
  id: string;
  pts: Array<{ x: number; y: number }>;
}

export interface GeoDrawingSnapshot {
  board: GeoBoardType;
  points: GeoPointItem[];
  shapes: GeoShapeItem[];
  strokes: GeoStrokeItem[];
}

export const EMPTY_GEO_DRAWING: GeoDrawingSnapshot = {
  board: 'plane',
  points: [],
  shapes: [],
  strokes: [],
};

const LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'M', 'N', 'P', 'R', 'S', 'T', 'K', 'I', 'J'];

const W = 540;
const H = 360;
const X_MIN = -6;
const X_MAX = 6;
const Y_MIN = -4;
const Y_MAX = 4;

const toSvgX = (gx: number) => ((gx - X_MIN) / (X_MAX - X_MIN)) * W;
const toSvgY = (gy: number) => H - ((gy - Y_MIN) / (Y_MAX - Y_MIN)) * H;
const fromSvgX = (sx: number) => X_MIN + (sx / W) * (X_MAX - X_MIN);
const fromSvgY = (sy: number) => Y_MIN + ((H - sy) / H) * (Y_MAX - Y_MIN);
const snapHalf = (v: number) => Math.round(v * 2) / 2;
const fmtCoord = (v: number) => String(v).replace('.', ',');

const CSS = `
.gp{border:1px solid var(--border-strong,#B6C2BC);border-top:2px solid var(--ink,#141C1A);border-radius:3px;overflow:hidden;background:var(--sheet,#fff);font-family:'Tajawal',system-ui,sans-serif}
.gp-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;
  border-bottom:1px solid var(--border,#D9E0DC);background:var(--band,#F3F5F2)}
.gp-grp{display:flex;flex-wrap:wrap;gap:4px}
.gp-btn{min-height:34px;padding:0 11px;border:1px solid var(--border-strong,#B6C2BC);border-radius:3px;background:var(--sheet,#fff);color:var(--ink,#141C1A);
  font-family:'Alexandria',sans-serif;font-size:12.5px;font-weight:600;white-space:nowrap;
  transition:background-color 110ms ease,color 110ms ease,border-color 110ms ease}
.gp-btn:hover{border-color:var(--teal,#0B5D4B);color:var(--teal,#0B5D4B)}
.gp-btn[aria-pressed=true]{background:var(--teal,#0B5D4B);border-color:var(--teal,#0B5D4B);color:var(--teal-ink,#FDFCF9)}
.gp-btn.danger{border-color:color-mix(in srgb,var(--red,#B83227) 42%,var(--border-strong,#B6C2BC));color:var(--red,#B83227);background:transparent}
.gp-btn.danger:hover{background:var(--red,#B83227);border-color:var(--red,#B83227);color:#fff}
.gp-canvas-wrap{position:relative;width:100%;overflow:hidden;touch-action:none;user-select:none;background:var(--sheet,#fff)}
.gp-svg{display:block;width:100%;height:auto;cursor:crosshair}
.gp-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:9px 14px;
  border-top:1px solid var(--border,#D9E0DC);background:var(--band,#F3F5F2);font-size:14px}
.gp-coords{font-family:'STIX Two Text',serif;direction:ltr;color:var(--blue,#164E9F);font-weight:700}
.gp-ins{font-family:'Alexandria',sans-serif;font-size:12.5px;font-weight:600;color:var(--teal,#0B5D4B);
  border-bottom:1.5px solid color-mix(in srgb,var(--teal,#0B5D4B) 45%,transparent);padding:2px 0}
.gp-ins:hover{border-bottom-color:var(--teal,#0B5D4B)}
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
  value?: GeoDrawingSnapshot;
  onChange?: (next: GeoDrawingSnapshot) => void;
  onInsertText?: (line: string) => void;
  readOnly?: boolean;
}

export const GeoGraphPad: React.FC<GeoGraphPadProps> = ({
  initialBoard = 'plane',
  value,
  onChange,
  onInsertText,
  readOnly = false,
}) => {
  ensureStyle();
  const [internal, setInternal] = useState<GeoDrawingSnapshot>({
    ...EMPTY_GEO_DRAWING,
    board: initialBoard,
  });
  const state = value ?? internal;
  const setState = (updater: (prev: GeoDrawingSnapshot) => GeoDrawingSnapshot) => {
    const next = updater(state);
    if (!value) setInternal(next);
    onChange?.(next);
  };

  const [tool, setTool] = useState<GeoTool>('point');
  const [pendingStart, setPendingStart] = useState<{ gx: number; gy: number } | null>(null);
  const [hoverPt, setHoverPt] = useState<{ gx: number; gy: number } | null>(null);
  const [activeStroke, setActiveStroke] = useState<Array<{ x: number; y: number }> | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const getSvgCoords = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0, gx: 0, gy: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    const sy = ((e.clientY - rect.top) / rect.height) * H;
    const gx = Math.max(X_MIN, Math.min(X_MAX, snapHalf(fromSvgX(sx))));
    const gy =
      state.board === 'numberline'
        ? 0
        : Math.max(Y_MIN, Math.min(Y_MAX, snapHalf(fromSvgY(sy))));
    return { sx, sy, gx, gy };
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
          { id: `p-${Date.now()}-${Math.random()}`, label: nextLabel, gx, gy },
        ],
      }));
      return;
    }

    // Two-step geometry tools: segment, line, vector, circle
    if (!pendingStart) {
      setPendingStart({ gx, gy });
    } else {
      if (pendingStart.gx !== gx || pendingStart.gy !== gy) {
        setState((prev) => ({
          ...prev,
          shapes: [
            ...prev.shapes,
            {
              id: `s-${Date.now()}-${Math.random()}`,
              kind: tool,
              x1: pendingStart.gx,
              y1: pendingStart.gy,
              x2: gx,
              y2: gy,
            },
          ],
        }));
      }
      setPendingStart(null);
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
        strokes: [...prev.strokes, { id: `st-${Date.now()}`, pts: activeStroke }],
      }));
    }
    setActiveStroke(null);
  };

  const handleUndo = () => {
    if (pendingStart) {
      setPendingStart(null);
      return;
    }
    setState((prev) => {
      if (prev.strokes.length > 0) return { ...prev, strokes: prev.strokes.slice(0, -1) };
      if (prev.shapes.length > 0) return { ...prev, shapes: prev.shapes.slice(0, -1) };
      if (prev.points.length > 0) return { ...prev, points: prev.points.slice(0, -1) };
      return prev;
    });
  };

  const handleClear = () => {
    setPendingStart(null);
    setActiveStroke(null);
    setState((prev) => ({ ...prev, points: [], shapes: [], strokes: [] }));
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
    if (state.shapes.length > 0) {
      const segCount = state.shapes.filter((s) => s.kind === 'segment').length;
      const lineCount = state.shapes.filter((s) => s.kind === 'line').length;
      const vecCount = state.shapes.filter((s) => s.kind === 'vector').length;
      const cirCount = state.shapes.filter((s) => s.kind === 'circle').length;
      const desc: string[] = [];
      if (segCount) desc.push(`${segCount} قطعة`);
      if (lineCount) desc.push(`${lineCount} مستقيم`);
      if (vecCount) desc.push(`${vecCount} شعاع`);
      if (cirCount) desc.push(`${cirCount} دائرة`);
      if (desc.length) parts.push(`إنشاء هندسي: ${desc.join('، ')}`);
    }
    return parts.join(' | ');
  };

  const renderExtendedLine = (x1: number, y1: number, x2: number, y2: number) => {
    const sx1 = toSvgX(x1);
    const sy1 = toSvgY(y1);
    const sx2 = toSvgX(x2);
    const sy2 = toSvgY(y2);
    const dx = sx2 - sx1;
    const dy = sy2 - sy1;
    const len = Math.hypot(dx, dy) || 1;
    const scale = 900 / len;
    return {
      ax: sx1 - dx * scale,
      ay: sy1 - dy * scale,
      bx: sx2 + dx * scale,
      by: sy2 + dy * scale,
    };
  };

  const summary = buildSummaryText();
  const isEmpty =
    state.points.length === 0 && state.shapes.length === 0 && state.strokes.length === 0;

  return (
    <div className="gp">
      {!readOnly && (
        <div className="gp-bar">
          {/* Paper background switch */}
          <div className="gp-grp" role="group" aria-label="نوع الورقة">
            {(
              [
                { id: 'plane', label: 'معلم (O;I;J)' },
                { id: 'grid', label: 'مرصوفة' },
                { id: 'numberline', label: 'مستقيم مدرّج' },
              ] as Array<{ id: GeoBoardType; label: string }>
            ).map((b) => (
              <button
                key={b.id}
                type="button"
                className="gp-btn"
                aria-pressed={state.board === b.id}
                onClick={() => {
                  setPendingStart(null);
                  setState((prev) => ({ ...prev, board: b.id }));
                }}
              >
                {b.label}
              </button>
            ))}
          </div>

          {/* Geometry tools */}
          <div className="gp-grp" role="group" aria-label="أدوات الرسم الهندسي">
            {(
              [
                { id: 'point', label: 'نقطة' },
                { id: 'segment', label: 'قطعة' },
                { id: 'line', label: 'مستقيم' },
                { id: 'vector', label: 'شعاع' },
                { id: 'circle', label: 'دائرة' },
                { id: 'pen', label: 'قلم حر' },
              ] as Array<{ id: GeoTool; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                className="gp-btn"
                aria-pressed={tool === t.id}
                onClick={() => {
                  setPendingStart(null);
                  setTool(t.id);
                }}
              >
                {t.label}
              </button>
            ))}
            <button type="button" className="gp-btn" onClick={handleUndo}>
              تراجع
            </button>
            <button type="button" className="gp-btn danger" onClick={handleClear}>
              مسح
            </button>
          </div>
        </div>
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
            <marker
              id="qed-arrow"
              markerWidth="8"
              markerHeight="8"
              refX="6.5"
              refY="3.5"
              orient="auto"
            >
              <polygon points="0 0, 7 3.5, 0 7" fill="var(--blue,#1A3DB8)" />
            </marker>
          </defs>

          {/* Background paper */}
          {state.board === 'numberline' ? (
            <g>
              <line
                x1={16}
                y1={toSvgY(0)}
                x2={W - 16}
                y2={toSvgY(0)}
                stroke="currentColor"
                strokeWidth={1.8}
              />
              <polygon
                points={`${W - 12},${toSvgY(0)} ${W - 22},${toSvgY(0) - 5} ${W - 22},${toSvgY(0) + 5}`}
                fill="currentColor"
              />
              {Array.from({ length: X_MAX - X_MIN + 1 }).map((_, i) => {
                const v = X_MIN + i;
                return (
                  <g key={v}>
                    <line
                      x1={toSvgX(v)}
                      y1={toSvgY(0) - 7}
                      x2={toSvgX(v)}
                      y2={toSvgY(0) + 7}
                      stroke="currentColor"
                      strokeWidth={v === 0 ? 2 : 1.1}
                    />
                    <text
                      x={toSvgX(v)}
                      y={toSvgY(0) + 24}
                      fontSize="12"
                      textAnchor="middle"
                      fill="currentColor"
                      fontFamily="'STIX Two Text',serif"
                    >
                      {v}
                    </text>
                  </g>
                );
              })}
            </g>
          ) : (
            <g>
              {/* Grid lines */}
              {Array.from({ length: X_MAX - X_MIN + 1 }).map((_, i) => {
                const gx = X_MIN + i;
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
              {Array.from({ length: Y_MAX - Y_MIN + 1 }).map((_, i) => {
                const gy = Y_MIN + i;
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

              {/* Axes labels & unit numbers in coordinate plane mode */}
              {state.board === 'plane' && (
                <g fill="currentColor" fontFamily="'STIX Two Text',serif">
                  <polygon
                    points={`${W - 4},${toSvgY(0)} ${W - 13},${toSvgY(0) - 4} ${W - 13},${toSvgY(0) + 4}`}
                  />
                  <polygon
                    points={`${toSvgX(0)},4 ${toSvgX(0) - 4},13 ${toSvgX(0) + 4},13`}
                  />
                  <text x={toSvgX(0) - 9} y={toSvgY(0) + 15} fontSize="12" fontStyle="italic">
                    O
                  </text>
                  <text x={W - 14} y={toSvgY(0) - 8} fontSize="12" fontStyle="italic">
                    x
                  </text>
                  <text x={toSvgX(0) + 10} y={16} fontSize="12" fontStyle="italic">
                    y
                  </text>
                  {[-5, -4, -3, -2, -1, 1, 2, 3, 4, 5].map((n) => (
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
                  {[-3, -2, -1, 1, 2, 3].map((n) => (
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
            </g>
          )}

          {/* Drawn geometric shapes */}
          {state.shapes.map((sh) => {
            if (sh.kind === 'segment') {
              return (
                <line
                  key={sh.id}
                  x1={toSvgX(sh.x1)}
                  y1={toSvgY(sh.y1)}
                  x2={toSvgX(sh.x2)}
                  y2={toSvgY(sh.y2)}
                  stroke="var(--blue,#1A3DB8)"
                  strokeWidth={2.3}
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
                  stroke="var(--blue,#1A3DB8)"
                  strokeWidth={2}
                />
              );
            }
            if (sh.kind === 'vector') {
              return (
                <line
                  key={sh.id}
                  x1={toSvgX(sh.x1)}
                  y1={toSvgY(sh.y1)}
                  x2={toSvgX(sh.x2)}
                  y2={toSvgY(sh.y2)}
                  stroke="var(--blue,#1A3DB8)"
                  strokeWidth={2.3}
                  markerEnd="url(#qed-arrow)"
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
                  stroke="var(--blue,#1A3DB8)"
                  strokeWidth={2}
                />
                <circle cx={toSvgX(sh.x1)} cy={toSvgY(sh.y1)} r={2.5} fill="var(--red,#C81E1E)" />
              </g>
            );
          })}

          {/* Freehand strokes */}
          {state.strokes.map((st) => (
            <polyline
              key={st.id}
              fill="none"
              stroke="var(--blue,#1A3DB8)"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={st.pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
            />
          ))}
          {activeStroke && (
            <polyline
              fill="none"
              stroke="var(--blue,#1A3DB8)"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={activeStroke.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
            />
          )}

          {/* Pending two-click construction preview */}
          {!readOnly && pendingStart && hoverPt && (
            <g opacity={0.75}>
              <circle
                cx={toSvgX(pendingStart.gx)}
                cy={toSvgY(pendingStart.gy)}
                r={4}
                fill="var(--red,#C81E1E)"
              />
              {tool === 'circle' ? (
                <circle
                  cx={toSvgX(pendingStart.gx)}
                  cy={toSvgY(pendingStart.gy)}
                  r={Math.hypot(
                    toSvgX(hoverPt.gx) - toSvgX(pendingStart.gx),
                    toSvgY(hoverPt.gy) - toSvgY(pendingStart.gy)
                  )}
                  fill="none"
                  stroke="var(--red,#C81E1E)"
                  strokeDasharray="5 4"
                  strokeWidth={1.6}
                />
              ) : (
                <line
                  x1={toSvgX(pendingStart.gx)}
                  y1={toSvgY(pendingStart.gy)}
                  x2={toSvgX(hoverPt.gx)}
                  y2={toSvgY(hoverPt.gy)}
                  stroke="var(--red,#C81E1E)"
                  strokeDasharray="5 4"
                  strokeWidth={1.8}
                />
              )}
            </g>
          )}

          {/* Plotted points */}
          {state.points.map((pt) => (
            <g key={pt.id}>
              <circle
                cx={toSvgX(pt.gx)}
                cy={toSvgY(pt.gy)}
                r={4.5}
                fill="var(--blue,#1A3DB8)"
              />
              <text
                x={toSvgX(pt.gx) + 8}
                y={toSvgY(pt.gy) - 8}
                fontSize="13"
                fontWeight="700"
                fontFamily="'STIX Two Text',serif"
                fill="var(--blue,#1A3DB8)"
              >
                {state.board === 'plane'
                  ? `${pt.label}(${fmtCoord(pt.gx)};${fmtCoord(pt.gy)})`
                  : state.board === 'numberline'
                    ? `${pt.label}(${pt.gx > 0 ? '+' : ''}${fmtCoord(pt.gx)})`
                    : pt.label}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="gp-foot">
        <div>
          {pendingStart ? (
            <span style={{ color: 'var(--red,#C81E1E)', fontWeight: 700 }}>
              اختر النقطة الثانية لإتمام الرسم…
            </span>
          ) : summary ? (
            <span className="gp-coords">{summary}</span>
          ) : (
            <span style={{ color: 'var(--muted,#4A4A46)' }}>
              {tool === 'point'
                ? 'اضغط على الورقة لتعليم نقطة.'
                : tool === 'pen'
                  ? 'اسحب بالإصبع أو الفأرة لرسم المنحنى أو الشكل.'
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
