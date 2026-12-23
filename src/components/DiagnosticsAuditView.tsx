import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpLeft,
  CheckCircle2,
  Download,
  Image as ImageIcon,
  Printer,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import diagnosticQcmRaw from '../data/diagnosticQcm.json';
import primaryRemediationRaw from '../data/primaryRemediation.json';
import { EDITORIAL_POSTER_SVG } from '../data/editorialPosterSvg';
import {
  PRIMARY_AUDIT_DOCS,
  PRIMARY_AUDIT_SUMMARY,
  PRIMARY_CORRECTION_ACTIONS,
  PRIMARY_RUBRIC_AXES,
  PRIMARY_STEP_MAP,
  STEP_NODE_NAMES,
} from '../data/primaryAudit';
import { MathText } from './MathText';

interface DiagnosticQcmItem {
  id: string;
  grade: '1AM' | '2AM' | '3AM' | '4AM';
  gradeLabelAr: string;
  number: number;
  skill: string;
  prereq: string;
  promptHtml: string;
  svg: string | null;
  options: Array<{ id: string; html: string }>;
  correct: string;
  proofHtml: string;
  distractors: Array<{ id: string; noteHtml: string }>;
}

interface RemediationExercise {
  id: string;
  activity_type: string;
  prompt_ar: string;
  expected_ar: string;
  sympy_verified: boolean;
  gate: string;
  prompt_figure_svg?: string;
  solution_figure_svg?: string;
}

interface RemediationEntry {
  entry_index: number;
  grade: string;
  misconception_id: string;
  target_skills: string[];
  title_ar: string;
  diagnostic_probe: {
    prompt_ar: string;
    decision_rule_ar: string;
    gate: string;
  };
  learning_plan: Array<{
    phase: number;
    label_ar: string;
    action_ar: string;
  }>;
  suggested_exercises: RemediationExercise[];
}

const QCM_ITEMS = diagnosticQcmRaw as DiagnosticQcmItem[];
const REM_ENTRIES = (
  primaryRemediationRaw as { remediation_entries: RemediationEntry[] }
).remediation_entries;

import { DiagnosticsSubTab } from './AppSidebar';

interface DiagnosticsAuditViewProps {
  subTab: DiagnosticsSubTab;
  onOpenLearningPath: (skillId: string) => void;
}

