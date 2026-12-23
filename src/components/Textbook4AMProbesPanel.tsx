import React, { useMemo, useState } from 'react';
import { BookOpen, Check, RotateCcw, Shuffle, X } from 'lucide-react';
import probesData from '../data/textbook4amProbes.json';
import { TEXTBOOK_4AM_CHAPTERS } from '../lib/textbook4amMap';
import { MathText } from './MathText';

export interface Textbook4AMProbe {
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

const ALL_PROBES: Textbook4AMProbe[] = (probesData as { probes: Textbook4AMProbe[] }).probes;

// Safe allowlist DOM-to-React renderer for bundled textbook MCQ fragments (SVGs, mini-tables, and KaTeX text).
const SAFE_HTML_TAGS = new Set([
  'div',
  'span',
  'strong',
  'b',
  'br',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
]);
const SAFE_SVG_TAGS = new Set([
  'svg',
  'g',
  'line',
  'polyline',
  'polygon',
  'rect',
  'circle',
  'path',
  'text',
  'defs',
  'marker',
]);

const SVG_ATTR_MAP: Record<string, string> = {
  viewbox: 'viewBox',
  'stroke-width': 'strokeWidth',
  'stroke-dasharray': 'strokeDasharray',
  'text-anchor': 'textAnchor',
  'font-size': 'fontSize',
  'font-family': 'fontFamily',
  'font-style': 'fontStyle',
  'font-weight': 'fontWeight',
  'marker-end': 'markerEnd',
  'marker-start': 'markerStart',
  markerwidth: 'markerWidth',
  markerheight: 'markerHeight',
  refx: 'refX',
  refy: 'refY',
  'aria-label': 'aria-label',
};

const SAFE_SVG_ATTRS = new Set([
  'id',
  'viewBox',
  'width',
  'height',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'd',
  'points',
  'fill',
  'stroke',
  'strokeWidth',
  'strokeDasharray',
  'textAnchor',
  'fontSize',
  'fontFamily',
  'fontStyle',
  'fontWeight',
  'markerEnd',
  'markerStart',
  'markerWidth',
  'markerHeight',
  'refX',
  'refY',
  'orient',
  'direction',
  'aria-label',
]);

function renderDomNode(node: ChildNode, key: string, inSvg: boolean): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    const raw = node.textContent ?? '';
    if (!raw.trim()) return raw;
    if (inSvg) return raw;
    return <MathText key={key} text={raw} inlineOnly />;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (tag === 'br') return <br key={key} />;

  const isSvgEl = inSvg || tag === 'svg';
  if (isSvgEl) {
    if (!SAFE_SVG_TAGS.has(tag)) return null;
    const props: Record<string, unknown> = { key };
    for (const attr of Array.from(el.attributes)) {
      const mapped = SVG_ATTR_MAP[attr.name.toLowerCase()] ?? attr.name;
      if (SAFE_SVG_ATTRS.has(mapped)) {
        props[mapped] = attr.value;
      }
    }
    if (tag === 'svg') {
      props.className = 'inline-block max-w-full shrink-0 rounded bg-white p-1 dark:bg-[#F8FAFC]';
    }
    const children = Array.from(el.childNodes).map((c, idx) =>
      renderDomNode(c, `${key}-${idx}`, true)
    );
    return React.createElement(tag, props, children.length > 0 ? children : undefined);
  }

  if (!SAFE_HTML_TAGS.has(tag)) {
    const children = Array.from(el.childNodes).map((c, idx) =>
      renderDomNode(c, `${key}-${idx}`, false)
    );
    return <React.Fragment key={key}>{children}</React.Fragment>;
  }

  const props: Record<string, unknown> = { key };
  if (tag === 'table') {
    props.className =
      'my-2 w-full border-collapse text-center text-xs border border-[#D4D0C5] dark:border-[#2A2F3D]';
  } else if (tag === 'th') {
    props.className =
      'border border-[#D4D0C5] bg-[#F1EEE6] px-2.5 py-1 font-semibold dark:border-[#2A2F3D] dark:bg-[#181C26]';
  } else if (tag === 'td') {
    props.className = 'border border-[#D4D0C5] px-2.5 py-1 dark:border-[#2A2F3D]';
  } else if (tag === 'div') {
    props.className = 'flex flex-wrap items-center justify-between gap-3';
  }

