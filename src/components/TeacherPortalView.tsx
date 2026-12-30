import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { QEDMonogramV2 } from './QEDBrandMark';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  FileText,
  LogOut,
  RefreshCw,
  Search,
  Send,
} from 'lucide-react';
import { ExamStatementLines, MathText } from './MathText';
import { detectGeoContext, GeoGraphFigure, hasRenderableGeoVisual } from './GeoGraphFigure';

type TextbookScope = 'textbook_4am' | 'textbook_1as' | 'textbook_2as';
type TeacherAccessScope = TextbookScope | 'diagnostic' | 'qa_review';

interface TeacherAccessStatus {
  authorized: boolean;
  role: 'admin' | 'teacher' | 'none';
  grantId?: string;
  teacherName?: string;
  allowedChapters: number[] | null;
  bookChapters?: Partial<Record<TextbookScope, number[] | null>>;
  allowedTracks?: string[] | null;
  scopes: TeacherAccessScope[];
  expiresAt?: string | null;
}

interface AuditPreflightIssue {
  code: string;
  severity: 'blocker' | 'warning';
  messageAr: string;
}

interface RelatedSkillInfo {
  skillId: string;
  skillNameAr: string;
  domainAr: string;
  role: 'primary' | 'prerequisite';
}

interface TeacherQAItem {
  recordType: 'step' | 'skill';
  recordId: string;
  exerciseId: string | null;
  skillId: string;
  skillNameAr?: string;
  domainAr?: string;
  relatedSkills?: RelatedSkillInfo[];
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
  preflight: {
    ok: boolean;
    blockers: AuditPreflightIssue[];
    warnings: AuditPreflightIssue[];
  };
}

interface TeacherAuditReportRecord {
  id: string;
  recordId: string;
  skillId: string;
  track: string;
  verdict: 'approve_for_admin' | 'needs_revision' | 'flag_error';
  customCriterion?: { label: string; passed: boolean } | null;
  issueTags: string[];
  notes: string;
  createdAt: string;
  adminStatus: 'pending_admin' | 'approved_published' | 'rejected' | 'dismissed';
  adminNote: string;
}

interface TeacherPortalViewProps {
  darkMode: boolean;
  onToggleDark: () => void;
  onBackLanding: () => void;
  onOpenTextbook4AM: () => void;
  onOpenTextbook1AS: () => void;
  onOpenTextbook2AS: () => void;
  onOpenDiagnostic: (track?: string) => void;
  onLoggedOut?: () => void;
}

const ISSUE_TAGS = [
  'خطأ رياضي أو حسابي',
  'تسريب الجواب في السؤال أو الرسم',
  'رسم هندسي ناقص أو غير مطابق',
  'صياغة غامضة أو خطأ لغوي',
  'عدم مطابقة المهارة أو المستوى',
  'المسبار الفارق أو التلميحات غير كافية',
] as const;

const DIAGNOSTIC_TRACKS = [
  { id: '4AM', label: 'السنة الرابعة متوسط (BEM)' },
  { id: '1AS-ST', label: 'الأولى ثانوي (ج.م ع.ت)' },
  { id: '2AS-SCI', label: 'الثانية ثانوي (ع.ت / ر / ت.ر)' },
  { id: '3AS-SE', label: 'الثالثة ثانوي (علوم تجريبية)' },
  { id: '3AS-M', label: 'الثالثة ثانوي (رياضيات)' },
  { id: '3AM', label: 'السنة الثالثة متوسط' },
  { id: '2AM', label: 'السنة الثانية متوسط' },
  { id: '1AM', label: 'السنة الأولى متوسط' },
];

