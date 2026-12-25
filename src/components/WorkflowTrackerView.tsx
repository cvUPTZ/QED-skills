import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { StudioTab } from './AppSidebar';

type LifecycleStage =
  | 'draft'
  | 'mathematically_checked'
  | 'mapping_reviewed'
  | 'teacher_reviewed'
  | 'approved'
  | 'published'
  | 'rejected'
  | 'retired';

interface WorkflowTrackRow {
  track: string;
  grade: string;
  cycle: string;
  cycleAr: string;
  fullLabelAr: string;
  skillCount: number;
  examSkillCount: number;
  kbOnlySkillCount: number;
  totalSteps: number;
  publishedSteps: number;
  draftSteps: number;
  sympyVerifiedSteps: number;
  charterBlockers: number;
  charterWarnings: number;
  textbookTabId: 'textbook-4am' | 'textbook-1as' | 'textbook-2as' | null;
  readinessStatus: 'ready' | 'needs_charter_fix' | 'in_qa' | 'seed_only';
}

interface WorkflowTextbookRow {
  id: string;
  labelAr: string;
  track: string;
  tabId: 'textbook-4am' | 'textbook-1as' | 'textbook-2as' | null;
  status: 'published_live' | 'partial' | 'planned';
  chaptersExpected: number;
  chaptersPresent: number;
  pagesLabelAr: string;
}

interface WorkflowGateCheck {
  id: string;
  labelAr: string;
  realityLayer: 'runtime' | 'ci_gate' | 'empirical';
  status: 'pass' | 'fail' | 'pending_empirical';
  durationMs: number | null;
  detailAr: string;
  command?: string;
}

interface WorkflowGrantSummary {
  id: string;
  teacherName: string;
  note: string;
  code: string;
  scopes: string[];
  active: boolean;
  expired: boolean;
  accessCount: number;
  boundDevicesCount: number;
  maxDevices: number | null;
  lastAccessAt: string | null;
  lastChapter: number | null;
}

interface TriageItem {
  ruleNumber: number;
  track: string;
  recordId: string;
  code: string;
  message: string;
}

interface WorkflowOverview {
  generatedAt: string;
  computeMs: number;
  datasetMeta: {
    kbVersion: string;
    examsVersion: string;
    totalTracks: number;
    totalSkills: number;
    totalSteps: number;
    totalBacktrackRoutes: number;
  };
  lifecycleCounts: Record<LifecycleStage, number>;
  charterTotals: {
    totalBlockers: number;
    totalWarnings: number;
    cleanTracksCount: number;
  };
  tracks: WorkflowTrackRow[];
  textbooks: WorkflowTextbookRow[];
  accessSummary: {
    storageMode: string;
    totalGrants: number;
    activeGrants: number;
    totalHits: number;
    boundDevices: number;
  };
  grants: WorkflowGrantSummary[];
  gates: WorkflowGateCheck[];
  triageQueue: TriageItem[];
}

interface WorkflowTrackerViewProps {
  educatorToken: string;
  qaRevision: number;
  onNavigateTab: (tab: StudioTab, opts?: { track?: string }) => void;
  onOpenStudentDiagnostic?: (track?: string) => void;
}

type ViewTab = 'tracks' | 'gates' | 'books_access' | 'teacher_audits';

interface AdminTeacherAuditReport {
  id: string;
  recordType: 'step' | 'skill';
  recordId: string;
  skillId: string;
  track: string;
  teacherName: string;
  verdict: 'approve_for_admin' | 'needs_revision' | 'flag_error';
  checklist: { math_ok: boolean; mapping_ok: boolean; rubric_ok: boolean; language_ok: boolean };
  customCriterion?: { label: string; passed: boolean } | null;
  issueTags: string[];
  notes: string;
  suggestedStatementAr: string;
  suggestedAnswerAr: string;
  createdAt: string;
  adminStatus: 'pending_admin' | 'approved_published' | 'rejected' | 'dismissed';
  adminNote: string;
}

