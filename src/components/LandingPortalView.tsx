import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Check, Contrast, Copy } from 'lucide-react';
import { QEDMonogramV2 } from './QEDBrandMark';
import { MathExpr } from './MathText';
import { keypadLevelForTrack, MathAnswerInput } from './MathAnswerInput';
import { STUDENT_DIAG_TOKEN_KEY } from './StudentDiagnosticPortal';

interface LandingPortalViewProps {
  onStartStudentDiagnostic: (trackId?: string) => void;
  onEnterStudio: (educatorToken: string) => void;
  onOpenTextbook4AM?: (pageId?: string) => void;
  onOpenTextbook1AS?: (pageId?: string) => void;
  onOpenTextbook2AS?: (pageId?: string) => void;
  onEnterTeacherPortal?: () => void;
  onOpenResponseSystem?: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
}

type CycleKey = 'Primary' | 'Middle' | 'High';
type AcademicTermCode = 'T1' | 'T2' | 'T3' | 'all';

interface TrackOption {
  track: string;
  cycle: CycleKey;
  shortLabelAr: string;
}

const TRACK_OPTIONS: TrackOption[] = [
  { track: '1AP', cycle: 'Primary', shortLabelAr: 'الأولى ابتدائي' },
  { track: '2AP', cycle: 'Primary', shortLabelAr: 'الثانية ابتدائي' },
  { track: '3AP', cycle: 'Primary', shortLabelAr: 'الثالثة ابتدائي' },
  { track: '4AP', cycle: 'Primary', shortLabelAr: 'الرابعة ابتدائي' },
  { track: '5AP', cycle: 'Primary', shortLabelAr: 'الخامسة ابتدائي' },
  { track: '1AM', cycle: 'Middle', shortLabelAr: 'الأولى متوسط' },
  { track: '2AM', cycle: 'Middle', shortLabelAr: 'الثانية متوسط' },
  { track: '3AM', cycle: 'Middle', shortLabelAr: 'الثالثة متوسط' },
  { track: '4AM', cycle: 'Middle', shortLabelAr: 'الرابعة متوسط' },
  { track: '1AS-ST', cycle: 'High', shortLabelAr: '1 ثانوي · علوم وتكنولوجيا' },
  { track: '1AS-L', cycle: 'High', shortLabelAr: '1 ثانوي · آداب' },
  { track: '2AS-SCI', cycle: 'High', shortLabelAr: '2 ثانوي · علوم تجريبية' },
  { track: '2AS-MT', cycle: 'High', shortLabelAr: '2 ثانوي · رياضيات وتقني' },
  { track: '2AS-GE', cycle: 'High', shortLabelAr: '2 ثانوي · تسيير واقتصاد' },
  { track: '2AS-LP', cycle: 'High', shortLabelAr: '2 ثانوي · آداب وفلسفة ولغات' },
  { track: '3AS-SE', cycle: 'High', shortLabelAr: 'باك · علوم تجريبية' },
  { track: '3AS-M', cycle: 'High', shortLabelAr: 'باك · رياضيات' },
  { track: '3AS-TM', cycle: 'High', shortLabelAr: 'باك · تقني رياضي' },
  { track: '3AS-GE', cycle: 'High', shortLabelAr: 'باك · تسيير واقتصاد' },
  { track: '3AS-LP', cycle: 'High', shortLabelAr: 'باك · آداب وفلسفة ولغات' },
];

const CYCLE_TABS: Array<{ key: CycleKey; label: string }> = [
  { key: 'Primary', label: 'الابتدائي' },
  { key: 'Middle', label: 'المتوسط' },
  { key: 'High', label: 'الثانوي' },
];

const HERO_STUDY_IMG = '/src/assets/images/student_tablet_math_focus_1797636304942.jpg';

interface LandingPeriodCopy {
  term: AcademicTermCode;
  shortLabelAr: string;
  kickerSuffixAr: string;
  leadScopeAr: string;
  stepScopeAr: string;
}

function buildPeriodCopy(term: AcademicTermCode, shortLabelAr?: string): LandingPeriodCopy {
  if (term === 'all') {
    return {
      term: 'all',
      shortLabelAr: shortLabelAr || 'كل السنة',
      kickerSuffixAr: 'مراجعة شاملة للسنة جاهزة الآن',
      leadScopeAr: 'مقاطع السنة الدراسية',
      stepScopeAr: 'كل مقاطع السنة',
    };
  }
  const label =
    shortLabelAr ||
    (term === 'T1' ? 'الفصل الأول' : term === 'T2' ? 'الفصل الثاني' : 'الفصل الثالث');
  return {
    term,
    shortLabelAr: label,
    kickerSuffixAr: `اختبارات ${label} جاهزة الآن`,
    leadScopeAr: `دروس ${label}`,
    stepScopeAr: label,
  };
}

