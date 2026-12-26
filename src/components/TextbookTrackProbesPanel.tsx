import React, { useMemo, useState } from 'react';
import { BookOpen, Check, RotateCcw, Shuffle, X } from 'lucide-react';
import probes1asData from '../data/textbook1asProbes.json';
import probes2asData from '../data/textbook2asProbes.json';
import { MathText } from './MathText';

export interface TextbookTrackProbe {
  id: string;
  chapterNumber: number;
  chapterTitleAr: string;
  questionNumber: number;
  skillId: string;
  checkPageNumber: number;
  returnPages: number[];
  primaryReturnPage: number;
  primaryReturnPageId: string;
  questionHtml: string;
  optionsHtml: string[];
  correctIndices: number[];
  explanationAr: string;
}

const PROBES_BY_TRACK: Record<'1AS-ST' | '2AS-SCI', TextbookTrackProbe[]> = {
  '1AS-ST': (probes1asData as { probes: TextbookTrackProbe[] }).probes,
  '2AS-SCI': (probes2asData as { probes: TextbookTrackProbe[] }).probes,
};

function pickMixedSprintProbes(allProbes: TextbookTrackProbe[]): TextbookTrackProbe[] {
  const shuffled = [...allProbes].sort(() => Math.random() - 0.5);
  const picked: TextbookTrackProbe[] = [];
  const usedChapters = new Set<number>();
  for (const p of shuffled) {
    if (!usedChapters.has(p.chapterNumber)) {
      usedChapters.add(p.chapterNumber);
      picked.push(p);
      if (picked.length === 7) break;
    }
  }
  return picked.sort((a, b) => a.chapterNumber - b.chapterNumber);
}

export interface TextbookTrackProbesPanelProps {
  track: '1AS-ST' | '2AS-SCI';
  levelLabelAr: string;
  initialChapter?: number | null;
  chapters: Array<{
    chapterNumber: number;
    titleAr: string;
    introPageId: string;
    exercisesPageId?: string;
  }>;
  onJumpToPage: (pageId: string) => void;
  onStartDiagnostic?: (trackId?: string) => void;
}

