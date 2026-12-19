import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  Eye,
  HelpCircle,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  Shuffle,
  SkipForward,
  XCircle,
} from 'lucide-react';
import { ExamStatementLines, MathText, SolutionStepLines } from './MathText';
import { MathAnswerInput, keypadLevelForTrack } from './MathAnswerInput';
import { detectGeoContext, GeoGraphFigure } from './GeoGraphFigure';
import { EMPTY_GEO_DRAWING, GeoDrawingSnapshot, GeoGraphPad } from './GeoGraphPad';

export const STUDENT_DIAG_TOKEN_KEY = 'qed_student_diag_token_v2';

type CycleFilter = 'Primary' | 'Middle' | 'High';
type ScopeMode = 'term' | 'quick' | 'unit' | 'full';
type AcademicTermCode = 'T1' | 'T2' | 'T3' | 'all';
type RequestedTermCode = 'auto' | AcademicTermCode;

interface AcademicPeriodInfo {
  term: AcademicTermCode;
  labelAr: string;
  shortLabelAr: string;
  hintAr: string;
  schoolYearAr: string;
  isEarlyYear: boolean;
}

interface PublicTrackMeta {
  track: string;
  grade: string;
  cycle: CycleFilter;
  cycleAr: string;
  streamAr: string;
  units: number[];
  termUnits?: number[];
  termCount?: number;
  quickCount: number;
  fullCount: number;
}

interface SessionProgressPip {
  index: number;
  status: string;
  tone: 'green' | 'amber' | 'violet' | 'crimson' | 'neutral';
  isCurrent: boolean;
}

interface SessionCurrentItem {
  questionNumber: number;
  lessonTitleAr: string;
  unit: number;
  domainAr: string;
  phase:
    | 'phase1'
    | 'phase1_rubric'
    | 'phase2_probe'
    | 'phase2_rubric'
    | 'backtrack'
    | 'backtrack_rubric'
    | 'phase3_remediation'
    | 'phase3_transfer'
    | 'resolved';
  sourceLabelAr: string;
  points: number | null;
  titleAr: string;
  statementAr: string;
  hasFigure: boolean;
  actionVerbAr: string;
  cascadeRisk: boolean;
  useIsolatedGivens: boolean;
  altCount: number;
  altIndex: number;
  feedback: { tone: 'good' | 'warn' | 'info'; message: string } | null;
  modelSolution: {
    expectedAnswerAr: string;
    acceptedAlternativesAr: string;
    triggerClueAr: string;
  } | null;
  probe: {
    promptAr: string;
    durationMin: number;
    expectedAnswerAr: string | null;
  } | null;
  backtrack: {
    prereqTitleAr: string;
    prereqTrack: string;
    rationaleAr: string;
    promptAr: string;
    expectedAnswerAr: string | null;
  } | null;
  remediation: {
    commonTrapAr: string;
    misconceptionAnalysisAr: string;
    alternativeExplanationsAr: string;
    hintsRevealed: Array<{ level: number; roleLabelAr: string; textAr: string }>;
    revealedCount: number;
    totalHints: number;
    hasMoreHints: boolean;
  } | null;
  transfer: {
    promptAr: string;
    hintsUsedSoFar: number;
  } | null;
  resolved: {
    state: string;
    labelAr: string;
    tone: string;
  } | null;
}

interface SanitizedReport {
  studentName: string;
  completedAt: number | null;
  durationMinutes: number;
  summary: {
    total: number;
    tested: number;
    untested: number;
    demonstrated: number;
    assisted: number;
    misconception: number;
    prereqGap: number;
  };
  remediationPlan: Array<{
    stepNumber: number;
    titleAr: string;
    unit: number;
    domainAr: string;
    statusCode: string;
    statusLabelAr: string;
    statusTone: string;
    noteAr: string;
    prereqNeededAr: string | null;
    alternativeTipAr: string | null;
  }>;
  allItems: Array<{
    index: number;
    titleAr: string;
    unit: number;
    domainAr: string;
    statusCode: string;
    statusLabelAr: string;
    statusShortAr: string;
    statusTone: string;
    hintsUsed: number;
  }>;
}

interface SessionViewResponse {
  sessionToken: string;
  variantCode?: string;
  termLabelAr?: string;
  screen: 'running' | 'report';
  studentName: string;
  track: string;
  trackLabelAr: string;
  totalQuestions: number;
  currentIndex: number;
  progressPips: SessionProgressPip[];
  currentItem: SessionCurrentItem | null;
  report: SanitizedReport | null;
}

interface StudentDiagnosticPortalProps {
  initialTrack?: string;
}

const CYCLE_META: Array<{ key: CycleFilter; labelAr: string }> = [
  { key: 'Primary', labelAr: 'الابتدائي' },
  { key: 'Middle', labelAr: 'المتوسط' },
  { key: 'High', labelAr: 'الثانوي' },
];

const FRIENDLY_TRACK_AR: Record<string, string> = {
  '1AP': 'الأولى ابتدائي',
  '2AP': 'الثانية ابتدائي',
  '3AP': 'الثالثة ابتدائي',
  '4AP': 'الرابعة ابتدائي',
  '5AP': 'الخامسة ابتدائي',
  '1AM': 'الأولى متوسط',
  '2AM': 'الثانية متوسط',
  '3AM': 'الثالثة متوسط',
  '4AM': 'الرابعة متوسط',
  '1AS-ST': 'الأولى ثانوي · علوم وتكنولوجيا',
  '1AS-L': 'الأولى ثانوي · آداب',
  '2AS-SCI': 'الثانية ثانوي · علوم تجريبية',
  '2AS-MT': 'الثانية ثانوي · رياضيات وتقني رياضي',
  '2AS-GE': 'الثانية ثانوي · تسيير واقتصاد',
  '2AS-LP': 'الثانية ثانوي · آداب وفلسفة ولغات',
  '3AS-SE': 'البكالوريا · علوم تجريبية',
  '3AS-M': 'البكالوريا · رياضيات',
  '3AS-TM': 'البكالوريا · تقني رياضي',
  '3AS-GE': 'البكالوريا · تسيير واقتصاد',
  '3AS-LP': 'البكالوريا · آداب وفلسفة ولغات',
};

function friendlyTrackName(track: string, fallback?: string): string {
  return FRIENDLY_TRACK_AR[track] || fallback || track;
}