function getFallbackAlgiersPeriod(): LandingPeriodCopy {
  try {
    const month = Number(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Algiers',
        month: '2-digit',
      }).format(new Date())
    );
    if (month >= 9 && month <= 12) return buildPeriodCopy('T1', 'الفصل الأول');
    if (month >= 1 && month <= 3) return buildPeriodCopy('T2', 'الفصل الثاني');
    if (month >= 4 && month <= 6) return buildPeriodCopy('T3', 'الفصل الثالث');
    return buildPeriodCopy('all', 'كل السنة');
  } catch {
    return buildPeriodCopy('T1', 'الفصل الأول');
  }
}

const LEVEL_ACCENTS: Record<string, { bg: string; text: string; border: string }> = {
  '4AM': { bg: '#34786F', text: '#FFFFFF', border: '#34786F' },
  '1AS': { bg: '#47609F', text: '#FFFFFF', border: '#47609F' },
  '2AS': { bg: '#4A7337', text: '#FFFFFF', border: '#4A7337' },
  '3AS': { bg: '#C6C8B5', text: '#14201A', border: '#A8AB96' },
};

function getTrackLevelAccent(track: string): { bg: string; text: string; border: string } | null {
  const prefix = track.split('-')[0];
  return LEVEL_ACCENTS[prefix] ?? null;
}

