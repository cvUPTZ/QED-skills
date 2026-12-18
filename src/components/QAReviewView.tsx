import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, RotateCcw, Search, ShieldCheck, X } from 'lucide-react';
import { GRADE_LABELS_AR, GRADE_ORDER, NODE_BY_ID } from '../lib/curriculum';
import { resolvePrimarySkill } from '../lib/decomposition';
import {
  BankItem,
  QA_STATE_LABELS_AR,
  QAChecklist,
  QAState,
  cleanExpectedText,
  getAllBankItems,
  humanItemTitle,
  loadQAAuditLog,
  resetAllQAOverrides,
  transitionQAItem,
} from '../lib/qaStore';
import { MathText } from './MathText';

interface QAReviewViewProps {
  qaRevision: number;
  onQAChanged: () => void;
}

const DEFAULT_CHECKLIST: QAChecklist = {
  math_ok: false,
  mapping_ok: false,
  rubric_ok: false,
  language_ok: false,
};

function stateDotColor(state: QAState): string {
  if (state === 'published' || state === 'approved') return '#146C43';
  if (state === 'rejected' || state === 'retired') return '#B42318';
  if (state === 'draft') return '#A16207';
  return '#6C22A6';
}

export const QAReviewView: React.FC<QAReviewViewProps> = ({
  qaRevision,
  onQAChanged,
}) => {
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [stateFilter, setStateFilter] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string>('');

  // Form fields for active review item
  const [reviewer, setReviewer] = useState<string>('أ. سليم بن عمر');
  const [notes, setNotes] = useState<string>('');
  const [verifiedExpected, setVerifiedExpected] = useState<string>('');
  const [checklist, setChecklist] = useState<QAChecklist>(DEFAULT_CHECKLIST);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const items = useMemo(() => {
    void qaRevision;
    return getAllBankItems();
  }, [qaRevision]);

  const auditLog = useMemo(() => {
    void qaRevision;
    return loadQAAuditLog();
  }, [qaRevision]);

  const counts = useMemo(() => {
    let draft = 0;
    let inReview = 0;
    let published = 0;
    let rejected = 0;
    for (const it of items) {
      if (it.gate === 'draft') draft++;
      else if (it.gate === 'published') published++;
      else if (it.gate === 'rejected' || it.gate === 'retired') rejected++;
      else inReview++;
    }
    return { total: items.length, draft, inReview, published, rejected };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (gradeFilter !== 'ALL' && it.grade !== gradeFilter) return false;
      if (stateFilter === 'pending') {
        if (it.gate === 'published' || it.gate === 'rejected' || it.gate === 'retired') return false;
      } else if (stateFilter !== 'ALL' && it.gate !== stateFilter) {
        return false;
      }
      if (q) {
        const hay = `${it.id} ${humanItemTitle(it)} ${it.prompt} ${it.skills.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, gradeFilter, stateFilter, search]);

  const activeItem: BankItem | null = useMemo(() => {
    if (filteredItems.length === 0) return null;
    return filteredItems.find((i) => i.id === selectedId) ?? filteredItems[0];
  }, [filteredItems, selectedId]);

  const loadItemIntoForm = (item: BankItem) => {
    setSelectedId(item.id);
    setVerifiedExpected(cleanExpectedText(item.expected));
    setNotes(item.qa_review?.notes ?? '');
    if (item.qa_review?.checklist) {
      setChecklist(item.qa_review.checklist);
    } else if (item.gate === 'published') {
      setChecklist({ math_ok: true, mapping_ok: true, rubric_ok: true, language_ok: true });
    } else {
      setChecklist(DEFAULT_CHECKLIST);
    }
    setFeedback(null);
  };

  // Keep form synced on initial mount or filter change if needed
  const [lastSyncedId, setLastSyncedId] = useState<string>('');
  if (activeItem && activeItem.id !== lastSyncedId) {
    setLastSyncedId(activeItem.id);
    setVerifiedExpected(cleanExpectedText(activeItem.expected));
    setNotes(activeItem.qa_review?.notes ?? '');
    setChecklist(
      activeItem.qa_review?.checklist ??
        (activeItem.gate === 'published'
          ? { math_ok: true, mapping_ok: true, rubric_ok: true, language_ok: true }
          : DEFAULT_CHECKLIST)
    );
  }

  const handleTransition = (toState: QAState) => {
    if (!activeItem) return;
    setFeedback(null);
    const res = transitionQAItem({
      itemId: activeItem.id,
      toState,
      reviewer,
      notes,
      checklist,
      verifiedExpected,
    });
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error || 'تعذّر حفظ القرار.' });
      return;
    }
    setFeedback({
      type: 'ok',
      text: `تم نقل البند إلى حالة «${QA_STATE_LABELS_AR[toState]}» وتوثيق القرار في سجل التدقيق.`,
    });
    onQAChanged();
  };

  const handleResetAll = () => {
    resetAllQAOverrides();
    setFeedback({ type: 'ok', text: 'تمت استعادة الحالات الأصلية لجميع البنود.' });
    onQAChanged();
  };

  return (
    <section className="mx-auto max-w-[1440px] px-4 pt-5 sm:px-6">
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-end justify-between gap-4 border-b border-[#E2DDD2] pb-3.5 dark:border-[#242C40]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#17161B] sm:text-2xl dark:text-[#F3F4F6]">
            المراجعة البيداغوجية وبوابة النشر
          </h1>
          <p className="mt-0.5 text-xs text-[#64606E] sm:text-sm dark:text-[#94A3B8]">
            تدقيق التمارين والحلول النموذجية وربطها بمهارات المنهاج قبل السماح بظهورها في امتحانات التلاميذ
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetAll}
          className="inline-flex h-8 items-center gap-1.5 rounded border border-[#E2DDD2] bg-[#FFFFFF] px-3 text-xs text-[#64606E] hover:border-[#B42318] hover:text-[#B42318] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#94A3B8]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>إعادة ضبط القرارات</span>
        </button>
      </div>

      {/* Quiet 1-line Summary Strip directly under header */}
      <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-[#EFEAE0] pb-3 text-xs text-[#64606E] dark:border-[#1E2436] dark:text-[#94A3B8]">
        <span>
          الإجمالي: <strong className="font-mono-math text-[#17161B] dark:text-[#F3F4F6]">{counts.total}</strong>
        </span>
        <span>
          مسودات: <strong className="font-mono-math text-[#A16207] dark:text-[#FBBF24]">{counts.draft}</strong>
        </span>
        <span>
          قيد التدقيق: <strong className="font-mono-math text-[#6C22A6] dark:text-[#C084FC]">{counts.inReview}</strong>
        </span>
        <span>
          منشور للتلاميذ: <strong className="font-mono-math text-[#146C43] dark:text-[#34D399]">{counts.published}</strong>
        </span>
        <span>
          مرفوض: <strong className="font-mono-math text-[#B42318] dark:text-[#F87171]">{counts.rejected}</strong>
        </span>
      </div>

      {/* Workspace Split: Clean Queue + Flattened Editorial Review Sheet */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* Left: Review Queue */}
        <aside className="flex flex-col rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] dark:border-[#242C40] dark:bg-[#111624]">
          {/* Queue Filters */}
          <div className="space-y-2 border-b border-[#E2DDD2] p-3 dark:border-[#242C40]">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#64606E]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث في التمارين أو المهارات..."
                className="h-8 w-full rounded border border-[#E2DDD2] bg-[#FAF8F3] pr-8 pl-2.5 text-xs text-[#17161B] focus:border-[#6C22A6] focus:outline-none dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                className="h-8 rounded border border-[#E2DDD2] bg-[#FAF8F3] px-2 text-xs text-[#17161B] dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
              >
                <option value="ALL">كل المستويات</option>
                {GRADE_ORDER.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <select
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                className="h-8 rounded border border-[#E2DDD2] bg-[#FAF8F3] px-2 text-xs text-[#17161B] dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
              >
                <option value="ALL">كل الحالات</option>
                <option value="pending">بانتظار الاعتماد</option>
                <option value="draft">مسودة</option>
                <option value="published">منشور للتلاميذ</option>
                <option value="rejected">مرفوض</option>
              </select>
            </div>
          </div>

          {/* Queue List */}
          <div className="max-h-[620px] divide-y divide-[#EFEAE0] overflow-y-auto dark:divide-[#1E2436]">
            {filteredItems.length === 0 ? (
              <p className="p-5 text-center text-xs text-[#64606E]">لا توجد بنود مطابقة.</p>
            ) : (
              filteredItems.map((it) => {
                const isSelected = activeItem?.id === it.id;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => loadItemIntoForm(it)}
                    className={`block w-full px-3.5 py-3 text-right transition-colors ${
                      isSelected
                        ? 'bg-[#6C22A6]/8 dark:bg-[#B779FF]/12'
                        : 'hover:bg-[#FAF8F3] dark:hover:bg-[#171D2E]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#64606E] dark:text-[#94A3B8]">
                        <span
                          className="h-2 w-2 shrink-0"
                          style={{ backgroundColor: stateDotColor(it.gate) }}
                        />
                        <span>{QA_STATE_LABELS_AR[it.gate]}</span>
                      </span>
                      <span className="font-mono-math text-[10px] text-[#64606E]">{it.grade}</span>
                    </div>
                    <div className="mt-1 truncate text-xs font-bold text-[#17161B] dark:text-[#F3F4F6]">
                      {humanItemTitle(it)}
                    </div>
                    <div className="mt-0.5 line-clamp-1 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                      <MathText text={it.prompt} />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Flattened Editorial Review Sheet (Zero Nested Box-in-Box) */}
        <div className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-6 sm:p-7 dark:border-[#242C40] dark:bg-[#111624]">
          {!activeItem ? (
            <p className="py-12 text-center text-sm text-[#64606E]">
              اختر بنداً من القائمة اليمنى لبدء التدقيق.
            </p>
          ) : (
            <div className="space-y-5">
              {/* Sheet Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2DDD2] pb-4 dark:border-[#242C40]">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#64606E] dark:text-[#94A3B8]">
                    <span className="font-mono-math font-semibold text-[#6C22A6] dark:text-[#C084FC]">
                      {activeItem.id}
                    </span>
                    <span>·</span>
                    <span>{GRADE_LABELS_AR[activeItem.grade] ?? activeItem.grade}</span>
                    {activeItem.sympy_verified && (
                      <>
                        <span>·</span>
                        <span className="font-semibold text-[#146C43] dark:text-[#34D399]">
                          مُتحقَّق رمزياً ✓
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-[#17161B] dark:text-[#F3F4F6]">
                    {humanItemTitle(activeItem)}
                  </h2>
                </div>

                <span
                  className="inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-bold"
                  style={{
                    borderColor: stateDotColor(activeItem.gate),
                    color: stateDotColor(activeItem.gate),
                  }}
                >
                  <span
                    className="h-2 w-2 shrink-0"
                    style={{ backgroundColor: stateDotColor(activeItem.gate) }}
                  />
                  <span>{QA_STATE_LABELS_AR[activeItem.gate]}</span>
                </span>
              </div>

              {/* Exercise Prompt (Archival Monograph Block) */}
              <div>
                <h3 className="mb-1.5 text-xs font-bold text-[#64606E] dark:text-[#94A3B8]">
                  نص التمرين
                </h3>
                <p className="rounded-md border border-[#EFEAE0] bg-[#FAF8F3] px-4 py-3 text-sm leading-7 text-[#17161B] dark:border-[#1E2436] dark:bg-[#0D1322] dark:text-[#F3F4F6]">
                  <MathText text={activeItem.prompt} />
                </p>
                {activeItem.distractor_note && (
                  <p className="mt-2 text-xs text-[#B42318] dark:text-[#F87171]">
                    <strong>ملاحظة بيداغوجية / تحكيم: </strong>
                    <MathText text={activeItem.distractor_note} />
                  </p>
                )}
              </div>

              {/* Linked Skills (Resolved Arabic Names) */}
              <div className="border-t border-[#EFEAE0] pt-4 dark:border-[#1E2436]">
                <h3 className="mb-1.5 text-xs font-bold text-[#64606E] dark:text-[#94A3B8]">
                  المهارات المرتبطة ({activeItem.skills.length})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {activeItem.skills.map((sid) => {
                    const node = NODE_BY_ID.get(sid);
                    const label = node?.name ?? resolvePrimarySkill(sid).labelAr;
                    return (
                      <span
                        key={sid}
                        className="inline-flex items-center gap-1.5 border border-[#E2DDD2] px-2.5 py-1 text-xs text-[#17161B] dark:border-[#242C40] dark:text-[#E6E9F0]"
                      >
                        <span className="font-mono-math font-bold text-[#6C22A6] dark:text-[#C084FC]">
                          {sid}
                        </span>
                        <span>{label}</span>
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Decomposed Atomic Steps (4-Layer Exercises) */}
              {activeItem.steps.length > 0 && (
                <div className="border-t border-[#EFEAE0] pt-4 dark:border-[#1E2436]">
                  <h3 className="mb-2 text-xs font-bold text-[#64606E] dark:text-[#94A3B8]">
                    تفكيك الخطوات الذرية ({activeItem.steps.length}{' '}
                    {activeItem.steps.length === 1 ? 'خطوة' : 'خطوات'})
                  </h3>
                  <div className="divide-y divide-[#EFEAE0] dark:divide-[#1E2436]">
                    {activeItem.steps.map((st) => (
                      <div
                        key={st.step_id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-math font-bold text-[#6C22A6] dark:text-[#C084FC]">
                            خ{st.order}
                          </span>
                          <span className="font-mono-math text-[11px] text-[#64606E]">
                            {st.step_id}
                          </span>
                          <span className="text-[#17161B] dark:text-[#F3F4F6]">
                            {st.step_skills
                              .map((sc) => NODE_BY_ID.get(sc)?.name ?? resolvePrimarySkill(sc).labelAr)
                              .join(' · ')}
                          </span>
                        </div>
                        <span className="font-mono-math text-[11px] text-[#64606E]">
                          {st.depends_on_steps.length > 0
                            ? `تعتمد على: ${st.depends_on_steps.map((d) => d.split('-').pop()).join(', ')}`
                            : 'جذر مستقل'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Verified Solution Editor (Clean — Never leaks PENDING_TEACHER) */}
              <div className="border-t border-[#EFEAE0] pt-4 dark:border-[#1E2436]">
                <label className="mb-1.5 block text-xs font-bold text-[#17161B] dark:text-[#F3F4F6]">
                  الحل النموذجي المُتحقَّق منه (مطلوب قبل النشر)
                </label>
                <textarea
                  rows={3}
                  value={verifiedExpected}
                  onChange={(e) => setVerifiedExpected(e.target.value)}
                  placeholder="اكتب الحل النموذجي المختصر وخطوات التحقق الرياضية هنا (مثال: 48 + 18 = 66)..."
                  className="w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] p-3 text-xs leading-relaxed text-[#17161B] focus:border-[#6C22A6] focus:outline-none dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
                />
              </div>

              {/* 4-Item Mandatory Verification Checklist */}
              <div className="border-t border-[#EFEAE0] pt-4 dark:border-[#1E2436]">
                <h3 className="mb-2 text-xs font-bold text-[#17161B] dark:text-[#F3F4F6]">
                  قائمة التحقق الإلزامية للنشر
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(
                    [
                      ['math_ok', 'الصحة الرياضية والنتيجة النهائية محقّقة 100%'],
                      ['mapping_ok', 'الربط بالمهارات والمستوى الدراسي دقيق'],
                      ['rubric_ok', 'معيار التنقيط واضح وقابل للتطبيق'],
                      ['language_ok', 'الصياغة العربية والرموز الرياضية سليمة'],
                    ] as Array<[keyof QAChecklist, string]>
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center gap-2 py-1 text-xs text-[#17161B] dark:text-[#E6E9F0]"
                    >
                      <input
                        type="checkbox"
                        checked={checklist[key]}
                        onChange={(e) =>
                          setChecklist((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="h-4 w-4 accent-[#6C22A6]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Reviewer & Notes */}
              <div className="grid grid-cols-1 gap-3 border-t border-[#EFEAE0] pt-4 sm:grid-cols-2 dark:border-[#1E2436]">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#64606E] dark:text-[#94A3B8]">
                    اسم الأستاذ / المراجع
                  </label>
                  <input
                    type="text"
                    value={reviewer}
                    onChange={(e) => setReviewer(e.target.value)}
                    className="h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 text-xs text-[#17161B] focus:border-[#6C22A6] focus:outline-none dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#64606E] dark:text-[#94A3B8]">
                    ملاحظات القرار (إلزامية عند الرفض)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="توضيح التعديل أو سبب الرفض..."
                    className="h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 text-xs text-[#17161B] focus:border-[#6C22A6] focus:outline-none dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
                  />
                </div>
              </div>

              {/* Feedback message */}
              {feedback && (
                <p
                  className={`text-xs font-semibold ${
                    feedback.type === 'ok'
                      ? 'text-[#146C43] dark:text-[#34D399]'
                      : 'text-[#B42318] dark:text-[#F87171]'
                  }`}
                >
                  {feedback.text}
                </p>
              )}

              {/* Transition Actions */}
              <div className="flex flex-wrap items-center gap-2 border-t border-[#E2DDD2] pt-4 dark:border-[#242C40]">
                <button
                  type="button"
                  onClick={() => handleTransition('published')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#146C43] px-4 text-xs font-semibold text-white hover:bg-[#0F5534]"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>اعتماد ونشر للتلاميذ</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTransition('teacher-reviewed')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#6C22A6] px-3.5 text-xs font-semibold text-[#6C22A6] hover:bg-[#6C22A6]/8 dark:border-[#B779FF] dark:text-[#C084FC]"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>مُراجَع من الأستاذ</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTransition('mathematically-checked')}
                  className="h-9 rounded-md border border-[#E2DDD2] px-3 text-xs font-medium text-[#17161B] hover:border-[#6C22A6] dark:border-[#242C40] dark:text-[#E6E9F0]"
                >
                  مدقّق رياضياً
                </button>
                <button
                  type="button"
                  onClick={() => handleTransition('rejected')}
                  className="mr-auto inline-flex h-9 items-center gap-1 rounded-md border border-[#B42318]/40 px-3 text-xs font-semibold text-[#B42318] hover:bg-[#B42318]/8 dark:border-[#F87171]/40 dark:text-[#F87171]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>رفض البند</span>
                </button>
              </div>

              {/* Collapsible Audit Log */}
              <details className="border-t border-[#EFEAE0] pt-4 text-xs dark:border-[#1E2436]">
                <summary className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8]">
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>سجل قرارات التحكيم ({auditLog.length})</span>
                </summary>
                {auditLog.length === 0 ? (
                  <p className="mt-2 text-[11px] text-[#64606E]">
                    لا توجد قرارات مسجّلة في هذه الجلسة بعد.
                  </p>
                ) : (
                  <div className="mt-2 max-h-48 divide-y divide-[#EFEAE0] overflow-y-auto dark:divide-[#1E2436]">
                    {auditLog.slice(0, 20).map((entry, idx) => (
                      <div key={idx} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[11px]">
                        <div>
                          <span className="font-mono-math font-bold text-[#6C22A6] dark:text-[#C084FC]">
                            {entry.item_id}
                          </span>
                          <span className="mx-1.5 text-[#64606E]">
                            {QA_STATE_LABELS_AR[entry.from_state]} ←{' '}
                            <strong className="text-[#17161B] dark:text-[#F3F4F6]">
                              {QA_STATE_LABELS_AR[entry.to_state]}
                            </strong>
                          </span>
                          {entry.notes && (
                            <span className="text-[#64606E]">({entry.notes})</span>
                          )}
                        </div>
                        <span className="text-[#64606E]">
                          {entry.reviewer} · {entry.timestamp.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </details>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