const CSS = `
.qd{--paper:#FDFCF9;--band:#F3F5F2;--sheet:#FFFFFF;--ink:#141C1A;--muted:#4D5D57;--border:#D9E0DC;--border-strong:#B6C2BC;
  --brand:#0B5D4B;--brand-hover:#084739;--brand-soft:#EAF3F0;--teal:#0B5D4B;--teal-ink:#FDFCF9;--teal-soft:#EAF3F0;
  --blue:#164E9F;--red:#B83227;--red-soft:#FCF1F0;--green:#0B5D4B;--green-soft:#EAF3F0;--amber:#B97409;--amber-soft:#FDF7EB;
  --rule:rgba(20,28,26,.14);
  background:var(--paper);color:var(--ink);min-height:calc(100vh - 64px);padding:32px 0 72px;
  font-family:'Tajawal',system-ui,sans-serif;font-size:17px;line-height:1.8}
.dark .qd{--paper:#0D1316;--band:#131C20;--sheet:#162025;--ink:#EEF2F0;--muted:#9AA9A3;--border:#25333A;--border-strong:#3A4D56;
  --brand:#2EC4A6;--brand-hover:#22A98E;--brand-soft:#142A27;--teal:#2EC4A6;--teal-ink:#081613;--teal-soft:#142A27;
  --blue:#6EA8FE;--red:#F27166;--red-soft:#2B1615;--green:#2EC4A6;--green-soft:#142A27;--amber:#F0B429;--amber-soft:#29200E;
  --rule:rgba(238,242,240,.14)}
.qd *{box-sizing:border-box}
.qd h1,.qd h2,.qd h3,.qd p{margin:0}
.qd h1,.qd h2,.qd h3{font-family:'Alexandria',sans-serif}
.qd button{font:inherit;color:inherit;cursor:pointer;background:none;border:0}
.qd :focus-visible{outline:2px solid var(--brand);outline-offset:2px}
.qd .w{max-width:920px;margin:0 auto;padding:0 22px}
.qd .w.wide{max-width:1040px}
.qd .muted{color:var(--muted)}
.qd .sm{font-size:15px}
.qd .xs{font-size:13.5px}
.qd .c-red{color:var(--red)}
.qd .c-blue{color:var(--blue)}
.qd .c-green{color:var(--green)}
.qd .c-amber{color:var(--amber)}

.qd .sheet{background:var(--sheet);border:1px solid var(--border);border-top:2px solid var(--ink);border-radius:3px;padding:30px 32px}
@media(max-width:600px){.qd .sheet{padding:20px 16px}}
.qd .folio{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 16px;padding-bottom:12px;border-bottom:1px solid var(--border);font-family:'Alexandria',sans-serif;font-size:13px;font-weight:500;color:var(--muted)}
.qd .title-h1{font-size:clamp(1.55rem,3vw,2.2rem);line-height:1.3;font-weight:800;letter-spacing:-.015em;padding:18px 0 14px;border-bottom:1px solid var(--border)}
.qd .sec-h2{font-size:17px;font-weight:700;margin-bottom:12px;color:var(--ink)}
.qd .sec-block{padding-top:24px;margin-top:24px;border-top:1px solid var(--border)}

.qd .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 20px;border-radius:3px;border:1.5px solid var(--border-strong);background:transparent;color:var(--ink);font-family:'Alexandria',sans-serif;font-weight:600;font-size:14px;white-space:nowrap;transition:background-color 120ms ease,border-color 120ms ease,color 120ms ease}
.qd .btn:hover:not(:disabled){border-color:var(--brand);color:var(--brand);background:var(--brand-soft)}
.qd .btn:disabled{opacity:.45;cursor:not-allowed}
.qd .btn.pri{border-color:var(--brand);background:var(--brand);color:#FDFCF9}
.dark .qd .btn.pri{color:#081613}
.qd .btn.pri:hover:not(:disabled){background:var(--brand-hover);border-color:var(--brand-hover);color:#FDFCF9}
.dark .qd .btn.pri:hover:not(:disabled){color:#081613}
.qd .btn.ok{border-color:var(--green);background:var(--green);color:#FDFCF9}
.dark .qd .btn.ok{color:#081613}
.qd .btn.ok:hover:not(:disabled){background:var(--brand-hover);border-color:var(--brand-hover)}
.qd .btn.bad{border-color:var(--red);background:transparent;color:var(--red)}
.qd .btn.bad:hover:not(:disabled){background:var(--red);color:#FDFCF9}
.qd .btn.sm{min-height:36px;padding:0 14px;font-size:13px}

.qd .field-in{display:block;width:100%;height:44px;padding:0 14px;border-radius:3px;border:1px solid var(--border-strong);background:var(--paper);color:var(--ink);font:inherit;font-size:16px}
.qd .field-in:focus{border-color:var(--brand);outline:none}
.qd .tabs{display:inline-flex;flex-wrap:wrap;gap:22px;border-bottom:1px solid var(--border)}
.qd .tab{min-height:38px;padding:0 2px 8px;margin-bottom:-1px;border-bottom:2px solid transparent;font-family:'Alexandria',sans-serif;font-weight:600;font-size:14px;color:var(--muted);transition:color 120ms ease,border-color 120ms ease}
.qd .tab:hover{color:var(--ink)}
.qd .tab[aria-selected=true]{color:var(--brand);border-bottom-color:var(--brand)}

.qd .tracks{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:8px;margin-top:16px}
.qd .track-btn{text-align:right;padding:11px 13px;border-radius:3px;border:1px solid var(--border-strong);background:var(--paper);transition:border-color 120ms ease,background-color 120ms ease,color 120ms ease}
.qd .track-btn:hover{border-color:var(--brand);background:var(--brand-soft)}
.qd .track-btn.on{border-color:var(--brand);background:var(--brand);color:#FDFCF9}
.dark .qd .track-btn.on{color:#081613}
.qd .track-btn .code{font-family:'STIX Two Text',serif;font-weight:700;font-size:16.5px;direction:ltr;display:inline-block}
.qd .track-btn .sub{display:block;font-size:13.5px;opacity:.86;margin-top:2px}

.qd .scopes{display:grid;gap:10px;margin-top:12px}
@media(min-width:680px){.qd .scopes{grid-template-columns:repeat(3,1fr)}}
.qd .scope-btn{text-align:right;padding:14px 16px;border-radius:3px;border:1px solid var(--border-strong);background:var(--paper);transition:border-color 120ms ease,background-color 120ms ease}
.qd .scope-btn:hover{border-color:var(--brand)}
.qd .scope-btn.on{border-color:var(--brand);background:var(--brand-soft);box-shadow:inset 0 0 0 1px var(--brand)}
.qd .scope-btn b{display:block;font-family:'Alexandria',sans-serif;font-size:14.5px;color:var(--ink)}
.qd .scope-btn.on b{color:var(--brand)}
.qd .scope-btn span{display:block;font-size:14px;color:var(--muted);margin-top:4px}

.qd .unit-row{display:flex;flex-wrap:wrap;gap:7px;margin-top:12px}
.qd .unit-btn{min-height:36px;padding:0 13px;border-radius:3px;border:1px solid var(--border-strong);background:var(--sheet);font-family:'Alexandria',sans-serif;font-weight:600;font-size:13px}
.qd .unit-btn.on{border-color:var(--brand);background:var(--brand);color:#FDFCF9}
.dark .qd .unit-btn.on{color:#081613}

.qd .pips{display:flex;gap:4px;margin:14px 0 0}
.qd .pip{flex:1;height:5px;border-radius:1px;background:var(--border)}
.qd .pip.cur{background:var(--ink)}
.qd .pip.green{background:var(--green)}
.qd .pip.amber{background:var(--amber)}
.qd .pip.crimson{background:var(--red)}
.qd .pip.violet{background:var(--blue)}

.qd .notice{padding:13px 16px;border-radius:3px;border:1px solid var(--border);background:var(--band);margin-top:16px;font-size:15.5px}
.qd .notice.good{background:var(--green-soft);border-color:color-mix(in srgb, var(--green) 40%, transparent)}
.qd .notice.warn{background:var(--red-soft);border-color:color-mix(in srgb, var(--red) 40%, transparent)}
.qd .notice.info{background:var(--amber-soft);border-color:color-mix(in srgb, var(--amber) 40%, transparent)}

.qd .stmt-box{margin-top:16px;border-radius:3px;border:1px solid var(--border);background:var(--paper);padding:16px 20px}
.qd .sol-box{margin-top:16px;border-radius:3px;border:1px solid color-mix(in srgb, var(--green) 35%, var(--border));background:var(--green-soft);padding:16px 20px}

.qd .hint-item{padding:13px 16px;border-radius:3px;border:1px solid color-mix(in srgb, var(--amber) 35%, var(--border));background:var(--amber-soft);margin-top:10px}
.qd .hint-item b{display:block;font-family:'Alexandria',sans-serif;font-size:14px;color:var(--amber);margin-bottom:4px}

.qd .kpi-grid{display:grid;grid-template-columns:repeat(2,1fr);margin-top:18px;border-top:1.5px solid var(--ink);border-bottom:1px solid var(--border)}
@media(min-width:680px){.qd .kpi-grid{grid-template-columns:repeat(4,1fr)}}
.qd .kpi{padding:14px 16px;border-inline-start:1px solid var(--border)}
.qd .kpi:first-child{border-inline-start:0}
.qd .kpi .v{font-family:'STIX Two Text',serif;font-size:28px;font-weight:700;line-height:1.15;font-variant-numeric:tabular-nums}
.qd .kpi .l{font-size:13.5px;color:var(--muted);margin-top:3px}

.qd .tbl{width:100%;border-collapse:collapse;font-size:15px;background:var(--sheet);margin-top:14px;border-top:1.5px solid var(--ink);border-bottom:1px solid var(--border)}
.qd .tbl th,.qd .tbl td{border-bottom:1px solid var(--border);padding:11px 12px;text-align:right;vertical-align:top;line-height:1.7}
.qd .tbl th{background:var(--band);font-family:'Alexandria',sans-serif;font-size:13px;font-weight:600;color:var(--muted);white-space:nowrap}

.qd .plan-card{border-radius:3px;border:1px solid color-mix(in srgb, var(--red) 35%, var(--border));background:var(--red-soft);padding:15px 18px;margin-top:12px}
.qd .plan-card.amber{border-color:color-mix(in srgb, var(--amber) 38%, var(--border));background:var(--amber-soft)}
.qd .quiet-links{display:flex;flex-wrap:wrap;align-items:center;gap:14px 20px;margin-top:16px;padding-top:12px;border-top:1px solid var(--border)}
.qd .qlink{display:inline-flex;align-items:center;gap:5px;font-family:'Alexandria',sans-serif;font-size:13px;font-weight:500;color:var(--muted);transition:color 120ms ease}
.qd .qlink:hover:not(:disabled){color:var(--brand)}
.qd .qlink:disabled{opacity:.45;cursor:not-allowed}
.qd .chosen-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;border:1px solid var(--border);background:var(--band);border-radius:3px}
.qd .center{min-height:45vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center}
@media print{.qd .no-print{display:none!important}.qd{background:#fff;padding:0}.qd .sheet{border:1px solid #cbd5e1;box-shadow:none}}
`;

