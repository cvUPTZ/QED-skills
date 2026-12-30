import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Clock,
  Contrast,
  Eye,
  HelpCircle,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  SkipForward,
  X,
  XCircle,
} from 'lucide-react';
import '../styles/diagnosticV2.css';
import { QEDMonogramV2 } from './QEDBrandMark';
import { StudentRemediationLoopPanel } from './StudentRemediationLoopPanel';
import { MathText, SolutionStepLines } from './MathText';
import { EMPTY_GEO_DRAWING, GeoDrawingSnapshot, GeoGraphPad, hasGeoDrawingContent } from './GeoGraphPad';
import { extractExerciseStructure } from '../lib/examLineFormatter';
import { AnswerPrimitiveKind, classifySubQuestion } from '../lib/subQuestionClassifier';
import {
  EMPTY_SILENT_DRAFT,
  GridTableComposer,
  ManualPrimitiveOverride,
  MathSlotInput,
  OperationsListComposer,
  PromptFigureWithZoom,
  SelectOrderBoard,
  SilentDraftPanel,
  SilentDraftState,
  StructuredProofCard,
  TeacherSlideOverDrawer,
} from './DiagnosticPrimitives';
import { PaperDiagnosticPacket, PaperDiagnosticSheet } from './PaperDiagnosticSheet';
import { exportElementsToA4Pdf, isEmbeddedIframe } from '../lib/paperPdfExport';
import { inferTextbook4amRefFromText } from '../lib/textbook4amMap';
import { ResponseRenderer } from './responseSystem/ResponseRenderer';
import {
  createInitialSubmissionFields,
  restoreSubmission,
  serializeSubmission,
  validateSubmission,
  type ClientSafeResponseContract,
  type FieldResponseValue,
} from '../lib/responseSystem';

export const STUDENT_DIAG_TOKEN_KEY = 'qed_student_diag_token_v2';

function summarizeContractFieldsForAnswer(fields: Record<string, FieldResponseValue>): string {
  const parts: string[] = [];
  for (const val of Object.values(fields)) {
    if (!val || typeof val !== 'object') continue;
    switch (val.kind) {
      case 'numeric_value':
        if (val.dont_know) {
          parts.push('لا أعرف');
        } else if (val.raw_text.trim()) {
          parts.push(val.unit ? `${val.raw_text.trim()} ${val.unit}` : val.raw_text.trim());
        }
        break;
      case 'choice_selection':
        if (val.dont_know) parts.push('لا أعرف');
        else if (val.selected_choice_id) parts.push(val.selected_choice_id);
        break;
      case 'structured_math_expression':
        if (val.raw_input.trim()) parts.push(val.raw_input.trim());
        break;
      case 'ordered_solution_steps': {
        const joined = val.steps.map((s) => s.expression_raw.trim()).filter(Boolean).join(' ؛ ');
        if (joined) parts.push(joined);
        break;
      }
      case 'structured_table_grid': {
        const vals: string[] = [];
        for (const row of Object.values(val.cells)) {
          for (const cell of Object.values(row)) {
            if (cell.trim()) vals.push(cell.trim());
          }
        }
        if (vals.length > 0) parts.push(vals.join(' | '));
        break;
      }
      case 'structured_text_reasoning':
        if (val.text_ar.trim()) parts.push(val.text_ar.trim());
        break;
    }
  }
  return parts.join(' — ').slice(0, 4000);
}

type CycleFilter = 'Primary' | 'Middle' | 'High';
type ScopeMode = 'term' | 'quick' | 'unit' | 'full';
type AcademicTermCode = 'T1' | 'T2' | 'T3' | 'all';
type RequestedTermCode = 'auto' | AcademicTermCode;
type TimingSignal = 'impulsive_slip' | 'fluent_mastery' | 'normal' | 'deliberate' | 'stalled';

const IMPULSIVE_SLIP_BADGE_AR = 'إجابة سريعة — تحقّق من التركيز قبل المتابعة';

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
  skillId?: string;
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
  figureStatementAr?: string;
  hasFigure: boolean;
  actionVerbAr: string;
  cascadeRisk: boolean;
  useIsolatedGivens: boolean;
  altCount: number;
  altIndex: number;
  primaryDiagnosticSource?: string;
  isKbDraftStub?: boolean;
  qaGate?: string;
  qaBadgeAr?: string;
  elapsedMs?: number | null;
  timingSignal?: TimingSignal | null;
  timingNoteAr?: string | null;
  feedback: { tone: 'good' | 'warn' | 'info'; message: string; timingSignal?: TimingSignal | null } | null;
  responseContract?: ClientSafeResponseContract | null;
  contractSummary?: {
    questionId: string;
    earnedPoints: number;
    maxPoints: number;
    overallStatus: 'correct' | 'partial_credit' | 'incorrect' | 'invalid_incomplete' | 'dont_know';
    arithmeticSlipDetected: boolean;
    diagnosticSummaryAr: string;
    misconceptionLabelsAr: string[];
  } | null;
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

interface RemediationLoopPlan {
  workedExampleAr: string;
  guidedPracticeHints: string[];
  independentTransferTaskAr: string;
  delayedRetentionCheckAr: string;
  onpsReferenceAr?: string;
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
    insufficientEvidence?: number;
    prereqGap: number;
  };
  epistemicLegendAr?: {
    observedPerformance: string;
    estimatedMastery: string;
    suspectedGap: string;
    misconceptionHypothesis: string;
    insufficientEvidence: string;
  };
  scientificNeutralityAr?: string;
  timingSummary?: {
    avgElapsedMs: number | null;
    impulsiveSlipCount: number;
    stalledCount: number;
  } | null;
  remediationPlan: Array<{
    stepNumber: number;
    titleAr: string;
    unit: number;
    domainAr: string;
    statusCode: string;
    statusLabelAr: string;
    statusTone: string;
    epistemicCategory?: string;
    epistemicLabelAr?: string;
    noteAr: string;
    prereqNeededAr: string | null;
    alternativeTipAr: string | null;
    remediationLoop?: RemediationLoopPlan;
    elapsedMs?: number | null;
    timingSignal?: TimingSignal | null;
  }>;
  allItems: Array<{
    index: number;
    skillId?: string;
    titleAr: string;
    unit: number;
    domainAr: string;
    statusCode: string;
    statusLabelAr: string;
    statusShortAr: string;
    statusTone: string;
    epistemicCategory?: string;
    epistemicLabelAr?: string;
    hintsUsed: number;
    elapsedMs?: number | null;
    timingSignal?: TimingSignal | null;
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
  currentSkill?: { skillId?: string } | null;
  progressPips: SessionProgressPip[];
  publicationGate?: {
    previewMode: 'student_published_only' | 'educator_preview';
    totalInScope: number;
    publishedCount: number;
    blockedCount: number;
    noticeAr: string | null;
  };
  currentItem: SessionCurrentItem | null;
  report: SanitizedReport | null;
}

export interface StudentDiagnosticPortalProps {
  initialTrack?: string;
  darkMode?: boolean;
  onToggleDark?: () => void;
  onNavigateLanding?: () => void;
  onOpenTextbook4AM?: (pageId?: string) => void;
  onOpenTextbook1AS?: (pageId?: string) => void;
  onOpenTextbook2AS?: (pageId?: string) => void;
  educatorToken?: string | null;
  onEducatorAuthenticated?: (token: string) => void;
}

function normalizeDiagnosticTrackId(raw?: string): string | undefined {
  if (!raw) return undefined;
  const up = raw.trim().toUpperCase();
  if (up === '2AS-SE' || up === '2AS-M' || up === '2AS-TM') return '2AS-SCI';
  if (up === '1AS') return '1AS-ST';
  return raw.trim();
}

