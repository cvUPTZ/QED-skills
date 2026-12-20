import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Maximize2, X } from 'lucide-react';
import { SkillNode, getNodeActivities, getNodeSteps } from '../lib/curriculum';
import { MathText } from './MathText';

const PHASE_COLORS = ['#6C22A6', '#7C3AED', '#1D4ED8', '#A16207', '#0891B2', '#BE185D'];

interface ActivityHintLadderProps {
  kind: string;
  body: string;
  hints: string[];
}

const ActivityHintLadder: React.FC<ActivityHintLadderProps> = ({ kind, body, hints }) => {
  const [activeRung, setActiveRung] = useState<number | null>(null);

  return (
    <div className="rounded-md border border-[#E2DDD2] bg-[#FAF8F3] p-2.5 dark:border-[#242C40] dark:bg-[#0D1322]">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="rounded bg-[#6C22A6]/12 px-2 py-0.5 text-[10.5px] font-bold text-[#6C22A6] dark:bg-[#B779FF]/15 dark:text-[#C084FC]">
          {kind || 'نشاط تطبيقي'}
        </span>
        {hints.length > 0 && (
          <span className="text-[10.5px] text-[#64606E] dark:text-[#94A3B8]">
            سُلّم التلميحات ({hints.length} مستويات)
          </span>
        )}
      </div>

      <div className="mb-2 text-xs font-bold leading-relaxed text-[#17161B] dark:text-[#F3F4F6]">
        <MathText text={body} />
      </div>

      {hints.length > 0 && (
        <>
          <div className="grid grid-cols-4 gap-1">
            {hints.map((_, i) => {
              const isSol = i === hints.length - 1;
              const isActive = activeRung === i;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveRung((prev) => (prev === i ? null : i))}
                  className={`rounded border px-1 py-1 text-center text-[10.5px] font-bold transition-colors ${
                    isActive
                      ? isSol
                        ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                        : 'border-[#6C22A6] bg-[#6C22A6] text-white dark:border-[#B779FF] dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                      : 'border-[#E2DDD2] bg-[#FFFFFF] text-[#64606E] hover:border-[#6C22A6] hover:text-[#6C22A6] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#94A3B8]'
                  }`}
                >
                  {isSol ? '✓ الحل' : `تلميح ${i + 1}`}
                </button>
              );
            })}
          </div>

          {activeRung !== null && hints[activeRung] && (
            <div
              className={`mt-2 rounded border px-2.5 py-2 text-[11.5px] leading-relaxed ${
                activeRung === hints.length - 1
                  ? 'border-[#7C3AED]/50 bg-[#7C3AED]/6 text-[#17161B] dark:border-[#C9A0F0]/50 dark:text-[#F3F4F6]'
                  : 'border-[#6C22A6]/30 bg-[#FFFFFF] text-[#17161B] dark:border-[#B779FF]/30 dark:bg-[#111624] dark:text-[#F3F4F6]'
              }`}
            >
              <div
                className={`mb-0.5 text-[10.5px] font-bold ${
                  activeRung === hints.length - 1
                    ? 'text-[#7C3AED] dark:text-[#C9A0F0]'
                    : 'text-[#6C22A6] dark:text-[#C084FC]'
                }`}
              >
                {activeRung === hints.length - 1
                  ? '✓ الحل الكامل المنهجي'
                  : `تلميح ${activeRung + 1} من ${hints.length - 1}`}
              </div>
              <MathText text={hints[activeRung]} />
            </div>
          )}
        </>
      )}
    </div>
  );
};

interface TeachingPlanDiagramProps {
  skill: SkillNode;
}

