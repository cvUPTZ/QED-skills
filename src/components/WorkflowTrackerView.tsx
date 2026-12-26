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
  ci_gate: 'فحص آلي',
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
      <div dir="rtl" className="mx-auto max-w-6xl px-4 py-8 text-xs text-[#5C655F] sm:px-6">
        جاري تشغيل الفحص الحي للنظام...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div dir="rtl" className="mx-auto max-w-6xl px-4 py-8 text-xs font-bold text-[#C8372D] sm:px-6">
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
      className="mx-auto max-w-6xl px-4 py-6 text-[#14201A] sm:px-6"
      style={{ fontFamily: "'IBM Plex Sans Arabic', 'Cairo', 'Tahoma', sans-serif" }}
    >
      {/* Top Editorial Header + Inline Telemetry (Zero KPI Cards) */}
      <header className="border-b border-[#DDD9D0] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[#14201A]">
              متابعة المسار والجودة
            </h1>
          </div>
          <button
            type="button"
            onClick={() => void fetchOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1F6F80] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#175866] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>إعادة الفحص الحي</span>
          </button>
        </div>

        {/* Single Inline Telemetry Strip */}
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#14201A]">
          <div>
            <span className="text-[#5C655F]">المنشور للتلاميذ: </span>
            <span className="font-mono font-extrabold tabular-nums text-[#228055]">
              {data.lifecycleCounts.published}/{data.datasetMeta.totalSteps}
            </span>
            <span className="mr-1 font-mono text-[11px] text-[#5C655F]">
              ({pubPct}%)
            </span>
          </div>
          <div>
            <span className="text-[#5C655F]">مسودات محجوبة: </span>
            <span className="font-mono font-bold tabular-nums">{data.lifecycleCounts.draft}</span>
          </div>
          <div>
            <span className="text-[#5C655F]">عوائق الميثاق: </span>
            <span
              className={`font-mono font-extrabold tabular-nums ${
                data.charterTotals.totalBlockers === 0
                  ? 'text-[#228055]'
                  : 'text-[#C8372D]'
              }`}
            >
              {data.charterTotals.totalBlockers}
            </span>
          </div>
          <div>
            <span className="text-[#5C655F]">الكتب المنشورة: </span>
            <span className="font-mono font-bold tabular-nums">{liveBooks}/5</span>
          </div>
          <div>
            <span className="text-[#5C655F]">الأساتذة النشطون: </span>
            <span className="font-mono font-bold tabular-nums">
              {data.accessSummary.activeGrants}/{data.accessSummary.totalGrants}
            </span>
            <span className="mr-1 text-[11px] text-[#5C655F]">
              ({data.accessSummary.totalHits} دخول)
            </span>
          </div>
        </div>

        {/* Minimal 4px Publication Progress Bar */}
        <div className="mt-3 h-1 w-full bg-[#DDD9D0]">
          <div
            className="h-full bg-[#228055]"
            style={{ width: `${pubPct}%` }}
          />
        </div>
      </header>

      {/* Clean Underline Navigation */}
      <nav className="flex items-center gap-6 overflow-x-auto whitespace-nowrap border-b border-[#DDD9D0] text-xs font-bold">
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
            className={`-mb-px shrink-0 border-b-[3px] py-2.5 transition-colors ${
              activeSubTab === id
                ? 'border-[#1F6F80] text-[#14201A]'
                : 'border-transparent text-[#5C655F] hover:text-[#14201A]'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* VIEW 1: Flat 20-Track Operational Ledger */}
      {activeSubTab === 'tracks' && (
        <div className="mt-3 overflow-x-auto border-y border-[#DDD9D0] bg-[#FFFFFF]">
          <table className="w-full min-w-[640px] border-collapse text-right text-xs">
            <thead>
              <tr className="border-b border-[#DDD9D0] bg-[#FAF9F6] text-[11px] text-[#5C655F]">
                <th className="px-3 py-2.5 font-bold">المسار</th>
                <th className="px-3 py-2.5 font-bold">المهارات</th>
                <th className="px-3 py-2.5 font-bold">المنشور / الإجمالي</th>
                <th className="px-3 py-2.5 font-bold">التحقق الرياضي</th>
                <th className="px-3 py-2.5 font-bold">الميثاق</th>
                <th className="px-3 py-2.5 font-bold">إجراءات مباشرة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDD9D0]">
              {data.tracks.map((tr) => {
                const sympyPct =
                  tr.totalSteps > 0 ? Math.round((tr.sympyVerifiedSteps / tr.totalSteps) * 100) : 0;
                return (
                  <tr key={tr.track} className="hover:bg-[#FAF9F6]">
                    <td className="px-3 py-2.5">
                      <bdi dir="ltr" className="font-mono font-extrabold text-[#1F6F80]">
                        {tr.track}
                      </bdi>
                      <span className="mr-2 text-[11px] text-[#5C655F]">
                        {tr.cycleAr}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums">
                      {tr.skillCount}
                      <span className="text-[10.5px] text-[#5C655F]">
                        {' '}({tr.examSkillCount} بنك)
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums">
                      <span
                        className={
                          tr.publishedSteps > 0
                            ? 'font-bold text-[#228055]'
                            : 'text-[#5C655F]'
                        }
                      >
                        {tr.publishedSteps}
                      </span>
                      <span className="text-[#5C655F]"> / {tr.totalSteps}</span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums">
                      {tr.totalSteps > 0 ? `${sympyPct}%` : '—'}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums">
                      {tr.publishedSteps === 0 ? (
                        <span className="text-[#5C655F]">بذور معرفية</span>
                      ) : tr.charterBlockers === 0 ? (
                        <span className="font-bold text-[#228055]">0 عوائق</span>
                      ) : (
                        <span className="font-extrabold text-[#C8372D]">
                          {tr.charterBlockers} عائق
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-3 text-[11.5px] font-bold">
                        {tr.publishedSteps > 0 && onOpenStudentDiagnostic ? (
                          <button
                            type="button"
                            onClick={() => onOpenStudentDiagnostic(tr.track)}
                            className="text-[#1F6F80] hover:text-[#175866] hover:underline"
                          >
                            تشخيص
                          </button>
                        ) : (
                          <span className="text-[#DDD9D0]">—</span>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigateTab('qa', { track: tr.track })}
                          className="text-[#5C655F] hover:text-[#14201A] hover:underline"
                        >
                          المراجعة
                        </button>
                        {tr.textbookTabId && (
                          <button
                            type="button"
                            onClick={() => onNavigateTab(tr.textbookTabId!)}
                            className="text-[#228055] hover:underline"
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
        <div className="mt-3 space-y-6">
          <div className="overflow-x-auto border-y border-[#DDD9D0] bg-[#FFFFFF]">
            <table className="w-full min-w-[600px] border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-[#DDD9D0] bg-[#FAF9F6] text-[11px] text-[#5C655F]">
                  <th className="px-3 py-2.5 font-bold">البوابة</th>
                  <th className="px-3 py-2.5 font-bold">الطبقة</th>
                  <th className="px-3 py-2.5 font-bold">الحالة</th>
                  <th className="px-3 py-2.5 font-bold">الزمن</th>
                  <th className="px-3 py-2.5 font-bold">التفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD9D0]">
                {data.gates.map((g) => (
                  <tr key={g.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-3 py-2.5 font-bold text-[#14201A]">{g.labelAr}</td>
                    <td className="px-3 py-2.5 text-[11px] text-[#5C655F]">
                      {LAYER_LABEL[g.realityLayer]}
                    </td>
                    <td className="px-3 py-2.5 text-[11px] font-bold">
                      {g.status === 'pass' ? (
                        <span className="text-[#228055]">سليم</span>
                      ) : g.status === 'fail' ? (
                        <span className="text-[#C8372D]">خلل</span>
                      ) : (
                        <span className="text-[#9A6310]">قيد الميدان</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-[#5C655F]">
                      <bdi dir="ltr">{g.durationMs !== null ? `${g.durationMs}ms` : 'آلي'}</bdi>
                    </td>
                    <td className="px-3 py-2.5 text-[11.5px] text-[#5C655F]">
                      <div className="text-[#14201A]">{g.detailAr}</div>
                      {g.command && (
                        <code className="font-mono text-[10.5px] text-[#1F6F80]">
                          <bdi dir="ltr">{g.command}</bdi>
                        </code>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-t border-[#DDD9D0] pt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold text-[#14201A]">
                طابور العوائق ({data.triageQueue.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('qa')}
                className="text-xs font-bold text-[#1F6F80] hover:text-[#175866] hover:underline"
              >
                فتح المراجعة والاعتماد ←
              </button>
            </div>
            {data.triageQueue.length === 0 ? (
              <p className="text-xs font-bold text-[#228055]">
                0 عوائق — جميع المسارات الـ 20 اجتازت بوابة ميثاق QED بنجاح.
              </p>
            ) : (
              <div className="divide-y divide-[#DDD9D0] border-y border-[#DDD9D0] bg-[#FFFFFF]">
                {data.triageQueue.slice(0, 30).map((item, i) => (
                  <div
                    key={`${item.recordId}-${i}`}
                    className="flex flex-wrap items-baseline justify-between gap-3 px-3 py-2 text-xs hover:bg-[#FAF9F6]"
                  >
                    <div className="min-w-0">
                      <bdi dir="ltr" className="font-mono text-[11px] font-bold text-[#C8372D]">
                        {item.code}
                      </bdi>
                      <span className="mx-2 font-mono text-[11px] text-[#1F6F80]">
                        <bdi dir="ltr">{item.track}</bdi> · <bdi dir="ltr">{item.recordId}</bdi>
                      </span>
                      <span className="text-[11.5px] text-[#5C655F]">
                        {item.message}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('qa', { track: item.track })}
                      className="shrink-0 text-[11px] font-bold text-[#1F6F80] hover:text-[#175866] hover:underline"
                    >
                      معالجة في المراجعة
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
        <div className="mt-3 space-y-8">
          <div>
            <h2 className="mb-2 text-xs font-extrabold text-[#5C655F]">
              الكتب الرقمية الرسمية
            </h2>
            <div className="overflow-x-auto border-y border-[#DDD9D0] bg-[#FFFFFF]">
              <table className="w-full min-w-[520px] border-collapse text-right text-xs">
                <thead>
                  <tr className="border-b border-[#DDD9D0] bg-[#FAF9F6] text-[11px] text-[#5C655F]">
                    <th className="px-3 py-2 font-bold">الكتاب</th>
                    <th className="px-3 py-2 font-bold">التغطية</th>
                    <th className="px-3 py-2 font-bold">الحالة</th>
                    <th className="px-3 py-2 font-bold">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDD9D0]">
                  {data.textbooks.map((tb) => (
                    <tr key={tb.id} className="hover:bg-[#FAF9F6]">
                      <td className="px-3 py-2.5 font-bold text-[#14201A]">{tb.labelAr}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-[#5C655F]">
                        {tb.chaptersPresent}/{tb.chaptersExpected} · {tb.pagesLabelAr}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] font-bold">
                        {tb.status === 'published_live' ? (
                          <span className="text-[#228055]">منشور</span>
                        ) : tb.status === 'partial' ? (
                          <span className="text-[#9A6310]">جزئي</span>
                        ) : (
                          <span className="text-[#5C655F]">مخطّط</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {tb.tabId ? (
                          <button
                            type="button"
                            onClick={() => onNavigateTab(tb.tabId!)}
                            className="text-xs font-bold text-[#1F6F80] hover:text-[#175866] hover:underline"
                          >
                            فتح الكتاب ←
                          </button>
                        ) : (
                          <span className="text-[#DDD9D0]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold text-[#5C655F]">
                الأساتذة المصرّح لهم ({data.grants.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('textbook-access')}
                className="text-xs font-bold text-[#1F6F80] hover:text-[#175866] hover:underline"
              >
                إدارة وتعديل الصلاحيات ←
              </button>
            </div>
            {data.grants.length === 0 ? (
              <p className="text-xs text-[#5C655F]">لا توجد صلاحيات مسجّلة حالياً.</p>
            ) : (
              <div className="overflow-x-auto border-y border-[#DDD9D0] bg-[#FFFFFF]">
                <table className="w-full min-w-[560px] border-collapse text-right text-xs">
                  <thead>
                    <tr className="border-b border-[#DDD9D0] bg-[#FAF9F6] text-[11px] text-[#5C655F]">
                      <th className="px-3 py-2 font-bold">الأستاذ</th>
                      <th className="px-3 py-2 font-bold">الرمز</th>
                      <th className="px-3 py-2 font-bold">الكتب</th>
                      <th className="px-3 py-2 font-bold">الدخول / الأجهزة</th>
                      <th className="px-3 py-2 font-bold">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DDD9D0]">
                    {data.grants.map((g) => (
                      <tr key={g.id} className="hover:bg-[#FAF9F6]">
                        <td className="px-3 py-2.5 font-bold text-[#14201A]">{g.teacherName}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-[#14201A]">
                          <bdi dir="ltr">{g.code}</bdi>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-[#5C655F]">
                          {g.scopes.map((s) => SCOPE_LABELS[s] || s).join(' · ')}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-[#5C655F]">
                          {g.accessCount} فتح · {g.boundDevicesCount}/{g.maxDevices ?? '∞'} جهاز
                        </td>
                        <td className="px-3 py-2.5 text-[11px] font-bold">
                          {!g.active ? (
                            <span className="text-[#C8372D]">موقوف</span>
                          ) : g.expired ? (
                            <span className="text-[#9A6310]">منتهي</span>
                          ) : (
                            <span className="text-[#228055]">نشط</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 4: Admin Inbox for Teacher Human Audit Reports */}
      {activeSubTab === 'teacher_audits' && (
        <div className="mt-3">
          {teacherAudits.length === 0 ? (
            <p className="py-6 text-xs text-[#5C655F]">
              لا توجد تقارير تحكيم مرسلة من الأساتذة بعد. عندما يراجع أستاذ تمريناً من فضائه، يظهر تقريره هنا للاعتماد النهائي أو الرفض.
            </p>
          ) : (
            <div className="overflow-x-auto border-y border-[#DDD9D0] bg-[#FFFFFF]">
              <table className="w-full min-w-[640px] border-collapse text-right text-xs">
                <thead>
                  <tr className="border-b border-[#DDD9D0] bg-[#FAF9F6] text-[11px] text-[#5C655F]">
                    <th className="px-3 py-2 font-bold">التمرين / الأستاذ</th>
                    <th className="px-3 py-2 font-bold">التقييم والفحص</th>
                    <th className="px-3 py-2 font-bold">التقرير والاقتراح</th>
                    <th className="px-3 py-2 font-bold">قرار المشرف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDD9D0]">
                  {teacherAudits.map((r) => {
                    const score =
                      (r.checklist.math_ok ? 1 : 0) +
                      (r.checklist.mapping_ok ? 1 : 0) +
                      (r.checklist.rubric_ok ? 1 : 0) +
                      (r.checklist.language_ok ? 1 : 0);
                    return (
                      <tr key={r.id} className="hover:bg-[#FAF9F6]">
                        <td className="px-3 py-2.5">
                          <div className="font-mono text-[11px] font-bold text-[#1F6F80]">
                            <bdi dir="ltr">{r.track}</bdi> · <bdi dir="ltr">{r.recordId}</bdi>
                          </div>
                          <div className="mt-0.5 text-[11px] font-bold text-[#14201A]">{r.teacherName}</div>
                        </td>
                        <td className="px-3 py-2.5 text-[11px]">
                          <div className="font-bold">
                            {r.verdict === 'approve_for_admin' ? (
                              <span className="text-[#228055]">توصية بالنشر</span>
                            ) : (
                              <span className="text-[#C8372D]">إبلاغ عن خلل</span>
                            )}
                          </div>
                          <div className="font-mono text-[10.5px] text-[#5C655F]">
                            قائمة الفحص: {score}/4
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[11.5px] text-[#5C655F]">
                          {r.customCriterion?.label && (
                            <div
                              className={`font-bold ${
                                r.customCriterion.passed
                                  ? 'text-[#228055]'
                                  : 'text-[#C8372D]'
                              }`}
                            >
                              معيار الأستاذ: {r.customCriterion.label} ({r.customCriterion.passed ? 'مطابق' : 'غير مطابق'})
                            </div>
                          )}
                          {r.issueTags.length > 0 && (
                            <div className="font-bold text-[#C8372D]">
                              {r.issueTags.join(' · ')}
                            </div>
                          )}
                          {r.notes && <div className="text-[#14201A]">{r.notes}</div>}
                          {r.suggestedStatementAr && (
                            <div className="mt-0.5 text-[11px] text-[#1F6F80]">
                              صياغة مقترحة: {r.suggestedStatementAr}
                            </div>
                          )}
                          {r.suggestedAnswerAr && (
                            <div className="mt-0.5 text-[11px] text-[#228055]">
                              إجابة مقترحة: {r.suggestedAnswerAr}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {r.adminStatus === 'pending_admin' ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={resolvingAuditId === r.id}
                                onClick={() => void handleResolveAudit(r.id, 'approve_publish')}
                                className="rounded bg-[#228055] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#1B6744] disabled:opacity-50"
                              >
                                اعتماد ونشر
                              </button>
                              <button
                                type="button"
                                disabled={resolvingAuditId === r.id}
                                onClick={() => void handleResolveAudit(r.id, 'reject')}
                                className="rounded border border-[#C8372D] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-bold text-[#C8372D] hover:bg-[#FDF2F1] disabled:opacity-50"
                              >
                                رفض
                              </button>
                            </div>
                          ) : r.adminStatus === 'approved_published' ? (
                            <span className="font-bold text-[#228055]">
                              معتمد ومنشور
                            </span>
                          ) : (
                            <span className="font-bold text-[#C8372D]">
                              أُعيد للمسودة
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
