import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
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
  readinessStatus: 'ready' | 'needs_charter_fix' | 'in_qa' | 'seed_only';
}

interface WorkflowTextbookRow {
  id: string;
  labelAr: string;
  track: string;
  routeHash: string | null;
  status: 'published_live' | 'partial' | 'planned';
  chaptersExpected: number;
  chaptersPresent: number;
  pagesLabelAr: string;
}

interface WorkflowGateCheck {
  id: string;
  labelAr: string;
  realityLayer: 'code' | 'runtime' | 'ci_gate' | 'empirical';
  status: 'active' | 'warning' | 'pending_empirical';
  detailAr: string;
  command?: string;
}

interface TriageItem {
  ruleNumber: number;
  severity: 'BLOCKER' | 'WARNING';
  track: string;
  recordType: 'skill' | 'step';
  recordId: string;
  skillId?: string;
  code: string;
  message: string;
  evidence?: string;
}

interface WorkflowOverview {
  generatedAt: string;
  datasetMeta: {
    schemaVersion: string;
    kbVersion: string;
    examsVersion: string;
    totalTracks: number;
    totalSkills: number;
    totalSteps: number;
    totalBacktrackRoutes: number;
    totalMisconceptions: number;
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
  gates: WorkflowGateCheck[];
  triageQueue: TriageItem[];
}

interface WorkflowTrackerViewProps {
  educatorToken: string;
  qaRevision: number;
  onNavigateTab: (tab: StudioTab) => void;
  onOpenStudentDiagnostic?: (track?: string) => void;
}

const LIFECYCLE_STAGES: Array<{ key: LifecycleStage; labelAr: string; tone: string }> = [
  { key: 'draft', labelAr: 'مسودة (Draft)', tone: 'border-[#B8B4A8] bg-[#F4F2EC] text-[#4C4B47] dark:border-[#334155] dark:bg-[#1A2030] dark:text-[#9BA5BE]' },
  { key: 'mathematically_checked', labelAr: 'مدقّق رياضياً', tone: 'border-[#25788C] bg-[#E5F3F6] text-[#1B5E6F] dark:border-[#62C3D8] dark:bg-[#132933] dark:text-[#62C3D8]' },
  { key: 'mapping_reviewed', labelAr: 'مراجعة الربط', tone: 'border-[#25788C] bg-[#E5F3F6] text-[#1B5E6F] dark:border-[#62C3D8] dark:bg-[#132933] dark:text-[#62C3D8]' },
  { key: 'teacher_reviewed', labelAr: 'مراجعة الأستاذ', tone: 'border-[#B87314] bg-[#FDF5E6] text-[#8A540E] dark:border-[#FCD34D] dark:bg-[#2B2210] dark:text-[#FCD34D]' },
  { key: 'approved', labelAr: 'معتمد', tone: 'border-[#2D6A4F] bg-[#E4F3EA] text-[#1B4332] dark:border-[#6EE7B7] dark:bg-[#122920] dark:text-[#6EE7B7]' },
  { key: 'published', labelAr: 'منشور للتلميذ', tone: 'border-[#2D6A4F] bg-[#D7EED8] text-[#1B4332] dark:border-[#6EE7B7] dark:bg-[#143528] dark:text-[#6EE7B7]' },
  { key: 'rejected', labelAr: 'مرفوض', tone: 'border-[#C83E2B] bg-[#FDECE9] text-[#9E2D1E] dark:border-[#FCA5A5] dark:bg-[#2E1515] dark:text-[#FCA5A5]' },
  { key: 'retired', labelAr: 'مؤرشف', tone: 'border-[#B8B4A8] bg-[#EFECE4] text-[#5C5A54] dark:border-[#334155] dark:bg-[#191D26] dark:text-[#868B96]' },
];

const REALITY_LAYER_LABELS: Record<WorkflowGateCheck['realityLayer'], string> = {
  code: 'كود موجود',
  runtime: 'مفعّل أثناء التشغيل',
  ci_gate: 'بوابة CI حتمية',
  empirical: 'تحقق ميداني إمبيريقي',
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
  const [cycleFilter, setCycleFilter] = useState<'ALL' | 'Primary' | 'Middle' | 'High'>('ALL');
  const [triageTrackFilter, setTriageTrackFilter] = useState<string>('ALL');

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/educator/workflow-overview', {
        headers: { Authorization: `Bearer ${educatorToken}` },
      });
      const json = (await res.json().catch(() => ({}))) as WorkflowOverview & { error?: string };
      if (!res.ok) {
        setError(json.error || 'تعذّر تحميل لوحة المتابعة.');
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
  }, [fetchOverview, qaRevision]);

  const filteredTracks = useMemo(() => {
    if (!data) return [];
    if (cycleFilter === 'ALL') return data.tracks;
    return data.tracks.filter((t) => t.cycle === cycleFilter);
  }, [data, cycleFilter]);

  const triageTracks = useMemo(() => {
    if (!data) return [];
    return Array.from(new Set(data.triageQueue.map((item) => item.track)));
  }, [data]);

  const filteredTriage = useMemo(() => {
    if (!data) return [];
    if (triageTrackFilter === 'ALL') return data.triageQueue;
    return data.triageQueue.filter((item) => item.track === triageTrackFilter);
  }, [data, triageTrackFilter]);

  if (loading && !data) {
    return (
      <div dir="rtl" className="mx-auto max-w-6xl px-6 py-10 text-sm text-[#5C5A54] dark:text-[#9BA5BE]">
        جاري تحميل بيانات المسار وبوابات الجودة الحية...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div dir="rtl" className="mx-auto max-w-6xl px-6 py-10">
        <div className="border border-[#C83E2B] bg-[#FDECE9] p-4 text-sm text-[#9E2D1E] dark:border-[#FCA5A5] dark:bg-[#2E1515] dark:text-[#FCA5A5]">
          {error || 'لا توجد بيانات متاحة.'}
        </div>
      </div>
    );
  }

  const publishedTextbooksCount = data.textbooks.filter((t) => t.status === 'published_live').length;

  return (
    <div
      dir="rtl"
      className="mx-auto max-w-6xl space-y-6 px-5 py-6 text-[#1B1B1A] dark:text-[#F1EFEA]"
      style={{ fontFamily: "'IBM Plex Sans Arabic', 'Cairo', 'Tahoma', sans-serif" }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D4D1C7] pb-4 dark:border-[#232732]">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#25788C] dark:text-[#62C3D8]" />
            <h1 className="text-xl font-extrabold tracking-tight">
              لوحة متابعة المسار والعمليات — QED (1AP–3AS)
            </h1>
          </div>
          <p className="mt-1 text-xs text-[#5C5A54] dark:text-[#9BA5BE]">
            قراءة حية من المصدر المعتمد ({data.datasetMeta.kbVersion} · {data.datasetMeta.examsVersion}) — آخر تحديث:{' '}
            <span className="font-mono" dir="ltr">
              {new Date(data.generatedAt).toLocaleTimeString('ar-DZ')}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('qa')}
            className="border border-[#25788C] bg-[#25788C] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1E6375] dark:border-[#62C3D8] dark:bg-[#62C3D8] dark:text-[#0E1117]"
          >
            فتح المراجعة والاعتماد (QA)
          </button>
          <button
            type="button"
            onClick={() => void fetchOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 border border-[#B8B4A8] bg-white px-3 py-1.5 text-xs font-bold text-[#1B1B1A] hover:bg-[#F1EEE6] disabled:opacity-50 dark:border-[#334155] dark:bg-[#151A2C] dark:text-[#F1EFEA]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث حي</span>
          </button>
        </div>
      </div>

      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="border border-[#D4D1C7] bg-white p-3.5 dark:border-[#232732] dark:bg-[#14171F]">
          <div className="text-[11px] font-bold text-[#5C5A54] dark:text-[#9BA5BE]">المسارات والمهارات</div>
          <div className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
            {data.datasetMeta.totalTracks}
          </div>
          <div className="mt-0.5 text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
            {data.datasetMeta.totalSkills} مهارة · {data.datasetMeta.totalBacktrackRoutes} رابط قبلي
          </div>
        </div>

        <div className="border border-[#D4D1C7] bg-white p-3.5 dark:border-[#232732] dark:bg-[#14171F]">
          <div className="text-[11px] font-bold text-[#5C5A54] dark:text-[#9BA5BE]">الخطوات المنشورة</div>
          <div className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-[#2D6A4F] dark:text-[#6EE7B7]">
            {data.lifecycleCounts.published}
            <span className="text-xs font-semibold text-[#5C5A54] dark:text-[#9BA5BE]">
              {' '}/ {data.datasetMeta.totalSteps}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
            مسودات محجوبة: {data.lifecycleCounts.draft}
          </div>
        </div>

        <div className="border border-[#D4D1C7] bg-white p-3.5 dark:border-[#232732] dark:bg-[#14171F]">
          <div className="text-[11px] font-bold text-[#5C5A54] dark:text-[#9BA5BE]">عوائق الميثاق (Charter)</div>
          <div
            className={`mt-1 font-mono text-2xl font-extrabold tabular-nums ${
              data.charterTotals.totalBlockers === 0
                ? 'text-[#2D6A4F] dark:text-[#6EE7B7]'
                : 'text-[#C83E2B] dark:text-[#FCA5A5]'
            }`}
          >
            {data.charterTotals.totalBlockers}
          </div>
          <div className="mt-0.5 text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
            مسارات نظيفة تماماً: {data.charterTotals.cleanTracksCount} / {data.datasetMeta.totalTracks}
          </div>
        </div>

        <div className="border border-[#D4D1C7] bg-white p-3.5 dark:border-[#232732] dark:bg-[#14171F]">
          <div className="text-[11px] font-bold text-[#5C5A54] dark:text-[#9BA5BE]">الكتب الرقمية المنشورة</div>
          <div className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-[#25788C] dark:text-[#62C3D8]">
            {publishedTextbooksCount}
            <span className="text-xs font-semibold text-[#5C5A54] dark:text-[#9BA5BE]">
              {' '}/ {data.textbooks.length}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
            4AM (170ص) · 1AS (279ص) · 2AS (387ص)
          </div>
        </div>

        <div className="border border-[#D4D1C7] bg-white p-3.5 dark:border-[#232732] dark:bg-[#14171F]">
          <div className="text-[11px] font-bold text-[#5C5A54] dark:text-[#9BA5BE]">صلاحيات الأساتذة</div>
          <div className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
            {data.accessSummary.activeGrants}
            <span className="text-xs font-semibold text-[#5C5A54] dark:text-[#9BA5BE]">
              {' '}نشط
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
            {data.accessSummary.totalHits} فتح · {data.accessSummary.boundDevices} جهاز · {data.accessSummary.storageMode}
          </div>
        </div>
      </div>

      {/* Section 1: Publication Lifecycle Pipeline */}
      <section className="border border-[#D4D1C7] bg-white p-4 dark:border-[#232732] dark:bg-[#14171F]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold">دورة حياة الاعتماد والنشر (Publication Lifecycle)</h2>
          <span className="font-mono text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]" dir="ltr">
            draft → mathematically_checked → mapping_reviewed → teacher_reviewed → approved → published
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {LIFECYCLE_STAGES.map((st) => (
            <div key={st.key} className={`border p-2.5 text-center ${st.tone}`}>
              <div className="font-mono text-lg font-extrabold tabular-nums">
                {data.lifecycleCounts[st.key]}
              </div>
              <div className="mt-0.5 text-[11px] font-bold leading-tight">{st.labelAr}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: 20-Track Diagnostic & Charter Matrix */}
      <section className="border border-[#D4D1C7] bg-white dark:border-[#232732] dark:bg-[#14171F]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D4D1C7] px-4 py-3 dark:border-[#232732]">
          <div>
            <h2 className="text-sm font-extrabold">مصفوفة الجاهزية عبر جميع المسارات (1AP–3AS)</h2>
            <p className="text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
              تغطية المهارات، التحقق بـ SymPy، وعوائق الميثاق البيداغوجي لكل مستوى وشعبة
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                ['ALL', 'الكل (20)'],
                ['Primary', 'الابتدائي'],
                ['Middle', 'المتوسط'],
                ['High', 'الثانوي'],
              ] as const
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => setCycleFilter(code)}
                className={`border px-2.5 py-1 text-xs font-bold transition-colors ${
                  cycleFilter === code
                    ? 'border-[#25788C] bg-[#25788C] text-white dark:border-[#62C3D8] dark:bg-[#62C3D8] dark:text-[#0E1117]'
                    : 'border-[#D4D1C7] bg-[#FAF9F5] text-[#4C4B47] hover:bg-[#EFECE4] dark:border-[#232732] dark:bg-[#10131A] dark:text-[#9BA5BE]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-right text-xs">
            <thead>
              <tr className="border-b border-[#D4D1C7] bg-[#FAF9F5] text-[11px] text-[#5C5A54] dark:border-[#232732] dark:bg-[#10131A] dark:text-[#9BA5BE]">
                <th className="px-3.5 py-2.5 font-bold">المسار</th>
                <th className="px-3 py-2.5 font-bold">الطور</th>
                <th className="px-3 py-2.5 font-bold">المهارات (بنك / معرفي)</th>
                <th className="px-3 py-2.5 font-bold">الخطوات المنشورة</th>
                <th className="px-3 py-2.5 font-bold">تحقق SymPy</th>
                <th className="px-3 py-2.5 font-bold">عوائق الميثاق</th>
                <th className="px-3 py-2.5 font-bold">الحالة</th>
                <th className="px-3 py-2.5 font-bold">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E5DC] dark:divide-[#1F2430]">
              {filteredTracks.map((tr) => {
                const sympyPct =
                  tr.totalSteps > 0 ? Math.round((tr.sympyVerifiedSteps / tr.totalSteps) * 100) : 0;
                const badge =
                  tr.readinessStatus === 'ready'
                    ? {
                        label: 'جاهز (0 عوائق)',
                        cls: 'border-[#2D6A4F] bg-[#D7EED8] text-[#1B4332] dark:border-[#6EE7B7] dark:bg-[#143528] dark:text-[#6EE7B7]',
                      }
                    : tr.readinessStatus === 'needs_charter_fix'
                      ? {
                          label: `يحتاج معالجة (${tr.charterBlockers})`,
                          cls: 'border-[#C83E2B] bg-[#FDECE9] text-[#9E2D1E] dark:border-[#FCA5A5] dark:bg-[#2E1515] dark:text-[#FCA5A5]',
                        }
                      : tr.readinessStatus === 'in_qa'
                        ? {
                            label: 'في المراجعة',
                            cls: 'border-[#B87314] bg-[#FDF5E6] text-[#8A540E] dark:border-[#FCD34D] dark:bg-[#2B2210] dark:text-[#FCD34D]',
                          }
                        : {
                            label: 'بذور معرفية فقط',
                            cls: 'border-[#B8B4A8] bg-[#F4F2EC] text-[#5C5A54] dark:border-[#334155] dark:bg-[#1A2030] dark:text-[#9BA5BE]',
                          };

                return (
                  <tr
                    key={tr.track}
                    className="hover:bg-[#FAF9F5] dark:hover:bg-[#191D27]"
                  >
                    <td className="px-3.5 py-2.5">
                      <div className="font-mono font-extrabold text-[#25788C] dark:text-[#62C3D8]" dir="ltr">
                        {tr.track}
                      </div>
                      <div className="text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
                        {tr.fullLabelAr}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[11.5px]">{tr.cycleAr}</td>
                    <td className="px-3 py-2.5 font-mono tabular-nums">
                      <span className="font-bold">{tr.skillCount}</span>
                      <span className="text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
                        {' '}({tr.examSkillCount} / {tr.kbOnlySkillCount})
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums">
                      <span className="font-bold text-[#2D6A4F] dark:text-[#6EE7B7]">
                        {tr.publishedSteps}
                      </span>
                      <span className="text-[#5C5A54] dark:text-[#9BA5BE]"> / {tr.totalSteps}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 bg-[#E5E2D9] dark:bg-[#232732]">
                          <div
                            className="h-full bg-[#25788C] dark:bg-[#62C3D8]"
                            style={{ width: `${sympyPct}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] tabular-nums">{sympyPct}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums">
                      <span
                        className={
                          tr.charterBlockers > 0
                            ? 'font-extrabold text-[#C83E2B] dark:text-[#FCA5A5]'
                            : 'font-bold text-[#2D6A4F] dark:text-[#6EE7B7]'
                        }
                      >
                        {tr.charterBlockers}
                      </span>
                      {tr.charterWarnings > 0 && (
                        <span className="mr-1 text-[10.5px] text-[#8A540E] dark:text-[#FCD34D]">
                          ({tr.charterWarnings} تنبيه)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-block border px-2 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        {onOpenStudentDiagnostic && tr.publishedSteps > 0 && (
                          <button
                            type="button"
                            onClick={() => onOpenStudentDiagnostic(tr.track)}
                            className="border border-[#D4D1C7] bg-[#FAF9F5] px-2 py-0.5 text-[11px] font-bold hover:border-[#25788C] hover:text-[#25788C] dark:border-[#334155] dark:bg-[#10131A] dark:hover:border-[#62C3D8] dark:hover:text-[#62C3D8]"
                          >
                            معاينة التشخيص
                          </button>
                        )}
                        {tr.charterBlockers > 0 && (
                          <button
                            type="button"
                            onClick={() => setTriageTrackFilter(tr.track)}
                            className="border border-[#C83E2B] bg-[#FDECE9] px-2 py-0.5 text-[11px] font-bold text-[#9E2D1E] hover:bg-[#C83E2B] hover:text-white dark:border-[#FCA5A5] dark:bg-[#2E1515] dark:text-[#FCA5A5]"
                          >
                            العوائق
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
      </section>

      {/* Section 3: Digital Textbooks & Reality-Layer Gates (2-column grid) */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Digital Textbooks */}
        <section className="border border-[#D4D1C7] bg-white p-4 dark:border-[#232732] dark:bg-[#14171F]">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#25788C] dark:text-[#62C3D8]" />
              <h2 className="text-sm font-extrabold">مسار الكتب المدرسية الرقمية (ONPS)</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('textbook-access')}
              className="inline-flex items-center gap-1 border border-[#D4D1C7] bg-[#FAF9F5] px-2 py-1 text-[11px] font-bold hover:border-[#25788C] dark:border-[#334155] dark:bg-[#10131A]"
            >
              <KeyRound className="h-3 w-3" />
              <span>إدارة الصلاحيات</span>
            </button>
          </div>
          <div className="divide-y divide-[#E8E5DC] dark:divide-[#1F2430]">
            {data.textbooks.map((tb) => {
              const pct =
                tb.chaptersExpected > 0
                  ? Math.min(100, Math.round((tb.chaptersPresent / tb.chaptersExpected) * 100))
                  : 0;
              const targetTab: StudioTab | null =
                tb.id === '4am'
                  ? 'textbook-4am'
                  : tb.id === '1as'
                    ? 'textbook-1as'
                    : tb.id === '2as'
                      ? 'textbook-2as'
                      : null;

              return (
                <div key={tb.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-bold">{tb.labelAr}</span>
                      <span
                        className={`shrink-0 border px-1.5 py-0.5 text-[10px] font-bold ${
                          tb.status === 'published_live'
                            ? 'border-[#2D6A4F] bg-[#D7EED8] text-[#1B4332] dark:border-[#6EE7B7] dark:bg-[#143528] dark:text-[#6EE7B7]'
                            : tb.status === 'partial'
                              ? 'border-[#B87314] bg-[#FDF5E6] text-[#8A540E] dark:border-[#FCD34D] dark:bg-[#2B2210] dark:text-[#FCD34D]'
                              : 'border-[#B8B4A8] bg-[#F4F2EC] text-[#5C5A54] dark:border-[#334155] dark:bg-[#1A2030] dark:text-[#9BA5BE]'
                        }`}
                      >
                        {tb.status === 'published_live'
                          ? 'منشور بالكامل'
                          : tb.status === 'partial'
                            ? 'جزئي'
                            : 'مخطّط'}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
                      <span>{tb.pagesLabelAr}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        {tb.chaptersPresent}/{tb.chaptersExpected} ({pct}%)
                      </span>
                    </div>
                  </div>
                  {targetTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab(targetTab)}
                      className="inline-flex shrink-0 items-center gap-1 border border-[#25788C] bg-[#E5F3F6] px-2.5 py-1 text-[11px] font-bold text-[#1B5E6F] hover:bg-[#25788C] hover:text-white dark:border-[#62C3D8] dark:bg-[#132933] dark:text-[#62C3D8]"
                    >
                      <span>فتح</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Reality-Layer & CI Gates */}
        <section className="border border-[#D4D1C7] bg-white p-4 dark:border-[#232732] dark:bg-[#14171F]">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#2D6A4F] dark:text-[#6EE7B7]" />
            <h2 className="text-sm font-extrabold">بوابات الجودة وطبقات الواقع (Reality Layers)</h2>
          </div>
          <div className="divide-y divide-[#E8E5DC] dark:divide-[#1F2430]">
            {data.gates.map((g) => (
              <div key={g.id} className="py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {g.status === 'active' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2D6A4F] dark:text-[#6EE7B7]" />
                    ) : g.status === 'warning' ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#C83E2B] dark:text-[#FCA5A5]" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 shrink-0 text-[#B87314] dark:text-[#FCD34D]" />
                    )}
                    <span className="text-xs font-bold">{g.labelAr}</span>
                  </div>
                  <span className="shrink-0 border border-[#D4D1C7] bg-[#FAF9F5] px-1.5 py-0.5 text-[10px] font-bold text-[#5C5A54] dark:border-[#334155] dark:bg-[#10131A] dark:text-[#9BA5BE]">
                    {REALITY_LAYER_LABELS[g.realityLayer]}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#5C5A54] dark:text-[#9BA5BE]">
                  {g.detailAr}
                </p>
                {g.command && (
                  <code
                    dir="ltr"
                    className="mt-1 inline-block border border-[#E5E2D9] bg-[#FAF9F5] px-1.5 py-0.5 font-mono text-[10.5px] text-[#25788C] dark:border-[#232732] dark:bg-[#10131A] dark:text-[#62C3D8]"
                  >
                    {g.command}
                  </code>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Section 4: Live Triage / Quarantine Queue */}
      <section className="border border-[#D4D1C7] bg-white dark:border-[#232732] dark:bg-[#14171F]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D4D1C7] px-4 py-3 dark:border-[#232732]">
          <div>
            <h2 className="text-sm font-extrabold">
              طابور الفرز والمعالجة (Triage Queue — {filteredTriage.length} عائق)
            </h2>
            <p className="text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
              العناصر التي رصدتها بوابة ميثاق QED وتحتاج إصلاحاً في المصدر قبل الاعتماد الكامل
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label className="font-bold text-[#5C5A54] dark:text-[#9BA5BE]">تصفية بالمسار:</label>
            <select
              value={triageTrackFilter}
              onChange={(e) => setTriageTrackFilter(e.target.value)}
              className="border border-[#B8B4A8] bg-[#FAF9F5] px-2.5 py-1 text-xs font-bold dark:border-[#334155] dark:bg-[#10131A]"
            >
              <option value="ALL">كل المسارات ({data.triageQueue.length})</option>
              {triageTracks.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredTriage.length === 0 ? (
          <div className="p-6 text-center text-xs font-bold text-[#2D6A4F] dark:text-[#6EE7B7]">
            لا توجد أي عوائق في هذا النطاق — جميع البنود مطابقة لميثاق QED.
          </div>
        ) : (
          <div className="max-h-80 divide-y divide-[#E8E5DC] overflow-y-auto dark:divide-[#1F2430]">
            {filteredTriage.slice(0, 50).map((item, idx) => (
              <div key={`${item.recordId}-${item.code}-${idx}`} className="px-4 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="border border-[#C83E2B] bg-[#FDECE9] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[#9E2D1E] dark:border-[#FCA5A5] dark:bg-[#2E1515] dark:text-[#FCA5A5]">
                    {item.code}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#25788C] dark:text-[#62C3D8]" dir="ltr">
                    {item.track} · {item.recordId}
                  </span>
                  <span className="text-[10.5px] text-[#5C5A54] dark:text-[#9BA5BE]">
                    (القاعدة {item.ruleNumber})
                  </span>
                </div>
                <div className="mt-1 text-[11.5px] text-[#3A3833] dark:text-[#D5D3CC]">
                  {item.message}
                </div>
                {item.evidence && (
                  <div className="mt-0.5 truncate text-[11px] text-[#75726A] dark:text-[#868B96]">
                    {item.evidence}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
