import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  DOMAIN_META,
  DomainCode,
  GRADE_LABELS_AR,
  OrbitalLayout,
  PREREQS_MAP,
  PositionedNode,
  SKILL_EDGES,
  UNLOCKS_MAP,
} from '../lib/curriculum';
import {
  HalmosLiveStatus,
  HalmosSpeedMode,
  HalmosStampTrigger,
  HalmosSvgLayer,
} from './HalmosMapCompanion';
import { ExerciseTraceOverlay, SkillEvidenceCounts } from '../lib/decortiqueurBridge';

export type AtlasViewMode = 'overview' | 'explore' | 'pathway';

export interface AtlasCamera {
  x: number;
  y: number;
  scale: number;
}

interface RadialAtlasCanvasProps {
  layout: OrbitalLayout;
  camera: AtlasCamera;
  onChangeCamera: React.Dispatch<React.SetStateAction<AtlasCamera>>;
  viewMode: AtlasViewMode;
  selectedId: string | null;
  hoveredId: string | null;
  onSelectNode: (id: string) => void;
  onClearSelection: () => void;
  onHoverNode: (id: string | null) => void;
  visibleNodeIds: Set<string>;
  highlightedNodeIds: Set<string>;
  ancestorIds: Set<string>;
  descendantIds: Set<string>;
  pathwayOrder?: Map<string, number>;
  showMasteryOverlay: boolean;
  effectiveMastery: Map<string, number>;
  rootGapIds: Set<string>;
  readyNextIds: Set<string>;
  classScoreBySkill?: Map<string, number>;
  showLabels?: boolean;
  stampedSkillIds?: Set<string>;
  halmosExploring?: boolean;
  halmosSpeedMode?: HalmosSpeedMode;
  halmosCamFollow?: boolean;
  halmosResetNonce?: number;
  halmosStampTrigger?: HalmosStampTrigger | null;
  onHalmosStatusChange?: (status: HalmosLiveStatus) => void;
  decortiqueurCoveredIds?: Set<string>;
  decortiqueurEvidenceBySkill?: Map<string, SkillEvidenceCounts>;
  exerciseTrace?: ExerciseTraceOverlay | null;
  onMascotClick?: (currentSkillId?: string) => void;
}

/**
 * Generates an SVG annular sector (wedge) path between innerR and outerR.
 */
function buildWedgePath(
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number
): string {
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  const x0 = Math.cos(startAngle) * outerR;
  const y0 = Math.sin(startAngle) * outerR;
  const x1 = Math.cos(endAngle) * outerR;
  const y1 = Math.sin(endAngle) * outerR;
  const x2 = Math.cos(endAngle) * innerR;
  const y2 = Math.sin(endAngle) * innerR;
  const x3 = Math.cos(startAngle) * innerR;
  const y3 = Math.sin(startAngle) * innerR;

  return [
    `M ${x0.toFixed(1)} ${y0.toFixed(1)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`,
    `L ${x2.toFixed(1)} ${y2.toFixed(1)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${x3.toFixed(1)} ${y3.toFixed(1)}`,
    'Z',
  ].join(' ');
}

/**
 * Generates a silky organic quadratic bezier curve connecting two positioned nodes
 * so prerequisite pathways arc smoothly outward along their radial sector.
 */
function buildOrganicArcPath(src: PositionedNode, dst: PositionedNode): string {
  const mx = (src.x + dst.x) * 0.5;
  const my = (src.y + dst.y) * 0.5;
  const dx = dst.x - src.x;
  const dy = dst.y - src.y;
  const dist = Math.hypot(dx, dy) || 1;
  // Subtle tangential bend proportional to chord length, pulling slightly inward for elegance
  const bend = Math.min(48, dist * 0.22);
  const cross = src.x * dst.y - src.y * dst.x;
  const sign = cross >= 0 ? 1 : -1;
  const nx = (-dy / dist) * bend * sign;
  const ny = (dx / dist) * bend * sign;
  const cx = mx * 0.94 + nx;
  const cy = my * 0.94 + ny;
  return `M ${src.x.toFixed(1)} ${src.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${dst.x.toFixed(1)} ${dst.y.toFixed(1)}`;
}

/**
 * Crisp tiny domain mathematical icon centered inside each 3D planetary orb.
 */