function resolveBookThemeForTrack(track?: string): '4am' | '1as' | '2as' | '3as' | 'primary' {
  if (!track) return '4am';
  const up = track.toUpperCase();
  if (up.startsWith('2AS')) return '2as';
  if (up.startsWith('1AS')) return '1as';
  if (up.startsWith('3AS')) return '3as';
  if (up.endsWith('AP')) return 'primary';
  return '4am';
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

function secondaryPhaseNote(phase: SessionCurrentItem['phase']): {
  label: string;
  tone: '' | 'warn' | 'amber';
} | null {
  switch (phase) {
    case 'phase1':
      return null; // Keep phase 1 completely clean — zero useless status pill
    case 'phase1_rubric':
      return { label: 'مطابقة الحل النموذجي', tone: '' };
    case 'phase2_probe':
    case 'phase2_rubric':
      return { label: 'سؤال قصير للتحقق', tone: 'warn' };
    case 'backtrack':
    case 'backtrack_rubric':
      return { label: 'تحقق من قاعدة سابقة', tone: 'warn' };
    case 'phase3_remediation':
      return { label: 'توضيح وتلميحات متدرّجة', tone: 'amber' };
    case 'phase3_transfer':
      return { label: 'تطبيق مشابه بمفردك', tone: '' };
    case 'resolved':
      return { label: 'تم تقييم هذا السؤال', tone: '' };
  }
}

export const StudentDiagnosticPortal: React.FC<StudentDiagnosticPortalProps> = ({
  initialTrack,
  darkMode = false,
  onToggleDark,
  onNavigateLanding,
  onOpenTextbook4AM,
  onOpenTextbook1AS,
  onOpenTextbook2AS,
  educatorToken: externalEducatorToken = null,
  onEducatorAuthenticated,
}) => {
  const normalizedInitialTrack = normalizeDiagnosticTrackId(initialTrack);
  const [tracks, setTracks] = useState<PublicTrackMeta[]>([]);
  const [currentPeriod, setCurrentPeriod] = useState<AcademicPeriodInfo | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Setup state
  const [selectedCycle, setSelectedCycle] = useState<CycleFilter>('Middle');
  const [selectedTrack, setSelectedTrack] = useState<string>(normalizedInitialTrack || '4AM');
  const [pickingTrack, setPickingTrack] = useState<boolean>(!normalizedInitialTrack);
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
  const [paperPacket, setPaperPacket] = useState<PaperDiagnosticPacket | null>(null);
  const [paperBusy, setPaperBusy] = useState<boolean>(false);
  const [teacherDiagnosticTracks, setTeacherDiagnosticTracks] = useState<'ALL' | string[] | null>(null);

  useEffect(() => {
    let active = true;
    void fetch('/api/textbook-4am/access-status', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            authorized?: boolean;
            role?: 'admin' | 'teacher' | 'none';
            scopes?: string[];
            allowedTracks?: string[] | null;
          } | null
        ) => {
          if (!active || !d?.authorized) return;
          if (d.role === 'admin') {
            setTeacherDiagnosticTracks('ALL');
          } else if (Array.isArray(d.scopes) && d.scopes.includes('diagnostic')) {
            if (Array.isArray(d.allowedTracks)) {
              setTeacherDiagnosticTracks(d.allowedTracks);
            } else {
              const derived: string[] = [];
              if (d.scopes.includes('textbook_4am')) derived.push('4AM');
              if (d.scopes.includes('textbook_1as')) derived.push('1AS-ST');
              if (d.scopes.includes('textbook_2as')) derived.push('2AS-SCI');
              setTeacherDiagnosticTracks(derived.length > 0 ? derived : 'ALL');
            }
          }
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [reportPdfBusy, setReportPdfBusy] = useState<boolean>(false);
  const reportSheetRef = useRef<HTMLDivElement | null>(null);

  // Per-item response latency tracking (QED Diagnostic Charter Priority 1)
  const itemStartMsRef = useRef<number>(Date.now());
  const getElapsedMs = useCallback(() => Math.max(0, Date.now() - itemStartMsRef.current), []);

  useEffect(() => {
    itemStartMsRef.current = Date.now();
  }, [
    session?.currentIndex,
    session?.currentSkill?.skillId,
    session?.currentItem?.skillId,
    session?.currentItem?.altIndex,
    session?.currentItem?.phase,
  ]);

  // Per-sub-question student work
  const [activeSubIdx, setActiveSubIdx] = useState<number>(0);
  const [subAnswers, setSubAnswers] = useState<Record<string, string>>({});
  const [subDrawings, setSubDrawings] = useState<Record<string, GeoDrawingSnapshot>>({});
  const [subDrafts, setSubDrafts] = useState<Record<string, SilentDraftState>>({});

  // Contract-driven Response System state (active whenever currentItem.responseContract is present)
  const [contractFields, setContractFields] = useState<Record<string, FieldResponseValue>>({});
  const [showContractValidation, setShowContractValidation] = useState<boolean>(false);

  // Secondary phase inputs
  const [probeInput, setProbeInput] = useState<string>('');
  const [backtrackInput, setBacktrackInput] = useState<string>('');
  const [transferInput, setTransferInput] = useState<string>('');

  // Teacher Slide-Over Drawer & Manual Input Override
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [localEducatorToken, setLocalEducatorToken] = useState<string | null>(externalEducatorToken);
  const [includeKbDrafts, setIncludeKbDrafts] = useState<boolean>(false);
  const [manualOverride, setManualOverride] = useState<ManualPrimitiveOverride>('auto');

  // Mobile (< 900px) Peek Mode (triggered by scroll down OR input focus)
  const anchorPaneRef = useRef<HTMLElement | null>(null);
  const [mobileFocused, setMobileFocused] = useState<boolean>(false);
  const [mobileScrolledPast, setMobileScrolledPast] = useState<boolean>(false);
  const [mobilePromptModal, setMobilePromptModal] = useState<boolean>(false);

  useEffect(() => {
    setLocalEducatorToken(externalEducatorToken);
  }, [externalEducatorToken]);

  useEffect(() => {
    if (!session || session.screen !== 'running') {
      setMobileScrolledPast(false);
      return;
    }
    const updateScrollPeek = () => {
      if (window.innerWidth >= 900) {
        setMobileScrolledPast(false);
        return;
      }
      const el = anchorPaneRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setMobileScrolledPast(rect.bottom < 96);
    };
    window.addEventListener('scroll', updateScrollPeek, { passive: true });
    window.addEventListener('resize', updateScrollPeek, { passive: true });
    updateScrollPeek();
    return () => {
      window.removeEventListener('scroll', updateScrollPeek);
      window.removeEventListener('resize', updateScrollPeek);
    };
  }, [session?.screen, session?.currentIndex, activeSubIdx]);

  const activeContractForEffect = session?.currentItem?.responseContract ?? null;
  const activeContractPhase = session?.currentItem?.phase ?? null;

  // Sync / restore contract-driven fields whenever the active contract question changes
  useEffect(() => {
    if (!activeContractForEffect) {
      setContractFields({});
      setShowContractValidation(false);
      return;
    }
    const draftKey = `qed_diag_contract_draft_${activeContractForEffect.question_id}`;
    if (activeContractPhase !== 'phase1') {
      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        // Ignore storage errors
      }
      return;
    }
    let restored: Record<string, FieldResponseValue> | null = null;
    try {
      const savedRaw = window.localStorage.getItem(draftKey);
      if (savedRaw) {
        restored = restoreSubmission(activeContractForEffect, savedRaw);
      }
    } catch {
      restored = null;
    }
    setContractFields(restored ?? createInitialSubmissionFields(activeContractForEffect));
    setShowContractValidation(false);
  }, [
    activeContractForEffect?.question_id,
    activeContractPhase,
    session?.currentIndex,
    session?.currentItem?.altIndex,
  ]);

  // Auto-save contract draft locally while solving Phase 1
  useEffect(() => {
    if (!activeContractForEffect || activeContractPhase !== 'phase1') return;
    if (Object.keys(contractFields).length === 0) return;
    try {
      const draftKey = `qed_diag_contract_draft_${activeContractForEffect.question_id}`;
      window.localStorage.setItem(draftKey, serializeSubmission(activeContractForEffect, contractFields));
    } catch {
      // Ignore storage quota errors
    }
  }, [activeContractForEffect, activeContractPhase, contractFields]);

  const resetLocalDrafts = useCallback(() => {
    itemStartMsRef.current = Date.now();
    setActiveSubIdx(0);
    setSubAnswers({});
    setSubDrawings({});
    setSubDrafts({});
    setContractFields({});
    setShowContractValidation(false);
    setProbeInput('');
    setBacktrackInput('');
    setTransferInput('');
    setManualOverride('auto');
    setMobileFocused(false);
    setMobileScrolledPast(false);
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
      if (data.currentPeriod) setCurrentPeriod(data.currentPeriod);
      setTracks(data.tracks);
      const preferred =
        (normalizedInitialTrack && data.tracks.find((t) => t.track === normalizedInitialTrack)) ||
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

  // Silently validate saved token on mount so stale tokens never emit 404 console errors
  useEffect(() => {
    const tok = loadSavedToken();
    if (!tok) return;
    let active = true;
    void fetch('/api/diag/sessions/current?silent=1', {
      headers: { 'X-Diag-Session': tok },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { sessionToken?: string } | null) => {
        if (!active) return;
        if (!d?.sessionToken) {
          saveToken(null);
          setHasSavedToken(false);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (localEducatorToken) {
        headers.Authorization = `Bearer ${localEducatorToken}`;
      }
      const res = await fetch('/api/diag/sessions', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          studentName: studentName.trim() || 'تلميذ',
          track: selectedTrackMeta.track,
          scope,
          term: scope === 'term' ? selectedTerm : 'auto',
          selectedUnit: scope === 'unit' ? selectedUnit : null,
          preferExamBacked: true,
          includeKbDrafts: Boolean(localEducatorToken && includeKbDrafts),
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
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر بدء الاختبار.');
    } finally {
      setBusy(false);
    }
  };

  const handleGeneratePaperPacket = async (
    overrideEducatorToken?: string | null,
    overridePacketMode?: 'diagnostic' | 'bem_20'
  ) => {
    setPaperBusy(true);
    setErrorMsg(null);
    try {
      const activeEduToken =
        overrideEducatorToken !== undefined ? overrideEducatorToken : localEducatorToken;
      const effectiveMode: 'diagnostic' | 'bem_20' =
        overridePacketMode ??
        (paperPacket?.track === selectedTrack && paperPacket?.packetMode === 'bem_20'
          ? 'bem_20'
          : 'diagnostic');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (activeEduToken) {
        headers.Authorization = `Bearer ${activeEduToken}`;
      }
      const res = await fetch('/api/diag/paper-packet', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          studentName: studentName.trim(),
          track: selectedTrack,
          scope,
          term: scope === 'term' ? selectedTerm : 'all',
          selectedUnit: scope === 'unit' ? selectedUnit : null,
          packetMode: effectiveMode,
          includeEducatorPack: Boolean(activeEduToken),
          includeKbDrafts: Boolean(activeEduToken && includeKbDrafts),
        }),
      });
      const data = await safeReadJson<PaperDiagnosticPacket & { error?: string }>(res);
      if (!res.ok || !data?.studentItems) {
        throw new Error(data?.error || 'تعذّر تجهيز النسخة الورقية حالياً.');
      }
      setPaperPacket(data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر تجهيز النسخة الورقية.');
    } finally {
      setPaperBusy(false);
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
      const res = await fetch('/api/diag/sessions/current?silent=1', {
        headers: { 'X-Diag-Session': token },
      });
      const data = await safeReadJson<SessionViewResponse & { active?: boolean }>(res);
      if (!res.ok || !data?.sessionToken) {
        saveToken(null);
        setHasSavedToken(false);
        setErrorMsg('انتهت صلاحية الجلسة السابقة. يمكنك بدء اختبار جديد.');
        return;
      }
      saveToken(data.sessionToken);
      resetLocalDrafts();
      setSession(data);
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
    const submissionActions = new Set([
      'submit_phase1',
      'submit_probe',
      'submit_backtrack',
      'resolve_transfer',
    ]);
    const finalPayload: Record<string, unknown> =
      typeof payload.action === 'string' &&
      submissionActions.has(payload.action) &&
      payload.elapsedMs === undefined
        ? { ...payload, elapsedMs: getElapsedMs() }
        : payload;
    try {
      const res = await fetch('/api/diag/sessions/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Diag-Session': session.sessionToken,
        },
        body: JSON.stringify(finalPayload),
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
      if (data.sessionToken) saveToken(data.sessionToken);
      if (opts?.resetDrafts) resetLocalDrafts();
      setSession(data);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر معالجة الطلب.');
    } finally {
      setBusy(false);
    }
  };

  const handleTeacherDecision = async (
    decision: 'independent_mastery' | 'first_error_probe' | 'remediation_hints' | 'dag_backtrack'
  ) => {
    if (!session || !localEducatorToken) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/educator/diag-decision', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localEducatorToken}`,
        },
        body: JSON.stringify({
          sessionToken: session.sessionToken,
          decision,
        }),
      });
      const data = await safeReadJson<SessionViewResponse & { error?: string }>(res);
      if (!res.ok || !data) {
        throw new Error(data?.error || 'تعذّر تنفيذ قرار المقيّم.');
      }
      if (data.sessionToken) saveToken(data.sessionToken);
      setSession(data);
      setDrawerOpen(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر تنفيذ قرار المقيّم.');
    } finally {
      setBusy(false);
    }
  };

  // ==================== DERIVED SUB-QUESTION & PRIMITIVE DATA ====================
  const currentItem = session?.currentItem ?? null;

  const exerciseStructure = useMemo(
    () => extractExerciseStructure(currentItem?.statementAr ?? ''),
    [currentItem?.statementAr]
  );

  const subQuestions = exerciseStructure.subQuestions;
  const safeSubIdx = Math.min(activeSubIdx, Math.max(0, subQuestions.length - 1));
  const activeSub = subQuestions[safeSubIdx] ?? null;

  const sharedIntroText = useMemo(
    () => exerciseStructure.introLines.map((l) => l.text).join('\n'),
    [exerciseStructure.introLines]
  );

  const activeClassification = useMemo(() => {
    if (!currentItem || !activeSub) return null;
    const combinedSubText = [activeSub.text, ...activeSub.items].filter(Boolean).join('\n');
    return classifySubQuestion({
      subText: combinedSubText,
      subItems: activeSub.items,
      sharedIntro: sharedIntroText,
      domainAr: currentItem.domainAr,
      track: session?.track,
      hasFigure: currentItem.hasFigure,
      actionVerbAr: currentItem.actionVerbAr,
      isMultiPart: exerciseStructure.isMultiPart,
    });
  }, [currentItem, activeSub, sharedIntroText, session?.track, exerciseStructure.isMultiPart]);

  useEffect(() => {
    setActiveSubIdx(0);
    setManualOverride('auto');
  }, [currentItem?.questionNumber, currentItem?.altIndex]);

  const effectivePrimitive: AnswerPrimitiveKind = useMemo(() => {
    if (manualOverride !== 'auto') return manualOverride;
    return activeClassification?.primitive ?? 'math_slot';
  }, [manualOverride, activeClassification]);

  const isSubCompleted = useCallback(
    (subId: string): boolean => {
      const ans = (subAnswers[subId] || '').trim();
      const drw = hasGeoDrawingContent(subDrawings[subId]);
      const dft = subDrafts[subId];
      const paper = Boolean(dft?.paperDone || dft?.paperImageDataUrl);
      return Boolean(ans || drw || paper);
    },
    [subAnswers, subDrawings, subDrafts]
  );

  const completedSubCount = useMemo(
    () => subQuestions.filter((sq) => isSubCompleted(sq.id)).length,
    [subQuestions, isSubCompleted]
  );

  const composedFullAnswer = useMemo(() => {
    const parts: string[] = [];
    for (const sq of subQuestions) {
      const ans = (subAnswers[sq.id] || '').trim();
      const dft = subDrafts[sq.id];
      const steps = dft?.stepsText.trim() || '';
      const paperNote = dft?.paperDone ? 'أنجز على الدفتر' : '';
      const body = [ans, steps ? `الخطوات: ${steps}` : '', paperNote]
        .filter(Boolean)
        .join(' · ');
      if (body) {
        parts.push(sq.marker ? `${sq.marker} ${body}` : body);
      }
    }
    return parts.join('\n');
  }, [subQuestions, subAnswers, subDrafts]);

  const anyDrawingPresent = useMemo(
    () => Object.values(subDrawings).some((d) => hasGeoDrawingContent(d)),
    [subDrawings]
  );

  const probeClassification = useMemo(() => {
    if (!currentItem?.probe?.promptAr) return null;
    return classifySubQuestion({
      subText: currentItem.probe.promptAr,
      domainAr: currentItem.domainAr,
      track: session?.track,
      hasFigure: false,
      actionVerbAr: currentItem.actionVerbAr,
    });
  }, [currentItem, session?.track]);

  const backtrackClassification = useMemo(() => {
    if (!currentItem?.backtrack?.promptAr) return null;
    return classifySubQuestion({
      subText: currentItem.backtrack.promptAr,
      domainAr: currentItem.domainAr,
      track: currentItem.backtrack.prereqTrack || session?.track,
      hasFigure: false,
    });
  }, [currentItem, session?.track]);

  const transferClassification = useMemo(() => {
    if (!currentItem?.transfer?.promptAr) return null;
    return classifySubQuestion({
      subText: currentItem.transfer.promptAr,
      domainAr: currentItem.domainAr,
      track: session?.track,
      hasFigure: false,
    });
  }, [currentItem, session?.track]);

  const activeTrackCode = session?.track || selectedTrackMeta?.track || selectedTrack;
  const activeTrackLabel = friendlyTrackName(
    activeTrackCode,
    session?.trackLabelAr || selectedTrackMeta?.streamAr
  );

  // ==================== CLEAN SINGLE-ROW TOP BAR (MATCHES LANDING PAGE) ====================
  const renderTopBar = () => {
    const pct =
      session && session.totalQuestions > 0 && currentItem
        ? Math.min(100, Math.round((currentItem.questionNumber / session.totalQuestions) * 100))
        : 0;

    return (
      <header className="qv2-topbar no-print">
        {/* Right (Start in RTL): Authentic QED Logo + Grade + الصفحة الرئيسية */}
        <div className="qv2-top-start">
          <button
            type="button"
            className="qv2-brand-btn"
            onClick={() => onNavigateLanding?.()}
            title="العودة إلى الصفحة الرئيسية"
          >
            <QEDMonogramV2 size={18} />
          </button>

          <span className="qv2-vrule qv2-hide-sm" aria-hidden="true" />
          <span className="qv2-grade-text qv2-hide-sm">{activeTrackLabel}</span>

          {onNavigateLanding && (
            <button
              type="button"
              className="qv2-top-btn quiet qv2-hide-sm"
              onClick={onNavigateLanding}
            >
              <ArrowRight size={14} />
              <span>الصفحة الرئيسية</span>
            </button>
          )}

          {onOpenTextbook4AM && (selectedTrack === '4AM' || session?.track === '4AM') && (
            <button
              type="button"
              className="qv2-top-btn quiet"
              onClick={() => onOpenTextbook4AM()}
              title="فتح كتاب الرياضيات الرقمي للسنة الرابعة متوسط (170 صفحة)"
            >
              <BookOpen size={14} />
              <span className="qv2-hide-sm">كتاب 4AM</span>
            </button>
          )}

          {onOpenTextbook1AS &&
            (session?.track || selectedTrack).startsWith('1AS') && (
              <button
                type="button"
                className="qv2-top-btn quiet"
                onClick={() => onOpenTextbook1AS()}
                title="فتح كتاب الرياضيات الرقمي للسنة الأولى ثانوي"
              >
                <BookOpen size={14} />
                <span className="qv2-hide-sm">كتاب 1AS</span>
              </button>
            )}

          {onOpenTextbook2AS &&
            (session?.track || selectedTrack).startsWith('2AS') && (
              <button
                type="button"
                className="qv2-top-btn quiet"
                onClick={() => onOpenTextbook2AS()}
                title="فتح كتاب الرياضيات الرقمي للسنة الثانية ثانوي"
              >
                <BookOpen size={14} />
                <span className="qv2-hide-sm">كتاب 2AS</span>
              </button>
            )}
        </div>

        {/* Center: Segmented Progress Bar (design/Question.png) + Question Counter */}
        <div className="qv2-top-center">
          {session && session.screen === 'running' && currentItem ? (
            <div className="qv2-progress-center">
              <span className="qv2-q-counter">
                السؤال {currentItem.questionNumber} من {session.totalQuestions}
              </span>
              {session.totalQuestions <= 12 ? (
                <div className="qv2-prog-segments" aria-hidden="true">
                  {Array.from({ length: session.totalQuestions }).map((_, idx) => {
                    const qNum = idx + 1;
                    const cls =
                      qNum < currentItem.questionNumber
                        ? 'done'
                        : qNum === currentItem.questionNumber
                          ? 'now'
                          : '';
                    return <span key={qNum} className={`qv2-prog-seg ${cls}`} />;
                  })}
                </div>
              ) : (
                <div className="qv2-prog-track" aria-hidden="true">
                  <div className="qv2-prog-fill" style={{ width: `${pct}%` }} />
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Left (End in RTL): وضع الأستاذ + إنهاء الاختبار */}
        <div className="qv2-top-end">

          <button
            type="button"
            className={`qv2-top-btn ${drawerOpen || localEducatorToken ? 'active' : 'quiet'}`}
            onClick={() => setDrawerOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={drawerOpen}
            title="وضع الأستاذ"
            aria-label="وضع الأستاذ"
          >
            <ShieldCheck size={14} />
            <span className="qv2-hide-sm">وضع الأستاذ</span>
            <ChevronDown size={13} className="qv2-hide-sm" />
          </button>

          {session && session.screen === 'running' && (
            <button
              type="button"
              className="qv2-top-btn danger"
              disabled={busy}
              onClick={() => void dispatchAction({ action: 'finish_early' })}
            >
              <span>
                إنهاء<span className="qv2-hide-xs"> الاختبار</span>
              </span>
            </button>
          )}
        </div>
      </header>
    );
  };

  const renderDrawer = () => (
    <TeacherSlideOverDrawer
      open={drawerOpen}
      onClose={() => setDrawerOpen(false)}
      sessionToken={session?.sessionToken ?? null}
      currentPhase={currentItem?.phase ?? null}
      educatorToken={localEducatorToken}
      onEducatorAuthenticated={(tok) => {
        setLocalEducatorToken(tok);
        onEducatorAuthenticated?.(tok);
        if (paperPacket) {
          setDrawerOpen(false);
          void handleGeneratePaperPacket(tok);
        }
      }}
      manualOverride={manualOverride}
      onManualOverrideChange={setManualOverride}
      onTeacherDecision={(d) => void handleTeacherDecision(d)}
      busy={busy}
    />
  );

  const activeBookTheme = resolveBookThemeForTrack(session?.track || selectedTrack);

  // ==================== LOADING & ERROR STATES ====================
  if (loadingCatalog) {
    return (
      <div className="qv2" data-book-theme={activeBookTheme}>
        {renderTopBar()}
        <div className="qv2-center">
          <Loader2 size={24} className="animate-spin qv2-accent-ic" />
          <p style={{ fontSize: 17, fontWeight: 700 }}>جاري تحضير ورقة الاختبار…</p>
        </div>
        {renderDrawer()}
      </div>
    );
  }

  if (!session && tracks.length === 0) {
    return (
      <div className="qv2" data-book-theme={activeBookTheme}>
        {renderTopBar()}
        <div className="qv2-center">
          <AlertCircle size={28} className="qv2-c-red" />
          <h2>تعذّر فتح الاختبار</h2>
          <p className="qv2-muted-sm">
            {errorMsg || 'تعذّر تحميل الأسئلة حالياً. أعد المحاولة بعد قليل.'}
          </p>
          <button type="button" className="qv2-btn-pri" onClick={() => void fetchCatalog()}>
            <RefreshCw size={15} />
            أعد المحاولة
          </button>
        </div>
        {renderDrawer()}
      </div>
    );
  }

  // ==================== PRINTABLE PAPER DIAGNOSTIC STUDIO (A4) ====================
  if (!session && paperPacket) {
    return (
      <div className="qv2" data-book-theme={activeBookTheme}>
        <PaperDiagnosticSheet
          packet={paperPacket}
          hasEducatorAuth={
            Boolean(localEducatorToken) ||
            teacherDiagnosticTracks === 'ALL' ||
            (Array.isArray(teacherDiagnosticTracks) &&
              teacherDiagnosticTracks.includes(paperPacket.track))
          }
          regenerating={paperBusy}
          darkMode={darkMode}
          onToggleDark={onToggleDark}
          onRegenerate={() => void handleGeneratePaperPacket()}
          onSwitchPacketMode={(mode) => void handleGeneratePaperPacket(undefined, mode)}
          onOpenTextbookPage={onOpenTextbook4AM}
          onOpenEducatorUnlock={() => setDrawerOpen(true)}
          onBack={() => setPaperPacket(null)}
        />
        {renderDrawer()}
      </div>
    );
  }

  // ==================== SETUP SCREEN ====================
  if (!session) {
    const activeTrackTitle = selectedTrackMeta
      ? friendlyTrackName(selectedTrackMeta.track, selectedTrackMeta.streamAr)
      : friendlyTrackName(selectedTrack);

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
      <div className="qv2" data-book-theme={activeBookTheme}>
        {renderTopBar()}
        <main className="qv2-page-wrap">
          <div className="qv2-sheet qv2-opener-sheet">
            <div className="qv2-opener-header">
              <div className="qv2-opener-num" aria-hidden="true" />
              <div className="qv2-opener-title-bar">
                <h1 className="qv2-opener-h1">لنبدأ الاختبار</h1>
              </div>
            </div>

            {errorMsg && (
              <div className="qv2-notice warn" style={{ marginTop: 14 }} role="alert">
                {errorMsg}
              </div>
            )}

            {hasSavedToken && (
              <div
                className="qv2-notice info"
                style={{
                  marginTop: 14,
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <span>لديك اختبار سابق لم تكمله بعد.</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="qv2-btn-pri"
                    style={{ minHeight: 36, padding: '0 14px', fontSize: 13 }}
                    disabled={busy}
                    onClick={() => void handleResumeSavedSession()}
                  >
                    أكمل من حيث توقّفت
                  </button>
                  <button
                    type="button"
                    className="qv2-btn-outline sm"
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

            <div className="qv2-sec" style={{ borderTop: 0, marginTop: 14, paddingTop: 0 }}>
              {!pickingTrack ? (
                <div className="qv2-opener-year-box">
                  <div>
                    <span className="qv2-mini-label" style={{ display: 'block' }}>
                      سنتك الدراسية
                    </span>
                    <strong style={{ fontFamily: 'var(--font-ar)', fontSize: 16.5 }}>
                      {activeTrackTitle}
                    </strong>
                  </div>
                  <button
                    type="button"
                    className="qv2-btn-outline sm"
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
                    }}
                  >
                    <h2 className="qv2-h2" style={{ marginBottom: 0 }}>
                      اختر سنتك الدراسية
                    </h2>
                    <div className="qv2-seg-tabs" role="tablist" aria-label="الأطوار الدراسية">
                      {CYCLE_META.map((c) => (
                        <button
                          key={c.key}
                          type="button"
                          role="tab"
                          aria-selected={selectedCycle === c.key}
                          className={`qv2-seg-tab ${selectedCycle === c.key ? 'active' : ''}`}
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

                  <div className="qv2-track-grid">
                    {cycleTracks.map((t) => (
                      <button
                        key={t.track}
                        type="button"
                        className={`qv2-track-btn ${selectedTrack === t.track ? 'on' : ''}`}
                        onClick={() => {
                          handleSelectTrack(t.track);
                          setPickingTrack(false);
                        }}
                      >
                        {friendlyTrackName(t.track, t.streamAr)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ marginTop: 18, maxWidth: 360 }}>
                <label className="qv2-field-group">
                  <span className="qv2-field-label">اسمك الأول (اختياري)</span>
                  <input
                    type="text"
                    className="qv2-text-input"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="مثال: أمين"
                    maxLength={60}
                  />
                </label>
              </div>
            </div>

            <div className="qv2-opener-challenge-box">
              <h2 className="qv2-h2">ماذا تريد أن تراجع؟</h2>
              <div className="qv2-scopes">
                <button
                  type="button"
                  className={`qv2-scope-btn ${scope === 'term' ? 'on' : ''}`}
                  onClick={() => setScope('term')}
                >
                  <b>
                    اختبار {termTitleAr} ({termQuestionCount} أسئلة)
                  </b>
                  <span>{termSubAr}</span>
                </button>
                <button
                  type="button"
                  className={`qv2-scope-btn ${scope === 'unit' ? 'on' : ''}`}
                  onClick={() => setScope('unit')}
                >
                  <b>مقطع واحد فقط</b>
                  <span>مناسب للمراجعة قبل الفرض</span>
                </button>
              </div>

              {scope === 'unit' && selectedTrackMeta && selectedTrackMeta.units.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 12 }}>
                  {selectedTrackMeta.units.map((u) => (
                    <button
                      key={u}
                      type="button"
                      className={`qv2-unit-btn ${selectedUnit === u ? 'on' : ''}`}
                      onClick={() => setSelectedUnit(u)}
                    >
                      المقطع {u}
                    </button>
                  ))}
                </div>
              )}

              <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
                <button
                  type="button"
                  className="qv2-btn-ghost"
                  onClick={() => setShowTermPicker((v) => !v)}
                >
                  {showTermPicker
                    ? 'إخفاء اختيار الفصل'
                    : `الفترة الحالية: ${currentPeriod?.labelAr ?? 'الفصل الحالي'} — تغيير الفصل؟`}
                </button>
                <button
                  type="button"
                  className="qv2-btn-ghost"
                  onClick={() => setScope(scope === 'full' ? 'term' : 'full')}
                >
                  {scope === 'full'
                    ? `✓ اخترت الاختبار الشامل (${selectedTrackMeta?.fullCount ?? 16} سؤالاً) — عودة للفصل`
                    : `الاختبار الشامل لكل السنة (${selectedTrackMeta?.fullCount ?? 16} سؤالاً)`}
                </button>
              </div>

              {showTermPicker && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 10 }}>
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
                      className={`qv2-unit-btn ${scope === 'term' && selectedTerm === opt.id ? 'on' : ''}`}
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

              {localEducatorToken && (
                <div style={{ marginTop: 12 }}>
                  <label className="qv2-check-row" style={{ fontSize: 13.5 }}>
                    <input
                      type="checkbox"
                      checked={includeKbDrafts}
                      onChange={(e) => setIncludeKbDrafts(e.target.checked)}
                    />
                    <span>تضمين مسودات المهارات غير المكتملة للمعاينة (وضع الأستاذ)</span>
                  </label>
                </div>
              )}
            </div>

            <div className="qv2-opener-actions">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  className="qv2-btn-outline"
                  style={{ minHeight: 48, padding: '0 20px', fontSize: 14.5 }}
                  disabled={busy || paperBusy || !selectedTrackMeta}
                  onClick={() => void handleGeneratePaperPacket()}
                >
                  {paperBusy ? <Loader2 size={15} className="animate-spin" /> : <Printer size={16} />}
                  <span>نسخة ورقية للطباعة (A4)</span>
                </button>
                <button
                  type="button"
                  className="qv2-btn-pri"
                  style={{ minHeight: 48, padding: '0 26px', fontSize: 15 }}
                  disabled={busy || paperBusy || !selectedTrackMeta}
                  onClick={() => void handleStartDiagnostic()}
                >
                  {busy ? <Loader2 size={16} className="animate-spin" /> : null}
                  <span>ابدأ الاختبار الآن</span>
                  <ArrowLeft size={16} />
                </button>
              </div>
            </div>
          </div>
        </main>
        {renderDrawer()}
      </div>
    );
  }

  // ==================== FINAL REPORT SCREEN ====================
  if (session.screen === 'report' && session.report) {
    const rep = session.report;
    const needsWorkCount = rep.summary.misconception + rep.summary.prereqGap;
    const impulsiveSlipCount =
      rep.timingSummary?.impulsiveSlipCount ??
      rep.allItems.filter((item) => item.timingSignal === 'impulsive_slip').length;
    const greetingName =
      rep.studentName && rep.studentName !== 'تلميذ' ? ` يا ${rep.studentName}` : '';

    return (
      <div className="qv2" data-book-theme={activeBookTheme}>
        {renderTopBar()}
        <main className="qv2-page-wrap">
          <div ref={reportSheetRef} className="qv2-sheet">
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                gap: 10,
                paddingBottom: 12,
                marginBottom: 14,
                borderBottom: '1px solid var(--border)',
                fontSize: 13.5,
                color: 'var(--muted)',
              }}
            >
              <span>
                {activeTrackLabel}
                {session.termLabelAr ? ` · ${session.termLabelAr}` : ''}
                {session.variantCode ? ` · ${session.variantCode}` : ''}
              </span>
              <span>المدة: {rep.durationMinutes} دقيقة</span>
            </div>

            <div className="qv2-result-banner">
              <h1>هذه خطوتك التالية{greetingName}</h1>
              <p>
                أجبت عن {rep.summary.tested} من أصل {rep.summary.total} مهارة — ابدأ بالمراجعة المرتّبة أدناه.
              </p>
            </div>

            <div className="qv2-result-summary-strip">
              <span>
                <span className="qv2-skill-sq mastered" aria-hidden="true" />
                <strong>{rep.summary.demonstrated}</strong> متقنة بمفردك
              </span>
              <span>
                <span className="qv2-skill-sq assisted" aria-hidden="true" />
                <strong>{rep.summary.assisted}</strong> بمساعدة
              </span>
              <span>
                <span className="qv2-skill-sq review" aria-hidden="true" />
                <strong>{needsWorkCount + (rep.summary.insufficientEvidence ?? 0)}</strong> تحتاج مراجعة
              </span>
            </div>

            {impulsiveSlipCount > 0 && (
              <div
                style={{
                  marginTop: 12,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: 'var(--amber-soft)',
                  color: 'var(--amber)',
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                <Clock size={13} aria-hidden="true" />
                <span>{IMPULSIVE_SLIP_BADGE_AR}</span>
              </div>
            )}

            {localEducatorToken && rep.epistemicLegendAr && (
              <div
                className="qv2-notice info"
                style={{ marginTop: 12, fontSize: 12.5, lineHeight: 1.7 }}
              >
                <div style={{ fontWeight: 700, marginBottom: 4 }}>
                  التمييز المنهجي في قراءة التقرير (وضع الأستاذ):
                </div>
                <div>• {rep.epistemicLegendAr.observedPerformance}</div>
                <div>• {rep.epistemicLegendAr.estimatedMastery}</div>
                <div>• {rep.epistemicLegendAr.suspectedGap}</div>
                <div>• {rep.epistemicLegendAr.misconceptionHypothesis}</div>
                <div>• {rep.epistemicLegendAr.insufficientEvidence}</div>
              </div>
            )}

            <div style={{ marginTop: 16 }}>
              <StudentRemediationLoopPanel
                track={session.track}
                outcomes={rep.allItems.map((it) => {
                  const planMatch = rep.remediationPlan.find((p) => p.titleAr === it.titleAr);
                  return {
                    skillId: it.skillId || `${session.track}-item-${it.index}`,
                    titleAr: it.titleAr,
                    state: it.statusCode,
                    prereqTitleAr: planMatch?.prereqNeededAr ?? null,
                    delayedRetentionCheckAr:
                      planMatch?.remediationLoop?.delayedRetentionCheckAr ?? null,
                    transferPromptAr:
                      planMatch?.remediationLoop?.independentTransferTaskAr ?? null,
                  };
                })}
              />
            </div>

            <div className="qv2-sec">
              <h2 className="qv2-h2">خطة المراجعة — ماذا تراجع أولاً؟</h2>
              {rep.remediationPlan.length === 0 ? (
                <div className="qv2-notice good">
                  أحسنت! أجبت عن كل الدروس بشكل مستقل ودون تلميحات. يمكنك إعادة المحاولة بعد بضعة أيام لتثبيت إتقانك.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {rep.remediationPlan.map((item) => (
                    <div
                      key={item.stepNumber}
                      className={`qv2-notice ${item.statusTone === 'amber' ? 'info' : 'warn'}`}
                    >
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <strong style={{ fontFamily: 'var(--font-ar)', fontSize: 15 }}>
                          {item.stepNumber}. {item.titleAr}
                        </strong>
                        <span className="qv2-mini-label">
                          المقطع {item.unit}
                          {item.epistemicLabelAr ? ` · ${item.epistemicLabelAr}` : ''}
                        </span>
                      </div>
                      {item.timingSignal === 'impulsive_slip' && (
                        <div
                          style={{
                            marginTop: 6,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '2px 8px',
                            borderRadius: 5,
                            border: '1px solid var(--border)',
                            background: 'var(--amber-soft)',
                            color: 'var(--amber)',
                            fontSize: 12,
                            fontWeight: 600,
                          }}
                        >
                          <Clock size={12} aria-hidden="true" />
                          <span>{IMPULSIVE_SLIP_BADGE_AR}</span>
                        </div>
                      )}
                      {item.prereqNeededAr && (
                        <p className="qv2-sm qv2-c-red" style={{ marginTop: 6, fontWeight: 700 }}>
                          فجوة مشتبه بها — راجع أولاً هذه القاعدة القبلية: {item.prereqNeededAr}
                        </p>
                      )}
                      <p className="qv2-sm" style={{ marginTop: 6 }}>
                        <MathText text={item.noteAr} />
                      </p>
                      {item.alternativeTipAr && (
                        <p className="qv2-muted-sm" style={{ marginTop: 4 }}>
                          فرضية بديلة: <MathText text={item.alternativeTipAr} />
                        </p>
                      )}
                      {item.remediationLoop && (
                        <div
                          style={{
                            marginTop: 10,
                            paddingTop: 8,
                            borderTop: '1px dashed var(--border)',
                            fontSize: 13,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 5,
                          }}
                        >
                          <div>
                            <strong>1) مثال محلول / موجّه: </strong>
                            <MathText text={item.remediationLoop.workedExampleAr} inlineOnly />
                          </div>
                          {item.remediationLoop.guidedPracticeHints.length > 0 && (
                            <div>
                              <strong>2) تدريب موجّه بتلميحات متدرّجة: </strong>
                              <span>
                                {item.remediationLoop.guidedPracticeHints.slice(0, 2).join(' ← ')}
                              </span>
                            </div>
                          )}
                          <div>
                            <strong>3) مهمة انتقال مستقلة (0 تلميحات): </strong>
                            <MathText
                              text={item.remediationLoop.independentTransferTaskAr}
                              inlineOnly
                            />
                          </div>
                          <div>
                            <strong>4) فحص احتفاظ مؤجّل (5–7 أيام): </strong>
                            <span>{item.remediationLoop.delayedRetentionCheckAr}</span>
                          </div>
                          {(() => {
                            const tbRef = inferTextbook4amRefFromText(
                              session?.track,
                              item.titleAr,
                              item.unit
                            );
                            if (!tbRef) return null;
                            return (
                              <div
                                style={{
                                  marginTop: 4,
                                  paddingTop: 6,
                                  borderTop: '1px dotted var(--border)',
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  alignItems: 'center',
                                  gap: 8,
                                }}
                              >
                                <span style={{ fontWeight: 700 }}>
                                  مرجع كتاب 4AM الرقمي ({tbRef.shortLabelAr}):
                                </span>
                                {onOpenTextbook4AM && (
                                  <>
                                    <button
                                      type="button"
                                      className="qv2-top-btn quiet no-print"
                                      onClick={() => onOpenTextbook4AM(tbRef.methodsPageId)}
                                      style={{ fontSize: 12, padding: '3px 9px', minHeight: 28 }}
                                    >
                                      <BookOpen size={13} />
                                      <span>معارف وطرائق (ص {tbRef.methodsPageNumber})</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="qv2-top-btn quiet no-print"
                                      onClick={() => onOpenTextbook4AM(tbRef.exercisesPageId)}
                                      style={{ fontSize: 12, padding: '3px 9px', minHeight: 28 }}
                                    >
                                      <BookOpen size={13} />
                                      <span>أوظّف تعلّماتي (ص {tbRef.exercisesPageNumber})</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="qv2-sec">
              <button
                type="button"
                className="qv2-btn-ghost no-print"
                onClick={() => setShowReportTable((v) => !v)}
              >
                {showReportTable
                  ? 'إخفاء جدول تفاصيل الأسئلة'
                  : `عرض تفاصيل كل الأسئلة (${rep.allItems.length})`}
              </button>

              {showReportTable && (
                <div className="qv2-table-scroll" style={{ marginTop: 10 }}>
                  <table className="qv2-grid-tbl">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th style={{ textAlign: 'right' }}>الدرس</th>
                        <th>المقطع</th>
                        <th>التصنيف التشخيصي</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rep.allItems.map((row) => (
                        <tr key={row.index}>
                          <td>{row.index}</td>
                          <td style={{ textAlign: 'right' }}>{row.titleAr}</td>
                          <td>المقطع {row.unit}</td>
                          <td
                            style={{ fontWeight: 700 }}
                            className={
                              row.statusTone === 'green'
                                ? 'qv2-c-brand'
                                : row.statusTone === 'amber'
                                  ? 'qv2-c-amber'
                                  : row.statusTone === 'crimson'
                                    ? 'qv2-c-red'
                                    : ''
                            }
                          >
                            {row.epistemicLabelAr || row.statusLabelAr}
                            {row.timingSignal === 'impulsive_slip' && (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  marginInlineStart: 8,
                                  padding: '1px 7px',
                                  borderRadius: 5,
                                  border: '1px solid var(--border)',
                                  background: 'var(--amber-soft)',
                                  color: 'var(--amber)',
                                  fontSize: 11.5,
                                  fontWeight: 600,
                                }}
                              >
                                <Clock size={11} aria-hidden="true" />
                                <span>{IMPULSIVE_SLIP_BADGE_AR}</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="qv2-sec no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button
                type="button"
                className="qv2-btn-pri"
                disabled={reportPdfBusy}
                onClick={() => {
                  if (!isEmbeddedIframe()) {
                    try {
                      window.print();
                      return;
                    } catch {
                      // fall through to PDF download
                    }
                  }
                  if (!reportSheetRef.current) return;
                  setReportPdfBusy(true);
                  void exportElementsToA4Pdf(
                    [reportSheetRef.current],
                    `QED-Report-${session.track}-${session.variantCode || 'result'}.pdf`
                  ).finally(() => setReportPdfBusy(false));
                }}
              >
                {reportPdfBusy ? <Loader2 size={16} className="animate-spin" /> : <Printer size={16} />}
                {reportPdfBusy ? 'جاري إنشاء PDF…' : 'تحميل النتيجة PDF'}
              </button>
              <button
                type="button"
                className="qv2-btn-outline"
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
        </main>
        {renderDrawer()}
      </div>
    );
  }

  // ==================== RUNNING SCREEN — CLEAN EDITORIAL SPLIT-PANE ====================
  if (!currentItem || !activeSub || !activeClassification) {
    return (
      <div className="qv2" data-book-theme={activeBookTheme}>
        {renderTopBar()}
        <div className="qv2-center">جاري تجهيز السؤال…</div>
        {renderDrawer()}
      </div>
    );
  }

  const isPhase1 = currentItem.phase === 'phase1';
  const activeContract = currentItem.responseContract ?? null;
  const useContractInput = Boolean(isPhase1 && activeContract);
  const isDirectSvgMode = isPhase1 && !useContractInput && effectivePrimitive === 'direct_svg';
  const isHighCycle = /^[1-3]AS/i.test(session.track);
  const isEarlyPrimary = /^[12]AP$/i.test(session.track);
  const isMultiStepProblem =
    subQuestions.length > 1 ||
    /خطوات|برهن|أثبت|بيّن|علّل|ادرس|ناقش|احسب النهاية|جدول التغيرات/.test(activeSub.text);
  const draftAboveAnswer =
    (isHighCycle || isMultiStepProblem) &&
    effectivePrimitive !== 'structured_proof' &&
    !isEarlyPrimary;
  const showMobilePeek = mobileFocused || mobileScrolledPast;

  const phaseNote = secondaryPhaseNote(currentItem.phase);
  const hasNextSub = !useContractInput && safeSubIdx < subQuestions.length - 1;
  const activeMarkerClean = activeSub.marker ? activeSub.marker.replace(/\)$/, '') : String(safeSubIdx + 1);
  const nextSubMarker = hasNextSub
    ? subQuestions[safeSubIdx + 1]?.marker?.replace(/\)$/, '') || String(safeSubIdx + 2)
    : null;

  const activeSubId = activeSub.id;
  const activeAnswerVal = subAnswers[activeSubId] ?? '';
  const activeDraftVal = subDrafts[activeSubId] ?? EMPTY_SILENT_DRAFT;
  const activeDrawingVal = subDrawings[activeSubId] ?? EMPTY_GEO_DRAWING;

  const handlePrimaryCta = () => {
    if (!isPhase1) return;
    if (useContractInput && activeContract) {
      const validation = validateSubmission(activeContract, contractFields);
      if (!validation.valid) {
        setShowContractValidation(true);
        return;
      }
      setShowContractValidation(false);
      void dispatchAction({
        action: 'submit_phase1',
        answer: summarizeContractFieldsForAnswer(contractFields),
        contractFields,
        hasDrawing: false,
        elapsedMs: getElapsedMs(),
      });
      return;
    }
    if (hasNextSub) {
      setActiveSubIdx(safeSubIdx + 1);
      setMobileFocused(false);
      return;
    }
    void dispatchAction({
      action: 'submit_phase1',
      answer: composedFullAnswer,
      hasDrawing: anyDrawingPresent,
      elapsedMs: getElapsedMs(),
    });
  };

  const handleResetActiveSub = () => {
    if (useContractInput && activeContract) {
      setContractFields(createInitialSubmissionFields(activeContract));
      setShowContractValidation(false);
      try {
        window.localStorage.removeItem(`qed_diag_contract_draft_${activeContract.question_id}`);
      } catch {
        // Ignore storage errors
      }
      return;
    }
    setSubAnswers((prev) => ({ ...prev, [activeSubId]: '' }));
    setSubDrawings((prev) => {
      const copy = { ...prev };
      delete copy[activeSubId];
      return copy;
    });
    setSubDrafts((prev) => ({ ...prev, [activeSubId]: EMPTY_SILENT_DRAFT }));
  };

  const renderQuestionAnchorContent = () => (
    <>
      {/* Clean Lesson Header (No Floating Pill) */}
      <div className="qv2-lesson-head">
        <h1 className="qv2-skill-title">
          <MathText text={currentItem.lessonTitleAr} inlineOnly />
        </h1>
        {currentItem.qaGate &&
          currentItem.qaGate !== 'published' &&
          currentItem.qaGate !== 'approved' && (
            <div className="qv2-kb-draft-badge">
              معاينة الأستاذ — حالة البند: {currentItem.qaBadgeAr || currentItem.qaGate} ({currentItem.qaGate})
            </div>
          )}
        {currentItem.isKbDraftStub && !currentItem.qaGate && (
          <div className="qv2-kb-draft-badge">مسودة مهارة — بانتظار تمرين تطبيقي</div>
        )}
        {phaseNote && <div className={`qv2-phase-note ${phaseNote.tone}`}>{phaseNote.label}</div>}
      </div>

      {/* Crisp Editorial Underline Sub-Question Tabs */}
      {subQuestions.length > 1 && (
        <div className="qv2-subtabs-bar" aria-label="الأسئلة الفرعية للتمرين">
          <div className="qv2-subtabs" role="tablist">
            {subQuestions.map((sq, idx) => {
              const done = isSubCompleted(sq.id);
              const isAct = idx === safeSubIdx;
              const labelNum = sq.marker ? sq.marker.replace(/\)$/, '') : String(idx + 1);
              return (
                <button
                  key={sq.id}
                  type="button"
                  role="tab"
                  aria-selected={isAct}
                  className={`qv2-subtab ${isAct ? 'active' : ''}`}
                  onClick={() => {
                    setActiveSubIdx(idx);
                    setMobileFocused(false);
                  }}
                >
                  <span>السؤال {labelNum}</span>
                  {done && <Check size={14} strokeWidth={2.8} className="qv2-subtab-check" />}
                </button>
              );
            })}
          </div>
          <span className="qv2-subtabs-meta">
            {completedSubCount} من {subQuestions.length}
          </span>
        </div>
      )}

      {/* Shared Context / Intro (if multi-part exercise has shared givens) */}
      {exerciseStructure.introLines.length > 0 && (
        <div className="qv2-intro-prose">
          {exerciseStructure.introLines.map((line, i) => (
            <p key={`intro-${i}`} style={{ marginTop: i > 0 ? 6 : 0 }}>
              <MathText text={line.text} />
            </p>
          ))}
        </div>
      )}

      {/* Active Sub-Question Printed Directly on White Exam Paper (Zero Nested Card) */}
      <div className="qv2-prompt-prose">
        {activeSub.partHeading && (
          <span className="qv2-prompt-part">
            <MathText text={activeSub.partHeading} inlineOnly />
          </span>
        )}
        <MathText text={activeSub.text} />
        {activeSub.items.length > 0 && (
          <ul
            className={`qv2-prompt-items ${
              effectivePrimitive === 'operations_list' ? 'qv2-hide-sm' : ''
            }`}
          >
            {activeSub.items.map((it, i) => (
              <li key={`item-${i}`}>
                <MathText text={it} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Isolated Entry Givens Callout when cascade risk applies */}
      {currentItem.cascadeRisk && isPhase1 && (
        <div className="qv2-iso-callout">
          <div>
            <strong>مساعدة الخطوة السابقة: </strong>
            <span>
              {currentItem.useIsolatedGivens
                ? 'تم عرض معطيات جاهزة لهذه الخطوة حتى تواصل الحل مباشرة.'
                : 'لم تُنجز الخطوة السابقة؟ يمكنك إظهار معطيات جاهزة للبدء مباشرة.'}
            </span>
          </div>
          <button
            type="button"
            className="qv2-btn-outline sm"
            disabled={busy}
            onClick={() => void dispatchAction({ action: 'toggle_isolated' })}
          >
            {currentItem.useIsolatedGivens ? 'العودة للنص الأصلي' : 'إظهار معطيات جاهزة'}
          </button>
        </div>
      )}

      {/* Prompt-Only SVG Figure with Zoom Modal */}
      {!isDirectSvgMode && (
        <PromptFigureWithZoom
          statementAr={
            currentItem.figureStatementAr ||
            [sharedIntroText, activeSub.text, ...activeSub.items].filter(Boolean).join('\n')
          }
          domainCode={/هندسة|أشكال|فضاء/.test(currentItem.domainAr) ? 'GEO' : undefined}
          hasFigure={currentItem.hasFigure}
          actionVerbAr={currentItem.actionVerbAr}
          skillTitleAr={`${currentItem.lessonTitleAr} ${currentItem.titleAr}`}
        />
      )}
    </>
  );

  const renderBottomActionBar = () => (
    <div className="qv2-bottom-bar no-print">
      <div className="qv2-bottom-start">
        <button
          type="button"
          className="qv2-btn-ghost"
          disabled={busy}
          onClick={handleResetActiveSub}
          title="إعادة تعيين"
        >
          <RotateCcw size={14} />
          <span className="qv2-hide-xs">إعادة تعيين</span>
        </button>
        <span className="qv2-sep-dot qv2-hide-xs" aria-hidden="true">·</span>
        <button
          type="button"
          className="qv2-btn-ghost"
          disabled={busy}
          onClick={() => void dispatchAction({ action: 'skip_item' }, { resetDrafts: true })}
        >
          <SkipForward size={14} />
          <span>
            تجاوز<span className="qv2-hide-xs"> هذا السؤال</span>
          </span>
        </button>
        {currentItem.altCount > 1 && (
          <>
            <span className="qv2-sep-dot qv2-hide-sm" aria-hidden="true">·</span>
            <button
              type="button"
              className="qv2-btn-ghost qv2-hide-sm"
              disabled={busy}
              onClick={() => void dispatchAction({ action: 'switch_alt' }, { resetDrafts: true })}
            >
              <Shuffle size={14} />
              جرّب سؤالاً آخر
            </button>
          </>
        )}
      </div>

      <button
        type="button"
        className="qv2-btn-pri"
        disabled={busy}
        onClick={handlePrimaryCta}
      >
        {busy ? <Loader2 size={15} className="animate-spin" /> : null}
        <span>
          {hasNextSub ? `حفظ والانتقال للسؤال ${nextSubMarker}` : 'تأكيد الإجابة'}
        </span>
        <ArrowLeft size={16} />
      </button>
    </div>
  );

  return (
    <div
      className={`qv2 ${isEarlyPrimary ? 'qv2-primary-touch' : ''}`}
      data-book-theme={activeBookTheme}
    >
      {renderTopBar()}

      <div
        className={`qv2-split ${isDirectSvgMode ? 'svg-mode' : ''} ${
          mobileFocused ? 'mobile-focused' : ''
        } ${showMobilePeek ? 'mobile-peek-on' : ''}`}
      >
        {/* Mobile (< 900px) Sticky Collapsible Peek Bar (triggered on scroll down OR input focus) */}
        <div className="qv2-mobile-peek">
          <div className="qv2-peek-text">
            {subQuestions.length > 1 ? `${activeMarkerClean}) ` : ''}
            <MathText text={activeSub.text || currentItem.lessonTitleAr} inlineOnly />
          </div>
          <button
            type="button"
            className="qv2-btn-outline sm"
            onClick={() => setMobilePromptModal(true)}
          >
            <Eye size={14} />
            عرض السؤال / الشكل
          </button>
        </div>

        {/* ==================== RIGHT PANE: WHITE EXAM SHEET ==================== */}
        <aside ref={anchorPaneRef} className="qv2-anchor-pane" aria-label="نص السؤال">
          {renderQuestionAnchorContent()}

          {/* In Direct-on-SVG 68%/32% mode, compact submit controls sit at the bottom of the 32% rail */}
          {isDirectSvgMode && (
            <div className="qv2-svg-rail-footer">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className="qv2-btn-ghost"
                  onClick={handleResetActiveSub}
                >
                  <RotateCcw size={13} />
                  إعادة تعيين
                </button>
                <button
                  type="button"
                  className="qv2-btn-ghost"
                  disabled={busy}
                  onClick={() => void dispatchAction({ action: 'skip_item' }, { resetDrafts: true })}
                >
                  <SkipForward size={13} />
                  تجاوز
                </button>
                {currentItem.altCount > 1 && (
                  <button
                    type="button"
                    className="qv2-btn-ghost"
                    disabled={busy}
                    onClick={() =>
                      void dispatchAction({ action: 'switch_alt' }, { resetDrafts: true })
                    }
                  >
                    <Shuffle size={13} />
                    سؤال آخر
                  </button>
                )}
              </div>
              <button
                type="button"
                className="qv2-btn-pri"
                style={{ width: '100%' }}
                disabled={busy}
                onClick={handlePrimaryCta}
              >
                {busy ? <Loader2 size={15} className="animate-spin" /> : null}
                <span>
                  {hasNextSub ? `حفظ والانتقال للسؤال ${nextSubMarker}` : 'تأكيد الإجابة'}
                </span>
                <ArrowLeft size={16} />
              </button>
            </div>
          )}
        </aside>

        {/* ==================== LEFT PANE: WARM PAPER ANSWER DESK ==================== */}
        <main className="qv2-desk-pane" aria-label="مكتب الإجابة">
          {isDirectSvgMode ? (
            <div className="qv2-svg-canvas-body">
              {errorMsg && (
                <div className="qv2-notice warn" role="alert">
                  {errorMsg}
                </div>
              )}

              <GeoGraphPad
                value={activeDrawingVal}
                onChange={(nextDrw) =>
                  setSubDrawings((prev) => ({ ...prev, [activeSubId]: nextDrw }))
                }
                initialBoard={activeClassification.workspaceProfile.recommendedBoard}
                profile={activeClassification.workspaceProfile}
                onInsertText={(summary: string) =>
                  setSubAnswers((prev) => ({
                    ...prev,
                    [activeSubId]: prev[activeSubId] ? `${prev[activeSubId]}\n${summary}` : summary,
                  }))
                }
              />

              <label className="qv2-field-group">
                <span className="qv2-field-label">ملاحظة أو تعليل مختصر للرسم (اختياري)</span>
                <input
                  type="text"
                  className="qv2-text-input"
                  value={activeAnswerVal}
                  onFocus={() => setMobileFocused(true)}
                  onChange={(e) =>
                    setSubAnswers((prev) => ({ ...prev, [activeSubId]: e.target.value }))
                  }
                  placeholder="مثال: إحداثيات النقطة أو اسم الشكل المنشأ…"
                />
              </label>
            </div>
          ) : (
            <>
              <div className="qv2-desk-scroll">
                {errorMsg && (
                  <div className="qv2-notice warn" role="alert">
                    {errorMsg}
                  </div>
                )}

                {currentItem.feedback && (
                  <div className={`qv2-notice ${currentItem.feedback.tone}`}>
                    <MathText text={currentItem.feedback.message} />
                  </div>
                )}

                {!isPhase1 && currentItem.contractSummary && (
                  <div
                    className="rounded-md border border-[#DDD9D0] bg-white px-4 py-3 text-sm text-[#14201A]"
                    dir="rtl"
                  >
                    <div className="flex items-center justify-between gap-3 border-b border-[#EFECE6] pb-2">
                      <span className="font-semibold text-[#14201A]">نتيجة التحليل الرياضي للإجابة</span>
                      <span
                        className="font-semibold tabular-nums"
                        dir="ltr"
                        style={{
                          color:
                            currentItem.contractSummary.overallStatus === 'correct'
                              ? '#228055'
                              : currentItem.contractSummary.overallStatus === 'partial_credit'
                                ? '#1F6F80'
                                : '#C8372D',
                        }}
                      >
                        {currentItem.contractSummary.earnedPoints} / {currentItem.contractSummary.maxPoints}
                      </span>
                    </div>
                    <p className="mt-2 leading-relaxed text-[#2D3832]">
                      <MathText text={currentItem.contractSummary.diagnosticSummaryAr} />
                    </p>
                    {currentItem.contractSummary.arithmeticSlipDetected &&
                      currentItem.contractSummary.misconceptionLabelsAr.length === 0 && (
                        <p className="mt-1.5 text-xs font-medium text-[#1F6F80]">
                          الطريقة المفاهيمية سليمة — الخطأ محصور في عملية حسابية عابرة.
                        </p>
                      )}
                    {currentItem.contractSummary.misconceptionLabelsAr.length > 0 && (
                      <p className="mt-1.5 text-xs font-medium text-[#C8372D]">
                        مؤشّر خطأ مرصود:{' '}
                        <MathText
                          text={currentItem.contractSummary.misconceptionLabelsAr.join('، ')}
                          inlineOnly
                        />
                      </p>
                    )}
                  </div>
                )}

                {(currentItem.timingSignal === 'impulsive_slip' ||
                  currentItem.feedback?.timingSignal === 'impulsive_slip') && (
                  <div
                    role="status"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      alignSelf: 'flex-start',
                      padding: '4px 10px',
                      borderRadius: 6,
                      border: '1px solid var(--border)',
                      background: 'var(--amber-soft)',
                      color: 'var(--amber)',
                      fontSize: 12.5,
                      fontWeight: 600,
                    }}
                  >
                    <Clock size={13} aria-hidden="true" />
                    <span>{IMPULSIVE_SLIP_BADGE_AR}</span>
                  </div>
                )}

                {/* ============ PHASE 1: CONTRACT-DRIVEN RESPONSE RENDERER ============ */}
                {useContractInput && activeContract && (
                  <div
                    onFocusCapture={() => setMobileFocused(true)}
                    className="space-y-4"
                    dir="rtl"
                  >
                    <div className="qv2-desk-head">
                      <h2>حقول الإجابة المطلوبة</h2>
                    </div>
                    <ResponseRenderer
                      question={activeContract}
                      controlledFields={contractFields}
                      onFieldsChange={setContractFields}
                      showValidationExternal={showContractValidation}
                      hideActions
                      disabled={busy}
                    />
                  </div>
                )}

                {/* ============ PHASE 1: LEGACY CLEAN FLAT ANSWER DESK ============ */}
                {isPhase1 && !useContractInput && (
                  <>
                    {/* Cycle-Aware Placement: High School (1AS–3AS) & multi-step problems open Silent Draft ABOVE final answer */}
                    {draftAboveAnswer && (
                      <SilentDraftPanel
                        track={session.track}
                        draft={activeDraftVal}
                        onChange={(nextDraft) =>
                          setSubDrafts((prev) => ({ ...prev, [activeSubId]: nextDraft }))
                        }
                        onInputFocus={() => setMobileFocused(true)}
                        defaultOpenOverride={true}
                        titleAr="مسوّدة الحل / خطوات البرهان"
                      />
                    )}

                    <div className="qv2-desk-head">
                      <h2>
                        {effectivePrimitive === 'structured_proof'
                          ? subQuestions.length > 1
                            ? `خطوات البرهان — السؤال ${activeMarkerClean}`
                            : 'خطوات البرهان والتعليل'
                          : subQuestions.length > 1
                            ? `الإجابة النهائية — السؤال ${activeMarkerClean}`
                            : 'الإجابة النهائية'}
                      </h2>
                    </div>

                    {effectivePrimitive === 'structured_proof' && (
                      <StructuredProofCard
                        config={
                          activeClassification.proofConfig ?? {
                            titleAr: 'بطاقة البرهان والتعليل المنظّم',
                            stage1LabelAr: '1. المعطيات والشروط',
                            stage1PlaceholderAr: 'اذكر المعطيات الأساسية والشروط اللازمة...',
                            stage2LabelAr: '2. الخاصية / المبرهنة',
                            stage2PlaceholderAr: 'اذكر الخاصية أو المبرهنة الموظّفة...',
                            stage3LabelAr: '3. الاستنتاج / حالات المناقشة',
                            stage3PlaceholderAr: 'اكتب النتيجة النهائية أو خلاصة البرهان...',
                          }
                        }
                        value={activeAnswerVal}
                        onChange={(nextVal) =>
                          setSubAnswers((prev) => ({ ...prev, [activeSubId]: nextVal }))
                        }
                        draft={activeDraftVal}
                        onDraftChange={(nextDraft) =>
                          setSubDrafts((prev) => ({ ...prev, [activeSubId]: nextDraft }))
                        }
                        contextualSymbols={activeClassification.contextualSymbols}
                        onInputFocus={() => setMobileFocused(true)}
                      />
                    )}

                    {effectivePrimitive === 'grid_table' && activeClassification.tablePreset && (
                      <GridTableComposer
                        preset={activeClassification.tablePreset}
                        value={activeAnswerVal}
                        onChange={(nextVal) =>
                          setSubAnswers((prev) => ({ ...prev, [activeSubId]: nextVal }))
                        }
                        onInputFocus={() => setMobileFocused(true)}
                      />
                    )}

                    {effectivePrimitive === 'grid_table' && !activeClassification.tablePreset && (
                      <GridTableComposer
                        preset={{
                          kind: 'generic',
                          titleAr: 'جدول الإجابة',
                          instructionAr: 'املأ الخانات المطلوبة في الجدول.',
                          columns: [
                            { id: 'c1', labelAr: 'الخانة 1', cellType: 'text' },
                            { id: 'c2', labelAr: 'الخانة 2', cellType: 'text' },
                            { id: 'c3', labelAr: 'الخانة 3', cellType: 'text' },
                          ],
                          rows: [
                            { id: 'r1', label: 'السطر 1' },
                            { id: 'r2', label: 'السطر 2' },
                          ],
                        }}
                        value={activeAnswerVal}
                        onChange={(nextVal) =>
                          setSubAnswers((prev) => ({ ...prev, [activeSubId]: nextVal }))
                        }
                        onInputFocus={() => setMobileFocused(true)}
                      />
                    )}

                    {effectivePrimitive === 'select_order' && (
                      <SelectOrderBoard
                        config={
                          activeClassification.selectConfig ?? {
                            mode: 'compare',
                            titleAr: 'اختر الرمز المناسب',
                            choices: ['<', '=', '>'],
                          }
                        }
                        value={activeAnswerVal}
                        onChange={(nextVal) =>
                          setSubAnswers((prev) => ({ ...prev, [activeSubId]: nextVal }))
                        }
                      />
                    )}

                    {effectivePrimitive === 'operations_list' && (
                      <OperationsListComposer
                        items={
                          activeClassification.operationItems &&
                          activeClassification.operationItems.length > 0
                            ? activeClassification.operationItems
                            : [
                                {
                                  id: 'op-0',
                                  index: 0,
                                  expression: activeSub.text,
                                  blankCount: 0,
                                },
                              ]
                        }
                        value={activeAnswerVal}
                        onChange={(nextVal) =>
                          setSubAnswers((prev) => ({ ...prev, [activeSubId]: nextVal }))
                        }
                        contextualSymbols={activeClassification.contextualSymbols}
                        onInputFocus={() => setMobileFocused(true)}
                        onSubmit={handlePrimaryCta}
                      />
                    )}

                    {effectivePrimitive === 'math_slot' && (
                      <MathSlotInput
                        variant={activeClassification.mathVariant}
                        value={activeAnswerVal}
                        onChange={(nextVal) =>
                          setSubAnswers((prev) => ({ ...prev, [activeSubId]: nextVal }))
                        }
                        contextualSymbols={activeClassification.contextualSymbols}
                        suggestedUnits={activeClassification.suggestedUnits}
                        euclideanHint={activeClassification.euclideanHint}
                        hasWordQuestion={activeClassification.hasWordQuestion}
                        wordQuestionHintAr={activeClassification.wordQuestionHintAr}
                        onInputFocus={() => setMobileFocused(true)}
                        onSubmit={handlePrimaryCta}
                      />
                    )}

                    {/* Collapsible Silent Draft BELOW the Answer (Middle / Primary; hidden by default for 1AP–2AP) */}
                    {!draftAboveAnswer && effectivePrimitive !== 'structured_proof' && (
                      <SilentDraftPanel
                        track={session.track}
                        draft={activeDraftVal}
                        onChange={(nextDraft) =>
                          setSubDrafts((prev) => ({ ...prev, [activeSubId]: nextDraft }))
                        }
                        onInputFocus={() => setMobileFocused(true)}
                        defaultOpenOverride={false}
                      />
                    )}
                  </>
                )}

                {/* ============ PHASE 1 RUBRIC ============ */}
                {currentItem.phase === 'phase1_rubric' && currentItem.modelSolution && (
                  <>
                    <div className="qv2-desk-head">
                      <h2>الحل النموذجي — قارن إجابتك</h2>
                    </div>

                    <div className="qv2-sol-card">
                      <SolutionStepLines
                        text={currentItem.modelSolution.expectedAnswerAr}
                        extraMarginLines={1}
                      />
                      {currentItem.modelSolution.acceptedAlternativesAr && (
                        <p className="qv2-muted-sm" style={{ marginTop: 10 }}>
                          <strong>طرق مقبولة أخرى: </strong>
                          <MathText text={currentItem.modelSolution.acceptedAlternativesAr} />
                        </p>
                      )}
                      {currentItem.modelSolution.triggerClueAr && (
                        <p className="qv2-sm" style={{ marginTop: 8, color: 'var(--blue)' }}>
                          <strong>كيف نعرف الطريقة؟ </strong>
                          <MathText text={currentItem.modelSolution.triggerClueAr} />
                        </p>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      <button
                        type="button"
                        className="qv2-btn-pri"
                        disabled={busy}
                        onClick={() => void dispatchAction({ action: 'rubric_phase1', passed: true })}
                      >
                        <CheckCircle2 size={16} />
                        إجابتي صحيحة وطابقت الحل
                      </button>
                      <button
                        type="button"
                        className="qv2-btn-outline danger"
                        disabled={busy}
                        onClick={() => void dispatchAction({ action: 'rubric_phase1', passed: false })}
                      >
                        <XCircle size={16} />
                        أخطأت أو لم أستطع إكمال الحل
                      </button>
                    </div>
                  </>
                )}

                {/* ============ PHASE 2: PROBE ============ */}
                {currentItem.phase === 'phase2_probe' && currentItem.probe && (
                  <>
                    <div className="qv2-desk-head">
                      <h2>سؤال قصير للتحقق ({currentItem.probe.durationMin} دقيقة)</h2>
                    </div>
                    <div className="qv2-intro-prose">
                      <MathText text={currentItem.probe.promptAr} />
                    </div>
                    <MathSlotInput
                      variant={probeClassification?.mathVariant ?? 'symbolic'}
                      value={probeInput}
                      onChange={setProbeInput}
                      contextualSymbols={
                        probeClassification?.contextualSymbols ?? activeClassification.contextualSymbols
                      }
                      suggestedUnits={probeClassification?.suggestedUnits ?? []}
                      onInputFocus={() => setMobileFocused(true)}
                      onSubmit={() =>
                        void dispatchAction({
                          action: 'submit_probe',
                          answer: probeInput.trim(),
                          elapsedMs: getElapsedMs(),
                        })
                      }
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="qv2-btn-pri"
                        disabled={busy}
                        onClick={() =>
                          void dispatchAction({
                            action: 'submit_probe',
                            answer: probeInput.trim(),
                            elapsedMs: getElapsedMs(),
                          })
                        }
                      >
                        تحقّق من الإجابة
                        <ArrowLeft size={16} />
                      </button>
                    </div>
                  </>
                )}

                {/* ============ PHASE 2 RUBRIC ============ */}
                {currentItem.phase === 'phase2_rubric' && currentItem.probe && (
                  <>
                    <div className="qv2-desk-head">
                      <h2>الحل المختصر للسؤال القصير</h2>
                    </div>
                    <div className="qv2-sol-card">
                      <MathText text={currentItem.probe.expectedAnswerAr || ''} />
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      <button
                        type="button"
                        className="qv2-btn-pri"
                        disabled={busy}
                        onClick={() => void dispatchAction({ action: 'rubric_probe', passed: true })}
                      >
                        <CheckCircle2 size={16} />
                        أجبت بشكل صحيح
                      </button>
                      <button
                        type="button"
                        className="qv2-btn-outline danger"
                        disabled={busy}
                        onClick={() => void dispatchAction({ action: 'rubric_probe', passed: false })}
                      >
                        <XCircle size={16} />
                        ما زلت أجد فيه صعوبة
                      </button>
                    </div>
                  </>
                )}

                {/* ============ BACKTRACK: PREREQUISITE CHECK ============ */}
                {currentItem.phase === 'backtrack' && currentItem.backtrack && (
                  <>
                    <div className="qv2-desk-head">
                      <h2>
                        تحقق من قاعدة سابقة: {currentItem.backtrack.prereqTitleAr} (
                        {currentItem.backtrack.prereqTrack})
                      </h2>
                    </div>
                    {currentItem.backtrack.rationaleAr && (
                      <p className="qv2-muted-sm">
                        <MathText text={currentItem.backtrack.rationaleAr} />
                      </p>
                    )}
                    <div className="qv2-intro-prose">
                      <MathText text={currentItem.backtrack.promptAr} />
                    </div>
                    <MathSlotInput
                      variant={backtrackClassification?.mathVariant ?? 'symbolic'}
                      value={backtrackInput}
                      onChange={setBacktrackInput}
                      contextualSymbols={
                        backtrackClassification?.contextualSymbols ??
                        activeClassification.contextualSymbols
                      }
                      suggestedUnits={backtrackClassification?.suggestedUnits ?? []}
                      onInputFocus={() => setMobileFocused(true)}
                      onSubmit={() =>
                        void dispatchAction({
                          action: 'submit_backtrack',
                          answer: backtrackInput,
                          elapsedMs: getElapsedMs(),
                        })
                      }
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="qv2-btn-pri"
                        disabled={busy}
                        onClick={() =>
                          void dispatchAction({
                            action: 'submit_backtrack',
                            answer: backtrackInput,
                            elapsedMs: getElapsedMs(),
                          })
                        }
                      >
                        تحقّق من القاعدة السابقة
                        <ArrowLeft size={16} />
                      </button>
                    </div>
                  </>
                )}

                {/* ============ BACKTRACK RUBRIC ============ */}
                {currentItem.phase === 'backtrack_rubric' && currentItem.backtrack && (
                  <>
                    <div className="qv2-desk-head">
                      <h2>إجابة القاعدة السابقة</h2>
                    </div>
                    <div className="qv2-sol-card">
                      <MathText text={currentItem.backtrack.expectedAnswerAr || ''} />
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      <button
                        type="button"
                        className="qv2-btn-pri"
                        disabled={busy}
                        onClick={() => void dispatchAction({ action: 'rubric_backtrack', passed: true })}
                      >
                        <CheckCircle2 size={16} />
                        أعرف هذه القاعدة جيداً
                      </button>
                      <button
                        type="button"
                        className="qv2-btn-outline danger"
                        disabled={busy}
                        onClick={() =>
                          void dispatchAction({ action: 'rubric_backtrack', passed: false })
                        }
                      >
                        <XCircle size={16} />
                        أحتاج مراجعة هذه القاعدة أولاً
                      </button>
                    </div>
                  </>
                )}

                {/* ============ PHASE 3: 4-HINT REMEDIATION ============ */}
                {currentItem.phase === 'phase3_remediation' && currentItem.remediation && (
                  <>
                    <div className="qv2-desk-head">
                      <h2>توضيح وتلميحات متدرّجة</h2>
                    </div>

                    {currentItem.remediation.commonTrapAr && (
                      <div className="qv2-notice warn">
                        <strong>انتبه لهذا الخطأ الشائع: </strong>
                        <MathText text={currentItem.remediation.commonTrapAr} />
                      </div>
                    )}

                    {currentItem.remediation.misconceptionAnalysisAr && (
                      <div className="qv2-notice info">
                        <MathText text={currentItem.remediation.misconceptionAnalysisAr} />
                      </div>
                    )}

                    {currentItem.remediation.hintsRevealed.map((h) => (
                      <div key={h.level} className="qv2-hint-card">
                        <b>{h.roleLabelAr}</b>
                        <MathText text={h.textAr} />
                      </div>
                    ))}

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      {currentItem.remediation.hasMoreHints && (
                        <button
                          type="button"
                          className="qv2-btn-outline"
                          disabled={busy}
                          onClick={() => void dispatchAction({ action: 'reveal_hint' })}
                        >
                          <HelpCircle size={16} />
                          اعرض التلميح التالي{' '}
                          <span dir="ltr" className="inline-block">
                            ({currentItem.remediation.revealedCount + 1}/
                            {currentItem.remediation.totalHints})
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="qv2-btn-pri"
                        disabled={busy}
                        onClick={() => void dispatchAction({ action: 'skip_to_transfer' })}
                      >
                        جرّب تمريناً مشابهاً بمفردك
                        <ChevronLeft size={16} />
                      </button>
                    </div>
                  </>
                )}

                {/* ============ PHASE 3 TRANSFER ============ */}
                {currentItem.phase === 'phase3_transfer' && currentItem.transfer && (
                  <>
                    <div className="qv2-desk-head">
                      <h2>تمرين مشابه لتثبيت الفكرة (بمفردك)</h2>
                    </div>
                    <div className="qv2-intro-prose">
                      <MathText text={currentItem.transfer.promptAr} />
                    </div>
                    <MathSlotInput
                      variant={transferClassification?.mathVariant ?? 'symbolic'}
                      value={transferInput}
                      onChange={setTransferInput}
                      contextualSymbols={
                        transferClassification?.contextualSymbols ??
                        activeClassification.contextualSymbols
                      }
                      suggestedUnits={transferClassification?.suggestedUnits ?? []}
                      onInputFocus={() => setMobileFocused(true)}
                    />
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      <button
                        type="button"
                        className="qv2-btn-pri"
                        disabled={busy}
                        onClick={() =>
                          void dispatchAction({
                            action: 'resolve_transfer',
                            passed: true,
                            answer: transferInput,
                            elapsedMs: getElapsedMs(),
                          })
                        }
                      >
                        <CheckCircle2 size={16} />
                        نجحت في حله بمفردي
                      </button>
                      <button
                        type="button"
                        className="qv2-btn-outline danger"
                        disabled={busy}
                        onClick={() =>
                          void dispatchAction({
                            action: 'resolve_transfer',
                            passed: false,
                            answer: transferInput,
                            elapsedMs: getElapsedMs(),
                          })
                        }
                      >
                        <XCircle size={16} />
                        ما زلت أحتاج مراجعة هذا الدرس
                      </button>
                    </div>
                  </>
                )}

                {/* ============ RESOLVED ============ */}
                {currentItem.phase === 'resolved' && currentItem.resolved && (
                  <>
                    {currentItem.modelSolution && (
                      <div className="qv2-sol-card">
                        <strong style={{ display: 'block', marginBottom: 6 }}>الحل النموذجي:</strong>
                        <SolutionStepLines
                          text={currentItem.modelSolution.expectedAnswerAr}
                          extraMarginLines={1}
                        />
                      </div>
                    )}
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <strong style={{ fontSize: 15.5 }}>
                        النتيجة المسجّلة: {currentItem.resolved.labelAr}
                      </strong>
                      <button
                        type="button"
                        className="qv2-btn-pri"
                        disabled={busy}
                        onClick={() =>
                          void dispatchAction({ action: 'next_item' }, { resetDrafts: true })
                        }
                      >
                        {currentItem.questionNumber < session.totalQuestions
                          ? 'السؤال التالي'
                          : 'عرض النتيجة وخطة المراجعة'}
                        <ArrowLeft size={16} />
                      </button>
                    </div>
                  </>
                )}
              </div>

              {isPhase1 && renderBottomActionBar()}
            </>
          )}
        </main>
      </div>

      {/* Mobile (< 900px) Full Prompt Modal */}
      {mobilePromptModal && (
        <div
          className="qv2-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="نص السؤال"
          onClick={() => setMobilePromptModal(false)}
        >
          <div className="qv2-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="qv2-modal-head">
              <strong>نص السؤال والمعطيات</strong>
              <button
                type="button"
                className="qv2-icon-btn"
                onClick={() => setMobilePromptModal(false)}
                aria-label="إغلاق"
              >
                <X size={18} />
              </button>
            </div>
            <div
              className="qv2-modal-body"
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              {renderQuestionAnchorContent()}
            </div>
          </div>
        </div>
      )}

      {renderDrawer()}
    </div>
  );
};
