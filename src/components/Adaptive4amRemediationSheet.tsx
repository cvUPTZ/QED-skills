import React, { useMemo, useRef, useState } from 'react';
import { BookOpen, Download, Printer } from 'lucide-react';
import { MathText } from './MathText';
import { exportElementsToA4Pdf, isEmbeddedIframe } from '../lib/paperPdfExport';
import { getTextbook4amRefForSkill } from '../lib/textbook4amMap';
import {
  buildRemediationSheet,
  type Adaptive4amBank,
  type AdaptiveReport,
  type RemediationTextbookRef,
} from '../lib/adaptive4am';

export interface Adaptive4amRemediationSheetProps {
  report: AdaptiveReport;
  bank: Adaptive4amBank;
  studentPseudoId: string;
  nowMs: number;
  onOpenTextbook4AM?: (pageId?: string) => void;
}

function defaultTextbookLookup(skillId: string): RemediationTextbookRef | null {
  const ref = getTextbook4amRefForSkill(skillId);
  if (!ref) return null;
  return {
    shortLabelAr: ref.shortLabelAr,
    methodsPageNumber: ref.methodsPageNumber,
    methodsPageId: ref.methodsPageId,
    exercisesPageNumber: ref.exercisesPageNumber,
    exercisesPageId: ref.exercisesPageId,
  };
}