const OrbMicroGlyph: React.FC<{ domain: DomainCode; r: number }> = ({ domain, r }) => {
  const s = r * 0.48;
  switch (domain) {
    case 'NUM':
      return (
        <g stroke="rgba(255,255,255,0.88)" strokeWidth="1.25" strokeLinecap="round" fill="none">
          <line x1={-s} y1="0" x2={s} y2="0" />
          <line x1="0" y1={-s} x2="0" y2={s} />
        </g>
      );
    case 'GEO':
      return (
        <polygon
          points={`0,${(-s * 1.05).toFixed(1)} ${s.toFixed(1)},${(s * 0.85).toFixed(1)} ${(-s).toFixed(1)},${(s * 0.85).toFixed(1)}`}
          stroke="rgba(255,255,255,0.88)"
          strokeWidth="1.15"
          strokeLinejoin="round"
          fill="none"
        />
      );
    case 'MEA':
      return (
        <g stroke="rgba(255,255,255,0.88)" strokeWidth="1.15" strokeLinecap="round" fill="none">
          <line x1={-s} y1={s * 0.35} x2={s} y2={s * 0.35} />
          <line x1={-s * 0.65} y1={-s * 0.45} x2={-s * 0.65} y2={s * 0.35} />
          <line x1="0" y1={-s * 0.2} x2="0" y2={s * 0.35} />
          <line x1={s * 0.65} y1={-s * 0.45} x2={s * 0.65} y2={s * 0.35} />
        </g>
      );
    case 'DAT':
    default:
      return (
        <path
          d={`M ${(-s).toFixed(1)} ${(s * 0.55).toFixed(1)} L ${(-s * 0.3).toFixed(1)} ${(-s * 0.25).toFixed(1)} L ${(s * 0.25).toFixed(1)} ${(s * 0.25).toFixed(1)} L ${s.toFixed(1)} ${(-s * 0.65).toFixed(1)}`}
          stroke="rgba(255,255,255,0.88)"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      );
  }
};

