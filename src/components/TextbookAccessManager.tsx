import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Link2,
  Loader2,
  Power,
  RefreshCw,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { TEXTBOOK_4AM_CHAPTERS } from '../lib/textbook4amMap';
import { TEXTBOOK_1AS_CHAPTERS } from '../lib/textbook1asMap';
import { TEXTBOOK_2AS_CHAPTERS } from '../lib/textbook2asMap';

interface GrantRecord {
  id: string;
  code: string;
  teacherName: string;
  note: string;
  active: boolean;
  expired: boolean;
  expiresAt: string | null;
  allowedChapters: number[] | null;
  scopes?: Array<'textbook_4am' | 'textbook_1as' | 'textbook_2as' | 'diagnostic'>;
  maxDevices?: number | null;
  boundDevices?: string[];
  createdAt: string;
  lastAccessAt: string | null;
  lastChapter: number | null;
  accessCount: number;
  inviteToken: string;
}

interface TextbookAccessManagerProps {
  educatorToken: string;
}

export const TextbookAccessManager: React.FC<TextbookAccessManagerProps> = ({ educatorToken }) => {
  const [grants, setGrants] = useState<GrantRecord[]>([]);
  const [storageMode, setStorageMode] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Create form state
  const [teacherName, setTeacherName] = useState('');
  const [note, setNote] = useState('');
  const [expiryPreset, setExpiryPreset] = useState<'7' | '30' | '90' | 'never'>('30');
  const [allow4am, setAllow4am] = useState(true);
  const [allow1as, setAllow1as] = useState(false);
  const [allow2as, setAllow2as] = useState(false);
  const [allowDiagnostic, setAllowDiagnostic] = useState(true);
  const [maxDevicesPreset, setMaxDevicesPreset] = useState<'1' | '2' | '3' | 'unlimited'>('2');
  const [allChapters, setAllChapters] = useState(true);
  const [selectedChapters, setSelectedChapters] = useState<number[]>([1, 2, 3]);
  const [creating, setCreating] = useState(false);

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

  const handleToggleChapter = (num: number) => {
    setSelectedChapters((prev) =>
      prev.includes(num) ? prev.filter((n) => n !== num) : [...prev, num].sort((a, b) => a - b)
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherName.trim()) {
      setError('يُرجى إدخال اسم الأستاذ.');
      return;
    }
    if (!allow4am && !allow1as && !allow2as) {
      setError('اختر كتاباً واحداً على الأقل (4AM أو 1AS أو 2AS).');
      return;
    }
    const effectiveChapters =
      allow1as && !allow4am && !allow2as
        ? selectedChapters.filter((n) => n >= 1 && n <= 9)
        : selectedChapters;
    if (!allChapters && effectiveChapters.length === 0) {
      setError('اختر باباً واحداً على الأقل أو فعّل «كل الأبواب».');
      return;
    }
    const scopes: Array<'textbook_4am' | 'textbook_1as' | 'textbook_2as' | 'diagnostic'> = [];
    if (allow4am) scopes.push('textbook_4am');
    if (allow1as) scopes.push('textbook_1as');
    if (allow2as) scopes.push('textbook_2as');
    if (allowDiagnostic) scopes.push('diagnostic');
    setCreating(true);
    setError(null);
    try {
      const res = await fetch('/api/educator/textbook-access', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${educatorToken}`,
        },
        body: JSON.stringify({
          teacherName: teacherName.trim(),
          note: note.trim(),
          expiresInDays: expiryPreset === 'never' ? null : Number(expiryPreset),
          allowedChapters: allChapters ? null : effectiveChapters,
          scopes,
          maxDevices: maxDevicesPreset === 'unlimited' ? null : Number(maxDevicesPreset),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        grant?: GrantRecord;
        error?: string;
      };
      if (!res.ok || !data.grant) {
        setError(data.error || 'تعذّر إنشاء الصلاحية.');
        return;
      }
      setGrants((prev) => [data.grant!, ...prev]);
      setTeacherName('');
      setNote('');
    } catch {
      setError('تعذّر الاتصال بالخادم.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (grant: GrantRecord) => {
    setBusyId(grant.id);
    try {
      const res = await fetch(`/api/educator/textbook-access/${encodeURIComponent(grant.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${educatorToken}`,
        },
        body: JSON.stringify({ active: !grant.active }),
      });
      const data = (await res.json().catch(() => ({}))) as { grant?: GrantRecord };
      if (res.ok && data.grant) {
        setGrants((prev) => prev.map((g) => (g.id === grant.id ? data.grant! : g)));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (grant: GrantRecord) => {
    setBusyId(grant.id);
    try {
      const res = await fetch(`/api/educator/textbook-access/${encodeURIComponent(grant.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${educatorToken}` },
      });
      if (res.ok) {
        setGrants((prev) => prev.filter((g) => g.id !== grant.id));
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

  const buildInviteUrl = (g: GrantRecord, book: '4am' | '1as' | '2as' = '4am') =>
    `${window.location.origin}/#${book === '2as' ? 'textbook-2as' : book === '1as' ? 'textbook-1as' : 'textbook-4am'}?key=${encodeURIComponent(g.inviteToken)}`;

  return (
    <div
      dir="rtl"
      className="mx-auto max-w-5xl space-y-6 text-[#1B1B1A] dark:text-[#F1EFEA]"
      style={{ fontFamily: "'Cairo', 'IBM Plex Sans Arabic', 'Tahoma', sans-serif" }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D4D1C7] pb-4 dark:border-[#232732]">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold">
            <KeyRound className="h-5 w-5 text-[#25788C] dark:text-[#62C3D8]" />
            <span>إدارة صلاحيات الأساتذة — الكتب الرقمية (4AM / 1AS)</span>
          </h1>
          <p className="mt-1 text-xs text-[#4C4B47] dark:text-[#9BA5BE]">
            أنشئ رمزاً أو رابط دعوة خاصاً بكل أستاذ، حدّد الأبواب المسموحة ومدة الصلاحية، وأوقفه في أي لحظة.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="border border-[#D4D1C7] bg-[#FAF9F5] px-2.5 py-1 font-semibold text-[#4C4B47] dark:border-[#2A3150] dark:bg-[#12151C] dark:text-[#9BA5BE]">
            التخزين:{' '}
            {storageMode === 'redis'
              ? 'Upstash Redis'
              : storageMode === 'firestore'
                ? 'Firebase Firestore'
                : 'ملف محلي + رموز موقّعة'}
          </span>
          <button
            type="button"
            onClick={() => void fetchGrants()}
            className="inline-flex h-8 items-center gap-1.5 border border-[#B8B4A8] bg-white px-3 font-semibold text-[#1B1B1A] hover:border-[#25788C] hover:text-[#25788C] dark:border-[#334155] dark:bg-[#11172A] dark:text-[#F1EFEA]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="border border-[#C83E2B] bg-[#FCE2DF] px-4 py-2.5 text-xs font-bold text-[#7F1D1D] dark:bg-[#3B1518] dark:text-[#FECACA]"
        >
          {error}
        </div>
      )}

      {/* Create New Teacher Grant */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="border border-[#D4D1C7] bg-white p-5 dark:border-[#232732] dark:bg-[#11172A]"
      >
        <div className="mb-4 flex items-center gap-2 text-sm font-bold">
          <UserPlus className="h-4 w-4 text-[#25788C] dark:text-[#62C3D8]" />
          <span>منح صلاحية جديدة لأستاذ</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#4C4B47] dark:text-[#9BA5BE]">
              اسم الأستاذ *
            </label>
            <input
              type="text"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              placeholder="مثال: الأستاذ كريم بن علي"
              className="h-9 w-full border border-[#B8B4A8] bg-[#FAF9F5] px-3 text-xs focus:border-[#25788C] focus:outline-none dark:border-[#334155] dark:bg-[#151A2C]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#4C4B47] dark:text-[#9BA5BE]">
              المؤسسة / ملاحظة (اختياري)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثال: متوسطة الأمير عبد القادر — وهران"
              className="h-9 w-full border border-[#B8B4A8] bg-[#FAF9F5] px-3 text-xs focus:border-[#25788C] focus:outline-none dark:border-[#334155] dark:bg-[#151A2C]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#4C4B47] dark:text-[#9BA5BE]">
              مدة الصلاحية
            </label>
            <select
              value={expiryPreset}
              onChange={(e) => setExpiryPreset(e.target.value as '7' | '30' | '90' | 'never')}
              className="w-full border border-[#B8B4A8] bg-[#FAF9F5] px-3 py-2 text-xs leading-normal font-semibold focus:border-[#25788C] focus:outline-none dark:border-[#334155] dark:bg-[#151A2C]"
            >
              <option value="7">7 أيام</option>
              <option value="30">30 يوماً</option>
              <option value="90">90 يوماً (فصل كامل)</option>
              <option value="never">دائم (حتى الإيقاف اليدوي)</option>
            </select>
          </div>
        </div>

        {/* Scope & Device Cap Controls */}
        <div className="mt-4 grid gap-3 border-t border-[#E5E2D9] pt-3.5 sm:grid-cols-[1.35fr_0.65fr] dark:border-[#232732]">
          <div className="flex flex-wrap items-center gap-3.5 text-xs">
            <span className="font-bold text-[#4C4B47] dark:text-[#9BA5BE]">الصلاحيات:</span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
              <input
                type="checkbox"
                checked={allow4am}
                onChange={(e) => setAllow4am(e.target.checked)}
                style={{ accentColor: '#25788C' }}
              />
              <span>كتاب 4AM</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
              <input
                type="checkbox"
                checked={allow1as}
                onChange={(e) => setAllow1as(e.target.checked)}
                style={{ accentColor: '#25788C' }}
              />
              <span>كتاب 1AS (ع.ت)</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
              <input
                type="checkbox"
                checked={allow2as}
                onChange={(e) => setAllow2as(e.target.checked)}
                style={{ accentColor: '#1E7A4C' }}
              />
              <span>كتاب 2AS (ع.ت / ر / ت.ر)</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
              <input
                type="checkbox"
                checked={allowDiagnostic}
                onChange={(e) => setAllowDiagnostic(e.target.checked)}
                style={{ accentColor: '#25788C' }}
              />
              <span>التشخيص والورقة A4 + التصحيح</span>
            </label>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label className="shrink-0 font-bold text-[#4C4B47] dark:text-[#9BA5BE]">
              الحد الأقصى للأجهزة:
            </label>
            <select
              value={maxDevicesPreset}
              onChange={(e) => setMaxDevicesPreset(e.target.value as '1' | '2' | '3' | 'unlimited')}
              className="flex-1 border border-[#B8B4A8] bg-[#FAF9F5] px-2.5 py-1.5 text-xs leading-normal font-semibold focus:border-[#25788C] focus:outline-none dark:border-[#334155] dark:bg-[#151A2C]"
            >
              <option value="1">جهاز واحد (1)</option>
              <option value="2">جهازان — هاتف وحاسوب (2)</option>
              <option value="3">3 أجهزة</option>
              <option value="unlimited">غير محدود</option>
            </select>
          </div>
        </div>

        {/* Chapter Restrictions */}
        <div className="mt-4 border-t border-[#E5E2D9] pt-3.5 dark:border-[#232732]">
          {(() => {
            const is1asOnly = allow1as && !allow4am && !allow2as;
            const is2asOnly = allow2as && !allow4am && !allow1as;
            const activeChapters = is1asOnly
              ? TEXTBOOK_1AS_CHAPTERS
              : is2asOnly
                ? TEXTBOOK_2AS_CHAPTERS
                : TEXTBOOK_4AM_CHAPTERS;
            const allLabel = is1asOnly
              ? 'كل الكتاب (9 أبواب)'
              : is2asOnly
                ? 'كل الكتاب (14 محوراً)'
                : (allow1as || allow2as) && allow4am
                  ? 'كل الأبواب المحددة'
                  : 'كل الكتاب (14 باباً)';
            return (
              <>
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <span className="font-bold text-[#4C4B47] dark:text-[#9BA5BE]">الأبواب المسموحة:</span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
                    <input
                      type="radio"
                      checked={allChapters}
                      onChange={() => setAllChapters(true)}
                      style={{ accentColor: '#25788C' }}
                    />
                    <span>{allLabel}</span>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
                    <input
                      type="radio"
                      checked={!allChapters}
                      onChange={() => {
                        setAllChapters(false);
                        if (is1asOnly) {
                          setSelectedChapters((prev) => {
                            const valid = prev.filter((n) => n >= 1 && n <= 9);
                            return valid.length > 0 ? valid : [1, 2, 3];
                          });
                        }
                      }}
                      style={{ accentColor: '#25788C' }}
                    />
                    <span>أبواب محددة فقط</span>
                  </label>
                </div>

                {!allChapters && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {activeChapters.map((ch) => {
                      const on = selectedChapters.includes(ch.chapterNumber);
                      return (
                        <button
                          key={ch.chapterNumber}
                          type="button"
                          onClick={() => handleToggleChapter(ch.chapterNumber)}
                          className={`border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                            on
                              ? 'border-[#25788C] bg-[#E5F3F6] text-[#1B5E6F] dark:border-[#62C3D8] dark:bg-[#62C3D8]/20 dark:text-[#62C3D8]'
                              : 'border-[#D4D1C7] bg-[#FAF9F5] text-[#4C4B47] hover:border-[#25788C] dark:border-[#2A3150] dark:bg-[#151A2C] dark:text-[#9BA5BE]'
                          }`}
                        >
                          {String(ch.chapterNumber).padStart(2, '0')} · {ch.titleAr}
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            );
          })()}
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={creating}
            className="inline-flex h-9 items-center gap-2 bg-[#25788C] px-5 text-xs font-bold text-white transition-colors hover:bg-[#1B5E6F] disabled:opacity-55 dark:bg-[#62C3D8] dark:text-[#11172A]"
          >
            {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
            <span>إنشاء رمز ورابط دعوة</span>
          </button>
        </div>
      </form>

      {/* Active & Revoked Grants Table */}
      <div className="border border-[#D4D1C7] bg-white dark:border-[#232732] dark:bg-[#11172A]">
        <div className="border-b border-[#E5E2D9] px-4 py-3 text-xs font-bold text-[#4C4B47] dark:border-[#232732] dark:text-[#9BA5BE]">
          الأساتذة المصرّح لهم ({grants.length})
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-[#75726A]">جاري التحميل…</div>
        ) : grants.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#75726A]">
            لا توجد صلاحيات مضافة بعد. أنشئ أول دعوة أستاذ من النموذج أعلاه.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-[#D4D1C7] bg-[#FAF9F5] text-[#4C4B47] dark:border-[#232732] dark:bg-[#151A2C] dark:text-[#9BA5BE]">
                  <th className="px-3.5 py-2.5 font-bold">الأستاذ</th>
                  <th className="px-3.5 py-2.5 font-bold">الرمز والرابط</th>
                  <th className="px-3.5 py-2.5 font-bold">الأبواب</th>
                  <th className="px-3.5 py-2.5 font-bold">الحالة والصلاحية</th>
                  <th className="px-3.5 py-2.5 font-bold">سجل الدخول</th>
                  <th className="px-3.5 py-2.5 font-bold">التحكم</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2D9] dark:divide-[#232732]">
                {grants.map((g) => {
                  const statusLabel = !g.active ? 'موقوف' : g.expired ? 'منتهي' : 'نشط';
                  const statusCls = !g.active
                    ? 'border-[#C83E2B] bg-[#FCE2DF] text-[#7F1D1D] dark:bg-[#3B1518] dark:text-[#FECACA]'
                    : g.expired
                      ? 'border-[#B45309] bg-[#F7F2D9] text-[#8A4B08]'
                      : 'border-[#2D6A4F] bg-[#D7EED8] text-[#1B4332] dark:bg-[#143528] dark:text-[#D1FAE5]';

                  return (
                    <tr key={g.id} className="align-middle">
                      <td className="px-3.5 py-3">
                        <div className="font-bold text-[#1B1B1A] dark:text-[#F1EFEA]">
                          {g.teacherName}
                        </div>
                        {g.note && (
                          <div className="mt-0.5 text-[11px] text-[#75726A] dark:text-[#868B96]">
                            {g.note}
                          </div>
                        )}
                      </td>

                      <td className="px-3.5 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <code
                            dir="ltr"
                            className="border border-[#D4D1C7] bg-[#FAF9F5] px-2 py-0.5 font-mono text-[11.5px] font-bold dark:border-[#2A3150] dark:bg-[#151A2C]"
                          >
                            {g.code}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyText(g.code, `${g.id}-code`)}
                            className="inline-flex items-center gap-1 border border-[#D4D1C7] px-2 py-0.5 text-[11px] font-semibold hover:border-[#25788C] hover:text-[#25788C] dark:border-[#2A3150]"
                            title="نسخ الرمز"
                          >
                            {copiedId === `${g.id}-code` ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                            <span>الرمز</span>
                          </button>
                          {(!g.scopes || g.scopes.includes('textbook_4am')) && (
                            <button
                              type="button"
                              onClick={() => copyText(buildInviteUrl(g, '4am'), `${g.id}-link-4am`)}
                              className="inline-flex items-center gap-1 border border-[#25788C] bg-[#E5F3F6] px-2 py-0.5 text-[11px] font-bold text-[#1B5E6F] hover:bg-[#25788C] hover:text-white dark:border-[#62C3D8] dark:bg-[#62C3D8]/15 dark:text-[#62C3D8]"
                              title="نسخ رابط الدعوة المباشر لكتاب 4AM"
                            >
                              {copiedId === `${g.id}-link-4am` ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
                              <span>{copiedId === `${g.id}-link-4am` ? 'تم النسخ' : 'رابط 4AM'}</span>
                            </button>
                          )}
                          {g.scopes?.includes('textbook_1as') && (
                            <button
                              type="button"
                              onClick={() => copyText(buildInviteUrl(g, '1as'), `${g.id}-link-1as`)}
                              className="inline-flex items-center gap-1 border border-[#2D6A4F] bg-[#D7EED8] px-2 py-0.5 text-[11px] font-bold text-[#1B4332] hover:bg-[#2D6A4F] hover:text-white dark:border-[#6EE7B7] dark:bg-[#143528] dark:text-[#6EE7B7]"
                              title="نسخ رابط الدعوة المباشر لكتاب 1AS"
                            >
                              {copiedId === `${g.id}-link-1as` ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
                              <span>{copiedId === `${g.id}-link-1as` ? 'تم النسخ' : 'رابط 1AS'}</span>
                            </button>
                          )}
                          {g.scopes?.includes('textbook_2as') && (
                            <button
                              type="button"
                              onClick={() => copyText(buildInviteUrl(g, '2as'), `${g.id}-link-2as`)}
                              className="inline-flex items-center gap-1 border border-[#1E7A4C] bg-[#DCECE8] px-2 py-0.5 text-[11px] font-bold text-[#155736] hover:bg-[#1E7A4C] hover:text-white dark:border-[#6EE7B7] dark:bg-[#143528] dark:text-[#6EE7B7]"
                              title="نسخ رابط الدعوة المباشر لكتاب 2AS"
                            >
                              {copiedId === `${g.id}-link-2as` ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
                              <span>{copiedId === `${g.id}-link-2as` ? 'تم النسخ' : 'رابط 2AS'}</span>
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="px-3.5 py-3 text-[11.5px] text-[#4C4B47] dark:text-[#9BA5BE]">
                        <div className="mb-1 flex flex-wrap gap-1">
                          {(!g.scopes || g.scopes.includes('textbook_4am')) && (
                            <span className="inline-block border border-[#D4D1C7] bg-[#FAF9F5] px-1.5 py-0.5 text-[10.5px] font-bold text-[#4C4B47] dark:border-[#2A3150] dark:bg-[#151A2C] dark:text-[#9BA5BE]">
                              4AM
                            </span>
                          )}
                          {g.scopes?.includes('textbook_1as') && (
                            <span className="inline-block border border-[#2D6A4F] bg-[#D7EED8] px-1.5 py-0.5 text-[10.5px] font-bold text-[#1B4332] dark:border-[#6EE7B7] dark:bg-[#143528] dark:text-[#6EE7B7]">
                              1AS
                            </span>
                          )}
                          {g.scopes?.includes('textbook_2as') && (
                            <span className="inline-block border border-[#1E7A4C] bg-[#DCECE8] px-1.5 py-0.5 text-[10.5px] font-bold text-[#155736] dark:border-[#6EE7B7] dark:bg-[#143528] dark:text-[#6EE7B7]">
                              2AS
                            </span>
                          )}
                          {g.scopes?.includes('diagnostic') && (
                            <span className="inline-block border border-[#25788C] bg-[#E5F3F6] px-1.5 py-0.5 text-[10.5px] font-bold text-[#1B5E6F] dark:border-[#62C3D8] dark:bg-[#62C3D8]/15 dark:text-[#62C3D8]">
                              تشخيص A4
                            </span>
                          )}
                        </div>
                        <div>
                          {g.allowedChapters
                            ? `الأبواب: ${g.allowedChapters.join('، ')}`
                            : 'كل الأبواب'}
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

                      <td className="px-3.5 py-3 text-[11px] tabular-nums text-[#4C4B47] dark:text-[#9BA5BE]">
                        <div>الفتح: {g.accessCount} مرة</div>
                        <div className="mt-0.5 text-[10.5px] text-[#75726A] dark:text-[#868B96]">
                          الأجهزة: {g.boundDevices?.length ?? 0}
                          {g.maxDevices === null ? ' / غير محدود' : ` / ${g.maxDevices ?? 2}`}
                        </div>
                        {g.lastAccessAt && (
                          <div className="mt-0.5 text-[10.5px] text-[#75726A]">
                            آخر دخول: {new Date(g.lastAccessAt).toLocaleString('ar-DZ')}
                            {typeof g.lastChapter === 'number' ? ` (الباب ${g.lastChapter})` : ''}
                          </div>
                        )}
                      </td>

                      <td className="px-3.5 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(g.boundDevices?.length ?? 0) > 0 && (
                            <button
                              type="button"
                              disabled={busyId === g.id}
                              onClick={async () => {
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
                                    setGrants((prev) => prev.map((x) => (x.id === g.id ? data.grant! : x)));
                                  }
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 border border-[#25788C] px-2 py-1 text-[10.5px] font-bold text-[#25788C] hover:bg-[#25788C] hover:text-white dark:border-[#62C3D8] dark:text-[#62C3D8]"
                              title="تصفير الأجهزة المرتبطة بهذا الرمز"
                            >
                              تصفير الأجهزة
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === g.id}
                            onClick={() => void handleToggleActive(g)}
                            className={`inline-flex items-center gap-1 border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                              g.active
                                ? 'border-[#C83E2B] text-[#C83E2B] hover:bg-[#C83E2B] hover:text-white'
                                : 'border-[#2D6A4F] text-[#2D6A4F] hover:bg-[#2D6A4F] hover:text-white'
                            }`}
                          >
                            <Power className="h-3 w-3" />
                            <span>{g.active ? 'إيقاف' : 'تفعيل'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === g.id}
                            onClick={() => void handleDelete(g)}
                            className="inline-flex h-7 w-7 items-center justify-center border border-[#D4D1C7] text-[#75726A] hover:border-[#C83E2B] hover:text-[#C83E2B] dark:border-[#2A3150]"
                            title="حذف نهائي"
                            aria-label="حذف نهائي"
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
