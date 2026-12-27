import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { MathText } from './MathText';
import { Adaptive4amRemediationSheet } from './Adaptive4amRemediationSheet';
import { PhonePadDesktopBridge } from './PhonePadDesktopBridge';
import type { SavedPhonePadDrawing } from '../lib/phonePadProtocol';
import {
  ADAPTIVE_4AM_ACTIVE_SESSION_KEY,
  ADAPTIVE_ENGINE_VERSION,
  DEFAULT_MAX_DURATION_MS,
  DEFAULT_MAX_ITEMS,
  PILOT_BANK_4AM,
  appendSessionResponse,
  computeRetentionFollowUps,
  createAdaptiveSessionRecord,
  createLocalStorageAdapter,
  isNumericAnswerCorrect,
  nextStep,
  shuffleChoicesForSession,
  type Adaptive4amBank,
  type AdaptiveReport,
  type AdaptiveSessionRecord,
  type Confidence,
  type Item,
  type Response,
} from '../lib/adaptive4am';

const ARABIC_CHOICE_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ'] as const;

const CONFIDENCE_OPTIONS: ReadonlyArray<{ value: Confidence; labelAr: string }> = [
  { value: 'sure', labelAr: 'متأكد' },
  { value: 'unsure', labelAr: 'غير متأكد' },
  { value: 'guess', labelAr: 'تخمين' },
];

export interface Adaptive4amStudentFlowProps {
  bank?: Adaptive4amBank;
  onExit: () => void;
  onOpenTextbook4AM?: (pageId?: string) => void;
  classId?: string;
}

type ScreenPhase = 'intro' | 'active' | 'done';

