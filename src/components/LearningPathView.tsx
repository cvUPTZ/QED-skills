import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, Download, Eye, Printer, ShieldAlert } from 'lucide-react';
import {
  DOMAIN_META,
  GRADE_LABELS_AR,
  GRADE_ORDER,
  SKILL_NODES,
} from '../lib/curriculum';
import { PHASE_LABELS_AR, buildLearningPath } from '../lib/pathPlanner';
import { VisualAct } from '../lib/skillVisuals';
import { MathText } from './MathText';
import { SkillVisualDiagram } from './SkillVisualDiagram';
import { LearningPathTrajectory } from './LearningPathTrajectory';

interface LearningPathViewProps {
  targetSkillId: string;
  onChangeTargetSkill: (skillId: string) => void;
  studentMastery: Record<string, number>;
  studentName: string;
  onUpdateMasterySkill: (skillId: string, value: number) => void;
  onReplaceMastery?: (studentName: string, mastery: Record<string, number>) => void;
  onOpenSkillOnMap?: (skillId: string) => void;
}

export const LearningPathView: React.FC<LearningPathViewProps> = ({
  targetSkillId,
  onChangeTargetSkill,
  studentMastery,
  studentName,
  onUpdateMasterySkill,
  onReplaceMastery,
  onOpenSkillOnMap,
}) => {
  const [gradeSelect, setGradeSelect] = useState<string>(() => {
    const found = SKILL_NODES.find((n) => n.id === targetSkillId);
    return found?.g ?? '4AM';
  });
  const [viewMode, setViewMode] = useState<'trajectory' | 'sheet'>('trajectory');
  const [skipMastered, setSkipMastered] = useState<boolean>(true);
  const [teacherNote, setTeacherNote] = useState<string>('');
  const [advancedJson, setAdvancedJson] = useState<string>(() =>
    JSON.stringify({ student: studentName, mastery: studentMastery }, null, 2)
  );
  const [jsonStatus, setJsonStatus] = useState<string | null>(null);
  const [openVisual, setOpenVisual] = useState<Record<string, VisualAct | null>>({});

  const skillsInGrade = useMemo(
    () => SKILL_NODES.filter((n) => n.g === gradeSelect),
    [gradeSelect]
  );

  const plan = useMemo(
    () => buildLearningPath(targetSkillId, studentMastery, skipMastered),
    [targetSkillId, studentMastery, skipMastered]
  );

  const handleGradeChange = (newGrade: string) => {
    setGradeSelect(newGrade);
    const first = SKILL_NODES.find((n) => n.g === newGrade);
    if (first) onChangeTargetSkill(first.id);
  };

  const handleBatchUpdateMastery = (updates: Record<string, number>) => {
    if (onReplaceMastery) {
      onReplaceMastery(studentName, { ...studentMastery, ...updates });
    } else {
      for (const [k, v] of Object.entries(updates)) {
        onUpdateMasterySkill(k, v);
      }
    }
  };

  const toggleStationVisual = (skillId: string, act: VisualAct) => {
    setOpenVisual((prev) => ({
      ...prev,
      [skillId]: prev[skillId] === act ? null : act,
    }));
  };

  const handleApplyAdvancedJson = () => {
    setJsonStatus(null);
    try {
      const parsed = JSON.parse(advancedJson);
      const map: Record<string, number> =
        parsed && typeof parsed === 'object' && parsed.mastery && typeof parsed.mastery === 'object'
          ? parsed.mastery
          : parsed;
      const cleaned: Record<string, number> = {};
      for (const [k, v] of Object.entries(map)) {
        const num = Number(v);
        if (!Number.isNaN(num)) cleaned[k] = num > 1 ? num / 100 : num;
      }
      if (Object.keys(cleaned).length === 0) {
        setJsonStatus('لم يتم العثور على درجات إتقان صالحة.');
        return;
      }
      if (onReplaceMastery) {
        onReplaceMastery(
          typeof parsed.student === 'string' ? parsed.student : studentName,
          cleaned
        );
      } else {
        for (const [k, v] of Object.entries(cleaned)) {
          onUpdateMasterySkill(k, v);
        }
      }
      setJsonStatus(`تم تحديث ملف الإتقان (${Object.keys(cleaned).length} مهارة).`);
    } catch {
      setJsonStatus('صيغة JSON غير صالحة.');
    }
  };

  const handleExportPlanJson = () => {
    if (!plan) return;
    const payload = {
      student: studentName,
      target_skill: plan.target.id,
      target_name: plan.target.name,
      teacher_note: teacherNote || undefined,
      total_minutes: plan.totalMinutes,
      steps: plan.nodes.map((n) => ({
        order: n.depth,
        skill_id: n.skill.id,
        skill_name: n.skill.name,
        phase: n.phase,
        skipped: n.skipped,
        mastery: n.mastery,
        minutes: n.estimatedMinutes,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qed-learning-path-${plan.target.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
      {/* Editorial Header */}
      <div className="no-print mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-[#E2DDD2] pb-4 dark:border-[#242C40]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#17161B] sm:text-2xl dark:text-[#F3F4F6]">
            المسار التعلّمي والعلاجي المُخصَّص
          </h1>
          <p className="mt-0.5 text-xs text-[#64606E] sm:text-sm dark:text-[#94A3B8]">
            مخطط مسارات المستويات التفاعلي (Grade-Lane DAG) مع تشخيص BKT وخطة الطباعة المنهجية
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-[#E2DDD2] bg-[#FFFFFF] p-0.5 text-xs dark:border-[#242C40] dark:bg-[#111624]">
            <button
              type="button"
              onClick={() => setViewMode('trajectory')}
              className={`rounded-[4px] px-2.5 py-1 font-bold transition-colors ${
                viewMode === 'trajectory'
                  ? 'bg-[#17161B] text-white dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                  : 'text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8]'
              }`}
            >
              مخطط المسار الطبقي (DAG)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('sheet')}
              className={`rounded-[4px] px-2.5 py-1 font-bold transition-colors ${
                viewMode === 'sheet'
                  ? 'bg-[#17161B] text-white dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                  : 'text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8]'
              }`}
            >
              الخطة المفصّلة (A4)
            </button>
          </div>
          <button
            type="button"
            onClick={handleExportPlanJson}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3 text-xs font-medium text-[#17161B] hover:border-[#6C22A6] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#E6E9F0]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>تصدير JSON</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('sheet');
              setTimeout(() => window.print(), 80);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#6C22A6] px-3.5 text-xs font-semibold text-white hover:bg-[#571989] dark:bg-[#B779FF] dark:text-[#0A0E1A]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>طباعة الخطة (A4)</span>
          </button>
        </div>
      </div>

      {/* Control Strip (Flat border-bottom, zero nested card clutter) */}
      <div className="no-print mb-6 border-b border-[#E2DDD2] pb-5 dark:border-[#242C40]">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[200px_minmax(0,1fr)_auto]">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#64606E] dark:text-[#94A3B8]">
              المستوى الدراسي
            </label>
            <select
              value={gradeSelect}
              onChange={(e) => handleGradeChange(e.target.value)}
              className="h-10 w-full rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3 text-xs font-medium text-[#17161B] focus:border-[#6C22A6] focus:outline-none dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
            >
              {GRADE_ORDER.map((g) => (
                <option key={g} value={g}>
                  {g} · {GRADE_LABELS_AR[g]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#64606E] dark:text-[#94A3B8]">
              المهارة الهدف
            </label>
            <select
              value={targetSkillId}
              onChange={(e) => onChangeTargetSkill(e.target.value)}
              className="h-10 w-full rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3 text-xs font-medium text-[#17161B] focus:border-[#6C22A6] focus:outline-none dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
            >
              {!skillsInGrade.some((s) => s.id === targetSkillId) && plan && (
                <option value={plan.target.id}>
                  {plan.target.id} — {plan.target.name}
                </option>
              )}
              {skillsInGrade.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} — {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3 text-xs font-medium text-[#17161B] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#E6E9F0]">
              <input
                type="checkbox"
                checked={skipMastered}
                onChange={(e) => setSkipMastered(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#6C22A6]"
              />
              <span>تخطّي المتقَنة (≥80%)</span>
            </label>
          </div>
        </div>

        {/* Collapsible Teacher Advanced Options (JSON + Pedagogical Note) */}
        <details className="mt-4 text-xs">
          <summary className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#64606E] hover:text-[#6C22A6] dark:text-[#94A3B8] dark:hover:text-[#C084FC]">
            <ChevronDown className="h-3.5 w-3.5" />
            <span>خيارات متقدمة للأستاذ (ملاحظة بيداغوجية + ملف الإتقان JSON)</span>
          </summary>

          <div className="mt-3 grid grid-cols-1 gap-4 border-t border-[#EFEAE0] pt-3 md:grid-cols-2 dark:border-[#1E2436]">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17161B] dark:text-[#F3F4F6]">
                ملاحظة الأستاذ البيداغوجية (تظهر أعلى الخطة المطبوعة)
              </label>
              <textarea
                rows={4}
                value={teacherNote}
                onChange={(e) => setTeacherNote(e.target.value)}
                placeholder="مثال: التركيز على الإشارة عند القسمة على عدد سالب، وإنجاز التمرين التطبيقي قبل الحصة القادمة..."
                className="w-full rounded-md border border-[#E2DDD2] bg-[#FFFFFF] p-2.5 text-xs text-[#17161B] focus:border-[#6C22A6] focus:outline-none dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17161B] dark:text-[#F3F4F6]">
                ملف إتقان التلميذ (JSON)
              </label>
              <textarea
                dir="ltr"
                rows={4}
                value={advancedJson}
                onChange={(e) => setAdvancedJson(e.target.value)}
                className="font-mono-math w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] p-2.5 text-[11px] text-[#17161B] focus:border-[#6C22A6] focus:outline-none dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#E6E9F0]"
              />
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                  {jsonStatus || `التلميذ النشط: ${studentName}`}
                </span>
                <button
                  type="button"
                  onClick={handleApplyAdvancedJson}
                  className="rounded bg-[#6C22A6] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#571989] dark:bg-[#B779FF] dark:text-[#0A0E1A]"
                >
                  تطبيق JSON
                </button>
              </div>
            </div>
          </div>
        </details>
      </div>

      {/* Interactive Stratified Grade-Lane DAG Trajectory (Default View) */}
      {viewMode === 'trajectory' && (
        <div className="no-print mb-6">
          <LearningPathTrajectory
            targetSkillId={targetSkillId}
            studentMastery={studentMastery}
            studentName={studentName}
            onUpdateMasterySkill={onUpdateMasterySkill}
            onBatchUpdateMastery={handleBatchUpdateMastery}
            onOpenSkillOnMap={onOpenSkillOnMap}
          />
        </div>
      )}

      {/* Printable Editorial Plan Sheet (Zero Nested Box-in-Box) */}
      {plan && (
        <article
          className={`print-only-full rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-6 sm:p-8 dark:border-[#242C40] dark:bg-[#111624] ${
            viewMode === 'trajectory' ? 'hidden print:block' : ''
          }`}
        >
          {/* Plan Title & Quiet Summary Strip */}
          <div className="border-b border-[#E2DDD2] pb-5 dark:border-[#242C40]">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#6C22A6] dark:text-[#C084FC]">
              <span className="font-mono-math">{plan.target.id}</span>
              <span>·</span>
              <span>{GRADE_LABELS_AR[plan.target.g] ?? plan.target.g}</span>
              <span>·</span>
              <span>{DOMAIN_META[plan.target.d]?.labelAr}</span>
            </div>

            <h2 className="mt-1.5 text-2xl font-bold text-[#17161B] dark:text-[#F3F4F6]">
              {plan.target.name}
            </h2>
            <p className="mt-1 text-sm text-[#64606E] dark:text-[#94A3B8]">
              <MathText text={plan.target.desc} />
            </p>

            {/* Quiet inline metrics strip */}
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#EFEAE0] pt-3 text-xs text-[#64606E] dark:border-[#1E2436] dark:text-[#94A3B8]">
              <span>
                التلميذ: <strong className="text-[#17161B] dark:text-[#F3F4F6]">{studentName}</strong>
              </span>
              <span>
                المحطات النشطة:{' '}
                <strong className="font-mono-math text-[#17161B] dark:text-[#F3F4F6]">
                  {plan.activeCount}
                </strong>{' '}
                من {plan.totalChainCount}
              </span>
              <span>
                تم تخطّيها (متقَنة):{' '}
                <strong className="font-mono-math text-[#146C43] dark:text-[#34D399]">
                  {plan.skippedCount}
                </strong>
              </span>
              <span>
                المدة المقدّرة:{' '}
                <strong className="font-mono-math text-[#6C22A6] dark:text-[#C084FC]">
                  {plan.totalMinutes} دقيقة
                </strong>
              </span>
            </div>

            {/* Optional Teacher Pedagogical Note */}
            {teacherNote.trim() && (
              <div className="mt-4 rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3.5 py-2.5 text-xs leading-relaxed text-[#17161B] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#E6E9F0]">
                <strong className="text-[#6C22A6] dark:text-[#C084FC]">ملاحظة الأستاذ: </strong>
                {teacherNote}
              </div>
            )}
          </div>

          {/* True Vertical Hairline Stepper Timeline (Zero Box-in-Box Nesting) */}
          <div className="relative mt-6 mr-4 border-r border-[#E2DDD2] pr-7 dark:border-[#242C40]">
            {plan.nodes.map((station) => {
              const isTarget = station.role === 'target';
              const activeVisual = openVisual[station.skill.id] ?? null;
              const masteryPct =
                station.mastery != null ? Math.round(station.mastery * 100) : null;

              return (
                <div
                  key={station.skill.id}
                  className={`print-break-avoid relative border-b border-[#EFEAE0] pb-6 pt-1 last:border-b-0 last:pb-0 dark:border-[#1E2436] ${
                    station.skipped ? 'opacity-55' : ''
                  }`}
                >
                  {/* Square Halmos Step Marker Sitting Directly on the Right Hairline Rail */}
                  <span
                    className={`font-mono-math absolute -right-[41px] top-1 flex h-6 w-6 items-center justify-center rounded-[4px] border text-[11px] font-bold ${
                      station.skipped
                        ? 'border-[#146C43] bg-[#146C43] text-white'
                        : isTarget
                        ? 'border-[#6C22A6] bg-[#6C22A6] text-white dark:border-[#B779FF] dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                        : 'border-[#6C22A6] bg-[#FFFFFF] text-[#6C22A6] dark:border-[#B779FF] dark:bg-[#111624] dark:text-[#C084FC]'
                    }`}
                  >
                    {station.skipped ? <Check className="h-3.5 w-3.5" /> : station.depth}
                  </span>

                  {/* Station Header Row */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                        <span className="border border-[#E2DDD2] px-1.5 py-0.5 font-semibold text-[#17161B] dark:border-[#242C40] dark:text-[#E6E9F0]">
                          {PHASE_LABELS_AR[station.phase]}
                        </span>
                        <span className="font-mono-math font-bold text-[#6C22A6] dark:text-[#C084FC]">
                          {station.skill.id}
                        </span>
                        <span>·</span>
                        <span>{station.skill.g}</span>
                        <span>·</span>
                        <span className="font-mono-math">{station.estimatedMinutes} د</span>
                        {masteryPct !== null && (
                          <>
                            <span>·</span>
                            <span
                              className={`font-mono-math font-bold ${
                                masteryPct >= 70
                                  ? 'text-[#146C43] dark:text-[#34D399]'
                                  : masteryPct >= 45
                                  ? 'text-[#A16207] dark:text-[#FBBF24]'
                                  : 'text-[#B42318] dark:text-[#F87171]'
                              }`}
                            >
                              الإتقان: {masteryPct}%
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="mt-1.5 text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                        {station.skill.name}
                        {isTarget && (
                          <span className="mr-2 text-xs font-semibold text-[#6C22A6] dark:text-[#C084FC]">
                            (المهارة الهدف)
                          </span>
                        )}
                      </h3>
                    </div>

                    {/* Inline Station Actions (No Cluttered Pills) */}
                    <div className="no-print flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleStationVisual(station.skill.id, 'meaning')}
                        className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-medium transition-colors ${
                          activeVisual === 'meaning'
                            ? 'border-[#6C22A6] bg-[#6C22A6]/10 text-[#6C22A6] dark:border-[#B779FF] dark:text-[#C084FC]'
                            : 'border-[#E2DDD2] text-[#64606E] hover:border-[#6C22A6] hover:text-[#17161B] dark:border-[#242C40] dark:text-[#94A3B8]'
                        }`}
                      >
                        <Eye className="h-3 w-3" />
                        <span>المعنى البصري</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleStationVisual(station.skill.id, 'misconception')}
                        className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-medium transition-colors ${
                          activeVisual === 'misconception'
                            ? 'border-[#B42318] bg-[#B42318]/10 text-[#B42318] dark:border-[#F87171] dark:text-[#F87171]'
                            : 'border-[#E2DDD2] text-[#64606E] hover:border-[#B42318] hover:text-[#B42318] dark:border-[#242C40] dark:text-[#94A3B8]'
                        }`}
                      >
                        <ShieldAlert className="h-3 w-3" />
                        <span>الخطأ الشائع</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateMasterySkill(
                            station.skill.id,
                            station.mastery != null && station.mastery >= 0.8 ? 0.35 : 0.9
                          )
                        }
                        className="h-7 rounded border border-[#E2DDD2] px-2 text-[11px] font-medium text-[#17161B] hover:border-[#146C43] hover:text-[#146C43] dark:border-[#242C40] dark:text-[#E6E9F0]"
                      >
                        {station.mastery != null && station.mastery >= 0.8
                          ? 'إعادة للمراجعة'
                          : 'تأكيد الإتقان ✓'}
                      </button>
                    </div>
                  </div>

                  {/* Description */}
                  <p className="mt-1.5 text-xs leading-relaxed text-[#64606E] dark:text-[#94A3B8]">
                    <MathText text={station.skill.desc} />
                  </p>

                  {/* On-demand Real Act-1 or Act-2 Visual Explainer */}
                  {activeVisual && (
                    <div className="mt-3">
                      <SkillVisualDiagram
                        skill={station.skill}
                        initialAct={activeVisual}
                        compact
                        hideTabs
                      />
                    </div>
                  )}

                  {/* Station Activity Prompt (Right-border Quote Style — Zero Nested Boxes) */}
                  {!station.skipped && station.activities.length > 0 && (
                    <div className="mt-3 space-y-2.5">
                      {station.activities.slice(0, 2).map((act, aIdx) => (
                        <div
                          key={aIdx}
                          className="rounded-md border border-[#EFEAE0] bg-[#FAF8F3] px-3 py-2 text-xs leading-relaxed dark:border-[#1E2436] dark:bg-[#0D1322]"
                        >
                          <div className="font-semibold text-[#17161B] dark:text-[#F3F4F6]">
                            {act.kind}:{' '}
                            <span className="font-normal">
                              <MathText text={act.body} />
                            </span>
                          </div>
                          {act.hints.length > 0 && (
                            <details className="mt-1">
                              <summary className="cursor-pointer text-[11px] font-medium text-[#64606E] hover:text-[#6C22A6] dark:text-[#94A3B8]">
                                سلم التلميحات المتدرّج ({act.hints.length} خطوات)
                              </summary>
                              <ol className="mt-1 list-decimal space-y-0.5 pr-4 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                                {act.hints.map((h, hi) => (
                                  <li key={hi}>
                                    <MathText text={h} />
                                  </li>
                                ))}
                              </ol>
                            </details>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Compact Lesson Step Sequence (if no activity or target skill) */}
                  {!station.skipped && station.steps.length > 0 && (
                    <details className="mt-2.5 text-xs">
                      <summary className="cursor-pointer text-[11px] font-semibold text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8]">
                        خطوات التنفيذ البيداغوجي ({station.steps.length} مراحل)
                      </summary>
                      <div className="mt-1.5 space-y-1 pr-3 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                        {station.steps.map((st, si) => (
                          <div key={si}>
                            <strong className="text-[#17161B] dark:text-[#E6E9F0]">
                              {st.phaseLabel} ({st.minutes} د):
                            </strong>{' '}
                            <MathText text={st.detail} />
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              );
            })}
          </div>
        </article>
      )}
    </section>
  );
};
