import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  KeyRound,
  Link2,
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
    accentHex: '#25788C',
    badgeCls:
      'border-[#25788C] bg-[#E5F3F6] text-[#1B5E6F] dark:border-[#62C3D8] dark:bg-[#132933] dark:text-[#62C3D8]',
    linkCls:
      'border-[#25788C] bg-[#E5F3F6] text-[#1B5E6F] hover:bg-[#25788C] hover:text-white dark:border-[#62C3D8] dark:bg-[#132933] dark:text-[#62C3D8]',
    chapters: TEXTBOOK_4AM_CHAPTERS,
  },
  {
    scope: 'textbook_1as',
    shortLabel: '1AS',
    fullLabel: 'كتاب 1AS (ج.م علوم وتكنولوجيا)',
    routeSlug: 'textbook-1as',
    unitLabel: 'أبواب',
    accentHex: '#2D6A4F',
    badgeCls:
      'border-[#2D6A4F] bg-[#D7EED8] text-[#1B4332] dark:border-[#6EE7B7] dark:bg-[#143528] dark:text-[#6EE7B7]',
    linkCls:
      'border-[#2D6A4F] bg-[#D7EED8] text-[#1B4332] hover:bg-[#2D6A4F] hover:text-white dark:border-[#6EE7B7] dark:bg-[#143528] dark:text-[#6EE7B7]',
    chapters: TEXTBOOK_1AS_CHAPTERS,
  },
  {
    scope: 'textbook_2as',
    shortLabel: '2AS',
    fullLabel: 'كتاب 2AS (ع.ت · ر · ت.ر)',
    routeSlug: 'textbook-2as',
    unitLabel: 'محوراً',
    accentHex: '#1E7A4C',
    badgeCls:
      'border-[#1E7A4C] bg-[#DCECE8] text-[#155736] dark:border-[#6EE7B7] dark:bg-[#143528] dark:text-[#6EE7B7]',
    linkCls:
      'border-[#1E7A4C] bg-[#DCECE8] text-[#155736] hover:bg-[#1E7A4C] hover:text-white dark:border-[#6EE7B7] dark:bg-[#143528] dark:text-[#6EE7B7]',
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

  const buildInviteUrl = (g: GrantRecord, routeSlug: BookMeta['routeSlug']) =>
    `${window.location.origin}/#${routeSlug}?key=${encodeURIComponent(g.inviteToken)}`;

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

  return (
    <div
      dir="rtl"
      className="mx-auto max-w-5xl space-y-6 px-5 py-6 text-[#1B1B1A] dark:text-[#F1EFEA]"
      style={{ fontFamily: "'IBM Plex Sans Arabic', 'Cairo', 'Tahoma', sans-serif" }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D4D1C7] pb-4 dark:border-[#232732]">
        <div>
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#25788C] dark:text-[#62C3D8]" />
            <h1 className="text-xl font-extrabold tracking-tight">
              إدارة صلاحيات الأساتذة — الكتب الرقمية (4AM / 1AS / 2AS)
            </h1>
          </div>
          <p className="mt-1 text-xs text-[#5C5A54] dark:text-[#9BA5BE]">
            رمز واحد لكل أستاذ يفتح جميع الكتب المخصّصة له، مع تحكم مستقل في أبواب كل كتاب وإمكانية التعديل في أي وقت دون تكرار السجل.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {storageMode && (
            <span className="border border-[#D4D1C7] bg-[#FAF9F5] px-2.5 py-1 text-[11px] font-bold text-[#5C5A54] dark:border-[#232732] dark:bg-[#14171F] dark:text-[#9BA5BE]">
              التخزين: {storageMode === 'redis' ? 'Upstash Redis' : storageMode}
            </span>
          )}
          <button
            type="button"
            onClick={() => void fetchGrants()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 border border-[#B8B4A8] bg-white px-3 py-1.5 text-xs font-bold text-[#1B1B1A] hover:bg-[#F1EEE6] disabled:opacity-50 dark:border-[#334155] dark:bg-[#151A2C] dark:text-[#F1EFEA]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {/* Create / Edit Teacher Form */}
      <form
        onSubmit={handleSubmit}
        className={`border p-5 ${
          editingGrantId
            ? 'border-[#25788C] bg-[#F5FAFB] dark:border-[#62C3D8] dark:bg-[#121D24]'
            : 'border-[#D4D1C7] bg-white dark:border-[#232732] dark:bg-[#14171F]'
        }`}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {editingGrantId ? (
              <Pencil className="h-4 w-4 text-[#25788C] dark:text-[#62C3D8]" />
            ) : (
              <UserPlus className="h-4 w-4 text-[#25788C] dark:text-[#62C3D8]" />
            )}
            <h2 className="text-sm font-extrabold">
              {editingGrantId
                ? `تعديل صلاحيات الأستاذ: ${teacherName} (بنفس الرمز الحالي)`
                : 'منح صلاحية جديدة لأستاذ'}
            </h2>
          </div>
          {editingGrantId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 border border-[#B8B4A8] bg-white px-2.5 py-1 text-xs font-bold hover:bg-[#F1EEE6] dark:border-[#334155] dark:bg-[#151A2C]"
            >
              <X className="h-3.5 w-3.5" />
              <span>إلغاء التعديل</span>
            </button>
          )}
        </div>

        {/* Row 1: Identity + Expiry + Devices */}
        <div className="grid gap-3 md:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#4C4B47] dark:text-[#9BA5BE]">
              اسم الأستاذ *
            </label>
            <input
              type="text"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              placeholder="مثال: الأستاذ كريم بن علي"
              className="w-full border border-[#B8B4A8] bg-[#FAF9F5] px-3 py-2 text-xs font-semibold focus:border-[#25788C] focus:outline-none dark:border-[#334155] dark:bg-[#10131A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#4C4B47] dark:text-[#9BA5BE]">
              المؤسسة / ملاحظة (اختياري)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثال: ثانوية الأمير عبد القادر"
              className="w-full border border-[#B8B4A8] bg-[#FAF9F5] px-3 py-2 text-xs focus:border-[#25788C] focus:outline-none dark:border-[#334155] dark:bg-[#10131A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#4C4B47] dark:text-[#9BA5BE]">
              مدة الصلاحية
            </label>
            <select
              value={expiryPreset}
              onChange={(e) => setExpiryPreset(e.target.value as 'keep' | '7' | '30' | '90' | 'never')}
              className="w-full border border-[#B8B4A8] bg-[#FAF9F5] px-3 py-2 text-xs font-semibold focus:border-[#25788C] focus:outline-none dark:border-[#334155] dark:bg-[#10131A]"
            >
              {editingGrantId && <option value="keep">الإبقاء على التاريخ الحالي</option>}
              <option value="7">7 أيام</option>
              <option value="30">30 يوماً</option>
              <option value="90">90 يوماً</option>
              <option value="never">دائم (بلا انتهاء)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#4C4B47] dark:text-[#9BA5BE]">
              الحد الأقصى للأجهزة
            </label>
            <select
              value={maxDevicesPreset}
              onChange={(e) => setMaxDevicesPreset(e.target.value as '1' | '2' | '3' | 'unlimited')}
              className="w-full border border-[#B8B4A8] bg-[#FAF9F5] px-3 py-2 text-xs font-semibold focus:border-[#25788C] focus:outline-none dark:border-[#334155] dark:bg-[#10131A]"
            >
              <option value="1">جهاز واحد (1)</option>
              <option value="2">جهازان — هاتف وحاسوب (2)</option>
              <option value="3">3 أجهزة</option>
              <option value="unlimited">غير محدود</option>
            </select>
          </div>
        </div>

        {/* Row 2: Per-Book Permissions (Multi-Textbook!) */}
        <div className="mt-4 border-t border-[#E5E2D9] pt-4 dark:border-[#232732]">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-extrabold text-[#1B1B1A] dark:text-[#F1EFEA]">
              <BookOpen className="h-3.5 w-3.5 text-[#25788C] dark:text-[#62C3D8]" />
              <span>الكتب المسموحة للأستاذ (يمكن اختيار أكثر من كتاب وتحديد أبواب كل كتاب بشكل مستقل):</span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#D4D1C7] bg-[#FAF9F5] px-2.5 py-1 text-xs font-bold dark:border-[#334155] dark:bg-[#10131A]">
                <input
                  type="checkbox"
                  checked={allowDiagnostic}
                  onChange={(e) => setAllowDiagnostic(e.target.checked)}
                  style={{ accentColor: '#25788C' }}
                />
                <span>التشخيص والورقة A4 + التصحيح</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#D4D1C7] bg-[#FAF9F5] px-2.5 py-1 text-xs font-bold dark:border-[#334155] dark:bg-[#10131A]">
                <input
                  type="checkbox"
                  checked={allowQaReview}
                  onChange={(e) => setAllowQaReview(e.target.checked)}
                  style={{ accentColor: '#2D6A4F' }}
                />
                <span>تحكيم ومراجعة التمارين قبل النشر</span>
              </label>
            </div>
          </div>

          <div className="space-y-2.5">
            {BOOK_CATALOG.map((meta) => {
              const st = booksState[meta.scope];
              return (
                <div
                  key={meta.scope}
                  className={`border p-3 transition-colors ${
                    st.enabled
                      ? 'border-[#25788C]/60 bg-[#FAF9F5] dark:border-[#62C3D8]/50 dark:bg-[#101620]'
                      : 'border-[#E5E2D9] bg-white opacity-75 dark:border-[#232732] dark:bg-[#14171F]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-extrabold">
                      <input
                        type="checkbox"
                        checked={st.enabled}
                        onChange={() => toggleBookEnabled(meta.scope)}
                        style={{ accentColor: meta.accentHex }}
                      />
                      <span className={`border px-1.5 py-0.5 font-mono text-[10.5px] font-bold ${meta.badgeCls}`}>
                        {meta.shortLabel}
                      </span>
                      <span>{meta.fullLabel}</span>
                    </label>

                    {st.enabled && (
                      <div className="flex items-center gap-3 text-xs">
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
                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#E5E2D9] pt-2.5 dark:border-[#232732]">
                      {meta.chapters.map((ch) => {
                        const checked = st.selectedChapters.includes(ch.chapterNumber);
                        return (
                          <button
                            key={ch.chapterNumber}
                            type="button"
                            onClick={() => toggleBookChapter(meta.scope, ch.chapterNumber)}
                            className={`border px-2 py-1 text-[11px] font-bold transition-colors ${
                              checked
                                ? 'border-[#25788C] bg-[#E5F3F6] text-[#1B5E6F] dark:border-[#62C3D8] dark:bg-[#132933] dark:text-[#62C3D8]'
                                : 'border-[#D4D1C7] bg-white text-[#5C5A54] hover:border-[#25788C] dark:border-[#2A3142] dark:bg-[#14171F] dark:text-[#9BA5BE]'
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
          <div className="mt-3 border border-[#C83E2B] bg-[#FDECE9] px-3 py-2 text-xs font-bold text-[#9E2D1E] dark:border-[#FCA5A5] dark:bg-[#2E1515] dark:text-[#FCA5A5]">
            {error}
          </div>
        )}

        <div className="mt-4 flex items-center gap-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 border border-[#25788C] bg-[#25788C] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1D6375] disabled:opacity-50 dark:border-[#62C3D8] dark:bg-[#62C3D8] dark:text-[#0E1117]"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : editingGrantId ? (
              <Save className="h-3.5 w-3.5" />
            ) : (
              <UserPlus className="h-3.5 w-3.5" />
            )}
            <span>
              {editingGrantId ? 'حفظ التعديلات على نفس الرمز' : 'إنشاء رمز وروابط الدعوة'}
            </span>
          </button>
        </div>
      </form>

      {/* Grants Table */}
      <div className="border border-[#D4D1C7] bg-white dark:border-[#232732] dark:bg-[#14171F]">
        <div className="border-b border-[#D4D1C7] px-4 py-3 text-xs font-extrabold dark:border-[#232732]">
          الأساتذة المصرّح لهم ({grants.length})
        </div>

        {loading && grants.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#5C5A54]">جاري التحميل...</div>
        ) : grants.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#5C5A54]">
            لا يوجد أساتذة مضافون بعد. أنشئ أول رمز دعوة من النموذج أعلاه.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-[#D4D1C7] bg-[#FAF9F5] text-[11px] text-[#5C5A54] dark:border-[#232732] dark:bg-[#10131A] dark:text-[#9BA5BE]">
                  <th className="px-3.5 py-2.5 font-bold">الأستاذ</th>
                  <th className="px-3.5 py-2.5 font-bold">الرمز والروابط المباشرة</th>
                  <th className="px-3.5 py-2.5 font-bold">الكتب والأبواب</th>
                  <th className="px-3.5 py-2.5 font-bold">الحالة والصلاحية</th>
                  <th className="px-3.5 py-2.5 font-bold">سجل الدخول</th>
                  <th className="px-3.5 py-2.5 font-bold">التحكم</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5DC] dark:divide-[#1F2430]">
                {grants.map((g) => {
                  const scopes = g.scopes && g.scopes.length > 0 ? g.scopes : (['textbook_4am'] as TeacherAccessScope[]);
                  const activeBooks = BOOK_CATALOG.filter((b) => scopes.includes(b.scope));
                  const statusLabel = !g.active ? 'موقوف' : g.expired ? 'منتهي' : 'نشط';
                  const statusCls = !g.active
                    ? 'border-[#C83E2B] bg-[#FDECE9] text-[#9E2D1E] dark:border-[#FCA5A5] dark:bg-[#2E1515] dark:text-[#FCA5A5]'
                    : g.expired
                      ? 'border-[#B87314] bg-[#FDF5E6] text-[#8A540E] dark:border-[#FCD34D] dark:bg-[#2B2210] dark:text-[#FCD34D]'
                      : 'border-[#2D6A4F] bg-[#D7EED8] text-[#1B4332] dark:border-[#6EE7B7] dark:bg-[#143528] dark:text-[#6EE7B7]';

                  return (
                    <tr
                      key={g.id}
                      className={
                        editingGrantId === g.id
                          ? 'bg-[#E5F3F6]/45 dark:bg-[#132933]/50'
                          : 'hover:bg-[#FAF9F5] dark:hover:bg-[#191D27]'
                      }
                    >
                      <td className="px-3.5 py-3">
                        <div className="font-extrabold">{g.teacherName}</div>
                        {g.note && (
                          <div className="mt-0.5 text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
                            {g.note}
                          </div>
                        )}
                      </td>

                      <td className="px-3.5 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <code
                            dir="ltr"
                            className="border border-[#D4D1C7] bg-[#FAF9F5] px-2 py-0.5 font-mono text-[11.5px] font-bold dark:border-[#334155] dark:bg-[#10131A]"
                          >
                            {g.code}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyText(g.code, `${g.id}-code`)}
                            className="inline-flex items-center gap-1 border border-[#D4D1C7] bg-white px-2 py-0.5 text-[11px] font-bold hover:bg-[#F1EEE6] dark:border-[#334155] dark:bg-[#151A2C]"
                          >
                            {copiedId === `${g.id}-code` ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                            <span>{copiedId === `${g.id}-code` ? 'تم' : 'الرمز'}</span>
                          </button>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {activeBooks.map((meta) => (
                            <button
                              key={meta.scope}
                              type="button"
                              onClick={() => copyText(buildInviteUrl(g, meta.routeSlug), `${g.id}-${meta.scope}`)}
                              className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] font-bold ${meta.linkCls}`}
                              title={`نسخ رابط الدعوة المباشر لكتاب ${meta.shortLabel}`}
                            >
                              {copiedId === `${g.id}-${meta.scope}` ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                <Link2 className="h-3 w-3" />
                              )}
                              <span>
                                {copiedId === `${g.id}-${meta.scope}` ? 'تم النسخ' : `رابط ${meta.shortLabel}`}
                              </span>
                            </button>
                          ))}
                        </div>
                      </td>

                      <td className="px-3.5 py-3 text-[11px]">
                        <div className="space-y-1">
                          {activeBooks.map((meta) => (
                            <div key={meta.scope} className="flex items-center gap-1.5">
                              <span className={`inline-block border px-1.5 py-0.5 font-mono text-[10px] font-bold ${meta.badgeCls}`}>
                                {meta.shortLabel}
                              </span>
                              <span className="text-[#4C4B47] dark:text-[#9BA5BE]">
                                {getBookChapterSummary(g, meta).replace(`${meta.shortLabel}: `, '')}
                              </span>
                            </div>
                          ))}
                          {scopes.includes('diagnostic') && (
                            <span className="inline-block border border-[#25788C] bg-[#E5F3F6] px-1.5 py-0.5 text-[10px] font-bold text-[#1B5E6F] dark:border-[#62C3D8] dark:bg-[#132933] dark:text-[#62C3D8]">
                              + التشخيص والورقة A4
                            </span>
                          )}
                          {scopes.includes('qa_review') && (
                            <span className="inline-block border border-[#2D6A4F] bg-[#D7EED8] px-1.5 py-0.5 text-[10px] font-bold text-[#1B4332] dark:border-[#6EE7B7] dark:bg-[#143528] dark:text-[#6EE7B7]">
                              + تحكيم التمارين
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3.5 py-3">
                        <span className={`inline-block border px-2 py-0.5 text-[11px] font-bold ${statusCls}`}>
                          {statusLabel}
                        </span>
                        <div className="mt-1 text-[10.5px] text-[#75726A] dark:text-[#868B96]">
                          {g.expiresAt
                            ? `ينتهي: ${new Date(g.expiresAt).toLocaleDateString('ar-DZ')}`
                            : 'دائم'}
                        </div>
                      </td>

                      <td className="px-3.5 py-3 text-[11px] text-[#5C5A54] dark:text-[#9BA5BE]">
                        <div>الفتح: {g.accessCount || 0} مرة</div>
                        <div>
                          الأجهزة: {g.boundDevices?.length || 0} / {g.maxDevices ?? '∞'}
                        </div>
                        {g.lastAccessAt && (
                          <div className="mt-0.5 text-[10px]">
                            آخر دخول: {new Date(g.lastAccessAt).toLocaleDateString('ar-DZ')}
                            {g.lastChapter ? ` (الباب ${g.lastChapter})` : ''}
                          </div>
                        )}
                      </td>

                      <td className="px-3.5 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === g.id}
                            onClick={() => startEditGrant(g)}
                            className="inline-flex items-center gap-1 border border-[#25788C] bg-[#E5F3F6] px-2 py-1 text-[11px] font-bold text-[#1B5E6F] hover:bg-[#25788C] hover:text-white dark:border-[#62C3D8] dark:bg-[#132933] dark:text-[#62C3D8]"
                            title="تعديل الكتب والأبواب لهذا الأستاذ دون تغيير رمزه"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>تعديل الكتب</span>
                          </button>
                          {(g.boundDevices?.length || 0) > 0 && (
                            <button
                              type="button"
                              disabled={busyId === g.id}
                              onClick={() => void handleResetDevices(g)}
                              className="border border-[#25788C] bg-white px-2 py-1 text-[11px] font-bold text-[#1B5E6F] hover:bg-[#E5F3F6] dark:border-[#62C3D8] dark:bg-[#151A2C] dark:text-[#62C3D8]"
                            >
                              تصفير الأجهزة
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === g.id}
                            onClick={() => void handleToggleActive(g)}
                            className={`inline-flex items-center gap-1 border px-2 py-1 text-[11px] font-bold ${
                              g.active
                                ? 'border-[#C83E2B] bg-white text-[#9E2D1E] hover:bg-[#FDECE9] dark:border-[#FCA5A5] dark:bg-[#151A2C] dark:text-[#FCA5A5]'
                                : 'border-[#2D6A4F] bg-white text-[#1B4332] hover:bg-[#D7EED8] dark:border-[#6EE7B7] dark:bg-[#151A2C] dark:text-[#6EE7B7]'
                            }`}
                          >
                            <Power className="h-3 w-3" />
                            <span>{g.active ? 'إيقاف' : 'تفعيل'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === g.id}
                            onClick={() => void handleDelete(g)}
                            className="border border-[#D4D1C7] bg-white p-1 text-[#75726A] hover:border-[#C83E2B] hover:text-[#C83E2B] dark:border-[#334155] dark:bg-[#151A2C]"
                            title="حذف"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
