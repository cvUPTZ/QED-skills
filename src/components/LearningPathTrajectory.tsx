import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  DOMAIN_META,
  GRADE_INDEX,
  GRADE_LABELS_AR,
  NODE_BY_ID,
  PREREQS_MAP,
  SkillNode,
  getNodeSteps,
} from '../lib/curriculum';
import { MathText } from './MathText';
import { BktQuizCard } from './BktQuizCard';

export interface StratifiedPathDag {
  ids: string[];
  all: Set<string>;
  edges: Array<{ s: string; t: string }>;
  nextId: string;
  masteredCount: number;
  remMins: number;
  totalMins: number;
}

export function estimateSkillMinutes(node: SkillNode): number {
  const steps = getNodeSteps(node);
  if (steps.length > 0) {
    return steps.reduce((acc, s) => acc + (s.minutes || 10), 0);
  }
  return node.t === 'composite' ? 45 : 30;
}

export function computeStratifiedPathDag(
  targetId: string,
  mastery: Record<string, number>
): StratifiedPathDag {
  const all = new Set<string>();
  const stk: string[] = [targetId];
  while (stk.length > 0) {
    const id = stk.pop()!;
    if (all.has(id) || !NODE_BY_ID.has(id)) continue;
    all.add(id);
    for (const e of PREREQS_MAP.get(id) ?? []) {
      if ((e.w === 'n' || !e.w) && NODE_BY_ID.has(e.s)) {
        stk.push(e.s);
      }
    }
  }

  const ids = [...all].sort((a, b) => {
    const na = NODE_BY_ID.get(a)!;
    const nb = NODE_BY_ID.get(b)!;
    const ga = GRADE_INDEX[na.g] ?? 0;
    const gb = GRADE_INDEX[nb.g] ?? 0;
    if (ga !== gb) return ga - gb;
    if (na.u !== nb.u) return na.u - nb.u;
    return na.n - nb.n;
  });

  // Identify exact #1 recommended next station: earliest unmastered skill whose prereqs are >= 0.70
  let nextId: string | null = null;
  for (const id of ids) {
    if ((mastery[id] ?? 0) >= 0.7) continue;
    const reqs = (PREREQS_MAP.get(id) ?? []).filter(
      (e) => (e.w === 'n' || !e.w) && all.has(e.s)
    );
    if (reqs.every((e) => (mastery[e.s] ?? 0) >= 0.7)) {
      nextId = id;
      break;
    }
  }
  if (!nextId) {
    nextId = ids.find((id) => (mastery[id] ?? 0) < 0.7) ?? targetId;
  }

  const masteredCount = ids.filter((id) => (mastery[id] ?? 0) >= 0.7).length;
  const remMins = ids
    .filter((id) => (mastery[id] ?? 0) < 0.7 || id === targetId)
    .reduce((acc, id) => acc + estimateSkillMinutes(NODE_BY_ID.get(id)!), 0);
  const totalMins = ids.reduce(
    (acc, id) => acc + estimateSkillMinutes(NODE_BY_ID.get(id)!),
    0
  );

  const edges: Array<{ s: string; t: string }> = [];
  for (const t of ids) {
    for (const e of PREREQS_MAP.get(t) ?? []) {
      if (all.has(e.s) && (e.w === 'n' || !e.w)) {
        edges.push({ s: e.s, t });
      }
    }
  }

  return { ids, all, edges, nextId, masteredCount, remMins, totalMins };
}

const MasteryRingGauge: React.FC<{ value: number }> = ({ value }) => {
  const pct = Math.round(Math.max(0, Math.min(1, value || 0)) * 100);
  const r = 8.5;
  const c = 2 * Math.PI * r;
  const off = c * (1 - pct / 100);
  const col = pct >= 70 ? '#2D6A4F' : pct < 35 ? '#B42318' : '#A16207';
  return (
    <span className="font-mono-math inline-flex items-center gap-1.5 text-[11px] font-bold">
      <svg width={22} height={22} viewBox="0 0 22 22" className="shrink-0">
        <circle
          cx={11}
          cy={11}
          r={r}
          fill="none"
          stroke="rgba(128,128,140,0.22)"
          strokeWidth={2.4}
        />
        <circle
          cx={11}
          cy={11}
          r={r}
          fill="none"
          stroke={col}
          strokeWidth={2.4}
          strokeDasharray={c.toFixed(1)}
          strokeDashoffset={off.toFixed(1)}
          transform="rotate(-90 11 11)"
          strokeLinecap="round"
        />
      </svg>
      <span style={{ color: col }}>{pct}%</span>
    </span>
  );
};