export const Adaptive4amStudentFlow: React.FC<Adaptive4amStudentFlowProps> = ({
  bank = PILOT_BANK_4AM,
  onExit,
  onOpenTextbook4AM,
  classId,
}) => {
  const storage = useMemo(() => createLocalStorageAdapter(), []);
  const [phase, setPhase] = useState<ScreenPhase>('intro');
  const [session, setSession] = useState<AdaptiveSessionRecord | null>(null);
  const [resumableSession, setResumableSession] = useState<AdaptiveSessionRecord | null>(null);
  const [classCodeInput, setClassCodeInput] = useState<string>(classId || '');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Per-item interaction state (reset whenever active item changes)
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [numericValue, setNumericValue] = useState<string>('');
  const [isDontKnow, setIsDontKnow] = useState<boolean>(false);
  const [confidence, setConfidence] = useState<Confidence | null>(null);
  const itemShownAtRef = useRef<number>(Date.now());
  // Follow-up transfer & retention inputs keyed by itemId
  const [followUpDrafts, setFollowUpDrafts] = useState<Record<string, string>>({});
  const [followUpPhoneDrawings, setFollowUpPhoneDrawings] = useState<
    Record<string, SavedPhonePadDrawing>
  >({});

  // Check for an existing in-progress session in localStorage on mount
  useEffect(() => {
    try {
      const savedId = window.localStorage.getItem(ADAPTIVE_4AM_ACTIVE_SESSION_KEY);
      if (!savedId) return;
      const loaded = storage.load(savedId);
      if (loaded && !(loaded instanceof Promise) && loaded.itemBankVersion === bank.version) {
        const probe = nextStep(bank.graph, bank.items, loaded.responses, Date.now(), {
          startedAtMs: Date.parse(loaded.startedAt),
        });
        if ('item' in probe && loaded.responses.length > 0) {
          setResumableSession(loaded);
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }, [bank, storage]);

  // Keep remaining-time clock fresh every 15 seconds while active
  useEffect(() => {
    if (phase !== 'active') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const engineResult = useMemo(() => {
    if (!session) return null;
    const startedAtMs = Date.parse(session.startedAt);
    return nextStep(bank.graph, bank.items, session.responses, nowMs, {
      startedAtMs: Number.isFinite(startedAtMs) ? startedAtMs : undefined,
      maxItems: DEFAULT_MAX_ITEMS,
      maxDurationMs: DEFAULT_MAX_DURATION_MS,
    });
  }, [bank, session, nowMs]);

  const activeItem: Item | null =
    engineResult && 'item' in engineResult ? engineResult.item : null;
  const completedReport: AdaptiveReport | null =
    engineResult && 'done' in engineResult ? engineResult.done : null;

  // Transition automatically to completion screen when engine finishes
  useEffect(() => {
    if (phase === 'active' && completedReport) {
      setPhase('done');
    }
  }, [phase, completedReport]);

  // Reset per-item inputs whenever the served item changes
  useEffect(() => {
    setSelectedChoiceId(null);
    setNumericValue('');
    setIsDontKnow(false);
    setConfidence(null);
    itemShownAtRef.current = Date.now();
  }, [activeItem?.id]);

  const shuffledChoices = useMemo(() => {
    if (!session || !activeItem || activeItem.format !== 'qcm') return [];
    return shuffleChoicesForSession(session.sessionId, activeItem);
  }, [session, activeItem]);

  const skillNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const n of bank.graph.nodes) {
      map.set(n.skillId, n.nameAr);
    }
    return map;
  }, [bank.graph.nodes]);

  const syncServerBestEffort = (
    method: 'create' | 'append',
    rec: AdaptiveSessionRecord,
    response?: Response
  ) => {
    try {
      if (method === 'create') {
        void fetch('/api/adaptive4am/sessions?adaptive4am=1', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-qed-adaptive4am': '1' },
          body: JSON.stringify({
            sessionId: rec.sessionId,
            itemBankVersion: rec.itemBankVersion,
            engineVersion: rec.engineVersion,
            studentPseudoId: rec.studentPseudoId,
            classId: rec.classId,
          }),
        }).catch(() => {});
      } else if (response) {
        void fetch(
          `/api/adaptive4am/sessions/${encodeURIComponent(rec.sessionId)}/responses?adaptive4am=1`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-qed-adaptive4am': '1' },
            body: JSON.stringify(response),
          }
        ).catch(() => {});
      }
    } catch {
      // Offline / local-first resilient
    }
  };

  const handleStartFresh = () => {
    const now = Date.now();
    const rec = createAdaptiveSessionRecord({
      track: bank.track,
      itemBankVersion: bank.version,
      engineVersion: ADAPTIVE_ENGINE_VERSION,
      classId: classCodeInput.trim() || undefined,
      now,
    });
    storage.save(rec);
    syncServerBestEffort('create', rec);
    setSession(rec);
    setResumableSession(null);
    setNowMs(now);
    setPhase('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResume = () => {
    if (!resumableSession) return;
    setSession(resumableSession);
    setNowMs(Date.now());
    setPhase('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const hasAnswer =
    isDontKnow ||
    (activeItem?.format === 'qcm' && Boolean(selectedChoiceId)) ||
    (activeItem?.format === 'numeric' && numericValue.trim().length > 0);

  const canSubmit = isDontKnow || (hasAnswer && confidence !== null);

  const handleSubmitResponse = () => {
    if (!session || !activeItem || !canSubmit) return;
    const now = Date.now();
    const elapsedOnItem = Math.max(100, now - itemShownAtRef.current);

    let choiceId: string | 'dont_know' = 'dont_know';
    let correct: boolean | null = false;

    if (isDontKnow) {
      choiceId = 'dont_know';
      correct = false;
    } else if (activeItem.format === 'qcm' && selectedChoiceId) {
      choiceId = selectedChoiceId;
      correct = selectedChoiceId === activeItem.answer;
    } else if (activeItem.format === 'numeric') {
      choiceId = numericValue.trim();
      correct = isNumericAnswerCorrect(numericValue, activeItem.answer);
    }

    const response: Response = {
      itemId: activeItem.id,
      choiceId,
      correct,
      ...(isDontKnow ? {} : { confidence: confidence ?? 'unsure' }),
      ms: elapsedOnItem,
      at: new Date(now).toISOString(),
    };

    const updated = appendSessionResponse(session, response, now);
    storage.save(updated);
    syncServerBestEffort('append', updated, response);
    setSession(updated);
    setNowMs(now);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const followUps = useMemo(() => {
    if (!session) return [];
    return computeRetentionFollowUps(bank.graph, bank.items, session.responses, nowMs);
  }, [bank, session, nowMs]);

  const handleSubmitFollowUp = (item: Item) => {
    if (!session) return;
    const raw = (followUpDrafts[item.id] || '').trim();
    const phoneDrw = followUpPhoneDrawings[item.id];
    const effectiveAnswer =
      raw || (phoneDrw ? `إجابة مكتوبة بالهاتف (لوح ${phoneDrw.roomId.slice(0, 8)})` : '');
    if (!effectiveAnswer) return;
    const now = Date.now();
    // Open answers remain provisional (correct: null) until teacher confirmation;
    // numeric retention answers are checked immediately (failed retention returns skill to confirmed).
    const correct: boolean | null =
      item.format === 'numeric' ? isNumericAnswerCorrect(effectiveAnswer, item.answer) : null;
    const response: Response = {
      itemId: item.id,
      choiceId:
        raw && phoneDrw
          ? `${raw} [مرفق: كتابة بالهاتف]`
          : effectiveAnswer,
      correct,
      ms: 30_000,
      at: new Date(now).toISOString(),
    };
    const updated = appendSessionResponse(session, response, now);
    storage.save(updated);
    if (phoneDrw) {
      try {
        window.localStorage.setItem(
          `qed_adaptive4am_phone_drawing:${session.sessionId}:${item.id}`,
          JSON.stringify(phoneDrw)
        );
      } catch {
        // ignore quota errors
      }
    }
    syncServerBestEffort('append', updated, response);
    setSession(updated);
    setNowMs(now);
    setFollowUpDrafts((prev) => ({ ...prev, [item.id]: '' }));
  };

  const remainingMinutes = useMemo(() => {
    if (!session) return 20;
    const elapsed = Math.max(0, nowMs - Date.parse(session.startedAt));
    return Math.max(0, Math.ceil((DEFAULT_MAX_DURATION_MS - elapsed) / 60_000));
  }, [session, nowMs]);

  const itemNumber = (session?.responses.length ?? 0) + 1;
  const progressPct = Math.min(
    100,
    Math.round(((session?.responses.length ?? 0) / DEFAULT_MAX_ITEMS) * 100)
  );

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#FAF9F6] text-[#14201A] antialiased"
      style={{ fontFamily: "'IBM Plex Sans Arabic', system-ui, sans-serif" }}
    >
      {/* Unified Student Header (56px, matches design/DESIGN.md) */}
      <header className="print:hidden sticky top-0 z-20 h-14 border-b border-[#DDD9D0] bg-[#FAF9F6]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full max-w-[540px] items-center justify-between px-4">
          <div className="flex items-center gap-3 min-w-0">
            <span
              dir="ltr"
              className="inline-flex items-center gap-1.5 text-[18px] font-bold tracking-[4px] text-[#14201A] select-none shrink-0"
            >
              <span>QED</span>
              <span
                className="inline-block h-[11px] w-[11px] bg-[#C8372D]"
                aria-hidden="true"
              />
            </span>
            <span className="text-[#DDD9D0]" aria-hidden="true">
              |
            </span>
            <span className="truncate text-[13px] font-medium text-[#5C655F]">
              تشخيص تكيفي · 4AM
            </span>
          </div>

          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-[40px] items-center gap-1.5 px-2.5 text-[13px] font-medium text-[#5C655F] transition-colors hover:text-[#14201A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F6F80]"
          >
            <span>خروج</span>
            <ArrowRight className="h-4 w-4 rotate-180" aria-hidden="true" />
          </button>
        </div>
      </header>

      <main
        className={`mx-auto w-full px-4 pt-6 pb-24 print:max-w-none print:p-0 ${
          phase === 'done' ? 'max-w-[740px]' : 'max-w-[540px]'
        }`}
      >
        {/* ======================== SCREEN 1: INTRO / RESUME ======================== */}
        {phase === 'intro' && (
          <section className="space-y-6">
            <div className="space-y-3">
              <p className="text-[13px] text-[#5C655F]">
                السنة الرابعة متوسط · 20 دقيقة كحد أقصى · بدون تلميحات
              </p>
              <h1 className="text-[24px] leading-[1.4] font-bold text-[#14201A]">
                تشخيص تكيفي في الرياضيات
              </h1>
              <p className="text-[15px] leading-[1.75] text-[#5C655F]">
                يختار النظام كل سؤال بناءً على إجابتك السابقة ليحدّد الفجوات بدقة وبأقل عدد من الأسئلة. لا تُعرض النتيجة أثناء الاختبار؛ إذا لم تعرف الجواب اختر «لا أعرف» بصدق.
              </p>
            </div>

            {resumableSession && (
              <div className="space-y-3 border border-[#DDD9D0] bg-white p-4 rounded-lg">
                <div className="space-y-1">
                  <h2 className="text-[15px] font-semibold text-[#14201A]">
                    لديك جلسة غير مكتملة
                  </h2>
                  <p className="text-[13px] text-[#5C655F]">
                    أجبت عن {resumableSession.responses.length} أسئلة · الرمز{' '}
                    <span dir="ltr" className="font-mono text-[#14201A]">
                      {resumableSession.studentPseudoId}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResume}
                  className="w-full min-h-[48px] rounded-lg bg-[#1F6F80] px-4 py-3 text-[15px] font-semibold text-white transition-colors hover:bg-[#195a68] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F6F80]"
                >
                  متابعة من حيث توقفت
                </button>
              </div>
            )}

            <div className="space-y-4 border-t border-[#DDD9D0] pt-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="adaptive4am-class-code"
                  className="block text-[13px] font-medium text-[#5C655F]"
                >
                  رمز القسم (اختياري — بدون كتابة اسمك)
                </label>
                <input
                  id="adaptive4am-class-code"
                  type="text"
                  dir="ltr"
                  value={classCodeInput}
                  onChange={(e) => setClassCodeInput(e.target.value)}
                  placeholder="4AM-A"
                  maxLength={32}
                  className="w-full min-h-[46px] rounded-lg border border-[#DDD9D0] bg-white px-3.5 text-left text-[15px] text-[#14201A] placeholder:text-[#5C655F]/50 focus:border-[#1F6F80] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={handleStartFresh}
                className={`w-full min-h-[50px] rounded-lg px-4 py-3 text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F6F80] ${
                  resumableSession
                    ? 'border border-[#DDD9D0] bg-white text-[#14201A] hover:bg-[#EBE5DC]'
                    : 'bg-[#1F6F80] text-white hover:bg-[#195a68]'
                }`}
              >
                {resumableSession ? 'بدء جلسة جديدة' : 'ابدأ التشخيص الآن'}
              </button>
            </div>
          </section>
        )}

        {/* ======================== SCREEN 2: ACTIVE QUESTION (1 AT A TIME) ======================== */}
        {phase === 'active' && session && activeItem && (
          <section className="space-y-6" aria-live="polite">
            {/* Quiet unboxed progress metadata + hairline bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[13px] text-[#5C655F] tabular-nums">
                <span>السؤال {itemNumber}</span>
                <span>
                  المتبقي نحو {remainingMinutes} د ·{' '}
                  <span dir="ltr" className="font-mono text-[12px]">
                    {session.studentPseudoId}
                  </span>
                </span>
              </div>
              <div
                className="h-[3px] w-full overflow-hidden rounded-full bg-[#EBE5DC]"
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full bg-[#1F6F80] transition-all duration-300"
                  style={{ width: `${Math.max(5, progressPct)}%` }}
                />
              </div>
            </div>

            {/* Question Stem — RTL Arabic with isolated LTR KaTeX */}
            <article className="rounded-lg border border-[#DDD9D0] bg-white p-5">
              <div className="text-[17px] leading-[1.95] font-medium text-[#14201A] overflow-x-auto max-w-full">
                <MathText text={activeItem.stem} />
              </div>
            </article>

            {/* Choices (QCM) OR Short Numeric Input */}
            {activeItem.format === 'qcm' ? (
              <div className="space-y-2.5" role="radiogroup" aria-label="خيارات الإجابة">
                {shuffledChoices.map((choice, idx) => {
                  const isSelected = !isDontKnow && selectedChoiceId === choice.id;
                  const letter = ARABIC_CHOICE_LETTERS[idx] ?? String(idx + 1);
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => {
                        setIsDontKnow(false);
                        setSelectedChoiceId(choice.id);
                      }}
                      className={`flex w-full min-h-[54px] items-center gap-3 rounded-lg border px-4 py-3 text-right transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F6F80] ${
                        isSelected
                          ? 'border-[#1F6F80] bg-[#EBE5DC] ring-1 ring-[#1F6F80]'
                          : 'border-[#DDD9D0] bg-white hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[13px] font-bold ${
                          isSelected
                            ? 'bg-[#1F6F80] text-white'
                            : 'border border-[#DDD9D0] text-[#5C655F]'
                        }`}
                      >
                        {letter}
                      </span>
                      <span className="flex-1 min-w-0 overflow-x-auto text-[16px] leading-[1.7] text-[#14201A]">
                        <MathText text={choice.text} inlineOnly />
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                <label
                  htmlFor="adaptive4am-numeric-input"
                  className="block text-[14px] font-medium text-[#14201A]"
                >
                  اكتب النتيجة العددية:
                </label>
                <input
                  id="adaptive4am-numeric-input"
                  type="text"
                  dir="ltr"
                  inputMode="decimal"
                  autoComplete="off"
                  value={numericValue}
                  onChange={(e) => {
                    setIsDontKnow(false);
                    setNumericValue(e.target.value);
                  }}
                  placeholder="مثال: 15 أو -3"
                  className="w-full min-h-[52px] rounded-lg border border-[#DDD9D0] bg-white px-4 text-left font-mono text-[18px] text-[#14201A] placeholder:text-right placeholder:font-sans placeholder:text-[14px] placeholder:text-[#5C655F]/60 focus:border-[#1F6F80] focus:outline-none"
                />
              </div>
            )}

            {/* Dedicated "لا أعرف" button on every diagnostic item */}
            <button
              type="button"
              aria-pressed={isDontKnow}
              onClick={() => {
                setIsDontKnow(true);
                setSelectedChoiceId(null);
                setNumericValue('');
                setConfidence(null);
              }}
              className={`w-full min-h-[48px] rounded-lg border px-4 py-2.5 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F6F80] ${
                isDontKnow
                  ? 'border-[#14201A] bg-[#EBE5DC] text-[#14201A] font-semibold'
                  : 'border-dashed border-[#DDD9D0] bg-transparent text-[#5C655F] hover:border-[#14201A]/40 hover:text-[#14201A]'
              }`}
            >
              لا أعرف
            </button>

            {/* Confidence tap (required for non-dont_know answers) */}
            {!isDontKnow && hasAnswer && (
              <div className="space-y-2.5 border-t border-[#DDD9D0] pt-4">
                <p className="text-[14px] font-medium text-[#14201A]">
                  ما مدى تأكدك من إجابتك؟
                </p>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="مستوى الثقة">
                  {CONFIDENCE_OPTIONS.map((opt) => {
                    const active = confidence === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setConfidence(opt.value)}
                        className={`min-h-[46px] rounded-lg border px-2 py-2.5 text-[14px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F6F80] ${
                          active
                            ? 'border-[#1F6F80] bg-[#1F6F80] text-white'
                            : 'border-[#DDD9D0] bg-white text-[#14201A] hover:bg-[#EBE5DC]'
                        }`}
                      >
                        {opt.labelAr}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Primary Submit Action — NO right/wrong feedback, moves directly to next item */}
            <div className="pt-2">
              <button
                type="button"
                disabled={!canSubmit}
                onClick={handleSubmitResponse}
                className="w-full min-h-[52px] rounded-lg bg-[#1F6F80] px-5 py-3 text-[16px] font-semibold text-white transition-colors hover:bg-[#195a68] disabled:cursor-not-allowed disabled:bg-[#DDD9D0] disabled:text-[#5C655F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F6F80]"
              >
                متابعة
              </button>
            </div>
          </section>
        )}

        {/* ======================== SCREEN 3: COMPLETION SUMMARY + A4 SHEET + FOLLOW-UP ======================== */}
        {phase === 'done' && session && completedReport && (
          <section className="space-y-6">
            <div className="print:hidden space-y-2 border-b border-[#DDD9D0] pb-5">
              <p className="text-[13px] text-[#5C655F] tabular-nums">
                {completedReport.itemsServed} أسئلة ·{' '}
                {Math.max(1, Math.round(completedReport.elapsedMs / 60_000))} دقيقة ·{' '}
                <span dir="ltr" className="font-mono text-[12px]">
                  {session.studentPseudoId}
                </span>
              </p>
              <h1 className="text-[22px] font-bold text-[#14201A]">
                انتهى التشخيص التكيفي
              </h1>
              <p className="text-[15px] leading-[1.7] text-[#5C655F]">
                هذه خريطة أولية لنقاط القوة والفجوات المؤكّدة مرتّبة حسب المكتسبات القبلية.
              </p>
            </div>

            {/* Printable Parent-Readable A4 Remediation Sheet (max 3 gaps, prerequisites first) */}
            <Adaptive4amRemediationSheet
              report={completedReport}
              bank={bank}
              studentPseudoId={session.studentPseudoId}
              nowMs={nowMs}
              onOpenTextbook4AM={onOpenTextbook4AM}
            />

            {/* Follow-up: Open Transfer & Scheduled 5–7 Day Retention Check */}
            {followUps.length > 0 && (
              <div className="print:hidden space-y-3 border-t border-[#DDD9D0] pt-5">
                <h2 className="text-[16px] font-bold text-[#14201A]">
                  المتابعة بعد المراجعة (التحويل وفحص الاحتفاظ المؤجّل)
                </h2>
                <p className="text-[13.5px] leading-[1.7] text-[#5C655F]">
                  لا تنتقل المهارة إلى «متقن» إلا بعد إنجاز مهمة التحويل (بتأكيد الأستاذ) ثم النجاح في فحص الاحتفاظ بعد 5 إلى 7 أيام.
                </p>
                <div className="space-y-3">
                  {followUps.map((fu) => (
                    <div
                      key={fu.skillId}
                      className="rounded-lg border border-[#DDD9D0] bg-white p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-[15px] font-semibold text-[#14201A]">
                          {fu.skillNameAr}
                        </h3>
                        <span className="text-[12px] font-medium text-[#5C655F]">
                          {fu.action === 'mastered'
                            ? 'متقن بعد فحص الاحتفاظ'
                            : fu.action === 'retention_due'
                              ? 'فحص الاحتفاظ مستحق الآن'
                              : fu.action === 'retention_scheduled'
                                ? `مؤجّل إلى ${fu.retentionWindowEarliestIso} – ${fu.retentionWindowLatestIso}`
                                : fu.action === 'transfer_pending_teacher_mark'
                                  ? 'إجابة التحويل بانتظار تصحيح الأستاذ'
                                  : 'مطلوب مهمة تحويل مستقلة (0 تلميحات)'}
                        </span>
                      </div>

                      {fu.action === 'needs_transfer' && fu.transferItem && (
                        <div className="space-y-2 pt-1">
                          <div className="text-[14px] leading-[1.75] text-[#14201A]">
                            <MathText text={fu.transferItem.stem} />
                          </div>
                          <textarea
                            rows={2}
                            value={followUpDrafts[fu.transferItem.id] || ''}
                            onChange={(e) =>
                              setFollowUpDrafts((prev) => ({
                                ...prev,
                                [fu.transferItem!.id]: e.target.value,
                              }))
                            }
                            placeholder="اكتب حلك المستقل هنا ليراجعه الأستاذ..."
                            className="w-full rounded-lg border border-[#DDD9D0] bg-[#FAF9F6] p-3 text-[14px] text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                          />
                          <PhonePadDesktopBridge
                            key={`transfer-pad-${fu.transferItem.id}`}
                            questionLabel={`التحويل · ${fu.skillNameAr}`}
                            compact
                            value={followUpPhoneDrawings[fu.transferItem.id] ?? null}
                            onChange={(nextDrw) =>
                              setFollowUpPhoneDrawings((prev) => {
                                if (!nextDrw) {
                                  const copy = { ...prev };
                                  delete copy[fu.transferItem!.id];
                                  return copy;
                                }
                                return { ...prev, [fu.transferItem!.id]: nextDrw };
                              })
                            }
                          />
                          <button
                            type="button"
                            disabled={
                              !(followUpDrafts[fu.transferItem.id] || '').trim() &&
                              !followUpPhoneDrawings[fu.transferItem.id]?.strokes.length
                            }
                            onClick={() => handleSubmitFollowUp(fu.transferItem!)}
                            className="min-h-[44px] rounded-lg bg-[#1F6F80] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#195a68] disabled:bg-[#DDD9D0] disabled:text-[#5C655F]"
                          >
                            إرسال إجابة التحويل للمراجعة
                          </button>
                        </div>
                      )}

                      {fu.action === 'retention_due' && fu.retentionItem && (
                        <div className="space-y-2 pt-1">
                          <div className="text-[14px] leading-[1.75] text-[#14201A]">
                            <MathText text={fu.retentionItem.stem} />
                          </div>
                          <input
                            type="text"
                            dir={fu.retentionItem.format === 'numeric' ? 'ltr' : 'rtl'}
                            value={followUpDrafts[fu.retentionItem.id] || ''}
                            onChange={(e) =>
                              setFollowUpDrafts((prev) => ({
                                ...prev,
                                [fu.retentionItem!.id]: e.target.value,
                              }))
                            }
                            placeholder="اكتب إجابتك بدون تلميحات..."
                            className="w-full min-h-[46px] rounded-lg border border-[#DDD9D0] bg-[#FAF9F6] px-3 text-[15px] text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={!(followUpDrafts[fu.retentionItem.id] || '').trim()}
                            onClick={() => handleSubmitFollowUp(fu.retentionItem!)}
                            className="min-h-[44px] rounded-lg bg-[#228055] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#1b6945] disabled:bg-[#DDD9D0] disabled:text-[#5C655F]"
                          >
                            تأكيد إجابة فحص الاحتفاظ
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Other Status Buckets (screen-only, plain unboxed typography) */}
            <div className="print:hidden space-y-4">
              {(completedReport.unstableSkills.length > 0 ||
                completedReport.suspectedGaps.length > 0) && (
                <div className="space-y-1.5 border-t border-[#DDD9D0] pt-4">
                  <h2 className="text-[15px] font-semibold text-[#14201A]">
                    مهارات غير مستقرة أو تحتاج تثبيتاً
                  </h2>
                  <ul className="space-y-1 text-[14px] text-[#5C655F]">
                    {[...completedReport.suspectedGaps, ...completedReport.unstableSkills].map(
                      (sid) => (
                        <li key={sid}>· {skillNameMap.get(sid) || sid}</li>
                      )
                    )}
                  </ul>
                </div>
              )}

              {completedReport.likelySkills.length > 0 && (
                <div className="space-y-1.5 border-t border-[#DDD9D0] pt-4">
                  <h2 className="text-[15px] font-semibold text-[#228055]">
                    مهارات مرجّحة الإتقان ({completedReport.likelySkills.length})
                  </h2>
                  <ul className="space-y-1 text-[14px] text-[#5C655F]">
                    {completedReport.likelySkills.map((sid) => (
                      <li key={sid}>· {skillNameMap.get(sid) || sid}</li>
                    ))}
                  </ul>
                </div>
              )}

              {completedReport.inferredSkills.length > 0 && (
                <div className="space-y-1.5 border-t border-[#DDD9D0] pt-4">
                  <h2 className="text-[15px] font-semibold text-[#14201A]">
                    مكتسبات قبلية مُستنتجة (غير مفحوصة مباشرة)
                  </h2>
                  <ul className="space-y-1 text-[14px] text-[#5C655F]">
                    {completedReport.inferredSkills.map((sid) => (
                      <li key={sid}>· {skillNameMap.get(sid) || sid}</li>
                    ))}
                  </ul>
                </div>
              )}

              {completedReport.notAssessedSkills.length > 0 && (
                <div className="space-y-1.5 border-t border-[#DDD9D0] pt-4">
                  <h2 className="text-[15px] font-semibold text-[#5C655F]">
                    مهارات لم تُقيَّم في هذه الجلسة ({completedReport.notAssessedSkills.length})
                  </h2>
                  <ul className="space-y-1 text-[14px] text-[#5C655F]">
                    {completedReport.notAssessedSkills.map((sid) => (
                      <li key={sid}>· {skillNameMap.get(sid) || sid}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-col gap-2.5 border-t border-[#DDD9D0] pt-5">
                <button
                  type="button"
                  onClick={handleStartFresh}
                  className="inline-flex w-full min-h-[48px] items-center justify-center gap-2 rounded-lg border border-[#DDD9D0] bg-white px-4 py-2.5 text-[15px] font-semibold text-[#14201A] hover:bg-[#EBE5DC]"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>بدء جلسة جديدة</span>
                </button>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