export const TeacherPortalView: React.FC<TeacherPortalViewProps> = ({
  darkMode,
  onToggleDark,
  onBackLanding,
  onOpenTextbook4AM,
  onOpenTextbook1AS,
  onOpenTextbook2AS,
  onOpenDiagnostic,
  onLoggedOut,
}) => {
  const [status, setStatus] = useState<TeacherAccessStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [codeInput, setCodeInput] = useState('');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'workspace' | 'audit' | 'reports'>('workspace');

  // Human Audit Workbench state
  const [trackFilter, setTrackFilter] = useState<string>('ALL');
  const [gateFilter, setGateFilter] = useState<string>('draft');
  const [searchQ, setSearchQ] = useState<string>('');
  const [items, setItems] = useState<TeacherQAItem[]>([]);
  const [tracksList, setTracksList] = useState<Array<{ track: string; cycleAr: string }>>([]);
  const [reportCounts, setReportCounts] = useState<Record<string, number>>({});
  const [loadingItems, setLoadingItems] = useState(false);
  const [selectedId, setSelectedId] = useState<string>('');

  // Audit Form state
  const [checkMath, setCheckMath] = useState(false);
  const [checkMapping, setCheckMapping] = useState(false);
  const [checkLanguage, setCheckLanguage] = useState(false);
  const [checkRubric, setCheckRubric] = useState(false);
  const [hasCustomCriterion, setHasCustomCriterion] = useState(false);
  const [customCriterionLabel, setCustomCriterionLabel] = useState('');
  const [customCriterionPassed, setCustomCriterionPassed] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [suggestedStatement, setSuggestedStatement] = useState('');
  const [suggestedAnswer, setSuggestedAnswer] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // My reports state
  const [myReports, setMyReports] = useState<TeacherAuditReportRecord[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);

  const loadAccessStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const hashRaw = window.location.hash || '';
      const qIdx = hashRaw.indexOf('?');
      const keyParam = qIdx >= 0 ? new URLSearchParams(hashRaw.slice(qIdx + 1)).get('key') : null;
      if (keyParam) {
        const unlockRes = await fetch('/api/textbook-4am/unlock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ key: keyParam }),
        });
        if (unlockRes.ok) {
          window.history.replaceState(null, '', '#teacher');
        }
      }
      const res = await fetch('/api/textbook-4am/access-status', { credentials: 'same-origin' });
      const data = (await res.json().catch(() => ({}))) as TeacherAccessStatus;
      setStatus(data);
    } catch {
      setStatus(null);
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const handleCodeUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = codeInput.trim();
    if (!clean) {
      setUnlockError('يُرجى إدخال رمز الأستاذ.');
      return;
    }
    setUnlockBusy(true);
    setUnlockError(null);
    try {
      const res = await fetch('/api/textbook-4am/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ code: clean }),
      });
      const data = (await res.json().catch(() => ({}))) as { authorized?: boolean; error?: string };
      if (!res.ok || !data.authorized) {
        setUnlockError(data.error || 'رمز الأستاذ غير صالح أو منتهي الصلاحية.');
        return;
      }
      setCodeInput('');
      await loadAccessStatus();
    } catch {
      setUnlockError('تعذّر الاتصال بالخادم.');
    } finally {
      setUnlockBusy(false);
    }
  };

  useEffect(() => {
    void loadAccessStatus();
  }, [loadAccessStatus]);

  const canAudit = Boolean(
    status?.authorized &&
      (status.role === 'admin' || status.scopes.includes('qa_review'))
  );

  const effectiveAllowedTracks = useMemo<string[] | null>(() => {
    if (!status?.authorized || status.role === 'admin') return null;
    if (Array.isArray(status.allowedTracks)) return status.allowedTracks;
    const bookTracks: string[] = [];
    if (status.scopes.includes('textbook_4am')) bookTracks.push('4AM');
    if (status.scopes.includes('textbook_1as')) bookTracks.push('1AS-ST');
    if (status.scopes.includes('textbook_2as')) bookTracks.push('2AS-SCI');
    return bookTracks.length > 0 ? bookTracks : null;
  }, [status]);

  const authorizedTracks = useMemo(() => {
    if (!status?.authorized) return [];
    if (!effectiveAllowedTracks) {
      return DIAGNOSTIC_TRACKS;
    }
    const allowedSet = new Set(effectiveAllowedTracks);
    return DIAGNOSTIC_TRACKS.filter((tr) => allowedSet.has(tr.id));
  }, [status, effectiveAllowedTracks]);

  useEffect(() => {
    if (
      status?.authorized &&
      status.role === 'teacher' &&
      effectiveAllowedTracks &&
      effectiveAllowedTracks.length === 1 &&
      trackFilter !== effectiveAllowedTracks[0]
    ) {
      setTrackFilter(effectiveAllowedTracks[0]);
    }
  }, [status, effectiveAllowedTracks, trackFilter]);

  const loadAuditItems = useCallback(async () => {
    if (!canAudit) return;
    setLoadingItems(true);
    try {
      const params = new URLSearchParams();
      if (trackFilter !== 'ALL') params.set('track', trackFilter);
      if (gateFilter !== 'all') params.set('qaGate', gateFilter);
      if (searchQ.trim()) params.set('q', searchQ.trim());
      params.set('limit', '60');
      const res = await fetch(`/api/teacher/qa/items?${params.toString()}`, {
        credentials: 'same-origin',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        items?: TeacherQAItem[];
        tracks?: Array<{ track: string; cycleAr: string }>;
        reportCountsByRecord?: Record<string, number>;
      };
      const list = Array.isArray(data.items) ? data.items : [];
      setItems(list);
      if (Array.isArray(data.tracks)) setTracksList(data.tracks);
      if (data.reportCountsByRecord) setReportCounts(data.reportCountsByRecord);
      setSelectedId((curr) =>
        curr && list.some((i) => i.recordId === curr) ? curr : list[0]?.recordId || ''
      );
    } finally {
      setLoadingItems(false);
    }
  }, [canAudit, trackFilter, gateFilter, searchQ]);

  const loadMyReports = useCallback(async () => {
    if (!status?.authorized) return;
    setLoadingReports(true);
    try {
      const res = await fetch('/api/teacher/qa/my-reports', { credentials: 'same-origin' });
      if (!res.ok) return;
      const data = (await res.json()) as { reports?: TeacherAuditReportRecord[] };
      setMyReports(Array.isArray(data.reports) ? data.reports : []);
    } finally {
      setLoadingReports(false);
    }
  }, [status?.authorized]);

  useEffect(() => {
    if (activeTab === 'audit' && canAudit) void loadAuditItems();
    if (activeTab === 'reports' && status?.authorized) void loadMyReports();
  }, [activeTab, canAudit, status?.authorized, loadAuditItems, loadMyReports]);

  const selectedItem = useMemo(
    () => items.find((i) => i.recordId === selectedId) || null,
    [items, selectedId]
  );

  useEffect(() => {
    setCheckMath(false);
    setCheckMapping(false);
    setCheckLanguage(false);
    setCheckRubric(false);
    setHasCustomCriterion(false);
    setCustomCriterionLabel('');
    setCustomCriterionPassed(false);
    setSelectedTags([]);
    setNotes('');
    setSuggestedStatement('');
    setSuggestedAnswer('');
    setSubmitFeedback(null);
  }, [selectedId]);

  const selectedGeo = useMemo(() => {
    if (!selectedItem) return null;
    return detectGeoContext(selectedItem.statementAr, undefined, selectedItem.hasFigure);
  }, [selectedItem]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleSubmitAudit = async (verdict: 'approve_for_admin' | 'flag_error') => {
    if (!selectedItem) return;
    const cleanCustomLabel = hasCustomCriterion ? customCriterionLabel.trim() : '';
    if (hasCustomCriterion && !cleanCustomLabel) {
      setSubmitFeedback({
        ok: false,
        msg: 'يُرجى كتابة وصف المعيار الإضافي الذي اكتشفته أو إلغاء تفعيله.',
      });
      return;
    }
    if (verdict === 'approve_for_admin' && !(checkMath && checkMapping && checkLanguage && checkRubric)) {
      setSubmitFeedback({
        ok: false,
        msg: 'يُرجى التحقق من جميع البنود الأربعة في قائمة الفحص قبل التوصية بالاعتماد.',
      });
      return;
    }
    if (verdict === 'approve_for_admin' && cleanCustomLabel && !customCriterionPassed) {
      setSubmitFeedback({
        ok: false,
        msg: 'المعيار الإضافي الذي أضفته غير مطابق — اختر «إبلاغ المشرف عن خلل» أو عدّل حالته.',
      });
      return;
    }
    if (verdict === 'flag_error' && selectedTags.length === 0 && !notes.trim() && !cleanCustomLabel) {
      setSubmitFeedback({
        ok: false,
        msg: 'يُرجى اختيار نوع الخلل أو ذكر المعيار المكتشف أو كتابة ملاحظة واضحة للمشرف.',
      });
      return;
    }

    setSubmitting(true);
    setSubmitFeedback(null);
    try {
      const res = await fetch('/api/teacher/qa/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          recordType: selectedItem.recordType,
          recordId: selectedItem.recordId,
          skillId: selectedItem.skillId,
          track: selectedItem.track,
          verdict,
          checklist: {
            math_ok: checkMath,
            mapping_ok: checkMapping,
            rubric_ok: checkRubric,
            language_ok: checkLanguage,
          },
          customCriterion: cleanCustomLabel
            ? { label: cleanCustomLabel, passed: customCriterionPassed }
            : null,
          issueTags: selectedTags,
          notes,
          suggestedStatementAr: suggestedStatement,
          suggestedAnswerAr: suggestedAnswer,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSubmitFeedback({ ok: false, msg: data.error || 'تعذّر إرسال التقرير.' });
        return;
      }
      setSubmitFeedback({
        ok: true,
        msg:
          verdict === 'approve_for_admin'
            ? 'تم تسجيل موافقتك وإرسال التمرين إلى المشرف للاعتماد النهائي والنشر.'
            : 'تم إرسال تقرير الخلل إلى المشرف بنجاح.',
      });
      setReportCounts((prev) => ({
        ...prev,
        [selectedItem.recordId]: (prev[selectedItem.recordId] || 0) + 1,
      }));
      void loadMyReports();
    } catch {
      setSubmitFeedback({ ok: false, msg: 'تعذّر الاتصال بالخادم.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/textbook-4am/lock', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // ignore
    }
    onLoggedOut?.();
    onBackLanding();
  };

  if (loadingStatus) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#FAF9F6] p-8 text-xs text-[#5C655F]">
        جاري التحقق من جلسة الأستاذ...
      </div>
    );
  }

  if (!status?.authorized) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-[#FAF9F6] text-[#14201A]"
        style={{ fontFamily: "'IBM Plex Sans Arabic', 'Tahoma', sans-serif" }}
      >
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-14 border-b border-[#DDD9D0] bg-[#FAF9F6]">
          <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-5">
            <div className="flex items-center gap-3">
              <QEDMonogramV2 size={18} />
              <span className="text-[#DDD9D0]">|</span>
              <span className="text-[14px] font-bold text-[#14201A]">
                فضاء الأستاذ
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onBackLanding}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#5C655F] hover:text-[#14201A]"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>الرئيسية</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-5">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            {/* Sticky Login Column */}
            <aside className="lg:sticky lg:top-20 lg:col-span-4">
              <div className="border-t-2 border-[#1F6F80] pt-5">
                <h1 className="text-xl font-extrabold tracking-tight text-[#14201A]">دخول فضاء الأستاذ</h1>
                <p className="mt-1.5 text-sm leading-relaxed text-[#5C655F]">
                  أدخل رمز الدعوة الخاص بك للوصول إلى كتبك الرقمية والتشخيص وأداة تحكيم التمارين.
                </p>
                <form onSubmit={(e) => void handleCodeUnlock(e)} className="mt-5 space-y-3">
                  <div>
                    <label
                      htmlFor="teacher-code-input"
                      className="mb-1.5 block text-xs font-bold text-[#5C655F]"
                    >
                      رمز الدعوة
                    </label>
                    <input
                      id="teacher-code-input"
                      type="text"
                      dir="ltr"
                      value={codeInput}
                      onChange={(e) => {
                        setCodeInput(e.target.value);
                        if (unlockError) setUnlockError(null);
                      }}
                      placeholder="QED-TCH-XXXXXX"
                      autoFocus
                      className="w-full border border-[#DDD9D0] bg-[#FFFFFF] px-3 py-2.5 tabular-nums text-sm font-bold text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                    />
                  </div>
                  {unlockError && (
                    <div className="text-xs font-bold text-[#C8372D]">
                      {unlockError}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={unlockBusy}
                    className="w-full border border-[#1F6F80] bg-[#1F6F80] py-2.5 text-sm font-extrabold text-white hover:bg-[#1F6F80] disabled:opacity-50"
                  >
                    {unlockBusy ? 'جاري التحقق...' : 'دخول إلى ملفي'}
                  </button>
                </form>
              </div>
            </aside>

            {/* Important Teacher Guide Column */}
            <article className="border-t border-[#DDD9D0] pt-6 lg:col-span-8 lg:border-r lg:border-t-0 lg:pr-10 lg:pt-0">
              <div className="border-b-2 border-[#14201A] pb-4">
                <p className="text-xs font-extrabold tracking-wide text-[#C8372D]">
                  توضيح هام قبل الدخول
                </p>
                <h2 className="mt-1 text-2xl font-extrabold leading-snug text-[#14201A]">
                  دليل الأستاذ المبسط: مشروع QED وبيداغوجيا التشخيص
                </h2>
              </div>

              {/* Section 1 */}
              <section className="border-b border-[#DDD9D0] py-6">
                <h3 className="text-base font-extrabold text-[#1F6F80]">
                  1. ما هو مشروع QED باختصار؟
                </h3>
                <p className="mt-2.5 text-[15px] leading-8 text-[#14201A]">
                  مشروع QED هو أداة مساعدة لأستاذ الرياضيات في التعليم الثانوي (مثل 1AS-ST)، تهدف
                  إلى تحويل الفروض والتقويمات من «نقطة نهائية فقط» إلى خريطة واضحة للفهم والتعثّر،
                  ثم ربط كل تلميذ بخطوة علاجية مناسبة وتحقّق لاحق من بقاء الأثر.
                </p>
              </section>

              {/* Section 2 */}
              <section className="border-b border-[#DDD9D0] py-6">
                <h3 className="text-base font-extrabold text-[#1F6F80]">
                  2. الفرق العملي بين السؤال العادي والسؤال التشخيصي
                </h3>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-right text-sm leading-7">
                    <thead>
                      <tr className="border-b-2 border-[#DDD9D0] text-xs font-extrabold text-[#5C655F]">
                        <th className="py-2.5 pl-4 pr-0 font-extrabold">الجانب</th>
                        <th className="py-2.5 px-4 font-extrabold">
                          السؤال العادي / الفرض التقليدي
                        </th>
                        <th className="py-2.5 pr-4 pl-0 font-extrabold text-[#1F6F80]">
                          السؤال التشخيصي في QED
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DDD9D0]">
                      <tr>
                        <td className="whitespace-nowrap py-3 pl-4 pr-0 font-bold text-[#14201A]">ماذا يقيس؟</td>
                        <td className="py-3 px-4 text-[#5C655F]">
                          هل وصل التلميذ إلى النتيجة الصحيحة وكم يستحق من علامة
                        </td>
                        <td className="py-3 pr-4 pl-0 font-medium text-[#14201A]">
                          لماذا أخطأ التلميذ: سهو عابر، أم نقص مكتسب قبلي، أم قاعدة ذهنية خاطئة
                        </td>
                      </tr>
                      <tr>
                        <td className="whitespace-nowrap py-3 pl-4 pr-0 font-bold text-[#14201A]">
                          الخيارات أو الفخاخ
                        </td>
                        <td className="py-3 px-4 text-[#5C655F]">
                          أرقام قريبة أو عشوائية لاختبار الدقة
                        </td>
                        <td className="py-3 pr-4 pl-0 font-medium text-[#14201A]">
                          أخطاء مقصودة تعكس مسارات تفكير شائعة (مثلاً: نسيان عكس الاتجاه عند الضرب
                          في سالب)
                        </td>
                      </tr>
                      <tr>
                        <td className="whitespace-nowrap py-3 pl-4 pr-0 font-bold text-[#14201A]">
                          طريقة التصحيح
                        </td>
                        <td className="py-3 px-4 text-[#5C655F]">
                          غالباً على النتيجة النهائية أو خطوات عامة
                        </td>
                        <td className="py-3 pr-4 pl-0 font-medium text-[#14201A]">
                          على الخطوات مع قبول الطرق الصحيحة البديلة
                        </td>
                      </tr>
                      <tr>
                        <td className="whitespace-nowrap py-3 pl-4 pr-0 font-bold text-[#14201A]">
                          النتيجة التربوية
                        </td>
                        <td className="py-3 px-4 text-[#5C655F]">
                          علامة (مثلاً 11/20) أو ترتيب القسم
                        </td>
                        <td className="py-3 pr-4 pl-0 font-medium text-[#14201A]">
                          قرار عملي: تثبيت، أم سؤال قصير حاسم، أم ترميم مكتسب سابق
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Section 3 */}
              <section className="border-b border-[#DDD9D0] py-6">
                <h3 className="text-base font-extrabold text-[#1F6F80]">
                  3. لماذا لا نكتفي بالتمرين العادي في التشخيص؟
                </h3>
                <p className="mt-2.5 text-[15px] leading-8 text-[#14201A]">
                  لأن التمرين المركّب قد يجمع بين عدّة مهارات في آنٍ واحد (مثل الحساب، الإشارات،
                  والتمثيل)، فإذا أخطأ التلميذ لا نعرف وحده أيّ حلقة انقطعت. لذلك يعتمد QED على
                  تدرّج خفيف:
                </p>
                <ol className="mt-3 list-decimal space-y-2 pr-5 text-[15px] leading-8 text-[#14201A] marker:font-bold marker:text-[#1F6F80]">
                  <li>سؤال افتتاحي مألوف يمسح المهارات بسرعة.</li>
                  <li>
                    سؤال تمييزي قصير (نحو دقيقة) عند الغموض، للفصل بين «زلة عابرة» و«فجوة حقيقية».
                  </li>
                  <li>
                    مسار علاجي قصير يبدأ بالمكتسب القبلي إن كان هو العائق، يليه مثال مشروح وتدريب
                    موجّه، ثم محاولة مستقلة دون تلميحات.
                  </li>
                </ol>
              </section>

              {/* Section 4 */}
              <section className="border-b border-[#DDD9D0] py-6">
                <h3 className="text-base font-extrabold text-[#1F6F80]">
                  4. ثلاث قواعد ذهبية للأستاذ أثناء المراجعة
                </h3>
                <ul className="mt-3 space-y-3 text-[15px] leading-8 text-[#14201A]">
                  <li className="border-r-2 border-[#1F6F80] pr-3.5">
                    <span className="font-extrabold">خطأ واحد لا يعني حكماً نهائياً:</span> نُسجّله
                    كـ احتمال يحتاج تثبيتاً لا كوصمة ثابتة.
                  </li>
                  <li className="border-r-2 border-[#1F6F80] pr-3.5">
                    <span className="font-extrabold">المساعدة ليست إتقاناً:</span> إذا حلّ التلميذ
                    بتلميح أو إرشاد فهذا تقدّم جيد، لكن الحُكم بالإتقان يتطلّب محاولة مستقلة لاحقة.
                  </li>
                  <li className="border-r-2 border-[#1F6F80] pr-3.5">
                    <span className="font-extrabold">التثبّت المؤجّل مهم:</span> مراجعة سريعة بعد
                    أيام تبيّن هل الفهم ثبت أم كان حفظاً لحظياً.
                  </li>
                </ul>
              </section>

              {/* Section 5 */}
              <section className="pt-6">
                <h3 className="text-base font-extrabold text-[#1F6F80]">
                  5. دور الأستاذ في المشروع (بدون إرهاق)
                </h3>
                <ul className="mt-3 list-disc space-y-2 pr-5 text-[15px] leading-8 text-[#14201A] marker:text-[#C8372D]">
                  <li>
                    التحقّق من ملاءمة السؤال للتدرّج الفصلي (هل الدرس قُدّم فعلاً قبل التشخيص؟).
                  </li>
                  <li>مراجعة وضوح الصياغة والرموز وسلّم التصحيح الجزئي.</li>
                  <li>
                    اعتماد البنود الصالحة للنشر بعد التأكد من صحتها الرياضية، وإحالة أي تمرين فيه
                    غموض أو خطأ إلى التعديل.
                  </li>
                </ul>
              </section>
            </article>
          </div>
        </main>
      </div>
    );
  }

  const authorizedBooks = [
    status.scopes.includes('textbook_4am')
      ? { id: '4am', label: 'كتاب السنة الرابعة متوسط (4AM)', pages: '170 صفحة · 14 باباً', open: onOpenTextbook4AM }
      : null,
    status.scopes.includes('textbook_1as')
      ? { id: '1as', label: 'كتاب السنة الأولى ثانوي (1AS ع.ت)', pages: '279 صفحة · 9 أبواب', open: onOpenTextbook1AS }
      : null,
    status.scopes.includes('textbook_2as')
      ? { id: '2as', label: 'كتاب السنة الثانية ثانوي (2AS)', pages: '387 صفحة · 14 محوراً', open: onOpenTextbook2AS }
      : null,
  ].filter(Boolean) as Array<{ id: string; label: string; pages: string; open: () => void }>;

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#FAF9F6] text-[#14201A]"
      style={{ fontFamily: "'IBM Plex Sans Arabic', 'Tahoma', sans-serif" }}
    >
      {/* Unified 56px Teacher Header (design/DESIGN.md & TeacherReview.png) */}
      <header className="sticky top-0 z-20 h-14 border-b border-[#DDD9D0] bg-[#FAF9F6]">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-5">
          <div className="flex h-full min-w-0 items-center gap-4 overflow-x-auto sm:gap-5">
            <div className="flex shrink-0 items-center gap-3">
              <QEDMonogramV2 size={18} />
              <span className="text-[14px] font-bold text-[#14201A]">فضاء الأستاذ</span>
              <span className="hidden text-xs font-medium text-[#5C655F] md:inline">
                · {status.teacherName}
              </span>
            </div>

            <nav className="flex h-full items-center gap-4 text-[13.5px] sm:gap-5" aria-label="أقسام فضاء الأستاذ">
              <button
                type="button"
                onClick={() => setActiveTab('workspace')}
                className={`relative flex h-full shrink-0 items-center whitespace-nowrap transition-colors ${
                  activeTab === 'workspace'
                    ? 'font-bold text-[#14201A]'
                    : 'font-medium text-[#5C655F] hover:text-[#14201A]'
                }`}
              >
                <span>الكتب والتشخيص ({authorizedBooks.length})</span>
                {activeTab === 'workspace' && (
                  <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[#1F6F80]" />
                )}
              </button>
              {canAudit && (
                <button
                  type="button"
                  onClick={() => setActiveTab('audit')}
                  className={`relative flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap transition-colors ${
                    activeTab === 'audit'
                      ? 'font-bold text-[#14201A]'
                      : 'font-medium text-[#5C655F] hover:text-[#14201A]'
                  }`}
                >
                  <span>التحكيم</span>
                  {activeTab === 'audit' && (
                    <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[#1F6F80]" />
                  )}
                </button>
              )}
              {canAudit && (
                <button
                  type="button"
                  onClick={() => setActiveTab('reports')}
                  className={`relative flex h-full shrink-0 items-center whitespace-nowrap transition-colors ${
                    activeTab === 'reports'
                      ? 'font-bold text-[#14201A]'
                      : 'font-medium text-[#5C655F] hover:text-[#14201A]'
                  }`}
                >
                  <span>تقاريري ({myReports.length})</span>
                  {activeTab === 'reports' && (
                    <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[#1F6F80]" />
                  )}
                </button>
              )}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={onBackLanding}
              className="hidden items-center gap-1 text-xs font-semibold text-[#5C655F] hover:text-[#14201A] sm:inline-flex"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>الرئيسية</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1 border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 py-1 text-xs font-bold text-[#C8372D] hover:bg-[#FFFFFF]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-5">
        {/* TAB 1: Textbooks & Diagnostic Launcher */}
        {activeTab === 'workspace' && (
          <div className="space-y-8">
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-xs font-extrabold text-[#5C655F]">
                <BookOpen className="h-4 w-4 text-[#1F6F80]" />
                <span>الكتب الرقمية المصرّح بها لك</span>
              </h2>
              {authorizedBooks.length === 0 ? (
                <p className="text-xs text-[#5C655F]">لا توجد كتب مفعّلة في صلاحيتك الحالية.</p>
              ) : (
                <div className="divide-y divide-[#DDD9D0] border-y border-[#DDD9D0]">
                  {authorizedBooks.map((b) => (
                    <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                      <div>
                        <div className="text-sm font-extrabold text-[#14201A]">{b.label}</div>
                        <div className="mt-0.5 text-xs text-[#5C655F]">{b.pages}</div>
                      </div>
                      <button
                        type="button"
                        onClick={b.open}
                        className="border border-[#1F6F80] bg-[#1F6F80] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#1F6F80]"
                      >
                        فتح الكتاب ←
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {status.scopes.includes('diagnostic') && authorizedTracks.length > 0 && (
              <section>
                <h2 className="mb-3 flex items-center gap-2 text-xs font-extrabold text-[#5C655F]">
                  <FileText className="h-4 w-4 text-[#228055]" />
                  <span>التشخيص التفاعلي والورقة المطبوعة A4 (مع مفتاح التصحيح)</span>
                </h2>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {authorizedTracks.map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => onOpenDiagnostic(tr.id)}
                      className="flex items-center justify-between gap-2 border border-[#DDD9D0] bg-[#FFFFFF] px-3.5 py-2.5 text-right text-xs font-bold text-[#14201A] hover:border-[#1F6F80] hover:bg-[#EBE5DC]/40"
                    >
                      <span>{tr.label}</span>
                      <bdi dir="ltr" className="tabular-nums text-[11px] text-[#1F6F80]">
                        {tr.id}
                      </bdi>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 2: Teacher Human Audit & Review Workbench */}
        {activeTab === 'audit' && canAudit && (
          <div className="space-y-4">
            {/* Compact Filter Bar */}
            <div className="flex flex-wrap items-center gap-2 border-b border-[#DDD9D0] pb-3 text-xs">
              <select
                value={trackFilter}
                onChange={(e) => setTrackFilter(e.target.value)}
                className="border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 py-1.5 font-bold text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
              >
                {(!effectiveAllowedTracks || effectiveAllowedTracks.length > 1) && (
                  <option value="ALL">كل المستويات</option>
                )}
                {(effectiveAllowedTracks
                  ? tracksList.filter((t) => effectiveAllowedTracks.includes(t.track))
                  : tracksList
                ).map((t) => (
                  <option key={t.track} value={t.track}>
                    {t.track} ({t.cycleAr})
                  </option>
                ))}
              </select>

              <select
                value={gateFilter}
                onChange={(e) => setGateFilter(e.target.value)}
                className="border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 py-1.5 font-bold text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
              >
                <option value="draft">مسودات بانتظار التحكيم</option>
                <option value="teacher_reviewed">تم تحكيمها</option>
                <option value="published">منشورة للتلاميذ</option>
                <option value="all">جميع الحالات</option>
              </select>

              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute right-2.5 top-2 h-3.5 w-3.5 text-[#5C655F]" />
                <input
                  type="text"
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="بحث برمز التمرين أو النص..."
                  className="w-full border border-[#DDD9D0] bg-[#FFFFFF] py-1.5 pr-8 pl-3 text-xs text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => void loadAuditItems()}
                disabled={loadingItems}
                className="inline-flex items-center gap-1 border border-[#DDD9D0] bg-[#FFFFFF] px-3 py-1.5 font-bold text-[#14201A] hover:border-[#1F6F80] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingItems ? 'animate-spin' : ''}`} />
                <span>تحديث</span>
              </button>
            </div>

            {/* Split Workbench: Queue (Right) + Full Exercise Preview & Audit Form (Left) */}
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Queue */}
              <div className="max-h-[50vh] divide-y divide-[#DDD9D0] overflow-y-auto border border-[#DDD9D0] bg-[#FFFFFF] lg:col-span-4 lg:max-h-[75vh]">
                {loadingItems && items.length === 0 ? (
                  <div className="p-4 text-xs text-[#5C655F]">جاري التحميل...</div>
                ) : items.length === 0 ? (
                  <div className="p-4 text-xs text-[#5C655F]">لا توجد تمارين مطابقة لهذه التصفية.</div>
                ) : (
                  items.map((it) => {
                    const active = it.recordId === selectedId;
                    const repCount = reportCounts[it.recordId] || 0;
                    return (
                      <button
                        key={it.recordId}
                        type="button"
                        onClick={() => setSelectedId(it.recordId)}
                        className={`block w-full px-3.5 py-2.5 text-right transition-colors ${
                          active
                            ? 'border-r-2 border-r-[#1F6F80] bg-[#EBE5DC]'
                            : 'hover:bg-[#FAF9F6]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <bdi dir="ltr" className="tabular-nums font-bold text-[#1F6F80]">
                            {it.track} · {it.skillId}
                          </bdi>
                          <span className="text-[10px] font-bold text-[#5C655F]">
                            {it.qaBadgeAr}
                          </span>
                        </div>
                        <div className="mt-1 line-clamp-2 text-xs font-semibold text-[#14201A]">
                          {it.titleAr || it.statementAr.slice(0, 80)}
                        </div>
                        {it.skillNameAr && (
                          <div className="mt-0.5 line-clamp-1 text-[11px] text-[#1F6F80]">
                            المهارة: {it.skillNameAr}
                          </div>
                        )}
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-[#5C655F]">
                          <bdi dir="ltr" className="tabular-nums">{it.recordId}</bdi>
                          {repCount > 0 && (
                            <span className="font-bold text-[#228055]">
                              · {repCount} تقرير
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Active Exercise Preview + Audit Report Form */}
              <div className="space-y-4 lg:col-span-8">
                {!selectedItem ? (
                  <div className="border border-[#DDD9D0] bg-[#FFFFFF] p-8 text-center text-xs text-[#5C655F]">
                    اختر تمريناً من القائمة لمعاينته كما يراه التلميذ وكتابة تقرير التحكيم للمشرف.
                  </div>
                ) : (
                  <>
                    {/* Live Student Preview (Flat Hairline Layout — Zero Nested Cards) */}
                    <div className="border-b border-[#DDD9D0] pb-5">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C655F]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <bdi dir="ltr" className="tabular-nums font-bold text-[#1F6F80]">
                            {selectedItem.recordId}
                          </bdi>
                          <span>·</span>
                          <bdi dir="ltr">{selectedItem.track}</bdi>
                        </div>
                        <span>التحقق الرياضي: {selectedItem.sympyVerified ? 'مؤكد' : 'غير مؤكد'}</span>
                      </div>

                      {/* Related Skills & Prerequisites Strip */}
                      <div className="mb-3 border-y border-[#DDD9D0] py-2.5 text-xs">
                        <div className="text-[11px] font-bold text-[#5C655F]">
                          المهارات المرتبطة بهذا التمرين:
                        </div>
                        {selectedItem.relatedSkills && selectedItem.relatedSkills.length > 0 ? (
                          <div className="mt-1.5 space-y-1">
                            {selectedItem.relatedSkills.map((sk) => (
                              <div key={`${sk.role}-${sk.skillId}`} className="flex flex-wrap items-baseline gap-2">
                                <span
                                  className={`text-[10.5px] font-bold ${
                                    sk.role === 'primary'
                                      ? 'text-[#1F6F80]'
                                      : 'text-[#5C655F]'
                                  }`}
                                >
                                  {sk.role === 'primary' ? 'مهارة رئيسية:' : 'متطلب قبلي:'}
                                </span>
                                <span className="font-bold text-[#14201A]">
                                  {sk.skillNameAr}
                                </span>
                                <bdi dir="ltr" className="tabular-nums text-[10.5px] text-[#5C655F]">
                                  {sk.skillId}
                                </bdi>
                                {sk.domainAr && (
                                  <span className="text-[10.5px] text-[#5C655F]">
                                    ({sk.domainAr})
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="mt-1 tabular-nums text-[11px] text-[#1F6F80]">
                            <bdi dir="ltr">{selectedItem.skillId}</bdi>
                          </div>
                        )}
                      </div>

                      <div className="border border-[#DDD9D0] border-r-2 border-r-[#1F6F80] bg-[#FFFFFF] px-4 py-3.5 text-sm leading-relaxed text-[#14201A]">
                        <ExamStatementLines text={selectedItem.statementAr} extraMarginLines={0} />
                        {selectedGeo && hasRenderableGeoVisual(selectedGeo) && (
                          <div className="mt-3">
                            <GeoGraphFigure
                              detection={selectedGeo}
                              hasFigure={selectedItem.hasFigure}
                            />
                          </div>
                        )}
                      </div>

                      <div className="mt-4 grid gap-4 border-t border-[#DDD9D0] pt-3 sm:grid-cols-2">
                        <div>
                          <div className="text-[11px] font-bold text-[#14201A]">
                            الإجابة النموذجية
                          </div>
                          <div className="mt-1 space-y-1 text-xs leading-relaxed text-[#14201A]">
                            {(selectedItem.expectedAnswerAr || '—')
                              .split(/\s+\|\s+/)
                              .map((part) => part.trim())
                              .filter(Boolean)
                              .map((part, idx) => (
                                <div key={idx}>
                                  <MathText text={part} />
                                </div>
                              ))}
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] font-bold text-[#5C655F]">
                            الفحص الآلي
                          </div>
                          {selectedItem.preflight.blockers.length === 0 ? (
                            <div className="mt-1 flex items-center gap-1 text-xs font-bold text-[#228055]">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>سليم</span>
                            </div>
                          ) : (
                            <ul className="mt-1 space-y-1 border border-[#C8372D] bg-[#FFFFFF] px-3 py-2 text-[11px] text-[#C8372D]">
                              {selectedItem.preflight.blockers.map((b, idx) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                                  <span>{b.messageAr}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Teacher Human Audit Form (Flat — Zero Boxed Card) */}
                    <div className="pt-1">
                      <h3 className="text-xs font-extrabold text-[#14201A]">تقرير التحكيم للمشرف</h3>

                      {/* 4-Point Checklist */}
                      <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                        {(
                          [
                            ['صحة الرياضيات والنتيجة النهائية', checkMath, setCheckMath],
                            ['مطابقة المهارة والمتطلبات القبلية', checkMapping, setCheckMapping],
                            ['وضوح الصياغة والرسوم وعدم تسريب الحل', checkLanguage, setCheckLanguage],
                            ['ملاءمة سلم التصحيح والمسبار الفارق', checkRubric, setCheckRubric],
                          ] as Array<[string, boolean, React.Dispatch<React.SetStateAction<boolean>>]>
                        ).map(([label, val, setter]) => (
                          <label
                            key={label}
                            className="flex cursor-pointer items-center gap-2 border border-[#DDD9D0] bg-[#FFFFFF] px-3 py-2 font-semibold text-[#14201A] hover:bg-[#FAF9F6]"
                          >
                            <input
                              type="checkbox"
                              checked={val}
                              onChange={(e) => setter(e.target.checked)}
                              style={{ accentColor: '#228055' }}
                            />
                            <span>{label}</span>
                          </label>
                        ))}
                      </div>

                      {/* 5th Criterion: Teacher-Discovered Criterion */}
                      <div className="mt-2.5 border-y border-[#DDD9D0] py-2.5 text-xs">
                        <label className="flex cursor-pointer items-center gap-2 font-bold text-[#14201A]">
                          <input
                            type="checkbox"
                            checked={hasCustomCriterion}
                            onChange={(e) => setHasCustomCriterion(e.target.checked)}
                            style={{ accentColor: '#1F6F80' }}
                          />
                          <span>معيار إضافي مكتشف من طرف الأستاذ (غير موجود في القائمة أعلاه)</span>
                        </label>
                        {hasCustomCriterion && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={customCriterionLabel}
                              onChange={(e) => setCustomCriterionLabel(e.target.value)}
                              placeholder="اذكر المعيار الذي اكتشفته (مثال: ملاءمة زمن الحل، وضوح الوحدات، التدرج...)"
                              className="min-w-[200px] flex-1 border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                            />
                            <div className="inline-flex border border-[#DDD9D0] bg-[#FFFFFF] text-[11px] font-bold">
                              <button
                                type="button"
                                onClick={() => setCustomCriterionPassed(true)}
                                className={`px-2.5 py-1.5 ${
                                  customCriterionPassed
                                    ? 'bg-[#228055] text-white'
                                    : 'text-[#5C655F]'
                                }`}
                              >
                                مطابق
                              </button>
                              <button
                                type="button"
                                onClick={() => setCustomCriterionPassed(false)}
                                className={`px-2.5 py-1.5 ${
                                  !customCriterionPassed
                                    ? 'bg-[#C8372D] text-white'
                                    : 'text-[#5C655F]'
                                }`}
                              >
                                غير مطابق
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Issue Tags */}
                      <div className="mt-4">
                        <div className="mb-1.5 text-[11px] font-bold text-[#5C655F]">
                          في حال وجود خلل، حدّد نوعه:
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {ISSUE_TAGS.map((tag) => {
                            const on = selectedTags.includes(tag);
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => toggleTag(tag)}
                                className={`border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                                  on
                                    ? 'border-[#C8372D] bg-[#FFFFFF] text-[#C8372D]'
                                    : 'border-[#DDD9D0] bg-[#FFFFFF] text-[#5C655F] hover:border-[#14201A] hover:text-[#14201A]'
                                }`}
                              >
                                {tag}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Notes & Optional Suggested Correction */}
                      <div className="mt-3 space-y-2.5">
                        <textarea
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="ملاحظاتك البيداغوجية أو الرياضية للمشرف..."
                          className="w-full border border-[#DDD9D0] bg-[#FFFFFF] p-2.5 text-xs text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                        />
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          <input
                            type="text"
                            value={suggestedStatement}
                            onChange={(e) => setSuggestedStatement(e.target.value)}
                            placeholder="صياغة بديلة مقترحة للسؤال (اختياري)"
                            className="w-full border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={suggestedAnswer}
                            onChange={(e) => setSuggestedAnswer(e.target.value)}
                            placeholder="تصحيح مقترح للإجابة النموذجية (اختياري)"
                            className="w-full border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                          />
                        </div>
                      </div>

                      {submitFeedback && (
                        <div
                          className={`mt-3 border px-3 py-2 text-xs font-bold ${
                            submitFeedback.ok
                              ? 'border-[#228055] bg-[#FFFFFF] text-[#228055]'
                              : 'border-[#C8372D] bg-[#FFFFFF] text-[#C8372D]'
                          }`}
                        >
                          {submitFeedback.msg}
                        </div>
                      )}

                      <div className="mt-4 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleSubmitAudit('approve_for_admin')}
                          className="inline-flex items-center gap-1.5 border border-[#228055] bg-[#228055] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1B6644] disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>موافقة الأستاذ — إرسال للمشرف للنشر</span>
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleSubmitAudit('flag_error')}
                          className="inline-flex items-center gap-1.5 border border-[#C8372D] bg-[#FFFFFF] px-4 py-2 text-xs font-extrabold text-[#C8372D] hover:bg-[#FFFFFF] disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>إبلاغ المشرف عن خلل / يحتاج تصحيح</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Teacher's Submitted Reports */}
        {activeTab === 'reports' && (
          <div>
            {loadingReports ? (
              <p className="text-xs text-[#5C655F]">جاري التحميل...</p>
            ) : myReports.length === 0 ? (
              <p className="text-xs text-[#5C655F]">لم ترسل أي تقارير تحكيم بعد.</p>
            ) : (
              <div className="overflow-x-auto border border-[#DDD9D0] bg-[#FFFFFF]">
                <table className="w-full border-collapse text-right text-xs">
                  <thead>
                    <tr className="border-b border-[#DDD9D0] bg-[#FAF9F6] text-[11px] text-[#5C655F]">
                      <th className="px-3 py-2.5 font-bold">التمرين</th>
                      <th className="px-3 py-2.5 font-bold">تقييمك</th>
                      <th className="px-3 py-2.5 font-bold">الملاحظات</th>
                      <th className="px-3 py-2.5 font-bold">قرار المشرف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DDD9D0]">
                    {myReports.map((r) => (
                      <tr key={r.id} className="hover:bg-[#FAF9F6]">
                        <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-[11px] text-[#14201A]">
                          <bdi dir="ltr">{r.track} · {r.recordId}</bdi>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-bold">
                          {r.verdict === 'approve_for_admin' ? (
                            <span className="text-[#228055]">توصية بالنشر</span>
                          ) : (
                            <span className="text-[#C8372D]">إبلاغ عن خلل</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-[11.5px] text-[#5C655F]">
                          {r.customCriterion?.label && (
                            <div className="font-bold text-[#1F6F80]">
                              معيار إضافي: {r.customCriterion.label} ({r.customCriterion.passed ? 'مطابق' : 'غير مطابق'})
                            </div>
                          )}
                          {r.issueTags.length > 0 && <div className="font-bold text-[#14201A]">{r.issueTags.join(' · ')}</div>}
                          <div>{r.notes || '—'}</div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-[11px] font-bold">
                          {r.adminStatus === 'approved_published' ? (
                            <span className="text-[#228055]">تم الاعتماد والنشر</span>
                          ) : r.adminStatus === 'rejected' ? (
                            <span className="text-[#C8372D]">أُعيد للمسودة</span>
                          ) : (
                            <span className="text-[#5C655F]">بانتظار المشرف</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
