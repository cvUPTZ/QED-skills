import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Loader2,
  Pencil,
  Power,
  RefreshCw,
  Save,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { TEXTBOOK_4AM_CHAPTERS } from '../lib/textbook4amMap';
import { TEXTBOOK_1AS_CHAPTERS } from '../lib/textbook1asMap';
import { TEXTBOOK_2AS_CHAPTERS } from '../lib/textbook2asMap';

type TextbookScope = 'textbook_4am' | 'textbook_1as' | 'textbook_2as';
type TeacherAccessScope = TextbookScope | 'diagnostic' | 'qa_review';
type BookChapterMap = Partial<Record<TextbookScope, number[] | null>>;

interface GrantRecord {
  id: string;
  code: string;
  teacherName: string;
  note: string;
  active: boolean;
  expired: boolean;
  expiresAt: string | null;
  allowedChapters: number[] | null;
  bookChapters?: BookChapterMap;
  scopes?: TeacherAccessScope[];
  maxDevices?: number | null;
  boundDevices?: string[];
  createdAt: string;
  lastAccessAt: string | null;
  lastChapter: number | null;
  accessCount: number;
  inviteToken: string;
}

interface BookMeta {
  scope: TextbookScope;
  shortLabel: string;
  fullLabel: string;
  routeSlug: 'textbook-4am' | 'textbook-1as' | 'textbook-2as';
  unitLabel: string;
  accentHex: string;
  badgeCls: string;
  linkCls: string;
  chapters: Array<{ chapterNumber: number; titleAr: string }>;
}

const BOOK_CATALOG: BookMeta[] = [
  {
    scope: 'textbook_4am',
    shortLabel: '4AM',
    fullLabel: 'كتاب 4AM (الرابعة متوسط)',
    routeSlug: 'textbook-4am',
    unitLabel: 'باباً',
    accentHex: '#34786F',
    badgeCls: 'border-[#34786F] bg-[#E8F3F1] text-[#34786F]',
    linkCls: 'border-[#34786F] bg-[#E8F3F1] text-[#34786F] hover:bg-[#34786F] hover:text-white',
    chapters: TEXTBOOK_4AM_CHAPTERS,
  },
  {
    scope: 'textbook_1as',
    shortLabel: '1AS',
    fullLabel: 'كتاب 1AS (ج.م علوم وتكنولوجيا)',
    routeSlug: 'textbook-1as',
    unitLabel: 'أبواب',
    accentHex: '#47609F',
    badgeCls: 'border-[#47609F] bg-[#EDF0F7] text-[#47609F]',
    linkCls: 'border-[#47609F] bg-[#EDF0F7] text-[#47609F] hover:bg-[#47609F] hover:text-white',
    chapters: TEXTBOOK_1AS_CHAPTERS,
  },
  {
    scope: 'textbook_2as',
    shortLabel: '2AS',
    fullLabel: 'كتاب 2AS (ع.ت · ر · ت.ر)',
    routeSlug: 'textbook-2as',
    unitLabel: 'محوراً',
    accentHex: '#4A7337',
    badgeCls: 'border-[#4A7337] bg-[#EDF3EA] text-[#4A7337]',
    linkCls: 'border-[#4A7337] bg-[#EDF3EA] text-[#4A7337] hover:bg-[#4A7337] hover:text-white',
    chapters: TEXTBOOK_2AS_CHAPTERS,
  },
];

interface BookFormSelection {
  enabled: boolean;
  allChapters: boolean;
  selectedChapters: number[];
}

type BooksFormState = Record<TextbookScope, BookFormSelection>;

const DEFAULT_BOOKS_STATE: BooksFormState = {
  textbook_4am: { enabled: true, allChapters: true, selectedChapters: [1, 2, 3] },
  textbook_1as: { enabled: false, allChapters: true, selectedChapters: [1, 2, 3] },
  textbook_2as: { enabled: false, allChapters: true, selectedChapters: [1, 2, 3] },
};

interface TextbookAccessManagerProps {
  educatorToken: string;
}