const SCOPE_LABELS: Record<string, string> = {
  textbook_4am: '4AM',
  textbook_1as: '1AS',
  textbook_2as: '2AS',
  diagnostic: 'تشخيص',
};

const LAYER_LABEL: Record<WorkflowGateCheck['realityLayer'], string> = {
  runtime: 'تشغيل حي',
  ci_gate: 'CI حتمي',
  empirical: 'ميداني',
};

export const WorkflowTrackerView: React.FC<WorkflowTrackerViewProps> = ({
  educatorToken,
  qaRevision,
  onNavigateTab,
  onOpenStudentDiagnostic,
}) => {
  const [data, setData] = useState<WorkflowOverview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<ViewTab>('tracks');
  const [teacherAudits, setTeacherAudits] = useState<AdminTeacherAuditReport[]>([]);
  const [pendingAuditCount, setPendingAuditCount] = useState<number>(0);
  const [resolvingAuditId, setResolvingAuditId] = useState<string | null>(null);

  const fetchTeacherAudits = useCallback(async () => {
    try {
      const res = await fetch('/api/educator/teacher-audits', {
        headers: { Authorization: `Bearer ${educatorToken}` },
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        counts?: { pending: number };
        reports?: AdminTeacherAuditReport[];
      };
      setTeacherAudits(Array.isArray(json.reports) ? json.reports : []);
      setPendingAuditCount(json.counts?.pending ?? 0);
    } catch {
      // ignore
    }
  }, [educatorToken]);

  const handleResolveAudit = async (id: string, action: 'approve_publish' | 'reject') => {
    setResolvingAuditId(id);
    try {
      const res = await fetch(`/api/educator/teacher-audits/${encodeURIComponent(id)}/resolve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${educatorToken}`,
        },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        await Promise.all([fetchTeacherAudits(), fetchOverview()]);
      }
    } finally {
      setResolvingAuditId(null);
    }
  };

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/educator/workflow-overview', {
        headers: { Authorization: `Bearer ${educatorToken}` },
      });
      const json = (await res.json().catch(() => ({}))) as WorkflowOverview & { error?: string };
      if (!res.ok) {
        setError(json.error || 'تعذّر تحميل بيانات المسار.');
        return;
      }
      setData(json);
    } catch {
      setError('تعذّر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  }, [educatorToken]);

  useEffect(() => {
    void fetchOverview();
    void fetchTeacherAudits();
  }, [fetchOverview, fetchTeacherAudits, qaRevision]);

  if (loading && !data) {
    return (
      <div dir="rtl" className="mx-auto max-w-6xl px-6 py-8 text-xs text-[#5C5A54] dark:text-[#9BA5BE]">
        جاري تشغيل الفحص الحي للنظام...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div dir="rtl" className="mx-auto max-w-6xl px-6 py-8 text-xs font-bold text-[#C83E2B] dark:text-[#FCA5A5]">
        {error || 'لا توجد بيانات متاحة.'}
      </div>
    );
  }

  const totalSteps = Math.max(1, data.datasetMeta.totalSteps);
  const pubPct = Math.round((data.lifecycleCounts.published / totalSteps) * 100);
  const liveBooks = data.textbooks.filter((t) => t.status === 'published_live').length;

  return (
    <div
      dir="rtl"
      className="mx-auto max-w-6xl px-6 py-6 text-[#1B1B1A] dark:text-[#F1EFEA]"
      style={{ fontFamily: "'IBM Plex Sans Arabic', 'Cairo', 'Tahoma', sans-serif" }}
    >
      {/* Top Editorial Header + Inline Telemetry (Zero KPI Cards) */}
      <header className="border-b border-[#D4D1C7] pb-4 dark:border-[#232732]">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold tracking-tight">
              متابعة المسار والجودة
            </h1>
          </div>
          <button
            type="button"
            onClick={() => void fetchOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 border border-[#B8B4A8] bg-transparent px-3 py-1 text-xs font-bold hover:border-[#25788C] hover:text-[#25788C] disabled:opacity-50 dark:border-[#334155] dark:hover:border-[#62C3D8] dark:hover:text-[#62C3D8]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>إعادة الفحص الحي</span>
          </button>
        </div>

        {/* Single Inline Telemetry Strip */}
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <div>
            <span className="text-[#5C5A54] dark:text-[#9BA5BE]">المنشور للتلاميذ: </span>
            <span className="font-mono font-extrabold tabular-nums text-[#2D6A4F] dark:text-[#6EE7B7]">
              {data.lifecycleCounts.published}/{data.datasetMeta.totalSteps}
            </span>
            <span className="mr-1 font-mono text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
              ({pubPct}%)
            </span>
          </div>
          <div>
            <span className="text-[#5C5A54] dark:text-[#9BA5BE]">مسودات محجوبة: </span>
            <span className="font-mono font-bold tabular-nums">{data.lifecycleCounts.draft}</span>
          </div>
          <div>
            <span className="text-[#5C5A54] dark:text-[#9BA5BE]">عوائق الميثاق: </span>
            <span
              className={`font-mono font-extrabold tabular-nums ${
                data.charterTotals.totalBlockers === 0
                  ? 'text-[#2D6A4F] dark:text-[#6EE7B7]'
                  : 'text-[#C83E2B] dark:text-[#FCA5A5]'
              }`}
            >
              {data.charterTotals.totalBlockers}
            </span>
          </div>
          <div>
            <span className="text-[#5C5A54] dark:text-[#9BA5BE]">الكتب المنشورة: </span>
            <span className="font-mono font-bold tabular-nums">{liveBooks}/5</span>
          </div>
          <div>
            <span className="text-[#5C5A54] dark:text-[#9BA5BE]">الأساتذة النشطون: </span>
            <span className="font-mono font-bold tabular-nums">
              {data.accessSummary.activeGrants}/{data.accessSummary.totalGrants}
            </span>
            <span className="mr-1 text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
              ({data.accessSummary.totalHits} دخول)
            </span>
          </div>
        </div>

        {/* Minimal 4px Publication Progress Bar */}
        <div className="mt-3 h-1 w-full bg-[#E5E2D9] dark:bg-[#232732]">
          <div
            className="h-full bg-[#2D6A4F] dark:bg-[#6EE7B7]"
            style={{ width: `${pubPct}%` }}
          />
        </div>
      </header>

      {/* Clean Underline Navigation (3 focused views, zero filter clutter) */}
      <nav className="flex items-center gap-6 border-b border-[#D4D1C7] text-xs font-bold dark:border-[#232732]">
        {(
          [
            ['tracks', `المسارات التشخيصية (${data.tracks.length})`],
            [
              'gates',
              `البوابات والفحص الحي${data.charterTotals.totalBlockers > 0 ? ` (${data.charterTotals.totalBlockers})` : ''}`,
            ],
            ['books_access', `الكتب والأساتذة (${data.accessSummary.totalGrants})`],
            [
              'teacher_audits',
              `تقارير تحكيم الأساتذة${pendingAuditCount > 0 ? ` (${pendingAuditCount} معلق)` : ` (${teacherAudits.length})`}`,
            ],
          ] as Array<[ViewTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveSubTab(id)}
            className={`-mb-px border-b-2 py-2.5 transition-colors ${
              activeSubTab === id
                ? 'border-[#25788C] text-[#1B1B1A] dark:border-[#62C3D8] dark:text-[#F1EFEA]'
                : 'border-transparent text-[#5C5A54] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:text-[#F1EFEA]'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* VIEW 1: Flat 20-Track Operational Ledger */}
      {activeSubTab === 'tracks' && (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-right text-xs">
            <thead>
              <tr className="border-b border-[#D4D1C7] text-[11px] text-[#5C5A54] dark:border-[#232732] dark:text-[#9BA5BE]">
                <th className="py-2.5 pl-3 font-bold">المسار</th>
                <th className="px-3 py-2.5 font-bold">المهارات</th>
                <th className="px-3 py-2.5 font-bold">المنشور / الإجمالي</th>
                <th className="px-3 py-2.5 font-bold">التحقق الرياضي</th>
                <th className="px-3 py-2.5 font-bold">الميثاق</th>
                <th className="py-2.5 pr-3 font-bold">إجراءات مباشرة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E5DC] dark:divide-[#1F2430]">
              {data.tracks.map((tr) => {
                const sympyPct =
                  tr.totalSteps > 0 ? Math.round((tr.sympyVerifiedSteps / tr.totalSteps) * 100) : 0;
                return (
                  <tr key={tr.track} className="hover:bg-[#F4F2EC]/70 dark:hover:bg-[#171B24]">
                    <td className="py-2.5 pl-3">
                      <span className="font-mono font-extrabold text-[#25788C] dark:text-[#62C3D8]" dir="ltr">
                        {tr.track}
                      </span>
                      <span className="mr-2 text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
                        {tr.cycleAr}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums">
                      {tr.skillCount}
                      <span className="text-[10.5px] text-[#75726A] dark:text-[#868B96]">
                        {' '}({tr.examSkillCount} بنك)
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums">
                      <span
                        className={
                          tr.publishedSteps > 0
                            ? 'font-bold text-[#2D6A4F] dark:text-[#6EE7B7]'
                            : 'text-[#75726A] dark:text-[#868B96]'
                        }
                      >
                        {tr.publishedSteps}
                      </span>
                      <span className="text-[#75726A] dark:text-[#868B96]"> / {tr.totalSteps}</span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums">
                      {tr.totalSteps > 0 ? `${sympyPct}%` : '—'}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums">
                      {tr.publishedSteps === 0 ? (
                        <span className="text-[#75726A] dark:text-[#868B96]">بذور معرفية</span>
                      ) : tr.charterBlockers === 0 ? (
                        <span className="font-bold text-[#2D6A4F] dark:text-[#6EE7B7]">0 عوائق</span>
                      ) : (
                        <span className="font-extrabold text-[#C83E2B] dark:text-[#FCA5A5]">
                          {tr.charterBlockers} عائق
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="flex flex-wrap items-center gap-3 text-[11.5px] font-bold">
                        {tr.publishedSteps > 0 && onOpenStudentDiagnostic ? (
                          <button
                            type="button"
                            onClick={() => onOpenStudentDiagnostic(tr.track)}
                            className="text-[#25788C] hover:underline dark:text-[#62C3D8]"
                          >
                            تشخيص
                          </button>
                        ) : (
                          <span className="text-[#B8B4A8] dark:text-[#334155]">—</span>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigateTab('qa', { track: tr.track })}
                          className="text-[#4C4B47] hover:text-[#1B1B1A] hover:underline dark:text-[#9BA5BE] dark:hover:text-[#F1EFEA]"
                        >
                          مراجعة QA
                        </button>
                        {tr.textbookTabId && (
                          <button
                            type="button"
                            onClick={() => onNavigateTab(tr.textbookTabId!)}
                            className="text-[#2D6A4F] hover:underline dark:text-[#6EE7B7]"
                          >
                            الكتاب الرقمي
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* VIEW 2: Live Server Gates + Triage Ledger */}
      {activeSubTab === 'gates' && (
        <div className="mt-2 space-y-6">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-[#D4D1C7] text-[11px] text-[#5C5A54] dark:border-[#232732] dark:text-[#9BA5BE]">
                  <th className="py-2.5 pl-3 font-bold">البوابة</th>
                  <th className="px-3 py-2.5 font-bold">الطبقة</th>
                  <th className="px-3 py-2.5 font-bold">الحالة</th>
                  <th className="px-3 py-2.5 font-bold">الزمن</th>
                  <th className="py-2.5 pr-3 font-bold">المخرجات الحية</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5DC] dark:divide-[#1F2430]">
                {data.gates.map((g) => (
                  <tr key={g.id}>
                    <td className="py-2.5 pl-3 font-bold">{g.labelAr}</td>
                    <td className="px-3 py-2.5 text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
                      {LAYER_LABEL[g.realityLayer]}
                    </td>
                    <td className="px-3 py-2.5 text-[11px] font-bold">
                      {g.status === 'pass' ? (
                        <span className="text-[#2D6A4F] dark:text-[#6EE7B7]">سليم</span>
                      ) : g.status === 'fail' ? (
                        <span className="text-[#C83E2B] dark:text-[#FCA5A5]">خلل</span>
                      ) : (
                        <span className="text-[#B87314] dark:text-[#FCD34D]">قيد الميدان</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-[#5C5A54] dark:text-[#9BA5BE]" dir="ltr">
                      {g.durationMs !== null ? `${g.durationMs}ms` : 'CI'}
                    </td>
                    <td className="py-2.5 pr-3 text-[11.5px] text-[#4C4B47] dark:text-[#9BA5BE]">
                      <div>{g.detailAr}</div>
                      {g.command && (
                        <code dir="ltr" className="font-mono text-[10.5px] text-[#25788C] dark:text-[#62C3D8]">
                          {g.command}
                        </code>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-t border-[#D4D1C7] pt-4 dark:border-[#232732]">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-extrabold">
                طابور العوائق ({data.triageQueue.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('qa')}
                className="text-xs font-bold text-[#25788C] hover:underline dark:text-[#62C3D8]"
              >
                فتح المراجعة والاعتماد ←
              </button>
            </div>
            {data.triageQueue.length === 0 ? (
              <p className="text-xs font-bold text-[#2D6A4F] dark:text-[#6EE7B7]">
                0 عوائق — جميع المسارات الـ 20 اجتازت بوابة ميثاق QED بنجاح.
              </p>
            ) : (
              <div className="divide-y divide-[#E8E5DC] dark:divide-[#1F2430]">
                {data.triageQueue.slice(0, 30).map((item, i) => (
                  <div key={`${item.recordId}-${i}`} className="flex items-baseline justify-between gap-3 py-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] font-bold text-[#C83E2B] dark:text-[#FCA5A5]">
                        {item.code}
                      </span>
                      <span className="mx-2 font-mono text-[11px] text-[#25788C] dark:text-[#62C3D8]" dir="ltr">
                        {item.track} · {item.recordId}
                      </span>
                      <span className="text-[11.5px] text-[#4C4B47] dark:text-[#9BA5BE]">
                        {item.message}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('qa', { track: item.track })}
                      className="shrink-0 text-[11px] font-bold text-[#25788C] hover:underline dark:text-[#62C3D8]"
                    >
                      معالجة في QA
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 3: Digital Textbooks + Live Teacher Grants Ledger */}
      {activeSubTab === 'books_access' && (
        <div className="mt-2 space-y-8">
          <div>
            <h2 className="mb-2 text-xs font-extrabold text-[#5C5A54] dark:text-[#9BA5BE]">
              الكتب الرقمية الرسمية
            </h2>
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-[#D4D1C7] text-[11px] text-[#5C5A54] dark:border-[#232732] dark:text-[#9BA5BE]">
                  <th className="py-2 pl-3 font-bold">الكتاب</th>
                  <th className="px-3 py-2 font-bold">التغطية</th>
                  <th className="px-3 py-2 font-bold">الحالة</th>
                  <th className="py-2 pr-3 font-bold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5DC] dark:divide-[#1F2430]">
                {data.textbooks.map((tb) => (
                  <tr key={tb.id}>
                    <td className="py-2.5 pl-3 font-bold">{tb.labelAr}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums">
                      {tb.chaptersPresent}/{tb.chaptersExpected} · {tb.pagesLabelAr}
                    </td>
                    <td className="px-3 py-2.5 text-[11px] font-bold">
                      {tb.status === 'published_live' ? (
                        <span className="text-[#2D6A4F] dark:text-[#6EE7B7]">منشور</span>
                      ) : tb.status === 'partial' ? (
                        <span className="text-[#B87314] dark:text-[#FCD34D]">جزئي</span>
                      ) : (
                        <span className="text-[#75726A] dark:text-[#868B96]">مخطّط</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      {tb.tabId ? (
                        <button
                          type="button"
                          onClick={() => onNavigateTab(tb.tabId!)}
                          className="text-xs font-bold text-[#25788C] hover:underline dark:text-[#62C3D8]"
                        >
                          فتح الكتاب ←
                        </button>
                      ) : (
                        <span className="text-[#B8B4A8] dark:text-[#334155]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-extrabold text-[#5C5A54] dark:text-[#9BA5BE]">
                الأساتذة المصرّح لهم ({data.grants.length}) · التخزين: {data.accessSummary.storageMode}
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('textbook-access')}
                className="text-xs font-bold text-[#25788C] hover:underline dark:text-[#62C3D8]"
              >
                إدارة وتعديل الصلاحيات ←
              </button>
            </div>
            {data.grants.length === 0 ? (
              <p className="text-xs text-[#5C5A54]">لا توجد صلاحيات مسجّلة حالياً.</p>
            ) : (
              <table className="w-full border-collapse text-right text-xs">
                <thead>
                  <tr className="border-b border-[#D4D1C7] text-[11px] text-[#5C5A54] dark:border-[#232732] dark:text-[#9BA5BE]">
                    <th className="py-2 pl-3 font-bold">الأستاذ</th>
                    <th className="px-3 py-2 font-bold">الرمز</th>
                    <th className="px-3 py-2 font-bold">الكتب</th>
                    <th className="px-3 py-2 font-bold">الدخول / الأجهزة</th>
                    <th className="py-2 pr-3 font-bold">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E5DC] dark:divide-[#1F2430]">
                  {data.grants.map((g) => (
                    <tr key={g.id}>
                      <td className="py-2.5 pl-3 font-bold">{g.teacherName}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px]" dir="ltr">
                        {g.code}
                      </td>
                      <td className="px-3 py-2.5 text-[11px]">
                        {g.scopes.map((s) => SCOPE_LABELS[s] || s).join(' · ')}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums">
                        {g.accessCount} فتح · {g.boundDevicesCount}/{g.maxDevices ?? '∞'} جهاز
                      </td>
                      <td className="py-2.5 pr-3 text-[11px] font-bold">
                        {!g.active ? (
                          <span className="text-[#C83E2B] dark:text-[#FCA5A5]">موقوف</span>
                        ) : g.expired ? (
                          <span className="text-[#B87314] dark:text-[#FCD34D]">منتهي</span>
                        ) : (
                          <span className="text-[#2D6A4F] dark:text-[#6EE7B7]">نشط</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* VIEW 4: Admin Inbox for Teacher Human Audit Reports */}
      {activeSubTab === 'teacher_audits' && (
        <div className="mt-2">
          {teacherAudits.length === 0 ? (
            <p className="py-6 text-xs text-[#5C5A54] dark:text-[#9BA5BE]">
              لا توجد تقارير تحكيم مرسلة من الأساتذة بعد. عندما يراجع أستاذ تمريناً من فضائه (`#teacher`)، يظهر تقريره هنا للاعتماد النهائي أو الرفض.
            </p>
          ) : (
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-[#D4D1C7] text-[11px] text-[#5C5A54] dark:border-[#232732] dark:text-[#9BA5BE]">
                  <th className="py-2 pl-3 font-bold">التمرين / الأستاذ</th>
                  <th className="px-3 py-2 font-bold">التقييم والفحص</th>
                  <th className="px-3 py-2 font-bold">التقرير والاقتراح</th>
                  <th className="py-2 pr-3 font-bold">قرار المشرف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5DC] dark:divide-[#1F2430]">
                {teacherAudits.map((r) => {
                  const score =
                    (r.checklist.math_ok ? 1 : 0) +
                    (r.checklist.mapping_ok ? 1 : 0) +
                    (r.checklist.rubric_ok ? 1 : 0) +
                    (r.checklist.language_ok ? 1 : 0);
                  return (
                    <tr key={r.id}>
                      <td className="py-2.5 pl-3">
                        <div className="font-mono text-[11px] font-bold text-[#25788C] dark:text-[#62C3D8]" dir="ltr">
                          {r.track} · {r.recordId}
                        </div>
                        <div className="mt-0.5 text-[11px] font-bold">{r.teacherName}</div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px]">
                        <div className="font-bold">
                          {r.verdict === 'approve_for_admin' ? (
                            <span className="text-[#2D6A4F] dark:text-[#6EE7B7]">توصية بالنشر</span>
                          ) : (
                            <span className="text-[#C83E2B] dark:text-[#FCA5A5]">إبلاغ عن خلل</span>
                          )}
                        </div>
                        <div className="font-mono text-[10.5px] text-[#5C5A54] dark:text-[#9BA5BE]">
                          قائمة الفحص: {score}/4
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[11.5px] text-[#4C4B47] dark:text-[#9BA5BE]">
                        {r.customCriterion?.label && (
                          <div
                            className={`font-bold ${
                              r.customCriterion.passed
                                ? 'text-[#2D6A4F] dark:text-[#6EE7B7]'
                                : 'text-[#9E2D1E] dark:text-[#FCA5A5]'
                            }`}
                          >
                            معيار الأستاذ: {r.customCriterion.label} ({r.customCriterion.passed ? 'مطابق' : 'غير مطابق'})
                          </div>
                        )}
                        {r.issueTags.length > 0 && (
                          <div className="font-bold text-[#9E2D1E] dark:text-[#FCA5A5]">
                            {r.issueTags.join(' · ')}
                          </div>
                        )}
                        {r.notes && <div>{r.notes}</div>}
                        {r.suggestedStatementAr && (
                          <div className="mt-0.5 text-[11px] text-[#25788C] dark:text-[#62C3D8]">
                            صياغة مقترحة: {r.suggestedStatementAr}
                          </div>
                        )}
                        {r.suggestedAnswerAr && (
                          <div className="mt-0.5 text-[11px] text-[#2D6A4F] dark:text-[#6EE7B7]">
                            إجابة مقترحة: {r.suggestedAnswerAr}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        {r.adminStatus === 'pending_admin' ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={resolvingAuditId === r.id}
                              onClick={() => void handleResolveAudit(r.id, 'approve_publish')}
                              className="border border-[#2D6A4F] bg-[#2D6A4F] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#23553E] disabled:opacity-50"
                            >
                              اعتماد ونشر
                            </button>
                            <button
                              type="button"
                              disabled={resolvingAuditId === r.id}
                              onClick={() => void handleResolveAudit(r.id, 'reject')}
                              className="border border-[#C83E2B] bg-transparent px-2.5 py-1 text-[11px] font-bold text-[#9E2D1E] hover:bg-[#FDECE9] disabled:opacity-50 dark:border-[#FCA5A5] dark:text-[#FCA5A5]"
                            >
                              رفض (مسودة)
                            </button>
                          </div>
                        ) : r.adminStatus === 'approved_published' ? (
                          <span className="font-bold text-[#2D6A4F] dark:text-[#6EE7B7]">
                            معتمد ومنشور
                          </span>
                        ) : (
                          <span className="font-bold text-[#C83E2B] dark:text-[#FCA5A5]">
                            أُعيد للمسودة
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};
