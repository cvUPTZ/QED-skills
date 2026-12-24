import React, { useMemo, useState } from 'react';
import { Download, Printer, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  GRADE_LABELS_AR,
  GRADE_ORDER,
  STREAM_META,
  StreamCode,
} from '../lib/curriculum';
import {
  EXAM_MODE_LABELS_AR,
  ExamMode,
  generateExam,
} from '../lib/examEngine';
import { MathText } from './MathText';

interface ExamGeneratorViewProps {
  qaRevision: number;
  studentMastery: Record<string, number>;
  onApplyMasteryTemplate: (studentName: string, mastery: Record<string, number>) => void;
}

const DOMAIN_OPTIONS: Array<{ code: 'DOM-NUM' | 'DOM-GEO' | 'DOM-MEA' | 'DOM-DAT'; label: string }> = [
  { code: 'DOM-NUM', label: 'الأعداد والحساب' },
  { code: 'DOM-GEO', label: 'الفضاء والهندسة' },
  { code: 'DOM-MEA', label: 'المقادير والقياس' },
  { code: 'DOM-DAT', label: 'تنظيم المعطيات والدوال' },
];

const VARIANT_AR: Record<'A' | 'B' | 'C', string> = {
  A: 'أ',
  B: 'ب',
  C: 'ج',
};

function defaultPointsForGrade(g: string): number {
  return g.endsWith('AP') ? 10 : 20;
}

function defaultDurationForGrade(g: string, st: StreamCode): number {
  if (g.endsWith('AP')) return 45;
  if (g.endsWith('AM')) return g === '4AM' ? 120 : 60;
  if (g === '3AS') return STREAM_META[st]?.durationMin ?? 180;
  return 120;
}

