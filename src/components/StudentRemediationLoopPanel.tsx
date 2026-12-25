import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Circle,
  HelpCircle,
  Layers,
  ShieldAlert,
} from 'lucide-react';
import {
  DiagnosticSkillOutcomeInput,
  InsufficientEvidenceItem,
  RemediationStepItem,
  RetentionCheckItem,
  buildPrerequisiteFirstPlan,
  extractInsufficientEvidenceItems,
  getStoredRemediationState,
  markRetentionCompleted,
  saveSessionToRemediationLoop,
} from '../lib/remediationLoop';

export interface StudentRemediationLoopPanelProps {
  track: string;
  outcomes: DiagnosticSkillOutcomeInput[];
  onStartSkillPractice?: (track: string) => void;
}

function formatArabicDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  try {
    return new Intl.DateTimeFormat('ar-DZ', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString();
  }
}

function getRelativeDueLabel(dueAtIso: string, nowMs: number): { label: string; isDue: boolean } {
  const dueMs = Date.parse(dueAtIso);
  if (!Number.isFinite(dueMs)) {
    return { label: 'مجدول', isDue: false };
  }
  const diffMs = dueMs - nowMs;
  if (diffMs <= 0) {
    return { label: 'مستحق الآن', isDue: true };
  }
  const days = Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
  if (days === 1) {
    return { label: 'بعد يوم واحد', isDue: false };
  }
  if (days === 2) {
    return { label: 'بعد يومين', isDue: false };
  }
  return { label: `بعد ${days} أيام`, isDue: false };
}

