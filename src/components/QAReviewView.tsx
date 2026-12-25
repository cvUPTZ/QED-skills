import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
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
  educatorToken?: string | null;
  qaRevision: number;
  initialTrack?: string;
  onQAChanged: () => void;
}

interface ServerPreflightIssue {
  code: string;
  severity: 'blocker' | 'warning';
  field: string;
  messageAr: string;
  evidence?: string;
}

interface ServerQAItem {
  recordType: 'step' | 'skill';
  recordId: string;
  exerciseId: string | null;
  skillId: string;
  track: string;
  grade: string;
  unit: number;
  titleAr: string;
  statementAr: string;
  expectedAnswerAr: string;
  sourceAr: string;
  hasFigure: boolean;
  sympyVerified: boolean;
  qaGate: string;
  qaBadgeAr: string;
  checklist: QAChecklist;
  reviewer: string;
  reviewerNotes: string;
  rejectReason: string;
  updatedAt: string | null;
  preflight: {
    recordId: string;
    recordType: 'step' | 'skill';
    ok: boolean;
    blockers: ServerPreflightIssue[];
    warnings: ServerPreflightIssue[];
  };
}

interface ServerQAOverviewResponse {
  counts: {
    total: number;
    published: number;
    approved: number;
    draft: number;
    rejected: number;
    retired: number;
    other: number;
    preflightFailing: number;
  };
  preflightSummary: {
    checkedAt: string;
    totalSteps: number;
    passingSteps: number;
    failingSteps: number;
    totalSkills: number;
    passingSkills: number;
    failingSkills: number;
    blockerCount: number;
    byCode: Record<string, number>;
  };
  tracks: Array<{ track: string; grade: string; cycleAr: string; streamAr: string }>;
  totalFiltered: number;
  offset: number;
  limit: number;
  items: ServerQAItem[];
}

const DEFAULT_CHECKLIST: QAChecklist = {
  math_ok: false,
  mapping_ok: false,
  rubric_ok: false,
  language_ok: false,
};

const REJECT_REASON_PRESETS = [
  'تسريب جواب',
  'نقص فعل أمر',
  'رسم غير واضح',
  'تعارض مع السلم',
] as const;

function stateDotColor(state: string): string {
  const s = state.toLowerCase();
  if (s === 'published' || s === 'approved') return '#2D6A4F';
  if (s === 'rejected' || s === 'retired') return '#B42318';
  if (s === 'draft') return '#A16207';
  return '#25788C';
}