export const RadialAtlasCanvas: React.FC<RadialAtlasCanvasProps> = ({
  layout,
  camera,
  onChangeCamera,
  viewMode,
  selectedId,
  hoveredId,
  onSelectNode,
  onClearSelection,
  onHoverNode,
  visibleNodeIds,
  highlightedNodeIds,
  ancestorIds,
  descendantIds,
  pathwayOrder,
  showMasteryOverlay,
  effectiveMastery,
  rootGapIds,
  readyNextIds,
  classScoreBySkill,
  showLabels = false,
  stampedSkillIds,
  halmosExploring = false,
  halmosSpeedMode = 'normal',
  halmosCamFollow = true,
  halmosResetNonce = 0,
  halmosStampTrigger = null,
  onHalmosStatusChange,
  decortiqueurCoveredIds,
  decortiqueurEvidenceBySkill,
  exerciseTrace = null,
  onMascotClick,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const pointerWorldRef = useRef<{ x: number; y: number } | null>(null);
  const pausedByUserCamUntilRef = useRef<number>(0);
  const emptyStampSetRef = useRef<Set<string>>(new Set());
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  // Precompute all organic bezier paths once for buttery 60fps pan/zoom
  const precomputedEdges = useMemo(() => {
    return SKILL_EDGES.map((e, idx) => {
      const src = layout.byId.get(e.s);
      const dst = layout.byId.get(e.t);
      if (!src || !dst) return null;
      return {
        key: `${e.s}-${e.t}-${idx}`,
        s: e.s,
        t: e.t,
        d: buildOrganicArcPath(src, dst),
      };
    }).filter((x): x is { key: string; s: string; t: string; d: string } => Boolean(x));
  }, [layout]);

  const activeFocusId = hoveredId ?? selectedId;
  const isPathwayMode = viewMode === 'pathway' && Boolean(pathwayOrder && pathwayOrder.size > 0);
  const isTraceMode = Boolean(exerciseTrace);
  const hasFocus =
    Boolean(activeFocusId) || highlightedNodeIds.size > 0 || isPathwayMode || isTraceMode;

  // Immediate 1-hop prerequisites & dependents for clear Exploration semantics
  const directPrereqIds = useMemo(() => {
    const s = new Set<string>();
    if (!activeFocusId) return s;
    for (const e of PREREQS_MAP.get(activeFocusId) ?? []) s.add(e.s);
    return s;
  }, [activeFocusId]);

  const directUnlockIds = useMemo(() => {
    const s = new Set<string>();
    if (!activeFocusId) return s;
    for (const e of UNLOCKS_MAP.get(activeFocusId) ?? []) s.add(e.t);
    return s;
  }, [activeFocusId]);

  // Smooth non-passive wheel zoom centered on cursor
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      pausedByUserCamUntilRef.current = performance.now() + 4500;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      onChangeCamera((prev) => {
        const nextScale = Math.min(3.2, Math.max(0.42, prev.scale * factor));
        return { ...prev, scale: nextScale };
      });
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [onChangeCamera]);

  const worldExtent = layout.outerRadius + 40;

  const updatePointerWorld = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      // Map screen pixel -> SVG viewBox -> world coordinates accounting for camera transform
      const vbSize = worldExtent * 2;
      const fitScale = Math.min(rect.width / vbSize, rect.height / vbSize);
      const cxScreen = rect.left + rect.width * 0.5;
      const cyScreen = rect.top + rect.height * 0.5;
      const svgX = (clientX - cxScreen) / fitScale;
      const svgY = (clientY - cyScreen) / fitScale;
      pointerWorldRef.current = {
        x: svgX / camera.scale - camera.x,
        y: svgY / camera.scale - camera.y,
      };
    },
    [camera.scale, camera.x, camera.y, worldExtent]
  );

  const handleFollowCamera = useCallback(
    (worldX: number, worldY: number, minScale?: number) => {
      onChangeCamera((prev) => {
        const nextScale = minScale ? Math.max(prev.scale, minScale) : prev.scale;
        const targetX = -worldX;
        const targetY = -worldY;
        const nx = prev.x + (targetX - prev.x) * 0.065;
        const ny = prev.y + (targetY - prev.y) * 0.065;
        if (
          Math.abs(nx - prev.x) < 0.08 &&
          Math.abs(ny - prev.y) < 0.08 &&
          nextScale === prev.scale
        ) {
          return prev;
        }
        return { x: nx, y: ny, scale: nextScale };
      });
    },
    [onChangeCamera]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest('[data-atlas-interactive="true"]')) return;
      dragRef.current = {
        active: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        origX: camera.x,
        origY: camera.y,
      };
    },
    [camera.x, camera.y]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      updatePointerWorld(e.clientX, e.clientY);
      if (!dragRef.current.active) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 4) {
        dragRef.current.moved = true;
        pausedByUserCamUntilRef.current = performance.now() + 4500;
      }
      onChangeCamera((prev) => ({
        ...prev,
        x: dragRef.current.origX + dx / prev.scale,
        y: dragRef.current.origY + dy / prev.scale,
      }));
    },
    [onChangeCamera, updatePointerWorld]
  );

  const handlePointerUp = useCallback(() => {
    if (dragRef.current.active && !dragRef.current.moved) {
      onClearSelection();
    }
    dragRef.current.active = false;
  }, [onClearSelection]);

  const hoveredPositioned = hoveredId ? layout.byId.get(hoveredId) : null;

  const viewBox = `${-worldExtent} ${-worldExtent} ${worldExtent * 2} ${worldExtent * 2}`;

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        dragRef.current.active = false;
        pointerWorldRef.current = null;
      }}
      className="relative h-full w-full cursor-grab overflow-hidden bg-[#FDFBF7] select-none active:cursor-grabbing dark:bg-[#080C18]"
    >
      {/* Full-Bleed Radial Atlas SVG */}
      <div dir="ltr" className="h-full w-full">
        <svg
          ref={svgRef}
          viewBox={viewBox}
          preserveAspectRatio="xMidYMid meet"
          className="h-full w-full"
          role="img"
          aria-label="خريطة المهارات الوطنية التفاعلية — QED"
        >
          <defs>
            {/* 3D Ceramic / Planetary Orb Gradients per Domain */}
            {layout.sectors.map((sec) => (
              <radialGradient
                key={`grad-${sec.domain}`}
                id={`orb-grad-${sec.domain}`}
                cx="34%"
                cy="30%"
                r="68%"
              >
                <stop offset="0%" stopColor={sec.palette.orbHighlight} />
                <stop offset="46%" stopColor={sec.palette.orbMid} />
                <stop offset="100%" stopColor={sec.palette.orbDeep} />
              </radialGradient>
            ))}

            {/* 3D Semantic Mastery Gradients */}
            <radialGradient id="orb-grad-mastered" cx="34%" cy="30%" r="68%">
              <stop offset="0%" stopColor="#9AF5C4" />
              <stop offset="48%" stopColor="#147A4B" />
              <stop offset="100%" stopColor="#083B23" />
            </radialGradient>
            <radialGradient id="orb-grad-partial" cx="34%" cy="30%" r="68%">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="48%" stopColor="#C27803" />
              <stop offset="100%" stopColor="#5C3402" />
            </radialGradient>
            <radialGradient id="orb-grad-gap" cx="34%" cy="30%" r="68%">
              <stop offset="0%" stopColor="#FCA5A5" />
              <stop offset="48%" stopColor="#C81E1E" />
              <stop offset="100%" stopColor="#5E0B0B" />
            </radialGradient>
            <radialGradient id="orb-grad-neutral" cx="34%" cy="30%" r="68%">
              <stop offset="0%" stopColor="#D6D3CE" />
              <stop offset="52%" stopColor="#7C7785" />
              <stop offset="100%" stopColor="#3B3842" />
            </radialGradient>

            {/* Center QED Medallion Subtle Radial Glow */}
            <radialGradient id="center-medallion-grad" cx="50%" cy="45%" r="55%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#F7F4EC" />
            </radialGradient>

            {/* Arrowheads for highlighted prerequisite & unlock pathways */}
            <marker
              id="atlas-arrow-up"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#6C22A6" />
            </marker>
            <marker
              id="atlas-arrow-down"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#7C3AED" />
            </marker>
            {/* Exercise-Trace Mode Arrowheads (Red gap / Ochre prereq / Blue step flow) */}
            <marker
              id="trace-arrow-red"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#B83B28" />
            </marker>
            <marker
              id="trace-arrow-ochre"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#B57614" />
            </marker>
            <marker
              id="trace-arrow-blue"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#1D4E89" />
            </marker>
          </defs>

          {/* World Transform Group (Pan + Zoom) */}
          <g
            transform={`scale(${camera.scale}) translate(${camera.x} ${camera.y})`}
            style={{
              transition: dragRef.current.active
                ? 'none'
                : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* 1. Soft Pastel Domain Sectors (Wedges) */}
            {layout.sectors.map((sec) => {
              const wedgePath = buildWedgePath(
                layout.innerRadius,
                layout.outerRadius,
                sec.startAngle,
                sec.endAngle
              );
              // Place clean domain label along the sector's mid-radius
              const labelR = layout.innerRadius + (layout.outerRadius - layout.innerRadius) * 0.54;
              const lx = Math.cos(sec.midAngle) * labelR;
              const ly = Math.sin(sec.midAngle) * labelR;

              return (
                <g key={`sec-${sec.domain}`}>
                  <path
                    d={wedgePath}
                    className="fill-[var(--wedge-l)] dark:fill-[var(--wedge-d)]"
                    style={
                      {
                        '--wedge-l': sec.palette.wedgeLight,
                        '--wedge-d': sec.palette.wedgeDark,
                      } as React.CSSProperties
                    }
                  />
                  {/* Sector radial boundary lines */}
                  <line
                    x1={Math.cos(sec.startAngle) * layout.innerRadius}
                    y1={Math.sin(sec.startAngle) * layout.innerRadius}
                    x2={Math.cos(sec.startAngle) * layout.outerRadius}
                    y2={Math.sin(sec.startAngle) * layout.outerRadius}
                    stroke="currentColor"
                    className="text-[#17161B]/8 dark:text-white/10"
                    strokeWidth="1"
                  />
                  <line
                    x1={Math.cos(sec.endAngle) * layout.innerRadius}
                    y1={Math.sin(sec.endAngle) * layout.innerRadius}
                    x2={Math.cos(sec.endAngle) * layout.outerRadius}
                    y2={Math.sin(sec.endAngle) * layout.outerRadius}
                    stroke="currentColor"
                    className="text-[#17161B]/8 dark:text-white/10"
                    strokeWidth="1"
                  />
                  {/* Subtle Domain Sector Label */}
                  <text
                    x={lx}
                    y={ly}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="14.5"
                    fontWeight="700"
                    className="pointer-events-none fill-[#17161B]/72 dark:fill-white/75"
                  >
                    {sec.labelAr}
                  </text>
                </g>
              );
            })}

            {/* 2. Concentric Grade Rings + 12-O'Clock Archival Grade Axis Labels */}
            {layout.rings.map((ring, idx) => (
              <g key={`ring-${ring.grade}`}>
                <circle
                  cx={0}
                  cy={0}
                  r={ring.radius}
                  fill="none"
                  stroke="currentColor"
                  className={
                    ring.grade === '1AM' || ring.grade === '1AS'
                      ? 'text-[#17161B]/16 dark:text-white/18'
                      : 'text-[#17161B]/8 dark:text-white/8'
                  }
                  strokeWidth={ring.grade === '1AM' || ring.grade === '1AS' ? 1.2 : 0.8}
                  strokeDasharray={idx % 2 === 1 ? '3 5' : undefined}
                />
                {/* Crisp Grade Marker centered in the 12-o'clock vertical spine corridor */}
                <g transform={`translate(0 ${-ring.radius})`}>
                  <rect
                    x="-17"
                    y="-8.5"
                    width="34"
                    height="17"
                    rx="3"
                    className="fill-[#FDFBF7]/95 stroke-[#E2DDD2] dark:fill-[#0E1426]/95 dark:stroke-[#242C40]"
                    strokeWidth="0.9"
                  />
                  <text
                    x="0"
                    y="0.5"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="9.5"
                    fontWeight="700"
                    className="font-mono-math fill-[#64606E] dark:fill-[#94A3B8]"
                  >
                    {ring.grade}
                  </text>
                </g>
              </g>
            ))}

            {/* 3. Progressive Prerequisite Bezier Curves (Overview / Exploration / Learning Pathway) */}
            <g>
              {precomputedEdges.map((edge) => {
                const bothVisible =
                  visibleNodeIds.has(edge.s) && visibleNodeIds.has(edge.t);
                if (!bothVisible) return null;

                // Mode C: Learning Pathway — emphasize ONLY the ordered prerequisite sequence
                const isPathwayEdge =
                  isPathwayMode &&
                  Boolean(pathwayOrder?.has(edge.s)) &&
                  Boolean(pathwayOrder?.has(edge.t));

                // Mode B: Exploration — distinguish direct 1-hop vs deeper transitive chains
                const isDirectUp = activeFocusId != null && edge.t === activeFocusId;
                const isDirectDown =
                  !isPathwayMode && activeFocusId != null && edge.s === activeFocusId;
                const isDeepUp =
                  !isDirectUp &&
                  activeFocusId != null &&
                  (edge.t === activeFocusId || ancestorIds.has(edge.t)) &&
                  (edge.s === activeFocusId || ancestorIds.has(edge.s));
                const isDeepDown =
                  !isPathwayMode &&
                  !isDirectDown &&
                  activeFocusId != null &&
                  (edge.s === activeFocusId || descendantIds.has(edge.s)) &&
                  (edge.t === activeFocusId || descendantIds.has(edge.t));
                const isHighlightedChain =
                  highlightedNodeIds.size > 0 &&
                  highlightedNodeIds.has(edge.s) &&
                  highlightedNodeIds.has(edge.t);

                const isPrimaryActive =
                  isPathwayEdge || isDirectUp || isDirectDown || isHighlightedChain;
                const isSecondaryActive = !isPathwayMode && (isDeepUp || isDeepDown);

                // In Overview mode with no focus, keep ambient web whisper-quiet so clusters breathe
                const baseOpacity =
                  halmosExploring && !hasFocus
                    ? 0.03
                    : viewMode === 'overview' && !hasFocus
                      ? 0.085
                      : hasFocus
                        ? 0.04
                        : 0.14;

                let strokeColor: string | undefined;
                if (isPathwayEdge || isDirectUp || isDeepUp) strokeColor = '#6C22A6';
                else if (isDirectDown || isDeepDown) strokeColor = '#7C3AED';
                else if (isHighlightedChain) strokeColor = '#B96B1E';

                const strokeWidth = isPathwayEdge
                  ? 2.4
                  : isDirectUp || isDirectDown
                    ? 2.2
                    : isHighlightedChain
                      ? 2.0
                      : isSecondaryActive
                        ? 1.25
                        : 0.75;

                const strokeOpacity = isPrimaryActive
                  ? 0.94
                  : isSecondaryActive
                    ? 0.36
                    : baseOpacity;

                // Dashed stroke for downstream unlock relationships so direction/type is unmistakable
                const strokeDasharray =
                  isDirectDown || isDeepDown ? '5 3' : undefined;

                return (
                  <path
                    key={edge.key}
                    d={edge.d}
                    fill="none"
                    stroke={strokeColor ?? 'currentColor'}
                    className={strokeColor ? undefined : 'text-[#2D2A33] dark:text-[#A3B1CC]'}
                    strokeWidth={strokeWidth}
                    strokeOpacity={strokeOpacity}
                    strokeDasharray={strokeDasharray}
                    markerEnd={
                      isPathwayEdge || isDirectUp
                        ? 'url(#atlas-arrow-up)'
                        : isDirectDown
                          ? 'url(#atlas-arrow-down)'
                          : undefined
                    }
                  />
                );
              })}
            </g>

            {/* 4. 3D Planetary Glass-Bead Skill Nodes (284 Skills) */}
            <g>
              {layout.nodes.map((p) => {
                const { node, x, y, radius, degree } = p;
                const isVisible = visibleNodeIds.has(node.id);
                if (!isVisible) return null;

                const isSelected = selectedId === node.id;
                const isHovered = hoveredId === node.id;
                const isAncestor = ancestorIds.has(node.id);
                const isDescendant = descendantIds.has(node.id);
                const isDirectUpNode = directPrereqIds.has(node.id);
                const isDirectDownNode = directUnlockIds.has(node.id);
                const pathwayStepNum = pathwayOrder?.get(node.id);
                const isInPathway = isPathwayMode && pathwayStepNum != null;
                const isHighlighted = highlightedNodeIds.has(node.id);
                const isRootGap = showMasteryOverlay && rootGapIds.has(node.id);
                const isReadyNext = showMasteryOverlay && readyNextIds.has(node.id);

                const isTraceLit = isTraceMode && Boolean(exerciseTrace?.litSkillIds.has(node.id));
                const isTracePrereq =
                  isTraceMode && Boolean(exerciseTrace?.prereqSkillIds.has(node.id));
                const traceBadges = isTraceMode
                  ? exerciseTrace?.stepBadgesBySkill.get(node.id) ?? []
                  : [];
                const decEv = decortiqueurEvidenceBySkill?.get(node.id);
                const hasDecCoverage = Boolean(decortiqueurCoveredIds?.has(node.id));
                const isStamped = Boolean(stampedSkillIds?.has(node.id));

                const isRelated = isTraceMode
                  ? isTraceLit || isHovered
                  : isPathwayMode
                    ? isInPathway || isSelected || isHovered
                    : !hasFocus ||
                      isSelected ||
                      isHovered ||
                      isAncestor ||
                      isDescendant ||
                      isHighlighted;

                // Determine node fill
                let orbGrad = `url(#orb-grad-${node.d})`;
                if (classScoreBySkill && classScoreBySkill.has(node.id)) {
                  const cs = classScoreBySkill.get(node.id)!;
                  orbGrad =
                    cs >= 0.7
                      ? 'url(#orb-grad-mastered)'
                      : cs >= 0.45
                        ? 'url(#orb-grad-partial)'
                        : 'url(#orb-grad-gap)';
                } else if (showMasteryOverlay) {
                  const sc = effectiveMastery.get(node.id);
                  if (sc == null) orbGrad = 'url(#orb-grad-neutral)';
                  else if (sc >= 0.7) orbGrad = 'url(#orb-grad-mastered)';
                  else if (sc >= 0.45) orbGrad = 'url(#orb-grad-partial)';
                  else orbGrad = 'url(#orb-grad-gap)';
                }

                const showOrbitalRing =
                  degree >= 5 || isSelected || isHovered || isRootGap || isReadyNext;
                const visualR =
                  isSelected || isHovered
                    ? radius * 1.24
                    : isDirectUpNode || isDirectDownNode || isInPathway
                      ? radius * 1.12
                      : radius;

                const nodeOpacity = isRelated
                  ? !isTraceMode &&
                    !isPathwayMode &&
                    hasFocus &&
                    !isSelected &&
                    !isHovered &&
                    !isDirectUpNode &&
                    !isDirectDownNode &&
                    !isHighlighted
                    ? 0.62
                    : 1
                  : isTraceMode
                    ? 0.1
                    : 0.16;

                return (
                  <g
                    key={node.id}
                    data-atlas-interactive="true"
                    transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
                    opacity={nodeOpacity}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectNode(node.id);
                    }}
                    onMouseEnter={() => onHoverNode(node.id)}
                    onMouseLeave={() => onHoverNode(null)}
                    className="cursor-pointer"
                  >
                    {/* Crisp engraved cartographic base rim (no muddy artificial blur) */}
                    <circle
                      cx={0.9}
                      cy={1.4}
                      r={visualR * 0.96}
                      fill="#17161B"
                      opacity="0.14"
                    />

                    {/* Back half of tilted orbital ring on milestone hubs */}
                    {showOrbitalRing && (
                      <ellipse
                        cx="0"
                        cy="0"
                        rx={visualR * 1.54}
                        ry={visualR * 0.46}
                        transform="rotate(-22)"
                        fill="none"
                        stroke={
                          isRootGap
                            ? '#DC2626'
                            : isReadyNext || isSelected
                              ? '#6C22A6'
                              : 'rgba(23,22,27,0.34)'
                        }
                        strokeWidth={isSelected || isRootGap ? 1.8 : 1.1}
                      />
                    )}

                    {/* Outer selection / immediate-relationship semantic ring */}
                    {(isSelected || isHovered || isDirectUpNode || isDirectDownNode || isInPathway) && (
                      <circle
                        cx="0"
                        cy="0"
                        r={visualR + 4}
                        fill="none"
                        stroke={
                          isSelected || isDirectUpNode || isInPathway
                            ? '#6C22A6'
                            : isDirectDownNode
                              ? '#7C3AED'
                              : '#17161B'
                        }
                        strokeWidth={isSelected ? 2.2 : 1.5}
                        strokeDasharray={isDirectDownNode ? '3 2' : undefined}
                        strokeOpacity="0.9"
                      />
                    )}

                    {/* Main Node Sphere */}
                    <circle
                      cx="0"
                      cy="0"
                      r={visualR}
                      fill={orbGrad}
                      stroke="rgba(255,255,255,0.42)"
                      strokeWidth="0.7"
                    />

                    {/* Micro mathematical glyph inside orb */}
                    <OrbMicroGlyph domain={node.d} r={visualR} />

                    {/* Top-left crisp highlight */}
                    <ellipse
                      cx={-visualR * 0.34}
                      cy={-visualR * 0.36}
                      rx={visualR * 0.22}
                      ry={visualR * 0.13}
                      transform="rotate(-32)"
                      fill="#FFFFFF"
                      opacity="0.58"
                    />

                    {/* Decortiqueur Live Coverage & Evidence Halo */}
                    {!isTraceMode && (decEv || hasDecCoverage) && (
                      <circle
                        cx="0"
                        cy="0"
                        r={visualR + 5.2}
                        fill="none"
                        stroke={
                          decEv && (decEv.gap > 0 || decEv.failed > 0)
                            ? '#B83B28'
                            : decEv && decEv.assisted > 0 && decEv.mastered === 0
                              ? '#B57614'
                              : decEv && decEv.mastered > 0
                                ? '#1E6B45'
                                : '#1D4E89'
                        }
                        strokeWidth={decEv ? 2.2 : 1.15}
                        strokeDasharray={
                          decEv && decEv.assisted > 0 && decEv.mastered === 0 ? '3.5 2.5' : undefined
                        }
                        strokeOpacity={decEv ? 0.92 : 0.42}
                      />
                    )}

                    {/* Exercise-Trace Mode Highlight Ring */}
                    {isTraceLit && (
                      <circle
                        cx="0"
                        cy="0"
                        r={visualR + 6.5}
                        fill="none"
                        stroke={
                          traceBadges.some((b) => b.status === 'failed')
                            ? '#B83B28'
                            : traceBadges.some((b) => b.status === 'mastered')
                              ? '#1E6B45'
                              : isTracePrereq && traceBadges.length === 0
                                ? '#B57614'
                                : '#1D4E89'
                        }
                        strokeWidth={isTracePrereq && traceBadges.length === 0 ? 2.1 : 2.6}
                        strokeDasharray={
                          isTracePrereq && traceBadges.length === 0 ? '4 3' : undefined
                        }
                      />
                    )}

                    {/* Halmos QED Completion Stamp ∎ */}
                    {isStamped && (
                      <g transform={`translate(${(-visualR - 4).toFixed(1)} ${(-visualR - 4).toFixed(1)})`}>
                        <rect
                          x="-6"
                          y="-6"
                          width="12"
                          height="12"
                          rx="2"
                          fill="#7C3AED"
                          stroke="#FFFFFF"
                          strokeWidth="1.1"
                        />
                        <rect x="-2.4" y="-2.4" width="4.8" height="4.8" fill="#FFFFFF" />
                      </g>
                    )}

                    {/* Exercise-Trace Step-Number Badges (01, 02...) */}
                    {traceBadges.map((tb, bIdx) => {
                      const bx = visualR + 9 + bIdx * 17;
                      const by = -visualR - 7;
                      const bgCol =
                        tb.status === 'failed'
                          ? '#B83B28'
                          : tb.status === 'mastered'
                            ? '#1E6B45'
                            : tb.status === 'assisted'
                              ? '#B57614'
                              : '#1D4E89';
                      return (
                        <g key={tb.stepId} transform={`translate(${bx.toFixed(1)} ${by.toFixed(1)})`}>
                          <rect
                            x="-8"
                            y="-8"
                            width="16"
                            height="16"
                            rx="3"
                            fill={bgCol}
                            stroke="#231F1B"
                            strokeWidth="1.2"
                          />
                          <text
                            x="0"
                            y="0.5"
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize="8.5"
                            fontWeight="800"
                            fill="#FCF9F0"
                            className="font-mono-math"
                          >
                            {tb.num}
                          </text>
                        </g>
                      );
                    })}

                    {/* Ordered Learning Pathway Step Index Badge */}
                    {isInPathway && pathwayStepNum != null && (
                      <g transform={`translate(${(visualR + 5).toFixed(1)} ${(-visualR - 4).toFixed(1)})`}>
                        <rect
                          x="-8.5"
                          y="-8.5"
                          width="17"
                          height="17"
                          rx="3"
                          fill={isSelected ? '#6C22A6' : '#17161B'}
                          stroke="#FFFFFF"
                          strokeWidth="1.2"
                        />
                        <text
                          x="0"
                          y="0.5"
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize="9"
                          fontWeight="700"
                          fill="#FFFFFF"
                          className="font-mono-math"
                        >
                          {pathwayStepNum}
                        </text>
                      </g>
                    )}

                    {/* Smart Progressive Label Visibility (Fixed: node.name instead of node.t!) */}
                    {(showLabels ||
                      camera.scale >= 1.75 ||
                      isSelected ||
                      isInPathway ||
                      isTraceLit ||
                      (viewMode === 'explore' && (isDirectUpNode || isDirectDownNode))) && (
                      <text
                        x="0"
                        y={visualR + 12}
                        textAnchor="middle"
                        fontSize={isSelected || isTraceLit ? '9.5' : '8.5'}
                        fontWeight={isSelected || isInPathway || isTraceLit ? '700' : '600'}
                        className="pointer-events-none fill-[#17161B] dark:fill-[#F3F4F6]"
                      >
                        {node.name.length > 24 ? `${node.name.slice(0, 23)}…` : node.name}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>

            {/* 4.5 Exercise-Trace Curved Arcs Layer */}
            {exerciseTrace && (
              <g className="pointer-events-none">
                {exerciseTrace.arcs.map((arc, idx) => {
                  const src = layout.byId.get(arc.fromSkillId);
                  const dst = layout.byId.get(arc.toSkillId);
                  if (!src || !dst) return null;
                  const dStr = buildOrganicArcPath(src, dst);
                  const col = arc.isGap
                    ? '#B83B28'
                    : arc.kind === 'prereq'
                      ? '#B57614'
                      : '#1D4E89';
                  const marker = arc.isGap
                    ? 'url(#trace-arrow-red)'
                    : arc.kind === 'prereq'
                      ? 'url(#trace-arrow-ochre)'
                      : 'url(#trace-arrow-blue)';
                  return (
                    <g key={`trace-arc-${idx}`}>
                      <path
                        d={dStr}
                        fill="none"
                        stroke="#FDFBF7"
                        strokeWidth={6.5}
                        strokeOpacity={0.85}
                        strokeLinecap="round"
                      />
                      <path
                        d={dStr}
                        fill="none"
                        stroke={col}
                        strokeWidth={3.2}
                        strokeLinecap="round"
                        strokeDasharray={arc.kind === 'prereq' ? '7 4' : undefined}
                        markerEnd={marker}
                      />
                    </g>
                  );
                })}
              </g>
            )}

            {/* 5. Sleek Non-Obstructive Centerpiece QED Medallion */}
            <g
              data-atlas-interactive="true"
              onClick={(e) => {
                e.stopPropagation();
                onClearSelection();
              }}
              className="cursor-pointer"
            >
              <circle
                cx="0"
                cy="0"
                r={layout.innerRadius - 11}
                className="fill-[#FFFFFF] stroke-[#D5CFC2] dark:fill-[#111624] dark:stroke-[#2A3348]"
                strokeWidth="1.4"
              />
              {/* QED + Halmos Square */}
              <g transform="translate(0 -10)">
                <text
                  x="-7"
                  y="0"
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="17"
                  fontWeight="700"
                  letterSpacing="2"
                  className="font-mono-math fill-[#17161B] dark:fill-[#F3F4F6]"
                >
                  QED
                </text>
                <rect x="18" y="-4.5" width="8.5" height="8.5" fill="#6C22A6" />
              </g>
              <text
                x="0"
                y="9"
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="600"
                className="fill-[#64606E] dark:fill-[#94A3B8]"
              >
                وهو المطلوب إثباته
              </text>
              <text
                x="0"
                y="23"
                textAnchor="middle"
                fontSize="8.8"
                fontWeight="600"
                className="font-mono-math fill-[#64606E]/85 dark:fill-[#94A3B8]/85"
              >
                1AP — 3AS
              </text>
            </g>

            {/* 6. Living 60fps Interactive Wooden QED Rubber-Stamp Halmos Companion */}
            <HalmosSvgLayer
              layout={layout}
              cameraScale={camera.scale}
              selectedId={selectedId ?? exerciseTrace?.focusSkillId ?? null}
              hoveredId={hoveredId}
              visibleNodeIds={visibleNodeIds}
              exploring={halmosExploring}
              speedMode={halmosSpeedMode}
              camFollow={halmosCamFollow}
              resetNonce={halmosResetNonce}
              pausedByUserCamUntilRef={pausedByUserCamUntilRef}
              pointerWorldRef={pointerWorldRef}
              stampTrigger={halmosStampTrigger}
              stampedSkillIds={stampedSkillIds ?? emptyStampSetRef.current}
              effectiveMastery={effectiveMastery}
              showMasteryOverlay={showMasteryOverlay}
              onFollowCamera={handleFollowCamera}
              onStatusChange={(st) => onHalmosStatusChange?.(st)}
              onClickHalmos={(curSkillId) => onMascotClick?.(curSkillId)}
            />
          </g>
        </svg>
      </div>

      {/* Floating Opaque Editorial Hover Plate (Top-Left, zero glassmorphism) */}
      {hoveredPositioned && (
        <div className="pointer-events-none fixed top-4 left-4 z-30 max-w-xs rounded-md border border-[#D5CFC2] bg-[#FFFFFF] px-3.5 py-2.5 dark:border-[#2A3348] dark:bg-[#111624]">
          <div className="flex items-center gap-2 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
            <span className="font-mono-math font-bold text-[#6C22A6] dark:text-[#C084FC]">
              {hoveredPositioned.node.id}
            </span>
            <span>·</span>
            <span>{GRADE_LABELS_AR[hoveredPositioned.node.g] ?? hoveredPositioned.node.g}</span>
          </div>
          <div className="mt-1 text-xs font-bold text-[#17161B] dark:text-[#F3F4F6]">
            {hoveredPositioned.node.name}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-[10.5px] text-[#64606E] dark:text-[#94A3B8]">
            <span>{DOMAIN_META[hoveredPositioned.node.d].labelAr}</span>
            <span>·</span>
            <span>متطلبات: {PREREQS_MAP.get(hoveredPositioned.node.id)?.length ?? 0}</span>
            <span>·</span>
            <span>تفتح: {UNLOCKS_MAP.get(hoveredPositioned.node.id)?.length ?? 0}</span>
          </div>
        </div>
      )}
    </div>
  );
};