const CSS = `
.ql{
  --bg:#FAF9F6;
  --band:#EBE5DC;
  --surface:#FFFFFF;
  --ink:#14201A;
  --muted:#5C655F;
  --rule:#DDD9D0;
  --rule-strong:#C2BDB2;
  --brand:#1F6F80;
  --brand-hover:#1F6F80;
  --brand-tint:#E9F3F5;
  --green:#228055;
  --ochre:#1F6F80;
  --carmine:#C8372D;
  --cobalt:#1F6F80;
  /* Shared tokens for embedded MathAnswerInput */
  --paper:var(--bg);
  --sheet:var(--surface);
  --border:var(--rule);
  --blue:var(--cobalt);
  --teal:var(--brand);
  --teal-ink:#FFFFFF;
  --red:var(--carmine);
  background:var(--bg);
  color:var(--ink);
  min-height:100vh;
  font-family:var(--qed-font-ar, 'IBM Plex Sans Arabic', system-ui, sans-serif);
  font-size:16px;
  line-height:1.7;
}
.ql *{box-sizing:border-box}
.ql a{color:inherit;text-decoration:none}
:where(.ql button){font:inherit;color:inherit;cursor:pointer;background:none;border:0}
.ql :focus-visible{outline:2px solid var(--brand);outline-offset:2px}
.ql h1,.ql h2,.ql h3,.ql p{margin:0}
.ql h1,.ql h2,.ql h3,.ql .ql-disp{font-family:var(--qed-font-ar, 'IBM Plex Sans Arabic', system-ui, sans-serif)}
.ql-wrap{max-width:1120px;margin:0 auto;padding:0 24px}
@media(max-width:640px){.ql-wrap{padding:0 16px}}
.ql-muted{color:var(--muted)}

/* Top Bar — Strict 3-Zone Clean Header (56px) */
.ql-bar{
  position:sticky;top:0;z-index:25;
  background:color-mix(in srgb, var(--bg) 96%, transparent);
  backdrop-filter:blur(8px);
  border-bottom:1px solid var(--rule);
}
.ql-bar-in{display:flex;align-items:center;justify-content:space-between;gap:28px;height:56px}
@media(max-width:640px){.ql-bar-in{gap:10px}}
.ql-bar-actions{display:inline-flex;align-items:center;gap:8px;flex-shrink:0}
.ql-icon-btn{
  display:inline-flex;align-items:center;justify-content:center;
  width:34px;height:34px;border-radius:3px;
  border:1px solid var(--rule-strong);background:var(--surface);color:var(--ink);
  transition:border-color 120ms ease,background-color 120ms ease,color 120ms ease;
}
.ql-icon-btn:hover{border-color:var(--brand);background:var(--brand-tint);color:var(--brand)}
.ql-brand{
  display:inline-flex;align-items:center;gap:10px;
  font-family:var(--qed-font-ar, 'IBM Plex Sans Arabic', system-ui, sans-serif);font-weight:700;font-size:16px;
  white-space:nowrap;flex-shrink:0;
}
.ql-nav{display:none;align-items:center;gap:24px;font-family:var(--qed-font-ar, 'IBM Plex Sans Arabic', system-ui, sans-serif);font-size:14px;font-weight:500;color:var(--muted)}
.ql-nav a{white-space:nowrap;flex-shrink:0;padding:4px 0;border-bottom:2px solid transparent;transition:color 120ms ease,border-color 120ms ease}
.ql-nav a:hover{color:var(--ink);border-bottom-color:var(--brand)}
@media(min-width:760px){.ql-nav{display:flex}}

/* Simple, High-Contrast Student Buttons */
.ql-btn{
  display:inline-flex;align-items:center;justify-content:center;gap:9px;
  min-height:44px;padding:0 22px;border-radius:3px;
  background:var(--brand);border:1px solid var(--brand);color:var(--teal-ink);
  font-family:var(--qed-font-ar, 'IBM Plex Sans Arabic', system-ui, sans-serif);font-weight:600;font-size:15px;
  white-space:nowrap;flex-shrink:0;
  transition:background-color 120ms ease,border-color 120ms ease;
}
.ql-btn:hover:not(:disabled){background:var(--brand-hover);border-color:var(--brand-hover)}
.ql-btn:disabled{opacity:.48;cursor:not-allowed}
.ql-btn.ghost{background:var(--surface);color:var(--ink);border:1px solid var(--rule)}
.ql-btn.ghost:hover:not(:disabled){border-color:var(--brand);color:var(--brand);background:var(--brand-tint)}
.ql-btn.sm{min-height:34px;padding:0 14px;font-size:13px}
@media(max-width:640px){.ql-btn.sm{padding:0 11px;font-size:12.5px}}
.ql-link{
  font-family:var(--qed-font-ar, 'IBM Plex Sans Arabic', system-ui, sans-serif);font-weight:600;font-size:14px;color:var(--brand);
  border-bottom:1.5px solid color-mix(in srgb, var(--brand) 45%, transparent);padding-bottom:2px;
}
.ql-link:hover{border-bottom-color:var(--brand)}

/* SECTION 1: DIRECT STUDENT HERO */
.ql-hero{padding:44px 0 60px}
@media(max-width:640px){.ql-hero{padding:24px 0 36px}}
.ql-hero-grid{display:grid;gap:36px;align-items:center}
@media(min-width:940px){.ql-hero-grid{grid-template-columns:1.12fr 0.88fr;gap:52px}}

.ql-kicker{font-family:var(--qed-font-ar, 'IBM Plex Sans Arabic', system-ui, sans-serif);font-size:13px;font-weight:600;color:var(--brand);margin-bottom:10px}
.ql-h1{
  font-size:clamp(1.85rem,3.6vw,3rem);
  line-height:1.25;font-weight:700;letter-spacing:-.01em;
  text-wrap:balance;margin-bottom:14px;
}
.ql-lead{font-size:16.5px;color:var(--muted);max-width:34em;margin-bottom:24px}

/* Clean Unboxed Grade Picker */
.ql-picker{border-top:1.5px solid var(--ink);padding-top:18px}
.ql-tabs{display:inline-flex;gap:22px;border-bottom:1px solid var(--rule);margin-bottom:16px}
.ql-tabs button{
  font-family:var(--qed-font-ar, 'IBM Plex Sans Arabic', system-ui, sans-serif);font-size:15px;font-weight:600;color:var(--muted);
  padding:4px 0 9px;margin-bottom:-1px;border-bottom:3px solid transparent;
  white-space:nowrap;flex-shrink:0;transition:color 120ms ease,border-color 120ms ease;
}
.ql-tabs button:hover{color:var(--ink)}
.ql-tabs button[aria-selected=true]{color:var(--ink);font-weight:700;border-bottom-color:var(--brand)}

.ql-grades{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:22px}
.ql-grade-btn{
  min-height:40px;padding:6px 15px;border-radius:3px;
  border:1px solid var(--rule);background:var(--surface);color:var(--ink);
  font-family:var(--qed-font-ar, 'IBM Plex Sans Arabic', system-ui, sans-serif);font-size:14px;font-weight:500;
  white-space:nowrap;transition:border-color 120ms ease,background-color 120ms ease,color 120ms ease;
}
@media(max-width:640px){.ql-grade-btn{max-width:100%;white-space:normal;text-align:right;line-height:1.35}}
.ql-grade-btn:hover{border-color:var(--brand);color:var(--brand);background:var(--brand-tint)}
.ql-grade-btn.on{border-color:var(--brand);background:var(--brand);color:var(--teal-ink);font-weight:600}

.ql-hero-actions{display:flex;flex-wrap:wrap;align-items:center;gap:12px 18px}
.ql-note{margin-top:12px;font-size:14px;color:var(--muted)}

.ql-photo{
  overflow:hidden;border-radius:3px;border:1px solid var(--rule);
  background:var(--band);aspect-ratio:4/3;
}
.ql-photo img{width:100%;height:100%;object-fit:cover;display:block}

/* SECTION 2: 3 SIMPLE STEPS */
.ql-sec{padding:52px 0;border-top:1px solid var(--rule)}
@media(max-width:640px){.ql-sec{padding:36px 0}}
.ql-sec.band{background:var(--band)}
.ql-h2{font-size:clamp(1.4rem,2.4vw,2rem);font-weight:700;line-height:1.35;margin-bottom:24px}

.ql-steps{display:grid;gap:24px;border-top:1.5px solid var(--ink);padding-top:22px}
@media(min-width:780px){
  .ql-steps{grid-template-columns:repeat(3,1fr);gap:0}
  .ql-step{padding:0 24px}
  .ql-step:first-child{padding-inline-start:0}
  .ql-step:last-child{padding-inline-end:0}
  .ql-step + .ql-step{border-inline-start:1px solid var(--rule)}
}
.ql-step-n{
  display:block;font-family:'STIX Two Text',serif;font-size:22px;font-weight:700;
  color:var(--brand);margin-bottom:6px;font-variant-numeric:tabular-nums;
}
.ql-step h3{font-size:17px;font-weight:700;margin-bottom:6px}
.ql-step p{font-size:15.5px;color:var(--muted);line-height:1.75}

/* SECTION 3: TRY KEYPAD + 3 QUICK QUESTIONS */
.ql-try-grid{display:grid;gap:36px;align-items:start}
@media(min-width:900px){.ql-try-grid{grid-template-columns:0.9fr 1.1fr;gap:48px}}
.ql-demo-picks{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;margin:16px 0 26px}
.ql-demo-picks span{font-family:var(--qed-font-ar, 'IBM Plex Sans Arabic', system-ui, sans-serif);font-size:13px;font-weight:600;color:var(--muted)}
.ql-demo-picks button{
  padding:3px 0;border-bottom:1.5px solid var(--rule-strong);
  font-size:15.5px;color:var(--brand);transition:border-color 120ms ease,color 120ms ease;
}
.ql-demo-picks button:hover{border-bottom-color:var(--brand-hover);color:var(--brand-hover)}

.ql-qas{border-top:1px solid var(--rule)}
.ql-qa{padding:14px 0;border-bottom:1px solid var(--rule)}
.ql-qa b{display:block;font-family:var(--qed-font-ar, 'IBM Plex Sans Arabic', system-ui, sans-serif);font-size:14.5px;margin-bottom:3px;color:var(--ink)}
.ql-qa p{font-size:15px;color:var(--muted)}

/* Quiet Footer */
.ql-foot{border-top:1px solid var(--rule);background:var(--band);padding:24px 0 30px}
.ql-foot-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px 24px;font-size:14.5px;color:var(--muted)}
.ql-foot-actions{display:flex;flex-wrap:wrap;align-items:center;gap:20px}
.ql-foot-btn{
  display:inline-flex;align-items:center;gap:6px;
  font-family:var(--qed-font-ar, 'IBM Plex Sans Arabic', system-ui, sans-serif);font-size:13.5px;font-weight:500;color:var(--muted);
  white-space:nowrap;transition:color 120ms ease;
}
.ql-foot-btn:hover{color:var(--brand)}

.ql-edu-drawer{
  padding:16px 0 18px;border-top:1px solid var(--rule);
  display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px;
}
.ql-edu-bar{
  background:var(--surface);border-bottom:1px solid var(--rule);
}
.ql-edu-drawer label{flex:1 1 200px;min-width:0;font-family:var(--qed-font-ar, 'IBM Plex Sans Arabic', system-ui, sans-serif);font-size:13.5px;font-weight:600;color:var(--ink)}
.ql-edu-drawer input{
  display:block;width:100%;height:40px;margin-top:6px;padding:0 12px;border-radius:3px;
  border:1px solid var(--rule-strong);background:var(--surface);color:var(--ink);font-size:15px;
}
.ql-err{flex-basis:100%;color:var(--carmine);font-weight:600;font-size:14px}
@media print{.ql-bar,.ql-foot button{display:none}}
`;