export const TextbookAccessManager: React.FC<TextbookAccessManagerProps> = ({ educatorToken }) => {
  const [grants, setGrants] = useState<GrantRecord[]>([]);
  const [storageMode, setStorageMode] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Unified Create / Edit Teacher Form State
  const [editingGrantId, setEditingGrantId] = useState<string | null>(null);
  const [teacherName, setTeacherName] = useState('');
  const [note, setNote] = useState('');
  const [expiryPreset, setExpiryPreset] = useState<'keep' | '7' | '30' | '90' | 'never'>('30');
  const [booksState, setBooksState] = useState<BooksFormState>(DEFAULT_BOOKS_STATE);
  const [allowDiagnostic, setAllowDiagnostic] = useState(true);
  const [allowQaReview, setAllowQaReview] = useState(true);
  const [maxDevicesPreset, setMaxDevicesPreset] = useState<'1' | '2' | '3' | 'unlimited'>('2');
  const [saving, setSaving] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchGrants = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/educator/textbook-access', {
        headers: { Authorization: `Bearer ${educatorToken}` },
      });
      const data = (await res.json().catch(() => ({}))) as {
        grants?: GrantRecord[];
        storageMode?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || 'تعذّر تحميل قائمة الصلاحيات.');
        return;
      }
      setGrants(Array.isArray(data.grants) ? data.grants : []);
      setStorageMode(data.storageMode || '');
    } catch {
      setError('تعذّر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  }, [educatorToken]);

  useEffect(() => {
    void fetchGrants();
  }, [fetchGrants]);

  const resetForm = () => {
    setEditingGrantId(null);
    setTeacherName('');
    setNote('');
    setExpiryPreset('30');
    setBooksState(DEFAULT_BOOKS_STATE);
    setAllowDiagnostic(true);
    setAllowQaReview(true);
    setMaxDevicesPreset('2');
    setError(null);
  };

  const startEditGrant = (g: GrantRecord) => {
    const scopes = g.scopes && g.scopes.length > 0 ? g.scopes : (['textbook_4am'] as TeacherAccessScope[]);
    const nextBooks: BooksFormState = {
      textbook_4am: { enabled: false, allChapters: true, selectedChapters: [1, 2, 3] },
      textbook_1as: { enabled: false, allChapters: true, selectedChapters: [1, 2, 3] },
      textbook_2as: { enabled: false, allChapters: true, selectedChapters: [1, 2, 3] },
    };
    for (const meta of BOOK_CATALOG) {
      const enabled = scopes.includes(meta.scope);
      const perBook =
        g.bookChapters && Object.prototype.hasOwnProperty.call(g.bookChapters, meta.scope)
          ? g.bookChapters[meta.scope]
          : g.allowedChapters;
      const isSubset = Array.isArray(perBook) && perBook.length > 0;
      nextBooks[meta.scope] = {
        enabled,
        allChapters: !isSubset,
        selectedChapters: isSubset ? perBook : [1, 2, 3],
      };
    }
    setEditingGrantId(g.id);
    setTeacherName(g.teacherName);
    setNote(g.note || '');
    setExpiryPreset('keep');
    setBooksState(nextBooks);
    setAllowDiagnostic(scopes.includes('diagnostic'));
    setAllowQaReview(scopes.includes('qa_review') || scopes.includes('diagnostic'));
    setMaxDevicesPreset(
      g.maxDevices === null
        ? 'unlimited'
        : g.maxDevices === 1 || g.maxDevices === 2 || g.maxDevices === 3
          ? String(g.maxDevices) as '1' | '2' | '3'
          : '2'
    );
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleBookEnabled = (scope: TextbookScope) => {
    setBooksState((prev) => ({
      ...prev,
      [scope]: { ...prev[scope], enabled: !prev[scope].enabled },
    }));
  };

  const setBookAllChapters = (scope: TextbookScope, all: boolean) => {
    setBooksState((prev) => ({
      ...prev,
      [scope]: { ...prev[scope], allChapters: all },
    }));
  };

  const toggleBookChapter = (scope: TextbookScope, chNum: number) => {
    setBooksState((prev) => {
      const curr = prev[scope].selectedChapters;
      const next = curr.includes(chNum)
        ? curr.filter((n) => n !== chNum)
        : [...curr, chNum].sort((a, b) => a - b);
      return {
        ...prev,
        [scope]: { ...prev[scope], selectedChapters: next },
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherName.trim()) {
      setError('يُرجى إدخال اسم الأستاذ.');
      return;
    }

    const enabledBooks = BOOK_CATALOG.filter((b) => booksState[b.scope].enabled);
    if (enabledBooks.length === 0) {
      setError('اختر كتاباً واحداً على الأقل (4AM أو 1AS أو 2AS).');
      return;
    }

    const bookChapters: BookChapterMap = {};
    for (const b of enabledBooks) {
      const st = booksState[b.scope];
      if (!st.allChapters && st.selectedChapters.length === 0) {
        setError(`اختر باباً واحداً على الأقل في ${b.shortLabel} أو فعّل «كل الكتاب».`);
        return;
      }
      bookChapters[b.scope] = st.allChapters ? null : st.selectedChapters;
    }

    const scopes: TeacherAccessScope[] = enabledBooks.map((b) => b.scope);
    if (allowDiagnostic) scopes.push('diagnostic');
    if (allowQaReview) scopes.push('qa_review');

    const maxDevices = maxDevicesPreset === 'unlimited' ? null : Number(maxDevicesPreset);

    setSaving(true);
    setError(null);
    try {
      if (editingGrantId) {
        const body: Record<string, unknown> = {
          teacherName: teacherName.trim(),
          note: note.trim(),
          scopes,
          bookChapters,
          allowedChapters: null,
          maxDevices,
        };
        if (expiryPreset !== 'keep') {
          body.expiresInDays = expiryPreset === 'never' ? null : Number(expiryPreset);
        }
        const res = await fetch(`/api/educator/textbook-access/${encodeURIComponent(editingGrantId)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${educatorToken}`,
          },
          body: JSON.stringify(body),
        });
        const data = (await res.json().catch(() => ({}))) as { grant?: GrantRecord; error?: string };
        if (!res.ok || !data.grant) {
          setError(data.error || 'تعذّر تحديث صلاحيات الأستاذ.');
          return;
        }
        setGrants((prev) => prev.map((g) => (g.id === editingGrantId ? data.grant! : g)));
        resetForm();
      } else {
        const res = await fetch('/api/educator/textbook-access', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${educatorToken}`,
          },
          body: JSON.stringify({
            teacherName: teacherName.trim(),
            note: note.trim(),
            expiresInDays: expiryPreset === 'never' || expiryPreset === 'keep' ? null : Number(expiryPreset),
            allowedChapters: null,
            bookChapters,
            scopes,
            maxDevices,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as { grant?: GrantRecord; error?: string };
        if (!res.ok || !data.grant) {
          setError(data.error || 'تعذّر إنشاء صلاحية الدخول.');
          return;
        }
        setGrants((prev) => [data.grant!, ...prev]);
        resetForm();
      }
    } catch {
      setError('تعذّر الاتصال بالخادم.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (g: GrantRecord) => {
    setBusyId(g.id);
    try {
      const res = await fetch(`/api/educator/textbook-access/${encodeURIComponent(g.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${educatorToken}`,
        },
        body: JSON.stringify({ active: !g.active }),
      });
      const data = (await res.json().catch(() => ({}))) as { grant?: GrantRecord };
      if (res.ok && data.grant) {
        setGrants((prev) => prev.map((item) => (item.id === g.id ? data.grant! : item)));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleResetDevices = async (g: GrantRecord) => {
    setBusyId(g.id);
    try {
      const res = await fetch(
        `/api/educator/textbook-access/${encodeURIComponent(g.id)}/reset-devices`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${educatorToken}` },
        }
      );
      const data = (await res.json().catch(() => ({}))) as { grant?: GrantRecord };
      if (res.ok && data.grant) {
        setGrants((prev) => prev.map((item) => (item.id === g.id ? data.grant! : item)));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (g: GrantRecord) => {
    if (!window.confirm(`هل تريد حذف صلاحية الأستاذ «${g.teacherName}» نهائياً؟`)) return;
    setBusyId(g.id);
    try {
      const res = await fetch(`/api/educator/textbook-access/${encodeURIComponent(g.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${educatorToken}` },
      });
      if (res.ok) {
        setGrants((prev) => prev.filter((item) => item.id !== g.id));
        if (editingGrantId === g.id) resetForm();
      }
    } finally {
      setBusyId(null);
    }
  };

  const copyText = (text: string, tag: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedId(tag);
    window.setTimeout(() => setCopiedId((curr) => (curr === tag ? null : curr)), 1800);
  };

  const buildTeacherPortalUrl = () => `${window.location.origin}/#teacher`;

  const getBookChapterSummary = (g: GrantRecord, meta: BookMeta): string => {
    const perBook =
      g.bookChapters && Object.prototype.hasOwnProperty.call(g.bookChapters, meta.scope)
        ? g.bookChapters[meta.scope]
        : g.allowedChapters;
    if (Array.isArray(perBook) && perBook.length > 0) {
      return `${meta.shortLabel}: ${perBook.join('، ')}`;
    }
    return `${meta.shortLabel}: كل الكتاب`;
  };

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'stopped'>('all');
  const shownGrants = grants.filter((g) =>
    statusFilter === 'all' ? true : statusFilter === 'active' ? g.active && !g.expired : !g.active || g.expired
  );

  return (
    <div
      dir="rtl"
      className="w-full bg-[#FAF9F6] lg:grid lg:grid-cols-[minmax(340px,460px)_minmax(0,1fr)] lg:items-start"
      style={{ fontFamily: "'IBM Plex Sans Arabic', 'Tahoma', sans-serif" }}
    >
      {/* Create / Edit Teacher Form (Flat — Zero Boxed Card) */}
      <form
        onSubmit={handleSubmit}
        className={`min-w-0 border-b border-[#DDD9D0] p-5 sm:p-8 lg:min-h-[calc(100vh-56px)] lg:border-b-0 lg:border-e ${
          editingGrantId ? 'bg-[#EBE5DC]' : ''
        }`}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {editingGrantId ? (
              <Pencil className="h-4 w-4 text-[#1F6F80]" />
            ) : (
              <UserPlus className="h-4 w-4 text-[#1F6F80]" />
            )}
            <h2 className="text-xl font-bold text-[#14201A]">
              {editingGrantId
                ? `تعديل صلاحيات الأستاذ: ${teacherName} (بنفس الرمز الحالي)`
                : 'دعوة أستاذ'}
            </h2>
          </div>
          {editingGrantId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 py-1 text-xs font-bold text-[#14201A] hover:bg-[#EBE5DC]"
            >
              <X className="h-3.5 w-3.5" />
              <span>إلغاء التعديل</span>
            </button>
          )}
        </div>

        {/* Row 1: Identity + Expiry + Devices */}
        <div className="grid grid-cols-2 gap-3 [&>*:nth-child(-n+2)]:col-span-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#5C655F]">
              اسم الأستاذ *
            </label>
            <input
              type="text"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              placeholder="مثال: الأستاذ كريم بن علي"
              className="w-full border border-[#DDD9D0] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#5C655F]">
              المؤسسة / ملاحظة (اختياري)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثال: ثانوية الأمير عبد القادر"
              className="w-full border border-[#DDD9D0] bg-[#FFFFFF] px-3 py-2 text-xs text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#5C655F]">
              مدة الصلاحية
            </label>
            <select
              value={expiryPreset}
              onChange={(e) => setExpiryPreset(e.target.value as 'keep' | '7' | '30' | '90' | 'never')}
              className="w-full border border-[#DDD9D0] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
            >
              {editingGrantId && <option value="keep">الإبقاء على التاريخ الحالي</option>}
              <option value="7">7 أيام</option>
              <option value="30">30 يوماً</option>
              <option value="90">90 يوماً</option>
              <option value="never">دائم (بلا انتهاء)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#5C655F]">
              الحد الأقصى للأجهزة
            </label>
            <select
              value={maxDevicesPreset}
              onChange={(e) => setMaxDevicesPreset(e.target.value as '1' | '2' | '3' | 'unlimited')}
              className="w-full border border-[#DDD9D0] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
            >
              <option value="1">جهاز واحد (1)</option>
              <option value="2">جهازان — هاتف وحاسوب (2)</option>
              <option value="3">3 أجهزة</option>
              <option value="unlimited">غير محدود</option>
            </select>
          </div>
        </div>

        {/* Row 2: Per-Book Permissions (Multi-Textbook!) */}
        <div className="mt-4 border-t border-[#DDD9D0] pt-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-extrabold text-[#14201A]">
              <BookOpen className="h-3.5 w-3.5 text-[#1F6F80]" />
              <span>الكتب المسموحة</span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 py-1 text-xs font-bold text-[#14201A]">
                <input
                  type="checkbox"
                  checked={allowDiagnostic}
                  onChange={(e) => setAllowDiagnostic(e.target.checked)}
                  style={{ accentColor: '#1F6F80' }}
                />
                <span>التشخيص والورقة A4 + التصحيح</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 py-1 text-xs font-bold text-[#14201A]">
                <input
                  type="checkbox"
                  checked={allowQaReview}
                  onChange={(e) => setAllowQaReview(e.target.checked)}
                  style={{ accentColor: '#228055' }}
                />
                <span>تحكيم ومراجعة التمارين قبل النشر</span>
              </label>
            </div>
          </div>

          <div className="divide-y divide-[#DDD9D0] border-y border-[#DDD9D0]">
            {BOOK_CATALOG.map((meta) => {
              const st = booksState[meta.scope];
              return (
                <div
                  key={meta.scope}
                  className={`py-2.5 ${st.enabled ? '' : 'opacity-70'}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-extrabold text-[#14201A]">
                      <input
                        type="checkbox"
                        checked={st.enabled}
                        onChange={() => toggleBookEnabled(meta.scope)}
                        style={{ accentColor: meta.accentHex }}
                      />
                      <span className={`border px-1.5 py-0.5 tabular-nums text-[10.5px] font-bold ${meta.badgeCls}`}>
                        <bdi dir="ltr">{meta.shortLabel}</bdi>
                      </span>
                      <span>{meta.fullLabel}</span>
                    </label>

                    {st.enabled && (
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#14201A]">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
                          <input
                            type="radio"
                            name={`ch-mode-${meta.scope}`}
                            checked={st.allChapters}
                            onChange={() => setBookAllChapters(meta.scope, true)}
                            style={{ accentColor: meta.accentHex }}
                          />
                          <span>كل الكتاب ({meta.chapters.length} {meta.unitLabel})</span>
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
                          <input
                            type="radio"
                            name={`ch-mode-${meta.scope}`}
                            checked={!st.allChapters}
                            onChange={() => setBookAllChapters(meta.scope, false)}
                            style={{ accentColor: meta.accentHex }}
                          />
                          <span>أبواب محددة فقط</span>
                        </label>
                      </div>
                    )}
                  </div>

                  {st.enabled && !st.allChapters && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#DDD9D0] pt-2.5">
                      {meta.chapters.map((ch) => {
                        const checked = st.selectedChapters.includes(ch.chapterNumber);
                        return (
                          <button
                            key={ch.chapterNumber}
                            type="button"
                            onClick={() => toggleBookChapter(meta.scope, ch.chapterNumber)}
                            className={`border px-2 py-1 text-[11px] font-bold transition-colors ${
                              checked
                                ? 'border-[#1F6F80] bg-[#EBE5DC] text-[#14201A]'
                                : 'border-[#DDD9D0] bg-[#FFFFFF] text-[#5C655F] hover:border-[#1F6F80]'
                            }`}
                          >
                            {String(ch.chapterNumber).padStart(2, '0')} · {ch.titleAr}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="mt-3 border border-[#C8372D] bg-[#FFFFFF] px-3 py-2 text-xs font-bold text-[#C8372D]">
            {error}
          </div>
        )}

        <div className="mt-4 flex items-center gap-2 [&>button]:w-full [&>button]:justify-center [&>button]:py-3 [&>button]:text-sm">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 border border-[#1F6F80] bg-[#1F6F80] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1F6F80] disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : editingGrantId ? (
              <Save className="h-3.5 w-3.5" />
            ) : (
              <UserPlus className="h-3.5 w-3.5" />
            )}
            <span>
              {editingGrantId ? 'حفظ التعديلات على نفس الرمز' : 'إنشاء رمز الدعوة'}
            </span>
          </button>
        </div>
      </form>

      {/* Teacher codes, grouped by teacher */}
      <section className="min-w-0 p-5 sm:p-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold text-[#14201A]">رموز الأساتذة</h2>
            <button type="button" onClick={() => void fetchGrants()} disabled={loading} title="تحديث" aria-label="تحديث" className="p-1 text-[#5C655F] hover:text-[#1F6F80]">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="flex gap-1.5">
            {([
              ['all', 'الكل', grants.length],
              ['active', 'نشط', grants.filter((g) => g.active && !g.expired).length],
              ['stopped', 'موقوف', grants.filter((g) => !g.active || g.expired).length],
            ] as const).map(([key, label, count]) => (
              <button key={key} type="button" aria-pressed={statusFilter === key} onClick={() => setStatusFilter(key)}
                className={`border border-[#DDD9D0] px-4 py-2 text-xs ${statusFilter === key ? 'bg-[#EBE5DC] font-bold' : 'bg-[#FFFFFF]'}`}>
                {label} ({count})
              </button>
            ))}
          </div>
        </div>

        {loading && grants.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#5C655F]">جاري التحميل...</div>
        ) : grants.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#5C655F]">لا يوجد أساتذة مضافون بعد. أنشئ أول رمز دعوة من النموذج.</div>
        ) : (
          Array.from(new Set<string>(shownGrants.map((g) => g.teacherName))).map((name) => (
            <div key={name} className="mb-3 border border-[#DDD9D0]">
              <div className="border-b border-[#DDD9D0] bg-[#EBE5DC] px-4 py-2.5 text-sm font-bold">{name}</div>
              {shownGrants.filter((g) => g.teacherName === name).map((g) => {
                const scopes = g.scopes && g.scopes.length > 0 ? g.scopes : (['textbook_4am'] as TeacherAccessScope[]);
                const books = BOOK_CATALOG.filter((b) => scopes.includes(b.scope));
                const status = !g.active ? 'موقوف' : g.expired ? 'منتهي' : 'نشط';
                const linkKey = `${g.id}-portal-link`;
                const codeKey = `${g.id}-code`;
                const action = 'text-[#1F6F80] underline disabled:opacity-50';
                return (
                  <div key={g.id} className={`flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-[#DDD9D0] px-4 py-3 text-xs last:border-b-0 ${editingGrantId === g.id ? 'bg-[#EBE5DC]' : ''}`}>
                    <div className="flex items-center gap-2">
                      <bdi dir="ltr" className="text-sm">{g.code.slice(0, g.code.lastIndexOf('-') + 1)}••••</bdi>
                      <button type="button" onClick={() => copyText(g.code, codeKey)} title="نسخ الرمز" aria-label="نسخ الرمز" className="p-1 text-[#5C655F]">
                        {copiedId === codeKey ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                    <div className="min-w-0">
                      {books.map((b) => (
                        <div key={b.scope}><bdi dir="ltr" className="font-bold">{b.shortLabel}</bdi> <span className="text-[#5C655F]">{getBookChapterSummary(g, b).replace(`${b.shortLabel}: `, '')}</span></div>
                      ))}
                      {scopes.includes('diagnostic') && <div className="text-[#5C655F]">+ التشخيص والورقة A4</div>}
                      {scopes.includes('qa_review') && <div className="text-[#5C655F]">+ تحكيم التمارين</div>}
                      {g.note && <div className="text-[#5C655F]">{g.note}</div>}
                    </div>
                    <span className={`text-sm font-bold ${status === 'نشط' ? 'text-[#228055]' : 'text-[#C8372D]'}`}>{status}</span>
                    <div className="text-[11px] text-[#5C655F]">
                      <div>{g.accessCount || 0} مرة، الأجهزة {g.boundDevices?.length || 0} من {g.maxDevices ?? '∞'}</div>
                      <div>{g.expiresAt ? `ينتهي: ${new Date(g.expiresAt).toLocaleDateString('ar-DZ')}` : 'دائم'}</div>
                      {g.lastAccessAt && <div>آخر دخول: {new Date(g.lastAccessAt).toLocaleDateString('ar-DZ')}{g.lastChapter ? ` (الباب ${g.lastChapter})` : ''}</div>}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button type="button" className={action} onClick={() => copyText(buildTeacherPortalUrl(), linkKey)}>{copiedId === linkKey ? 'تم النسخ' : 'نسخ الرابط'}</button>
                      <button type="button" className={action} disabled={busyId === g.id} onClick={() => startEditGrant(g)}>تعديل</button>
                      <button type="button" className={action} disabled={busyId === g.id} onClick={() => void handleToggleActive(g)}>{g.active ? 'إيقاف' : 'تفعيل'}</button>
                      {(g.boundDevices?.length || 0) > 0 && (
                        <button type="button" className={action} disabled={busyId === g.id} onClick={() => void handleResetDevices(g)}>تصفير الأجهزة</button>
                      )}
                      <button type="button" title="حذف" aria-label="حذف" disabled={busyId === g.id} onClick={() => void handleDelete(g)} className="p-1 text-[#5C655F] hover:text-[#C8372D]">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </section>
    </div>
  );
};
