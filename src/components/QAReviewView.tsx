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
import { ExamStatementLines, MathText } from './MathText';

function splitModelAnswerLines(raw: string): string[] {
  const s = (raw || '').trim();
  if (!s) return ['—'];
  // Split only on spaced pipe separators (" | "), preserving absolute values like |x - 3|.
  const parts = s
    .split(/\s+\|\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [s];
}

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
  if (s === 'published' || s === 'approved') return '#228055';
  if (s === 'rejected' || s === 'retired') return '#C8372D';
  if (s === 'draft') return '#8A4B08';
  return '#1F6F80';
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
  const [reviewer, setReviewer] = useState<string>('');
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
        text: 'لا يمكن النشر قبل معالجة عوائق الفحص الآلي.',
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
              ? 'تم اعتماد البند ونشره بنجاح.'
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
        text: 'تم تصدير ملف Excel بنجاح.',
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
      label: 'صحة الحل الرياضي',
      desc: 'المعطيات والنتائج خالية من أخطاء الحساب ومن تسريب الجواب.',
    },
    {
      key: 'mapping_ok',
      label: 'مطابقة المهارات والقبليات',
      desc: 'التمرين مرتبط بالمهارة المناسبة والمتطلبات القبلية.',
    },
    {
      key: 'rubric_ok',
      label: 'سلم التصحيح والمسبار والتلميحات',
      desc: 'الخطوات والتلميحات والمسبار الفارق متسقة.',
    },
    {
      key: 'language_ok',
      label: 'سلامة الصياغة العربية',
      desc: 'فعل أمر واضح بلا ملاحظات داخلية أو رموز معطوبة.',
    },
  ];

  const checkedCount =
    (checklist.math_ok ? 1 : 0) +
    (checklist.mapping_ok ? 1 : 0) +
    (checklist.rubric_ok ? 1 : 0) +
    (checklist.language_ok ? 1 : 0);
  const allChecked = checkedCount === 4;

  return (
    <section
      dir="rtl"
      className="w-full text-[#14201A]"
      style={{ fontFamily: "'IBM Plex Sans Arabic', 'Tahoma', sans-serif" }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-end gap-4 border-b border-[#DDD9D0] px-4 pt-3 pb-2.5">
        <h1 className="sr-only">
          المراجعة والاعتماد
        </h1>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {educatorToken && (
            <>
              <div className="inline-flex overflow-hidden rounded border border-[#DDD9D0] bg-[#FFFFFF] text-xs">
                <button
                  type="button"
                  onClick={() => setSourceMode('server')}
                  className={`px-3 py-1.5 font-bold transition-colors ${
                    sourceMode === 'server'
                      ? 'bg-[#1F6F80] text-white'
                      : 'text-[#5C655F] hover:text-[#14201A]'
                  }`}
                >
                  البنك الرسمي
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('local')}
                  className={`px-3 py-1.5 font-bold transition-colors ${
                    sourceMode === 'local'
                      ? 'bg-[#1F6F80] text-white'
                      : 'text-[#5C655F] hover:text-[#14201A]'
                  }`}
                >
                  المسودات المحلية
                </button>
              </div>

              <button
                type="button"
                disabled={exportingXlsx}
                onClick={() => void handleExportRelationalXlsx()}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1F6F80] hover:text-[#1F6F80] hover:underline disabled:opacity-50"
              >
                {exportingXlsx ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>تصدير Excel</span>
              </button>
            </>
          )}

          {sourceMode === 'local' && (
            <button
              type="button"
              onClick={handleResetLocalOverrides}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#C8372D] hover:underline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إعادة الضبط</span>
            </button>
          )}
        </div>
      </div>

      {/* ==================== MODE 1: UNIFIED SERVER BANK ==================== */}
      {sourceMode === 'server' && educatorToken ? (
        <div>
          {/* Summary Strip */}
          {serverData && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD9D0] px-4 py-2 text-xs text-[#5C655F]">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <span>
                  المجموع:{' '}
                  <strong className="tabular-nums text-sm text-[#14201A]">
                    {serverData.counts.total}
                  </strong>
                </span>
                <span>
                  منشور ومعتمد:{' '}
                  <strong className="tabular-nums text-sm text-[#228055]">
                    {serverData.counts.published + serverData.counts.approved}
                  </strong>
                </span>
                <span>
                  مسودة:{' '}
                  <strong className="tabular-nums text-sm text-[#8A4B08]">
                    {serverData.counts.draft}
                  </strong>
                </span>
                <span>
                  مرفوض ومؤرشف:{' '}
                  <strong className="tabular-nums text-sm text-[#C8372D]">
                    {serverData.counts.rejected + serverData.counts.retired}
                  </strong>
                </span>
                <span>
                  الفحص الآلي:{' '}
                  <strong
                    className={`font-mono-math text-sm ${
                      serverData.preflightSummary.blockerCount === 0
                        ? 'text-[#228055]'
                        : 'text-[#C8372D]'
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
                className="inline-flex h-7 items-center gap-1 rounded border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 text-[11px] font-bold text-[#5C655F] hover:border-[#1F6F80] hover:text-[#1F6F80]"
              >
                <RefreshCw className={`h-3 w-3 ${serverLoading ? 'animate-spin' : ''}`} />
                <span>تحديث</span>
              </button>
            </div>
          )}

          {serverError && (
            <div className="mb-4 rounded border border-[#C8372D]/40 bg-[#FFFFFF] px-3 py-2 text-xs text-[#C8372D]">
              {serverError}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start">
            {/* Queue Column */}
            <div className="min-w-0 border-[#DDD9D0] p-3 lg:min-h-[calc(100vh-140px)] lg:border-e">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <select
                  value={serverRecordType}
                  onChange={(e) => setServerRecordType(e.target.value as 'step' | 'skill')}
                  className="h-8 rounded border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 text-xs font-bold text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                >
                  <option value="step">التمارين</option>
                  <option value="skill">المهارات</option>
                </select>

                <select
                  value={serverTrack}
                  onChange={(e) => setServerTrack(e.target.value)}
                  className="h-8 rounded border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                >
                  <option value="ALL">كل المستويات</option>
                  {(serverData?.tracks ?? []).map((t) => (
                    <option key={t.track} value={t.track}>
                      {t.track} — {t.cycleAr}
                    </option>
                  ))}
                </select>

                <select
                  value={serverGateFilter}
                  onChange={(e) => setServerGateFilter(e.target.value)}
                  className="h-8 rounded border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                >
                  <option value="all">كل الحالات</option>
                  <option value="published">منشور</option>
                  <option value="approved">معتمد</option>
                  <option value="draft">مسودة</option>
                  <option value="rejected">مرفوض</option>
                  <option value="retired">مؤرشف</option>
                </select>

                <div className="relative order-first basis-full">
                  <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5C655F]" />
                  <input
                    type="text"
                    value={serverQuery}
                    onChange={(e) => setServerQuery(e.target.value)}
                    placeholder="بحث..."
                    className="h-8 w-full rounded border border-[#DDD9D0] bg-[#FFFFFF] pr-8 pl-2.5 text-xs text-[#14201A] placeholder:text-[#5C655F] focus:border-[#1F6F80] focus:outline-none"
                  />
                </div>
              </div>

              <div className="max-h-[650px] lg:max-h-[calc(100vh-240px)] divide-y divide-[#DDD9D0] overflow-y-auto border-y border-[#DDD9D0] bg-[#FFFFFF]">
                {serverLoading && !serverData ? (
                  <div className="py-6 text-center text-xs text-[#5C655F]">
                    جاري التحميل...
                  </div>
                ) : (serverData?.items ?? []).length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#5C655F]">
                    لا توجد بنود في هذا النطاق.
                  </div>
                ) : (
                  (serverData?.items ?? []).map((item) => {
                    const key = `${item.recordType}:${item.recordId}`;
                    const isActive = key === currentServerKey;
                    const dotColor = stateDotColor(item.qaGate);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedServerKey(key)}
                        className={`flex w-full items-start justify-between gap-3 px-3.5 py-3 text-right transition-colors ${
                          isActive
                            ? 'bg-[#EBE5DC]'
                            : 'hover:bg-[#FAF9F6]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <bdi dir="ltr" className="tabular-nums font-bold text-[#1F6F80]">
                              {item.recordId}
                            </bdi>
                            <span className="text-[#5C655F]">·</span>
                            <span className="font-semibold text-[#5C655F]">
                              <bdi dir="ltr">{item.track}</bdi> · م{item.unit}
                            </span>
                            {!item.preflight.ok && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#C8372D]">
                                <AlertTriangle className="h-3 w-3" />
                                عائق فحص
                              </span>
                            )}
                          </div>
                          <p className="mt-1 line-clamp-1 text-xs font-bold text-[#14201A]">
                            {item.titleAr}
                          </p>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-[#5C655F]">
                            {item.statementAr}
                          </p>
                        </div>
                        <span
                          className="shrink-0 text-[11px] font-bold"
                          style={{ color: dotColor }}
                        >
                          {item.qaBadgeAr}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Review Workbench (Flat on Paper #FAF9F6, zero nested cards) */}
            <div className="min-w-0 p-4 lg:px-8 lg:py-5">
              {!activeServerItem ? (
                <div className="border-y border-[#DDD9D0] py-10 text-center text-sm text-[#5C655F]">
                  اختر بنداً من القائمة للمعاينة واتخاذ القرار.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DDD9D0] pb-3">
                    <div>
                      <h2 className="text-xl font-bold text-[#14201A]">
                        {activeServerItem.titleAr}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5C655F]">
                        <bdi dir="ltr" className="tabular-nums font-bold text-[#1F6F80]">
                          {activeServerItem.recordId}
                        </bdi>
                        {activeServerItem.exerciseId && (
                          <bdi dir="ltr" className="tabular-nums text-[11px] text-[#5C655F]">
                            ({activeServerItem.exerciseId})
                          </bdi>
                        )}
                        <span>·</span>
                        <span>
                          <bdi dir="ltr">{activeServerItem.track}</bdi> · المهارة{' '}
                          <bdi dir="ltr" className="tabular-nums font-semibold text-[#14201A]">
                            {activeServerItem.skillId}
                          </bdi>
                        </span>
                      </div>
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
                        {activeServerItem.qaBadgeAr}
                      </span>
                    </div>
                  </div>

                  {/* Automated Check Status */}
                  {!activeServerItem.preflight.ok ? (
                    <div className="rounded border border-[#C8372D]/40 bg-[#FFFFFF] px-3.5 py-2.5 text-xs text-[#C8372D]">
                      <div className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>عوائق الفحص الآلي (تمنع النشر تلقائياً):</span>
                      </div>
                      <ul className="mt-1 list-disc space-y-0.5 pr-5">
                        {activeServerItem.preflight.blockers.map((b, bi) => (
                          <li key={bi}>
                            {b.messageAr}
                            {b.evidence ? ` (${b.evidence})` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#228055]">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>اجتاز الفحص الآلي بنجاح.</span>
                    </div>
                  )}

                  {/* Statement & Model Answer Surface */}
                  <div className="rounded border border-[#DDD9D0] bg-[#FFFFFF] px-5 py-3.5 text-sm leading-7">
                    <div className="text-[#14201A]">
                      <ExamStatementLines text={activeServerItem.statementAr} extraMarginLines={0} />
                    </div>
                    <div className="mt-3 border-t border-[#DDD9D0] pt-3 text-xs">
                      <div className="font-bold text-[#5C655F]">الإجابة النموذجية:</div>
                      <ul className="mt-1.5 space-y-1 text-[#14201A]">
                        {splitModelAnswerLines(activeServerItem.expectedAnswerAr).map((part, idx) => (
                          <li key={idx} className="leading-6">
                            <MathText text={part} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* 4 Sign-off Checkboxes */}
                  <div>
                    <h3 className="mb-2 text-xs font-extrabold text-[#14201A]">
                      شبكة اعتماد الأستاذ: {checkedCount} من 4
                    </h3>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {checklistRows.map((row) => (
                        <label
                          key={row.key}
                          title={row.desc}
                          className="flex cursor-pointer items-start gap-2.5 rounded border border-[#DDD9D0] bg-[#FFFFFF] p-2.5 text-xs transition-colors hover:border-[#1F6F80]"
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
                            className="mt-0.5 h-4 w-4 accent-[#1F6F80]"
                          />
                          <div>
                            <div className="font-bold text-[#14201A]">
                              {row.label}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#5C655F] lg:hidden">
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
                      <label className="mb-1 block text-xs font-semibold text-[#5C655F]">
                        اسم الأستاذ المراجع
                      </label>
                      <input
                        type="text"
                        value={reviewer}
                        onChange={(e) => setReviewer(e.target.value)}
                        className="h-9 w-full rounded border border-[#DDD9D0] bg-[#FFFFFF] px-3 text-xs text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#5C655F]">
                        ملاحظات المراجع أو سبب الرفض
                      </label>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="ملاحظات المراجع أو سبب الرفض"
                        className="h-9 w-full rounded border border-[#DDD9D0] bg-[#FFFFFF] px-3 text-xs text-[#14201A] placeholder:text-[#5C655F] focus:border-[#1F6F80] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Fast Reject Presets (Flat Inline Row) */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs font-bold text-[#5C655F]">رفض سريع:</span>
                    {REJECT_REASON_PRESETS.map((reason) => (
                      <button
                        key={reason}
                        type="button"
                        disabled={savingServer}
                        onClick={() => {
                          setRejectReason(reason);
                          void submitServerQADecision('rejected', reason);
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded border border-[#C8372D]/45 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#C8372D] transition-colors hover:bg-[#C8372D] hover:text-white disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>{reason}</span>
                      </button>
                    ))}
                  </div>

                  {feedback && (
                    <p
                      className={`text-xs font-semibold ${
                        feedback.type === 'ok'
                          ? 'text-[#228055]'
                          : 'text-[#C8372D]'
                      }`}
                    >
                      {feedback.text}
                    </p>
                  )}

                  {/* Primary Publication Actions */}
                  <div className="flex flex-wrap items-center gap-2.5 border-t border-[#DDD9D0] pt-3">
                    <button
                      type="button"
                      disabled={savingServer || !activeServerItem.preflight.ok}
                      onClick={() => void submitServerQADecision('published')}
                      className="inline-flex h-9 items-center gap-1.5 rounded bg-[#1F6F80] px-4 text-xs font-bold text-white transition-colors hover:bg-[#1F6F80] disabled:bg-[#5C655F]/60 disabled:opacity-70"
                    >
                      {savingServer ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" />
                      )}
                      <span>اعتماد ونشر للتلاميذ</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingServer}
                      onClick={() => void submitServerQADecision('draft')}
                      className="inline-flex h-9 items-center gap-1.5 rounded border border-[#8A4B08]/60 bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#8A4B08] transition-colors hover:bg-[#FAF9F6] disabled:opacity-50"
                    >
                      <span>تحويل إلى مسودة</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingServer}
                      onClick={() => void submitServerQADecision('retired')}
                      className="mr-auto inline-flex h-9 items-center gap-1 rounded border border-[#DDD9D0] bg-[#FFFFFF] px-3 text-xs font-medium text-[#5C655F] transition-colors hover:border-[#C8372D] hover:text-[#C8372D]"
                    >
                      <span>أرشفة</span>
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
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-[#DDD9D0] px-4 py-2 text-xs text-[#5C655F]">
            <span>
              المجموع:{' '}
              <strong className="tabular-nums text-sm text-[#14201A]">
                {localCounts.total}
              </strong>
            </span>
            <span>
              منشور للتلاميذ:{' '}
              <strong className="tabular-nums text-sm text-[#228055]">
                {localCounts.published}
              </strong>
            </span>
            <span>
              بانتظار الاعتماد:{' '}
              <strong className="tabular-nums text-sm text-[#8A4B08]">
                {localCounts.draft + localCounts.inReview}
              </strong>
            </span>
            <span>
              مرفوض:{' '}
              <strong className="tabular-nums text-sm text-[#C8372D]">
                {localCounts.rejected}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start">
            <div className="min-w-0 border-[#DDD9D0] p-3 lg:min-h-[calc(100vh-140px)] lg:border-e">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <select
                  value={gradeFilter}
                  onChange={(e) => setGradeFilter(e.target.value)}
                  className="h-9 rounded border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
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
                  className="h-9 rounded border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                >
                  <option value="ALL">كل الحالات</option>
                  <option value="pending">بانتظار الاعتماد</option>
                  <option value="published">منشور</option>
                  <option value="rejected">مرفوض</option>
                </select>
                <div className="relative order-first basis-full">
                  <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5C655F]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="بحث..."
                    className="h-9 w-full rounded border border-[#DDD9D0] bg-[#FFFFFF] pr-8 pl-2.5 text-xs text-[#14201A] placeholder:text-[#5C655F] focus:border-[#1F6F80] focus:outline-none"
                  />
                </div>
              </div>

              <div className="max-h-[620px] lg:max-h-[calc(100vh-240px)] divide-y divide-[#DDD9D0] overflow-y-auto border-y border-[#DDD9D0] bg-[#FFFFFF]">
                {filteredLocalItems.map((item) => {
                  const isActive = activeLocalItem?.id === item.id;
                  const dotColor = stateDotColor(item.gate);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`flex w-full items-start justify-between gap-3 px-3.5 py-3 text-right transition-colors ${
                        isActive
                          ? 'bg-[#EBE5DC]'
                          : 'hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[11px]">
                          <bdi dir="ltr" className="tabular-nums font-bold text-[#1F6F80]">
                            {item.id}
                          </bdi>
                          <bdi dir="ltr" className="text-[#5C655F]">{item.grade}</bdi>
                        </div>
                        <p className="mt-1 line-clamp-1 text-xs font-bold text-[#14201A]">
                          {humanItemTitle(item)}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] font-bold" style={{ color: dotColor }}>
                        {QA_STATE_LABELS_AR[item.gate]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="min-w-0 p-4 lg:px-8 lg:py-5">
              {activeLocalItem && (
                <div className="space-y-4">
                  <div className="border-b border-[#DDD9D0] pb-3">
                    <h2 className="text-xl font-bold text-[#14201A]">
                      {humanItemTitle(activeLocalItem)}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5C655F]">
                      <bdi dir="ltr" className="tabular-nums font-bold text-[#1F6F80]">
                        {activeLocalItem.id}
                      </bdi>
                      <span>·</span>
                      <span>
                        {GRADE_LABELS_AR[activeLocalItem.grade] ?? activeLocalItem.grade}
                      </span>
                      {(() => {
                        const firstCode = activeLocalItem.skills[0];
                        const primarySkill = firstCode ? resolvePrimarySkill(firstCode) : null;
                        const node = primarySkill ? NODE_BY_ID.get(primarySkill.graphSkillId) : null;
                        const label = node?.name || primarySkill?.labelAr;
                        return label ? (
                          <span>· {label}</span>
                        ) : null;
                      })()}
                    </div>
                  </div>

                  <div className="rounded border border-[#DDD9D0] bg-[#FFFFFF] px-5 py-3 text-sm leading-7 text-[#14201A]">
                    <MathText text={activeLocalItem.prompt} />
                  </div>

                  <div>
                    <h3 className="mb-2 text-xs font-extrabold text-[#14201A]">
                      شبكة اعتماد الأستاذ: {checkedCount} من 4
                    </h3>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {checklistRows.map((row) => (
                        <label
                          key={row.key}
                          title={row.desc}
                          className="flex cursor-pointer items-start gap-2.5 rounded border border-[#DDD9D0] bg-[#FFFFFF] p-2.5 text-xs transition-colors hover:border-[#1F6F80]"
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
                            className="mt-0.5 h-4 w-4 accent-[#1F6F80]"
                          />
                          <div>
                            <div className="font-bold text-[#14201A]">
                              {row.label}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#5C655F] lg:hidden">
                              {row.desc}
                            </div>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#5C655F]">
                        اسم الأستاذ المراجع
                      </label>
                      <input
                        type="text"
                        value={reviewer}
                        onChange={(e) => setReviewer(e.target.value)}
                        className="h-9 w-full rounded border border-[#DDD9D0] bg-[#FFFFFF] px-3 text-xs text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#5C655F]">
                        ملاحظات المراجع أو سبب الرفض
                      </label>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="ملاحظات المراجع أو سبب الرفض"
                        className="h-9 w-full rounded border border-[#DDD9D0] bg-[#FFFFFF] px-3 text-xs text-[#14201A] placeholder:text-[#5C655F] focus:border-[#1F6F80] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Fast Reject Presets */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs font-bold text-[#5C655F]">رفض سريع:</span>
                    {REJECT_REASON_PRESETS.map((reason) => (
                      <button
                        key={reason}
                        type="button"
                        onClick={() => handleLocalTransition('rejected', reason)}
                        className="inline-flex h-8 items-center gap-1 rounded border border-[#C8372D]/45 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#C8372D] transition-colors hover:bg-[#C8372D] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>{reason}</span>
                      </button>
                    ))}
                  </div>

                  {feedback && (
                    <p
                      className={`text-xs font-semibold ${
                        feedback.type === 'ok'
                          ? 'text-[#228055]'
                          : 'text-[#C8372D]'
                      }`}
                    >
                      {feedback.text}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5 border-t border-[#DDD9D0] pt-4">
                    <button
                      type="button"
                      disabled={!allChecked}
                      onClick={() => handleLocalTransition('published')}
                      className="inline-flex h-9 items-center gap-1.5 rounded bg-[#1F6F80] px-4 text-xs font-bold text-white transition-colors hover:bg-[#1F6F80] disabled:bg-[#5C655F]/60 disabled:opacity-70"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>اعتماد ونشر للتلاميذ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLocalTransition('teacher-reviewed')}
                      className="inline-flex h-9 items-center gap-1.5 rounded border border-[#1F6F80] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#1F6F80] transition-colors hover:bg-[#FAF9F6]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>مُراجَع من الأستاذ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLocalTransition('rejected')}
                      className="mr-auto inline-flex h-9 items-center gap-1 rounded border border-[#C8372D]/45 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#C8372D] transition-colors hover:bg-[#FFFFFF]"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>رفض البند</span>
                    </button>
                  </div>

                  <details className="border-t border-[#DDD9D0] pt-4 text-xs">
                    <summary className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#5C655F] hover:text-[#14201A]">
                      <ChevronDown className="h-3.5 w-3.5" />
                      <span>سجل قرارات التحكيم ({auditLog.length})</span>
                    </summary>
                    {auditLog.length === 0 ? (
                      <p className="mt-2 text-[11px] text-[#5C655F]">
                        لا توجد قرارات مسجّلة في هذه الجلسة بعد.
                      </p>
                    ) : (
                      <div className="mt-2 max-h-48 divide-y divide-[#DDD9D0] overflow-y-auto border-y border-[#DDD9D0] bg-[#FFFFFF]">
                        {auditLog.slice(0, 20).map((entry, idx) => (
                          <div key={idx} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]">
                            <div>
                              <bdi dir="ltr" className="tabular-nums font-bold text-[#1F6F80]">
                                {entry.item_id}
                              </bdi>
                              <span className="mx-1.5 text-[#5C655F]">
                                {QA_STATE_LABELS_AR[entry.from_state]} ←{' '}
                                <strong className="text-[#14201A]">
                                  {QA_STATE_LABELS_AR[entry.to_state]}
                                </strong>
                              </span>
                              {entry.notes && (
                                <span className="text-[#5C655F]">({entry.notes})</span>
                              )}
                            </div>
                            <span className="text-[#5C655F]">
                              {entry.reviewer} · <bdi dir="ltr">{entry.timestamp.slice(0, 16).replace('T', ' ')}</bdi>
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