export const LandingPortalView: React.FC<LandingPortalViewProps> = ({
  onStartStudentDiagnostic,
  onEnterStudio,
  onOpenTextbook4AM,
  onOpenTextbook1AS,
  onOpenTextbook2AS,
  onEnterTeacherPortal,
  onOpenResponseSystem,
  darkMode,
  onToggleDark,
}) => {
  const [selectedCycle, setSelectedCycle] = useState<CycleKey>('Middle');
  const [selectedTrack, setSelectedTrack] = useState<string>('1AM');
  const [demoMathInput, setDemoMathInput] = useState<string>('3/4 + 1/2 = 5/4');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  // Discreet footer educator authentication state (server-verified only)
  const [educatorOpen, setEducatorOpen] = useState<boolean>(false);
  const [educatorStatus, setEducatorStatus] = useState<'unknown' | 'configured' | 'unclaimed'>(
    'unknown'
  );
  const [loginRole, setLoginRole] = useState<'teacher' | 'admin'>('teacher');
  const [educatorBusy, setEducatorBusy] = useState<boolean>(false);
  const [passcodeInput, setPasscodeInput] = useState<string>('');
  const [passcodeConfirm, setPasscodeConfirm] = useState<string>('');
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  const [hasSavedStudentSession, setHasSavedStudentSession] = useState<boolean>(false);
  const [periodCopy, setPeriodCopy] = useState<LandingPeriodCopy>(() => getFallbackAlgiersPeriod());

  // Sync academic period with the server and verify any saved student session token
  useEffect(() => {
    let active = true;
    void fetch('/api/diag/catalog')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { currentPeriod?: { term?: AcademicTermCode; shortLabelAr?: string } } | null) => {
        if (!active || !data?.currentPeriod?.term) return;
        setPeriodCopy(buildPeriodCopy(data.currentPeriod.term, data.currentPeriod.shortLabelAr));
      })
      .catch(() => {});

    try {
      const tok = localStorage.getItem(STUDENT_DIAG_TOKEN_KEY);
      if (tok && tok.length >= 16) {
        void fetch('/api/diag/sessions/current?silent=1', {
          headers: { 'X-Diag-Session': tok },
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((data: { sessionToken?: string; active?: boolean } | null) => {
            if (!active) return;
            if (data?.sessionToken) {
              setHasSavedStudentSession(true);
            } else {
              try {
                localStorage.removeItem(STUDENT_DIAG_TOKEN_KEY);
              } catch {
                // ignore
              }
              setHasSavedStudentSession(false);
            }
          })
          .catch(() => {});
      }
    } catch {
      // ignore storage errors
    }

    return () => {
      active = false;
    };
  }, []);

  const cycleTracks = useMemo(
    () => TRACK_OPTIONS.filter((t) => t.cycle === selectedCycle),
    [selectedCycle]
  );

  const activeTrackObj = useMemo(
    () => TRACK_OPTIONS.find((t) => t.track === selectedTrack) ?? TRACK_OPTIONS[5],
    [selectedTrack]
  );

  const handleSelectCycle = (cycle: CycleKey) => {
    setSelectedCycle(cycle);
    const first = TRACK_OPTIONS.find((t) => t.cycle === cycle);
    if (first) setSelectedTrack(first.track);
  };

  const handleCopyShareLink = async () => {
    const directUrl = `${window.location.origin}${window.location.pathname}#diagnostic`;
    try {
      await navigator.clipboard.writeText(directUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2600);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleToggleEducator = async () => {
    const nextOpen = !educatorOpen;
    setEducatorOpen(nextOpen);
    setPasscodeError(null);
    setPasscodeInput('');
    setPasscodeConfirm('');
    if (nextOpen) {
      try {
        const res = await fetch('/api/educator/status');
        const data = (await res.json()) as { configured?: boolean };
        setEducatorStatus(data.configured ? 'configured' : 'unclaimed');
      } catch {
        setEducatorStatus('configured');
      }
    }
  };

  const handleEducatorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = passcodeInput.trim();
    if (!clean) {
      setPasscodeError(loginRole === 'teacher' ? 'يُرجى إدخال رمز الأستاذ (مثل QED-TCH-...).' : 'يُرجى إدخال رمز المشرف.');
      return;
    }

    if (loginRole === 'teacher') {
      setEducatorBusy(true);
      setPasscodeError(null);
      try {
        const res = await fetch('/api/textbook-4am/unlock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ code: clean }),
        });
        const data = (await res.json().catch(() => ({}))) as { authorized?: boolean; error?: string };
        if (!res.ok || !data.authorized) {
          setPasscodeError(data.error || 'رمز الأستاذ غير صالح أو منتهي الصلاحية.');
          return;
        }
        setPasscodeInput('');
        setEducatorOpen(false);
        onEnterTeacherPortal?.();
      } catch {
        setPasscodeError('تعذّر الاتصال بالخادم حالياً.');
      } finally {
        setEducatorBusy(false);
      }
      return;
    }

    if (educatorStatus === 'unclaimed') {
      if (clean.length < 6) {
        setPasscodeError('اختر رمزاً من 6 أحرف أو أرقام على الأقل.');
        return;
      }
      if (clean !== passcodeConfirm.trim()) {
        setPasscodeError('الرمزان غير متطابقين.');
        return;
      }
    }

    setEducatorBusy(true);
    setPasscodeError(null);
    try {
      const endpoint =
        educatorStatus === 'unclaimed' ? '/api/educator/setup' : '/api/educator/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: clean }),
      });
      const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        if (res.status === 409) setEducatorStatus('configured');
        setPasscodeError(data.error || 'تعذّر التحقق من الرمز.');
        return;
      }
      setPasscodeInput('');
      setPasscodeConfirm('');
      setEducatorOpen(false);
      onEnterStudio(data.token);
    } catch {
      setPasscodeError('تعذّر الاتصال بالخادم حالياً.');
    } finally {
      setEducatorBusy(false);
    }
  };

  return (
    <div className="ql" data-theme={darkMode ? 'dark' : 'light'}>
      <style>{CSS}</style>

      {/* Clean 3-Zone Top Bar */}
      <header className="ql-bar">
        <div className="ql-wrap ql-bar-in">
          <a href="#top" className="ql-brand">
            <QEDMonogramV2 size={18} />
          </a>

          <nav aria-label="أقسام الصفحة" className="ql-nav">
            <a href="#how">كيف يعمل</a>
            <a href="#try">جرّب الكتابة</a>
            <a href="#faq">أسئلة سريعة</a>
            {onOpenTextbook4AM && (
              <a
                href="#textbook-4am"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenTextbook4AM();
                }}
              >
                كتاب <bdi dir="ltr">4AM</bdi> الرقمي
              </a>
            )}
            {onOpenTextbook1AS && (
              <a
                href="#textbook-1as"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenTextbook1AS();
                }}
              >
                كتاب <bdi dir="ltr">1AS</bdi> الرقمي
              </a>
            )}
            {onOpenTextbook2AS && (
              <a
                href="#textbook-2as"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenTextbook2AS();
                }}
              >
                كتاب <bdi dir="ltr">2AS</bdi> الرقمي
              </a>
            )}
            {onOpenResponseSystem && (
              <a
                href="#response-system"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenResponseSystem();
                }}
              >
                عقود الإجابة
              </a>
            )}
          </nav>

          <div className="ql-bar-actions">
            <button
              type="button"
              className="ql-btn sm ghost"
              onClick={() => void handleToggleEducator()}
              aria-expanded={educatorOpen}
            >
              بوابة الدخول
            </button>
            <button
              type="button"
              className="ql-btn sm"
              onClick={() => onStartStudentDiagnostic(selectedTrack)}
            >
              ابدأ الآن
            </button>
          </div>
        </div>

        {educatorOpen && (
          <div className="ql-edu-bar">
            <div className="ql-wrap">
              <form onSubmit={(e) => void handleEducatorSubmit(e)} className="ql-edu-drawer">
                <div
                  style={{
                    flexBasis: '100%',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    marginBottom: 4,
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginRole('teacher');
                        setPasscodeInput('');
                        setPasscodeError(null);
                      }}
                      style={{
                        padding: '6px 12px',
                        fontSize: 13,
                        fontWeight: 700,
                        border: '1px solid var(--rule-strong)',
                        background: loginRole === 'teacher' ? 'var(--brand, #1F6F80)' : 'transparent',
                        color: loginRole === 'teacher' ? 'var(--teal-ink, #FFFFFF)' : 'inherit',
                        cursor: 'pointer',
                      }}
                    >
                      دخول الأستاذ (الكتب والتحكيم)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginRole('admin');
                        setPasscodeInput('');
                        setPasscodeError(null);
                      }}
                      style={{
                        padding: '6px 12px',
                        fontSize: 13,
                        fontWeight: 700,
                        border: '1px solid var(--rule-strong)',
                        background: loginRole === 'admin' ? 'var(--brand, #1F6F80)' : 'transparent',
                        color: loginRole === 'admin' ? 'var(--teal-ink, #FFFFFF)' : 'inherit',
                        cursor: 'pointer',
                      }}
                    >
                      دخول المشرف (إدارة المنصة)
                    </button>
                  </div>

                  {loginRole === 'teacher' && onEnterTeacherPortal && (
                    <button
                      type="button"
                      className="ql-link"
                      style={{ fontSize: 13.5 }}
                      onClick={() => {
                        setEducatorOpen(false);
                        onEnterTeacherPortal();
                      }}
                    >
                      قراءة دليل الأستاذ المبسط والدخول من فضاء الأستاذ ←
                    </button>
                  )}
                </div>

                {loginRole === 'admin' && educatorStatus === 'unclaimed' && (
                  <p className="ql-muted" style={{ flexBasis: '100%', fontSize: 14 }}>
                    الإعداد الأولي: عيّن رمزاً خاصاً لحماية فضاء المشرف (6 أحرف أو أرقام على الأقل).
                  </p>
                )}
                <label>
                  {loginRole === 'teacher'
                    ? 'رمز دعوة الأستاذ (QED-...)'
                    : educatorStatus === 'unclaimed'
                      ? 'رمز المشرف الجديد'
                      : 'رمز المشرف'}
                  <input
                    type={loginRole === 'teacher' ? 'text' : 'password'}
                    dir="ltr"
                    value={passcodeInput}
                    onChange={(e) => {
                      setPasscodeInput(e.target.value);
                      if (passcodeError) setPasscodeError(null);
                    }}
                    placeholder={loginRole === 'teacher' ? 'QED-TCH-XXXXXX' : '••••••'}
                    autoFocus
                    autoComplete="off"
                  />
                </label>
                {loginRole === 'admin' && educatorStatus === 'unclaimed' && (
                  <label>
                    تأكيد الرمز
                    <input
                      type="password"
                      dir="ltr"
                      value={passcodeConfirm}
                      onChange={(e) => {
                        setPasscodeConfirm(e.target.value);
                        if (passcodeError) setPasscodeError(null);
                      }}
                      placeholder="••••••"
                      autoComplete="off"
                    />
                  </label>
                )}
                <button type="submit" className="ql-btn sm" disabled={educatorBusy}>
                  {educatorBusy
                    ? 'جاري التحقق…'
                    : loginRole === 'teacher'
                      ? 'دخول فضاء الأستاذ'
                      : educatorStatus === 'unclaimed'
                        ? 'حفظ ودخول'
                        : 'دخول الإدارة'}
                </button>
                <button
                  type="button"
                  className="ql-btn sm ghost"
                  onClick={() => {
                    setEducatorOpen(false);
                    setPasscodeError(null);
                  }}
                >
                  إلغاء
                </button>
                {passcodeError && (
                  <p className="ql-err" role="alert">
                    {passcodeError}
                  </p>
                )}
              </form>
            </div>
          </div>
        )}
      </header>

      <main id="top">
        {/* SECTION 1: SIMPLE, DIRECT STUDENT HERO */}
        <section className="ql-hero">
          <div className="ql-wrap">
            <div className="ql-hero-grid">
              <div>
                <p className="ql-kicker">
                  المنهاج الجزائري للرياضيات · {periodCopy.kickerSuffixAr}
                </p>
                <h1 className="ql-h1">اعرف مستواك في الرياضيات ومن أين تبدأ المراجعة</h1>
                <p className="ql-lead">
                  اختر سنتك الدراسية لتحصل على نموذج مخصّص لك من {periodCopy.leadScopeAr}، ثم حلّ
                  التمارين على الشاشة أو على دفترك لتعرف ما أتقنته وما يحتاج مراجعة.
                </p>

                <div className="ql-picker">
                  <div className="ql-tabs" role="tablist" aria-label="اختر الطور الدراسي">
                    {CYCLE_TABS.map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={selectedCycle === tab.key}
                        onClick={() => handleSelectCycle(tab.key)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="ql-grades" role="group" aria-label="اختر سنتك الدراسية">
                    {cycleTracks.map((tr) => {
                      const isOn = selectedTrack === tr.track;
                      const accent = getTrackLevelAccent(tr.track);
                      return (
                        <button
                          key={tr.track}
                          type="button"
                          className={`ql-grade-btn ${isOn ? 'on' : ''}`}
                          style={
                            isOn && accent
                              ? {
                                  backgroundColor: accent.bg,
                                  borderColor: accent.border,
                                  color: accent.text,
                                }
                              : undefined
                          }
                          onClick={() => setSelectedTrack(tr.track)}
                        >
                          {tr.shortLabelAr}
                        </button>
                      );
                    })}
                  </div>

                  <div className="ql-hero-actions">
                    <button
                      type="button"
                      className="ql-btn"
                      onClick={() => onStartStudentDiagnostic(selectedTrack)}
                    >
                      <span>ابدأ اختبار {activeTrackObj.shortLabelAr}</span>
                      <ArrowLeft size={17} />
                    </button>

                    {selectedTrack === '4AM' && onOpenTextbook4AM && (
                      <button
                        type="button"
                        className="ql-btn ghost"
                        style={{ borderInlineStart: '3px solid #34786F' }}
                        onClick={() => onOpenTextbook4AM()}
                      >
                        <BookOpen size={16} />
                        <span>
                          كتاب <bdi dir="ltr">4AM</bdi> الرقمي (170 صفحة)
                        </span>
                      </button>
                    )}

                    {selectedTrack === '1AS-ST' && onOpenTextbook1AS && (
                      <button
                        type="button"
                        className="ql-btn ghost"
                        style={{ borderInlineStart: '3px solid #47609F' }}
                        onClick={() => onOpenTextbook1AS()}
                      >
                        <BookOpen size={16} />
                        <span>
                          كتاب <bdi dir="ltr">1AS</bdi> الرقمي (279 صفحة)
                        </span>
                      </button>
                    )}

                    {(selectedTrack === '2AS-SE' || selectedTrack === '2AS-M' || selectedTrack === '2AS-MT') &&
                      onOpenTextbook2AS && (
                        <button
                          type="button"
                          className="ql-btn ghost"
                          style={{ borderInlineStart: '3px solid #4A7337' }}
                          onClick={() => onOpenTextbook2AS()}
                        >
                          <BookOpen size={16} />
                          <span>
                            كتاب <bdi dir="ltr">2AS</bdi> الرقمي (387 صفحة)
                          </span>
                        </button>
                      )}

                    {hasSavedStudentSession && (
                      <button
                        type="button"
                        className="ql-link"
                        onClick={() => onStartStudentDiagnostic()}
                      >
                        أكمل اختبارك السابق
                      </button>
                    )}
                  </div>

                  <p className="ql-note">مجاناً · بدون تسجيل حساب · يعمل على الهاتف والحاسوب</p>
                </div>
              </div>

              <div className="ql-photo">
                <img
                  src={HERO_STUDY_IMG}
                  alt="تلميذة تحلّ تمارين الرياضيات بهدوء على دفترها وبجانبها هاتفها"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: 3 SHORT STEPS */}
        <section id="how" className="ql-sec band">
          <div className="ql-wrap">
            <h2 className="ql-h2">ثلاث خطوات بسيطة فقط</h2>

            <div className="ql-steps">
              <div className="ql-step">
                <span className="ql-step-n">01</span>
                <h3>اختر سنتك الدراسية</h3>
                <p>
                  يجلب لك النظام تلقائياً تمارين {periodCopy.stepScopeAr} بنموذج مختلف لكل تلميذ، أو
                  يمكنك اختيار مقطع واحد للمراجعة قبل الفرض.
                </p>
              </div>

              <div className="ql-step">
                <span className="ql-step-n">02</span>
                <h3>أجب بالطريقة الأسهل لك</h3>
                <p>
                  استعمل أزرار الأرقام والكسور أو ورقة الرسم في الهندسة، أو حلّ على دفترك وقارن
                  إجابتك بالحل النموذجي.
                </p>
              </div>

              <div className="ql-step">
                <span className="ql-step-n">03</span>
                <h3>خذ خطة مراجعتك</h3>
                <p>
                  ستعرف الدروس التي أتقنتها، والدروس التي تحتاج تثبيتاً أو مراجعة مع ترتيب واضح من
                  أين تبدأ.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: QUICK KEYPAD TRYOUT + 3 SHORT ANSWERS */}
        <section id="try" className="ql-sec">
          <div className="ql-wrap">
            <div className="ql-try-grid">
              <div>
                <h2 className="ql-h2" style={{ marginBottom: 10 }}>
                  الكتابة الرياضية سهلة حتى من الهاتف
                </h2>
                <p className="ql-muted">
                  لا تحتاج إلى لوحة مفاتيح معقّدة، اضغط على الأرقام والكسور والرموز مباشرة، أو حلّ
                  على دفترك العادي.
                </p>

                <div className="ql-demo-picks" aria-label="أمثلة للتجربة">
                  <span>جرّب مثالاً:</span>
                  <button type="button" onClick={() => setDemoMathInput('3/4 + 1/2 = 5/4')}>
                    <MathExpr src="3/4 + 1/2" />
                  </button>
                  <button type="button" onClick={() => setDemoMathInput('2x + 5 = 17\nx = 6')}>
                    <MathExpr src="2x + 5 = 17" />
                  </button>
                  <button type="button" onClick={() => setDemoMathInput('(BC) ∥ (AD)')}>
                    <MathExpr src="(BC) ∥ (AD)" />
                  </button>
                </div>

                <div id="faq" className="ql-qas">
                  <div className="ql-qa">
                    <b>هل أحتاج إلى تسجيل حساب؟</b>
                    <p>لا. اختر سنتك الدراسية وابدأ مباشرة دون بريد أو كلمة مرور.</p>
                  </div>
                  <div className="ql-qa">
                    <b>ماذا لو أخطأت في سؤال؟</b>
                    <p>
                      ستظهر لك خطوات الحل النموذجي لتقارن إجابتك، ثم يطرح عليك النظام سؤالاً قصيراً
                      ليتأكد هل كان سهواً عابراً أم درساً يحتاج مراجعة، ويقدّم لك تلميحات متدرّجة
                      لتفهمه.
                    </p>
                  </div>
                  <div className="ql-qa">
                    <b>هل يمكن طباعة النتيجة لوليّ الأمر أو الأستاذ؟</b>
                    <p>نعم، في نهاية الاختبار يظهر زر طباعة واضح مع خطة المراجعة جاهزة.</p>
                  </div>
                </div>
              </div>

              <div>
                <MathAnswerInput
                  value={demoMathInput}
                  onChange={setDemoMathInput}
                  level={keypadLevelForTrack(selectedTrack)}
                  label="جرّب الكتابة هنا"
                  extraMarginLines={1}
                  enableDrawingPad
                  preferredBoard="plane"
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer with Discreet Educator Access */}
      <footer className="ql-foot">
        <div className="ql-wrap">
          <div className="ql-foot-row">
            <div
              className="ql-disp"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                color: 'var(--ink)',
                fontWeight: 700,
                fontSize: 14.5,
              }}
            >
              <QEDMonogramV2 size={14} />
              <span>للرياضيات · من الأولى ابتدائي إلى البكالوريا</span>
            </div>

            <div className="ql-foot-actions">
              <button
                type="button"
                className="ql-foot-btn"
                onClick={() => void handleCopyShareLink()}
              >
                {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedLink ? 'نُسخ الرابط' : 'نسخ رابط الاختبار'}</span>
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};