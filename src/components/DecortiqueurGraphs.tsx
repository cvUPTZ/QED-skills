import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import {
  DecortiqueurExercise,
  DecortiqueurStep,
  SWIM_NODE_H,
  SWIM_NODE_W,
  StepComputedStatus,
  computeCascadeAnalytics,
  computeSwimlaneLayout,
  getNodeTypeForStep,
  getStepsById,
  parseStepPoints,
  wrapArabicTitle,
} from '../lib/decortiqueur';

/**
 * Pure JSX geometric verb badge matching the 9 Arabic mathematical action verbs.
 */
export const VerbGlyphSvg: React.FC<{
  verb: string;
  fg?: string;
  bg: string;
}> = ({ verb, fg = '#FFFFFF', bg }) => {
  const v = (verb || '').trim();
  switch (v) {
    case 'أوجد':
      return (
        <>
          <circle cx="10.2" cy="10.2" r="6" fill={bg} stroke={fg} strokeWidth="3.2" />
          <path d="M14.8 14.8L20.2 20.2" stroke={fg} strokeWidth="4" strokeLinecap="round" />
          <path d="M7.4 9.2a3 3 0 0 1 2.6-2.2" stroke={fg} strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </>
      );
    case 'عيّن':
      return (
        <>
          <path d="M12 22C7.5 16.2 5.5 13 5.5 9.5a6.5 6.5 0 0 1 13 0c0 3.5-2 6.7-6.5 12.5Z" fill={fg} />
          <circle cx="12" cy="9.5" r="2.8" fill={bg} />
        </>
      );
    case 'حلّ':
      return (
        <g stroke={fg} strokeWidth="3.2" strokeLinecap="round" fill="none">
          <path d="M4.5 7.5l6 9M10.5 7.5l-6 9" />
          <path d="M13.8 10h6M13.8 14.5h6" />
        </g>
      );
    case 'بيّن':
      return (
        <>
          <path
            d="M1.8 12C4.4 7.2 7.9 4.8 12 4.8S19.6 7.2 22.2 12c-2.6 4.8-6.1 7.2-10.2 7.2S4.4 16.8 1.8 12Z"
            fill={fg}
          />
          <circle cx="12" cy="12" r="4.4" fill={bg} />
          <circle cx="13.4" cy="10.6" r="1.4" fill={fg} />
        </>
      );
    case 'برهن':
      return (
        <>
          <path d="M12 2.5l8.5 3.2v6.3c0 5.2-3.6 8.5-8.5 10-4.9-1.5-8.5-4.8-8.5-10V5.7Z" fill={fg} />
          <path
            d="M7.8 12.2l3 3 5.6-6"
            stroke={bg}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      );
    case 'استنتج':
      return (
        <>
          <g stroke={fg} strokeWidth="3.2" strokeLinecap="round">
            <path d="M3.5 9.3h9.5M3.5 14.7h9.5" />
          </g>
          <path d="M12.2 4.6l9 7.4-9 7.4Z" fill={fg} />
        </>
      );
    case 'اكتب':
      return (
        <>
          <path
            d="M3.6 20.4l1.3-5.2L16 4.1a2.3 2.3 0 0 1 3.3 0l.6.6a2.3 2.3 0 0 1 0 3.3L8.8 19.1Z"
            fill={fg}
          />
          <path d="M3.6 20.4l1.3-5.2 3.9 3.9Z" fill={bg} />
          <path d="M14.2 6l3.8 3.8" stroke={bg} strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 'اجعل':
      return (
        <>
          <g stroke={fg} strokeWidth="3.2" strokeLinecap="round">
            <path d="M3.5 8h11M20.5 16h-11" />
          </g>
          <path d="M13.6 3.2l7 4.8-7 4.8ZM10.4 11.2l-7 4.8 7 4.8Z" fill={fg} />
        </>
      );
    case 'قارن':
      return (
        <g stroke={fg} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M4.5 6.5l5.5 5.5-5.5 5.5" />
          <path d="M19.5 6.5L14 12l5.5 5.5" />
        </g>
      );
    case 'رتّب':
      return (
        <g fill={fg}>
          <rect x="4" y="14" width="4" height="6" rx="1" />
          <rect x="10" y="9.5" width="4" height="10.5" rx="1" />
          <rect x="16" y="4.5" width="4" height="15.5" rx="1" />
        </g>
      );
    case 'أنشئ':
      return (
        <g stroke={fg} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M4.5 19.5L12 4.5l7.5 15Z" />
          <circle cx="12" cy="14" r="1.6" fill={fg} stroke="none" />
        </g>
      );
    case 'احسب':
    default:
      return (
        <>
          <rect x="5.5" y="3" width="13" height="18" rx="2.5" fill={fg} />
          <rect x="8" y="5.4" width="8" height="4" rx="1" fill={bg} />
          <g fill={bg}>
            <rect x="8" y="11.4" width="2.4" height="2.4" rx=".6" />
            <rect x="10.8" y="11.4" width="2.4" height="2.4" rx=".6" />
            <rect x="13.6" y="11.4" width="2.4" height="2.4" rx=".6" />
            <rect x="8" y="14.8" width="2.4" height="2.4" rx=".6" />
            <rect x="10.8" y="14.8" width="2.4" height="2.4" rx=".6" />
            <rect x="13.6" y="14.8" width="2.4" height="5" rx=".6" />
          </g>
        </>
      );
  }
};

export const VerbNodeBadge: React.FC<{
  verb: string;
  x?: number;
  y?: number;
  scale?: number;
  bg: string;
  ink?: string;
}> = ({ verb, x = 0, y = 0, scale = 1, bg, ink = '#17161B' }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <circle cx="0" cy="0" r="15" fill={bg} stroke={ink} strokeWidth="1.5" />
    <g transform="translate(-10 -10) scale(0.84)">
      <VerbGlyphSvg verb={verb} bg={bg} />
    </g>
  </g>
);

export const MiniVerbBadgeSvg: React.FC<{
  verb: string;
  bg: string;
  size?: number;
  title?: string;
}> = ({ verb, bg, size = 24, title }) => (
  <svg viewBox="-19 -19 40 40" width={size} height={size} className="shrink-0">
    {title ? <title>{title}</title> : null}
    <VerbNodeBadge verb={verb} bg={bg} />
  </svg>
);

/**
 * Computes a clean orthogonal smoothstep SVG path from source (left edge of right node)
 * to target (right edge of left node) in an RTL swimlane diagram.
 */
function buildOrthogonalEdgePath(
  sx: number,
  sy: number,
  tx: number,
  ty: number
): string {
  const dx = sx - tx;
  const dy = ty - sy;
  if (Math.abs(dy) < 2) {
    return `M${sx} ${sy} L${tx} ${ty}`;
  }
  const midX = dx > 28 ? tx + dx / 2 : sx - 22;
  const r = Math.min(8, Math.abs(dy) / 2, Math.abs(sx - midX), Math.abs(midX - tx));
  const dirY = dy > 0 ? 1 : -1;
  if (r < 2) {
    return `M${sx} ${sy} L${midX} ${sy} L${midX} ${ty} L${tx} ${ty}`;
  }
  return [
    `M${sx} ${sy}`,
    `L${midX + r} ${sy}`,
    `Q${midX} ${sy} ${midX} ${sy + dirY * r}`,
    `L${midX} ${ty - dirY * r}`,
    `Q${midX} ${ty} ${midX - r} ${ty}`,
    `L${tx} ${ty}`,
  ].join(' ');
}

const COLORS = {
  ink: '#17161B',
  graphite: '#64606E',
  rule: '#E2DDD2',
  paper: '#FAF8F3',
  plate: '#FFFFFF',
  violet: '#6C22A6',
  crimson: '#B42318',
  green: '#7C3AED',
  amber: '#A16207',
};

/**
 * VIEW 1: Swimlane Decomposition DAG with anatomical 248x116 nodes clearly distinguishing
 * mathematical operation vs. associated prerequisite skill, hairline lane bands,
 * semantic edge hierarchy, and pan/wheel/fit zoom controls.
 */
export const SwimlaneDagCanvas: React.FC<{
  ex: DecortiqueurExercise;
  statuses: Record<string, StepComputedStatus>;
  selectedId: string;
  onSelect: (id: string) => void;
  hintsUsed: Record<string, number>;
}> = ({ ex, statuses, selectedId, onSelect, hintsUsed }) => {
  const layout = useMemo(() => computeSwimlaneLayout(ex), [ex]);
  const analytics = useMemo(() => computeCascadeAnalytics(ex), [ex]);

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  // Reset pan/zoom cleanly when switching exercises
  const exIdRef = useRef(ex.id);
  if (exIdRef.current !== ex.id) {
    exIdRef.current = ex.id;
    if (zoom !== 1) setZoom(1);
    if (pan.x !== 0 || pan.y !== 0) setPan({ x: 0, y: 0 });
  }

  // Non-passive Ctrl/Meta wheel zoom so regular vertical scrolling stays smooth
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom((z) => Math.max(0.55, Math.min(1.5, +(z + delta).toFixed(2))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const handleFitViewport = useCallback(() => {
    const el = wrapRef.current;
    if (!el) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const availW = Math.max(320, el.clientWidth - 40);
    const targetZoom = Math.max(0.65, Math.min(1.12, +(availW / Math.max(680, layout.width)).toFixed(2)));
    setZoom(targetZoom);
    setPan({ x: 0, y: 0 });
  }, [layout.width]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-step-node="true"]')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const edges = useMemo(() => {
    const list: Array<{
      id: string;
      from: string;
      to: string;
      kind: 'cascade' | 'incoming' | 'outgoing' | 'ambient';
      path: string;
    }> = [];
    for (const s of ex.steps) {
      const targetPos = layout.pos[s.id];
      if (!targetPos) continue;
      for (const d of s.deps) {
        const srcPos = layout.pos[d];
        if (!srcPos) continue;
        const isCascade = statuses[d] === 'failed' || statuses[d] === 'blocked';
        const isIncoming = s.id === selectedId;
        const isOutgoing = d === selectedId;
        const kind: 'cascade' | 'incoming' | 'outgoing' | 'ambient' = isCascade
          ? 'cascade'
          : isIncoming
            ? 'incoming'
            : isOutgoing
              ? 'outgoing'
              : 'ambient';

        const sx = srcPos.x;
        const sy = srcPos.y + SWIM_NODE_H / 2;
        const tx = targetPos.x + SWIM_NODE_W;
        const ty = targetPos.y + SWIM_NODE_H / 2;
        list.push({
          id: `${d}->${s.id}`,
          from: d,
          to: s.id,
          kind,
          path: buildOrthogonalEdgePath(sx, sy, tx, ty),
        });
      }
    }
    // Draw ambient edges first, semantic/active edges on top
    const order = { ambient: 0, outgoing: 1, incoming: 2, cascade: 3 };
    list.sort((a, b) => order[a.kind] - order[b.kind]);
    return list;
  }, [ex, layout, statuses, selectedId]);

  const statusTagLabel = (
    st: StepComputedStatus,
    iso: string | null,
    isCrit: boolean,
    reach: number
  ): { text: string; color: string } => {
    if (st === 'mastered') return { text: 'متقن مستقل ✓', color: '#E8F7EE' };
    if (st === 'failed') return { text: 'تعثّر ✕', color: '#FEE2E2' };
    if (st === 'blocked') {
      return {
        text: iso ? '⤓ دخول معزول' : 'معطَّل بالتتالي',
        color: COLORS.crimson,
      };
    }
    if (st === 'assisted') return { text: 'بمساعدة', color: COLORS.amber };
    if (isCrit) return { text: `حرجة · ${reach} تبعات`, color: COLORS.violet };
    return { text: '', color: COLORS.graphite };
  };

  return (
    <div className="relative overflow-hidden bg-[#FAF8F3] dark:bg-[#0D1322]">
      {/* Flat Hairline Zoom Toolbar */}
      <div className="absolute bottom-3 left-3 z-10 flex items-center gap-0.5 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] p-0.5 dark:border-[#242C40] dark:bg-[#111624]">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.15).toFixed(2)))}
          className="inline-flex h-7 w-7 items-center justify-center rounded text-[#17161B] hover:bg-[#EFEAE0] dark:text-[#E6E9F0] dark:hover:bg-[#1E2436]"
          title="تكبير الخريطة (Ctrl + عجلة الفأرة)"
          aria-label="تكبير الخريطة"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <span className="font-mono-math min-w-[42px] text-center text-[11px] font-semibold text-[#64606E] dark:text-[#94A3B8]">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.55, +(z - 0.15).toFixed(2)))}
          className="inline-flex h-7 w-7 items-center justify-center rounded text-[#17161B] hover:bg-[#EFEAE0] dark:text-[#E6E9F0] dark:hover:bg-[#1E2436]"
          title="تصغير الخريطة"
          aria-label="تصغير الخريطة"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <div className="mx-0.5 h-4 w-px bg-[#E2DDD2] dark:bg-[#242C40]" />
        <button
          type="button"
          onClick={handleFitViewport}
          className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-semibold text-[#17161B] hover:bg-[#EFEAE0] dark:text-[#E6E9F0] dark:hover:bg-[#1E2436]"
          title="ملاءمة الخريطة للإطار"
        >
          <Maximize2 className="h-3 w-3" />
          <span>ملاءمة</span>
        </button>
      </div>

      <div
        ref={wrapRef}
        dir="ltr"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="min-h-[420px] max-h-[620px] cursor-grab overflow-auto p-5 active:cursor-grabbing"
      >
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          style={{
            width: `${Math.max(720, layout.width) * zoom}px`,
            height: `${layout.height * zoom}px`,
            transform: `translate(${pan.x}px, ${pan.y}px)`,
          }}
          className="mx-auto block transition-transform duration-75"
          role="img"
          aria-label="خريطة تفكيك خطوات التمرين"
        >
          <defs>
            <marker
              id="dec-arrow-ambient"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#8A8494" />
            </marker>
            <marker
              id="dec-arrow-violet"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto"
            >
              <path d="M 0 1 L 9 5 L 0 9 z" fill={COLORS.violet} />
            </marker>
            <marker
              id="dec-arrow-emerald"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto"
            >
              <path d="M 0 1 L 9 5 L 0 9 z" fill={COLORS.green} />
            </marker>
            <marker
              id="dec-arrow-crimson"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto"
            >
              <path d="M 0 1 L 9 5 L 0 9 z" fill={COLORS.crimson} />
            </marker>
            {ex.steps.map((s) => {
              const nt = getNodeTypeForStep(s);
              return (
                <clipPath key={`cp-${s.id}`} id={`dec-cp-${s.id}`}>
                  <path d={nt.path} />
                </clipPath>
              );
            })}
          </defs>

          {/* Hairline Question Swimlane Bands (Zero Oversized Boxes) */}
          {layout.boxes.map((box, idx) => (
            <g key={`lane-${idx}`}>
              {idx % 2 === 1 && (
                <rect
                  x={6}
                  y={box.y}
                  width={layout.width - 12}
                  height={box.h}
                  rx={4}
                  fill="#EFEAE0"
                  fillOpacity="0.45"
                />
              )}
              {idx > 0 && (
                <line
                  x1={10}
                  y1={box.y - 3}
                  x2={layout.width - 10}
                  y2={box.y - 3}
                  stroke="#E2DDD2"
                  strokeWidth="1"
                />
              )}
              {/* Subtle vertical margin rule separating right question label from nodes */}
              <line
                x1={layout.width - 88}
                y1={box.y + 8}
                x2={layout.width - 88}
                y2={box.y + box.h - 8}
                stroke="#E2DDD2"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              {/* Unboxed Editorial Arabic Question Label */}
              <text
                x={layout.width - 14}
                y={box.y + box.h / 2}
                textAnchor="end"
                dominantBaseline="central"
                fontSize="11.5"
                fontWeight="700"
                fill={COLORS.graphite}
              >
                {box.label}
              </text>
            </g>
          ))}

          {/* Restrained Semantic Dependency Connectors */}
          {edges.map((edge) => {
            const stroke =
              edge.kind === 'cascade'
                ? COLORS.crimson
                : edge.kind === 'incoming'
                  ? COLORS.violet
                  : edge.kind === 'outgoing'
                    ? COLORS.green
                    : '#8A8494';
            const strokeWidth =
              edge.kind === 'incoming'
                ? 2.1
                : edge.kind === 'outgoing'
                  ? 1.9
                  : edge.kind === 'cascade'
                    ? 1.8
                    : 1.35;
            const dash =
              edge.kind === 'cascade'
                ? '6 3'
                : edge.kind === 'outgoing'
                  ? '5 3'
                  : undefined;
            const marker =
              edge.kind === 'cascade'
                ? 'url(#dec-arrow-crimson)'
                : edge.kind === 'incoming'
                  ? 'url(#dec-arrow-violet)'
                  : edge.kind === 'outgoing'
                    ? 'url(#dec-arrow-emerald)'
                    : 'url(#dec-arrow-ambient)';
            const opacity = edge.kind === 'ambient' ? 0.72 : 0.92;

            return (
              <path
                key={edge.id}
                d={edge.path}
                fill="none"
                stroke={stroke}
                strokeWidth={strokeWidth}
                strokeDasharray={dash}
                strokeOpacity={opacity}
                markerEnd={marker}
              />
            );
          })}

          {/* Anatomical Atomic Step Nodes (248x116) */}
          {ex.steps.map((s) => {
            const p = layout.pos[s.id];
            if (!p) return null;
            const st = statuses[s.id] ?? 'neutral';
            const isSel = selectedId === s.id;
            const reach = analytics.reachById[s.id] ?? 0;
            const isCrit = analytics.maxReach > 0 && reach === analytics.maxReach;
            const hintCount = Math.min(4, hintsUsed[s.id] ?? 0);
            const nt = getNodeTypeForStep(s);
            const isMacro = zoom < 0.62;

            const fill =
              st === 'mastered'
                ? COLORS.green
                : st === 'failed'
                  ? COLORS.crimson
                  : st === 'assisted'
                    ? '#FFF9EB'
                    : st === 'blocked'
                      ? '#FFF3F2'
                      : COLORS.plate;

            const borderColor = isSel
              ? COLORS.violet
              : st === 'mastered'
                ? COLORS.green
                : st === 'failed' || st === 'blocked'
                  ? COLORS.crimson
                  : st === 'assisted'
                    ? COLORS.amber
                    : isCrit
                      ? COLORS.violet
                      : '#CFC9BC';

            const topBarColor =
              st === 'mastered'
                ? '#0D5232'
                : st === 'failed'
                  ? '#8E1A11'
                  : st === 'assisted'
                    ? COLORS.amber
                    : st === 'blocked'
                      ? '#E08B84'
                      : nt.accent;

            const isDarkNode = st === 'mastered' || st === 'failed';
            const textColor = isDarkNode ? '#FFFFFF' : COLORS.ink;
            const subTextColor = isDarkNode ? 'rgba(255,255,255,0.82)' : COLORS.graphite;
            const dividerColor = isDarkNode ? 'rgba(255,255,255,0.22)' : '#EAE5DA';
            const dash = st === 'assisted' || st === 'blocked' ? '5 3' : undefined;

            const titleLines = wrapArabicTitle(s.title, 27, 2);
            const prereqDisplay = s.prereq
              ? s.prereq.length > 31
                ? `${s.prereq.slice(0, 30)}…`
                : s.prereq
              : 'مهارة تطبيقية مباشرة';
            const statusTag = statusTagLabel(st, s.iso, isCrit, reach);
            const pts = parseStepPoints(s);
            const dots = Math.max(1, Math.min(6, Math.round(pts * 2)));

            return (
              <g
                key={s.id}
                data-step-node="true"
                transform={`translate(${p.x} ${p.y})`}
                onClick={() => onSelect(s.id)}
                className="cursor-pointer"
              >
                {/* Clean non-distorted selection outer halo */}
                {isSel && (
                  <path
                    d={nt.path}
                    fill="none"
                    stroke={COLORS.violet}
                    strokeWidth="6"
                    strokeOpacity="0.2"
                  />
                )}

                {/* Flat Architectural Node Plate */}
                <path
                  d={nt.path}
                  fill={fill}
                  stroke={borderColor}
                  strokeWidth={isSel ? 2.2 : isCrit && st === 'neutral' ? 1.8 : 1.35}
                  strokeDasharray={dash}
                />

                {isMacro ? (
                  <g>
                    <rect
                      x="0"
                      y="0"
                      width={SWIM_NODE_W}
                      height="5"
                      fill={topBarColor}
                      clipPath={`url(#dec-cp-${s.id})`}
                    />
                    <text
                      x={SWIM_NODE_W / 2}
                      y="52"
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="30"
                      fontWeight="700"
                      fill={textColor}
                      className="font-mono-math"
                    >
                      {s.num}
                    </text>
                    <text
                      x={SWIM_NODE_W / 2}
                      y="82"
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="12"
                      fontWeight="600"
                      fill={subTextColor}
                    >
                      {`${s.verb} · ${s.pts}`}
                    </text>
                    {Array.from({ length: dots }, (_, i) => (
                      <circle
                        key={i}
                        cx={SWIM_NODE_W / 2 + (i - (dots - 1) / 2) * 10}
                        cy="101"
                        r="2.8"
                        fill={isDarkNode ? '#FFFFFF' : topBarColor}
                      />
                    ))}
                  </g>
                ) : (
                  <g>
                    {/* Zone 0: Crisp Top Family/Status Hairline Bar */}
                    <rect
                      x="0"
                      y="0"
                      width={SWIM_NODE_W}
                      height="4"
                      fill={topBarColor}
                      clipPath={`url(#dec-cp-${s.id})`}
                    />

                    {/* Folded corner for 'write' family */}
                    {nt.fold ? (
                      <path
                        d={nt.fold}
                        fill={isDarkNode ? 'rgba(255,255,255,0.28)' : borderColor}
                        opacity="0.45"
                      />
                    ) : null}

                    {/* Zone 1: Header Strip — Step ID & Points (Left) | Verb & Family (Right) */}
                    <text
                      x="14"
                      y="19"
                      textAnchor="start"
                      dominantBaseline="central"
                      fontSize="10.5"
                      fontWeight="700"
                      fill={subTextColor}
                      className="font-mono-math"
                    >
                      {`${s.num} · ${s.pts}`}
                    </text>
                    <text
                      x="234"
                      y="19"
                      textAnchor="end"
                      dominantBaseline="central"
                      fontSize="10.5"
                      fontWeight="700"
                      fill={isDarkNode ? '#FFFFFF' : topBarColor}
                    >
                      {`${s.verb} · ${nt.label}`}
                    </text>

                    {/* Zone 2: Mathematical Operation (Primary Focus) */}
                    {titleLines.map((line, i) => (
                      <text
                        key={i}
                        x="234"
                        y={titleLines.length === 1 ? 45 : 38 + i * 16.5}
                        textAnchor="end"
                        dominantBaseline="central"
                        fontSize="13"
                        fontWeight="700"
                        fill={textColor}
                      >
                        {line}
                      </text>
                    ))}

                    {/* Internal Hairline separating Operation from Associated Prerequisite Skill */}
                    <line
                      x1="14"
                      y1="68"
                      x2="234"
                      y2="68"
                      stroke={dividerColor}
                      strokeWidth="1"
                    />

                    {/* Zone 3: Associated Prerequisite Skill (Always Legible) */}
                    <text
                      x="234"
                      y="82"
                      textAnchor="end"
                      dominantBaseline="central"
                      fontSize="10.2"
                      fontWeight="500"
                      fill={subTextColor}
                    >
                      {`المهارة: ${prereqDisplay}`}
                    </text>

                    {/* Zone 4: Bottom Strip — 4-Tick Hint Meter (Left) | Status/Critical Tag (Right) */}
                    <g transform="translate(14 98)">
                      {[0, 1, 2, 3].map((k) => (
                        <rect
                          key={k}
                          x={k * 12}
                          y={0}
                          width="9"
                          height="4"
                          rx="1.5"
                          fill={
                            k < hintCount
                              ? isDarkNode
                                ? '#FDE68A'
                                : COLORS.amber
                              : isDarkNode
                                ? 'rgba(255,255,255,0.28)'
                                : '#E2DDD2'
                          }
                        />
                      ))}
                    </g>

                    {statusTag.text && (
                      <text
                        x="234"
                        y="101"
                        textAnchor="end"
                        dominantBaseline="central"
                        fontSize="10"
                        fontWeight="700"
                        fill={statusTag.color}
                      >
                        {statusTag.text}
                      </text>
                    )}
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

/**
 * VIEW 2: Cascade & Prerequisite Analytics (Native SVG Bipartite + DAG + Impact Table).
 */
export const CascadeAnalyticsCanvas: React.FC<{
  ex: DecortiqueurExercise;
  statuses: Record<string, StepComputedStatus>;
  selectedId: string;
  onSelect: (id: string) => void;
}> = ({ ex, statuses, selectedId, onSelect }) => {
  const analytics = useMemo(() => computeCascadeAnalytics(ex), [ex]);
  const byId = useMemo(() => getStepsById(ex), [ex]);

  // Identify edges hit by any failed step's cascade
  const hitEdgeKeys = useMemo(() => {
    const failedReach = new Set<string>();
    for (const s of ex.steps) {
      if (statuses[s.id] === 'failed') {
        failedReach.add(s.id);
        analytics.downstreamMap[s.id]?.forEach((id) => failedReach.add(id));
      }
    }
    const keys = new Set<string>();
    for (const s of ex.steps) {
      for (const d of s.deps) {
        if (failedReach.has(d) && failedReach.has(s.id)) {
          keys.add(`${d}->${s.id}`);
        }
      }
    }
    return keys;
  }, [ex, statuses, analytics]);

  // Compute clean top-to-bottom layered layout:
  // Row 0: Unique prerequisite skill nodes
  // Rows 1..maxDepth: Steps grouped by topological depth
  const graphLayout = useMemo(() => {
    const prereqs: string[] = [];
    const prereqSeen = new Set<string>();
    for (const s of ex.steps) {
      const p = s.prereq || 'مهارة قبلية';
      if (!prereqSeen.has(p)) {
        prereqSeen.add(p);
        prereqs.push(p);
      }
    }

    const depthMemo: Record<string, number> = {};
    const getDepth = (id: string): number => {
      if (id in depthMemo) return depthMemo[id];
      const step = byId[id];
      if (!step || step.deps.length === 0) {
        depthMemo[id] = 1;
        return 1;
      }
      depthMemo[id] = 1 + Math.max(...step.deps.map(getDepth));
      return depthMemo[id];
    };
    ex.steps.forEach((s) => getDepth(s.id));

    const maxLayer = Math.max(1, ...Object.values(depthMemo));
    const layers: Record<number, DecortiqueurStep[]> = {};
    for (const s of ex.steps) {
      const lv = depthMemo[s.id] ?? 1;
      if (!layers[lv]) layers[lv] = [];
      layers[lv].push(s);
    }

    const nodeW = 162;
    const nodeH = 44;
    const prereqH = 34;
    const colGap = 20;
    const rowGap = 76;

    const maxCountInAnyRow = Math.max(
      prereqs.length,
      ...Object.values(layers).map((arr) => arr.length)
    );
    const width = Math.max(660, maxCountInAnyRow * (nodeW + colGap) + 48);

    const prereqPos: Record<string, { x: number; y: number }> = {};
    const prereqRowW = prereqs.length * nodeW + Math.max(0, prereqs.length - 1) * colGap;
    const prereqStartX = (width - prereqRowW) / 2;
    prereqs.forEach((p, idx) => {
      prereqPos[p] = {
        x: prereqStartX + idx * (nodeW + colGap),
        y: 22,
      };
    });

    const stepPos: Record<string, { x: number; y: number }> = {};
    for (let lv = 1; lv <= maxLayer; lv++) {
      const rowSteps = layers[lv] ?? [];
      const rowW = rowSteps.length * nodeW + Math.max(0, rowSteps.length - 1) * colGap;
      const startX = (width - rowW) / 2;
      const y = 22 + prereqH + 56 + (lv - 1) * (nodeH + rowGap);
      rowSteps.forEach((s, idx) => {
        stepPos[s.id] = {
          x: startX + idx * (nodeW + colGap),
          y,
        };
      });
    }

    const height = 22 + prereqH + 56 + maxLayer * (nodeH + rowGap) - rowGap + 34;
    return { prereqs, prereqPos, stepPos, width, height, nodeW, nodeH, prereqH };
  }, [ex, byId]);

  return (
    <div className="grid gap-0 bg-[#FAF8F3] lg:grid-cols-[1fr_260px] dark:bg-[#0D1322]">
      {/* Interactive SVG Cascade & Prereq Graph */}
      <div dir="ltr" className="overflow-auto p-4">
        <svg
          viewBox={`0 0 ${graphLayout.width} ${graphLayout.height}`}
          className="mx-auto block h-auto w-full min-w-[580px]"
          role="img"
          aria-label="شبكة المتطلبات القبلية وتتالي الأخطاء"
        >
          <defs>
            <marker
              id="cas-arrow-muted"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 9 5 L 0 9 z" fill="#C9C2B3" />
            </marker>
            <marker
              id="cas-arrow-ink"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 9 5 L 0 9 z" fill={COLORS.graphite} />
            </marker>
            <marker
              id="cas-arrow-crimson"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto"
            >
              <path d="M 0 1 L 9 5 L 0 9 z" fill={COLORS.crimson} />
            </marker>
          </defs>

          {/* Dotted Prerequisite -> Step Edges */}
          {ex.steps.map((s) => {
            const pKey = s.prereq || 'مهارة قبلية';
            const src = graphLayout.prereqPos[pKey];
            const dst = graphLayout.stepPos[s.id];
            if (!src || !dst) return null;
            const x1 = src.x + graphLayout.nodeW / 2;
            const y1 = src.y + graphLayout.prereqH;
            const x2 = dst.x + graphLayout.nodeW / 2;
            const y2 = dst.y;
            const midY = (y1 + y2) / 2;
            return (
              <path
                key={`req-${pKey}-${s.id}`}
                d={`M${x1} ${y1} C${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`}
                fill="none"
                stroke="#CFC8BA"
                strokeWidth="1.2"
                strokeDasharray="3 3"
                markerEnd="url(#cas-arrow-muted)"
              />
            );
          })}

          {/* Step -> Step Dependency Edges */}
          {ex.steps.map((s) =>
            s.deps.map((d) => {
              const src = graphLayout.stepPos[d];
              const dst = graphLayout.stepPos[s.id];
              if (!src || !dst) return null;
              const isHit = hitEdgeKeys.has(`${d}->${s.id}`);
              const x1 = src.x + graphLayout.nodeW / 2;
              const y1 = src.y + graphLayout.nodeH;
              const x2 = dst.x + graphLayout.nodeW / 2;
              const y2 = dst.y;
              const midY = (y1 + y2) / 2;
              return (
                <path
                  key={`dep-${d}-${s.id}`}
                  d={`M${x1} ${y1} C${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`}
                  fill="none"
                  stroke={isHit ? COLORS.crimson : '#8A8494'}
                  strokeWidth={isHit ? 1.9 : 1.4}
                  strokeDasharray={isHit ? '6 3' : undefined}
                  strokeOpacity={isHit ? 0.9 : 0.78}
                  markerEnd={isHit ? 'url(#cas-arrow-crimson)' : 'url(#cas-arrow-ink)'}
                />
              );
            })
          )}

          {/* Prerequisite Nodes */}
          {graphLayout.prereqs.map((p) => {
            const pos = graphLayout.prereqPos[p];
            const label = p.length > 24 ? `${p.slice(0, 23)}…` : p;
            return (
              <g key={`pr-${p}`} transform={`translate(${pos.x} ${pos.y})`}>
                <rect
                  width={graphLayout.nodeW}
                  height={graphLayout.prereqH}
                  rx="6"
                  fill="#FAF8F3"
                  stroke="#9A948A"
                  strokeWidth="1.1"
                />
                <text
                  x={graphLayout.nodeW / 2}
                  y={graphLayout.prereqH / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="10.2"
                  fontWeight="600"
                  fill={COLORS.graphite}
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* Step Nodes */}
          {ex.steps.map((s) => {
            const pos = graphLayout.stepPos[s.id];
            if (!pos) return null;
            const st = statuses[s.id] ?? 'neutral';
            const isSel = selectedId === s.id;
            const fill =
              st === 'mastered'
                ? COLORS.green
                : st === 'failed'
                  ? COLORS.crimson
                  : COLORS.plate;
            const stroke =
              st === 'mastered'
                ? COLORS.green
                : st === 'failed' || st === 'blocked'
                  ? COLORS.crimson
                  : st === 'assisted'
                    ? COLORS.amber
                    : COLORS.ink;
            const textColor = st === 'mastered' || st === 'failed' ? '#FFFFFF' : COLORS.ink;
            const label = `${s.num} · ${s.title.length > 20 ? `${s.title.slice(0, 19)}…` : s.title}`;

            return (
              <g
                key={`cs-${s.id}`}
                transform={`translate(${pos.x} ${pos.y})`}
                onClick={() => onSelect(s.id)}
                className="cursor-pointer"
              >
                {isSel && (
                  <rect
                    x="-4"
                    y="-4"
                    width={graphLayout.nodeW + 8}
                    height={graphLayout.nodeH + 8}
                    rx="10"
                    fill="none"
                    stroke={COLORS.violet}
                    strokeWidth="2.4"
                  />
                )}
                <rect
                  width={graphLayout.nodeW}
                  height={graphLayout.nodeH}
                  rx="7"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth="2"
                  strokeDasharray={st === 'assisted' || st === 'blocked' ? '5 3' : undefined}
                />
                <text
                  x={graphLayout.nodeW / 2}
                  y={graphLayout.nodeH / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="11"
                  fontWeight="700"
                  fill={textColor}
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Side Cascade Impact Ledger */}
      <aside className="border-t border-[#E2DDD2] bg-[#FFFFFF] p-4 lg:border-t-0 lg:border-r dark:border-[#242C40] dark:bg-[#111624]">
        <h3 className="text-xs font-bold text-[#17161B] dark:text-[#F3F4F6]">تحليل تتالي الاعتماد</h3>
        <p className="mt-1.5 text-xs text-[#64606E] dark:text-[#94A3B8]">
          أعمق سلسلة اعتماد:{' '}
          <strong className="font-mono-math text-[#17161B] dark:text-[#F3F4F6]">
            {analytics.deepestChain}
          </strong>{' '}
          خطوات
        </p>

        <div className="mt-3 text-[11px] font-semibold text-[#64606E] dark:text-[#94A3B8]">
          أثر كل خطوة على ما بعدها:
        </div>

        {analytics.impactRows.length > 0 ? (
          <table className="mt-2 w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2DDD2] text-[10.5px] text-[#64606E] dark:border-[#242C40] dark:text-[#94A3B8]">
                <th className="py-1.5 text-right font-semibold">الخطوة</th>
                <th className="py-1.5 text-center font-semibold">تابعة</th>
                <th className="py-1.5 text-left font-semibold">نقاط</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#1E2436]">
              {analytics.impactRows.map((row) => (
                <tr
                  key={row.step.id}
                  onClick={() => onSelect(row.step.id)}
                  className={`cursor-pointer transition-colors hover:bg-[#FAF8F3] dark:hover:bg-[#171D2E] ${
                    selectedId === row.step.id ? 'bg-[#6C22A6]/8 dark:bg-[#B779FF]/12' : ''
                  }`}
                >
                  <td className="font-mono-math py-1.5 font-bold text-[#17161B] dark:text-[#F3F4F6]">
                    {row.step.num}
                  </td>
                  <td className="font-mono-math py-1.5 text-center text-[#17161B] dark:text-[#E6E9F0]">
                    {row.downstreamCount}
                  </td>
                  <td className="font-mono-math py-1.5 text-left font-semibold text-[#B42318] dark:text-[#F87171]">
                    {+row.pointsAtRisk.toFixed(2)} ن
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-2 text-xs text-[#64606E] dark:text-[#94A3B8]">
            خطوات هذا التمرين مستقلة ولا توجد تبعيات متتالية بينها.
          </p>
        )}

        <p className="mt-4 border-t border-[#EFEAE0] pt-3 text-[11px] leading-relaxed text-[#64606E] dark:border-[#1E2436] dark:text-[#94A3B8]">
          الأسهم القرمزية تُظهر المسار الذي يقطعه خطأ الخطوة المتعثّرة. المستطيلات العلوية تمثّل المتطلبات القبلية.
        </p>
      </aside>
    </div>
  );
};

/**
 * VIEW 3: Points Ledger (RTL Stacked Summary Bar + Clickable Per-Step Vertical Bar Chart).
 */
export const PointsLedgerCanvas: React.FC<{
  ex: DecortiqueurExercise;
  statuses: Record<string, StepComputedStatus>;
  selectedId: string;
  onSelect: (id: string) => void;
}> = ({ ex, statuses, selectedId, onSelect }) => {
  const summary = useMemo(() => {
    const total = ex.steps.reduce((acc, s) => acc + parseStepPoints(s), 0) || 1;
    const sumFor = (allowed: StepComputedStatus[]) =>
      ex.steps
        .filter((s) => allowed.includes(statuses[s.id] ?? 'neutral'))
        .reduce((acc, s) => acc + parseStepPoints(s), 0);

    return {
      total,
      secured: sumFor(['mastered']),
      verifying: sumFor(['assisted']),
      unknown: sumFor(['neutral']),
      atRisk: sumFor(['failed', 'blocked']),
    };
  }, [ex, statuses]);

  const W = 820;
  const H = 310;
  const margin = { top: 68, right: 24, bottom: 38, left: 42 };
  const plotW = W - margin.left - margin.right;
  const plotH = H - margin.top - margin.bottom;

  const segments: Array<{ label: string; value: number; fill: string }> = [
    { label: 'مؤمَّنة', value: summary.secured, fill: COLORS.green },
    { label: 'قيد التحقق', value: summary.verifying, fill: 'url(#pts-hatch-amber)' },
    { label: 'مجهولة', value: summary.unknown, fill: '#DDD6C7' },
    { label: 'معرّضة للضياع', value: summary.atRisk, fill: COLORS.crimson },
  ];

  // RTL scale for stacked summary bar (right to left)
  const stackedRects: Array<{
    label: string;
    value: number;
    fill: string;
    x: number;
    w: number;
  }> = [];
  let acc = 0;
  for (const seg of segments) {
    if (seg.value <= 0) continue;
    const w = (seg.value / summary.total) * plotW;
    const x = W - margin.right - ((acc + seg.value) / summary.total) * plotW;
    stackedRects.push({ ...seg, x, w });
    acc += seg.value;
  }

  const maxStepPts = Math.max(1, ...ex.steps.map(parseStepPoints)) * 1.18;
  const stepCount = Math.max(1, ex.steps.length);
  const slotW = plotW / stepCount;
  const barW = Math.min(72, slotW * 0.62);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => +(t * maxStepPts).toFixed(2));

  return (
    <div className="bg-[#FAF8F3] p-4 dark:bg-[#0D1322]">
      <div dir="ltr" className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="mx-auto block h-auto w-full max-w-[820px]"
          role="img"
          aria-label="توزيع نقاط الخطوات حسب الحالة"
        >
          <defs>
            <pattern id="pts-hatch-crimson" width="6" height="6" patternUnits="userSpaceOnUse">
              <path d="M0,6 L6,0" stroke={COLORS.crimson} strokeWidth="1.6" />
            </pattern>
            <pattern id="pts-hatch-amber" width="6" height="6" patternUnits="userSpaceOnUse">
              <path d="M0,6 L6,0" stroke={COLORS.amber} strokeWidth="1.6" />
            </pattern>
          </defs>

          {/* RTL Stacked Summary Bar */}
          {stackedRects.map((seg) => (
            <g key={seg.label}>
              <rect
                x={seg.x}
                y={10}
                width={Math.max(2, seg.w)}
                height={20}
                rx={2}
                fill={seg.fill}
                stroke={COLORS.ink}
                strokeWidth="1.2"
              />
              {seg.w > 54 && (
                <text
                  x={seg.x + seg.w / 2}
                  y={44}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill={COLORS.graphite}
                >
                  {`${seg.label} ${+seg.value.toFixed(2)}`}
                </text>
              )}
            </g>
          ))}

          {/* Y-Axis Gridlines */}
          {ticks.map((tick, idx) => {
            const y = margin.top + plotH - (tick / maxStepPts) * plotH;
            return (
              <g key={idx}>
                <line
                  x1={margin.left}
                  y1={y}
                  x2={W - margin.right}
                  y2={y}
                  stroke="#E2DDD2"
                  strokeDasharray={idx === 0 ? undefined : '3 3'}
                />
                <text
                  x={margin.left - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10.5"
                  fill={COLORS.graphite}
                  className="font-mono-math"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* RTL Per-Step Vertical Bars */}
          {ex.steps.map((s, idx) => {
            const pts = parseStepPoints(s);
            const st = statuses[s.id] ?? 'neutral';
            const isSel = selectedId === s.id;
            const x = W - margin.right - (idx + 1) * slotW + (slotW - barW) / 2;
            const h = (pts / maxStepPts) * plotH;
            const y = margin.top + plotH - h;

            const fill =
              st === 'mastered'
                ? COLORS.green
                : st === 'failed'
                  ? COLORS.crimson
                  : st === 'blocked'
                    ? 'url(#pts-hatch-crimson)'
                    : st === 'assisted'
                      ? 'url(#pts-hatch-amber)'
                      : COLORS.plate;
            const stroke =
              st === 'mastered'
                ? COLORS.green
                : st === 'failed' || st === 'blocked'
                  ? COLORS.crimson
                  : st === 'assisted'
                    ? COLORS.amber
                    : COLORS.ink;

            return (
              <g
                key={s.id}
                onClick={() => onSelect(s.id)}
                className="cursor-pointer"
              >
                {isSel && (
                  <rect
                    x={x - 4}
                    y={y - 4}
                    width={barW + 8}
                    height={h + 8}
                    rx="7"
                    fill="none"
                    stroke={COLORS.violet}
                    strokeWidth="2.2"
                  />
                )}
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={Math.max(4, h)}
                  rx="5"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth="2"
                />
                <text
                  x={x + barW / 2}
                  y={y - 7}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="700"
                  fill={COLORS.ink}
                  className="font-mono-math"
                >
                  {pts}
                </text>
                <text
                  x={x + barW / 2}
                  y={H - 14}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight={isSel ? '700' : '600'}
                  fill={isSel ? COLORS.violet : COLORS.graphite}
                  className="font-mono-math"
                >
                  {s.num}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Numeric breakdown strip */}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-4 border-t border-[#E2DDD2] pt-3 text-xs dark:border-[#242C40]">
        <span className="text-[#7C3AED] dark:text-[#C9A0F0]">
          مؤمَّنة: <strong className="font-mono-math">{+summary.secured.toFixed(2)} ن</strong>
        </span>
        <span className="text-[#A16207] dark:text-[#FBBF24]">
          قيد التحقق: <strong className="font-mono-math">{+summary.verifying.toFixed(2)} ن</strong>
        </span>
        <span className="text-[#64606E] dark:text-[#94A3B8]">
          مجهولة: <strong className="font-mono-math">{+summary.unknown.toFixed(2)} ن</strong>
        </span>
        <span className="text-[#B42318] dark:text-[#F87171]">
          معرّضة للضياع: <strong className="font-mono-math">{+summary.atRisk.toFixed(2)} ن</strong>
        </span>
      </div>
    </div>
  );
};