  const children = Array.from(el.childNodes).map((c, idx) =>
    renderDomNode(c, `${key}-${idx}`, false)
  );
  return React.createElement(tag, props, children.length > 0 ? children : undefined);
}

const SafeProbeContent: React.FC<{ html: string; idPrefix: string }> = React.memo(
  ({ html, idPrefix }) => {
    const rendered = useMemo(() => {
      if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
        return <MathText text={html.replace(/<[^>]+>/g, ' ')} inlineOnly />;
      }
      const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
      const root = doc.body.firstElementChild;
      if (!root) return null;
      return Array.from(root.childNodes).map((n, i) => renderDomNode(n, `${idPrefix}-${i}`, false));
    }, [html, idPrefix]);

    return <>{rendered}</>;
  }
);

function pickMixedSprintProbes(): Textbook4AMProbe[] {
  const shuffled = [...ALL_PROBES].sort(() => Math.random() - 0.5);
  const picked: Textbook4AMProbe[] = [];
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

export interface Textbook4AMProbesPanelProps {
  initialChapter?: number | null;
  onJumpToPage: (pageId: string) => void;
  onStartDiagnostic?: (trackId?: string) => void;
}

export const Textbook4AMProbesPanel: React.FC<Textbook4AMProbesPanelProps> = ({
  initialChapter,
  onJumpToPage,
  onStartDiagnostic,
}) => {
  const [mode, setMode] = useState<'chapter' | 'sprint'>('chapter');
  const [selectedChapter, setSelectedChapter] = useState<number>(initialChapter || 1);
  const [sprintProbes, setSprintProbes] = useState<Textbook4AMProbe[]>(() =>
    pickMixedSprintProbes()
  );
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const activeProbes = useMemo(() => {
    if (mode === 'sprint') return sprintProbes;
    return ALL_PROBES.filter((p) => p.chapterNumber === selectedChapter);
  }, [mode, selectedChapter, sprintProbes]);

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
    setSprintProbes(pickMixedSprintProbes());
    setMode('sprint');
  };

  const activeChapterMeta = TEXTBOOK_4AM_CHAPTERS.find((c) => c.chapterNumber === selectedChapter);

  return (
    <div dir="rtl" className="h-full overflow-y-auto bg-[#FAF9F5] dark:bg-[#0F1115]">
      <div className="mx-auto max-w-3xl px-6 py-8">
        {/* Flat Editorial Header — Zero cards, zero 14-button filter wall */}
        <header className="border-b border-[#E0DDD3] pb-5 dark:border-[#232732]">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[#141413] dark:text-[#F1EFEA]">
                مسابير أؤكّد تعلّماتي
              </h2>
              <p className="mt-1 text-xs text-[#6B6860] dark:text-[#8E939E]">
                105 سؤالاً من الكتاب المدرسي مع إعادة توجيه فورية إلى صفحة المعارف والطرائق عند الخطأ.
              </p>
            </div>

            {/* Clean segmented mode switch + reset */}
            <div className="flex items-center gap-3">
              <div className="inline-flex rounded bg-[#ECE9E0] p-0.5 dark:bg-[#181C26]">
                <button
                  type="button"
                  onClick={() => setMode('chapter')}
                  className={`whitespace-nowrap rounded px-3 py-1 text-xs font-medium transition-colors ${
                    mode === 'chapter'
                      ? 'bg-[#FAF9F5] font-semibold text-[#141413] shadow-2xs dark:bg-[#252B38] dark:text-[#F1EFEA]'
                      : 'text-[#5C5A54] hover:text-[#141413] dark:text-[#989DA8] dark:hover:text-[#F1EFEA]'
                  }`}
                >
                  حسب الباب
                </button>
                <button
                  type="button"
                  onClick={handleNewSprint}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1 text-xs font-medium transition-colors ${
                    mode === 'sprint'
                      ? 'bg-[#FAF9F5] font-semibold text-[#141413] shadow-2xs dark:bg-[#252B38] dark:text-[#F1EFEA]'
                      : 'text-[#5C5A54] hover:text-[#141413] dark:text-[#989DA8] dark:hover:text-[#F1EFEA]'
                  }`}
                >
                  <Shuffle className="h-3 w-3" />
                  <span>مختلط (7)</span>
                </button>
              </div>

              {stats.answered > 0 && (
                <button
                  type="button"
                  onClick={handleResetActive}
                  className="inline-flex items-center gap-1 text-xs text-[#6B6860] transition-colors hover:text-[#141413] dark:text-[#8E939E] dark:hover:text-[#F1EFEA]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>إعادة</span>
                </button>
              )}
            </div>
          </div>

          {/* Single clean chapter selector + unboxed inline tally */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            {mode === 'chapter' ? (
              <div className="flex items-center gap-3">
                <select
                  aria-label="اختيار الباب"
                  value={selectedChapter}
                  onChange={(e) => setSelectedChapter(Number(e.target.value))}
                  className="h-8 rounded border border-[#D4D0C5] bg-white px-2.5 text-xs font-semibold text-[#141413] focus:border-[#1B3B6F] focus:outline-none dark:border-[#2A2F3D] dark:bg-[#151922] dark:text-[#F1EFEA]"
                >
                  {TEXTBOOK_4AM_CHAPTERS.map((ch) => {
                    const count = ALL_PROBES.filter(
                      (p) => p.chapterNumber === ch.chapterNumber
                    ).length;
                    return (
                      <option key={ch.chapterNumber} value={ch.chapterNumber}>
                        الباب {ch.chapterNumber}: {ch.titleAr} ({count})
                      </option>
                    );
                  })}
                </select>

                {activeChapterMeta && (
                  <button
                    type="button"
                    onClick={() => onJumpToPage(activeChapterMeta.checkPageId)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1B3B6F] hover:underline dark:text-[#93C5FD]"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>جدول الكتاب</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="text-xs font-medium text-[#57554F] dark:text-[#9CA1AC]">
                7 أسئلة عشوائية من أبواب مختلفة
              </div>
            )}

            <div className="flex items-center gap-2.5 text-xs tabular-nums text-[#57554F] dark:text-[#9CA1AC]">
              <span>
                المُجاب {stats.answered}/{stats.total}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#1E5B45] dark:text-[#6EE7B7]">
                صحيح {stats.correct}
              </span>
              {stats.wrong > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#B53D32] dark:text-[#FCA5A5]">
                    للمراجعة {stats.wrong}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Unboxed inline return-to-book plan when mistakes exist */}
          {stats.reviewPages.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#ECE9E0] pt-3 text-xs dark:border-[#1E232E]">
              <span className="font-semibold text-[#8A4B08] dark:text-[#FBBF24]">
                صفحات المراجعة المقترحة:
              </span>
              {stats.reviewPages.map((rp, i) => (
                <React.Fragment key={rp.page}>
                  {i > 0 && (
                    <span aria-hidden="true" className="text-[#C2BEB3] dark:text-[#3A404D]">
                      ·
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onJumpToPage(rp.pageId)}
                    className="font-medium text-[#1B3B6F] underline decoration-[#1B3B6F]/40 underline-offset-4 hover:decoration-[#1B3B6F] dark:text-[#93C5FD]"
                  >
                    ص {rp.page} (الباب {rp.chapter})
                  </button>
                </React.Fragment>
              ))}
            </div>
          )}
        </header>

        {/* Clean Editorial Question Stream — Hairline Dividers, Zero Nested Cards */}
        <ol className="divide-y divide-[#E4E1D7] dark:divide-[#222631]">
          {activeProbes.map((probe) => {
            const chosen = answers[probe.id];
            const isAnswered = chosen !== undefined;
            const isCorrect = isAnswered && probe.correctIndices.includes(chosen);

            return (
              <li key={probe.id} className="py-7">
                {/* Quiet Unboxed Metadata Line */}
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#75726A] dark:text-[#868B96]">
                  <div className="flex flex-wrap items-center gap-2 tabular-nums">
                    <span className="font-semibold text-[#141413] dark:text-[#F1EFEA]">
                      س {probe.questionNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>الباب {probe.chapterNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[11px]">{probe.skillId}</span>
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
                    className="font-medium text-[#57554F] hover:text-[#1B3B6F] hover:underline dark:text-[#9CA1AC] dark:hover:text-[#93C5FD]"
                  >
                    المرجع: ص {probe.returnPages.join(' و ')}
                  </button>
                </div>

                {/* Question Stem */}
                <div className="mb-4 text-[15px] font-semibold leading-relaxed text-[#141413] dark:text-[#F1EFEA]">
                  <SafeProbeContent html={probe.questionHtml} idPrefix={`${probe.id}-q`} />
                </div>

                {/* 3 Flat Hairline Options */}
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {probe.optionsHtml.map((optHtml, idx) => {
                    const isSelected = chosen === idx;
                    const isOptionCorrect = probe.correctIndices.includes(idx);

                    let optionStyle =
                      'border-[#DDD9CE] bg-white text-[#141413] hover:border-[#141413] dark:border-[#282D3A] dark:bg-[#141821] dark:text-[#F1EFEA] dark:hover:border-[#9CA1AC]';
                    if (isAnswered) {
                      if (isSelected && isOptionCorrect) {
                        optionStyle =
                          'border-[#1E5B45] bg-[#F2F8F5] text-[#123D2E] dark:border-[#34D399] dark:bg-[#0D261E] dark:text-[#D1FAE5]';
                      } else if (isSelected && !isOptionCorrect) {
                        optionStyle =
                          'border-[#B53D32] bg-[#FDF3F2] text-[#7F231B] dark:border-[#F87171] dark:bg-[#2B1414] dark:text-[#FECACA]';
                      } else if (isOptionCorrect) {
                        optionStyle =
                          'border-dashed border-[#1E5B45] bg-[#F7FBF9] text-[#141413] dark:border-[#34D399]/70 dark:bg-[#0D261E]/40 dark:text-[#F1EFEA]';
                      } else {
                        optionStyle =
                          'border-[#E6E3DA] bg-transparent text-[#75726A] dark:border-[#1E232E] dark:text-[#787E8C]';
                      }
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectOption(probe.id, idx)}
                        className={`flex items-start gap-2.5 rounded border px-3 py-2.5 text-right text-sm transition-colors ${optionStyle}`}
                      >
                        <span className="mt-0.5 shrink-0 font-mono text-xs font-semibold tabular-nums opacity-65">
                          {idx + 1}.
                        </span>
                        <div className="min-w-0 flex-1 overflow-x-auto">
                          <SafeProbeContent html={optHtml} idPrefix={`${probe.id}-opt-${idx}`} />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Inline Editorial Feedback (Zero Nested Boxes) */}
                {isAnswered && (
                  <div className="mt-3.5 flex flex-wrap items-baseline justify-between gap-3 pt-1 text-xs leading-relaxed">
                    <div className="flex items-start gap-2">
                      {isCorrect ? (
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E5B45] dark:text-[#6EE7B7]" />
                      ) : (
                        <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B53D32] dark:text-[#FCA5A5]" />
                      )}
                      <div className="text-[#3A3833] dark:text-[#C5C8D0]">
                        <span
                          className={`ml-1.5 font-bold ${
                            isCorrect
                              ? 'text-[#1E5B45] dark:text-[#6EE7B7]'
                              : 'text-[#B53D32] dark:text-[#FCA5A5]'
                          }`}
                        >
                          {isCorrect
                            ? 'صحيح —'
                            : `خطأ (الإجابة الصحيحة: ${probe.correctIndices.map((i) => i + 1).join(' أو ')}) —`}
                        </span>
                        <MathText text={probe.explanationAr} inlineOnly />
                      </div>
                    </div>

                    {!isCorrect && (
                      <div className="flex shrink-0 items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onJumpToPage(probe.primaryReturnPageId)}
                          className="font-semibold text-[#1B3B6F] underline decoration-[#1B3B6F]/40 underline-offset-4 hover:decoration-[#1B3B6F] dark:text-[#93C5FD]"
                        >
                          راجع ص {probe.primaryReturnPage} ←
                        </button>
                        {onStartDiagnostic && (
                          <button
                            type="button"
                            onClick={() => onStartDiagnostic('4AM')}
                            className="text-[#6B6860] hover:text-[#141413] hover:underline dark:text-[#8E939E] dark:hover:text-[#F1EFEA]"
                          >
                            تشخيص 4AM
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
      </div>
    </div>
  );
};