export const TextbookTrackProbesPanel: React.FC<TextbookTrackProbesPanelProps> = ({
  track,
  initialChapter,
  chapters,
  onJumpToPage,
  onStartDiagnostic,
}) => {
  const allProbes = PROBES_BY_TRACK[track];
  const shortTrackLabel = track === '1AS-ST' ? '1AS' : '2AS';
  const [mode, setMode] = useState<'chapter' | 'sprint'>('chapter');
  const [selectedChapter, setSelectedChapter] = useState<number>(initialChapter || 1);
  const [sprintProbes, setSprintProbes] = useState<TextbookTrackProbe[]>(() =>
    pickMixedSprintProbes(allProbes)
  );
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const activeProbes = useMemo(() => {
    if (mode === 'sprint') return sprintProbes;
    return allProbes.filter((p) => p.chapterNumber === selectedChapter);
  }, [allProbes, mode, selectedChapter, sprintProbes]);

  const stats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    const reviewPages = new Map<number, { page: number; pageId: string; chapter: number }>();

    for (const p of activeProbes) {
      const choice = answers[p.id];
      if (choice === undefined) continue;
      answered++;
      if (p.correctIndices.includes(choice)) {
        correct++;
      } else if (!reviewPages.has(p.primaryReturnPage)) {
        reviewPages.set(p.primaryReturnPage, {
          page: p.primaryReturnPage,
          pageId: p.primaryReturnPageId,
          chapter: p.chapterNumber,
        });
      }
    }
    return {
      total: activeProbes.length,
      answered,
      correct,
      wrong: answered - correct,
      reviewPages: [...reviewPages.values()].sort((a, b) => a.page - b.page),
    };
  }, [activeProbes, answers]);

  const handleSelectOption = (probeId: string, optionIdx: number) => {
    setAnswers((prev) => ({ ...prev, [probeId]: optionIdx }));
  };

  const handleResetActive = () => {
    setAnswers((prev) => {
      const next = { ...prev };
      for (const p of activeProbes) {
        delete next[p.id];
      }
      return next;
    });
  };

  const handleNewSprint = () => {
    setSprintProbes(pickMixedSprintProbes(allProbes));
    setMode('sprint');
  };

  const activeChapterMeta = chapters.find((c) => c.chapterNumber === selectedChapter);
  const activeBookPageId = activeChapterMeta?.exercisesPageId || activeChapterMeta?.introPageId || '';
  const activeBookPageNum = activeBookPageId.replace(/^page-p0*/, '');

  return (
    <div
      dir="rtl"
      className="h-full overflow-y-auto bg-[#EBE5DC] px-2 py-3 text-[#14201A] sm:px-4 sm:py-6 dark:bg-[#14171F] dark:text-[#F1EFEA]"
    >
      {/* Official Printed A4 Textbook Assessment Sheet (أؤكّد تعلّماتي) — Identical to 4AM */}
      <section
        aria-label="أؤكّد تعلّماتي"
        className="mx-auto max-w-[210mm] border border-[#DDD9D0] bg-white px-3.5 py-4 shadow-xs sm:px-8 sm:py-7 dark:border-[#2A3150] dark:bg-[#11172A]"
      >
        {/* Official Section Tab + Inline Tally */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-block rounded-l-full bg-[#7F827B] py-1.5 pr-4 pl-6 text-sm font-extrabold tracking-tight text-white">
            أؤكّد تعلّماتي
          </div>

          <div className="flex items-center gap-2.5 text-xs tabular-nums text-[#5C655F] dark:text-[#9BA5BE]">
            <span>
              المُجاب {stats.answered}/{stats.total}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-bold text-[#228055] dark:text-[#6EE7B7]">
              صحيح {stats.correct}
            </span>
            {stats.wrong > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-bold text-[#C8372D] dark:text-[#FCA5A5]">
                  للمراجعة {stats.wrong}
                </span>
              </>
            )}
            {stats.answered > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={handleResetActive}
                  className="inline-flex items-center gap-1 font-semibold text-[#5C655F] hover:text-[#14201A] dark:text-[#9BA5BE] dark:hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>إعادة</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Quiet Inline Mode & Chapter Controls inside the sheet */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-y border-[#DDD9D0] py-2.5 text-xs dark:border-[#232732]">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setMode('chapter')}
              className={`whitespace-nowrap transition-colors ${
                mode === 'chapter'
                  ? 'font-bold text-[#14201A] underline decoration-[#1F6F80] decoration-2 underline-offset-6 dark:text-[#F1EFEA]'
                  : 'font-medium text-[#5C655F] hover:text-[#14201A] dark:text-[#9BA5BE]'
              }`}
            >
              حسب الباب
            </button>
            <span aria-hidden="true" className="text-[#C2BEB3] dark:text-[#3A404D]">
              /
            </span>
            <button
              type="button"
              onClick={handleNewSprint}
              className={`inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                mode === 'sprint'
                  ? 'font-bold text-[#14201A] underline decoration-[#1F6F80] decoration-2 underline-offset-6 dark:text-[#F1EFEA]'
                  : 'font-medium text-[#5C655F] hover:text-[#14201A] dark:text-[#9BA5BE]'
              }`}
            >
              <Shuffle className="h-3 w-3" />
              <span>مختلط (7)</span>
            </button>

            {mode === 'chapter' && (
              <select
                aria-label="اختيار الباب"
                value={selectedChapter}
                onChange={(e) => setSelectedChapter(Number(e.target.value))}
                className="mr-1 border-b border-[#4E788A]/60 bg-transparent py-0.5 pr-1 pl-4 text-xs font-bold text-[#14201A] focus:border-[#1F6F80] focus:outline-none dark:border-[#475569] dark:bg-[#11172A] dark:text-[#F1EFEA]"
              >
                {chapters.map((ch) => {
                  const count = allProbes.filter(
                    (p) => p.chapterNumber === ch.chapterNumber
                  ).length;
                  return (
                    <option key={ch.chapterNumber} value={ch.chapterNumber}>
                      الباب {ch.chapterNumber}: {ch.titleAr} ({count})
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          {mode === 'chapter' && activeChapterMeta && activeBookPageId ? (
            <button
              type="button"
              onClick={() => onJumpToPage(activeBookPageId)}
              className="inline-flex items-center gap-1 font-semibold text-[#1F6F80] hover:underline dark:text-[#62C3D8]"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>صفحة الكتاب (ص {activeBookPageNum})</span>
            </button>
          ) : (
            <span className="text-[11.5px] text-[#5C655F] dark:text-[#9BA5BE]">
              7 أسئلة عشوائية من أبواب مختلفة
            </span>
          )}
        </div>

        <p className="mb-4 text-[13.5px] font-bold text-[#14201A] dark:text-[#F1EFEA]">
          في كل حالة مما يلي انقر على الإجابة أو الإجابات الصحيحة، وبرّر اختيارك.
        </p>

        {/* Clean Flat Editorial Question Stream — Official Textbook Tokens */}
        <ol className="divide-y divide-[#DDD9D0] border-t border-[#DDD9D0] dark:divide-[#2A3150] dark:border-[#2A3150]">
          {activeProbes.map((probe) => {
            const chosen = answers[probe.id];
            const isAnswered = chosen !== undefined;
            const isCorrect = isAnswered && probe.correctIndices.includes(chosen);

            const colBaseStyle = [
              'border-[#4E788A]/55 bg-[#62C3D8]/25 hover:bg-[#62C3D8]/45 dark:border-[#62C3D8]/35 dark:bg-[#62C3D8]/12 dark:hover:bg-[#62C3D8]/25',
              'border-[#4E788A]/55 bg-[#F0D9C0]/45 hover:bg-[#F0D9C0]/75 dark:border-[#F0D9C0]/35 dark:bg-[#F0D9C0]/12 dark:hover:bg-[#F0D9C0]/25',
              'border-[#4E788A]/55 bg-[#B9B8D8]/35 hover:bg-[#B9B8D8]/65 dark:border-[#B9B8D8]/35 dark:bg-[#B9B8D8]/12 dark:hover:bg-[#B9B8D8]/25',
            ];

            return (
              <li key={probe.id} className="py-5">
                {/* Flat Metadata & Return-to-Page Line */}
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C655F] dark:text-[#9BA5BE]">
                  <div className="flex flex-wrap items-center gap-2 tabular-nums">
                    <span className="font-extrabold text-[#B44B38] dark:text-[#FCA5A5]">
                      س {probe.questionNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>الباب {probe.chapterNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[11px]"><bdi dir="ltr">{probe.skillId}</bdi></span>
                    {probe.correctIndices.length > 1 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>أكثر من إجابة متكافئة صحيحة</span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onJumpToPage(probe.primaryReturnPageId)}
                    className="bg-[#B9C0DA]/60 px-2 py-0.5 text-[11.5px] font-bold text-[#14201A] transition-colors hover:bg-[#B9C0DA] dark:bg-[#2A3352] dark:text-[#E2E8F0] dark:hover:bg-[#364166]"
                    title={`العودة إلى صفحة ${probe.primaryReturnPage} في الكتاب`}
                  >
                    المرجع: ص {probe.returnPages.join(' و ')}
                  </button>
                </div>

                {/* Question Stem */}
                <div className="mb-3.5 text-[15px] font-bold leading-relaxed text-[#14201A] dark:text-[#F1EFEA]">
                  <MathText text={probe.questionHtml} inlineOnly />
                </div>

                {/* 3 Flat Hairline Answer Strips (Official Column Tints) */}
                <div className="grid gap-2 sm:grid-cols-3">
                  {probe.optionsHtml.map((optText, idx) => {
                    const isSelected = chosen === idx;
                    const isOptionCorrect = probe.correctIndices.includes(idx);

                    let optionStyle = colBaseStyle[idx] || colBaseStyle[0];
                    if (isAnswered) {
                      if (isSelected && isOptionCorrect) {
                        optionStyle =
                          'border-[#228055] bg-[#D7EED8] text-[#1B4332] ring-1 ring-inset ring-[#228055] dark:border-[#34D399] dark:bg-[#143528] dark:text-[#D1FAE5] dark:ring-[#34D399]';
                      } else if (isSelected && !isOptionCorrect) {
                        optionStyle =
                          'border-[#C8372D] bg-[#FCE2DF] text-[#7F1D1D] ring-1 ring-inset ring-[#C8372D] dark:border-[#F87171] dark:bg-[#3B1518] dark:text-[#FECACA] dark:ring-[#F87171]';
                      } else if (isOptionCorrect) {
                        optionStyle =
                          'border-dashed border-[#228055] bg-[#EBF7EC] text-[#14201A] dark:border-[#34D399] dark:bg-[#143528]/50 dark:text-[#F1EFEA]';
                      } else {
                        optionStyle = `${colBaseStyle[idx] || colBaseStyle[0]} opacity-50`;
                      }
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectOption(probe.id, idx)}
                        className={`flex items-start gap-2 border px-2.5 py-2.5 text-right text-[13.5px] text-[#14201A] transition-colors dark:text-[#F1EFEA] ${optionStyle}`}
                      >
                        <span className="mt-0.5 shrink-0 font-mono text-xs font-extrabold tabular-nums text-[#5C655F] dark:text-[#9BA5BE]">
                          ({idx + 1})
                        </span>
                        <div className="min-w-0 flex-1 overflow-x-auto leading-snug [text-wrap:pretty]">
                          <MathText text={optText} inlineOnly />
                        </div>
                        {isAnswered && isSelected && (
                          <span className="mt-0.5 shrink-0">
                            {isOptionCorrect ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <X className="h-3.5 w-3.5" />
                            )}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Flat Inline Justification Strip (Official #F7F2D9 Paper Tint) */}
                {isAnswered && (
                  <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-r-2 border-[#4E788A] bg-[#F7F2D9] px-3 py-2 text-xs leading-relaxed text-[#14201A] dark:bg-[#1E2538] dark:text-[#E2E8F0]">
                    <div className="flex items-start gap-1.5">
                      {isCorrect ? (
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#228055] dark:text-[#6EE7B7]" />
                      ) : (
                        <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C8372D] dark:text-[#FCA5A5]" />
                      )}
                      <div>
                        <span
                          className={`ml-1.5 font-extrabold ${
                            isCorrect
                              ? 'text-[#228055] dark:text-[#6EE7B7]'
                              : 'text-[#C8372D] dark:text-[#FCA5A5]'
                          }`}
                        >
                          {isCorrect
                            ? 'إجابة صحيحة —'
                            : `إجابة خاطئة (الصحيح: ${probe.correctIndices.map((i) => `(${i + 1})`).join(' أو ')}) —`}
                        </span>
                        <MathText text={probe.explanationAr} inlineOnly />
                      </div>
                    </div>

                    {!isCorrect && (
                      <div className="flex shrink-0 items-center gap-3 font-bold">
                        <button
                          type="button"
                          onClick={() => onJumpToPage(probe.primaryReturnPageId)}
                          className="text-[#1F6F80] underline underline-offset-4 hover:text-[#1B3B6F] dark:text-[#62C3D8]"
                        >
                          أعود إلى ص {probe.primaryReturnPage} ←
                        </button>
                        {onStartDiagnostic && (
                          <button
                            type="button"
                            onClick={() => onStartDiagnostic(track)}
                            className="text-[#5C655F] hover:text-[#14201A] hover:underline dark:text-[#9BA5BE]"
                          >
                            تشخيص {shortTrackLabel}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        {/* Flat Review Strip inside the sheet when mistakes exist */}
        {stats.reviewPages.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#DDD9D0] pt-3 text-xs dark:border-[#2A3150]">
            <span className="font-extrabold text-[#B44B38] dark:text-[#FCA5A5]">
              عند الحاجة أعود إلى الصفحات:
            </span>
            {stats.reviewPages.map((rp, i) => (
              <React.Fragment key={rp.page}>
                {i > 0 && (
                  <span aria-hidden="true" className="text-[#7F827B]">
                    ·
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onJumpToPage(rp.pageId)}
                  className="font-bold text-[#1F6F80] underline underline-offset-4 hover:text-[#1B3B6F] dark:text-[#62C3D8]"
                >
                  ص {rp.page} (الباب {rp.chapter})
                </button>
              </React.Fragment>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