export const Adaptive4amRemediationSheet: React.FC<Adaptive4amRemediationSheetProps> = ({
  report,
  bank,
  studentPseudoId,
  nowMs,
  onOpenTextbook4AM,
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const result = useMemo(
    () =>
      buildRemediationSheet({
        report,
        bank,
        studentPseudoId,
        nowMs,
        lookupTextbookRef: defaultTextbookLookup,
      }),
    [report, bank, studentPseudoId, nowMs]
  );

  // If no confirmed gaps exist, no remediation sheet is needed
  if (result.ok && result.sheet.gaps.length === 0) {
    return null;
  }

  // HARD EXPORT BLOCKER: missing or placeholder content blocks export instead of printing a placeholder
  if (!result.ok) {
    return (
      <section className="rounded-lg border border-[#C8372D]/40 bg-white p-5 space-y-3">
        <h2 className="text-[16px] font-bold text-[#C8372D]">
          لا يمكن تصدير ورقة الخطة العلاجية حالياً
        </h2>
        <p className="text-[14px] leading-[1.7] text-[#5C655F]">
          تم إيقاف الطباعة وتصدير PDF تلقائياً لأن بعض عناصر الخطة غير مكتملة أو غير مراجَعة من الأستاذ (يُمنع طباعة نصوص مؤقتة للتلميذ):
        </p>
        <ul className="space-y-1 text-[13px] text-[#14201A]">
          {result.blockers.map((b, i) => (
            <li key={`${b.skillId}-${b.code}-${i}`}>
              · <span dir="ltr" className="font-mono text-[12px]">{b.skillId}</span>: {b.message}
            </li>
          ))}
        </ul>
      </section>
    );
  }

  const { sheet } = result;

  const handlePrint = () => {
    setExportError(null);
    if (!isEmbeddedIframe()) {
      try {
        window.print();
        return;
      } catch {
        // Fallback to A4 PDF below
      }
    }
    void handleDownloadPdf();
  };

  const handleDownloadPdf = async () => {
    if (!sheetRef.current || exportBusy) return;
    setExportBusy(true);
    setExportError(null);
    try {
      const safeId = sheet.studentPseudoId.replace(/[^A-Za-z0-9_-]/g, '');
      await exportElementsToA4Pdf(
        [sheetRef.current],
        `QED-4AM-Remediation-${safeId}-${sheet.generatedAtIso}.pdf`
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'تعذّر إنشاء ملف PDF لورقة المراجعة.'
      );
    } finally {
      setExportBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      {/* Screen-only export actions */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2 border-t border-[#DDD9D0] pt-5">
        <div>
          <h2 className="text-[16px] font-bold text-[#14201A]">
            ورقة الخطة العلاجية القابلة للطباعة (A4)
          </h2>
          <p className="text-[13px] text-[#5C655F]">
            تغطّي أهم {sheet.gaps.length} فجوات مرتّبة من المكتسبات القبلية أولاً · مقروءة للوليّ والتلميذ
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#DDD9D0] bg-white px-3.5 py-2 text-[14px] font-semibold text-[#14201A] hover:bg-[#EBE5DC]"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>طباعة A4</span>
          </button>
          <button
            type="button"
            disabled={exportBusy}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#1F6F80] px-3.5 py-2 text-[14px] font-semibold text-white hover:bg-[#195a68] disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{exportBusy ? 'جاري التجهيز…' : 'تحميل PDF'}</span>
          </button>
        </div>
      </div>

      {exportError && (
        <p className="print:hidden text-[13px] text-[#C8372D]">{exportError}</p>
      )}

      {/* Printable A4 Sheet (white paper, crisp ink, RTL Arabic + LTR KaTeX) */}
      <article
        ref={sheetRef}
        dir="rtl"
        className="rounded-lg border border-[#DDD9D0] bg-white p-5 sm:p-7 text-[#14201A] print:border-0 print:rounded-none print:p-0"
        style={{ fontFamily: "'IBM Plex Sans Arabic', system-ui, sans-serif" }}
      >
        {/* A4 Header */}
        <header className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-[#14201A] pb-3">
          <div className="flex items-center gap-2.5">
            <span
              dir="ltr"
              className="inline-flex items-center gap-1 text-[16px] font-bold tracking-[3px] text-[#14201A]"
            >
              <span>QED</span>
              <span className="inline-block h-[9px] w-[9px] bg-[#C8372D]" aria-hidden="true" />
            </span>
            <span className="text-[16px] font-bold text-[#14201A]">
              خطة مراجعة فردية — السنة الرابعة متوسط (4AM)
            </span>
          </div>
          <div className="text-[12px] text-[#5C655F] tabular-nums">
            رمز التلميذ:{' '}
            <span dir="ltr" className="font-mono font-semibold text-[#14201A]">
              {sheet.studentPseudoId}
            </span>{' '}
            · التاريخ:{' '}
            <span dir="ltr" className="font-mono">
              {sheet.generatedAtIso}
            </span>
          </div>
        </header>

        {/* Parent Orientation & Timeline Strip */}
        <div className="mt-3 border-b border-[#DDD9D0] pb-3 text-[13px] leading-[1.7] text-[#14201A]">
          <p>
            <strong>توجيه لوليّ التلميذ:</strong> ركّز على هذه النقاط بالترتيب (الأولى أساس لما بعدها). يقرأ التلميذ القاعدة والمثال المحلول يوم{' '}
            <span dir="ltr" className="font-mono font-semibold">{sheet.schedule.day1DateIso}</span>،
            ويحلّ التمرينين بمفرده يوم{' '}
            <span dir="ltr" className="font-mono font-semibold">{sheet.schedule.day3DateIso}</span>،
            ثم يُعاد فحص الثبات (بدون تلميحات) بين{' '}
            <span dir="ltr" className="font-mono font-semibold">{sheet.schedule.retentionEarliestIso}</span>{' '}
            و{' '}
            <span dir="ltr" className="font-mono font-semibold">{sheet.schedule.retentionLatestIso}</span>.
          </p>
        </div>

        {/* Up to 3 Confirmed Gaps (Prerequisites First) */}
        <div className="mt-4 space-y-5">
          {sheet.gaps.map((gap) => (
            <section
              key={gap.skillId}
              className="border-b border-[#DDD9D0] pb-4 last:border-b-0 last:pb-0 break-inside-avoid space-y-3"
            >
              {/* Gap Title + Textbook Rule Page */}
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-[15px] font-bold text-[#14201A]">
                  {gap.rank}. {gap.skillNameAr}
                  {gap.isPrerequisiteForOtherGap && (
                    <span className="mr-2 text-[12px] font-medium text-[#1F6F80]">
                      (قاعدة أساسية — ابدأ بها أولاً)
                    </span>
                  )}
                </h3>
                <span className="text-[12px] font-semibold text-[#5C655F]">
                  الكتاب المدرسي (4AM): {gap.textbookRef.shortLabelAr} · ص{' '}
                  <span dir="ltr" className="font-mono text-[#14201A]">
                    {gap.textbookRef.methodsPageNumber}
                  </span>
                </span>
              </div>

              {/* 1. Observed Mistake in Plain Language */}
              <p className="text-[13.5px] leading-[1.75] text-[#14201A]">
                <strong className="text-[#C8372D]">الخطأ المرصود: </strong>
                <MathText text={gap.observedMistakeAr} inlineOnly />
              </p>

              {/* 2. Real Worked Example Step by Step */}
              <div className="rounded border border-[#DDD9D0] bg-[#FAF9F6] p-3 print:bg-white space-y-1.5 text-[13.5px] leading-[1.75]">
                <div className="font-bold text-[#14201A]">
                  مثال محلول خطوة بخطوة:{' '}
                  <span className="font-normal">
                    <MathText text={gap.workedExample.problemAr} inlineOnly />
                  </span>
                </div>
                <ol className="list-decimal pr-5 space-y-0.5 text-[#14201A]">
                  {gap.workedExample.stepsAr.map((step, sIdx) => (
                    <li key={sIdx}>
                      <MathText text={step} inlineOnly />
                    </li>
                  ))}
                </ol>
                <div className="pt-0.5 font-semibold text-[#14201A]">
                  النتيجة: <MathText text={gap.workedExample.finalAnswerAr} inlineOnly />
                </div>
              </div>

              {/* 3. Two Practice Exercises with Ruled Solving Space */}
              <div className="space-y-3 pt-1">
                <div className="text-[13px] font-bold text-[#14201A]">
                  تمرينان تطبيقيان (للمحاولة المستقلة بدون تلميحات):
                </div>
                {gap.practiceExercises.map((ex, eIdx) => (
                  <div key={ex.id} className="space-y-1.5">
                    <div className="text-[13.5px] leading-[1.75] text-[#14201A]">
                      <strong>تمرين {eIdx + 1}: </strong>
                      <MathText text={ex.promptAr} inlineOnly />
                    </div>
                    {/* Ruled solving lines for paper work */}
                    <div className="space-y-4 pt-2" aria-hidden="true">
                      <div className="border-b border-dotted border-[#5C655F]/55 h-3" />
                      <div className="border-b border-dotted border-[#5C655F]/55 h-3" />
                    </div>
                  </div>
                ))}
              </div>

              {/* 4. Schedule Dates + Digital Textbook Jump (screen-only) */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[12px] text-[#5C655F] tabular-nums">
                <div>
                  اليوم 1 (<span dir="ltr" className="font-mono">{gap.schedule.day1DateIso}</span>): القاعدة والمثال ·
                  اليوم 3 (<span dir="ltr" className="font-mono">{gap.schedule.day3DateIso}</span>): التمرينان ·
                  فحص الثبات (<span dir="ltr" className="font-mono">{gap.schedule.retentionEarliestIso}</span> –{' '}
                  <span dir="ltr" className="font-mono">{gap.schedule.retentionLatestIso}</span>): [ &nbsp; ] متقن
                </div>
                {onOpenTextbook4AM && (
                  <button
                    type="button"
                    onClick={() => onOpenTextbook4AM(gap.textbookRef.methodsPageId)}
                    className="print:hidden inline-flex items-center gap-1 font-semibold text-[#1F6F80] hover:underline"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>فتح صفحة الكتاب (ص {gap.textbookRef.methodsPageNumber})</span>
                  </button>
                )}
              </div>
            </section>
          ))}
        </div>
      </article>
    </section>
  );
};