export const TeachingPlanDiagram: React.FC<TeachingPlanDiagramProps> = ({ skill }) => {
  const steps = getNodeSteps(skill);
  const activities = getNodeActivities(skill);
  const totalMins = steps.reduce((acc, s) => acc + (s.minutes || 5), 0);

  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [doneSteps, setDoneSteps] = useState<Set<string>>(() => new Set());
  const [boardOpen, setBoardOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!boardOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBoardOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [boardOpen]);

  if (steps.length === 0 && activities.length === 0) {
    return (
      <div className="rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 py-2 text-[11.5px] text-[#64606E] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#94A3B8]">
        لا توجد خطة تدريس تفصيلية مسجّلة لهذه المهارة بعد.
      </div>
    );
  }

  const toggleStep = (idx: number) => {
    const key = `${skill.id}:${idx}`;
    setDoneSteps((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <>
      <div className="overflow-hidden rounded-md border border-[#E2DDD2] bg-[#FFFFFF] dark:border-[#242C40] dark:bg-[#111624]">
        {/* Accordion Header */}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="flex w-full items-center justify-between gap-2 border-b border-[#EFEAE0] bg-[#FAF8F3] px-3 py-2 text-right dark:border-[#1E2436] dark:bg-[#0D1322]"
        >
          <span className="flex items-center gap-1.5 text-xs font-bold text-[#17161B] dark:text-[#F3F4F6]">
            <span className="text-[#6C22A6] dark:text-[#C084FC]">◈</span>
            <span>مخطط خطة التدريس والتلميحات</span>
          </span>
          <span className="flex items-center gap-1.5 text-[10.5px] font-semibold text-[#64606E] dark:text-[#94A3B8]">
            {steps.length > 0 && (
              <span className="font-mono-math rounded border border-[#E2DDD2] bg-[#FFFFFF] px-1.5 py-0.5 dark:border-[#242C40] dark:bg-[#111624]">
                ≈ {totalMins} د
              </span>
            )}
            {activities.length > 0 && (
              <span className="rounded border border-[#E2DDD2] bg-[#FFFFFF] px-1.5 py-0.5 dark:border-[#242C40] dark:bg-[#111624]">
                {activities.length} أنشطة
              </span>
            )}
            {collapsed ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" />
            )}
          </span>
        </button>

        {!collapsed && (
          <div className="space-y-3 p-3">
            {/* 1. Proportional Lesson Time-Allocation Strip */}
            {steps.length > 0 && (
              <div>
                <div className="mb-1 flex items-center justify-between text-[10.5px] font-semibold text-[#64606E] dark:text-[#94A3B8]">
                  <span>توزيع زمن الحصة ({steps.length} مراحل)</span>
                  <span dir="ltr" className="font-mono-math">
                    {totalMins} min
                  </span>
                </div>
                <div className="flex h-2 gap-0.5 overflow-hidden rounded bg-[#EFEAE0] dark:bg-[#1A2133]">
                  {steps.map((st, i) => {
                    const pct = ((st.minutes || 5) / Math.max(1, totalMins)) * 100;
                    return (
                      <div
                        key={i}
                        style={{
                          width: `${pct.toFixed(1)}%`,
                          backgroundColor: PHASE_COLORS[i % PHASE_COLORS.length],
                        }}
                        title={`${st.phaseLabel} · ${st.minutes} د`}
                        className="h-full min-w-[8px] transition-opacity hover:opacity-80"
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* 2. Connected Vertical Pedagogical Step-Flow with Live Completion Ticks */}
            {steps.length > 0 && (
              <div className="space-y-0">
                {steps.map((st, i) => {
                  const isDone = doneSteps.has(`${skill.id}:${i}`);
                  const col = PHASE_COLORS[i % PHASE_COLORS.length];
                  return (
                    <div
                      key={i}
                      className={`grid grid-cols-[26px_1fr] gap-2.5 ${
                        i < steps.length - 1 ? 'pb-2.5' : ''
                      }`}
                    >
                      <div className="flex flex-col items-center">
                        <button
                          type="button"
                          onClick={() => toggleStep(i)}
                          title="تأشير المرحلة كمنجزة"
                          style={{
                            borderColor: isDone ? '#7C3AED' : col,
                            backgroundColor: isDone ? '#7C3AED' : undefined,
                            color: isDone ? '#FFFFFF' : col,
                          }}
                          className="font-mono-math flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 bg-[#FFFFFF] text-[10px] font-extrabold transition-colors dark:bg-[#111624]"
                        >
                          {isDone ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            String(i + 1).padStart(2, '0')
                          )}
                        </button>
                        {i < steps.length - 1 && (
                          <div
                            className={`mt-1 w-0.5 flex-1 min-h-[14px] ${
                              isDone ? 'bg-[#7C3AED]' : 'bg-[#E2DDD2] dark:bg-[#242C40]'
                            }`}
                          />
                        )}
                      </div>

                      <div
                        style={{ borderRightColor: isDone ? '#7C3AED' : col }}
                        className={`rounded border border-r-[3px] border-[#E2DDD2] bg-[#FAF8F3] px-2.5 py-2 transition-opacity dark:border-[#242C40] dark:bg-[#0D1322] ${
                          isDone ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-[11.5px] font-bold text-[#17161B] dark:text-[#F3F4F6]">
                            {st.phaseLabel}
                          </span>
                          <span
                            style={{ color: col }}
                            className="font-mono-math shrink-0 rounded bg-[#FFFFFF] px-1.5 py-0.5 text-[10px] font-bold dark:bg-[#111624]"
                          >
                            {st.minutes} د
                          </span>
                        </div>
                        <div className="text-[11.5px] leading-relaxed text-[#64606E] dark:text-[#94A3B8]">
                          <MathText text={st.detail} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 3. Interactive 4-Rung Hint Ladder per Activity */}
            {activities.length > 0 && (
              <div className="space-y-2">
                {activities.map((act, idx) => (
                  <ActivityHintLadder
                    key={idx}
                    kind={act.kind}
                    body={act.body}
                    hints={act.hints}
                  />
                ))}
              </div>
            )}

            {/* 4. Full-Screen Classroom Board Flowchart Trigger */}
            <button
              type="button"
              onClick={() => setBoardOpen(true)}
              className="flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-[#E2DDD2] bg-[#FAF8F3] text-[11.5px] font-bold text-[#17161B] hover:border-[#6C22A6] hover:text-[#6C22A6] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#E6E9F0]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>عرض مخطط الحصة الكامل (وضع السبورة)</span>
            </button>
          </div>
        )}
      </div>

      {/* Full-Screen Classroom Board Horizontal Flowchart Modal */}
      {boardOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-[#FAF8F3] dark:bg-[#0A0E1A]"
          role="dialog"
          aria-label={`مخطط خطة التدريس: ${skill.name}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DDD2] bg-[#FFFFFF] px-5 py-3 dark:border-[#242C40] dark:bg-[#111624]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                dir="ltr"
                className="font-mono-math rounded bg-[#6C22A6] px-2 py-0.5 text-xs font-bold text-white"
              >
                {skill.id}
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">
                  مخطط خطة التدريس: <MathText text={skill.name} />
                </h2>
                <div className="text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                  {steps.length} مراحل بيداغوجية · ≈ {totalMins} دقيقة · {activities.length} أنشطة
                  مع سُلّم تلميحات
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBoardOpen(false)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3 py-1.5 text-xs font-bold text-[#B42318] hover:border-[#B42318] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F87171]"
            >
              <X className="h-3.5 w-3.5" />
              <span>إغلاق المخطط</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 sm:p-6">
            <div className="mx-auto max-w-6xl space-y-6">
              {/* Time Allocation Bar */}
              {steps.length > 0 && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#64606E] dark:text-[#94A3B8]">
                    <span>توزيع زمن الحصة ({steps.length} مراحل)</span>
                    <span dir="ltr" className="font-mono-math font-bold">
                      {totalMins} min
                    </span>
                  </div>
                  <div className="flex h-3 gap-0.5 overflow-hidden rounded bg-[#EFEAE0] dark:bg-[#1A2133]">
                    {steps.map((st, i) => {
                      const pct = ((st.minutes || 5) / Math.max(1, totalMins)) * 100;
                      return (
                        <div
                          key={i}
                          style={{
                            width: `${pct.toFixed(1)}%`,
                            backgroundColor: PHASE_COLORS[i % PHASE_COLORS.length],
                          }}
                          title={`${st.phaseLabel} · ${st.minutes} د`}
                          className="h-full"
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Horizontal Connected Classroom Flowchart */}
              {steps.length > 0 && (
                <div>
                  <h3 className="mb-3 text-xs font-bold text-[#64606E] dark:text-[#94A3B8]">
                    المسار البيداغوجي للحصة (من الاستكشاف إلى التقويم)
                  </h3>
                  <div className="flex items-stretch gap-2.5 overflow-x-auto pb-2">
                    {steps.map((st, i) => {
                      const col = PHASE_COLORS[i % PHASE_COLORS.length];
                      return (
                        <React.Fragment key={i}>
                          {i > 0 && (
                            <div className="flex shrink-0 items-center text-lg font-extrabold text-[#64606E]">
                              ←
                            </div>
                          )}
                          <article
                            style={{ borderTopColor: col }}
                            className="flex min-w-[230px] max-w-[280px] flex-1 flex-col gap-1.5 rounded-md border border-t-4 border-[#E2DDD2] bg-[#FFFFFF] p-3.5 dark:border-[#242C40] dark:bg-[#111624]"
                          >
                            <div className="flex items-center justify-between">
                              <span
                                style={{ color: col }}
                                className="font-mono-math text-[11px] font-extrabold"
                              >
                                المرحلة {String(i + 1).padStart(2, '0')}
                              </span>
                              <span
                                style={{ color: col }}
                                className="font-mono-math rounded bg-[#FAF8F3] px-1.5 py-0.5 text-[10.5px] font-bold dark:bg-[#0D1322]"
                              >
                                {st.minutes} د
                              </span>
                            </div>
                            <div className="text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">
                              {st.phaseLabel}
                            </div>
                            <div className="text-xs leading-relaxed text-[#64606E] dark:text-[#94A3B8]">
                              <MathText text={st.detail} />
                            </div>
                          </article>
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Activities Grid */}
              {activities.length > 0 && (
                <div>
                  <h3 className="mb-3 text-xs font-bold text-[#64606E] dark:text-[#94A3B8]">
                    الأنشطة التطبيقية وسُلّم التلميحات التدريجي
                  </h3>
                  <div className="grid gap-3 md:grid-cols-2">
                    {activities.map((act, idx) => (
                      <ActivityHintLadder
                        key={idx}
                        kind={act.kind}
                        body={act.body}
                        hints={act.hints}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
