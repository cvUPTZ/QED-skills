import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, Eye, EyeOff, RotateCcw } from 'lucide-react';
import { MathText } from './MathText';

interface TrackProbeItem {
  id: string;
  index: number;
  skillId: string;
  skillNameAr: string;
  unit: number;
  domainAr: string;
  promptAr: string;
  expectedAnswerAr: string;
  commonTrapAr: string;
  hints: string[];
}

export interface TextbookTrackProbesPanelProps {
  track: '1AS-ST' | '2AS-SCI';
  levelLabelAr: string;
  chapters: Array<{ chapterNumber: number; titleAr: string; introPageId: string }>;
  onJumpToPage: (pageId: string) => void;
  onStartDiagnostic?: (trackId?: string) => void;
}

export const TextbookTrackProbesPanel: React.FC<TextbookTrackProbesPanelProps> = ({
  track,
  levelLabelAr,
  chapters,
  onJumpToPage,
  onStartDiagnostic,
}) => {
  const [probes, setProbes] = useState<TrackProbeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDomain, setSelectedDomain] = useState<string>('ALL');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [checkedIds, setCheckedIds] = useState<Record<string, 'ok' | 'retry'>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void fetch(`/api/diag/track-probes/${encodeURIComponent(track)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('load'))))
      .then((data: { probes?: TrackProbeItem[] }) => {
        if (!active) return;
        setProbes(Array.isArray(data.probes) ? data.probes : []);
      })
      .catch(() => {
        if (!active) return;
        setError('تعذّر تحميل مسابير التحقق.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [track]);

  const domains = useMemo(
    () => Array.from(new Set(probes.map((p) => p.domainAr).filter(Boolean))),
    [probes]
  );

  const visibleProbes = useMemo(
    () => (selectedDomain === 'ALL' ? probes : probes.filter((p) => p.domainAr === selectedDomain)),
    [probes, selectedDomain]
  );

  const masteredCount = useMemo(
    () => Object.values(checkedIds).filter((v) => v === 'ok').length,
    [checkedIds]
  );

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const resetAll = () => {
    setRevealedIds({});
    setCheckedIds({});
  };

  return (
    <div
      dir="rtl"
      className="h-full w-full overflow-y-auto bg-[#FAF9F5] text-[#1B1B1A] dark:bg-[#12151C] dark:text-[#F1EFEA]"
      style={{ fontFamily: "'IBM Plex Sans Arabic', 'Cairo', 'Tahoma', sans-serif" }}
    >
      <div className="mx-auto max-w-4xl px-5 py-6">
        {/* Flat Editorial Header */}
        <header className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#D4D1C7] pb-4 dark:border-[#232732]">
          <div>
            <h1 className="text-lg font-extrabold tracking-tight">
              أؤكّد تعلّماتي — {levelLabelAr}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-[#5C5A54] dark:text-[#9BA5BE]">
              <span>المسابير: <strong className="font-mono text-[#1B1B1A] dark:text-[#F1EFEA]">{probes.length}</strong></span>
              <span>تم التحقق: <strong className="font-mono text-[#2D6A4F] dark:text-[#6EE7B7]">{masteredCount}/{probes.length}</strong></span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs font-bold">
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1 text-[#5C5A54] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:text-[#F1EFEA]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إعادة</span>
            </button>
            {onStartDiagnostic && (
              <button
                type="button"
                onClick={() => onStartDiagnostic(track)}
                className="border border-[#25788C] bg-[#25788C] px-3 py-1.5 text-white hover:bg-[#1D6375] dark:border-[#62C3D8] dark:bg-[#62C3D8] dark:text-[#0E1117]"
              >
                بدء الاختبار التشخيصي
              </button>
            )}
          </div>
        </header>

        {/* Clean Underline Domain Filter */}
        {domains.length > 1 && (
          <div className="flex flex-wrap items-center gap-5 border-b border-[#E8E5DC] text-xs font-bold dark:border-[#1F2430]">
            <button
              type="button"
              onClick={() => setSelectedDomain('ALL')}
              className={`-mb-px border-b-2 py-2.5 ${
                selectedDomain === 'ALL'
                  ? 'border-[#25788C] text-[#1B1B1A] dark:border-[#62C3D8] dark:text-[#F1EFEA]'
                  : 'border-transparent text-[#5C5A54] hover:text-[#1B1B1A] dark:text-[#9BA5BE]'
              }`}
            >
              الكل ({probes.length})
            </button>
            {domains.map((dom) => (
              <button
                key={dom}
                type="button"
                onClick={() => setSelectedDomain(dom)}
                className={`-mb-px border-b-2 py-2.5 ${
                  selectedDomain === dom
                    ? 'border-[#25788C] text-[#1B1B1A] dark:border-[#62C3D8] dark:text-[#F1EFEA]'
                    : 'border-transparent text-[#5C5A54] hover:text-[#1B1B1A] dark:text-[#9BA5BE]'
                }`}
              >
                {dom}
              </button>
            ))}
          </div>
        )}

        {/* Probes Ledger (Flat Hairline Rows — Zero Cards) */}
        {loading ? (
          <div className="py-10 text-center text-xs text-[#5C5A54]">جاري التحميل...</div>
        ) : error ? (
          <div className="py-10 text-center text-xs font-bold text-[#C83E2B]">{error}</div>
        ) : (
          <ol className="divide-y divide-[#D4D1C7] dark:divide-[#232732]">
            {visibleProbes.map((p) => {
              const revealed = Boolean(revealedIds[p.id]);
              const mark = checkedIds[p.id];
              const matchingChapter = chapters[Math.min(chapters.length - 1, Math.max(0, (p.unit || 1) - 1))];

              return (
                <li key={p.id} className="py-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono font-extrabold text-[#25788C] dark:text-[#62C3D8]">
                        {String(p.index).padStart(2, '0')}
                      </span>
                      <span className="font-extrabold">{p.skillNameAr}</span>
                    </div>
                    <span className="text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
                      {p.domainAr}
                    </span>
                  </div>

                  <div className="mt-2.5 border-r-2 border-[#25788C] pr-3.5 text-sm leading-relaxed dark:border-[#62C3D8]">
                    <MathText text={p.promptAr} />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => toggleReveal(p.id)}
                      className="inline-flex items-center gap-1 text-[#25788C] hover:underline dark:text-[#62C3D8]"
                    >
                      {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{revealed ? 'إخفاء التصحيح' : 'إظهار التصحيح'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setCheckedIds((prev) => ({
                          ...prev,
                          [p.id]: prev[p.id] === 'ok' ? 'retry' : 'ok',
                        }))
                      }
                      className={`inline-flex items-center gap-1 ${
                        mark === 'ok'
                          ? 'text-[#2D6A4F] dark:text-[#6EE7B7]'
                          : 'text-[#5C5A54] hover:text-[#2D6A4F] dark:text-[#9BA5BE]'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{mark === 'ok' ? 'تم الفهم' : 'تحديد كمفهوم'}</span>
                    </button>

                    {matchingChapter && (
                      <button
                        type="button"
                        onClick={() => onJumpToPage(matchingChapter.introPageId)}
                        className="inline-flex items-center gap-1 text-[#5C5A54] hover:text-[#1B1B1A] hover:underline dark:text-[#9BA5BE] dark:hover:text-[#F1EFEA]"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>العودة إلى الدرس</span>
                      </button>
                    )}
                  </div>

                  {revealed && (
                    <div className="mt-3 space-y-2 border-t border-[#E8E5DC] pt-3 text-xs dark:border-[#1F2430]">
                      <div>
                        <span className="font-bold text-[#2D6A4F] dark:text-[#6EE7B7]">الإجابة: </span>
                        <MathText text={p.expectedAnswerAr || '—'} />
                      </div>
                      {p.commonTrapAr && (
                        <div className="text-[#9E2D1E] dark:text-[#FCA5A5]">
                          <span className="font-bold">تنبيه من خطأ شائع: </span>
                          <MathText text={p.commonTrapAr} />
                        </div>
                      )}
                      {p.hints.length > 0 && (
                        <div className="text-[#5C5A54] dark:text-[#9BA5BE]">
                          <span className="font-bold">توجيه: </span>
                          <MathText text={p.hints[0]} />
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
};
