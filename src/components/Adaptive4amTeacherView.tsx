import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Check, Download, RefreshCw, X } from 'lucide-react';
import { MathText } from './MathText';
import type { ClassTeacherOverview, PendingOpenAnswer } from '../lib/adaptive4am';

export interface Adaptive4amTeacherViewProps {
  educatorToken?: string | null;
  onEducatorAuthenticated?: (token: string) => void;
  onExit: () => void;
}

type TeacherTab = 'gaps' | 'marking' | 'logs';

interface ClassSummaryOption {
  classId: string;
  sessionCount: number;
}

function formatDurationAr(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs} ث`;
  return secs > 0 ? `${mins} د ${secs} ث` : `${mins} د`;
}

function formatDateTimeAr(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  try {
    return new Date(ts).toLocaleString('ar-DZ', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

function stopReasonLabelAr(reason: string): string {
  switch (reason) {
    case 'all_priority_resolved':
      return 'مكتمل (جميع المهارات)';
    case 'item_limit':
      return 'مكتمل (حدّ الأسئلة)';
    case 'time_limit':
      return 'مكتمل (حدّ الوقت)';
    case 'no_eligible_items':
      return 'مكتمل';
    default:
      return 'غير مكتمل (توقّف)';
  }
}

export const Adaptive4amTeacherView: React.FC<Adaptive4amTeacherViewProps> = ({
  educatorToken,
  onEducatorAuthenticated,
  onExit,
}) => {
  const [localToken, setLocalToken] = useState<string | null>(educatorToken ?? null);
  const [activeTab, setActiveTab] = useState<TeacherTab>('gaps');

  // Auth gate state when caller is not yet signed in as a teacher/educator
  const [authRequired, setAuthRequired] = useState(false);
  const [authMode, setAuthMode] = useState<'teacher_code' | 'educator_passcode'>('teacher_code');
  const [educatorConfigured, setEducatorConfigured] = useState<boolean>(true);
  const [codeInput, setCodeInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Class scope & overview state
  const [availableClasses, setAvailableClasses] = useState<ClassSummaryOption[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [classInput, setClassInput] = useState<string>('');
  const [overview, setOverview] = useState<ClassTeacherOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Marking & CSV export busy states
  const [markingKey, setMarkingKey] = useState<string | null>(null);
  const [markFeedback, setMarkFeedback] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const effectiveToken = educatorToken || localToken;

  const buildHeaders = useCallback(
    (includeJson = false): Record<string, string> => {
      const headers: Record<string, string> = {
        'x-qed-adaptive4am': '1',
      };
      if (includeJson) {
        headers['Content-Type'] = 'application/json';
      }
      if (effectiveToken) {
        headers.Authorization = `Bearer ${effectiveToken}`;
      }
      return headers;
    },
    [effectiveToken]
  );

  const loadClasses = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/adaptive4am/teacher/classes?adaptive4am=1', {
        headers: buildHeaders(false),
        credentials: 'same-origin',
      });
      if (res.status === 401 || res.status === 403) {
        setAuthRequired(true);
        const stRes = await fetch('/api/educator/status').catch(() => null);
        if (stRes && stRes.ok) {
          const st = (await stRes.json()) as { configured?: boolean };
          setEducatorConfigured(Boolean(st.configured));
        }
        return;
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(data.error || 'تعذّر تحميل قائمة الأقسام.');
        return;
      }
      setAuthRequired(false);
      const data = (await res.json()) as { classes?: ClassSummaryOption[] };
      const list = Array.isArray(data.classes) ? data.classes : [];
      setAvailableClasses(list);
      setSelectedClassId((prev) => {
        if (prev) return prev;
        if (list.length > 0) {
          setClassInput(list[0].classId);
          return list[0].classId;
        }
        return '';
      });
    } catch {
      setErrorMsg('تعذّر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  }, [buildHeaders]);

  const loadOverview = useCallback(
    async (classId: string) => {
      const clean = classId.trim();
      if (!clean) {
        setOverview(null);
        return;
      }
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(
          `/api/adaptive4am/teacher/overview?adaptive4am=1&classId=${encodeURIComponent(clean)}`,
          {
            headers: buildHeaders(false),
            credentials: 'same-origin',
          }
        );
        if (res.status === 401 || res.status === 403) {
          setAuthRequired(true);
          return;
        }
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          setErrorMsg(data.error || 'تعذّر تحميل إحصاءات القسم.');
          return;
        }
        const data = (await res.json()) as ClassTeacherOverview;
        setOverview(data);
      } catch {
        setErrorMsg('تعذّر تحميل بيانات القسم.');
      } finally {
        setLoading(false);
      }
    },
    [buildHeaders]
  );

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  useEffect(() => {
    if (!authRequired && selectedClassId) {
      void loadOverview(selectedClassId);
    }
  }, [authRequired, selectedClassId, loadOverview]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = codeInput.trim();
    if (!clean) {
      setAuthError('يُرجى إدخال الرمز أولاً.');
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    try {
      if (authMode === 'teacher_code') {
        const res = await fetch('/api/textbook-4am/unlock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ code: clean }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          authorized?: boolean;
          error?: string;
        };
        if (!res.ok || !data.authorized) {
          setAuthError(data.error || 'رمز الأستاذ غير صالح أو منتهي الصلاحية.');
          return;
        }
        setCodeInput('');
        setAuthRequired(false);
        await loadClasses();
      } else {
        const endpoint = educatorConfigured ? '/api/educator/login' : '/api/educator/setup';
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ passcode: clean }),
        });
        const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
        if (!res.ok || !data.token) {
          setAuthError(data.error || 'رمز الدخول غير صحيح.');
          return;
        }
        setLocalToken(data.token);
        onEducatorAuthenticated?.(data.token);
        setCodeInput('');
        setAuthRequired(false);
      }
    } catch {
      setAuthError('تعذّر الاتصال بالخادم.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSelectClassSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = classInput.trim();
    if (!clean) return;
    setSelectedClassId(clean);
  };

  const handleMarkOpenAnswer = async (entry: PendingOpenAnswer, correct: boolean) => {
    if (!selectedClassId) return;
    const key = `${entry.sessionId}:${entry.itemId}`;
    setMarkingKey(key);
    setMarkFeedback(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/adaptive4am/teacher/mark?adaptive4am=1', {
        method: 'POST',
        headers: buildHeaders(true),
        credentials: 'same-origin',
        body: JSON.stringify({
          classId: selectedClassId,
          sessionId: entry.sessionId,
          itemId: entry.itemId,
          correct,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'تعذّر حفظ تصحيح الأستاذ.');
        return;
      }
      setMarkFeedback(
        correct
          ? `تمّ اعتماد إجابة ${entry.studentPseudoId} — انتقلت المهارة إلى فحص الاحتفاظ المؤجّل (5–7 أيام).`
          : `تمّ تسجيل عدم الإتقان لـ ${entry.studentPseudoId} — بقيت المهارة فجوة مؤكّدة للمراجعة.`
      );
      await loadOverview(selectedClassId);
    } catch {
      setErrorMsg('تعذّر إرسال قرار التصحيح إلى الخادم.');
    } finally {
      setMarkingKey(null);
    }
  };

  const handleDownloadCsv = async () => {
    if (!selectedClassId) return;
    setExportingCsv(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/adaptive4am/teacher/pilot-logs.csv?adaptive4am=1&classId=${encodeURIComponent(
          selectedClassId
        )}`,
        {
          headers: buildHeaders(false),
          credentials: 'same-origin',
        }
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(data.error || 'تعذّر تصدير ملف CSV.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeSlug = selectedClassId.replace(/[^A-Za-z0-9_-]/g, '_') || 'class';
      a.download = `qed-4am-pilot-${safeSlug}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setErrorMsg('تعذّر تنزيل ملف السجلات.');
    } finally {
      setExportingCsv(false);
    }
  };

  const pendingCount = overview?.pendingOpenAnswers.length ?? 0;

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#FAF9F6] text-[#14201A] antialiased"
      style={{ fontFamily: "'IBM Plex Sans Arabic', system-ui, sans-serif" }}
    >
      {/* Unified 56px Teacher Header (design/DESIGN.md) */}
      <header className="sticky top-0 z-20 h-14 border-b border-[#DDD9D0] bg-[#FAF9F6]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-6 px-4 sm:px-6">
          <div className="flex items-center gap-3 shrink-0">
            <span
              dir="ltr"
              className="inline-flex items-center gap-1.5 text-[18px] font-bold tracking-[4px] text-[#14201A] select-none whitespace-nowrap"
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
            <span className="text-[14px] font-semibold text-[#14201A] whitespace-nowrap">
              فضاء الأستاذ · تجريب 4AM
            </span>
          </div>

          {!authRequired && (
            <nav className="hidden md:flex h-full items-center gap-6" aria-label="تبويبات متابعة القسم">
              <button
                type="button"
                onClick={() => setActiveTab('gaps')}
                className={`h-full px-1 text-[14px] whitespace-nowrap transition-colors ${
                  activeTab === 'gaps'
                    ? 'border-b-[3px] border-[#1F6F80] font-bold text-[#1F6F80]'
                    : 'text-[#5C655F] hover:text-[#14201A]'
                }`}
              >
                فجوات القسم
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('marking')}
                className={`h-full px-1 text-[14px] whitespace-nowrap transition-colors tabular-nums ${
                  activeTab === 'marking'
                    ? 'border-b-[3px] border-[#1F6F80] font-bold text-[#1F6F80]'
                    : 'text-[#5C655F] hover:text-[#14201A]'
                }`}
              >
                تصحيح الإجابات المفتوحة ({pendingCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('logs')}
                className={`h-full px-1 text-[14px] whitespace-nowrap transition-colors ${
                  activeTab === 'logs'
                    ? 'border-b-[3px] border-[#1F6F80] font-bold text-[#1F6F80]'
                    : 'text-[#5C655F] hover:text-[#14201A]'
                }`}
              >
                سجلات التجربة و CSV
              </button>
            </nav>
          )}

          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-[40px] items-center gap-1.5 px-2.5 text-[13px] font-medium text-[#5C655F] hover:text-[#14201A] whitespace-nowrap shrink-0"
          >
            <span>خروج</span>
            <ArrowRight className="h-4 w-4 rotate-180" aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* ======================== TEACHER AUTH GATE ======================== */}
        {authRequired ? (
          <section className="mx-auto max-w-md space-y-6 border-t-2 border-[#1F6F80] pt-6">
            <div className="space-y-2">
              <h1 className="text-[22px] font-bold text-[#14201A]">
                دخول الأستاذ لمتابعة القسم
              </h1>
              <p className="text-[14px] leading-[1.7] text-[#5C655F]">
                تصحيح إجابات التحويل وعرض فجوات القسم وتصدير سجلات التجربة محصورة بالأساتذة المصرّح لهم فقط، وبرموز مستعارة بدون أسماء التلاميذ.
              </p>
            </div>

            <div className="flex gap-2 border-b border-[#DDD9D0] pb-3">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('teacher_code');
                  setAuthError(null);
                }}
                className={`min-h-[40px] rounded-md px-3 text-[13px] font-semibold transition-colors ${
                  authMode === 'teacher_code'
                    ? 'bg-[#EBE5DC] text-[#14201A]'
                    : 'text-[#5C655F] hover:text-[#14201A]'
                }`}
              >
                رمز دعوة الأستاذ
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('educator_passcode');
                  setAuthError(null);
                }}
                className={`min-h-[40px] rounded-md px-3 text-[13px] font-semibold transition-colors ${
                  authMode === 'educator_passcode'
                    ? 'bg-[#EBE5DC] text-[#14201A]'
                    : 'text-[#5C655F] hover:text-[#14201A]'
                }`}
              >
                {educatorConfigured ? 'رمز المشرف' : 'تهيئة رمز المشرف'}
              </button>
            </div>

            <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="adaptive4am-teacher-code"
                  className="block text-[13px] font-medium text-[#5C655F]"
                >
                  {authMode === 'teacher_code'
                    ? 'رمز الدعوة المخصّص للأستاذ'
                    : educatorConfigured
                      ? 'رمز دخول المشرف'
                      : 'اختر رمز مشرف جديد (6 أحرف على الأقل)'}
                </label>
                <input
                  id="adaptive4am-teacher-code"
                  type={authMode === 'teacher_code' ? 'text' : 'password'}
                  dir="ltr"
                  value={codeInput}
                  onChange={(e) => {
                    setCodeInput(e.target.value);
                    if (authError) setAuthError(null);
                  }}
                  placeholder={authMode === 'teacher_code' ? 'QED-TCH-XXXXXX' : '••••••••'}
                  className="w-full min-h-[46px] rounded-lg border border-[#DDD9D0] bg-white px-3.5 text-left font-mono text-[15px] text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                />
              </div>

              {authError && (
                <p className="text-[13px] font-semibold text-[#C8372D]" role="alert">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[48px] rounded-lg bg-[#1F6F80] px-4 py-2.5 text-[15px] font-semibold text-white hover:bg-[#195a68] disabled:opacity-50"
              >
                {authBusy ? 'جاري التحقق…' : 'دخول إلى متابعة القسم'}
              </button>
            </form>
          </section>
        ) : (
          <div className="space-y-8">
            {/* Mobile Tabs */}
            <div className="flex gap-4 overflow-x-auto border-b border-[#DDD9D0] md:hidden">
              {(
                [
                  { id: 'gaps', label: 'فجوات القسم' },
                  { id: 'marking', label: `التصحيح (${pendingCount})` },
                  { id: 'logs', label: 'سجلات CSV' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[44px] pb-2.5 text-[14px] whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'border-b-[3px] border-[#1F6F80] font-bold text-[#1F6F80]'
                      : 'text-[#5C655F]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Class Scope Bar & CSV Export */}
            <section className="flex flex-col gap-4 border-b border-[#DDD9D0] pb-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-1.5">
                <p className="text-[13px] text-[#5C655F]">
                  السنة الرابعة متوسط · بيانات محصورة بقسم واحد · بدون أسماء شخصية
                </p>
                <h1 className="text-[24px] font-bold text-[#14201A]">
                  لوحة متابعة القسم وسجلات التجريب
                </h1>
              </div>

              <div className="flex flex-wrap items-end gap-3">
                <form onSubmit={handleSelectClassSubmit} className="flex items-end gap-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="teacher-class-scope"
                      className="block text-[12px] font-medium text-[#5C655F]"
                    >
                      رمز القسم
                    </label>
                    <input
                      id="teacher-class-scope"
                      type="text"
                      dir="ltr"
                      list="adaptive4am-class-options"
                      value={classInput}
                      onChange={(e) => setClassInput(e.target.value)}
                      placeholder="4AM-A"
                      className="min-h-[42px] w-36 rounded-lg border border-[#DDD9D0] bg-white px-3 text-left font-mono text-[14px] text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                    />
                    <datalist id="adaptive4am-class-options">
                      {availableClasses.map((c) => (
                        <option key={c.classId} value={c.classId} />
                      ))}
                    </datalist>
                  </div>
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-lg border border-[#DDD9D0] bg-white px-3.5 text-[14px] font-semibold text-[#14201A] hover:bg-[#EBE5DC] whitespace-nowrap"
                  >
                    عرض القسم
                  </button>
                </form>

                {selectedClassId && (
                  <button
                    type="button"
                    onClick={() => void loadOverview(selectedClassId)}
                    disabled={loading}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#DDD9D0] bg-white px-3 text-[13px] font-medium text-[#5C655F] hover:text-[#14201A] whitespace-nowrap"
                  >
                    <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>تحديث</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!selectedClassId || exportingCsv}
                  onClick={() => void handleDownloadCsv()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1F6F80] px-4 text-[14px] font-semibold text-white hover:bg-[#195a68] disabled:bg-[#DDD9D0] disabled:text-[#5C655F] whitespace-nowrap"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{exportingCsv ? 'جاري التصدير…' : 'تصدير CSV (بدون أسماء)'}</span>
                </button>
              </div>
            </section>

            {/* Quick Class Switcher when multiple classes exist */}
            {availableClasses.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <span className="text-[#5C655F]">الأقسام المسجّلة:</span>
                {availableClasses.map((c) => {
                  const active = c.classId === selectedClassId;
                  return (
                    <button
                      key={c.classId}
                      type="button"
                      onClick={() => {
                        setClassInput(c.classId);
                        setSelectedClassId(c.classId);
                      }}
                      className={`min-h-[36px] rounded-md border px-3 font-mono tabular-nums transition-colors ${
                        active
                          ? 'border-[#1F6F80] bg-[#EBE5DC] font-bold text-[#14201A]'
                          : 'border-[#DDD9D0] bg-white text-[#5C655F] hover:text-[#14201A]'
                      }`}
                    >
                      {c.classId} ({c.sessionCount})
                    </button>
                  );
                })}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-lg border border-[#C8372D]/30 bg-white px-4 py-3 text-[14px] font-medium text-[#C8372D]"
              >
                {errorMsg}
              </div>
            )}

            {markFeedback && (
              <div
                role="status"
                className="rounded-lg border border-[#228055]/30 bg-white px-4 py-3 text-[14px] font-medium text-[#228055]"
              >
                {markFeedback}
              </div>
            )}

            {!selectedClassId ? (
              <section className="rounded-lg border border-[#DDD9D0] bg-white p-8 text-center space-y-2">
                <h2 className="text-[17px] font-semibold text-[#14201A]">
                  أدخل رمز القسم لعرض النتائج
                </h2>
                <p className="text-[14px] text-[#5C655F]">
                  كل جلسة طالب تُسجَّل برمز قسم (مثل <span dir="ltr" className="font-mono">4AM-A</span>) وبرمز مستعار دون أي اسم شخصي.
                </p>
              </section>
            ) : overview ? (
              <>
                {/* Summary KPI Strip (unboxed tabular metrics separated by hairlines) */}
                <section className="grid grid-cols-2 gap-6 border-b border-[#DDD9D0] pb-6 sm:grid-cols-4">
                  <div className="space-y-1">
                    <p className="text-[12px] text-[#5C655F]">الجلسات في {overview.classId}</p>
                    <p className="text-[26px] font-bold tabular-nums text-[#14201A]">
                      {overview.totalSessions}
                    </p>
                    <p className="text-[12px] text-[#5C655F] tabular-nums">
                      أتمّ الاختبار: {overview.completedSessions} ({overview.completionRatePct}%)
                    </p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[12px] text-[#5C655F]">المدة الوسيطة للاختبار</p>
                    <p className="text-[26px] font-bold tabular-nums text-[#14201A]">
                      {formatDurationAr(overview.medianElapsedMs)}
                    </p>
                    <p className="text-[12px] text-[#5C655F]">الهدف التجريبي: ≤ 20 دقيقة</p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[12px] text-[#5C655F]">إجابات مفتوحة بانتظار التصحيح</p>
                    <p className="text-[26px] font-bold tabular-nums text-[#C8372D]">
                      {overview.pendingOpenAnswers.length}
                    </p>
                    <p className="text-[12px] text-[#5C655F]">التحويل والاسترجاع المفتوح</p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[12px] text-[#5C655F]">نجاح فحص الاحتفاظ (5–7 أيام)</p>
                    <p className="text-[26px] font-bold tabular-nums text-[#228055]">
                      {overview.retentionPassRatePct !== null
                        ? `${overview.retentionPassRatePct}%`
                        : '—'}
                    </p>
                    <p className="text-[12px] text-[#5C655F] tabular-nums">
                      {overview.retentionPassedTotal} / {overview.retentionCheckedTotal} مفحوصة
                    </p>
                  </div>
                </section>

                {/* ======================== TAB 1: COMMON GAPS ======================== */}
                {activeTab === 'gaps' && (
                  <section className="space-y-4">
                    <div className="space-y-1">
                      <h2 className="text-[18px] font-bold text-[#14201A]">
                        أكثر الفجوات شيوعاً في القسم ({overview.classId})
                      </h2>
                      <p className="text-[13.5px] text-[#5C655F]">
                        مرتّبة حسب عدد التلاميذ ذوي الفجوة المؤكّدة، مع الأخطاء المفاهيمية الأكثر تكراراً في خيارات QCM.
                      </p>
                    </div>

                    {overview.totalSessions === 0 ? (
                      <p className="rounded-lg border border-[#DDD9D0] bg-white p-6 text-[14px] text-[#5C655F]">
                        لا توجد جلسات مسجّلة لهذا القسم بعد.
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-[#DDD9D0] bg-white">
                        <table className="w-full border-collapse text-right text-[14px]">
                          <thead>
                            <tr className="border-b border-[#DDD9D0] bg-[#FAF9F6] text-[12px] font-semibold text-[#5C655F]">
                              <th className="px-4 py-3">المهارة</th>
                              <th className="px-3 py-3 text-center">فجوة مؤكّدة</th>
                              <th className="px-3 py-3 text-center">مشتبهة / غير مستقرة</th>
                              <th className="px-3 py-3 text-center">بانتظار الاحتفاظ</th>
                              <th className="px-3 py-3 text-center">متقن</th>
                              <th className="px-4 py-3">الخطأ المفاهيمي الأكثر تكراراً</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#DDD9D0]">
                            {overview.commonGaps.map((g) => (
                              <tr key={g.skillId} className="align-top">
                                <td className="px-4 py-3.5">
                                  <div className="font-semibold text-[#14201A]">
                                    {g.skillNameAr}
                                  </div>
                                  <div dir="ltr" className="font-mono text-[12px] text-[#5C655F] text-right">
                                    {g.skillId}
                                  </div>
                                </td>
                                <td className="px-3 py-3.5 text-center tabular-nums">
                                  <span
                                    className={
                                      g.confirmedCount > 0
                                        ? 'font-bold text-[#C8372D]'
                                        : 'text-[#5C655F]'
                                    }
                                  >
                                    {g.confirmedCount} ({g.confirmedRatePct}%)
                                  </span>
                                </td>
                                <td className="px-3 py-3.5 text-center tabular-nums text-[#5C655F]">
                                  {g.suspectedCount + g.unstableCount}
                                </td>
                                <td className="px-3 py-3.5 text-center tabular-nums text-[#1F6F80]">
                                  {g.pendingRetentionCount}
                                </td>
                                <td className="px-3 py-3.5 text-center tabular-nums font-semibold text-[#228055]">
                                  {g.masteredCount}
                                </td>
                                <td className="px-4 py-3.5 text-[13px] text-[#5C655F]">
                                  {g.topMisconceptions.length > 0 ? (
                                    <ul className="space-y-1">
                                      {g.topMisconceptions.map((m) => (
                                        <li key={m.misconceptionId} className="tabular-nums">
                                          {m.labelAr} ({m.count})
                                        </li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <span>—</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}

                {/* ======================== TAB 2: MARK OPEN ANSWERS ======================== */}
                {activeTab === 'marking' && (
                  <section className="space-y-4">
                    <div className="space-y-1">
                      <h2 className="text-[18px] font-bold text-[#14201A]">
                        تصحيح إجابات التحويل والاحتفاظ المفتوحة
                      </h2>
                      <p className="text-[13.5px] text-[#5C655F]">
                        تبقى إجابة التلميذ المفتوحة مؤقّتة حتى يؤكّدها الأستاذ. اعتماد الإجابة يبرمج فحص الاحتفاظ تلقائياً بعد 5 إلى 7 أيام.
                      </p>
                    </div>

                    {overview.pendingOpenAnswers.length === 0 ? (
                      <div className="rounded-lg border border-[#DDD9D0] bg-white p-8 text-center text-[14px] text-[#5C655F]">
                        لا توجد إجابات مفتوحة بانتظار التصحيح في القسم {overview.classId}.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {overview.pendingOpenAnswers.map((entry) => {
                          const key = `${entry.sessionId}:${entry.itemId}`;
                          const isBusy = markingKey === key;
                          return (
                            <article
                              key={key}
                              className="rounded-lg border border-[#DDD9D0] bg-white p-5 space-y-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#5C655F]">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span dir="ltr" className="font-mono font-semibold text-[#14201A]">
                                    {entry.studentPseudoId}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-[#14201A]">
                                    {entry.skillNameAr}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {entry.role === 'retention'
                                      ? 'فحص الاحتفاظ المؤجّل'
                                      : 'مهمة التحويل المستقلة'}
                                  </span>
                                </div>
                                <span className="tabular-nums">
                                  {formatDateTimeAr(entry.submittedAt)}
                                </span>
                              </div>

                              <div className="space-y-3 border-t border-[#DDD9D0] pt-3">
                                <div className="text-[15px] leading-[1.85] text-[#14201A]">
                                  <MathText text={entry.stem} />
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                  <div className="space-y-1">
                                    <p className="text-[12px] font-semibold text-[#5C655F]">
                                      إجابة التلميذ
                                    </p>
                                    <div className="rounded-md border border-[#DDD9D0] bg-[#FAF9F6] p-3 text-[14px] leading-[1.7] text-[#14201A] whitespace-pre-wrap break-words">
                                      {entry.studentAnswer}
                                    </div>
                                  </div>

                                  <div className="space-y-1">
                                    <p className="text-[12px] font-semibold text-[#5C655F]">
                                      الحل المرجعي المتوقّع
                                    </p>
                                    <div className="rounded-md border border-[#DDD9D0] bg-[#FAF9F6] p-3 text-[14px] leading-[1.7] text-[#14201A]">
                                      <MathText text={entry.expectedAnswer} />
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-3 border-t border-[#DDD9D0] pt-3">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleMarkOpenAnswer(entry, true)}
                                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#228055] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#1b6945] disabled:opacity-50"
                                >
                                  <Check className="h-4 w-4" aria-hidden="true" />
                                  <span>اعتماد الإجابة (صحيحة)</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleMarkOpenAnswer(entry, false)}
                                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#C8372D] bg-white px-4 py-2 text-[14px] font-semibold text-[#C8372D] hover:bg-[#C8372D] hover:text-white disabled:opacity-50"
                                >
                                  <X className="h-4 w-4" aria-hidden="true" />
                                  <span>غير كافية (إبقاء الفجوة مؤكّدة)</span>
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* ======================== TAB 3: PILOT LOGS ======================== */}
                {activeTab === 'logs' && (
                  <section className="space-y-4">
                    <div className="space-y-1">
                      <h2 className="text-[18px] font-bold text-[#14201A]">
                        سجل جلسات التجريب للقسم {overview.classId}
                      </h2>
                      <p className="text-[13.5px] text-[#5C655F]">
                        يتضمّن ملف CSV المصدّر المدة المستغرقة، نقطة التوقّف، كل اختيار وخطأ مفاهيمي، درجة الثقة، ونتائج فحص الاحتفاظ برموز مستعارة دون أي أسماء.
                      </p>
                    </div>

                    {overview.sessions.length === 0 ? (
                      <p className="rounded-lg border border-[#DDD9D0] bg-white p-6 text-[14px] text-[#5C655F]">
                        لا توجد جلسات مسجّلة لهذا القسم بعد.
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-[#DDD9D0] bg-white">
                        <table className="w-full border-collapse text-right text-[13.5px]">
                          <thead>
                            <tr className="border-b border-[#DDD9D0] bg-[#FAF9F6] text-[12px] font-semibold text-[#5C655F]">
                              <th className="px-4 py-3">الرمز المستعار</th>
                              <th className="px-3 py-3 text-center">الأسئلة</th>
                              <th className="px-3 py-3 text-center">المدة</th>
                              <th className="px-3 py-3">الحالة / نقطة التوقّف</th>
                              <th className="px-3 py-3 text-center">الفجوات المؤكّدة</th>
                              <th className="px-3 py-3 text-center">فحص الاحتفاظ</th>
                              <th className="px-4 py-3">آخر تحديث</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#DDD9D0] tabular-nums">
                            {overview.sessions.map((s) => (
                              <tr key={s.sessionId}>
                                <td className="px-4 py-3">
                                  <div dir="ltr" className="font-mono font-semibold text-[#14201A] text-right">
                                    {s.studentPseudoId}
                                  </div>
                                  <div dir="ltr" className="font-mono text-[11px] text-[#5C655F] text-right">
                                    {s.sessionId}
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-center">{s.itemsServed}</td>
                                <td className="px-3 py-3 text-center">
                                  {formatDurationAr(s.elapsedMs)}
                                </td>
                                <td className="px-3 py-3">
                                  <span
                                    className={
                                      s.completed
                                        ? 'font-medium text-[#228055]'
                                        : 'font-medium text-[#C8372D]'
                                    }
                                  >
                                    {stopReasonLabelAr(s.stopReason)}
                                  </span>
                                  {!s.completed && s.dropOffItemIndex !== null && (
                                    <span className="block text-[12px] text-[#5C655F]">
                                      عند السؤال {s.dropOffItemIndex}
                                      {s.dropOffSkillId ? ` (${s.dropOffSkillId})` : ''}
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-3 text-center font-semibold text-[#14201A]">
                                  {s.confirmedGaps.length}
                                </td>
                                <td className="px-3 py-3 text-center">
                                  {s.retentionCheckedCount > 0
                                    ? `${s.retentionPassedCount}/${s.retentionCheckedCount} ناجح`
                                    : '—'}
                                </td>
                                <td className="px-4 py-3 text-[12px] text-[#5C655F]">
                                  {formatDateTimeAr(s.updatedAt)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}
              </>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
};