export const StudentRemediationLoopPanel: React.FC<StudentRemediationLoopPanelProps> = ({
  track,
  outcomes,
  onStartSkillPractice,
}) => {
  const [planSteps, setPlanSteps] = useState<RemediationStepItem[]>(() =>
    buildPrerequisiteFirstPlan(track, outcomes)
  );
  const [insufficientItems, setInsufficientItems] = useState<InsufficientEvidenceItem[]>(() =>
    extractInsufficientEvidenceItems(outcomes)
  );
  const [retentionChecks, setRetentionChecks] = useState<RetentionCheckItem[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const outcomesSignature = useMemo(
    () =>
      JSON.stringify(
        outcomes.map((o) => [
          o.skillId,
          o.state,
          o.titleAr,
          o.prereqTitleAr ?? '',
          o.prereqTrack ?? '',
          o.delayedRetentionCheckAr ?? '',
        ])
      ),
    [outcomes]
  );

  const prereqTrackBySkill = useMemo(() => {
    const map = new Map<string, string>();
    for (const outcome of outcomes) {
      if (outcome.prereqTrack && outcome.prereqTrack.trim()) {
        map.set(outcome.skillId, outcome.prereqTrack.trim());
      }
    }
    return map;
  }, [outcomes]);

  useEffect(() => {
    const currentNow = Date.now();
    setNowMs(currentNow);
    const saved = saveSessionToRemediationLoop(track, outcomes, currentNow);
    setPlanSteps(saved.plan);
    setInsufficientItems(saved.insufficientEvidence);

    const trackState = getStoredRemediationState(track);
    const sortedChecks = [...trackState.retentionChecks].sort((a, b) => {
      if (a.completedAtIso === null && b.completedAtIso !== null) return -1;
      if (a.completedAtIso !== null && b.completedAtIso === null) return 1;
      return Date.parse(a.dueAtIso) - Date.parse(b.dueAtIso);
    });
    setRetentionChecks(sortedChecks);
  }, [track, outcomesSignature]);

  const handleCompleteRetention = (id: string) => {
    const currentNow = Date.now();
    setNowMs(currentNow);
    markRetentionCompleted(id, currentNow);
    const trackState = getStoredRemediationState(track);
    const sortedChecks = [...trackState.retentionChecks].sort((a, b) => {
      if (a.completedAtIso === null && b.completedAtIso !== null) return -1;
      if (a.completedAtIso !== null && b.completedAtIso === null) return 1;
      return Date.parse(a.dueAtIso) - Date.parse(b.dueAtIso);
    });
    setRetentionChecks(sortedChecks);
    const updatedPlan = trackState.tracks[track.trim() || 'default']?.steps;
    if (updatedPlan) {
      setPlanSteps(updatedPlan);
    }
  };

  const pendingDueCount = useMemo(
    () =>
      retentionChecks.filter(
        (c) => c.completedAtIso === null && Date.parse(c.dueAtIso) <= nowMs
      ).length,
    [retentionChecks, nowMs]
  );

  return (
    <div
      dir="rtl"
      className="space-y-5 text-[#12151C] dark:text-[#FAF9F5]"
      aria-label="حلقة المعالجة المرتّبة وجدول الاحتفاظ المؤجّل"
    >
      {/* Section 1: Prerequisite-First Remediation Plan */}
      <section className="rounded-[3px] border border-[#12151C]/15 bg-[#FAF9F5] p-5 dark:border-[#FAF9F5]/15 dark:bg-[#12151C]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#12151C]/12 pb-3 dark:border-[#FAF9F5]/12">
          <div className="flex items-start gap-2.5">
            <Layers
              size={18}
              className="mt-0.5 shrink-0 text-[#25788C] dark:text-[#62C3D8]"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-base font-bold tracking-tight text-[#12151C] dark:text-[#FAF9F5]">
                خطة المعالجة المرتّبة (المتطلب القبلي أولاً)
              </h3>
              <p className="mt-0.5 text-xs text-[#12151C]/70 dark:text-[#FAF9F5]/70">
                تُعالَج فجوات المتطلبات القبلية أولاً، ثم التصوّرات الخاطئة المؤكدة، ثم المهارات
                المُنجزة بمساعدة دون اعتبارها إتقاناً.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center rounded-[2px] border border-[#25788C]/35 bg-[#25788C]/10 px-2.5 py-1 text-xs font-semibold text-[#25788C] dark:border-[#62C3D8]/35 dark:bg-[#62C3D8]/10 dark:text-[#62C3D8]">
            {planSteps.length === 0
              ? 'لا توجد خطوات معالجة مطلوبة'
              : `${planSteps.length} خطوة مرتّبة`}
          </span>
        </div>

        {planSteps.length === 0 ? (
          <div className="mt-4 flex items-center gap-2.5 rounded-[2px] border border-[#2D6A4F]/30 bg-[#2D6A4F]/8 px-3.5 py-3 text-sm text-[#2D6A4F] dark:border-[#2D6A4F]/50 dark:bg-[#2D6A4F]/15 dark:text-[#7AD1A5]">
            <CheckCircle2 size={16} className="shrink-0" aria-hidden="true" />
            <span>
              لا توجد فجوات قبلية أو تصوّرات خاطئة تستدعي خطة معالجة في هذه الجلسة.
            </span>
          </div>
        ) : (
          <ol className="mt-4 space-y-3">
            {planSteps.map((step, idx) => {
              const isPrereq = step.priority === 1 && step.prerequisiteFirst;
              const isMisconception = step.priority === 2;
              const isAssisted = step.priority === 3;
              const targetTrack = isPrereq
                ? prereqTrackBySkill.get(step.skillId) || track
                : track;

              return (
                <li
                  key={step.skillId}
                  className={`rounded-[2px] border p-3.5 ${
                    isPrereq
                      ? 'border-[#C83E2B]/40 bg-[#C83E2B]/[0.04] dark:border-[#C83E2B]/55 dark:bg-[#C83E2B]/10'
                      : isMisconception
                        ? 'border-[#C83E2B]/25 bg-white/60 dark:border-[#FAF9F5]/15 dark:bg-[#FAF9F5]/[0.03]'
                        : 'border-[#25788C]/30 bg-white/60 dark:border-[#62C3D8]/30 dark:bg-[#FAF9F5]/[0.03]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-[2px] text-xs font-bold ${
                          isPrereq
                            ? 'bg-[#C83E2B] text-[#FAF9F5]'
                            : isMisconception
                              ? 'bg-[#12151C] text-[#FAF9F5] dark:bg-[#FAF9F5] dark:text-[#12151C]'
                              : 'bg-[#25788C] text-[#FAF9F5] dark:bg-[#62C3D8] dark:text-[#12151C]'
                        }`}
                      >
                        {idx + 1}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 rounded-[2px] px-2 py-0.5 text-[11px] font-bold ${
                          isPrereq
                            ? 'border border-[#C83E2B]/40 bg-[#C83E2B]/10 text-[#C83E2B] dark:text-[#F28B7D]'
                            : isMisconception
                              ? 'border border-[#C83E2B]/30 bg-[#C83E2B]/8 text-[#C83E2B] dark:text-[#F28B7D]'
                              : 'border border-[#25788C]/35 bg-[#25788C]/10 text-[#25788C] dark:border-[#62C3D8]/35 dark:bg-[#62C3D8]/12 dark:text-[#62C3D8]'
                        }`}
                      >
                        {isPrereq && (
                          <>
                            <ShieldAlert size={12} aria-hidden="true" />
                            <span>أولوية 1 · المتطلب القبلي أولاً</span>
                          </>
                        )}
                        {isMisconception && (
                          <>
                            <AlertTriangle size={12} aria-hidden="true" />
                            <span>أولوية 2 · تصوّر خاطئ مؤكد</span>
                          </>
                        )}
                        {isAssisted && (
                          <span>أولوية 3 · بمساعدة — يحتاج ممارسة مستقلة بدون تلميحات</span>
                        )}
                      </span>

                      {step.status === 'retained' && (
                        <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#2D6A4F]/40 bg-[#2D6A4F]/10 px-2 py-0.5 text-[11px] font-semibold text-[#2D6A4F] dark:text-[#7AD1A5]">
                          <CheckCircle2 size={12} aria-hidden="true" />
                          <span>ثبت بالاحتفاظ المؤجّل</span>
                        </span>
                      )}
                    </div>

                    {onStartSkillPractice && (
                      <button
                        type="button"
                        onClick={() => onStartSkillPractice(targetTrack)}
                        className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#25788C] bg-[#25788C] px-3 py-1 text-xs font-semibold text-[#FAF9F5] transition-colors hover:bg-[#1E6273] dark:border-[#62C3D8] dark:bg-[#62C3D8] dark:text-[#12151C] dark:hover:bg-[#7ED1E3]"
                      >
                        <span>
                          {isPrereq ? 'معالجة المتطلب القبلي' : 'بدء ممارسة مستقلة'}
                        </span>
                        <ArrowLeft size={13} aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="mt-2.5 space-y-1.5">
                    {isPrereq && step.prereqLabelAr && (
                      <div className="rounded-[2px] border-r-2 border-[#C83E2B] bg-[#C83E2B]/[0.06] px-2.5 py-1.5 text-xs font-semibold text-[#C83E2B] dark:bg-[#C83E2B]/15 dark:text-[#F28B7D]">
                        الخطوة الأولى (المتطلب القبلي): {step.prereqLabelAr}
                      </div>
                    )}

                    <div className="text-sm font-bold text-[#12151C] dark:text-[#FAF9F5]">
                      {isPrereq ? `مهارة المستوى المستهدفة لاحقاً: ${step.titleAr}` : step.titleAr}
                    </div>

                    <p className="text-xs leading-relaxed text-[#12151C]/75 dark:text-[#FAF9F5]/75">
                      {step.reasonAr}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {/* Separate notice for insufficient_evidence (never a long remediation plan) */}
        {insufficientItems.length > 0 && (
          <div className="mt-4 rounded-[2px] border border-[#12151C]/20 bg-[#12151C]/[0.03] p-3.5 dark:border-[#FAF9F5]/20 dark:bg-[#FAF9F5]/[0.04]">
            <div className="flex items-center gap-2 text-xs font-bold text-[#12151C] dark:text-[#FAF9F5]">
              <HelpCircle
                size={14}
                className="shrink-0 text-[#25788C] dark:text-[#62C3D8]"
                aria-hidden="true"
              />
              <span>
                مهارات بأدلة غير كافية ({insufficientItems.length}) — لا تُفرض لها خطة معالجة طويلة
              </span>
            </div>
            <ul className="mt-2 space-y-1.5">
              {insufficientItems.map((item) => (
                <li
                  key={item.skillId}
                  className="flex flex-wrap items-baseline justify-between gap-2 border-t border-[#12151C]/10 pt-1.5 text-xs dark:border-[#FAF9F5]/10"
                >
                  <span className="font-semibold text-[#12151C] dark:text-[#FAF9F5]">
                    {item.titleAr}
                  </span>
                  <span className="text-[#12151C]/70 dark:text-[#FAF9F5]/70">{item.noteAr}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Section 2: 3–7 Day Delayed Retention Scheduler */}
      <section className="rounded-[3px] border border-[#12151C]/15 bg-[#FAF9F5] p-5 dark:border-[#FAF9F5]/15 dark:bg-[#12151C]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#12151C]/12 pb-3 dark:border-[#FAF9F5]/12">
          <div className="flex items-start gap-2.5">
            <CalendarClock
              size={18}
              className="mt-0.5 shrink-0 text-[#2D6A4F] dark:text-[#7AD1A5]"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-base font-bold tracking-tight text-[#12151C] dark:text-[#FAF9F5]">
                جدول فحص الاحتفاظ المؤجّل (بعد 3–7 أيام)
              </h3>
              <p className="mt-0.5 text-xs text-[#12151C]/70 dark:text-[#FAF9F5]/70">
                تُجدوَل فحوصات قصيرة بعد 4 أيام للمهارات المُتقَنة للتحقّق من ثبات التعلّم والانتقال
                المستقل.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {pendingDueCount > 0 && (
              <span className="inline-flex items-center rounded-[2px] border border-[#C83E2B]/40 bg-[#C83E2B]/10 px-2.5 py-1 text-xs font-bold text-[#C83E2B] dark:text-[#F28B7D]">
                {pendingDueCount} فحص مستحق الآن
              </span>
            )}
            <span className="inline-flex items-center rounded-[2px] border border-[#2D6A4F]/35 bg-[#2D6A4F]/10 px-2.5 py-1 text-xs font-semibold text-[#2D6A4F] dark:border-[#2D6A4F]/50 dark:text-[#7AD1A5]">
              {retentionChecks.length} فحص مجدول
            </span>
          </div>
        </div>

        {retentionChecks.length === 0 ? (
          <p className="mt-4 rounded-[2px] border border-[#12151C]/12 px-3.5 py-3 text-xs text-[#12151C]/70 dark:border-[#FAF9F5]/12 dark:text-[#FAF9F5]/70">
            لا توجد فحوصات احتفاظ مؤجّل مجدولة بعد لهذا المسار. تُضاف تلقائياً عند إتقان مهارة أو
            اجتياز مهمة انتقال مستقلة.
          </p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {retentionChecks.map((check) => {
              const isCompleted = check.completedAtIso !== null;
              const dueMeta = getRelativeDueLabel(check.dueAtIso, nowMs);

              return (
                <li
                  key={check.id}
                  className={`rounded-[2px] border p-3.5 ${
                    isCompleted
                      ? 'border-[#2D6A4F]/35 bg-[#2D6A4F]/[0.05] dark:border-[#2D6A4F]/45 dark:bg-[#2D6A4F]/12'
                      : dueMeta.isDue
                        ? 'border-[#C83E2B]/40 bg-[#C83E2B]/[0.04] dark:border-[#C83E2B]/50 dark:bg-[#C83E2B]/10'
                        : 'border-[#12151C]/15 bg-white/60 dark:border-[#FAF9F5]/15 dark:bg-[#FAF9F5]/[0.03]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#12151C] dark:text-[#FAF9F5]">
                          {check.titleAr}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-[2px] px-2 py-0.5 text-[11px] font-semibold ${
                            isCompleted
                              ? 'border border-[#2D6A4F]/40 bg-[#2D6A4F]/10 text-[#2D6A4F] dark:text-[#7AD1A5]'
                              : dueMeta.isDue
                                ? 'border border-[#C83E2B]/40 bg-[#C83E2B]/10 text-[#C83E2B] dark:text-[#F28B7D]'
                                : 'border border-[#25788C]/35 bg-[#25788C]/10 text-[#25788C] dark:border-[#62C3D8]/35 dark:text-[#62C3D8]'
                          }`}
                        >
                          {isCompleted
                            ? `تمّ التحقّق · ${formatArabicDate(check.completedAtIso!)}`
                            : `${dueMeta.label} · ${formatArabicDate(check.dueAtIso)}`}
                        </span>
                      </div>

                      <p className="text-xs leading-relaxed text-[#12151C]/75 dark:text-[#FAF9F5]/75">
                        {check.promptAr}
                      </p>
                    </div>

                    <div className="shrink-0">
                      {isCompleted ? (
                        <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#2D6A4F]/40 bg-[#2D6A4F]/10 px-3 py-1.5 text-xs font-semibold text-[#2D6A4F] dark:text-[#7AD1A5]">
                          <CheckCircle2 size={14} aria-hidden="true" />
                          <span>مكتمل</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleCompleteRetention(check.id)}
                          aria-label={`تأكيد إتمام فحص الاحتفاظ لمهارة ${check.titleAr}`}
                          className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            dueMeta.isDue
                              ? 'border-[#2D6A4F] bg-[#2D6A4F] text-[#FAF9F5] hover:bg-[#23543E]'
                              : 'border-[#12151C]/25 bg-transparent text-[#12151C] hover:border-[#25788C] hover:text-[#25788C] dark:border-[#FAF9F5]/25 dark:text-[#FAF9F5] dark:hover:border-[#62C3D8] dark:hover:text-[#62C3D8]'
                          }`}
                        >
                          <Circle size={13} aria-hidden="true" />
                          <span>تأكيد إتمام الفحص</span>
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};

export default StudentRemediationLoopPanel;