export const ExamGeneratorView: React.FC<ExamGeneratorViewProps> = ({
  qaRevision,
  studentMastery,
  onApplyMasteryTemplate,
}) => {
  const [grade, setGrade] = useState<string>('4AM');
  const [stream, setStream] = useState<StreamCode>('SE');
  const [mode, setMode] = useState<ExamMode>('exam-sim');
  const [totalPoints, setTotalPoints] = useState<number>(20);
  const [numItems, setNumItems] = useState<number>(4);
  const [durationMin, setDurationMin] = useState<number>(120);
  const [selectedDomain, setSelectedDomain] = useState<'ALL' | 'DOM-NUM' | 'DOM-GEO' | 'DOM-MEA' | 'DOM-DAT'>('ALL');
  const [variantLabel, setVariantLabel] = useState<'A' | 'B' | 'C'>('A');
  const [useParametric, setUseParametric] = useState<boolean>(true);
  const [includeIngested, setIncludeIngested] = useState<boolean>(true);
  const [allowDraftPreview, setAllowDraftPreview] = useState<boolean>(false);
  const [sheetView, setSheetView] = useState<'student' | 'teacher'>('student');
  const [seedNonce, setSeedNonce] = useState<number>(0);

  // Conditional Student Mastery JSON editor for reassessment / retention modes
  const [customMasteryText, setCustomMasteryText] = useState<string>(() =>
    JSON.stringify(studentMastery, null, 2)
  );
  const [masteryNotice, setMasteryNotice] = useState<string | null>(null);

  const handleGradeSelect = (nextGrade: string) => {
    setGrade(nextGrade);
    setTotalPoints(defaultPointsForGrade(nextGrade));
    setDurationMin(defaultDurationForGrade(nextGrade, stream));
  };

  const handleStreamSelect = (nextStream: StreamCode) => {
    setStream(nextStream);
    if (grade === '3AS') {
      setDurationMin(defaultDurationForGrade('3AS', nextStream));
    }
  };

  const cycleVariant = () => {
    setVariantLabel((v) => (v === 'A' ? 'B' : v === 'B' ? 'C' : 'A'));
    setUseParametric(true);
  };

  const activeMastery = useMemo(() => {
    if (mode !== 'reassessment' && mode !== 'retention') return studentMastery;
    try {
      const parsed = JSON.parse(customMasteryText);
      const map = parsed?.mastery && typeof parsed.mastery === 'object' ? parsed.mastery : parsed;
      if (map && typeof map === 'object') return map as Record<string, number>;
    } catch {
      // fallback to active student mastery
    }
    return studentMastery;
  }, [mode, customMasteryText, studentMastery]);

  const result = useMemo(() => {
    void qaRevision;
    void seedNonce;
    return generateExam({
      grade,
      stream: grade === '3AS' ? stream : 'ALL',
      mode,
      totalPoints,
      numItems,
      durationMin,
      domains:
        selectedDomain === 'ALL'
          ? ['DOM-NUM', 'DOM-GEO', 'DOM-MEA', 'DOM-DAT']
          : [selectedDomain],
      allowDraftPreview,
      includeIngested,
      useParametricVariants: useParametric,
      variantLabel,
      studentMastery: activeMastery,
    });
  }, [
    qaRevision,
    seedNonce,
    grade,
    stream,
    mode,
    totalPoints,
    numItems,
    durationMin,
    selectedDomain,
    allowDraftPreview,
    includeIngested,
    useParametric,
    variantLabel,
    activeMastery,
  ]);

  const handleExportMasteryJson = () => {
    if (!result.ok) return;
    const blob = new Blob([JSON.stringify(result.exam.masteryExportTemplate, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${result.exam.examId}-mastery-template.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendToUniverse = () => {
    if (!result.ok) return;
    const tpl = result.exam.masteryExportTemplate;
    const filled: Record<string, number> = {};
    Object.keys(tpl.mastery).forEach((sid, idx) => {
      filled[sid] = idx % 2 === 0 ? 0.85 : 0.4;
    });
    onApplyMasteryTemplate(`نتائج ${result.exam.examId}`, filled);
    setMasteryNotice('تم تحميل قالب نتائج هذا الامتحان في خريطة إتقان التلميذ.');
  };

  return (
    <section className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
      {/* Header */}
      <div className="no-print mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-[#E2DDD2] pb-4 dark:border-[#242C40]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#17161B] sm:text-2xl dark:text-[#F3F4F6]">
            مولّد الامتحانات الرسمية والتصحيح النموذجي
          </h1>
          <p className="mt-0.5 text-xs text-[#64606E] sm:text-sm dark:text-[#94A3B8]">
            مواضيع مطابقة للهيكلة الجزائرية (1AP → 3AS BAC) مع بوابة النشر البيداغوجية وتوليد النسخ البديلة أ / ب / ج
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={cycleVariant}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#17161B] hover:border-[#25788C] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>نسخة بديلة (أ ← ب ← ج)</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={!result.ok}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#25788C] px-4 text-xs font-semibold text-white hover:bg-[#571989] disabled:opacity-40 dark:bg-[#62C3D8] dark:text-[#0A0E1A]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>طباعة الورقة (A4)</span>
          </button>
        </div>
      </div>

      {/* Blueprint Controls Panel (Clean flat dividers) */}
      <div className="no-print mb-6 rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-4 sm:p-5 dark:border-[#242C40] dark:bg-[#111624]">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Grade */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#64606E] dark:text-[#94A3B8]">
              المستوى الدراسي
            </label>
            <select
              value={grade}
              onChange={(e) => handleGradeSelect(e.target.value)}
              className="h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-2.5 text-xs font-medium text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
            >
              {GRADE_ORDER.map((g) => (
                <option key={g} value={g}>
                  {g} · {GRADE_LABELS_AR[g]}
                </option>
              ))}
            </select>
          </div>

          {/* Stream (3AS) OR Domain */}
          {grade === '3AS' ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#64606E] dark:text-[#94A3B8]">
                الشعبة (البكالوريا)
              </label>
              <select
                value={stream}
                onChange={(e) => handleStreamSelect(e.target.value as StreamCode)}
                className="h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-2.5 text-xs font-medium text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
              >
                {(['SE', 'M', 'TM', 'GE', 'LP'] as StreamCode[]).map((st) => (
                  <option key={st} value={st}>
                    {STREAM_META[st].labelAr} (معامل {STREAM_META[st].coeff})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#64606E] dark:text-[#94A3B8]">
                الميدان الرياضي
              </label>
              <select
                value={selectedDomain}
                onChange={(e) =>
                  setSelectedDomain(
                    e.target.value as 'ALL' | 'DOM-NUM' | 'DOM-GEO' | 'DOM-MEA' | 'DOM-DAT'
                  )
                }
                className="h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-2.5 text-xs font-medium text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
              >
                <option value="ALL">جميع الميادين الأربعة</option>
                {DOMAIN_OPTIONS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Exam Mode */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#64606E] dark:text-[#94A3B8]">
              نمط التقويم
            </label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as ExamMode)}
              className="h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-2.5 text-xs font-medium text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
            >
              {(Object.keys(EXAM_MODE_LABELS_AR) as ExamMode[]).map((m) => (
                <option key={m} value={m}>
                  {EXAM_MODE_LABELS_AR[m]}
                </option>
              ))}
            </select>
          </div>

          {/* Points & Item Count */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#64606E] dark:text-[#94A3B8]">
                سلم التنقيط
              </label>
              <select
                value={totalPoints}
                onChange={(e) => setTotalPoints(Number(e.target.value))}
                className="font-mono-math h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-2 text-xs font-bold text-[#17161B] dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
              >
                <option value={10}>/ 10 نقاط</option>
                <option value={20}>/ 20 نقطة</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#64606E] dark:text-[#94A3B8]">
                عدد التمارين
              </label>
              <select
                value={numItems}
                onChange={(e) => setNumItems(Number(e.target.value))}
                className="font-mono-math h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-2 text-xs font-bold text-[#17161B] dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
              >
                {[3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} تمارين
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Second row: switches + Generate CTA */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFEAE0] pt-3.5 dark:border-[#1E2436]">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#17161B] dark:text-[#E6E9F0]">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={useParametric}
                onChange={(e) => setUseParametric(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#25788C]"
              />
              <span>تمارين بارامترية (النموذج {VARIANT_AR[variantLabel]})</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={includeIngested}
                onChange={(e) => setIncludeIngested(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#25788C]"
              />
              <span>تضمين البنك المستورد (1AP–5AP)</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#B42318] dark:text-[#F87171]">
              <input
                type="checkbox"
                checked={allowDraftPreview}
                onChange={(e) => setAllowDraftPreview(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#B42318]"
              />
              <span>معاينة المسودات للأستاذ (مع علامة مائية)</span>
            </label>
          </div>

          <button
            type="button"
            onClick={() => setSeedNonce((n) => n + 1)}
            className="h-9 rounded-md bg-[#25788C] px-4 text-xs font-semibold text-white hover:bg-[#571989] dark:bg-[#62C3D8] dark:text-[#0A0E1A]"
          >
            توليد الامتحان والتصحيح النموذجي
          </button>
        </div>

        {/* Conditional Student Mastery JSON editor for reassessment / retention */}
        {(mode === 'reassessment' || mode === 'retention') && (
          <div className="mt-4 border-t border-[#EFEAE0] pt-3 dark:border-[#1E2436]">
            <label className="mb-1 block text-xs font-semibold text-[#25788C] dark:text-[#62C3D8]">
              ملف إتقان التلميذ (يُستخدم لاستهداف المهارات الضعيفة في إعادة التقويم أو المتقنة في فحص الاحتفاظ)
            </label>
            <textarea
              dir="ltr"
              rows={3}
              value={customMasteryText}
              onChange={(e) => setCustomMasteryText(e.target.value)}
              className="font-mono-math w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] p-2 text-[11px] text-[#17161B] dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#E6E9F0]"
            />
          </div>
        )}
      </div>

      {/* Publication Gate Error State */}
      {!result.ok && (
        <div className="rounded-lg border border-[#B42318]/40 bg-[#FFFFFF] p-6 text-center dark:border-[#F87171]/40 dark:bg-[#111624]">
          <ShieldAlert className="mx-auto mb-2 h-6 w-6 text-[#B42318] dark:text-[#F87171]" />
          <p className="text-sm font-semibold text-[#17161B] dark:text-[#F3F4F6]">{result.error}</p>
        </div>
      )}

      {/* Generated A4 Exam Sheet & Teacher Key */}
      {result.ok && (
        <>
          {/* Sheet Switcher & Audit Summary Strip */}
          <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSheetView('student')}
                className={`h-9 rounded-md px-3.5 text-xs font-semibold transition-colors ${
                  sheetView === 'student'
                    ? 'bg-[#25788C] text-white dark:bg-[#62C3D8] dark:text-[#0A0E1A]'
                    : 'border border-[#E2DDD2] bg-[#FFFFFF] text-[#17161B] hover:border-[#25788C] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#E6E9F0]'
                }`}
              >
                ورقة التلميذ (A4)
              </button>
              <button
                type="button"
                onClick={() => setSheetView('teacher')}
                className={`h-9 rounded-md px-3.5 text-xs font-semibold transition-colors ${
                  sheetView === 'teacher'
                    ? 'bg-[#25788C] text-white dark:bg-[#62C3D8] dark:text-[#0A0E1A]'
                    : 'border border-[#E2DDD2] bg-[#FFFFFF] text-[#17161B] hover:border-[#25788C] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#E6E9F0]'
                }`}
              >
                التصحيح النموذجي وسلّم التنقيط
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[#64606E] dark:text-[#94A3B8]">
              <span>
                مجموع النقاط:{' '}
                <strong className="font-mono-math text-[#2D6A4F] dark:text-[#6EE7B7]">
                  {result.exam.audit.pointSum}/{result.exam.audit.targetPoints} ✓
                </strong>
              </span>
              <span>
                المهارات: <strong className="font-mono-math">{result.exam.audit.skillsCoveredCount}</strong>
              </span>
              <button
                type="button"
                onClick={handleExportMasteryJson}
                className="inline-flex items-center gap-1 font-medium text-[#25788C] hover:underline dark:text-[#62C3D8]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>قالب الإتقان JSON</span>
              </button>
              <button
                type="button"
                onClick={handleSendToUniverse}
                className="font-medium text-[#25788C] hover:underline dark:text-[#62C3D8]"
              >
                تطبيق على الخريطة
              </button>
            </div>
          </div>

          {masteryNotice && (
            <p className="no-print mb-3 text-xs font-semibold text-[#2D6A4F] dark:text-[#6EE7B7]">
              {masteryNotice}
            </p>
          )}

          {/* PHYSICAL WHITE A4 EXAM PAPER — ALWAYS CRISP PAPER (#FFFDF8) & BLACK INK (#111111) */}
          <article className="print-only-full qed-paper-sheet relative overflow-hidden rounded-lg border border-[#D8D2C5] bg-[#FFFDF8] p-7 text-[#111111] shadow-sm sm:p-10">
            {/* Watermark if unreviewed drafts are included */}
            {result.exam.audit.watermarkAr && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                <span className="-rotate-25 select-none border-4 border-[#B42318]/20 px-6 py-2 text-2xl font-bold text-[#B42318]/18">
                  {result.exam.audit.watermarkAr}
                </span>
              </div>
            )}

            {/* Official Algerian School Header */}
            <header className="relative z-10 text-center">
              <p className="text-xs font-semibold tracking-wide text-[#333333]">
                الجمهورية الجزائرية الديمقراطية الشعبية · وزارة التربية الوطنية
              </p>

              {/* 3-Column Bordered Algerian Exam Meta Bar */}
              <div className="mt-3 grid grid-cols-3 border border-[#111111] text-xs font-semibold">
                <div className="border-l border-[#111111] px-2 py-2">
                  {result.exam.meta.gradeAr}
                  {result.exam.meta.streamAr ? ` · ${result.exam.meta.streamAr}` : ''}
                  {result.exam.meta.coeff ? ` (المعامل ${result.exam.meta.coeff})` : ''}
                </div>
                <div className="border-l border-[#111111] px-2 py-2">
                  المدة: <span className="font-mono-math">{result.exam.meta.durationMin}</span> دقيقة
                </div>
                <div className="px-2 py-2">
                  العلامة:{' '}
                  <span className="font-mono-math">
                    ....... / {result.exam.meta.totalPoints}
                  </span>
                </div>
              </div>

              {/* Official Title Banner */}
              <div className="mt-3 border-y-2 border-[#111111] py-2.5">
                <h2 className="text-lg font-bold text-[#111111]">
                  {sheetView === 'student'
                    ? `${result.exam.meta.modeAr} في مادة الرياضيات (النموذج ${
                        VARIANT_AR[variantLabel]
                      })`
                    : `التصحيح النموذجي وسلّم التنقيط — ${result.exam.meta.gradeAr} (النموذج ${
                        VARIANT_AR[variantLabel]
                      })`}
                </h2>
              </div>

              {sheetView === 'student' && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-4 border-b border-[#D8D2C5] pb-3 text-xs text-[#333333]">
                  <span>اللقب والاسم: ............................................................</span>
                  <span>القسم: ....................</span>
                  <span>التاريخ: ....................</span>
                </div>
              )}
            </header>

            {/* Exercises Body — Clean Editorial Typography, NO Empty Dashed Boxes */}
            <div className="relative z-10 mt-6 divide-y divide-[#D8D2C5]">
              {result.exam.exercises.map((ex) => (
                <div key={ex.id} className="print-break-avoid py-5 first:pt-1">
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="text-base font-bold text-[#111111]">
                      {ex.labelAr}
                      {sheetView === 'teacher' && (
                        <span className="font-mono-math mr-2 text-xs font-normal text-[#555555]">
                          [{ex.id}]
                        </span>
                      )}
                    </h3>
                    <span className="font-mono-math shrink-0 text-sm font-bold text-[#111111]">
                      ({ex.points} {ex.points === 1 ? 'نقطة' : 'نقاط'})
                    </span>
                  </div>

                  <p className="mt-2 text-sm leading-8 text-[#111111]">
                    <MathText text={ex.prompt} />
                  </p>

                  {/* Teacher Key Details */}
                  {sheetView === 'teacher' && (
                    <div className="mt-3 space-y-1.5 border-t border-dashed border-[#CFC9BC] pt-2.5 text-xs leading-relaxed text-[#222222]">
                      <div>
                        <strong className="text-[#2D6A4F]">الإجابة النموذجية: </strong>
                        <MathText text={ex.expected} />
                      </div>
                      <div>
                        <strong className="text-[#111111]">معيار التنقيط: </strong>
                        <span>{ex.rubricText}</span>
                      </div>
                      {ex.distractorNote && (
                        <div className="text-[#B42318]">
                          <strong>الخطأ الشائع المتوقَّع: </strong>
                          <MathText text={ex.distractorNote} />
                        </div>
                      )}
                      <div className="text-[11px] text-[#555555]">
                        <strong>المهارات المقاسة: </strong>
                        {ex.skills.map((s) => `${s.id} (${s.name})`).join(' · ')}
                        {ex.prereqs.length > 0 && (
                          <span className="mr-3">
                            <strong>السوابق: </strong>
                            <span className="font-mono-math">{ex.prereqs.slice(0, 4).join(', ')}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Official Paper Footer */}
            <footer className="relative z-10 mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-[#111111] pt-3 text-[11px] text-[#444444]">
              <span className="font-semibold">QED · وهو المطلوب إثباته · بالتوفيق للجميع</span>
              <span className="font-mono-math">
                {result.exam.examId} · {result.exam.generatedAt}
              </span>
            </footer>
          </article>
        </>
      )}
    </section>
  );
};
