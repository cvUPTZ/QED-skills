import React, { useEffect, useState } from 'react';
import {
  BktItem,
  ConfidenceLevel,
  bktUpdate,
  generateBktSession,
  hasBktGenerator,
} from '../lib/bktDiagnostic';
import { MathText } from './MathText';

interface BktQuizCardProps {
  skillId: string;
  initialMastery?: number;
  autoStart?: boolean;
  onMasteryUpdate: (skillId: string, nextPL: number) => void;
  onWrongAnswer?: () => void;
  onOpenLearningPath?: (skillId: string) => void;
}

const CONF_OPTIONS: Array<[ConfidenceLevel, string]> = [
  ['sure', 'واثق'],
  ['unsure', 'ربما'],
  ['guess', 'خمّنت'],
];

export const BktQuizCard: React.FC<BktQuizCardProps> = ({
  skillId,
  initialMastery,
  autoStart = false,
  onMasteryUpdate,
  onWrongAnswer,
  onOpenLearningPath,
}) => {
  const supported = hasBktGenerator(skillId);

  const [open, setOpen] = useState<boolean>(autoStart);
  const [items, setItems] = useState<BktItem[] | null>(() =>
    autoStart && supported ? generateBktSession(skillId, (Date.now() ^ 0x5a5a) >>> 0) : null
  );
  const [idx, setIdx] = useState<number>(0);
  const [conf, setConf] = useState<ConfidenceLevel>('sure');
  const [picked, setPicked] = useState<number | null>(null);
  const [pL, setPL] = useState<number>(initialMastery ?? 0.5);
  const [asked, setAsked] = useState<number>(0);
  const [correct, setCorrect] = useState<number>(0);
  const [done, setDone] = useState<boolean>(false);

  // Reset cleanly when skillId changes
  useEffect(() => {
    const startNow = autoStart && hasBktGenerator(skillId);
    setOpen(startNow);
    setItems(
      startNow ? generateBktSession(skillId, ((Date.now() & 0xfffff) ^ 0x3c3c) >>> 0) : null
    );
    setIdx(0);
    setConf('sure');
    setPicked(null);
    setPL(initialMastery ?? 0.5);
    setAsked(0);
    setCorrect(0);
    setDone(false);
  }, [skillId, autoStart]);

  if (!supported) {
    return (
      <div className="rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 py-2 text-[11.5px] leading-relaxed text-[#64606E] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#94A3B8]">
        <strong className="text-[#17161B] dark:text-[#F3F4F6]">التشخيص التكيفي (BKT):</strong> مولّد
        الأسئلة البارامتري مفعّل حالياً لجميع مهارات <strong className="font-mono-math">4AM (17/17)</strong>.
        اختر أي مهارة من 4AM لتجربة التشخيص المباشر وتحديث الخريطة.
      </div>
    );
  }

  const startSession = () => {
    const seed = (Date.now() ^ Math.floor(Math.random() * 1e6)) >>> 0;
    const session = generateBktSession(skillId, seed);
    setItems(session);
    setOpen(true);
    setIdx(0);
    setPicked(null);
    setDone(false);
  };

  const verdict =
    asked === 0
      ? 'غير مُقاس بعد'
      : pL >= 0.85
        ? `متقَنة (${Math.round(pL * 100)}%)`
        : pL <= 0.35
          ? `فجوة مُقاسة (${Math.round(pL * 100)}%)`
          : `قيد القياس (${Math.round(pL * 100)}%)`;

  const verdictColor =
    asked === 0
      ? 'text-[#64606E] dark:text-[#94A3B8]'
      : pL >= 0.85
        ? 'text-[#146C43] dark:text-[#34D399]'
        : pL <= 0.35
          ? 'text-[#B42318] dark:text-[#F87171]'
          : 'text-[#6C22A6] dark:text-[#C084FC]';

  if (!open) {
    return (
      <div className="rounded-md border border-[#E2DDD2] bg-[#FAF8F3] p-2.5 dark:border-[#242C40] dark:bg-[#0D1322]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[10.5px] text-[#64606E] dark:text-[#94A3B8]">
              التشخيص التكيفي (BKT · أسئلة بارامترية)
            </div>
            <div className={`text-xs font-bold ${verdictColor}`}>
              {verdict}
              {asked > 0 && (
                <span className="font-mono-math mr-1.5 text-[11px] font-normal text-[#64606E] dark:text-[#94A3B8]">
                  · {correct}/{asked}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={startSession}
            className="rounded-md bg-[#6C22A6] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#531882] dark:bg-[#B779FF] dark:text-[#0A0E1A]"
          >
            {asked > 0 ? 'إعادة القياس (أسئلة جديدة)' : 'ابدأ اختبار المهارة (3 أسئلة)'}
          </button>
        </div>
      </div>
    );
  }

  if (done || !items || items.length === 0) {
    return (
      <div className="rounded-md border border-[#6C22A6]/50 bg-[#FFFFFF] p-3 dark:border-[#B779FF]/50 dark:bg-[#111624]">
        <div className="text-[11px] text-[#64606E] dark:text-[#94A3B8]">
          نتيجة القياس البايزي (BKT) — <span className="font-mono-math">{skillId}</span>
        </div>
        <div className={`my-1 text-sm font-bold ${verdictColor}`}>
          {verdict} · ({correct}/{asked})
        </div>
        <div className="mb-2.5 text-[11.5px] text-[#64606E] dark:text-[#94A3B8]">
          تم تحديث درجة إتقان المهارة ولونها على الخريطة ومسار التعلّم مباشرة.
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={startSession}
            className="rounded border border-[#E2DDD2] bg-[#FAF8F3] px-2.5 py-1 text-[11px] font-semibold text-[#17161B] hover:border-[#6C22A6] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#F3F4F6]"
          >
            إعادة القياس بأسئلة جديدة
          </button>
          {onOpenLearningPath && (
            <button
              type="button"
              onClick={() => onOpenLearningPath(skillId)}
              className="rounded bg-[#6C22A6] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#531882] dark:bg-[#B779FF] dark:text-[#0A0E1A]"
            >
              ⇢ عرض مسار التعلّم لهذه المهارة
            </button>
          )}
        </div>
      </div>
    );
  }

  const currentItem = items[idx];

  const handlePick = (optIndex: number) => {
    if (picked !== null) return;
    setPicked(optIndex);
    const ok = currentItem.opts[optIndex].ok;
    const nextPL = bktUpdate(pL, ok, conf);
    setPL(nextPL);
    setAsked((a) => a + 1);
    if (ok) setCorrect((c) => c + 1);
    onMasteryUpdate(skillId, nextPL);
    if (!ok) onWrongAnswer?.();
  };

  return (
    <div className="rounded-md border border-[#D5CFC2] bg-[#FFFFFF] p-3 dark:border-[#2A3348] dark:bg-[#111624]">
      <div className="mb-2 flex items-center justify-between text-[11px] text-[#64606E] dark:text-[#94A3B8]">
        <span>
          سؤال {idx + 1} / {items.length} · <span className="font-mono-math">{skillId}</span>
        </span>
        <span className={`font-mono-math font-bold ${verdictColor}`}>
          BKT: {Math.round(pL * 100)}%
        </span>
      </div>

      <div className="mb-2.5 text-[13px] font-bold leading-relaxed text-[#17161B] dark:text-[#F3F4F6]">
        <MathText text={currentItem.q} />
      </div>

      {/* Confidence selector */}
      <div className="mb-2.5 flex items-center gap-1.5 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
        <span>ثقتك:</span>
        {CONF_OPTIONS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            disabled={picked !== null}
            onClick={() => setConf(key)}
            className={`rounded border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
              conf === key
                ? 'border-[#6C22A6] bg-[#6C22A6] text-white dark:border-[#B779FF] dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                : 'border-[#E2DDD2] bg-[#FAF8F3] text-[#64606E] hover:border-[#6C22A6] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#94A3B8]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 4 Misconception-bound options */}
      <div className="grid grid-cols-2 gap-1.5">
        {currentItem.opts.map((opt, i) => {
          let cls =
            'border-[#E2DDD2] bg-[#FAF8F3] text-[#17161B] hover:border-[#6C22A6] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#F3F4F6]';
          if (picked !== null) {
            if (opt.ok) {
              cls =
                'border-[#146C43] bg-[#146C43]/12 text-[#17161B] font-bold dark:border-[#34D399] dark:text-[#F3F4F6]';
            } else if (i === picked) {
              cls =
                'border-[#B42318] bg-[#B42318]/12 text-[#B42318] dark:border-[#F87171] dark:text-[#F87171]';
            }
          }
          return (
            <button
              key={i}
              type="button"
              disabled={picked !== null}
              onClick={() => handlePick(i)}
              className={`rounded-md border px-2 py-2 text-center text-xs transition-colors ${cls}`}
            >
              <MathText text={opt.v} />
            </button>
          );
        })}
      </div>

      {/* Misconception diagnostic feedback */}
      {picked !== null && (
        <>
          <div
            className={`mt-2.5 rounded-md border px-2.5 py-2 text-[11.5px] leading-relaxed ${
              currentItem.opts[picked].ok
                ? 'border-[#146C43]/50 bg-[#146C43]/6 text-[#146C43] dark:border-[#34D399]/50 dark:text-[#34D399]'
                : 'border-[#B42318]/50 bg-[#B42318]/6 text-[#B42318] dark:border-[#F87171]/50 dark:text-[#F87171]'
            }`}
          >
            <strong>
              {currentItem.opts[picked].ok ? '✓ صحيح — ' : '✗ تشخيص الخطأ: '}
            </strong>
            <MathText text={currentItem.opts[picked].why} />
          </div>
          <div className="mt-2.5 flex justify-end">
            <button
              type="button"
              onClick={() => {
                if (idx + 1 < items.length) {
                  setIdx((n) => n + 1);
                  setPicked(null);
                } else {
                  setDone(true);
                }
              }}
              className="rounded-md bg-[#6C22A6] px-3 py-1.5 text-[11.5px] font-bold text-white hover:bg-[#531882] dark:bg-[#B779FF] dark:text-[#0A0E1A]"
            >
              {idx + 1 < items.length ? 'السؤال التالي ←' : 'إنهاء وحفظ النتيجة'}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