interface ComputedEdgePath {
  key: string;
  d: string;
  stroke: string;
  width: number;
  dashed: boolean;
  opacity: number;
}

interface LearningPathTrajectoryProps {
  targetSkillId: string;
  studentMastery: Record<string, number>;
  studentName: string;
  onUpdateMasterySkill: (skillId: string, value: number) => void;
  onBatchUpdateMastery: (updates: Record<string, number>) => void;
  onOpenSkillOnMap?: (skillId: string) => void;
}

export const LearningPathTrajectory: React.FC<LearningPathTrajectoryProps> = ({
  targetSkillId,
  studentMastery,
  studentName,
  onUpdateMasterySkill,
  onBatchUpdateMastery,
  onOpenSkillOnMap,
}) => {
  const [hideMastered, setHideMastered] = useState<boolean>(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showDiag, setShowDiag] = useState<boolean>(false);
  const [edgePaths, setEdgePaths] = useState<ComputedEdgePath[]>([]);
  const [svgSize, setSvgSize] = useState<{ w: number; h: number }>({ w: 800, h: 400 });

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<Map<string, HTMLElement>>(new Map());

  const dag = useMemo(
    () => computeStratifiedPathDag(targetSkillId, studentMastery),
    [targetSkillId, studentMastery]
  );

  const activeSelectedId =
    selectedId && dag.all.has(selectedId) ? selectedId : dag.nextId;

  useEffect(() => {
    setSelectedId(null);
    setShowDiag(false);
  }, [targetSkillId]);

  const visibleIds = useMemo(
    () =>
      hideMastered
        ? dag.ids.filter((id) => id === targetSkillId || (studentMastery[id] ?? 0) < 0.7)
        : dag.ids,
    [dag.ids, hideMastered, targetSkillId, studentMastery]
  );

  const lanes = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const id of visibleIds) {
      const n = NODE_BY_ID.get(id);
      if (!n) continue;
      const list = map.get(n.g) ?? [];
      list.push(id);
      map.set(n.g, list);
    }
    return [...map.entries()];
  }, [visibleIds]);

  const recomputeEdges = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const wr = wrap.getBoundingClientRect();
    const paths: ComputedEdgePath[] = [];

    for (const { s, t } of dag.edges) {
      const elS = nodeRefs.current.get(s);
      const elT = nodeRefs.current.get(t);
      if (!elS || !elT) continue;
      const rs = elS.getBoundingClientRect();
      const rt = elT.getBoundingClientRect();

      const sameCol = Math.abs(rs.left - rt.left) < 40;
      let d: string;
      if (sameCol) {
        const x1 = rs.left - wr.left + rs.width / 2;
        const y1 = rs.bottom - wr.top;
        const x2 = rt.left - wr.left + rt.width / 2;
        const y2 = rt.top - wr.top;
        d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      } else {
        // RTL flow: earlier grade lane on right -> later grade lane on left
        const x1 = rs.left - wr.left;
        const y1 = rs.top - wr.top + rs.height / 2;
        const x2 = rt.right - wr.left;
        const y2 = rt.top - wr.top + rt.height / 2;
        const mx = (x1 + x2) / 2;
        d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${mx.toFixed(1)} ${y1.toFixed(1)}, ${mx.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      }

      const bothOk = (studentMastery[s] ?? 0) >= 0.7 && (studentMastery[t] ?? 0) >= 0.7;
      const isFrontier = (studentMastery[s] ?? 0) >= 0.7 && t === dag.nextId;
      const isGap = (studentMastery[s] ?? 0) < 0.35;
      const stroke = bothOk
        ? '#2D6A4F'
        : isFrontier
          ? '#25788C'
          : isGap
            ? '#B42318'
            : 'rgba(108,34,166,0.35)';

      paths.push({
        key: `${s}->${t}`,
        d,
        stroke,
        width: isFrontier ? 2.6 : bothOk ? 2 : 1.5,
        dashed: !(bothOk || isFrontier),
        opacity: bothOk || isFrontier ? 0.92 : 0.72,
      });
    }

    setSvgSize({ w: Math.max(wrap.scrollWidth, 300), h: Math.max(wrap.scrollHeight, 200) });
    setEdgePaths(paths);
  }, [dag.edges, dag.nextId, studentMastery]);

  useLayoutEffect(() => {
    const raf = requestAnimationFrame(recomputeEdges);
    const wrap = wrapRef.current;
    let ro: ResizeObserver | null = null;
    if (wrap && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => requestAnimationFrame(recomputeEdges));
      ro.observe(wrap);
    }
    window.addEventListener('resize', recomputeEdges);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', recomputeEdges);
    };
  }, [recomputeEdges, lanes, hideMastered]);

  const pctDone = dag.ids.length
    ? Math.round((dag.masteredCount / dag.ids.length) * 100)
    : 0;
  const selectedNode = NODE_BY_ID.get(activeSelectedId);
  const selVal = selectedNode ? Math.round((studentMastery[selectedNode.id] ?? 0) * 100) : 0;

  const applyPreset = (mode: 'zero' | 'mid') => {
    const updates: Record<string, number> = {};
    dag.ids.forEach((id, idx) => {
      if (mode === 'zero') updates[id] = 0.15;
      else updates[id] = idx < Math.floor(dag.ids.length * 0.65) ? 0.85 : 0.35;
    });
    onBatchUpdateMastery(updates);
  };

  return (
    <div className="overflow-hidden rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] dark:border-[#242C40] dark:bg-[#111624]">
      {/* Trajectory Control & KPI Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DDD2] bg-[#FAF8F3] px-4 py-3 dark:border-[#242C40] dark:bg-[#0D1322]">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded border border-[#E2DDD2] bg-[#FFFFFF] px-2.5 py-1 font-semibold text-[#17161B] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]">
            التلميذ: {studentName}
          </span>
          <span className="font-mono-math rounded border border-[#E2DDD2] bg-[#FFFFFF] px-2.5 py-1 font-bold text-[#2D6A4F] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#6EE7B7]">
            {dag.masteredCount} / {dag.ids.length} ({pctDone}%)
          </span>
          <span className="font-mono-math rounded border border-[#E2DDD2] bg-[#FFFFFF] px-2.5 py-1 font-semibold text-[#64606E] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#94A3B8]">
            الوقت المتبقي: ≈ {dag.remMins} د
          </span>
          <span className="font-mono-math rounded border border-[#E2DDD2] bg-[#FFFFFF] px-2.5 py-1 font-semibold text-[#64606E] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#94A3B8]">
            المستويات: {lanes.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHideMastered((v) => !v)}
            className={`rounded-md border px-2.5 py-1 text-[11.5px] font-bold transition-colors ${
              hideMastered
                ? 'border-[#25788C] bg-[#25788C] text-white dark:border-[#62C3D8] dark:bg-[#62C3D8] dark:text-[#0A0E1A]'
                : 'border-[#E2DDD2] bg-[#FFFFFF] text-[#17161B] hover:border-[#25788C] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]'
            }`}
          >
            {hideMastered ? 'إظهار المتقَنة' : 'إخفاء المتقَنة (المسار المختصر)'}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('zero')}
            className="rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-2.5 py-1 text-[11.5px] font-semibold text-[#64606E] hover:border-[#25788C] hover:text-[#17161B] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#94A3B8]"
            title="تصفير المسار لتلميذ مبتدئ"
          >
            تلميذ مبتدئ (0%)
          </button>
          <button
            type="button"
            onClick={() => applyPreset('mid')}
            className="rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-2.5 py-1 text-[11.5px] font-semibold text-[#64606E] hover:border-[#25788C] hover:text-[#17161B] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#94A3B8]"
            title="محاكاة تلميذ متقدّم جزئياً"
          >
            متقدّم (65%)
          </button>
        </div>
      </div>

      {/* Thin Mastery Progress Rail */}
      <div className="h-1 w-full bg-[#EFEAE0] dark:bg-[#1A2133]">
        <div
          className="h-full bg-[#2D6A4F] transition-[width] duration-300 dark:bg-[#6EE7B7]"
          style={{ width: `${pctDone}%` }}
        />
      </div>

      {/* Scrollable Stratified Grade-Lane DAG Canvas */}
      <div
        className="overflow-x-auto bg-[#FAF8F3] p-5 dark:bg-[#080C18]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(108,34,166,0.08) 1px, transparent 0)',
          backgroundSize: '22px 22px',
        }}
      >
        <div ref={wrapRef} className="relative min-w-max pb-4">
          {/* Curved SVG Connectors Layer */}
          <div dir="ltr" className="pointer-events-none absolute inset-0">
            <svg
              width={svgSize.w}
              height={svgSize.h}
              className="overflow-visible"
              aria-hidden="true"
            >
              {edgePaths.map((ep) => (
                <path
                  key={ep.key}
                  d={ep.d}
                  fill="none"
                  stroke={ep.stroke}
                  strokeWidth={ep.width}
                  strokeDasharray={ep.dashed ? '5 4' : undefined}
                  opacity={ep.opacity}
                />
              ))}
            </svg>
          </div>

          {/* Horizontal RTL Grade Lanes */}
          <div className="relative z-10 flex flex-row items-start gap-11">
            {lanes.map(([grade, ids]) => {
              const firstNode = NODE_BY_ID.get(ids[0]);
              const laneColor = firstNode
                ? DOMAIN_META[firstNode.d].colorLight
                : '#25788C';
              return (
                <section
                  key={grade}
                  className="flex min-w-[220px] max-w-[240px] flex-col gap-3.5"
                >
                  <header
                    style={{ borderBottomColor: laneColor }}
                    className="flex items-center justify-between border-b-2 px-2 py-1 text-xs font-bold text-[#17161B] dark:text-[#F3F4F6]"
                  >
                    <span className="truncate">{GRADE_LABELS_AR[grade] ?? grade}</span>
                    <span
                      dir="ltr"
                      style={{ color: laneColor }}
                      className="font-mono-math shrink-0 text-[11px]"
                    >
                      {grade} · {ids.length}
                    </span>
                  </header>

                  {ids.map((id) => {
                    const node = NODE_BY_ID.get(id)!;
                    const v = studentMastery[id] ?? 0;
                    const isOk = v >= 0.7;
                    const isNext = id === dag.nextId && !isOk;
                    const isGap = v < 0.35 && !isNext;
                    const isTgt = id === targetSkillId;
                    const isSelected = activeSelectedId === id;

                    const borderCls = isSelected
                      ? 'border-[#25788C] ring-2 ring-[#25788C]/20 dark:border-[#62C3D8]'
                      : isNext || isTgt
                        ? 'border-[#25788C] border-2 dark:border-[#62C3D8]'
                        : isOk
                          ? 'border-[#2D6A4F]/60 dark:border-[#6EE7B7]/60'
                          : isGap
                            ? 'border-[#B42318]/65 dark:border-[#F87171]/65'
                            : 'border-[#E2DDD2] dark:border-[#242C40]';

                    const bgCls = isOk
                      ? 'bg-[#2D6A4F]/[0.04] dark:bg-[#111624]'
                      : isNext
                        ? 'bg-[#25788C]/[0.05] dark:bg-[#14192C]'
                        : isGap
                          ? 'bg-[#B42318]/[0.04] dark:bg-[#111624]'
                          : 'bg-[#FFFFFF] dark:bg-[#111624]';

                    return (
                      <article
                        key={id}
                        ref={(el) => {
                          if (el) nodeRefs.current.set(id, el);
                          else nodeRefs.current.delete(id);
                        }}
                        onClick={() => {
                          setSelectedId(id);
                          setShowDiag(false);
                        }}
                        className={`cursor-pointer rounded-md border p-2.5 transition-colors hover:border-[#25788C] ${borderCls} ${bgCls}`}
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-1.5">
                          <span
                            dir="ltr"
                            className="font-mono-math text-[10.5px] font-bold text-[#64606E] dark:text-[#94A3B8]"
                          >
                            {id}
                          </span>
                          {isTgt ? (
                            <span className="rounded bg-[#25788C]/14 px-1.5 py-0.5 text-[10px] font-bold text-[#25788C] dark:text-[#62C3D8]">
                              ★ الهدف
                            </span>
                          ) : isOk ? (
                            <span className="rounded bg-[#2D6A4F]/14 px-1.5 py-0.5 text-[10px] font-bold text-[#2D6A4F] dark:text-[#6EE7B7]">
                              ✓ متقَنة
                            </span>
                          ) : isNext ? (
                            <span className="rounded bg-[#25788C] px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-[#62C3D8] dark:text-[#0A0E1A]">
                              ▶ ابدأ من هنا
                            </span>
                          ) : isGap ? (
                            <span className="rounded bg-[#B42318]/14 px-1.5 py-0.5 text-[10px] font-bold text-[#B42318] dark:text-[#F87171]">
                              ⚠ فجوة جذرية
                            </span>
                          ) : (
                            <span className="rounded bg-[#EFEAE0] px-1.5 py-0.5 text-[10px] font-bold text-[#64606E] dark:bg-[#1A2133] dark:text-[#94A3B8]">
                              محطة قادمة
                            </span>
                          )}
                        </div>

                        <div className="mb-2 text-xs font-bold leading-snug text-[#17161B] dark:text-[#F3F4F6]">
                          <MathText text={node.name} />
                        </div>

                        <div className="flex items-center justify-between gap-1.5 border-t border-[#EFEAE0] pt-1.5 text-[10.5px] text-[#64606E] dark:border-[#1E2436] dark:text-[#94A3B8]">
                          <MasteryRingGauge value={v} />
                          <span className="font-mono-math">≈ {estimateSkillMinutes(node)} د</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateMasterySkill(id, isOk ? 0.25 : 0.9);
                            }}
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                              isOk
                                ? 'border-[#2D6A4F] bg-[#2D6A4F] text-white'
                                : 'border-[#E2DDD2] bg-[#FAF8F3] text-[#17161B] hover:border-[#2D6A4F] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#E6E9F0]'
                            }`}
                          >
                            {isOk ? '✓' : 'إتقان'}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </section>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Selected Station Inspector + Live Mastery Slider + Embedded BKT Quiz */}
      {selectedNode && (
        <footer className="border-t border-[#E2DDD2] bg-[#FFFFFF] px-4 py-3.5 dark:border-[#242C40] dark:bg-[#111624]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-[260px] flex-1">
              <div className="flex items-center gap-2">
                <span
                  dir="ltr"
                  style={{ backgroundColor: DOMAIN_META[selectedNode.d].colorLight }}
                  className="font-mono-math rounded px-2 py-0.5 text-[11px] font-bold text-white"
                >
                  {selectedNode.id}
                </span>
                <strong className="text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">
                  <MathText text={selectedNode.name} />
                </strong>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#64606E] dark:text-[#94A3B8]">
                <MathText text={selectedNode.desc} />
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-2.5 py-1.5 text-xs font-semibold text-[#17161B] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#F3F4F6]">
                <span>الإتقان:</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={selVal}
                  onChange={(e) =>
                    onUpdateMasterySkill(selectedNode.id, Number(e.target.value) / 100)
                  }
                  className="w-24 accent-[#25788C]"
                />
                <strong dir="ltr" className="font-mono-math min-w-[34px] text-left">
                  {selVal}%
                </strong>
              </label>

              <button
                type="button"
                onClick={() => setShowDiag((v) => !v)}
                className="rounded-md bg-[#25788C] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#531882] dark:bg-[#62C3D8] dark:text-[#0A0E1A]"
              >
                {showDiag ? 'إخفاء اختبار BKT' : 'اختبر هذه المحطة (BKT)'}
              </button>

              {onOpenSkillOnMap && (
                <button
                  type="button"
                  onClick={() => onOpenSkillOnMap(selectedNode.id)}
                  className="rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 py-1.5 text-xs font-bold text-[#17161B] hover:border-[#25788C] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#F3F4F6]"
                >
                  عرض على الخريطة ↗
                </button>
              )}
            </div>
          </div>

          {showDiag && (
            <div className="mt-3">
              <BktQuizCard
                skillId={selectedNode.id}
                initialMastery={studentMastery[selectedNode.id]}
                autoStart
                onMasteryUpdate={(sid, nextPL) => onUpdateMasterySkill(sid, nextPL)}
              />
            </div>
          )}
        </footer>
      )}
    </div>
  );
};

/** Compact Personalized Path Summary Card for SkillUniverseView Skill Inspector */
export const PathSidebarSummaryCard: React.FC<{
  targetSkillId: string;
  studentMastery: Record<string, number>;
  onOpenLearningPath: (skillId: string) => void;
}> = ({ targetSkillId, studentMastery, onOpenLearningPath }) => {
  const dag = useMemo(
    () => computeStratifiedPathDag(targetSkillId, studentMastery),
    [targetSkillId, studentMastery]
  );
  const pct = dag.ids.length ? Math.round((dag.masteredCount / dag.ids.length) * 100) : 0;
  const nextNode = NODE_BY_ID.get(dag.nextId);

  return (
    <div className="rounded-md border border-[#E2DDD2] bg-[#FAF8F3] p-3 dark:border-[#242C40] dark:bg-[#0D1322]">
      <div className="flex items-center justify-between text-xs font-bold text-[#17161B] dark:text-[#F3F4F6]">
        <span>المسار الشخصي · {dag.ids.length} محطة</span>
        <span dir="ltr" className="font-mono-math text-[#2D6A4F] dark:text-[#6EE7B7]">
          {dag.masteredCount}/{dag.ids.length} ({pct}%)
        </span>
      </div>
      <div className="my-2 h-1.5 overflow-hidden rounded bg-[#E2DDD2] dark:bg-[#242C40]">
        <div
          className="h-full bg-[#2D6A4F] transition-[width] dark:bg-[#6EE7B7]"
          style={{ width: `${pct}%` }}
        />
      </div>
      {nextNode && (
        <div className="mb-2 rounded border border-r-[3px] border-[#E2DDD2] border-r-[#25788C] bg-[#FFFFFF] px-2.5 py-1.5 text-[11.5px] dark:border-[#242C40] dark:border-r-[#62C3D8] dark:bg-[#111624]">
          <div className="text-[10.5px] font-bold text-[#25788C] dark:text-[#62C3D8]">
            ▶ المحطة التالية الموصى بها ({nextNode.id})
          </div>
          <div className="mt-0.5 font-bold text-[#17161B] dark:text-[#F3F4F6]">
            <MathText text={nextNode.name} />
          </div>
        </div>
      )}
      <div className="mb-2 flex items-center justify-between text-[11px] text-[#64606E] dark:text-[#94A3B8]">
        <span>الوقت المتبقي: ≈ {dag.remMins} د</span>
        <span>الإجمالي: {dag.totalMins} د</span>
      </div>
      <button
        type="button"
        onClick={() => onOpenLearningPath(targetSkillId)}
        className="flex h-8 w-full items-center justify-center rounded-md bg-[#25788C] text-xs font-bold text-white hover:bg-[#531882] dark:bg-[#62C3D8] dark:text-[#0A0E1A]"
      >
        فتح خريطة المسار الشخصي التفاعلية ↗
      </button>
    </div>
  );
};
