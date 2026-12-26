import React, { useEffect, useMemo, useState } from 'react';
import { Check, Download, Eye, Printer, ShieldAlert, SlidersHorizontal } from 'lucide-react';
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

const LEVEL_BADGE_STYLES: Record<string, { bg: string; text: string }> = {
  '4AM': { bg: '#34786F', text: '#FFFFFF' },
  '1AS': { bg: '#47609F', text: '#FFFFFF' },
  '2AS': { bg: '#4A7337', text: '#FFFFFF' },
  '3AS': { bg: '#C6C8B5', text: '#14201A' },
};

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
  const [showTeacherTools, setShowTeacherTools] = useState<boolean>(false);
  const [teacherNote, setTeacherNote] = useState<string>('');
  const [advancedJson, setAdvancedJson] = useState<string>(() =>
    JSON.stringify({ student: studentName, mastery: studentMastery }, null, 2)
  );
  const [jsonStatus, setJsonStatus] = useState<string | null>(null);
  const [openVisual, setOpenVisual] = useState<Record<string, VisualAct | null>>({});

  useEffect(() => {
    const found = SKILL_NODES.find((n) => n.id === targetSkillId);
    if (found && found.g !== gradeSelect) {
      setGradeSelect(found.g);
    }
  }, [targetSkillId, gradeSelect]);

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
      setJsonStatus('صيغة البيانات غير صالحة.');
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
    <section className="mx-auto max-w-[1320px] bg-[#FAF9F6] px-3 py-3 text-[#14201A] sm:px-5">
      {/* Single-Row Compact Studio Toolbar — hairline divided, mobile-safe */}
      <div className="no-print mb-3 flex flex-wrap items-center gap-2 border-b border-[#DDD9D0] pb-2.5">
        <select
          aria-label="المستوى الدراسي"
          value={gradeSelect}
          onChange={(e) => handleGradeChange(e.target.value)}
          className="h-8 w-full shrink-0 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-2 text-xs font-semibold text-[#14201A] focus:border-[#1F6F80] focus:outline-none sm:w-[152px]"
        >
          {GRADE_ORDER.map((g) => (
            <option key={g} value={g}>
              {g} · {GRADE_LABELS_AR[g]}
            </option>
          ))}
        </select>

        <select
          aria-label="المهارة الهدف"
          value={targetSkillId}
          onChange={(e) => onChangeTargetSkill(e.target.value)}
          className="h-8 w-full min-w-0 flex-1 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#14201A] focus:border-[#1F6F80] focus:outline-none sm:min-w-[200px]"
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

        {/* Segmented Mode Switch */}
        <div className="inline-flex h-8 shrink-0 items-center rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] p-0.5 text-[11.5px]">
          <button
            type="button"
            onClick={() => setViewMode('trajectory')}
            className={`h-full rounded-[3px] px-2.5 font-bold transition-colors ${
              viewMode === 'trajectory'
                ? 'bg-[#1F6F80] text-white'
                : 'text-[#5C655F] hover:text-[#14201A]'
            }`}
          >
            المسار التفاعلي
          </button>
          <button
            type="button"
            onClick={() => setViewMode('sheet')}
            className={`h-full rounded-[3px] px-2.5 font-bold transition-colors ${
              viewMode === 'sheet'
                ? 'bg-[#1F6F80] text-white'
                : 'text-[#5C655F] hover:text-[#14201A]'
            }`}
          >
            ورقة الطباعة
          </button>
        </div>

        {viewMode === 'sheet' && (
          <label className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 text-[11.5px] font-medium text-[#14201A]">
            <input
              type="checkbox"
              checked={skipMastered}
              onChange={(e) => setSkipMastered(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#1F6F80]"
            />
            <span>تخطّي ≥80%</span>
          </label>
        )}

        <button
          type="button"
          onClick={() => setShowTeacherTools((v) => !v)}
          aria-expanded={showTeacherTools}
          title="خيارات الأستاذ والملاحظة البيداغوجية"
          className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[4px] border px-2.5 text-[11.5px] font-semibold transition-colors ${
            showTeacherTools
              ? 'border-[#1F6F80] bg-[#EBE5DC] text-[#14201A]'
              : 'border-[#DDD9D0] bg-[#FFFFFF] text-[#5C655F] hover:border-[#1F6F80] hover:text-[#14201A]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">إعدادات</span>
        </button>

        <button
          type="button"
          onClick={handleExportPlanJson}
          title="تصدير بيانات الخطة"
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 text-[11.5px] font-medium text-[#14201A] hover:border-[#1F6F80] hover:text-[#1F6F80]"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden md:inline">تصدير</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode('sheet');
            setTimeout(() => window.print(), 80);
          }}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[4px] bg-[#1F6F80] px-3 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#175866]"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>طباعة الخطة</span>
        </button>
      </div>

      {/* On-Demand Collapsible Teacher Tools (Zero height when closed) */}
      {showTeacherTools && (
        <div className="no-print mb-3 grid grid-cols-1 gap-3 border-b border-[#DDD9D0] bg-[#FFFFFF] p-3 text-xs md:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11.5px] font-semibold text-[#14201A]">
              ملاحظة الأستاذ البيداغوجية (تظهر أعلى الخطة المطبوعة)
            </label>
            <textarea
              rows={3}
              value={teacherNote}
              onChange={(e) => setTeacherNote(e.target.value)}
              placeholder="مثال: التركيز على الإشارة عند القسمة على عدد سالب..."
              className="w-full rounded-[4px] border border-[#DDD9D0] bg-[#FAF9F6] p-2 text-xs text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11.5px] font-semibold text-[#14201A]">
              بيانات إتقان التلميذ
            </label>
            <textarea
              dir="ltr"
              rows={3}
              value={advancedJson}
              onChange={(e) => setAdvancedJson(e.target.value)}
              className="font-mono-math w-full rounded-[4px] border border-[#DDD9D0] bg-[#FAF9F6] p-2 text-[11px] text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
            />
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#5C655F]">
                {jsonStatus || `التلميذ النشط: ${studentName}`}
              </span>
              <button
                type="button"
                onClick={handleApplyAdvancedJson}
                className="rounded-[4px] bg-[#1F6F80] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#175866]"
              >
                تطبيق التعديلات
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Stratified Grade-Lane DAG Trajectory (Default View) */}
      {viewMode === 'trajectory' && (
        <div className="no-print mb-4">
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

      {/* Printable Editorial Plan Sheet (Flat Hairline Layout) */}
      {plan && (
        <article
          className={`print-only-full border border-[#DDD9D0] bg-[#FFFFFF] p-4 sm:p-5 ${
            viewMode === 'trajectory' ? 'hidden print:block' : ''
          }`}
        >
          {/* Compact Single-Block Plan Header & Inline Metrics */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DDD9D0] pb-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#1F6F80]">
                <bdi dir="ltr" className="font-mono-math">
                  {plan.target.id}
                </bdi>
                <span className="text-[#DDD9D0]">·</span>
                <span
                  className="inline-flex items-center rounded-[2px] px-1.5 py-0.5 text-[10.5px] font-bold"
                  style={
                    LEVEL_BADGE_STYLES[plan.target.g]
                      ? {
                          backgroundColor: LEVEL_BADGE_STYLES[plan.target.g].bg,
                          color: LEVEL_BADGE_STYLES[plan.target.g].text,
                        }
                      : { backgroundColor: '#EBE5DC', color: '#14201A' }
                  }
                >
                  {GRADE_LABELS_AR[plan.target.g] ?? plan.target.g}
                </span>
                <span className="text-[#DDD9D0]">·</span>
                <span className="text-[#5C655F]">{DOMAIN_META[plan.target.d]?.labelAr}</span>
              </div>
              <h2 className="mt-1 text-lg font-bold text-[#14201A]">
                {plan.target.name}
              </h2>
              <p className="mt-0.5 text-xs text-[#5C655F]">
                <MathText text={plan.target.desc} />
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[#5C655F]">
              <span>
                التلميذ: <strong className="text-[#14201A]">{studentName}</strong>
              </span>
              <span>
                المحطات:{' '}
                <strong className="font-mono-math text-[#14201A]">
                  {plan.activeCount}/{plan.totalChainCount}
                </strong>
              </span>
              <span>
                متقَنة:{' '}
                <strong className="font-mono-math text-[#228055]">
                  {plan.skippedCount}
                </strong>
              </span>
              <span>
                المدة:{' '}
                <strong className="font-mono-math text-[#1F6F80]">
                  {plan.totalMinutes} د
                </strong>
              </span>
            </div>
          </div>

          {teacherNote.trim() && (
            <div className="mt-3 border-r-2 border-[#1F6F80] bg-[#FAF9F6] px-3 py-2 text-xs leading-relaxed text-[#14201A]">
              <strong className="text-[#1F6F80]">ملاحظة الأستاذ: </strong>
              {teacherNote}
            </div>
          )}

          {/* True Vertical Hairline Stepper Timeline (One square = one skill) */}
          <div className="relative mt-4 mr-3 border-r border-[#DDD9D0] pr-5 sm:mr-4 sm:pr-6">
            {plan.nodes.map((station) => {
              const isTarget = station.role === 'target';
              const activeVisual = openVisual[station.skill.id] ?? null;
              const masteryPct =
                station.mastery != null ? Math.round(station.mastery * 100) : null;
              const gradeAccent = LEVEL_BADGE_STYLES[station.skill.g];

              return (
                <div
                  key={station.skill.id}
                  className={`print-break-avoid relative border-b border-[#DDD9D0] pb-4 pt-2 last:border-b-0 last:pb-0 ${
                    station.skipped ? 'opacity-60' : ''
                  }`}
                >
                  {/* Square Halmos Step Marker Sitting Directly on the Right Hairline Rail */}
                  <span
                    className={`font-mono-math absolute -right-[33px] top-2 flex h-6 w-6 items-center justify-center rounded-[2px] border text-[11px] font-bold sm:-right-[37px] ${
                      station.skipped
                        ? 'border-[#228055] bg-[#228055] text-white'
                        : isTarget
                        ? 'border-[#C8372D] bg-[#C8372D] text-white'
                        : 'border-[#1F6F80] bg-[#FFFFFF] text-[#1F6F80]'
                    }`}
                  >
                    {station.skipped ? <Check className="h-3.5 w-3.5" /> : station.depth}
                  </span>

                  {/* Station Header Row */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#5C655F]">
                        <span className="border border-[#DDD9D0] bg-[#FAF9F6] px-1.5 py-0.5 font-semibold text-[#14201A]">
                          {PHASE_LABELS_AR[station.phase]}
                        </span>
                        <bdi dir="ltr" className="font-mono-math font-bold text-[#1F6F80]">
                          {station.skill.id}
                        </bdi>
                        <span>·</span>
                        <bdi
                          dir="ltr"
                          className="rounded-[2px] px-1 py-0.5 text-[10px] font-bold"
                          style={
                            gradeAccent
                              ? { backgroundColor: gradeAccent.bg, color: gradeAccent.text }
                              : { backgroundColor: '#EBE5DC', color: '#14201A' }
                          }
                        >
                          {station.skill.g}
                        </bdi>
                        <span>·</span>
                        <span className="font-mono-math">{station.estimatedMinutes} د</span>
                        {masteryPct !== null && (
                          <>
                            <span>·</span>
                            <span
                              className={`font-mono-math font-bold ${
                                masteryPct >= 70
                                  ? 'text-[#228055]'
                                  : masteryPct >= 45
                                  ? 'text-[#1F6F80]'
                                  : 'text-[#C8372D]'
                              }`}
                            >
                              الإتقان: {masteryPct}%
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="mt-1.5 text-base font-bold text-[#14201A]">
                        {station.skill.name}
                        {isTarget && (
                          <span className="mr-2 text-xs font-semibold text-[#C8372D]">
                            (المهارة الهدف)
                          </span>
                        )}
                      </h3>
                    </div>

                    {/* Inline Station Actions (Hairline Buttons) */}
                    <div className="no-print flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleStationVisual(station.skill.id, 'meaning')}
                        className={`inline-flex h-7 items-center gap-1 rounded-[3px] border px-2 text-[11px] font-medium transition-colors ${
                          activeVisual === 'meaning'
                            ? 'border-[#1F6F80] bg-[#EBE5DC] text-[#14201A]'
                            : 'border-[#DDD9D0] bg-[#FFFFFF] text-[#5C655F] hover:border-[#1F6F80] hover:text-[#14201A]'
                        }`}
                      >
                        <Eye className="h-3 w-3" />
                        <span>المعنى البصري</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleStationVisual(station.skill.id, 'misconception')}
                        className={`inline-flex h-7 items-center gap-1 rounded-[3px] border px-2 text-[11px] font-medium transition-colors ${
                          activeVisual === 'misconception'
                            ? 'border-[#C8372D] bg-[#C8372D]/10 text-[#C8372D]'
                            : 'border-[#DDD9D0] bg-[#FFFFFF] text-[#5C655F] hover:border-[#C8372D] hover:text-[#C8372D]'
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
                        className="h-7 rounded-[3px] border border-[#DDD9D0] bg-[#FFFFFF] px-2 text-[11px] font-medium text-[#14201A] transition-colors hover:border-[#228055] hover:text-[#228055]"
                      >
                        {station.mastery != null && station.mastery >= 0.8
                          ? 'إعادة للمراجعة'
                          : 'تأكيد الإتقان ✓'}
                      </button>
                    </div>
                  </div>

                  {/* Description */}
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5C655F]">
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

                  {/* Station Activity Prompt (Hairline Border — Zero Nested Cards) */}
                  {!station.skipped && station.activities.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {station.activities.slice(0, 2).map((act, aIdx) => (
                        <div
                          key={aIdx}
                          className="border-r-2 border-[#DDD9D0] bg-[#FAF9F6] px-3 py-2 text-xs leading-relaxed"
                        >
                          <div className="font-semibold text-[#14201A]">
                            {act.kind}:{' '}
                            <span className="font-normal">
                              <MathText text={act.body} />
                            </span>
                          </div>
                          {act.hints.length > 0 && (
                            <details className="mt-1">
                              <summary className="cursor-pointer text-[11px] font-medium text-[#5C655F] hover:text-[#1F6F80]">
                                سلم التلميحات المتدرّج ({act.hints.length} خطوات)
                              </summary>
                              <ol className="mt-1 list-decimal space-y-0.5 pr-4 text-[11px] text-[#5C655F]">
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
                      <summary className="cursor-pointer text-[11px] font-semibold text-[#5C655F] hover:text-[#14201A]">
                        خطوات التنفيذ البيداغوجي ({station.steps.length} مراحل)
                      </summary>
                      <div className="mt-1.5 space-y-1 pr-3 text-[11px] text-[#5C655F]">
                        {station.steps.map((st, si) => (
                          <div key={si}>
                            <strong className="text-[#14201A]">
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