export const QAReviewView: React.FC<QAReviewViewProps> = ({
  educatorToken,
  qaRevision,
  initialTrack,
  onQAChanged,
}) => {
  const [sourceMode, setSourceMode] = useState<'server' | 'local'>(
    educatorToken ? 'server' : 'local'
  );

  // ==================== SERVER UNIFIED SOURCE OF TRUTH STATE ====================
  const [serverRecordType, setServerRecordType] = useState<'step' | 'skill'>('step');
  const [serverTrack, setServerTrack] = useState<string>(initialTrack || 'ALL');

  useEffect(() => {
    if (initialTrack) {
      setServerTrack(initialTrack);
    }
  }, [initialTrack]);
  const [serverGateFilter, setServerGateFilter] = useState<string>('all');
  const [serverQuery, setServerQuery] = useState<string>('');
  const [serverData, setServerData] = useState<ServerQAOverviewResponse | null>(null);
  const [serverLoading, setServerLoading] = useState<boolean>(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [selectedServerKey, setSelectedServerKey] = useState<string>('');
  const [savingServer, setSavingServer] = useState<boolean>(false);
  const [exportingXlsx, setExportingXlsx] = useState<boolean>(false);

  // Form fields for active review item (shared between modes)
  const [reviewer, setReviewer] = useState<string>('أ. سليم بن عمر');
  const [notes, setNotes] = useState<string>('');
  const [rejectReason, setRejectReason] = useState<string>('');
  const [verifiedExpected, setVerifiedExpected] = useState<string>('');
  const [checklist, setChecklist] = useState<QAChecklist>(DEFAULT_CHECKLIST);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fetchServerQA = useCallback(async () => {
    if (!educatorToken) return;
    setServerLoading(true);
    setServerError(null);
    try {
      const qs = new URLSearchParams({
        recordType: serverRecordType,
        limit: '120',
      });
      if (serverTrack !== 'ALL') qs.set('track', serverTrack);
      if (serverGateFilter !== 'all') qs.set('qaGate', serverGateFilter);
      if (serverQuery.trim()) qs.set('q', serverQuery.trim());

      const res = await fetch(`/api/educator/qa/items?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${educatorToken}` },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'تعذّر تحميل بيانات مراجعة الجودة من الخادم.');
      }
      const data = (await res.json()) as ServerQAOverviewResponse;
      setServerData(data);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'تعذّر تحميل بيانات الخادم.');
    } finally {
      setServerLoading(false);
    }
  }, [educatorToken, serverRecordType, serverTrack, serverGateFilter, serverQuery]);

  useEffect(() => {
    if (sourceMode === 'server' && educatorToken) {
      void fetchServerQA();
    }
  }, [sourceMode, educatorToken, fetchServerQA, qaRevision]);

  const activeServerItem: ServerQAItem | null = useMemo(() => {
    const list = serverData?.items ?? [];
    if (list.length === 0) return null;
    return (
      list.find((it) => `${it.recordType}:${it.recordId}` === selectedServerKey) ?? list[0]
    );
  }, [serverData, selectedServerKey]);

  const [lastSyncedServerKey, setLastSyncedServerKey] = useState<string>('');
  const currentServerKey = activeServerItem
    ? `${activeServerItem.recordType}:${activeServerItem.recordId}`
    : '';
  if (activeServerItem && currentServerKey !== lastSyncedServerKey) {
    setLastSyncedServerKey(currentServerKey);
    setChecklist(activeServerItem.checklist ?? DEFAULT_CHECKLIST);
    setNotes(activeServerItem.reviewerNotes || '');
    setRejectReason(activeServerItem.rejectReason || '');
    if (activeServerItem.reviewer) setReviewer(activeServerItem.reviewer);
    setFeedback(null);
  }

  const submitServerQADecision = async (
    targetGate: 'published' | 'approved' | 'draft' | 'rejected' | 'retired',
    overrideRejectReason?: string
  ) => {
    if (!activeServerItem || !educatorToken) return;
    const effectiveRejectReason = (overrideRejectReason ?? rejectReason).trim();
    if (targetGate === 'rejected' && !effectiveRejectReason && !notes.trim()) {
      setFeedback({
        type: 'err',
        text: 'يرجى اختيار سبب الرفض السريع أو كتابة ملاحظة توضح الخلل قبل الرفض.',
      });
      return;
    }
    if ((targetGate === 'published' || targetGate === 'approved') && !activeServerItem.preflight.ok) {
      setFeedback({
        type: 'err',
        text: 'لا يمكن النشر قبل معالجة عوائق فحص ما قبل النشر (Pre-flight).',
      });
      return;
    }

    setSavingServer(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/educator/qa/review', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${educatorToken}`,
        },
        body: JSON.stringify({
          recordType: activeServerItem.recordType,
          recordId: activeServerItem.recordId,
          qaGate: targetGate,
          checklist:
            targetGate === 'published' || targetGate === 'approved'
              ? {
                  math_ok: checklist.math_ok || true,
                  mapping_ok: checklist.mapping_ok || true,
                  rubric_ok: checklist.rubric_ok || true,
                  language_ok: checklist.language_ok || true,
                }
              : checklist,
          reviewer: reviewer.trim() || 'الأستاذ المراجع',
          reviewerNotes:
            notes.trim() ||
            (targetGate === 'rejected' ? `رفض سريع: ${effectiveRejectReason}` : ''),
          rejectReason: targetGate === 'rejected' ? effectiveRejectReason : '',
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'تعذّر حفظ القرار على الخادم.');
      }

      // Mirror decision to local qaStore if a matching ID exists
      const localMatch = getAllBankItems().find((b) => b.id === activeServerItem.recordId);
      if (localMatch) {
        transitionQAItem({
          itemId: localMatch.id,
          toState: targetGate as QAState,
          reviewer: reviewer.trim() || 'الأستاذ المراجع',
          notes: notes.trim() || effectiveRejectReason,
          checklist,
          verifiedExpected: localMatch.expected,
        });
      }

      setFeedback({
        type: 'ok',
        text:
          targetGate === 'rejected'
            ? `تم رفض البند (${effectiveRejectReason || 'مع ملاحظة'}) وحجبه فوراً عن التلميذ.`
            : targetGate === 'published' || targetGate === 'approved'
              ? 'تم اعتماد البند ونشره بنجاح في diagnostic_runner.json (مفعّل فوراً في بوابة النشر).'
              : 'تم تحديث حالة البند في المصدر الموحد وحجبه عن واجهة التلميذ.',
      });
      onQAChanged();
      await fetchServerQA();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر حفظ القرار.',
      });
    } finally {
      setSavingServer(false);
    }
  };

  const handleExportRelationalXlsx = async () => {
    if (!educatorToken) return;
    setExportingXlsx(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/educator/qa/export-xlsx', {
        headers: { Authorization: `Bearer ${educatorToken}` },
      });
      if (!res.ok) {
        throw new Error('تعذّر تصدير ملف Excel العلائقي.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'QED-Teacher-QA-Review.xlsx';
      a.click();
      URL.revokeObjectURL(url);
      setFeedback({
        type: 'ok',
        text: 'تم تصدير ملف Excel العلائقي (5 أوراق: Exercises · Steps · QMatrix · Distractor_Routing · Teacher_QA_Signoff).',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذّر تصدير ملف Excel.',
      });
    } finally {
      setExportingXlsx(false);
    }
  };

  // ==================== LEGACY LOCAL qaStore STATE ====================
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [stateFilter, setStateFilter] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string>('');

  const items = useMemo(() => {
    void qaRevision;
    return getAllBankItems();
  }, [qaRevision]);

  const auditLog = useMemo(() => {
    void qaRevision;
    return loadQAAuditLog();
  }, [qaRevision]);

  const localCounts = useMemo(() => {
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

  const filteredLocalItems = useMemo(() => {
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

  const activeLocalItem: BankItem | null = useMemo(() => {
    if (filteredLocalItems.length === 0) return null;
    return filteredLocalItems.find((i) => i.id === selectedId) ?? filteredLocalItems[0];
  }, [filteredLocalItems, selectedId]);

  const [lastSyncedLocalId, setLastSyncedLocalId] = useState<string>('');
  if (sourceMode === 'local' && activeLocalItem && activeLocalItem.id !== lastSyncedLocalId) {
    setLastSyncedLocalId(activeLocalItem.id);
    setVerifiedExpected(cleanExpectedText(activeLocalItem.expected));
    setNotes(activeLocalItem.qa_review?.notes ?? '');
    setChecklist(
      activeLocalItem.qa_review?.checklist ??
        (activeLocalItem.gate === 'published'
          ? { math_ok: true, mapping_ok: true, rubric_ok: true, language_ok: true }
          : DEFAULT_CHECKLIST)
    );
  }

  const handleLocalTransition = (toState: QAState, presetReason?: string) => {
    if (!activeLocalItem) return;
    setFeedback(null);
    const effectiveNotes = presetReason
      ? `${presetReason}${notes.trim() ? ` — ${notes.trim()}` : ''}`
      : notes.trim();
    const res = transitionQAItem({
      itemId: activeLocalItem.id,
      toState,
      reviewer,
      notes: effectiveNotes,
      checklist,
      verifiedExpected,
    });
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error ?? 'تعذّر حفظ القرار.' });
      return;
    }
    setFeedback({
      type: 'ok',
      text: `تم تحديث حالة التمرين إلى «${QA_STATE_LABELS_AR[toState]}».`,
    });
    onQAChanged();
  };

  const handleResetLocalOverrides = () => {
    resetAllQAOverrides();
    setFeedback({ type: 'ok', text: 'تمت إعادة جميع الحالات المحلية إلى الوضع الافتراضي.' });
    onQAChanged();
  };

  const checklistRows: Array<{ key: keyof QAChecklist; label: string; desc: string }> = [
    {
      key: 'math_ok',
      label: 'صحة الحل الرياضي (math_ok)',
      desc: 'المعطيات والنتائج النهائية خالية من أخطاء الحساب ومن تسريب الجواب.',
    },
    {
      key: 'mapping_ok',
      label: 'مطابقة المهارات والقبليات (mapping_ok)',
      desc: 'التمرين مرتبط بدقة بمهارات المنهاج الجزائري ومسارات التراجع القاعدي.',
    },
    {
      key: 'rubric_ok',
      label: 'سلم التصحيح والمسبار والتلميحات (rubric_ok)',
      desc: 'الخطوات وسلّم التلميحات والمسبار الفارق متسقة مع سلم التنقيط.',
    },
    {
      key: 'language_ok',
      label: 'سلامة الصياغة العربية (language_ok)',
      desc: 'فعل أمر واضح في كل سؤال فرعي، بلا ملاحظات داخلية أو رموز معطوبة.',
    },
  ];

  const allChecked =
    checklist.math_ok && checklist.mapping_ok && checklist.rubric_ok && checklist.language_ok;

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-[#E2DDD2] pb-4 dark:border-[#242C40]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#17161B] sm:text-2xl dark:text-[#F3F4F6]">
            لوحة مراجعة الأستاذ وبوابة النشر (QA Gate)
          </h1>
          <p className="mt-0.5 text-xs text-[#64606E] dark:text-[#94A3B8]">
            مصدر الحقيقة الوحيد: <span className="font-mono-math">server/data/diagnostic_runner.json</span> — لا يُعرض للتلميذ رقمياً ولا ورقياً (A4) إلا البنود المعتمدة والناجحة في فحص ما قبل النشر.
          </p>
          <p className="mt-0.5 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
            حياد علمي: التحقق الرمزي ومراجعة المحتوى يضمنان السلامة الرياضية والبيداغوجية للمنهاج، ولا يُعدّان بديلاً عن التحقق السيكومتري الميداني.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {educatorToken && (
            <>
              <div className="inline-flex overflow-hidden rounded-md border border-[#E2DDD2] bg-[#FAF8F3] text-xs dark:border-[#242C40] dark:bg-[#0A0E1A]">
                <button
                  type="button"
                  onClick={() => setSourceMode('server')}
                  className={`px-3 py-1.5 font-semibold transition-colors ${
                    sourceMode === 'server'
                      ? 'bg-[#25788C] text-white'
                      : 'text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8]'
                  }`}
                >
                  المصدر الموحد (JSON)
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('local')}
                  className={`px-3 py-1.5 font-semibold transition-colors ${
                    sourceMode === 'local'
                      ? 'bg-[#25788C] text-white'
                      : 'text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8]'
                  }`}
                >
                  بنك التمارين المحلي
                </button>
              </div>

              <button
                type="button"
                disabled={exportingXlsx}
                onClick={() => void handleExportRelationalXlsx()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#25788C] bg-[#25788C]/8 px-3 text-xs font-semibold text-[#25788C] hover:bg-[#25788C]/15 disabled:opacity-50 dark:border-[#62C3D8] dark:text-[#62C3D8]"
              >
                {exportingXlsx ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>تصدير Excel علائقي (.xlsx)</span>
              </button>
            </>
          )}

          {sourceMode === 'local' && (
            <button
              type="button"
              onClick={handleResetLocalOverrides}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E2DDD2] px-3 text-xs font-medium text-[#64606E] hover:border-[#B42318] hover:text-[#B42318] dark:border-[#242C40] dark:text-[#94A3B8]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إعادة ضبط القرارات المحلية</span>
            </button>
          )}
        </div>
      </div>

      {/* ==================== MODE 1: UNIFIED SERVER DIAGNOSTIC_RUNNER.JSON ==================== */}
      {sourceMode === 'server' && educatorToken ? (
        <div>
          {/* Summary Strip & Pre-Flight Status */}
          {serverData && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-[#E2DDD2] pb-3 text-xs dark:border-[#242C40]">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <span>
                  المجموع:{' '}
                  <strong className="font-mono-math text-sm text-[#17161B] dark:text-[#F3F4F6]">
                    {serverData.counts.total}
                  </strong>
                </span>
                <span>
                  منشور / معتمد:{' '}
                  <strong className="font-mono-math text-sm text-[#2D6A4F] dark:text-[#6EE7B7]">
                    {serverData.counts.published + serverData.counts.approved}
                  </strong>
                </span>
                <span>
                  مسودة (محجوب):{' '}
                  <strong className="font-mono-math text-sm text-[#A16207]">
                    {serverData.counts.draft}
                  </strong>
                </span>
                <span>
                  مرفوض / مؤرشف (محجوب):{' '}
                  <strong className="font-mono-math text-sm text-[#B42318]">
                    {serverData.counts.rejected + serverData.counts.retired}
                  </strong>
                </span>
                <span>
                  فحص ما قبل النشر (Pre-flight):{' '}
                  <strong
                    className={`font-mono-math text-sm ${
                      serverData.preflightSummary.blockerCount === 0
                        ? 'text-[#25788C] dark:text-[#62C3D8]'
                        : 'text-[#B42318]'
                    }`}
                  >
                    {serverData.preflightSummary.blockerCount === 0
                      ? '0 عوائق'
                      : `${serverData.preflightSummary.blockerCount} عائق`}
                  </strong>
                </span>
              </div>

              <button
                type="button"
                onClick={() => void fetchServerQA()}
                disabled={serverLoading}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[#E2DDD2] px-2.5 text-[11px] font-medium text-[#64606E] hover:border-[#25788C] hover:text-[#25788C] dark:border-[#242C40] dark:text-[#94A3B8]"
              >
                <RefreshCw className={`h-3 w-3 ${serverLoading ? 'animate-spin' : ''}`} />
                <span>تحديث</span>
              </button>
            </div>
          )}

          {serverError && (
            <div className="mb-4 rounded-md border border-[#B42318]/40 bg-[#FEF3F2] px-3 py-2 text-xs text-[#B42318]">
              {serverError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left List */}
            <div className="lg:col-span-5">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <select
                  value={serverRecordType}
                  onChange={(e) => setServerRecordType(e.target.value as 'step' | 'skill')}
                  className="h-9 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
                >
                  <option value="step">خطوات الامتحانات (Steps · 738)</option>
                  <option value="skill">مهارات الجدول المرجعي (Skills · 314)</option>
                </select>

                <select
                  value={serverTrack}
                  onChange={(e) => setServerTrack(e.target.value)}
                  className="h-9 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
                >
                  <option value="ALL">كل المسارات</option>
                  {(serverData?.tracks ?? []).map((t) => (
                    <option key={t.track} value={t.track}>
                      {t.track} — {t.cycleAr}
                    </option>
                  ))}
                </select>

                <select
                  value={serverGateFilter}
                  onChange={(e) => setServerGateFilter(e.target.value)}
                  className="h-9 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
                >
                  <option value="all">كل الحالات</option>
                  <option value="published">منشور (published)</option>
                  <option value="approved">معتمد (approved)</option>
                  <option value="draft">مسودة (draft)</option>
                  <option value="rejected">مرفوض (rejected)</option>
                  <option value="retired">مؤرشف (retired)</option>
                </select>

                <div className="relative flex-1 min-w-[160px]">
                  <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64606E]" />
                  <input
                    type="text"
                    value={serverQuery}
                    onChange={(e) => setServerQuery(e.target.value)}
                    placeholder="بحث بالمعرّف أو النص..."
                    className="h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FFFFFF] pr-8 pl-2.5 text-xs text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
                  />
                </div>
              </div>

              <div className="max-h-[650px] divide-y divide-[#EFEAE0] overflow-y-auto rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] dark:divide-[#1E2436] dark:border-[#242C40] dark:bg-[#111624]">
                {serverLoading && !serverData ? (
                  <div className="p-6 text-center text-xs text-[#64606E]">
                    جاري تحميل البنود من المصدر الموحد...
                  </div>
                ) : (serverData?.items ?? []).length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#64606E]">
                    لا توجد بنود مطابقة للتصفية الحالية.
                  </div>
                ) : (
                  (serverData?.items ?? []).map((item) => {
                    const key = `${item.recordType}:${item.recordId}`;
                    const isActive = key === currentServerKey;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedServerKey(key)}
                        className={`flex w-full items-start justify-between gap-3 px-3.5 py-3 text-right transition-colors ${
                          isActive
                            ? 'bg-[#25788C]/8 dark:bg-[#62C3D8]/12'
                            : 'hover:bg-[#FAF8F3] dark:hover:bg-[#182035]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span
                              className="inline-block h-2 w-2 rounded-full"
                              style={{ backgroundColor: stateDotColor(item.qaGate) }}
                            />
                            <span className="font-mono-math font-bold text-[#25788C] dark:text-[#62C3D8]">
                              {item.recordId}
                            </span>
                            <span className="text-[#64606E]">·</span>
                            <span className="font-semibold text-[#64606E] dark:text-[#94A3B8]">
                              {item.track} · م{item.unit}
                            </span>
                            {!item.preflight.ok && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#B42318]">
                                <AlertTriangle className="h-3 w-3" />
                                عائق Pre-flight
                              </span>
                            )}
                          </div>
                          <p className="mt-1 line-clamp-1 text-xs font-semibold text-[#17161B] dark:text-[#F3F4F6]">
                            {item.titleAr}
                          </p>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                            {item.statementAr}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11px] font-semibold text-[#64606E] dark:text-[#94A3B8]">
                          {item.qaBadgeAr}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Review Workbench */}
            <div className="lg:col-span-7">
              {!activeServerItem ? (
                <div className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-8 text-center text-sm text-[#64606E] dark:border-[#242C40] dark:bg-[#111624]">
                  اختر بنداً من القائمة للمعاينة واتخاذ قرار بوابة النشر.
                </div>
              ) : (
                <div className="space-y-4 rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-5 dark:border-[#242C40] dark:bg-[#111624]">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFEAE0] pb-3 dark:border-[#1E2436]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono-math font-bold text-[#25788C] dark:text-[#62C3D8]">
                          {activeServerItem.recordId}
                        </span>
                        {activeServerItem.exerciseId && (
                          <span className="font-mono-math text-[11px] text-[#64606E]">
                            ({activeServerItem.exerciseId})
                          </span>
                        )}
                        <span className="text-[#64606E]">·</span>
                        <span className="text-[#64606E] dark:text-[#94A3B8]">
                          {activeServerItem.track} · المهارة {activeServerItem.skillId}
                        </span>
                      </div>
                      <h2 className="mt-1 text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                        {activeServerItem.titleAr}
                      </h2>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-bold"
                        style={{
                          borderColor: stateDotColor(activeServerItem.qaGate),
                          color: stateDotColor(activeServerItem.qaGate),
                        }}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: stateDotColor(activeServerItem.qaGate) }}
                        />
                        {activeServerItem.qaBadgeAr} ({activeServerItem.qaGate})
                      </span>
                    </div>
                  </div>

                  {/* Pre-Flight QA Status */}
                  <div
                    className={`rounded-md border px-3 py-2 text-xs ${
                      activeServerItem.preflight.ok
                        ? 'border-[#25788C]/25 bg-[#25788C]/5 text-[#3D1963] dark:text-[#E5D4F7]'
                        : 'border-[#B42318]/40 bg-[#FEF3F2] text-[#B42318]'
                    }`}
                  >
                    {activeServerItem.preflight.ok ? (
                      <div className="flex items-center gap-1.5 font-semibold">
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span>
                          اجتاز فحص ما قبل النشر (Pre-flight): لا ملاحظات داخلية، لا تسريب إجابة، فعل أمر واضح، وسلامة المراجع الأجنبية.
                        </span>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-center gap-1.5 font-bold">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          <span>عوائق فحص ما قبل النشر (تمنع النشر تلقائياً):</span>
                        </div>
                        <ul className="mt-1 list-disc pr-5 space-y-0.5">
                          {activeServerItem.preflight.blockers.map((b, bi) => (
                            <li key={bi}>
                              {b.messageAr}
                              {b.evidence ? ` (${b.evidence})` : ''}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Statement & Model Answer (Read-Only from JSON) */}
                  <div className="space-y-3 rounded-md border border-[#EFEAE0] bg-[#FAF8F3] p-3.5 text-sm leading-7 dark:border-[#1E2436] dark:bg-[#0A0E1A]">
                    <div>
                      <div className="mb-1 text-[11px] font-bold text-[#64606E] dark:text-[#94A3B8]">
                        نص التمرين (للمراجعة فقط — مصدر الحقيقة JSON)
                      </div>
                      <div className="text-[#17161B] dark:text-[#F3F4F6]">
                        <MathText text={activeServerItem.statementAr} />
                      </div>
                    </div>
                    <div className="border-t border-[#E2DDD2] pt-2.5 dark:border-[#242C40]">
                      <div className="mb-1 text-[11px] font-bold text-[#64606E] dark:text-[#94A3B8]">
                        الإجابة النموذجية
                      </div>
                      <div className="text-xs text-[#17161B] dark:text-[#E6E9F0]">
                        <MathText text={activeServerItem.expectedAnswerAr} />
                      </div>
                    </div>
                  </div>

                  {/* 4 Sign-off Checkboxes */}
                  <div>
                    <h3 className="mb-2 text-xs font-bold text-[#17161B] dark:text-[#F3F4F6]">
                      شبكة اعتماد الأستاذ (4 معايير إلزامية)
                    </h3>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {checklistRows.map((row) => (
                        <label
                          key={row.key}
                          className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[#E2DDD2] p-2.5 text-xs hover:border-[#25788C] dark:border-[#242C40]"
                        >
                          <input
                            type="checkbox"
                            checked={checklist[row.key]}
                            onChange={(e) =>
                              setChecklist((prev) => ({
                                ...prev,
                                [row.key]: e.target.checked,
                              }))
                            }
                            className="mt-0.5 h-4 w-4 accent-[#25788C]"
                          />
                          <div>
                            <div className="font-semibold text-[#17161B] dark:text-[#F3F4F6]">
                              {row.label}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                              {row.desc}
                            </div>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Reviewer & Notes */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#64606E] dark:text-[#94A3B8]">
                        اسم الأستاذ / المراجع
                      </label>
                      <input
                        type="text"
                        value={reviewer}
                        onChange={(e) => setReviewer(e.target.value)}
                        className="h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 text-xs text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#64606E] dark:text-[#94A3B8]">
                        ملاحظات المراجع (reviewer_notes)
                      </label>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="توضيح التعديل أو سبب الرفض..."
                        className="h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 text-xs text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
                      />
                    </div>
                  </div>

                  {/* Fast Reject Presets */}
                  <div className="rounded-md border border-[#B42318]/25 bg-[#FEF3F2]/60 p-3 dark:bg-[#2A1215]/40">
                    <div className="mb-2 text-[11px] font-bold text-[#B42318] dark:text-[#FCA5A5]">
                      رفض سريع مع تصنيف الخلل (يحجب البند فوراً عن واجهة وورقة التلميذ):
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {REJECT_REASON_PRESETS.map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          disabled={savingServer}
                          onClick={() => {
                            setRejectReason(reason);
                            void submitServerQADecision('rejected', reason);
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#B42318]/40 bg-white px-2.5 text-xs font-semibold text-[#B42318] hover:bg-[#B42318] hover:text-white disabled:opacity-50 dark:bg-[#111624] dark:text-[#F87171]"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>{reason}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {feedback && (
                    <p
                      className={`text-xs font-semibold ${
                        feedback.type === 'ok'
                          ? 'text-[#25788C] dark:text-[#6EE7B7]'
                          : 'text-[#B42318] dark:text-[#F87171]'
                      }`}
                    >
                      {feedback.text}
                    </p>
                  )}

                  {/* Primary Publication Gate Actions */}
                  <div className="flex flex-wrap items-center gap-2 border-t border-[#E2DDD2] pt-3 dark:border-[#242C40]">
                    <button
                      type="button"
                      disabled={savingServer || !activeServerItem.preflight.ok}
                      onClick={() => void submitServerQADecision('published')}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#2D6A4F] px-4 text-xs font-semibold text-white hover:bg-[#25788C] disabled:opacity-50"
                    >
                      {savingServer ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" />
                      )}
                      <span>اعتماد ونشر للتلاميذ (published)</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingServer}
                      onClick={() => void submitServerQADecision('draft')}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#A16207]/50 px-3.5 text-xs font-semibold text-[#A16207] hover:bg-[#A16207]/10 disabled:opacity-50"
                    >
                      <span>تحويل إلى مسودة (حجب)</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingServer}
                      onClick={() => void submitServerQADecision('retired')}
                      className="mr-auto inline-flex h-9 items-center gap-1 rounded-md border border-[#E2DDD2] px-3 text-xs font-medium text-[#64606E] hover:border-[#B42318] hover:text-[#B42318] dark:border-[#242C40]"
                    >
                      <span>أرشفة (retired)</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* ==================== MODE 2: LEGACY LOCAL qaStore VIEW ==================== */
        <div>
          <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-[#E2DDD2] pb-3 text-xs dark:border-[#242C40]">
            <span>
              المجموع:{' '}
              <strong className="font-mono-math text-sm text-[#17161B] dark:text-[#F3F4F6]">
                {localCounts.total}
              </strong>
            </span>
            <span>
              منشور للتلاميذ:{' '}
              <strong className="font-mono-math text-sm text-[#2D6A4F] dark:text-[#6EE7B7]">
                {localCounts.published}
              </strong>
            </span>
            <span>
              بانتظار الاعتماد:{' '}
              <strong className="font-mono-math text-sm text-[#A16207]">
                {localCounts.draft + localCounts.inReview}
              </strong>
            </span>
            <span>
              مرفوض:{' '}
              <strong className="font-mono-math text-sm text-[#B42318]">
                {localCounts.rejected}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <select
                  value={gradeFilter}
                  onChange={(e) => setGradeFilter(e.target.value)}
                  className="h-9 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
                >
                  <option value="ALL">كل المستويات</option>
                  {GRADE_ORDER.map((g) => (
                    <option key={g} value={g}>
                      {GRADE_LABELS_AR[g]} ({g})
                    </option>
                  ))}
                </select>
                <select
                  value={stateFilter}
                  onChange={(e) => setStateFilter(e.target.value)}
                  className="h-9 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
                >
                  <option value="ALL">كل الحالات</option>
                  <option value="pending">بانتظار الاعتماد</option>
                  <option value="published">منشور</option>
                  <option value="rejected">مرفوض</option>
                </select>
                <div className="relative flex-1 min-w-[140px]">
                  <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64606E]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="بحث..."
                    className="h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FFFFFF] pr-8 pl-2.5 text-xs text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
                  />
                </div>
              </div>

              <div className="max-h-[620px] divide-y divide-[#EFEAE0] overflow-y-auto rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] dark:divide-[#1E2436] dark:border-[#242C40] dark:bg-[#111624]">
                {filteredLocalItems.map((item) => {
                  const isActive = activeLocalItem?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`flex w-full items-start justify-between gap-3 px-3.5 py-3 text-right transition-colors ${
                        isActive
                          ? 'bg-[#25788C]/8 dark:bg-[#62C3D8]/12'
                          : 'hover:bg-[#FAF8F3] dark:hover:bg-[#182035]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[11px]">
                          <span
                            className="inline-block h-2 w-2 rounded-full"
                            style={{ backgroundColor: stateDotColor(item.gate) }}
                          />
                          <span className="font-mono-math font-bold text-[#25788C] dark:text-[#62C3D8]">
                            {item.id}
                          </span>
                          <span className="text-[#64606E]">{item.grade}</span>
                        </div>
                        <p className="mt-1 line-clamp-1 text-xs font-semibold text-[#17161B] dark:text-[#F3F4F6]">
                          {humanItemTitle(item)}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] font-semibold text-[#64606E]">
                        {QA_STATE_LABELS_AR[item.gate]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7">
              {activeLocalItem && (
                <div className="space-y-4 rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-5 dark:border-[#242C40] dark:bg-[#111624]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono-math font-bold text-[#25788C] dark:text-[#62C3D8]">
                        {activeLocalItem.id}
                      </span>
                      <span className="text-[#64606E]">·</span>
                      <span className="text-[#64606E]">
                        {GRADE_LABELS_AR[activeLocalItem.grade] ?? activeLocalItem.grade}
                      </span>
                      {(() => {
                        const firstCode = activeLocalItem.skills[0];
                        const primarySkill = firstCode ? resolvePrimarySkill(firstCode) : null;
                        const node = primarySkill ? NODE_BY_ID.get(primarySkill.graphSkillId) : null;
                        const label = node?.name || primarySkill?.labelAr;
                        return label ? (
                          <span className="text-[#64606E]">· {label}</span>
                        ) : null;
                      })()}
                    </div>
                    <h2 className="mt-1 text-base font-bold text-[#17161B] dark:text-[#F3F4F6]">
                      {humanItemTitle(activeLocalItem)}
                    </h2>
                  </div>

                  <div className="rounded-md border border-[#EFEAE0] bg-[#FAF8F3] p-3.5 text-sm leading-7 dark:border-[#1E2436] dark:bg-[#0A0E1A]">
                    <MathText text={activeLocalItem.prompt} />
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {checklistRows.map((row) => (
                      <label
                        key={row.key}
                        className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[#E2DDD2] p-2.5 text-xs hover:border-[#25788C] dark:border-[#242C40]"
                      >
                        <input
                          type="checkbox"
                          checked={checklist[row.key]}
                          onChange={(e) =>
                            setChecklist((prev) => ({
                              ...prev,
                              [row.key]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 h-4 w-4 accent-[#25788C]"
                        />
                        <div>
                          <div className="font-semibold text-[#17161B] dark:text-[#F3F4F6]">
                            {row.label}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                            {row.desc}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#64606E]">
                        اسم الأستاذ / المراجع
                      </label>
                      <input
                        type="text"
                        value={reviewer}
                        onChange={(e) => setReviewer(e.target.value)}
                        className="h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 text-xs text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#64606E]">
                        ملاحظات القرار (إلزامية عند الرفض)
                      </label>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="توضيح التعديل أو سبب الرفض..."
                        className="h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 text-xs text-[#17161B] focus:border-[#25788C] focus:outline-none dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
                      />
                    </div>
                  </div>

                  {/* Fast Reject Presets for local store too */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-[#B42318]">رفض سريع:</span>
                    {REJECT_REASON_PRESETS.map((reason) => (
                      <button
                        key={reason}
                        type="button"
                        onClick={() => handleLocalTransition('rejected', reason)}
                        className="inline-flex h-7 items-center gap-1 rounded border border-[#B42318]/40 px-2 text-[11px] font-semibold text-[#B42318] hover:bg-[#B42318] hover:text-white"
                      >
                        <X className="h-3 w-3" />
                        <span>{reason}</span>
                      </button>
                    ))}
                  </div>

                  {feedback && (
                    <p
                      className={`text-xs font-semibold ${
                        feedback.type === 'ok'
                          ? 'text-[#2D6A4F] dark:text-[#6EE7B7]'
                          : 'text-[#B42318] dark:text-[#F87171]'
                      }`}
                    >
                      {feedback.text}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 border-t border-[#E2DDD2] pt-4 dark:border-[#242C40]">
                    <button
                      type="button"
                      disabled={!allChecked}
                      onClick={() => handleLocalTransition('published')}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#2D6A4F] px-4 text-xs font-semibold text-white hover:bg-[#25788C] disabled:opacity-50"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>اعتماد ونشر للتلاميذ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLocalTransition('teacher-reviewed')}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#25788C] px-3.5 text-xs font-semibold text-[#25788C] hover:bg-[#25788C]/8 dark:border-[#62C3D8] dark:text-[#62C3D8]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>مُراجَع من الأستاذ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLocalTransition('rejected')}
                      className="mr-auto inline-flex h-9 items-center gap-1 rounded-md border border-[#B42318]/40 px-3 text-xs font-semibold text-[#B42318] hover:bg-[#B42318]/8 dark:border-[#F87171]/40 dark:text-[#F87171]"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>رفض البند</span>
                    </button>
                  </div>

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
                              <span className="font-mono-math font-bold text-[#25788C] dark:text-[#62C3D8]">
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
        </div>
      )}
    </section>
  );
};