function loadSavedToken(): string | null {
  try {
    const raw = localStorage.getItem(STUDENT_DIAG_TOKEN_KEY);
    return raw && raw.length >= 16 ? raw : null;
  } catch {
    return null;
  }
}

function saveToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(STUDENT_DIAG_TOKEN_KEY, token);
    else localStorage.removeItem(STUDENT_DIAG_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export const StudentDiagnosticPortal: React.FC<StudentDiagnosticPortalProps> = ({
  initialTrack,
}) => {
  const [tracks, setTracks] = useState<PublicTrackMeta[]>([]);
  const [currentPeriod, setCurrentPeriod] = useState<AcademicPeriodInfo | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Setup state
  const [selectedCycle, setSelectedCycle] = useState<CycleFilter>('Middle');
  const [selectedTrack, setSelectedTrack] = useState<string>(initialTrack || '4AM');
  const [pickingTrack, setPickingTrack] = useState<boolean>(!initialTrack);
  const [scope, setScope] = useState<ScopeMode>('term');
  const [selectedTerm, setSelectedTerm] = useState<RequestedTermCode>('auto');
  const [showTermPicker, setShowTermPicker] = useState<boolean>(false);
  const [selectedUnit, setSelectedUnit] = useState<number>(1);
  const [studentName, setStudentName] = useState<string>('');
  const [showReportTable, setShowReportTable] = useState<boolean>(false);

  // Active server-authoritative session state
  const [session, setSession] = useState<SessionViewResponse | null>(null);
  const [hasSavedToken, setHasSavedToken] = useState<boolean>(() => Boolean(loadSavedToken()));
  const [busy, setBusy] = useState<boolean>(false);

  // Local student draft inputs for the CURRENT step only
  const [phase1Input, setPhase1Input] = useState<string>('');
  const [phase1Drawing, setPhase1Drawing] = useState<GeoDrawingSnapshot>(EMPTY_GEO_DRAWING);
  const [probeInput, setProbeInput] = useState<string>('');
  const [backtrackInput, setBacktrackInput] = useState<string>('');
  const [transferInput, setTransferInput] = useState<string>('');

  const resetLocalDrafts = useCallback(() => {
    setPhase1Input('');
    setPhase1Drawing(EMPTY_GEO_DRAWING);
    setProbeInput('');
    setBacktrackInput('');
    setTransferInput('');
  }, []);

  const safeReadJson = async <T,>(res: Response): Promise<T | null> => {
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    try {
      return (await res.json()) as T;
    } catch {
      return null;
    }
  };

  const fetchCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/diag/catalog');
      const data = await safeReadJson<{
        currentPeriod?: AcademicPeriodInfo;
        tracks?: PublicTrackMeta[];
        error?: string;
      }>(res);
      if (!res.ok || !data || !Array.isArray(data.tracks)) {
        throw new Error(data?.error || 'تعذّر الاتصال بخادم الاختبار حالياً. أعد المحاولة بعد قليل.');
      }
      if (data.currentPeriod) {
        setCurrentPeriod(data.currentPeriod);
      }
      setTracks(data.tracks);
      const preferred =
        (initialTrack && data.tracks.find((t) => t.track === initialTrack)) ||
        data.tracks.find((t) => t.track === '4AM') ||
        data.tracks[0];
      if (preferred) {
        setSelectedCycle(preferred.cycle);
        setSelectedTrack(preferred.track);
        const defaultUnit = preferred.termUnits?.[0] ?? preferred.units[0];
        if (defaultUnit !== undefined) setSelectedUnit(defaultUnit);
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error && !err.message.includes('JSON')
          ? err.message
          : 'تعذّر الاتصال بخادم الاختبار حالياً. أعد المحاولة بعد قليل.'
      );
    } finally {
      setLoadingCatalog(false);
    }
  }, [initialTrack]);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  const cycleTracks = useMemo(
    () => tracks.filter((t) => t.cycle === selectedCycle),
    [tracks, selectedCycle]
  );

  const selectedTrackMeta = useMemo(
    () => tracks.find((t) => t.track === selectedTrack) ?? null,
    [tracks, selectedTrack]
  );

  const handleSelectTrack = (trackId: string) => {
    setSelectedTrack(trackId);
    const meta = tracks.find((t) => t.track === trackId);
    if (meta && meta.units.length > 0) {
      setSelectedUnit(meta.termUnits?.[0] ?? meta.units[0]);
    }
  };

  const handleStartDiagnostic = async () => {
    if (!selectedTrackMeta) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/diag/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName: studentName.trim() || 'تلميذ',
          track: selectedTrackMeta.track,
          scope,
          term: scope === 'term' ? selectedTerm : 'auto',
          selectedUnit: scope === 'unit' ? selectedUnit : null,
          preferExamBacked: true,
        }),
      });
      const data = await safeReadJson<SessionViewResponse & { error?: string }>(res);
      if (!res.ok || !data?.sessionToken) {
        throw new Error(data?.error || 'تعذّر بدء الاختبار. أعد المحاولة.');
      }
      saveToken(data.sessionToken);
      setHasSavedToken(true);
      resetLocalDrafts();
      setSession(data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر بدء الاختبار.');
    } finally {
      setBusy(false);
    }
  };

  const handleResumeSavedSession = async () => {
    const token = loadSavedToken();
    if (!token) {
      setHasSavedToken(false);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/diag/sessions/current', {
        headers: { 'X-Diag-Session': token },
      });
      const data = await safeReadJson<SessionViewResponse & { error?: string }>(res);
      if (!res.ok || !data?.sessionToken) {
        saveToken(null);
        setHasSavedToken(false);
        setErrorMsg('انتهت صلاحية الجلسة السابقة. يمكنك بدء اختبار جديد.');
        return;
      }
      saveToken(data.sessionToken);
      resetLocalDrafts();
      setSession(data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setErrorMsg('تعذّر استرجاع الجلسة السابقة.');
    } finally {
      setBusy(false);
    }
  };

  const dispatchAction = async (
    payload: Record<string, unknown>,
    opts?: { resetDrafts?: boolean }
  ) => {
    if (!session) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/diag/sessions/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Diag-Session': session.sessionToken,
        },
        body: JSON.stringify(payload),
      });
      const data = await safeReadJson<SessionViewResponse & { error?: string }>(res);
      if (!res.ok || !data) {
        if (res.status === 404) {
          saveToken(null);
          setHasSavedToken(false);
          setSession(null);
        }
        throw new Error(data?.error || 'تعذّر إرسال الإجابة. أعد المحاولة.');
      }
      if (data.sessionToken) {
        saveToken(data.sessionToken);
      }
      if (opts?.resetDrafts) {
        resetLocalDrafts();
      }
      setSession(data);
      if (data.screen === 'report') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر معالجة الطلب.');
    } finally {
      setBusy(false);
    }
  };

  const currentItem = session?.currentItem ?? null;

  const geoContext = useMemo(() => {
    if (!currentItem) return null;
    const domainHint = /هندسة|أشكال|فضاء/.test(currentItem.domainAr)
      ? 'GEO'
      : /دوال|معطيات|إحصاء|احتمال/.test(currentItem.domainAr)
        ? 'DAT'
        : undefined;
    return detectGeoContext(
      currentItem.statementAr,
      domainHint,
      currentItem.hasFigure,
      currentItem.actionVerbAr
    );
  }, [currentItem]);

  const hasDrawingContent =
    phase1Drawing.points.length > 0 ||
    phase1Drawing.shapes.length > 0 ||
    phase1Drawing.strokes.length > 0;

  const shell = (children: React.ReactNode, wide = false) => (
    <div className="qd">
      <style>{CSS}</style>
      <div className={wide ? 'w wide' : 'w'}>{children}</div>
    </div>
  );

  if (loadingCatalog) {
    return shell(
      <div className="center">
        <Loader2 size={24} className="animate-spin" />
        <p style={{ fontSize: 18 }}>جاري تحضير ورقة الاختبار…</p>
      </div>
    );
  }

  if (!session && tracks.length === 0) {
    return shell(
      <div className="center">
        <AlertCircle size={26} className="c-red" />
        <h2>تعذّر فتح الاختبار</h2>
        <p className="muted sm">{errorMsg || 'تعذّر تحميل الأسئلة حالياً. أعد المحاولة بعد قليل.'}</p>
        <button type="button" className="btn pri" onClick={() => void fetchCatalog()}>
          <RefreshCw size={15} />
          أعد المحاولة
        </button>
      </div>
    );
  }

  // ===================== SETUP SCREEN (SIMPLE & DIRECT) =====================
  if (!session) {
    const activeTrackTitle = selectedTrackMeta
      ? friendlyTrackName(selectedTrackMeta.track, selectedTrackMeta.streamAr)
      : friendlyTrackName(selectedTrack);

    return shell(
      <div className="sheet">
        <h1 className="title-h1" style={{ paddingTop: 0 }}>
          لنبدأ الاختبار
        </h1>

        {errorMsg && (
          <div className="notice warn" role="alert">
            {errorMsg}
          </div>
        )}

        {hasSavedToken && (
          <div
            className="notice info"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <span>لديك اختبار سابق لم تكمله بعد.</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn sm pri"
                disabled={busy}
                onClick={() => void handleResumeSavedSession()}
              >
                أكمل من حيث توقّفت
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  saveToken(null);
                  setHasSavedToken(false);
                }}
              >
                ابدأ من جديد
              </button>
            </div>
          </div>
        )}

        <div className="sec-block" style={{ borderTop: 0, marginTop: 14, paddingTop: 6 }}>
          {!pickingTrack ? (
            <div className="chosen-bar">
              <div>
                <span className="xs muted" style={{ display: 'block' }}>
                  سنتك الدراسية
                </span>
                <strong style={{ fontFamily: "'Alexandria', sans-serif", fontSize: 17 }}>
                  {activeTrackTitle}
                </strong>
              </div>
              <button
                type="button"
                className="btn sm"
                onClick={() => setPickingTrack(true)}
              >
                تغيير السنة
              </button>
            </div>
          ) : (
            <div>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  marginBottom: 12,
                }}
              >
                <h2 className="sec-h2" style={{ marginBottom: 0 }}>
                  اختر سنتك الدراسية
                </h2>
                <div className="tabs" role="tablist" aria-label="الأطوار الدراسية">
                  {CYCLE_META.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      role="tab"
                      aria-selected={selectedCycle === c.key}
                      className="tab"
                      onClick={() => {
                        setSelectedCycle(c.key);
                        const first = tracks.find((t) => t.cycle === c.key);
                        if (first) handleSelectTrack(first.track);
                      }}
                    >
                      {c.labelAr}
                    </button>
                  ))}
                </div>
              </div>

              <div className="tracks">
                {cycleTracks.map((t) => (
                  <button
                    key={t.track}
                    type="button"
                    className={`track-btn ${selectedTrack === t.track ? 'on' : ''}`}
                    onClick={() => {
                      handleSelectTrack(t.track);
                      setPickingTrack(false);
                    }}
                  >
                    <span
                      style={{
                        display: 'block',
                        fontFamily: "'Alexandria', sans-serif",
                        fontWeight: 600,
                        fontSize: 14,
                      }}
                    >
                      {friendlyTrackName(t.track, t.streamAr)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div style={{ marginTop: 20 }}>
            <label style={{ display: 'block', maxWidth: 360 }}>
              <span
                className="sm"
                style={{
                  display: 'block',
                  marginBottom: 6,
                  fontFamily: "'Alexandria', sans-serif",
                  fontWeight: 600,
                }}
              >
                اسمك الأول (اختياري)
              </span>
              <input
                type="text"
                className="field-in"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="مثال: أمين"
                maxLength={60}
              />
            </label>
          </div>
        </div>

        <div className="sec-block">
          <h2 className="sec-h2">ماذا تريد أن تراجع؟</h2>
          {(() => {
            const effectiveTerm: AcademicTermCode =
              selectedTerm === 'auto' ? (currentPeriod?.term ?? 'T1') : selectedTerm;
            const termTitleAr =
              selectedTerm === 'auto'
                ? (currentPeriod?.shortLabelAr ?? 'الفصل الحالي')
                : effectiveTerm === 'T1'
                  ? 'الفصل الأول'
                  : effectiveTerm === 'T2'
                    ? 'الفصل الثاني'
                    : effectiveTerm === 'T3'
                      ? 'الفصل الثالث'
                      : 'كل السنة';
            const termSubAr =
              selectedTerm === 'auto' && currentPeriod?.hintAr
                ? currentPeriod.hintAr
                : effectiveTerm === 'all'
                  ? 'أسئلة متنوّعة من كل مقاطع السنة الدراسية'
                  : `أسئلة مختارة من مقاطع ${termTitleAr} فقط`;
            const termQuestionCount =
              selectedTerm === 'auto'
                ? (selectedTrackMeta?.termCount ?? selectedTrackMeta?.quickCount ?? 7)
                : (selectedTrackMeta?.quickCount ?? 7);

            return (
              <>
                <div className="scopes" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
                  <button
                    type="button"
                    className={`scope-btn ${scope === 'term' ? 'on' : ''}`}
                    onClick={() => setScope('term')}
                  >
                    <b>
                      اختبار {termTitleAr} ({termQuestionCount} أسئلة)
                    </b>
                    <span>{termSubAr}</span>
                  </button>
                  <button
                    type="button"
                    className={`scope-btn ${scope === 'unit' ? 'on' : ''}`}
                    onClick={() => setScope('unit')}
                  >
                    <b>مقطع واحد فقط</b>
                    <span>مناسب للمراجعة قبل الفرض</span>
                  </button>
                </div>

                {scope === 'unit' && selectedTrackMeta && selectedTrackMeta.units.length > 0 && (
                  <div className="unit-row" aria-label="اختر المقطع">
                    {selectedTrackMeta.units.map((u) => (
                      <button
                        key={u}
                        type="button"
                        className={`unit-btn ${selectedUnit === u ? 'on' : ''}`}
                        onClick={() => setSelectedUnit(u)}
                      >
                        المقطع {u}
                      </button>
                    ))}
                  </div>
                )}

                <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: '8px 18px' }}>
                  <button
                    type="button"
                    className="qlink"
                    onClick={() => setShowTermPicker((v) => !v)}
                  >
                    {showTermPicker
                      ? 'إخفاء اختيار الفصل'
                      : `الفترة الحالية: ${currentPeriod?.labelAr ?? 'الفصل الحالي'} — تغيير الفصل؟`}
                  </button>
                  <button
                    type="button"
                    className="qlink"
                    onClick={() => setScope(scope === 'full' ? 'term' : 'full')}
                  >
                    {scope === 'full'
                      ? `✓ اخترت الاختبار الشامل (${selectedTrackMeta?.fullCount ?? 16} سؤالاً) — عودة للفصل`
                      : `الاختبار الشامل لكل السنة (${selectedTrackMeta?.fullCount ?? 16} سؤالاً)`}
                  </button>
                </div>

                {showTermPicker && (
                  <div className="unit-row" aria-label="اختيار الفصل الدراسي">
                    {(
                      [
                        { id: 'auto', label: `تلقائي (${currentPeriod?.shortLabelAr ?? 'الحالي'})` },
                        { id: 'T1', label: 'الفصل الأول' },
                        { id: 'T2', label: 'الفصل الثاني' },
                        { id: 'T3', label: 'الفصل الثالث' },
                        { id: 'all', label: 'مراجعة عامة' },
                      ] as Array<{ id: RequestedTermCode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`unit-btn ${scope === 'term' && selectedTerm === opt.id ? 'on' : ''}`}
                        onClick={() => {
                          setScope('term');
                          setSelectedTerm(opt.id);
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </>
            );
          })()}
        </div>

        <div className="sec-block" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
          <p className="sm muted">
            يُجهّز لك النظام نموذجاً خاصاً بك، ويمكنك الحل هنا أو على دفترك.
          </p>
          <button
            type="button"
            className="btn pri"
            style={{ minHeight: 50, padding: '0 28px', fontSize: 15.5 }}
            disabled={busy || !selectedTrackMeta}
            onClick={() => void handleStartDiagnostic()}
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : null}
            <span>ابدأ الاختبار الآن</span>
            <ArrowLeft size={17} />
          </button>
        </div>
      </div>
    );
  }

  // ===================== REPORT SCREEN (CLEAR & SCANNABLE) =====================
  if (session.screen === 'report' && session.report) {
    const rep = session.report;
    const needsWorkCount = rep.summary.misconception + rep.summary.prereqGap;
    const greetingName = rep.studentName && rep.studentName !== 'تلميذ' ? ` يا ${rep.studentName}` : '';

    return shell(
      <div className="sheet">
        <div className="folio">
          <span>
            {friendlyTrackName(session.track, session.trackLabelAr)}
            {session.termLabelAr ? ` · ${session.termLabelAr}` : ''}
            {session.variantCode ? ` · ${session.variantCode}` : ''}
          </span>
          <span>المدة: {rep.durationMinutes} دقيقة</span>
        </div>

        <h1 className="title-h1">انتهيت{greetingName} — هذه نتيجتك</h1>

        <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div className="kpi">
            <div className="v c-green">{rep.summary.demonstrated}</div>
            <div className="l">دروس متقنة</div>
          </div>
          <div className="kpi">
            <div className="v c-amber">{rep.summary.assisted}</div>
            <div className="l">للتثبيت</div>
          </div>
          <div className="kpi">
            <div className="v c-red">{needsWorkCount}</div>
            <div className="l">تحتاج مراجعة</div>
          </div>
        </div>

        <div className="sec-block">
          <h2 className="sec-h2">ماذا تراجع أولاً؟</h2>
          {rep.remediationPlan.length === 0 ? (
            <div className="notice good">
              أحسنت! أجبت عن كل الدروس بشكل ممتاز. يمكنك الآن تجربة مقطع آخر أو التدرّب على تمارين إضافية.
            </div>
          ) : (
            rep.remediationPlan.map((item) => (
              <div
                key={item.stepNumber}
                className={`plan-card ${item.statusTone === 'amber' ? 'amber' : ''}`}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                  <strong style={{ fontFamily: "'Alexandria', sans-serif", fontSize: 15.5 }}>
                    {item.stepNumber}. {item.titleAr}
                  </strong>
                  <span className="xs muted">المقطع {item.unit}</span>
                </div>
                {item.prereqNeededAr && (
                  <p className="sm c-red" style={{ marginTop: 6, fontWeight: 700 }}>
                    راجع أولاً هذه القاعدة السابقة: {item.prereqNeededAr}
                  </p>
                )}
                <p className="sm" style={{ marginTop: 6 }}>
                  <MathText text={item.noteAr} />
                </p>
                {item.alternativeTipAr && (
                  <p className="sm muted" style={{ marginTop: 4 }}>
                    نصيحة: <MathText text={item.alternativeTipAr} />
                  </p>
                )}
              </div>
            ))
          )}
        </div>

        <div className="sec-block">
          <button
            type="button"
            className="qlink no-print"
            onClick={() => setShowReportTable((v) => !v)}
          >
            {showReportTable ? 'إخفاء جدول تفاصيل الأسئلة' : `عرض تفاصيل كل الأسئلة (${rep.allItems.length})`}
          </button>

          {showReportTable && (
            <div style={{ overflowX: 'auto', marginTop: 10 }}>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>الدرس</th>
                    <th>المقطع</th>
                    <th>النتيجة</th>
                  </tr>
                </thead>
                <tbody>
                  {rep.allItems.map((row) => (
                    <tr key={row.index}>
                      <td>{row.index}</td>
                      <td>{row.titleAr}</td>
                      <td>المقطع {row.unit}</td>
                      <td
                        style={{ fontWeight: 700 }}
                        className={
                          row.statusTone === 'green'
                            ? 'c-green'
                            : row.statusTone === 'amber'
                              ? 'c-amber'
                              : row.statusTone === 'crimson'
                                ? 'c-red'
                                : ''
                        }
                      >
                        {row.statusLabelAr}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="sec-block no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button type="button" className="btn pri" onClick={() => window.print()}>
            <Printer size={16} />
            طباعة النتيجة
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              saveToken(null);
              setHasSavedToken(false);
              setShowReportTable(false);
              resetLocalDrafts();
              setSession(null);
            }}
          >
            <RotateCcw size={16} />
            اختبار جديد
          </button>
        </div>
      </div>
    );
  }

  // ===================== RUNNING SCREEN (CALM & FOCUSED) =====================
  if (!currentItem) {
    return shell(<div className="center">جاري تجهيز السؤال…</div>);
  }

  const hasTypedOrDrawn = Boolean(phase1Input.trim() || hasDrawingContent);

  return shell(
    <div className="sheet">
      <div className="folio">
        <span style={{ color: 'var(--ink)', fontWeight: 700 }}>
          السؤال {currentItem.questionNumber} من {session.totalQuestions}
        </span>
        <div className="no-print" style={{ display: 'inline-flex', alignItems: 'center', gap: 16 }}>
          <span>
            {friendlyTrackName(session.track, session.trackLabelAr)}
            {session.termLabelAr ? ` · ${session.termLabelAr}` : ''}
            {session.variantCode ? ` · ${session.variantCode}` : ''}
          </span>
          <button
            type="button"
            className="qlink"
            disabled={busy}
            onClick={() => void dispatchAction({ action: 'finish_early' })}
          >
            إنهاء الاختبار
          </button>
        </div>
      </div>

      <div className="pips" aria-label="تقدّم الاختبار">
        {session.progressPips.map((p) => (
          <div
            key={p.index}
            className={`pip ${p.isCurrent ? 'cur' : p.tone}`}
            title={`سؤال ${p.index + 1}`}
          />
        ))}
      </div>

      {errorMsg && (
        <div className="notice warn" role="alert">
          {errorMsg}
        </div>
      )}

      <div style={{ marginTop: 20 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.4 }}>
          {currentItem.lessonTitleAr}
        </h1>
      </div>

      {/* Question Statement */}
      <div className="stmt-box">
        <ExamStatementLines text={currentItem.statementAr} extraMarginLines={0} />
      </div>

      {/* Automatic Geometry / Graph Figure when applicable */}
      {geoContext && (
        <GeoGraphFigure detection={geoContext} hasFigure={currentItem.hasFigure} />
      )}

      {/* Server Feedback Notice */}
      {currentItem.feedback && (
        <div className={`notice ${currentItem.feedback.tone}`}>
          <MathText text={currentItem.feedback.message} />
        </div>
      )}

      {/* PHASE 1: Student Attempt */}
      {currentItem.phase === 'phase1' && (
        <div className="sec-block">
          <MathAnswerInput
            value={phase1Input}
            onChange={setPhase1Input}
            level={keypadLevelForTrack(session.track)}
            label="اكتب حلك هنا"
            onSubmit={() =>
              void dispatchAction({
                action: 'submit_phase1',
                answer: phase1Input,
                hasDrawing: hasDrawingContent,
              })
            }
            placeholder="اكتب إجابتك هنا أو استعمل الأرقام بالأسفل…"
            extraMarginLines={1}
            geoSymbols={Boolean(geoContext?.needsGeoSymbols)}
            enableDrawingPad={Boolean(geoContext?.needsDrawing)}
            preferredBoard={geoContext?.preferredBoard ?? 'plane'}
            drawing={phase1Drawing}
            onDrawingChange={setPhase1Drawing}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 18 }}>
            {hasTypedOrDrawn ? (
              <>
                <button
                  type="button"
                  className="btn pri"
                  style={{ minHeight: 48, padding: '0 24px' }}
                  disabled={busy}
                  onClick={() =>
                    void dispatchAction({
                      action: 'submit_phase1',
                      answer: phase1Input,
                      hasDrawing: hasDrawingContent,
                    })
                  }
                >
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={16} />}
                  تحقّق من إجابتي
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    void dispatchAction({
                      action: 'submit_phase1',
                      answer: phase1Input,
                      hasDrawing: hasDrawingContent,
                    })
                  }
                >
                  <Eye size={16} />
                  أجبت على دفتري
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn pri"
                style={{ minHeight: 48, padding: '0 24px' }}
                disabled={busy}
                onClick={() =>
                  void dispatchAction({
                    action: 'submit_phase1',
                    answer: phase1Input,
                    hasDrawing: hasDrawingContent,
                  })
                }
              >
                {busy ? <Loader2 size={15} className="animate-spin" /> : <Eye size={16} />}
                أجبت على دفتري — اعرض الحل
              </button>
            )}
          </div>

          <div className="quiet-links no-print">
            <button
              type="button"
              className="qlink"
              disabled={busy}
              onClick={() => void dispatchAction({ action: 'skip_item' }, { resetDrafts: true })}
            >
              <SkipForward size={14} />
              تجاوز هذا السؤال
            </button>
            {currentItem.altCount > 1 && (
              <button
                type="button"
                className="qlink"
                disabled={busy}
                onClick={() => void dispatchAction({ action: 'switch_alt' }, { resetDrafts: true })}
              >
                <Shuffle size={14} />
                جرّب سؤالاً آخر
              </button>
            )}
            {currentItem.cascadeRisk && (
              <button
                type="button"
                className="qlink"
                disabled={busy}
                onClick={() => void dispatchAction({ action: 'toggle_isolated' })}
              >
                {currentItem.useIsolatedGivens ? 'عرض النص الأصلي' : 'بسّط المعطيات'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* PHASE 1 RUBRIC: Self-Check against Official Model Solution */}
      {currentItem.phase === 'phase1_rubric' && currentItem.modelSolution && (
        <div className="sec-block">
          <h2 className="sec-h2">الحل النموذجي — قارن إجابتك</h2>

          {hasDrawingContent && (
            <div style={{ marginBottom: 14 }}>
              <p className="sm muted" style={{ marginBottom: 6 }}>
                رسمك الذي أنجزته:
              </p>
              <GeoGraphPad
                value={phase1Drawing}
                onChange={setPhase1Drawing}
                readOnly
                initialBoard={geoContext?.preferredBoard ?? 'plane'}
              />
            </div>
          )}

          <div className="sol-box">
            <SolutionStepLines text={currentItem.modelSolution.expectedAnswerAr} extraMarginLines={1} />

            {currentItem.modelSolution.acceptedAlternativesAr && (
              <p className="sm muted" style={{ marginTop: 10 }}>
                طرق مقبولة أخرى: <MathText text={currentItem.modelSolution.acceptedAlternativesAr} />
              </p>
            )}
            {currentItem.modelSolution.triggerClueAr && (
              <p className="sm c-blue" style={{ marginTop: 6 }}>
                كيف نعرف الطريقة؟ <MathText text={currentItem.modelSolution.triggerClueAr} />
              </p>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
            <button
              type="button"
              className="btn ok"
              disabled={busy}
              onClick={() => void dispatchAction({ action: 'rubric_phase1', passed: true })}
            >
              <CheckCircle2 size={16} />
              إجابتي صحيحة وطابقت الحل
            </button>
            <button
              type="button"
              className="btn bad"
              disabled={busy}
              onClick={() => void dispatchAction({ action: 'rubric_phase1', passed: false })}
            >
              <XCircle size={16} />
              أخطأت أو لم أستطع إكمال الحل
            </button>
          </div>
        </div>
      )}

      {/* PHASE 2: Quick Verification Question */}
      {currentItem.phase === 'phase2_probe' && currentItem.probe && (
        <div className="sec-block">
          <h2 className="sec-h2">سؤال قصير للتحقق ({currentItem.probe.durationMin} دقيقة)</h2>
          <div className="stmt-box">
            <MathText text={currentItem.probe.promptAr} />
          </div>
          <div style={{ marginTop: 14 }}>
            <MathAnswerInput
              value={probeInput}
              onChange={setProbeInput}
              level={keypadLevelForTrack(session.track)}
              onSubmit={() => void dispatchAction({ action: 'submit_probe', answer: probeInput })}
              placeholder="اكتب إجابتك المختصرة هنا…"
              compact
              geoSymbols={Boolean(geoContext?.needsGeoSymbols)}
            />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
            <button
              type="button"
              className="btn pri"
              disabled={busy}
              onClick={() => void dispatchAction({ action: 'submit_probe', answer: probeInput })}
            >
              تحقّق من الإجابة
            </button>
          </div>
        </div>
      )}

      {/* PHASE 2 RUBRIC */}
      {currentItem.phase === 'phase2_rubric' && currentItem.probe && (
        <div className="sec-block">
          <h2 className="sec-h2">الحل المختصر للسؤال القصير</h2>
          <div className="sol-box">
            <MathText text={currentItem.probe.expectedAnswerAr || ''} />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
            <button
              type="button"
              className="btn ok"
              disabled={busy}
              onClick={() => void dispatchAction({ action: 'rubric_probe', passed: true })}
            >
              <CheckCircle2 size={16} />
              أجبت بشكل صحيح
            </button>
            <button
              type="button"
              className="btn bad"
              disabled={busy}
              onClick={() => void dispatchAction({ action: 'rubric_probe', passed: false })}
            >
              <XCircle size={16} />
              ما زلت أجد فيه صعوبة
            </button>
          </div>
        </div>
      )}

      {/* BACKTRACK: Prerequisite Check */}
      {currentItem.phase === 'backtrack' && currentItem.backtrack && (
        <div className="sec-block">
          <h2 className="sec-h2">
            تحقق سريع من قاعدة سابقة: {currentItem.backtrack.prereqTitleAr} ({currentItem.backtrack.prereqTrack})
          </h2>
          {currentItem.backtrack.rationaleAr && (
            <p className="sm muted" style={{ marginBottom: 10 }}>
              <MathText text={currentItem.backtrack.rationaleAr} />
            </p>
          )}
          <div className="stmt-box">
            <MathText text={currentItem.backtrack.promptAr} />
          </div>
          <div style={{ marginTop: 14 }}>
            <MathAnswerInput
              value={backtrackInput}
              onChange={setBacktrackInput}
              onSubmit={() =>
                void dispatchAction({ action: 'submit_backtrack', answer: backtrackInput })
              }
              placeholder="أجب عن سؤال القاعدة السابقة…"
              compact
            />
          </div>
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              className="btn pri"
              disabled={busy}
              onClick={() =>
                void dispatchAction({ action: 'submit_backtrack', answer: backtrackInput })
              }
            >
              تحقّق من القاعدة السابقة
            </button>
          </div>
        </div>
      )}

      {/* BACKTRACK RUBRIC */}
      {currentItem.phase === 'backtrack_rubric' && currentItem.backtrack && (
        <div className="sec-block">
          <h2 className="sec-h2">إجابة القاعدة السابقة</h2>
          <div className="sol-box">
            <MathText text={currentItem.backtrack.expectedAnswerAr || ''} />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
            <button
              type="button"
              className="btn ok"
              disabled={busy}
              onClick={() => void dispatchAction({ action: 'rubric_backtrack', passed: true })}
            >
              <CheckCircle2 size={16} />
              أعرف هذه القاعدة جيداً
            </button>
            <button
              type="button"
              className="btn bad"
              disabled={busy}
              onClick={() => void dispatchAction({ action: 'rubric_backtrack', passed: false })}
            >
              <XCircle size={16} />
              أحتاج مراجعة هذه القاعدة أولاً
            </button>
          </div>
        </div>
      )}

      {/* PHASE 3: Guided Hints (Strictly Progressive 1-by-1 from Server) */}
      {currentItem.phase === 'phase3_remediation' && currentItem.remediation && (
        <div className="sec-block">
          <h2 className="sec-h2">توضيح وتلميحات متدرّجة</h2>

          {currentItem.remediation.commonTrapAr && (
            <div className="notice warn">
              <strong>انتبه لهذا الخطأ الشائع: </strong>
              <MathText text={currentItem.remediation.commonTrapAr} />
            </div>
          )}

          {currentItem.remediation.misconceptionAnalysisAr && (
            <div className="notice info">
              <MathText text={currentItem.remediation.misconceptionAnalysisAr} />
            </div>
          )}

          {currentItem.remediation.hintsRevealed.map((h) => (
            <div key={h.level} className="hint-item">
              <b>{h.roleLabelAr}</b>
              <MathText text={h.textAr} />
            </div>
          ))}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
            {currentItem.remediation.hasMoreHints && (
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => void dispatchAction({ action: 'reveal_hint' })}
              >
                <HelpCircle size={16} />
                اعرض التلميح التالي ({currentItem.remediation.revealedCount + 1}/
                {currentItem.remediation.totalHints})
              </button>
            )}
            <button
              type="button"
              className="btn pri"
              disabled={busy}
              onClick={() => void dispatchAction({ action: 'skip_to_transfer' })}
            >
              جرّب تمريناً مشابهاً بمفردك
              <ChevronLeft size={16} />
            </button>
          </div>
        </div>
      )}

      {/* PHASE 3 TRANSFER: Independent Transfer Task */}
      {currentItem.phase === 'phase3_transfer' && currentItem.transfer && (
        <div className="sec-block">
          <h2 className="sec-h2">تمرين مشابه لتثبيت الفكرة (بمفردك)</h2>
          <div className="stmt-box">
            <MathText text={currentItem.transfer.promptAr} />
          </div>
          <div style={{ marginTop: 14 }}>
            <MathAnswerInput
              value={transferInput}
              onChange={setTransferInput}
              level={keypadLevelForTrack(session.track)}
              placeholder="اكتب محاولتك هنا أو على دفترك…"
              compact
              geoSymbols={Boolean(geoContext?.needsGeoSymbols)}
            />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
            <button
              type="button"
              className="btn ok"
              disabled={busy}
              onClick={() =>
                void dispatchAction({
                  action: 'resolve_transfer',
                  passed: true,
                  answer: transferInput,
                })
              }
            >
              <CheckCircle2 size={16} />
              نجحت في حله بمفردي
            </button>
            <button
              type="button"
              className="btn bad"
              disabled={busy}
              onClick={() =>
                void dispatchAction({
                  action: 'resolve_transfer',
                  passed: false,
                  answer: transferInput,
                })
              }
            >
              <XCircle size={16} />
              ما زلت أحتاج مراجعة هذا الدرس
            </button>
          </div>
        </div>
      )}

      {/* RESOLVED: Next Question */}
      {currentItem.phase === 'resolved' && currentItem.resolved && (
        <div className="sec-block">
          {currentItem.modelSolution && (
            <div className="sol-box" style={{ marginBottom: 16 }}>
              <strong style={{ display: 'block', marginBottom: 6 }}>الحل النموذجي:</strong>
              <SolutionStepLines text={currentItem.modelSolution.expectedAnswerAr} extraMarginLines={1} />
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ fontWeight: 700 }}>
              النتيجة المسجّلة: {currentItem.resolved.labelAr}
            </span>
            <button
              type="button"
              className="btn pri"
              disabled={busy}
              onClick={() => void dispatchAction({ action: 'next_item' }, { resetDrafts: true })}
            >
              {currentItem.questionNumber < session.totalQuestions
                ? 'السؤال التالي'
                : 'عرض ورقة النتيجة وخطة المراجعة'}
              <ArrowLeft size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