export const DiagnosticsAuditView: React.FC<DiagnosticsAuditViewProps> = ({
  subTab,
  onOpenLearningPath,
}) => {
  const [posterExporting, setPosterExporting] = useState<boolean>(false);

  const handleDownloadPosterSvg = () => {
    const blob = new Blob([EDITORIAL_POSTER_SVG], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'qed-primary-cycle-1ap-5ap-editorial-poster-v3.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPosterPng = () => {
    setPosterExporting(true);
    try {
      const svgBlob = new Blob([EDITORIAL_POSTER_SVG], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 3200;
        canvas.height = 2080;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FAF8F3';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((pngBlob) => {
            if (pngBlob) {
              const pngUrl = URL.createObjectURL(pngBlob);
              const a = document.createElement('a');
              a.href = pngUrl;
              a.download = 'qed-primary-cycle-1ap-5ap-editorial-poster-v3-2x.png';
              a.click();
              URL.revokeObjectURL(pngUrl);
            }
            setPosterExporting(false);
          }, 'image/png');
        } else {
          setPosterExporting(false);
        }
        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        setPosterExporting(false);
      };
      img.src = url;
    } catch {
      setPosterExporting(false);
    }
  };

  // QCM state
  const [qcmGrade, setQcmGrade] = useState<'1AM' | '2AM' | '3AM' | '4AM'>('4AM');
  const [qcmMode, setQcmMode] = useState<'interactive' | 'student' | 'teacher'>('interactive');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [graded, setGraded] = useState<boolean>(false);

  // Audit interactive errata comparator state
  const [showFixedErrata, setShowFixedErrata] = useState<boolean>(false);

  // Remediation state
  const [remGrade, setRemGrade] = useState<string>('ALL');
  const [showSolutionSvg, setShowSolutionSvg] = useState<Record<string, boolean>>({});

  // Step-map interactive highlight state
  const [highlightedStepCode, setHighlightedStepCode] = useState<string | null>(null);

  const gradeQcms = useMemo(
    () => QCM_ITEMS.filter((q) => q.grade === qcmGrade),
    [qcmGrade]
  );

  const qcmScore = useMemo(() => {
    let correct = 0;
    let answered = 0;
    for (const q of gradeQcms) {
      if (answers[q.id]) {
        answered++;
        if (answers[q.id] === q.correct) correct++;
      }
    }
    return { correct, answered, total: gradeQcms.length };
  }, [gradeQcms, answers]);

  const filteredRem = useMemo(
    () =>
      remGrade === 'ALL'
        ? REM_ENTRIES
        : REM_ENTRIES.filter((r) => r.grade === remGrade),
    [remGrade]
  );

  const stepCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const g of PRIMARY_STEP_MAP) {
      for (const s of g.steps) {
        map[s.code] = (map[s.code] ?? 0) + 1;
      }
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, []);

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
      {/* Single Clean Section Header (Sub-navigation lives in the Sidebar) */}
      <div className="no-print mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-[#E2DDD2] pb-4 dark:border-[#242C40]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#17161B] sm:text-2xl dark:text-[#F3F4F6]">
            {subTab === 'qcm'
              ? 'الاختبارات التشخيصية QCM (1AM–4AM)'
              : subTab === 'poster'
              ? 'اللوحة المعمارية التحريرية (Poster v3)'
              : subTab === 'audit'
              ? 'تقرير تحكيم الطور الابتدائي (1AP–5AP)'
              : subTab === 'remediation'
              ? 'دليل المعالجة والأخطاء الشائعة (10 عوائق)'
              : 'خريطة الخطوات العمودية (1AP–5AP)'}
          </h1>
          <p className="mt-0.5 text-xs text-[#64606E] dark:text-[#94A3B8]">
            {subTab === 'qcm'
              ? '24 سؤالاً تشخيصياً مع فرضيات الخطأ لكل مشتّت وأوراق A4 للطباعة'
              : subTab === 'poster'
              ? 'ملصق متجهي 1600×1040 يوثّق البنية رباعية الطبقات ومؤشرات التحكيم'
              : subTab === 'audit'
              ? 'تحليل 10 فروض واختبارات حقيقية وفق شبكة تحكيم من 7 محاور (35 نقطة)'
              : subTab === 'remediation'
              ? '10 مسابير تشخيصية وخطط معالجة ثلاثية المراحل مع 20 تمريناً مُتحقّقاً'
              : 'التدرّج الطولي للعمليات والمهارات عبر 61 خطوة من 1AP إلى 5AP'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#17161B] hover:border-[#6C22A6] hover:text-[#6C22A6] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>طباعة الورقة A4</span>
        </button>
      </div>

      {/* ================= SUB-TAB: EDITORIAL ARCHITECTURAL POSTER v3 ================= */}
      {subTab === 'poster' && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DDD2] pb-3 dark:border-[#242C40]">
            <div>
              <h2 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                اللوحة المعمارية التحريرية — دورة الطور الابتدائي (1AP — 5AP)
              </h2>
              <p className="mt-0.5 text-xs text-[#64606E] dark:text-[#94A3B8]">
                ملصق متجهي بدقة 1600×1040 يوثّق خط الإنتاج رباعي الطبقات، مؤشرات التحكيم (10 وثائق)، وخريطة المعالجة
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadPosterSvg}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#17161B] hover:border-[#6C22A6] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>تحميل SVG</span>
              </button>
              <button
                type="button"
                onClick={handleExportPosterPng}
                disabled={posterExporting}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#6C22A6] px-3.5 text-xs font-semibold text-white hover:bg-[#571989] disabled:opacity-50 dark:bg-[#B779FF] dark:text-[#0A0E1A]"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>{posterExporting ? 'جاري التصدير...' : 'تصدير PNG (2x)'}</span>
              </button>
            </div>
          </div>

          <div className="print-only-full overflow-x-auto rounded-lg border border-[#D8D2C5] bg-[#FAF8F3] p-2 sm:p-4">
            <div
              className="qed-embedded-svg mx-auto min-w-[780px] max-w-[1600px]"
              dangerouslySetInnerHTML={{ __html: EDITORIAL_POSTER_SVG }}
            />
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 1: 1AM-4AM DIAGNOSTIC QCM ================= */}
      {subTab === 'qcm' && (
        <div>
          <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['1AM', '2AM', '3AM', '4AM'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setQcmGrade(g);
                    setGraded(false);
                  }}
                  className={`font-mono-math h-8 rounded-md border px-3 text-xs font-semibold transition-colors ${
                    qcmGrade === g
                      ? 'border-[#17161B] bg-[#17161B] text-white dark:border-[#F3F4F6] dark:bg-[#F3F4F6] dark:text-[#0E1015]'
                      : 'border-[#E4DFD4] bg-[#FFFFFF] text-[#17161B] dark:border-[#252A36] dark:bg-[#151821] dark:text-[#F3F4F6]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <div className="flex items-center rounded-md border border-[#E4DFD4] bg-[#FFFFFF] p-0.5 dark:border-[#252A36] dark:bg-[#151821]">
              {(
                [
                  ['interactive', 'اختبار تفاعلي'],
                  ['student', 'ورقة التلميذ A4'],
                  ['teacher', 'مفتاح الأستاذ'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setQcmMode(m)}
                  className={`h-8 shrink-0 whitespace-nowrap rounded px-3 text-xs font-medium ${
                    qcmMode === m
                      ? 'bg-[#6C22A6] text-white dark:bg-[#B779FF] dark:text-[#0E1015]'
                      : 'text-[#64606E] hover:text-[#17161B] dark:text-[#9CA3AF]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {qcmMode !== 'teacher' ? (
            <article
              className={`print-only-full mx-auto max-w-[880px] rounded-lg border p-6 sm:p-8 ${
                qcmMode === 'student'
                  ? 'qed-paper-sheet border-[#D8D2C5] bg-[#FFFDF8] text-[#111111]'
                  : 'border-[#E2DDD2] bg-[#FFFFFF] dark:border-[#242C40] dark:bg-[#111624]'
              }`}
            >
              <header
                className={`border-b-2 pb-3.5 ${
                  qcmMode === 'student'
                    ? 'border-[#111111]'
                    : 'border-[#17161B] dark:border-[#E5E7EB]'
                }`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-base font-bold sm:text-lg">
                    اختبار تشخيصي (QCM) — {gradeQcms[0]?.gradeLabelAr}
                  </h2>
                  <span className="font-mono-math text-xs font-semibold">
                    {qcmGrade} · 30 د · 6 QCM
                  </span>
                </div>
                {qcmMode === 'student' ? (
                  <div className="mt-2.5 flex flex-wrap justify-between gap-3 text-xs text-[#333333]">
                    <span>الاسم واللقب: ............................................</span>
                    <span>القسم: ................</span>
                    <span>التاريخ: ...../...../2026</span>
                  </div>
                ) : (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64606E] dark:text-[#9CA3AF]">
                    <span>اختر إجابة واحدة لكل سؤال ثم اضغط على «تصحيح وتشخيص الفجوات» لكشف فرضيات الخطأ.</span>
                    {graded && (
                      <span className="font-mono-math font-bold text-[#6C22A6] dark:text-[#C084FC]">
                        النتيجة: {qcmScore.correct} / {qcmScore.total}
                      </span>
                    )}
                  </div>
                )}
              </header>

              <div className={`mt-4 divide-y ${qcmMode === 'student' ? 'divide-[#D8D2C5]' : 'divide-[#EFEAE0] dark:divide-[#252A36]'}`}>
                {gradeQcms.map((q) => {
                  const chosen = answers[q.id];
                  const isCorrect = chosen === q.correct;
                  const wrongDistractor = q.distractors.find((d) => d.id === chosen);
                  const isPaper = qcmMode === 'student';

                  return (
                    <div key={q.id} className="print-break-avoid py-4">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className={isPaper ? 'font-bold text-[#111111]' : 'font-bold text-[#17161B] dark:text-[#F3F4F6]'}>
                          س{q.number}.
                        </span>
                        <span className={isPaper ? 'font-mono-math text-[#555555]' : 'font-mono-math text-[#64606E] dark:text-[#9CA3AF]'}>
                          {q.skill} · متطلب ← {q.prereq}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div
                          className={`flex-1 text-sm leading-7 ${isPaper ? 'text-[#111111]' : 'text-[#17161B] dark:text-[#E5E7EB]'}`}
                          dangerouslySetInnerHTML={{ __html: q.promptHtml }}
                        />
                        {q.svg && (
                          <div
                            className={`qed-embedded-svg qed-qcm-svg shrink-0 rounded border p-1.5 ${
                              isPaper
                                ? 'border-[#D8D2C5] bg-[#FFFFFF]'
                                : 'border-[#E4DFD4] bg-[#FAF8F3] dark:border-[#252A36] dark:bg-[#0E1015]'
                            }`}
                            dangerouslySetInnerHTML={{ __html: q.svg }}
                          />
                        )}
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2" dir="ltr">
                        {q.options.map((opt) => {
                          const selected = chosen === opt.id;
                          let styleCls = isPaper
                            ? 'border-[#111111]/40 bg-[#FFFFFF] text-[#111111]'
                            : 'border-[#E4DFD4] bg-[#FAF8F3] text-[#17161B] hover:border-[#6C22A6] dark:border-[#252A36] dark:bg-[#0E1015] dark:text-[#F3F4F6]';
                          if (qcmMode === 'interactive' && graded) {
                            if (opt.id === q.correct) {
                              styleCls =
                                'border-[#7C3AED] bg-[#7C3AED]/10 text-[#7C3AED] dark:border-[#C9A0F0] dark:text-[#C9A0F0]';
                            } else if (selected && !isCorrect) {
                              styleCls =
                                'border-[#B42318] bg-[#B42318]/10 text-[#B42318] dark:border-[#F87171] dark:text-[#F87171]';
                            }
                          } else if (selected && qcmMode === 'interactive') {
                            styleCls =
                              'border-[#6C22A6] bg-[#6C22A6]/10 text-[#6C22A6] dark:border-[#B779FF] dark:text-[#C084FC]';
                          }

                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={qcmMode === 'student'}
                              onClick={() => {
                                if (qcmMode !== 'interactive') return;
                                setAnswers((prev) => ({ ...prev, [q.id]: opt.id }));
                                setGraded(false);
                              }}
                              className={`flex items-center gap-2.5 rounded-md border px-3 py-2 text-left text-xs transition-colors ${styleCls}`}
                            >
                              <span className="font-mono-math font-bold">{opt.id}</span>
                              <span dangerouslySetInnerHTML={{ __html: opt.html }} />
                            </button>
                          );
                        })}
                      </div>

                      {/* Live misconception feedback after grading */}
                      {qcmMode === 'interactive' && graded && (
                        <div className="mt-3 rounded-md border border-[#E4DFD4] bg-[#FAF8F3] p-3 text-xs dark:border-[#252A36] dark:bg-[#0E1015]">
                          {isCorrect ? (
                            <div className="flex items-start gap-2 text-[#7C3AED] dark:text-[#C9A0F0]">
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                              <div>
                                <strong>إجابة صحيحة ({q.correct}).</strong>{' '}
                                <span dangerouslySetInnerHTML={{ __html: q.proofHtml }} />
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              <div className="flex items-start gap-2 text-[#B42318] dark:text-[#F87171]">
                                <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                <div>
                                  <strong>
                                    {chosen ? `اخترت ${chosen} — فرضية الخطأ:` : 'لم تتم الإجابة —'}
                                  </strong>{' '}
                                  {wrongDistractor ? (
                                    <span
                                      dangerouslySetInnerHTML={{ __html: wrongDistractor.noteHtml }}
                                    />
                                  ) : (
                                    <span>الصواب هو الخيار {q.correct}.</span>
                                  )}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[#64606E] dark:text-[#9CA3AF]">
                                <span>
                                  البرهان:{' '}
                                  <span dangerouslySetInnerHTML={{ __html: q.proofHtml }} />
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onOpenLearningPath(q.skill)}
                                  className="inline-flex items-center gap-1 font-semibold text-[#6C22A6] hover:underline dark:text-[#C084FC]"
                                >
                                  <span>فتح مسار المعالجة لـ {q.skill}</span>
                                  <ArrowUpLeft className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {qcmMode === 'interactive' && (
                <div className="no-print mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4DFD4] pt-4 dark:border-[#252A36]">
                  <span className="text-xs text-[#64606E] dark:text-[#9CA3AF]">
                    أجبت عن{' '}
                    <strong className="font-mono-math text-[#17161B] dark:text-[#F3F4F6]">
                      {qcmScore.answered}/{qcmScore.total}
                    </strong>{' '}
                    أسئلة
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...answers };
                        for (const q of gradeQcms) delete next[q.id];
                        setAnswers(next);
                        setGraded(false);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E4DFD4] px-3 text-xs font-medium text-[#17161B] hover:bg-[#F3EFE6] dark:border-[#252A36] dark:text-[#F3F4F6]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>إعادة المحاولة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGraded(true)}
                      className="h-9 rounded-md bg-[#6C22A6] px-4 text-xs font-semibold text-white hover:bg-[#571A87] dark:bg-[#B779FF] dark:text-[#0E1015]"
                    >
                      تصحيح وتشخيص الفجوات
                    </button>
                  </div>
                </div>
              )}
            </article>
          ) : (
            /* Teacher Diagnostic Key Sheet — Always crisp white A4 paper */
            <article className="print-only-full qed-paper-sheet mx-auto max-w-[920px] rounded-lg border border-[#D8D2C5] bg-[#FFFDF8] p-6 text-[#111111] sm:p-8">
              <header className="border-b-2 border-[#111111] pb-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-base font-bold text-[#111111] sm:text-lg">
                    مفتاح التشخيص — {gradeQcms[0]?.gradeLabelAr}
                  </h2>
                  <span className="font-mono-math text-xs font-semibold text-[#111111]">
                    {qcmGrade} · TEACHER KEY
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#444444]">
                  قرينة خطأ أولية وليست حكماً نهائياً؛ يُؤكَّد بمسبار إضافي قبل توجيه المعالجة. والتحقق الرمزي ومراجعة المحتوى لا يُعدّان بديلاً عن التحقق السيكومتري الميداني.
                </p>
              </header>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-right text-xs text-[#111111]">
                  <thead>
                    <tr className="border-b border-[#111111] text-[#333333]">
                      <th className="w-10 py-2 font-semibold">س</th>
                      <th className="w-28 py-2 font-semibold">المهارة والمتطلب</th>
                      <th className="w-14 py-2 text-center font-semibold">الحل</th>
                      <th className="py-2 font-semibold">البرهان ومشتّتات فرضيات الخطأ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D8D2C5]">
                    {gradeQcms.map((q) => (
                      <tr key={q.id} className="align-top">
                        <td className="font-mono-math py-3 font-semibold text-[#111111]">{q.number}</td>
                        <td className="font-mono-math py-3">
                          <div className="font-semibold text-[#6C22A6]">
                            {q.skill}
                          </div>
                          <div className="text-[11px] text-[#555555]">
                            ← {q.prereq}
                          </div>
                        </td>
                        <td className="font-mono-math py-3 text-center font-bold text-[#7C3AED]">
                          {q.correct}
                        </td>
                        <td className="py-3">
                          <div
                            className="font-medium text-[#111111]"
                            dangerouslySetInnerHTML={{ __html: q.proofHtml }}
                          />
                          <ul className="mt-1.5 space-y-0.5 text-[11px] text-[#444444]">
                            {q.distractors.map((d) => (
                              <li key={d.id}>
                                <span className="font-mono-math ml-1 font-bold text-[#B42318]">
                                  {d.id}:
                                </span>
                                <span dangerouslySetInnerHTML={{ __html: d.noteHtml }} />
                              </li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          )}
        </div>
      )}

      {/* ================= SUB-TAB 2: PRIMARY CYCLE 1AP-5AP AUDIT ================= */}
      {subTab === 'audit' && (
        <div className="mx-auto max-w-[1000px] space-y-6">
          {/* Editorial Summary Card */}
          <div className="rounded-xl border border-[#E4DFD4] bg-[#FFFFFF] p-6 dark:border-[#252A36] dark:bg-[#151821]">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4DFD4] pb-4 dark:border-[#252A36]">
              <div>
                <div className="text-xs text-[#64606E] dark:text-[#9CA3AF]">
                  تقرير تحكيم شامل · {PRIMARY_AUDIT_SUMMARY.dateAr} · {PRIMARY_AUDIT_SUMMARY.totalDocs} فروض واختبارات ({PRIMARY_AUDIT_SUMMARY.totalPages} صفحة)
                </div>
                <h2 className="mt-1 text-lg font-bold text-[#17161B] sm:text-xl dark:text-[#F3F4F6]">
                  تحكيم حزمة الطور الابتدائي الكامل (1AP → 5AP · الفصل الأول)
                </h2>
              </div>
              <div className="text-left">
                <div className="font-mono-math text-2xl font-bold text-[#B42318] dark:text-[#F87171]">
                  {PRIMARY_AUDIT_SUMMARY.averageScore35}/35
                </div>
                <div className="text-[11px] text-[#64606E] dark:text-[#9CA3AF]">
                  المتوسط العام للطور
                </div>
              </div>
            </div>

            <p className="mt-4 text-sm leading-7 text-[#17161B] dark:text-[#E5E7EB]">
              حزمة تغطي السنوات الخمس للطور الابتدائي بواقع فرض واختبار مرفقين بالحل لكل مستوى ({PRIMARY_AUDIT_SUMMARY.totalItems} تمريناً و{PRIMARY_AUDIT_SUMMARY.totalSteps} خطوة). كشف التحقق الرمزي الشامل{' '}
              <strong className="text-[#B42318] dark:text-[#F87171]">
                {PRIMARY_AUDIT_SUMMARY.explicitErrorsCount} أخطاء صريحة في التصحيحات النموذجية والنصوص
              </strong>{' '}
              إضافةً إلى غياب سلّم التنقيط الرسمي في {PRIMARY_AUDIT_SUMMARY.missingRubricDocs} من أصل 10 مواضيع.
            </p>
            <p className="mt-2 text-xs text-[#64606E] dark:text-[#9CA3AF]">
              ملاحظة علمية: التحقق الرمزي ومراجعة المحتوى يضمنان السلامة الرياضية والبيداغوجية للمنهاج، ولا يُعدّان بديلاً عن التحقق السيكومتري الميداني.
            </p>

            {/* Interactive Symbolic Verification Comparator for 4AP Errata */}
            <div className="mt-5 rounded-lg border border-[#E4DFD4] bg-[#FAF8F3] p-4 dark:border-[#252A36] dark:bg-[#0E1015]">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#17161B] dark:text-[#F3F4F6]">
                  مقارنة تفاعلية لأبرز خطأين مرصودين في السنة الرابعة ابتدائي (4AP)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowFixedErrata(false)}
                    className={`h-8 rounded-md border px-3 text-xs font-medium ${
                      !showFixedErrata
                        ? 'border-[#B42318] bg-[#B42318] text-white'
                        : 'border-[#E4DFD4] bg-[#FFFFFF] text-[#17161B] dark:border-[#252A36] dark:bg-[#151821] dark:text-[#F3F4F6]'
                    }`}
                  >
                    ما طُبع في الأوراق الأصلية
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFixedErrata(true)}
                    className={`h-8 rounded-md border px-3 text-xs font-medium ${
                      showFixedErrata
                        ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                        : 'border-[#E4DFD4] bg-[#FFFFFF] text-[#17161B] dark:border-[#252A36] dark:bg-[#151821] dark:text-[#F3F4F6]'
                    }`}
                  >
                    الصواب بعد التحقق الرمزي
                  </button>
                </div>
              </div>

              {!showFixedErrata ? (
                <div className="space-y-2 text-xs text-[#B42318] dark:text-[#F87171]">
                  <div className="rounded border border-[#B42318]/30 bg-[#FFFFFF] p-3 font-medium dark:bg-[#151821]">
                    <span className="font-bold">اختبار 4AP (ت3): </span>
                    <span className="math-ltr">25000g &lt; 4230g &lt; 5000g &lt; 1500g</span> — عكس رمز المقارنة وقلب الترتيب ✗
                  </div>
                  <div className="rounded border border-[#B42318]/30 bg-[#FFFFFF] p-3 font-medium dark:bg-[#151821]">
                    <span className="font-bold">فرض 4AP (ت2): </span>
                    حصر <span className="math-ltr">5862</span> بدل <span className="math-ltr">58629</span> بسبب سقوط رقم الآحاد 9 ✗
                  </div>
                </div>
              ) : (
                <div className="space-y-2 text-xs text-[#7C3AED] dark:text-[#C9A0F0]">
                  <div className="rounded border border-[#7C3AED]/30 bg-[#FFFFFF] p-3 font-medium dark:bg-[#151821]">
                    <span className="font-bold">اختبار 4AP (ت3): </span>
                    <span className="math-ltr">25000g &gt; 5000g &gt; 4230g &gt; 1500g</span> — ترتيب تنازلي سليم بعد التوحيد إلى الغرام ✓
                  </div>
                  <div className="rounded border border-[#7C3AED]/30 bg-[#FFFFFF] p-3 font-medium dark:bg-[#151821]">
                    <span className="font-bold">فرض 4AP (ت2): </span>
                    <span className="math-ltr">58620 &lt; 58629 &lt; 58630 · 58600 &lt; 58629 &lt; 58700</span> — حصر سليم للعدد الكامل ✓
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 10 Documents Audit Ledger */}
          <div className="rounded-xl border border-[#E4DFD4] bg-[#FFFFFF] p-6 dark:border-[#252A36] dark:bg-[#151821]">
            <h3 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
              المواضيع العشرة واحداً واحداً
            </h3>
            <div className="mt-4 divide-y divide-[#EFEAE0] dark:divide-[#252A36]">
              {PRIMARY_AUDIT_DOCS.map((doc) => {
                const statusColor =
                  doc.status === 'ok'
                    ? 'text-[#7C3AED] dark:text-[#C9A0F0]'
                    : doc.status === 'warn'
                    ? 'text-[#A16207] dark:text-[#FBBF24]'
                    : 'text-[#B42318] dark:text-[#F87171]';
                return (
                  <div
                    key={doc.docId}
                    className="flex flex-wrap items-start justify-between gap-3 py-3.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2">
                        <strong className="text-sm text-[#17161B] dark:text-[#F3F4F6]">
                          {doc.titleAr}
                        </strong>
                        <span className="text-[#64606E] dark:text-[#9CA3AF]">
                          ({doc.sourceAr} · <span className="font-mono-math">{doc.score35}/35</span>)
                        </span>
                      </div>
                      <p className="mt-1 text-[#64606E] dark:text-[#9CA3AF]">{doc.summaryAr}</p>
                      {doc.findingAr && (
                        <p className={`mt-1 font-medium ${statusColor}`}>{doc.findingAr}</p>
                      )}
                    </div>
                    <span className={`inline-flex shrink-0 items-center gap-1 font-bold ${statusColor}`}>
                      {doc.status === 'ok' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : doc.status === 'warn' ? (
                        <AlertCircle className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      <span>{doc.statusLabelAr}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 7-Axis Rubric & Correction Checklist */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-[#E4DFD4] bg-[#FFFFFF] p-6 dark:border-[#252A36] dark:bg-[#151821]">
              <h3 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                تقدير المحاور السبعة (من 5)
              </h3>
              <div className="mt-4 space-y-3">
                {PRIMARY_RUBRIC_AXES.map((axis) => {
                  const pct = (axis.score / axis.max) * 100;
                  const barColor =
                    axis.score < 3.8
                      ? 'bg-[#B42318] dark:bg-[#F87171]'
                      : axis.score >= 4.5
                      ? 'bg-[#7C3AED] dark:bg-[#C9A0F0]'
                      : 'bg-[#6C22A6] dark:bg-[#B779FF]';
                  return (
                    <div key={axis.labelAr} className="text-xs">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="font-medium text-[#17161B] dark:text-[#F3F4F6]">
                          {axis.labelAr}
                        </span>
                        <span className="font-mono-math font-bold text-[#17161B] dark:text-[#F3F4F6]">
                          {axis.score.toFixed(1)} / 5.0
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[#EFEAE0] dark:bg-[#1E2433]">
                        <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-6 dark:border-[#242C40] dark:bg-[#111624]">
              <h3 className="text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                خطة التصويب قبل الاعتماد
              </h3>
              <ol className="mt-4 space-y-3.5 text-xs">
                {PRIMARY_CORRECTION_ACTIONS.map((act, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <span
                      className={`font-mono-math mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border text-[11px] font-bold ${
                        act.priority === 'mandatory'
                          ? 'border-[#B42318] text-[#B42318] dark:border-[#F87171] dark:text-[#F87171]'
                          : 'border-[#A16207] text-[#A16207] dark:border-[#FBBF24] dark:text-[#FBBF24]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div>
                      <div className="font-bold text-[#17161B] dark:text-[#F3F4F6]">
                        {act.titleAr}
                      </div>
                      <p className="mt-0.5 leading-relaxed text-[#64606E] dark:text-[#9CA3AF]">
                        {act.detailAr}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 3: PRIMARY REMEDIATION (10 MISCONCEPTIONS) ================= */}
      {subTab === 'remediation' && (
        <div className="mx-auto max-w-[1040px]">
          <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {['ALL', '1AP', '2AP', '3AP', '4AP', '5AP'].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setRemGrade(g)}
                  className={`font-mono-math h-8 rounded-md border px-3 text-xs font-semibold ${
                    remGrade === g
                      ? 'border-[#17161B] bg-[#17161B] text-white dark:border-[#F3F4F6] dark:bg-[#F3F4F6] dark:text-[#0E1015]'
                      : 'border-[#E4DFD4] bg-[#FFFFFF] text-[#17161B] dark:border-[#252A36] dark:bg-[#151821] dark:text-[#F3F4F6]'
                  }`}
                >
                  {g === 'ALL' ? 'كل المستويات (10)' : g}
                </button>
              ))}
            </div>
            <span className="text-xs text-[#64606E] dark:text-[#9CA3AF]">
              معروضة: <strong className="font-mono-math">{filteredRem.length}</strong> بطاقات معالجة و{' '}
              <strong className="font-mono-math">{filteredRem.length * 2}</strong> تمريناً محققاً
            </span>
          </div>

          <div className="space-y-5">
            {filteredRem.map((entry) => (
              <article
                key={entry.misconception_id}
                className="print-break-avoid rounded-xl border border-[#E4DFD4] bg-[#FFFFFF] p-5 sm:p-6 dark:border-[#252A36] dark:bg-[#151821]"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EFEAE0] pb-3 dark:border-[#252A36]">
                  <div>
                    <div className="font-mono-math text-xs font-semibold text-[#6C22A6] dark:text-[#C084FC]">
                      {entry.grade} · {entry.misconception_id} · {entry.target_skills.join(', ')}
                    </div>
                    <h3 className="mt-1 text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                      {entry.entry_index}. {entry.title_ar}
                    </h3>
                  </div>
                </div>

                {/* Diagnostic probe */}
                <div className="mt-3 rounded-lg border border-[#E4DFD4] bg-[#FAF8F3] p-3.5 text-xs dark:border-[#252A36] dark:bg-[#0E1015]">
                  <div className="font-bold text-[#17161B] dark:text-[#F3F4F6]">
                    المسبار التشخيصي:
                  </div>
                  <p className="mt-1 leading-relaxed text-[#17161B] dark:text-[#E5E7EB]">
                    <MathText text={entry.diagnostic_probe.prompt_ar} />
                  </p>
                  <p className="mt-1.5 text-[#B42318] dark:text-[#F87171]">
                    <strong>قاعدة القرار: </strong>
                    <MathText text={entry.diagnostic_probe.decision_rule_ar} />
                  </p>
                </div>

                {/* 3-phase learning plan */}
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {entry.learning_plan.map((lp) => (
                    <div
                      key={lp.phase}
                      className="rounded-lg border border-[#EFEAE0] p-3 text-xs dark:border-[#252A36]"
                    >
                      <div className="font-semibold text-[#6C22A6] dark:text-[#C084FC]">
                        {lp.phase}. {lp.label_ar}
                      </div>
                      <p className="mt-1 leading-relaxed text-[#64606E] dark:text-[#9CA3AF]">
                        <MathText text={lp.action_ar} />
                      </p>
                    </div>
                  ))}
                </div>

                {/* Suggested verified exercises with interactive Prompt / Solution SVG toggle */}
                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  {entry.suggested_exercises.map((ex) => {
                    const showingSol = Boolean(showSolutionSvg[ex.id]);
                    const activeSvg =
                      showingSol && ex.solution_figure_svg
                        ? ex.solution_figure_svg
                        : ex.prompt_figure_svg;

                    return (
                      <div
                        key={ex.id}
                        className="flex flex-col justify-between rounded-lg border border-[#E4DFD4] bg-[#FAF8F3] p-3.5 text-xs dark:border-[#252A36] dark:bg-[#0E1015]"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-[11px] text-[#64606E] dark:text-[#9CA3AF]">
                            <span className="font-mono-math font-semibold">{ex.id}</span>
                            <span>
                              {ex.activity_type === 'guided-practice'
                                ? 'تدريب موجّه'
                                : 'تحقق مستقل'}
                            </span>
                          </div>
                          <p className="mt-1.5 font-medium leading-relaxed text-[#17161B] dark:text-[#F3F4F6]">
                            <MathText text={ex.prompt_ar} />
                          </p>
                          <p className="mt-1.5 text-[#7C3AED] dark:text-[#C9A0F0]">
                            <strong>الحل: </strong>
                            <MathText text={ex.expected_ar} />
                          </p>
                        </div>

                        {activeSvg && (
                          <div className="mt-3 border-t border-[#E4DFD4] pt-2.5 dark:border-[#252A36]">
                            {ex.prompt_figure_svg && ex.solution_figure_svg && (
                              <div className="no-print mb-2 flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setShowSolutionSvg((p) => ({ ...p, [ex.id]: false }))
                                  }
                                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                                    !showingSol
                                      ? 'bg-[#17161B] text-white dark:bg-[#F3F4F6] dark:text-[#0E1015]'
                                      : 'text-[#64606E] dark:text-[#9CA3AF]'
                                  }`}
                                >
                                  رسم التمرين
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setShowSolutionSvg((p) => ({ ...p, [ex.id]: true }))
                                  }
                                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                                    showingSol
                                      ? 'bg-[#7C3AED] text-white'
                                      : 'text-[#64606E] dark:text-[#9CA3AF]'
                                  }`}
                                >
                                  رسم الحل
                                </button>
                              </div>
                            )}
                            <div
                              className="qed-embedded-svg flex justify-center rounded border border-[#E4DFD4] bg-[#FFFFFF] p-2 dark:border-[#252A36] dark:bg-[#151821]"
                              dangerouslySetInnerHTML={{ __html: activeSvg }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 4: VERTICAL STEP-DEPENDENCY MAP ================= */}
      {subTab === 'stepmap' && (
        <div className="mx-auto max-w-[1040px] space-y-5">
          {/* Interactive Domain/Skill Frequency Selector */}
          <div className="rounded-xl border border-[#E4DFD4] bg-[#FFFFFF] p-5 dark:border-[#252A36] dark:bg-[#151821]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">
                انقر على أي مهارة لإضاءة تدرّجها العمودي عبر سنوات الطور الابتدائي الخمس
              </h2>
              {highlightedStepCode && (
                <button
                  type="button"
                  onClick={() => setHighlightedStepCode(null)}
                  className="text-xs font-medium text-[#6C22A6] hover:underline dark:text-[#C084FC]"
                >
                  إلغاء التمييز
                </button>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {stepCounts.map(([code, count]) => {
                const active = highlightedStepCode === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() =>
                      setHighlightedStepCode((cur) => (cur === code ? null : code))
                    }
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#6C22A6] bg-[#6C22A6] text-white dark:border-[#B779FF] dark:bg-[#B779FF] dark:text-[#0E1015]'
                        : 'border-[#E4DFD4] bg-[#FAF8F3] text-[#17161B] hover:border-[#6C22A6] dark:border-[#252A36] dark:bg-[#0E1015] dark:text-[#F3F4F6]'
                    }`}
                  >
                    {STEP_NODE_NAMES[code] ?? code}{' '}
                    <span className="font-mono-math opacity-75">({count})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5 Grade Dependency Diagrams */}
          {PRIMARY_STEP_MAP.map((gradeItem) => {
            const levels: number[] = [];
            gradeItem.steps.forEach((st, i) => {
              levels[i] = st.dependsOn.length
                ? Math.max(...st.dependsOn.map((j) => levels[j - 1])) + 1
                : 0;
            });
            const maxL = Math.max(0, ...levels);
            const rowCounter: Record<number, number> = {};
            const W = 124;
            const H = 56;
            const nw = 94;
            const nh = 34;

            const pos = gradeItem.steps.map((_, i) => {
              const lv = levels[i];
              rowCounter[lv] = (rowCounter[lv] ?? -1) + 1;
              return { x: (maxL - lv) * W + 12, y: rowCounter[lv] * H + 12 };
            });

            const numRows = Math.max(...Object.values(rowCounter)) + 1;
            const vw = (maxL + 1) * W + 24;
            const vh = numRows * H + 16;

            const hasKid = gradeItem.steps.map((_, i) =>
              gradeItem.steps.some((t) => t.dependsOn.includes(i + 1))
            );

            return (
              <div
                key={gradeItem.grade}
                className="rounded-xl border border-[#E4DFD4] bg-[#FFFFFF] p-5 dark:border-[#252A36] dark:bg-[#151821]"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">
                    {gradeItem.titleAr}
                  </h3>
                  <span className="text-xs text-[#64606E] dark:text-[#9CA3AF]">
                    {gradeItem.pointsAr}
                    {gradeItem.hasQualityFlag && (
                      <span className="mr-2 font-semibold text-[#A16207] dark:text-[#FBBF24]">
                        · يتضمن تنبيه جودة
                      </span>
                    )}
                  </span>
                </div>

                <div className="overflow-x-auto rounded-lg border border-[#EFEAE0] bg-[#FAF8F3] p-3 dark:border-[#252A36] dark:bg-[#0E1015]">
                  <svg
                    viewBox={`0 0 ${vw} ${vh}`}
                    className="h-auto w-full"
                    style={{ maxWidth: Math.max(480, vw * 1.25) }}
                  >
                    {/* Edges */}
                    {gradeItem.steps.map((st, i) =>
                      st.dependsOn.map((depIdx) => {
                        const a = pos[depIdx - 1];
                        const b = pos[i];
                        const x1 = a.x;
                        const y1 = a.y + nh / 2;
                        const x2 = b.x + nw + 6;
                        const y2 = b.y + nh / 2;
                        const mx = (x1 + x2) / 2;
                        const depCode = gradeItem.steps[depIdx - 1].code;
                        const dimmed =
                          Boolean(highlightedStepCode) &&
                          highlightedStepCode !== depCode &&
                          highlightedStepCode !== st.code;

                        return (
                          <g key={`${i}-${depIdx}`} opacity={dimmed ? 0.15 : 0.85}>
                            <path
                              d={`M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`}
                              fill="none"
                              stroke="var(--mute)"
                              strokeWidth="1.8"
                            />
                            <polygon
                              points={`${x2 - 7},${y2} ${x2},${y2 - 4} ${x2},${y2 + 4}`}
                              fill="var(--mute)"
                            />
                          </g>
                        );
                      })
                    )}

                    {/* Nodes */}
                    {gradeItem.steps.map((st, i) => {
                      const p = pos[i];
                      const alone = st.dependsOn.length === 0 && !hasKid[i];
                      const color = st.code.startsWith('OPS')
                        ? 'var(--green)'
                        : st.code.startsWith('NUM')
                        ? 'var(--accent)'
                        : 'var(--gold)';
                      const dimmed =
                        Boolean(highlightedStepCode) && highlightedStepCode !== st.code;

                      return (
                        <g
                          key={`${st.code}-${i}`}
                          opacity={dimmed ? 0.16 : 1}
                          className="cursor-pointer"
                          onClick={() =>
                            setHighlightedStepCode((cur) => (cur === st.code ? null : st.code))
                          }
                        >
                          <rect
                            x={p.x}
                            y={p.y}
                            width={nw}
                            height={nh}
                            rx="6"
                            fill={alone ? 'var(--surface)' : color}
                            stroke={color}
                            strokeWidth="1.8"
                            strokeDasharray={alone ? '4 3' : 'none'}
                          />
                          <text
                            x={p.x + nw / 2}
                            y={p.y + 21}
                            textAnchor="middle"
                            fontSize="11.5"
                            fontWeight="600"
                            fill={alone ? 'var(--txt)' : '#FFFFFF'}
                          >
                            {STEP_NODE_NAMES[st.code] ?? st.code}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                <p className="mt-2.5 text-xs text-[#64606E] dark:text-[#9CA3AF]">
                  <strong className="text-[#17161B] dark:text-[#F3F4F6]">النطاق: </strong>
                  {gradeItem.scopeAr}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
