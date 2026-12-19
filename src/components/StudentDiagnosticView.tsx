import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Download,
  GitBranch,
  Lightbulb,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  Route,
  Shuffle,
  X,
} from 'lucide-react';
import {
  ActiveItemPhase,
  DIAGNOSTIC_STATE_META,
  DiagnosticMasterSkill,
  DiagnosticRunnerIndex,
  DiagnosticScopeMode,
  DiagnosticStateCode,
  HINT_ROLE_LABELS_AR,
  PersistedDiagnosticSession,
  RealExamDiagnosticStep,
  SkillDiagnosticOutcome,
  buildDiagnosticQueue,
  buildOrderedRemediationPath,
  checkStudentResponse,
  clearPersistedDiagnosticSession,
  convertDiagnosticToMasteryPatch,
  loadDiagnosticRunnerIndex,
  loadPersistedDiagnosticSession,
  savePersistedDiagnosticSession,
} from '../lib/diagnosticRunner';
import { ExamStatementLines, MathText, SolutionStepLines } from './MathText';
import {
  MathAnswerInput,
  answerVariants,
  keypadLevelForTrack,
} from './MathAnswerInput';
import { detectGeoContext } from './GeoGraphFigure';
import { GeoDrawingSnapshot } from './GeoGraphPad';
import {
  ExerciseInlineWorksheet,
  composeSubAnswers,
  hasAnySubDrawing,
} from './ExerciseInlineWorksheet';
import { extractExerciseStructure } from '../lib/examLineFormatter';
import { analyzeQuestionWorkspace } from '../lib/geoWorkspaceProfile';

interface StudentDiagnosticViewProps {
  studentName: string;
  studentMastery: Record<string, number>;
  onApplyDiagnosticMastery: (student: string, mastery: Record<string, number>) => void;
  onOpenLearningPath?: (skillId: string) => void;
  onOpenSkillOnMap?: (skillId: string) => void;
  onOpenExerciseInDecortiqueur?: (exerciseId: string, stepId?: string) => void;
  studentOnly?: boolean;
  initialTrack?: string;
  educatorToken?: string;
}

type RunnerScreen = 'setup' | 'running' | 'report';
type CycleKey = 'Primary' | 'Middle' | 'High';

const CYCLES: Array<{ key: CycleKey; label: string }> = [
  { key: 'Primary', label: 'الابتدائي' },
  { key: 'Middle', label: 'المتوسط' },
  { key: 'High', label: 'الثانوي' },
];

const GRADE_SHORT_AR: Record<string, string> = {
  '1AP': 'الأولى ابتدائي',
  '2AP': 'الثانية ابتدائي',
  '3AP': 'الثالثة ابتدائي',
  '4AP': 'الرابعة ابتدائي',
  '5AP': 'الخامسة ابتدائي',
  '1AM': 'الأولى متوسط',
  '2AM': 'الثانية متوسط',
  '3AM': 'الثالثة متوسط',
  '4AM': 'الرابعة متوسط (BEM)',
  '1AS': 'الأولى ثانوي',
  '2AS': 'الثانية ثانوي',
  '3AS': 'الثالثة ثانوي (BAC)',
};

function stateColorClass(state: DiagnosticStateCode): string {
  const tone = DIAGNOSTIC_STATE_META[state].tone;
  if (tone === 'green') return 'c-green';
  if (tone === 'amber') return 'c-amber';
  if (tone === 'violet') return 'c-ink';
  if (tone === 'crimson') return 'c-red';
  return 'c-muted';
}

function segClass(state: DiagnosticStateCode | undefined, isCurrent: boolean): string {
  if (isCurrent) return 'seg cur';
  if (!state || state === 'untested') return 'seg';
  if (state === 'demonstrated') return 'seg g';
  if (state === 'assisted_practice') return 'seg a';
  if (state === 'insufficient_evidence') return 'seg i';
  return 'seg r';
}

const CSS = `
.qd{--paper:#FAF8F4;--sheet:#FFFFFF;--ink:#111111;--muted:#4A4A46;--blue:#1A3DB8;--red:#C81E1E;
  color:var(--ink);background:var(--paper);min-height:100vh;font-family:'Amiri','Traditional Arabic',serif;font-size:18.5px;line-height:1.95}
.dark .qd{--paper:#18231E;--sheet:#1E2B25;--ink:#F0F0E8;--muted:#BDC6BF;--blue:#9CC2FF;--red:#FF8F85}
.qd *{box-sizing:border-box}
.qd button{font:inherit;color:inherit;cursor:pointer;background:none;border:0;border-radius:0}
.qd :focus-visible{outline:3px solid var(--red);outline-offset:2px}
.qd .w{margin:0 auto;padding:28px 20px 64px;max-width:960px}
.qd .w.wide{max-width:1040px}
.qd .disp{font-weight:700}
.qd .pen{color:var(--red);font-weight:700;font-size:18px;line-height:1.85;padding:10px 14px;border:1px dashed var(--red);
  background:color-mix(in srgb,var(--red) 5%,transparent)}
.qd .pen::before{content:'ملاحظة الأستاذ: ';font-weight:400}
.qd .muted{color:var(--muted)}
.qd .c-green{color:var(--blue)}.qd .c-red{color:var(--red)}.qd .c-ink{color:var(--ink)}.qd .c-muted{color:var(--muted)}
.qd .c-amber{color:var(--ink);text-decoration:underline dotted;text-underline-offset:5px}
.qd .sm{font-size:16px}
.qd .code{font-family:'STIX Two Text',serif;font-style:italic;direction:ltr;unicode-bidi:isolate}
.qd h1{font-size:clamp(1.9rem,4vw,2.85rem);line-height:1.35;margin:4px 0 0;padding-bottom:14px;border-bottom:5px double var(--ink)}
.qd h2,.qd h3,.qd p{margin:0}

.qd .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 20px;border:1.5px solid var(--ink);font-weight:700;font-size:17px;white-space:nowrap;background:var(--sheet);transition:background-color 120ms ease,color 120ms ease}
.qd .btn:hover:not(:disabled){background:var(--ink);color:var(--sheet)}
.qd .btn.sm{height:38px;padding:0 14px;font-size:15.5px}
.qd .btn.pri{background:var(--ink);color:var(--sheet)}
.qd .btn.pri:hover:not(:disabled){background:var(--sheet);color:var(--ink)}
.qd .btn.ok{border-color:var(--blue);color:var(--blue)}
.qd .btn.ok.fill{background:var(--blue);color:var(--sheet)}
.qd .btn.ok:hover:not(:disabled){background:var(--blue);color:var(--sheet)}
.qd .btn.bad{border-color:var(--red);color:var(--red)}
.qd .btn.bad:hover:not(:disabled){background:var(--red);color:var(--sheet)}
.qd .btn:disabled{opacity:.4;cursor:not-allowed}
.qd .lnk{font-weight:700;text-decoration:underline;text-decoration-color:var(--red);text-decoration-thickness:2px;text-underline-offset:6px}
.qd .row{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.qd .between{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.qd .field{display:block;width:100%;height:46px;padding:0 6px;background:transparent;color:var(--blue);border:0;border-bottom:2px dotted var(--ink);border-radius:0;font:inherit;font-size:20px}
.qd .field::placeholder{color:var(--muted)}
.qd .lbl{font-size:16px;color:var(--muted);display:block;margin-bottom:2px}
.qd .sec{margin-top:28px;padding-top:22px;border-top:1.5px solid var(--ink)}

.qd .tabs{display:flex}
.qd .tab{height:44px;padding:0 24px;border:1.5px solid var(--ink);font-weight:700;font-size:17px;background:var(--sheet);transition:background-color 120ms ease,color 120ms ease}
.qd .tab+.tab{border-right:0}
.qd .tab[aria-selected=true]{background:var(--ink);color:var(--sheet)}
.qd .rows{list-style:none;margin:12px 0 0;padding:0;border-top:1.5px solid var(--ink);background:var(--sheet)}
.qd .trk{width:100%;display:grid;grid-template-columns:92px 1fr auto 22px;gap:14px;align-items:center;padding:11px 14px;border-bottom:1px solid var(--ink);text-align:right;transition:background-color 120ms ease,color 120ms ease}
.qd .trk .code{font-size:20px;text-align:right}
.qd .trk b{font-weight:700}.qd .trk small{display:block;color:var(--muted);font-size:15px;line-height:1.5}
.qd .trk:hover,.qd .trk.on{background:var(--ink);color:var(--sheet)}
.qd .trk:hover small,.qd .trk.on small,.qd .trk:hover .src,.qd .trk.on .src{color:var(--sheet)}
.qd .trk .tick{opacity:0}.qd .trk.on .tick{opacity:1}
@media(max-width:640px){.qd .trk{grid-template-columns:72px 1fr 20px}.qd .trk .src{display:none}}
.qd .seg-opt{height:42px;padding:0 16px;border:1.5px solid var(--ink);font-size:16px;font-weight:700;background:var(--sheet);transition:background-color 120ms ease,color 120ms ease}
.qd .seg-opt[aria-pressed=true]{background:var(--ink);color:var(--sheet)}
.qd .launch{display:grid;gap:24px;align-items:end}
@media(min-width:860px){.qd .launch{grid-template-columns:1fr 310px}}
.qd .launch-box{border:1.5px solid var(--ink);padding:16px 18px;background:var(--sheet)}

.qd .strip{display:flex;gap:5px;margin-top:14px}
.qd .seg{flex:1;height:14px;border:1.5px solid var(--ink);background:var(--sheet);transition:transform 120ms ease}
.qd .seg:hover{transform:translateY(-1px)}
.qd .seg.cur{background:var(--ink)}.qd .seg.g{background:var(--blue);border-color:var(--blue)}
.qd .seg.a{background:repeating-linear-gradient(45deg,var(--ink) 0 2px,transparent 2px 6px)}
.qd .seg.i{border-style:dotted}.qd .seg.r{background:var(--red);border-color:var(--red)}

.qd .sheet{margin-top:20px;border:1.5px solid var(--ink);background:var(--sheet);padding:24px 26px 28px}
.qd .sheet h2{font-size:24px;line-height:1.55;padding-bottom:10px;border-bottom:3px double var(--ink)}
.qd .statement{margin-top:16px;font-size:21.5px;line-height:2.2}
.qd .phase{margin-top:22px;padding-top:18px;border-top:1px dotted var(--ink)}
.qd .phase-t{font-weight:700;font-size:19.5px;margin-bottom:8px}
.qd .note{margin-top:16px}
.qd .compare{display:grid;gap:16px;margin-top:10px}
@media(min-width:700px){.qd .compare{grid-template-columns:1fr 1fr}}
.qd .mine,.qd .model{padding:12px 16px;border:1px solid var(--ink);background:var(--paper)}
.qd .model{border-color:var(--blue);background:color-mix(in srgb,var(--blue) 5%,var(--paper))}
.qd .hint{padding:10px 14px;border:1px dotted var(--ink);margin-top:10px;background:var(--paper)}
.qd .probe{padding:12px 16px;border:1.5px solid var(--ink);font-weight:700;font-size:20px;line-height:2.05;background:var(--paper)}

.qd .sumbar{display:grid;grid-template-columns:repeat(2,1fr);margin:20px 0 0;border:1.5px solid var(--ink);border-left:0;border-bottom:0;background:var(--sheet)}
@media(min-width:760px){.qd .sumbar{grid-template-columns:repeat(6,1fr)}}
.qd .sumbar>div{padding:12px 14px;border-left:1.5px solid var(--ink);border-bottom:1.5px solid var(--ink)}
.qd .sumbar dt{font-size:15px;color:var(--muted);margin:0;line-height:1.5}
.qd .sumbar dd{margin:2px 0 0;font-size:28px;font-weight:700;font-family:'STIX Two Text',serif;direction:ltr;text-align:right;font-variant-numeric:tabular-nums}
.qd .path{list-style:none;margin:12px 0 0;padding:0;border-top:3px double var(--ink);background:var(--sheet)}
.qd .path li{padding:16px 14px;border-bottom:1px solid var(--ink);display:flex;flex-wrap:wrap;justify-content:space-between;gap:14px}
.qd .path .n{font-weight:700;font-size:26px;line-height:1.2;min-width:36px;font-family:'STIX Two Text',serif;font-variant-numeric:tabular-nums}
.qd .path p{margin-top:6px;font-size:17px;color:var(--muted);line-height:1.85}
.qd .path strong{color:var(--ink)}
.qd .done{display:grid;grid-template-columns:1fr;margin-top:10px;border-top:1.5px solid var(--ink);background:var(--sheet)}
@media(min-width:760px){.qd .done{grid-template-columns:1fr 1fr}}
.qd .done>*{display:flex;justify-content:space-between;gap:10px;padding:10px 12px;border-bottom:1px solid var(--ink);font-size:17px;text-align:right}
.qd .banner{margin-top:18px;padding:12px 16px;border:1.5px solid var(--ink);background:var(--sheet);font-weight:700}
.qd .center{min-height:60vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;padding:24px}
@media(max-width:560px){.qd .sheet{padding:18px 16px 22px}.qd .statement{font-size:19.5px}}
@media print{.qd .no-print{display:none!important}.qd{background:#fff!important}}
`;

export const StudentDiagnosticView: React.FC<StudentDiagnosticViewProps> = ({
  studentName: defaultStudentName,
  studentMastery,
  onApplyDiagnosticMastery,
  onOpenLearningPath,
  onOpenSkillOnMap,
  onOpenExerciseInDecortiqueur,
  studentOnly = false,
  initialTrack,
  educatorToken,
}) => {
  const [index, setIndex] = useState<DiagnosticRunnerIndex | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const [screen, setScreen] = useState<RunnerScreen>('setup');
  const [savedSession, setSavedSession] = useState<PersistedDiagnosticSession | null>(() =>
    loadPersistedDiagnosticSession()
  );

  const [studentInput, setStudentInput] = useState<string>(defaultStudentName || 'تلميذ QED');
  const [selectedCycle, setSelectedCycle] = useState<CycleKey>('Middle');
  const [selectedTrack, setSelectedTrack] = useState<string>(initialTrack || '4AM');
  const [scope, setScope] = useState<DiagnosticScopeMode>('quick');
  const [selectedUnit, setSelectedUnit] = useState<number | null>(1);
  const [preferExamBacked, setPreferExamBacked] = useState<boolean>(true);

  const [queueSkillIds, setQueueSkillIds] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [outcomes, setOutcomes] = useState<Record<string, SkillDiagnosticOutcome>>({});
  const [startedAt, setStartedAt] = useState<number>(Date.now());
  const [completedAt, setCompletedAt] = useState<number | null>(null);
  const [appliedToStudioNotice, setAppliedToStudioNotice] = useState<string | null>(null);

  const [itemPhase, setItemPhase] = useState<ActiveItemPhase>('phase1');
  const [altStepOffset, setAltStepOffset] = useState<number>(0);
  const [useIsolatedGivens, setUseIsolatedGivens] = useState<boolean>(false);
  const [phase1SubAnswers, setPhase1SubAnswers] = useState<Record<string, string>>({});
  const [phase1SubDrawings, setPhase1SubDrawings] = useState<Record<string, GeoDrawingSnapshot>>({});
  const [probeInput, setProbeInput] = useState<string>('');
  const [backtrackInput, setBacktrackInput] = useState<string>('');
  const [transferInput, setTransferInput] = useState<string>('');
  const [revealedHints, setRevealedHints] = useState<number>(0);
  const [autoFeedback, setAutoFeedback] = useState<string | null>(null);

  const fetchIndex = () => {
    setLoading(true);
    setLoadError(null);
    loadDiagnosticRunnerIndex(educatorToken)
      .then((idx) => {
        setIndex(idx);
        setLoading(false);
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'تعذّر تحميل بيانات الاختبار التشخيصي.');
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchIndex();
  }, [educatorToken]);

  useEffect(() => {
    if (!index || !initialTrack) return;
    const meta = index.trackById.get(initialTrack);
    if (meta) {
      setSelectedCycle(meta.cycle);
      setSelectedTrack(meta.track);
      setSelectedUnit(meta.units[0] ?? 1);
    }
  }, [index, initialTrack]);

  useEffect(() => {
    if (screen === 'setup' || queueSkillIds.length === 0) return;
    const session: PersistedDiagnosticSession = {
      studentName: studentInput.trim() || 'تلميذ QED',
      track: selectedTrack,
      scope,
      selectedUnit,
      preferExamBacked,
      queueSkillIds,
      currentIndex,
      outcomes,
      startedAt,
      completedAt,
    };
    savePersistedDiagnosticSession(session);
    setSavedSession(session);
  }, [
    screen,
    studentInput,
    selectedTrack,
    scope,
    selectedUnit,
    preferExamBacked,
    queueSkillIds,
    currentIndex,
    outcomes,
    startedAt,
    completedAt,
  ]);

  const tracksInCycle = useMemo(() => {
    if (!index) return [];
    return index.dataset.tracks.filter((t) => t.cycle === selectedCycle);
  }, [index, selectedCycle]);

  const activeTrackMeta = useMemo(
    () => (index ? index.trackById.get(selectedTrack) ?? null : null),
    [index, selectedTrack]
  );

  const previewQueue = useMemo(() => {
    if (!index) return [];
    return buildDiagnosticQueue(index, selectedTrack, scope, selectedUnit, preferExamBacked);
  }, [index, selectedTrack, scope, selectedUnit, preferExamBacked]);

  const previewEstimatedMinutes = useMemo(
    () => Math.max(3, Math.round(previewQueue.reduce((sum, s) => sum + Math.min(s.estimatedMinutes, 4), 0))),
    [previewQueue]
  );

  const handleSelectCycle = (cycle: CycleKey) => {
    setSelectedCycle(cycle);
    if (!index) return;
    const first = index.dataset.tracks.find((t) => t.cycle === cycle);
    if (first) {
      setSelectedTrack(first.track);
      setSelectedUnit(first.units[0] ?? 1);
    }
  };

  const handleSelectTrack = (trackId: string) => {
    setSelectedTrack(trackId);
    const meta = index?.trackById.get(trackId);
    if (meta && meta.units.length > 0) {
      setSelectedUnit(meta.units[0]);
    }
  };

  const resetQuestionInputs = () => {
    setItemPhase('phase1');
    setAltStepOffset(0);
    setUseIsolatedGivens(false);
    setPhase1SubAnswers({});
    setPhase1SubDrawings({});
    setProbeInput('');
    setBacktrackInput('');
    setTransferInput('');
    setRevealedHints(0);
    setAutoFeedback(null);
  };

  const startNewDiagnostic = () => {
    if (!index || previewQueue.length === 0) return;
    const ids = previewQueue.map((s) => s.skillId);
    setQueueSkillIds(ids);
    setCurrentIndex(0);
    setOutcomes({});
    setStartedAt(Date.now());
    setCompletedAt(null);
    setAppliedToStudioNotice(null);
    resetQuestionInputs();
    setScreen('running');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resumeSavedSession = () => {
    if (!savedSession || !index) return;
    const meta = index.trackById.get(savedSession.track);
    if (meta) setSelectedCycle(meta.cycle);
    setStudentInput(savedSession.studentName);
    setSelectedTrack(savedSession.track);
    setScope(savedSession.scope);
    setSelectedUnit(savedSession.selectedUnit);
    setPreferExamBacked(savedSession.preferExamBacked);
    setQueueSkillIds(savedSession.queueSkillIds);
    setCurrentIndex(Math.min(savedSession.currentIndex, Math.max(0, savedSession.queueSkillIds.length - 1)));
    setOutcomes(savedSession.outcomes);
    setStartedAt(savedSession.startedAt);
    setCompletedAt(savedSession.completedAt);
    setAppliedToStudioNotice(null);
    resetQuestionInputs();
    setScreen(savedSession.completedAt ? 'report' : 'running');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const currentSkillId = queueSkillIds[currentIndex] ?? null;
  const currentSkill: DiagnosticMasterSkill | null =
    index && currentSkillId ? index.skillById.get(currentSkillId) ?? null : null;

  const linkedExamSteps: RealExamDiagnosticStep[] = useMemo(() => {
    if (!index || !currentSkill) return [];
    const fromIds = currentSkill.linkedExamStepIds
      .map((id) => index.examStepById.get(id))
      .filter((s): s is RealExamDiagnosticStep => Boolean(s));
    if (fromIds.length > 0) return fromIds;
    return index.examStepsBySkillId.get(currentSkill.skillId) ?? [];
  }, [index, currentSkill]);

  const activeExamStep: RealExamDiagnosticStep | null =
    linkedExamSteps.length > 0 ? linkedExamSteps[altStepOffset % linkedExamSteps.length] : null;

  const activePrompt = useMemo(() => {
    if (!currentSkill) return null;
    if (activeExamStep) {
      return {
        stepId: activeExamStep.stepId,
        exerciseId: activeExamStep.exerciseId,
        sourceLabelAr: activeExamStep.sourceAr,
        points: activeExamStep.points,
        titleAr: activeExamStep.titleAr,
        statementAr: activeExamStep.statementAr,
        hasFigure: activeExamStep.hasFigure,
        actionVerbAr: activeExamStep.actionVerbAr,
        cascadeRisk: activeExamStep.cascadeRisk,
        isolatedEntryGivensAr: activeExamStep.isolatedEntryGivensAr,
        expectedAnswerAr: activeExamStep.expectedAnswerAr,
        acceptedAlternativesAr: activeExamStep.acceptedAlternativesAr,
        triggerClueAr: activeExamStep.triggerClueAr,
        sympyVerified: activeExamStep.sympyVerified,
        probePromptAr:
          activeExamStep.discriminatingProbe?.promptAr ||
          currentSkill.phase2DiscriminatingProbe.promptAr,
        probeAnswerAr:
          activeExamStep.discriminatingProbe?.answerAr ||
          currentSkill.phase2DiscriminatingProbe.expectedAnswerAr,
        commonTrapAr:
          activeExamStep.commonTrapAr || currentSkill.phase2DiscriminatingProbe.commonTrapAr,
        hints:
          activeExamStep.hints && activeExamStep.hints.length > 0
            ? activeExamStep.hints
            : currentSkill.phase3RemediationAndTransfer.hints,
        transferPromptAr:
          activeExamStep.transferVariantAr ||
          currentSkill.phase3RemediationAndTransfer.independentTransferTask.promptAr,
      };
    }
    const p1 = currentSkill.phase1InitialDiagnostic;
    const p2 = currentSkill.phase2DiscriminatingProbe;
    const p3 = currentSkill.phase3RemediationAndTransfer;
    return {
      stepId: p1.itemId,
      exerciseId: p1.exerciseId,
      sourceLabelAr: p1.sourceLabelAr,
      points: p1.points,
      titleAr: p1.titleAr,
      statementAr: p1.statementAr,
      hasFigure: currentSkill.domainCode === 'GEO',
      actionVerbAr: '',
      cascadeRisk: p1.cascadeRisk,
      isolatedEntryGivensAr: p1.isolatedEntryGivensAr,
      expectedAnswerAr: p1.expectedAnswerAr,
      acceptedAlternativesAr: p1.acceptedAlternativesAr,
      triggerClueAr: p1.triggerClueAr,
      sympyVerified: p1.sympyVerified,
      probePromptAr: p2.promptAr,
      probeAnswerAr: p2.expectedAnswerAr,
      commonTrapAr: p2.commonTrapAr,
      hints: p3.hints,
      transferPromptAr: p3.independentTransferTask.promptAr,
    };
  }, [currentSkill, activeExamStep]);

  const activeStatementText = useMemo(() => {
    if (!activePrompt) return '';
    return useIsolatedGivens && activePrompt.isolatedEntryGivensAr
      ? activePrompt.isolatedEntryGivensAr
      : activePrompt.statementAr;
  }, [activePrompt, useIsolatedGivens]);

  const exerciseStructure = useMemo(
    () => extractExerciseStructure(activeStatementText),
    [activeStatementText]
  );

  const phase1Input = useMemo(
    () => composeSubAnswers(exerciseStructure, phase1SubAnswers),
    [exerciseStructure, phase1SubAnswers]
  );

  const hasPhase1Drawing = useMemo(
    () => hasAnySubDrawing(phase1SubDrawings),
    [phase1SubDrawings]
  );

  const geoContext = useMemo(() => {
    if (!activePrompt || !currentSkill) return null;
    return detectGeoContext(
      activeStatementText,
      currentSkill.domainCode,
      activePrompt.hasFigure,
      activePrompt.actionVerbAr
    );
  }, [activePrompt, currentSkill, activeStatementText]);

  const probeWorkspaceProfile = useMemo(() => {
    if (!activePrompt?.probePromptAr || !currentSkill) return null;
    const det = detectGeoContext(activePrompt.probePromptAr, currentSkill.domainCode);
    return analyzeQuestionWorkspace({
      statementAr: activePrompt.probePromptAr,
      domainAr: currentSkill.domainAr,
      track: selectedTrack,
      detection: det,
    });
  }, [activePrompt?.probePromptAr, currentSkill, selectedTrack]);

  const transferWorkspaceProfile = useMemo(() => {
    if (!activePrompt?.transferPromptAr || !currentSkill) return null;
    const det = detectGeoContext(activePrompt.transferPromptAr, currentSkill.domainCode);
    return analyzeQuestionWorkspace({
      statementAr: activePrompt.transferPromptAr,
      domainAr: currentSkill.domainAr,
      track: selectedTrack,
      detection: det,
    });
  }, [activePrompt?.transferPromptAr, currentSkill, selectedTrack]);

  const currentBacktrackRoutes = useMemo(() => {
    if (!index || !currentSkill) return [];
    return index.backtracksByTargetSkill.get(currentSkill.skillId) ?? [];
  }, [index, currentSkill]);

  const primaryBacktrackRoute = currentBacktrackRoutes[0] ?? null;
  const primaryBacktrackSkill =
    index && primaryBacktrackRoute
      ? index.skillById.get(primaryBacktrackRoute.sourcePrereqSkillId) ?? null
      : null;

  const currentMisconception = useMemo(() => {
    if (!index || !currentSkill) return null;
    if (currentSkill.phase2DiscriminatingProbe.misconceptionId) {
      const m = index.misconceptionById.get(currentSkill.phase2DiscriminatingProbe.misconceptionId);
      if (m) return m;
    }
    return index.misconceptionsBySkillId.get(currentSkill.skillId)?.[0] ?? null;
  }, [index, currentSkill]);

  const recordOutcome = (skillId: string, partial: Partial<SkillDiagnosticOutcome>) => {
    setOutcomes((prev) => {
      const existing: SkillDiagnosticOutcome = prev[skillId] ?? {
        skillId,
        state: 'untested',
        hintsUsed: 0,
        phase1Answer: '',
        probeAnswer: '',
        probePassed: null,
        backtrackCheckedSkillId: null,
        backtrackPassed: null,
        backtrackRationaleAr: null,
        confirmedMisconceptionId: null,
        transferPassed: null,
        usedStepId: activePrompt?.stepId ?? null,
        exerciseId: activePrompt?.exerciseId ?? null,
        usedIsolatedGivens: useIsolatedGivens,
        updatedAt: Date.now(),
      };
      return {
        ...prev,
        [skillId]: {
          ...existing,
          ...partial,
          usedStepId: partial.usedStepId ?? existing.usedStepId ?? activePrompt?.stepId ?? null,
          exerciseId: partial.exerciseId ?? existing.exerciseId ?? activePrompt?.exerciseId ?? null,
          usedIsolatedGivens: useIsolatedGivens,
          updatedAt: Date.now(),
        },
      };
    });
  };

  const matchesAnyVariant = (
    rawInput: string,
    expectedAnswerAr: string,
    acceptedAlternativesAr?: string
  ): boolean => {
    const lines = rawInput
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const inputsToCheck = [
      rawInput,
      ...(lines.length > 1 ? [lines[lines.length - 1]] : []),
    ];
    for (const candidate of inputsToCheck) {
      for (const form of answerVariants(candidate)) {
        if (checkStudentResponse(form, expectedAnswerAr, acceptedAlternativesAr).verdict === 'exact_match') {
          return true;
        }
      }
    }
    return false;
  };

  const handlePhase1Submit = () => {
    if (!currentSkill || !activePrompt) return;
    const trimmed = phase1Input.trim();
    if (!trimmed && !hasPhase1Drawing) {
      setAutoFeedback('اكتب إجابتك، أو ارسم في «رسم هندسي ومعلم»، أو اضغط «حللتها على الورقة» للمقارنة بالحل النموذجي.');
      return;
    }
    setAutoFeedback(null);
    if (
      trimmed &&
      matchesAnyVariant(trimmed, activePrompt.expectedAnswerAr, activePrompt.acceptedAlternativesAr)
    ) {
      recordOutcome(currentSkill.skillId, {
        state: 'demonstrated',
        hintsUsed: 0,
        phase1Answer: trimmed,
      });
      setAutoFeedback('إجابة صحيحة من المحاولة الأولى، أحسنت.');
      setItemPhase('resolved');
    } else {
      recordOutcome(currentSkill.skillId, {
        phase1Answer: trimmed || 'تم إنجاز الرسم على الورقة البيانية',
      });
      setItemPhase('phase1_rubric');
    }
  };

  const handlePhase1PaperCheck = () => {
    if (!currentSkill) return;
    setAutoFeedback(null);
    recordOutcome(currentSkill.skillId, {
      phase1Answer: phase1Input.trim() || 'حُلّت على الورقة',
    });
    setItemPhase('phase1_rubric');
  };

  const handlePhase1SelfPass = () => {
    if (!currentSkill) return;
    recordOutcome(currentSkill.skillId, {
      state: 'demonstrated',
      hintsUsed: 0,
      phase1Answer: phase1Input.trim() || (hasPhase1Drawing ? 'تم إنجاز الرسم' : 'حُلّت على الورقة'),
    });
    setAutoFeedback('ممتاز، تم احتساب السؤال صحيحاً.');
    setItemPhase('resolved');
  };

  const handleTriggerDiscriminatingProbe = (reason?: string) => {
    if (!currentSkill) return;
    recordOutcome(currentSkill.skillId, {
      state: 'insufficient_evidence',
      phase1Answer: phase1Input.trim(),
    });
    setAutoFeedback(
      reason ??
        'لا نحكم من خطأ واحد؛ جرّب هذا التطبيق القصير (دقيقة واحدة) لنتأكّد إن كانت مجرد زلّة عابرة.'
    );
    setItemPhase('phase2_probe');
  };

  const handleProbeSubmit = () => {
    if (!currentSkill || !activePrompt) return;
    const trimmed = probeInput.trim();
    if (!trimmed) {
      setAutoFeedback('اكتب جواب السؤال القصير، أو اضغط «حللتها على الورقة» أو «أخطأت فيه أيضاً».');
      return;
    }
    setAutoFeedback(null);
    if (matchesAnyVariant(trimmed, activePrompt.probeAnswerAr)) {
      handleProbePassed();
    } else {
      recordOutcome(currentSkill.skillId, { probeAnswer: trimmed });
      setItemPhase('phase2_rubric');
    }
  };

  const handleProbePassed = () => {
    if (!currentSkill) return;
    recordOutcome(currentSkill.skillId, {
      state: 'demonstrated',
      probeAnswer: probeInput.trim() || 'حُلّت على الورقة',
      probePassed: true,
      hintsUsed: 0,
    });
    setAutoFeedback('أحسنت! إجابتك الصحيحة هنا تثبت أن الخطأ الأول كان مجرد زلّة والقاعدة لديك سليمة.');
    setItemPhase('resolved');
  };

  const handleProbeFailed = () => {
    if (!currentSkill) return;
    recordOutcome(currentSkill.skillId, {
      probeAnswer: probeInput.trim(),
      probePassed: false,
    });
    if (primaryBacktrackRoute && primaryBacktrackSkill) {
      setAutoFeedback(
        'لنتأكّد أولاً من القاعدة السابقة التي يعتمد عليها هذا الدرس حتى نعرف من أين تبدأ المراجعة.'
      );
      setItemPhase('backtrack');
    } else {
      recordOutcome(currentSkill.skillId, {
        state: 'misconception_confirmed',
        confirmedMisconceptionId: currentMisconception?.misconceptionId ?? null,
      });
      setAutoFeedback('تحتاج هذه النقطة إلى مراجعة بسيطة. يمكنك الاستعانة بالتلميحات بالأسفل.');
      setItemPhase('phase3_remediation');
    }
  };

  const handleBacktrackSubmit = () => {
    if (!primaryBacktrackSkill) return;
    const trimmed = backtrackInput.trim();
    if (!trimmed) {
      setAutoFeedback('اكتب إجابتك عن القاعدة السابقة، أو اضغط «حللتها على الورقة» أو «أواجه صعوبة فيها أيضاً».');
      return;
    }
    setAutoFeedback(null);
    if (
      matchesAnyVariant(
        trimmed,
        primaryBacktrackSkill.phase2DiscriminatingProbe.expectedAnswerAr ||
          primaryBacktrackSkill.phase1InitialDiagnostic.expectedAnswerAr,
        primaryBacktrackSkill.phase1InitialDiagnostic.acceptedAlternativesAr
      )
    ) {
      handleBacktrackVerdict(true);
    } else {
      setItemPhase('backtrack_rubric');
    }
  };

  const handleBacktrackVerdict = (prereqPassed: boolean) => {
    if (!currentSkill || !primaryBacktrackRoute) return;
    if (prereqPassed) {
      recordOutcome(currentSkill.skillId, {
        state: 'misconception_confirmed',
        backtrackCheckedSkillId: primaryBacktrackRoute.sourcePrereqSkillId,
        backtrackPassed: true,
        backtrackRationaleAr: primaryBacktrackRoute.rationaleAr,
        confirmedMisconceptionId: currentMisconception?.misconceptionId ?? null,
      });
      setAutoFeedback(
        'القاعدة السابقة لديك سليمة؛ إذن الصعوبة في هذا الدرس بالذات وسنراجعها خطوة بخطوة.'
      );
    } else {
      recordOutcome(currentSkill.skillId, {
        state: 'prereq_gap',
        backtrackCheckedSkillId: primaryBacktrackRoute.sourcePrereqSkillId,
        backtrackPassed: false,
        backtrackRationaleAr: primaryBacktrackRoute.rationaleAr,
      });
      setAutoFeedback(
        'الأفضل أن تراجع القاعدة السابقة أولاً، وسنضعها في بداية برنامج مراجعتك قبل العودة إلى هذا الدرس.'
      );
    }
    setItemPhase('phase3_remediation');
  };

  const handleRevealNextHint = () => {
    if (!currentSkill || !activePrompt) return;
    const nextCount = Math.min(activePrompt.hints.length, revealedHints + 1);
    setRevealedHints(nextCount);
    recordOutcome(currentSkill.skillId, { hintsUsed: nextCount });
  };

  const handleMarkAssistedPractice = (transferOk: boolean | null) => {
    if (!currentSkill) return;
    const currentOut = outcomes[currentSkill.skillId];
    const nextState: DiagnosticStateCode =
      currentOut?.state === 'prereq_gap'
        ? 'prereq_gap'
        : revealedHints > 0 || transferOk
          ? 'assisted_practice'
          : currentOut?.state ?? 'misconception_confirmed';

    recordOutcome(currentSkill.skillId, {
      state: nextState,
      hintsUsed: Math.max(revealedHints, currentOut?.hintsUsed ?? 0),
      transferPassed: transferOk,
    });
    setAutoFeedback(
      nextState === 'assisted_practice'
        ? 'أحسنت في الحل بالاستعانة بالتلميح. سنترك لك تمريناً شبيهاً في التقرير لتحلّه وحدك لاحقاً.'
        : 'أُضيفت هذه النقطة إلى برنامج مراجعتك المرتّب.'
    );
    setItemPhase('resolved');
  };

  const goToSkillAt = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= queueSkillIds.length) return;
    setCurrentIndex(nextIdx);
    resetQuestionInputs();
    const targetId = queueSkillIds[nextIdx];
    const existing = outcomes[targetId];
    if (existing && existing.state !== 'untested') {
      setPhase1SubAnswers(existing.phase1Answer ? { 'q-0': existing.phase1Answer } : {});
      setProbeInput(existing.probeAnswer);
      setRevealedHints(existing.hintsUsed);
      setItemPhase('resolved');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const finishAndShowReport = () => {
    const now = Date.now();
    setCompletedAt(now);
    const patch = convertDiagnosticToMasteryPatch(outcomes);
    if (Object.keys(patch).length > 0) {
      const merged = { ...studentMastery, ...patch };
      onApplyDiagnosticMastery(studentInput.trim() || defaultStudentName || 'تلميذ QED', merged);
      setAppliedToStudioNotice(
        studentOnly
          ? `تم حفظ نتائج «${studentInput.trim() || 'التلميذ'}» (${Object.keys(patch).length} درساً). يمكنك طباعة الورقة أو حفظها لتُريها أستاذك.`
          : `تم تحديث ملف «${studentInput.trim() || 'التلميذ'}» (${Object.keys(patch).length} مهارة) في الخريطة الوطنية والمسار التعلّمي.`
      );
    }
    setScreen('report');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNextOrFinish = () => {
    if (currentIndex + 1 < queueSkillIds.length) {
      goToSkillAt(currentIndex + 1);
    } else {
      finishAndShowReport();
    }
  };

  const remediationPath = useMemo(
    () => (index ? buildOrderedRemediationPath(index, outcomes) : []),
    [index, outcomes]
  );

  const reportSummary = useMemo(() => {
    let tested = 0;
    let demonstrated = 0;
    let assisted = 0;
    let insufficient = 0;
    let misconception = 0;
    let prereqGap = 0;
    for (const sid of queueSkillIds) {
      const st = outcomes[sid]?.state ?? 'untested';
      if (st === 'untested') continue;
      tested += 1;
      if (st === 'demonstrated') demonstrated += 1;
      else if (st === 'assisted_practice') assisted += 1;
      else if (st === 'insufficient_evidence') insufficient += 1;
      else if (st === 'misconception_confirmed') misconception += 1;
      else if (st === 'prereq_gap') prereqGap += 1;
    }
    const readinessPct = tested > 0 ? Math.round((demonstrated / tested) * 100) : 0;
    const totalRemediationMinutes = remediationPath.reduce(
      (sum, item) => sum + item.skill.estimatedMinutes,
      0
    );
    return {
      total: queueSkillIds.length,
      tested,
      demonstrated,
      assisted,
      insufficient,
      misconception,
      prereqGap,
      readinessPct,
      totalRemediationMinutes,
    };
  }, [queueSkillIds, outcomes, remediationPath]);

  const demonstratedSkills = useMemo(() => {
    if (!index) return [];
    return queueSkillIds
      .filter((sid) => outcomes[sid]?.state === 'demonstrated')
      .map((sid) => index.skillById.get(sid))
      .filter((s): s is DiagnosticMasterSkill => Boolean(s));
  }, [index, queueSkillIds, outcomes]);

  const handleExportReportJson = () => {
    const payload = {
      schemaVersion: 'qed-student-diagnostic-report-v1.0',
      exportedAt: new Date().toISOString(),
      studentName: studentInput.trim() || 'تلميذ QED',
      track: selectedTrack,
      scope,
      summary: reportSummary,
      masteryPatch: convertDiagnosticToMasteryPatch(outcomes),
      orderedRemediationPath: remediationPath.map((r, i) => ({
        priority: i + 1,
        skillId: r.skill.skillId,
        skillNameAr: r.skill.skillNameAr,
        topoDepth: r.skill.topoDepth,
        state: r.outcome.state,
        estimatedMinutes: r.skill.estimatedMinutes,
        backtrackCheckedSkillId: r.outcome.backtrackCheckedSkillId,
        confirmedMisconceptionId: r.outcome.confirmedMisconceptionId,
      })),
      outcomes,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qed-diagnostic-${selectedTrack}-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const shell = (children: React.ReactNode, wide = false) => (
    <div className="qd">
      <style>{CSS}</style>
      <div className={wide ? 'w wide' : 'w'}>{children}</div>
    </div>
  );

  if (loading) {
    return shell(
      <div className="center">
        <Loader2 size={24} className="animate-spin" />
        <p className="disp" style={{ fontSize: 15 }}>
          جاري تحضير ورقة الاختبار…
        </p>
      </div>
    );
  }

  if (loadError || !index) {
    return shell(
      <div className="center">
        <AlertCircle size={26} className="c-red" />
        <h2 className="disp">تعذّر فتح الاختبار</h2>
        <p className="muted sm">{loadError || 'تعذّر تحميل الأسئلة حالياً. أعد المحاولة بعد قليل.'}</p>
        <button type="button" className="btn pri" onClick={fetchIndex}>
          <RefreshCw size={15} />
          أعد المحاولة
        </button>
      </div>
    );
  }

  const stats = index.dataset.stats;

  // ===================== SETUP =====================
  if (screen === 'setup') {
    return shell(
      <>
        <header>
          <p className="muted sm" style={{ margin: 0 }}>
            {stats.tracksCount} مستوى وشعبة · {stats.totalSkills} درساً ومهارة من المنهاج الجزائري
          </p>
          <h1 className="disp">اختبار تشخيصي في الرياضيات</h1>
          <p className="muted" style={{ margin: '8px 0 0', maxWidth: '42em', fontSize: 16 }}>
            اختر سنتك الدراسية وابدأ. لا تُحاسب على زلّة واحدة، وفي النهاية تحصل على برنامج مراجعة مرتّب.
          </p>
        </header>

        {savedSession && savedSession.queueSkillIds.length > 0 && (
          <div className="banner between" style={{ borderRightColor: 'var(--red)' }}>
            <div>
              <div>
                {savedSession.completedAt
                  ? `آخر ورقة محفوظة: ${savedSession.studentName} (${savedSession.track})`
                  : `اختبار غير مكتمل: ${savedSession.studentName} (${savedSession.track})`}
              </div>
              <div className="muted sm" style={{ fontWeight: 400 }}>
                أُنجز {Object.keys(savedSession.outcomes).length} من {savedSession.queueSkillIds.length} سؤالاً
              </div>
            </div>
            <div className="row">
              <button type="button" className="btn sm pri" onClick={resumeSavedSession}>
                {savedSession.completedAt ? 'اعرض النتيجة' : 'واصل الاختبار'}
              </button>
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => {
                  clearPersistedDiagnosticSession();
                  setSavedSession(null);
                }}
              >
                امسح
              </button>
            </div>
          </div>
        )}

        <div className="sec" style={{ borderTop: 0, marginTop: 24 }}>
          <label style={{ display: 'block', maxWidth: 320 }}>
            <span className="lbl">اسم التلميذ</span>
            <input
              type="text"
              className="field"
              value={studentInput}
              onChange={(e) => setStudentInput(e.target.value)}
              placeholder="اكتب اسمك الكامل"
            />
          </label>
        </div>

        <div style={{ marginTop: 28 }}>
          <div role="tablist" aria-label="اختيار الطور التعليمي" className="tabs">
            {CYCLES.map((c) => (
              <button
                key={c.key}
                type="button"
                role="tab"
                className="tab"
                aria-selected={selectedCycle === c.key}
                onClick={() => handleSelectCycle(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>

          <ul className="rows">
            {tracksInCycle.map((tr) => {
              const active = selectedTrack === tr.track;
              return (
                <li key={tr.track}>
                  <button
                    type="button"
                    className={`trk ${active ? 'on' : ''}`}
                    aria-pressed={active}
                    onClick={() => handleSelectTrack(tr.track)}
                  >
                    <span className="code">{tr.track}</span>
                    <span>
                      <b>{GRADE_SHORT_AR[tr.grade] ?? tr.grade}</b>
                      {tr.stream !== 'ALL' && <small>شعبة {tr.streamAr}</small>}
                    </span>
                    <span className={`src sm ${tr.examStepCount > 0 ? 'c-green' : 'muted'}`}>
                      {tr.skillCount} درساً،{' '}
                      {tr.examStepCount > 0 ? `${tr.examStepCount} فقرة من مواضيع رسمية` : 'تمارين من المنهاج'}
                    </span>
                    <Check size={16} className="tick" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="sec launch">
          <div>
            <h2 className="disp" style={{ fontSize: 16 }}>
              طول الاختبار
            </h2>
            <div className="row" style={{ marginTop: 10 }}>
              {(
                [
                  { key: 'quick', label: 'سريع (حتى 8 أسئلة)' },
                  { key: 'unit', label: 'وحدة واحدة' },
                  { key: 'full', label: `شامل (${activeTrackMeta?.skillCount ?? 0} سؤالاً)` },
                ] as Array<{ key: DiagnosticScopeMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  className="seg-opt"
                  aria-pressed={scope === opt.key}
                  onClick={() => setScope(opt.key)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {scope === 'unit' && activeTrackMeta && (
              <div className="row" style={{ marginTop: 12 }}>
                {activeTrackMeta.units.map((u) => (
                  <button
                    key={u}
                    type="button"
                    className="seg-opt"
                    aria-pressed={selectedUnit === u}
                    onClick={() => setSelectedUnit(u)}
                  >
                    الوحدة {u}
                  </button>
                ))}
              </div>
            )}

            {activeTrackMeta && activeTrackMeta.examSkillCount > 0 && (
              <label className="row sm muted" style={{ marginTop: 14, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={preferExamBacked}
                  onChange={(e) => setPreferExamBacked(e.target.checked)}
                  style={{ accentColor: 'var(--red)', width: 16, height: 16 }}
                />
                <span>
                  إعطاء الأولوية لتمارين الفروض والامتحانات الرسمية ({activeTrackMeta.examSkillCount} درساً)
                </span>
              </label>
            )}

            <p className="muted sm" style={{ margin: '16px 0 0', maxWidth: '44em' }}>
              إن أخطأت مرة واحدة يظهر لك سؤال قصير للتأكّد قبل أي حكم. وإن تكرّر الخطأ، نفحص القاعدة
              السابقة أولاً لنرتّب لك مراجعتك من الأساس.
            </p>
          </div>

          <div className="launch-box">
            <div className="code" style={{ fontSize: 18, textAlign: 'right' }}>
              {activeTrackMeta?.track}
            </div>
            <div className="disp" style={{ fontSize: 16 }}>
              {previewQueue.length} أسئلة في هذه الورقة
            </div>
            <div className="muted sm">حوالي {previewEstimatedMinutes} دقيقة</div>
            <button
              type="button"
              className="btn pri"
              style={{ width: '100%', marginTop: 14 }}
              disabled={previewQueue.length === 0}
              onClick={startNewDiagnostic}
            >
              <span>ابدأ الاختبار</span>
              <ArrowLeft size={16} />
            </button>
          </div>
        </div>
      </>,
      true
    );
  }

  // ===================== RUNNING =====================
  if (screen === 'running' && currentSkill && activePrompt) {
    const currentOutcome = outcomes[currentSkill.skillId];
    const phaseLabelAr =
      itemPhase === 'phase1' || itemPhase === 'phase1_rubric'
        ? 'المحاولة الأولى'
        : itemPhase === 'phase2_probe' || itemPhase === 'phase2_rubric'
          ? 'سؤال التحقق السريع'
          : itemPhase === 'backtrack' || itemPhase === 'backtrack_rubric'
            ? 'مراجعة القاعدة السابقة'
            : itemPhase === 'phase3_remediation' || itemPhase === 'phase3_transfer'
              ? 'مراجعة وتطبيق شبيه'
              : 'تم التسجيل';

    return shell(
      <>
        <div className="between">
          <div className="sm muted">
            <b style={{ color: 'var(--ink)' }}>{studentInput.trim() || 'تلميذ QED'}</b>{' '}
            <span className="code">{selectedTrack}</span> — السؤال {currentIndex + 1} من{' '}
            {queueSkillIds.length}، {phaseLabelAr}
          </div>
          <div className="row">
            <button type="button" className="btn sm ghost" onClick={finishAndShowReport}>
              أنهِ واعرض التقرير
            </button>
            <button type="button" className="btn sm ghost" onClick={() => setScreen('setup')}>
              <X size={14} />
              الإعدادات
            </button>
          </div>
        </div>

        <div className="strip" aria-label="تقدّم الاختبار">
          {queueSkillIds.map((sid, idx) => {
            const st = outcomes[sid]?.state;
            return (
              <button
                key={sid}
                type="button"
                className={segClass(st, idx === currentIndex)}
                title={`${idx + 1}. ${sid}: ${DIAGNOSTIC_STATE_META[st ?? 'untested'].labelAr}`}
                aria-label={`السؤال ${idx + 1}`}
                onClick={() => goToSkillAt(idx)}
              />
            );
          })}
        </div>

        <article className="sheet">
          <div className="between sm muted">
            <div>
              <b style={{ color: 'var(--ink)' }}>{currentSkill.skillNameAr}</b> — {currentSkill.domainAr}، الوحدة{' '}
              {currentSkill.unit}
              {!studentOnly && (
                <>
                  {' · '}
                  <span className="code c-ink">{currentSkill.skillId}</span>
                </>
              )}
            </div>
            {linkedExamSteps.length > 1 && itemPhase === 'phase1' && (
              <button
                type="button"
                className="lnk"
                onClick={() => {
                  setAltStepOffset((o) => (o + 1) % linkedExamSteps.length);
                  setPhase1SubAnswers({});
                  setPhase1SubDrawings({});
                  setAutoFeedback(null);
                }}
              >
                <Shuffle size={12} style={{ display: 'inline', marginInlineEnd: 4 }} />
                تمرين آخر ({(altStepOffset % linkedExamSteps.length) + 1}/{linkedExamSteps.length})
              </button>
            )}
          </div>

          <div className="muted sm" style={{ marginTop: 10 }}>
            {activePrompt.sourceLabelAr}
          </div>
          <h2 className="disp">
            التمرين {currentIndex + 1}
            {activePrompt.points !== null ? ` (${String(activePrompt.points).padStart(2, '0')} ن)` : ''}
            {': '}
            <MathText text={activePrompt.titleAr} />
          </h2>

          <div style={{ marginTop: 12 }}>
            <ExerciseInlineWorksheet
              exerciseKey={`${currentSkill.skillId}-${altStepOffset}`}
              statementAr={activeStatementText}
              domainAr={currentSkill.domainAr}
              track={selectedTrack}
              hasFigure={activePrompt.hasFigure}
              actionVerbAr={activePrompt.actionVerbAr}
              level={keypadLevelForTrack(selectedTrack)}
              interactive={itemPhase === 'phase1'}
              subAnswers={phase1SubAnswers}
              onSubAnswerChange={(subId, nextVal) =>
                setPhase1SubAnswers((prev) => ({ ...prev, [subId]: nextVal }))
              }
              subDrawings={phase1SubDrawings}
              onSubDrawingChange={(subId, nextDrw) =>
                setPhase1SubDrawings((prev) => ({ ...prev, [subId]: nextDrw }))
              }
              onSubmitExercise={handlePhase1Submit}
              onPaper={handlePhase1PaperCheck}
            />
          </div>

          {activePrompt.isolatedEntryGivensAr && (
            <div className="between sm" style={{ marginTop: 10 }}>
              <span className="muted">هذه الفقرة مبنية على نتيجة سابقة. يمكنك إظهار المعطيات المستقلة مباشرة.</span>
              <button type="button" className="lnk" onClick={() => setUseIsolatedGivens((v) => !v)}>
                {useIsolatedGivens ? 'اعرض النص الكامل' : 'أظهر المعطيات المستقلة'}
              </button>
            </div>
          )}

          {autoFeedback && <p className="pen note">{autoFeedback}</p>}

          {/* PHASE 1 ACTIONS */}
          {itemPhase === 'phase1' && (
            <div className="phase">
              <div className="row" style={{ marginTop: 4 }}>
                <button type="button" className="btn pri" onClick={handlePhase1Submit}>
                  <Check size={16} />
                  تحقق من الإجابة
                </button>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() =>
                    handleTriggerDiscriminatingProbe(
                      'لا بأس. ننتقل إلى سؤال قصير نعرف به أين الصعوبة بالضبط.'
                    )
                  }
                >
                  <HelpIcon />
                  لا أعرف
                </button>
              </div>
            </div>
          )}

          {itemPhase === 'phase1_rubric' && (
            <div className="phase">
              <div className="phase-t">قارن خطوات حلك بالحل النموذجي</div>
              <div className="compare">
                <div className="mine">
                  <div className="muted sm" style={{ marginBottom: 6 }}>ملخّص إجابتك</div>
                  <div style={{ fontWeight: 700 }}>
                    {phase1Input.trim() ? (
                      <SolutionStepLines text={phase1Input} extraMarginLines={1} />
                    ) : hasPhase1Drawing ? (
                      <span className="muted">تم إنجاز الرسم تحت السؤال أعلاه</span>
                    ) : (
                      <span className="muted">حُلّت على الورقة</span>
                    )}
                  </div>
                </div>
                <div className="model">
                  <div className="c-green sm" style={{ fontWeight: 700, marginBottom: 6 }}>
                    الحل النموذجي
                  </div>
                  <div style={{ fontWeight: 700 }}>
                    <SolutionStepLines text={activePrompt.expectedAnswerAr} extraMarginLines={1} />
                  </div>
                  {activePrompt.acceptedAlternativesAr && (
                    <div className="muted sm" style={{ marginTop: 8 }}>
                      صيغ أخرى مقبولة: <MathText text={activePrompt.acceptedAlternativesAr} />
                    </div>
                  )}
                </div>
              </div>
              {activePrompt.triggerClueAr && (
                <p className="muted sm" style={{ marginTop: 12 }}>
                  <strong style={{ color: 'var(--ink)' }}>فكرة الحل:</strong>{' '}
                  <MathText text={activePrompt.triggerClueAr} />
                </p>
              )}
              <div className="row" style={{ marginTop: 16 }}>
                <button type="button" className="btn ok fill" onClick={handlePhase1SelfPass}>
                  <Check size={16} />
                  إجابتي صحيحة
                </button>
                <button type="button" className="btn bad" onClick={() => handleTriggerDiscriminatingProbe()}>
                  أخطأت، جرّب سؤال التأكّد
                </button>
              </div>
            </div>
          )}

          {/* PHASE 2 */}
          {(itemPhase === 'phase2_probe' || itemPhase === 'phase2_rubric') && (
            <div className="phase">
              <div className="phase-t">
                سؤال قصير للتأكّد{' '}
                <span className="muted sm" style={{ fontWeight: 400 }}>
                  حتى نعرف إن كان الخطأ الأول مجرد زلّة عابرة
                </span>
              </div>
              <div className="probe">
                <ExamStatementLines text={activePrompt.probePromptAr} extraMarginLines={1} />
              </div>

              {itemPhase === 'phase2_probe' ? (
                <div style={{ marginTop: 12 }}>
                  <MathAnswerInput
                    value={probeInput}
                    onChange={setProbeInput}
                    onSubmit={handleProbeSubmit}
                    onPaper={() => setItemPhase('phase2_rubric')}
                    level={keypadLevelForTrack(selectedTrack)}
                    label="جوابك عن سؤال التأكّد"
                    placeholder="اكتب خطوات جوابك هنا…"
                    extraMarginLines={2}
                    geoSymbols={Boolean(probeWorkspaceProfile?.isDrawingFocused || geoContext?.needsGeoSymbols)}
                    enableDrawingPad
                    highlightDrawing={Boolean(probeWorkspaceProfile?.isDrawingFocused)}
                    workspaceProfile={probeWorkspaceProfile}
                  />
                  <div className="row" style={{ marginTop: 14 }}>
                    <button type="button" className="btn pri" onClick={handleProbeSubmit}>
                      تحقق
                    </button>
                    <button type="button" className="btn ghost" onClick={handleProbeFailed}>
                      تعثّرت فيه أيضاً
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ marginTop: 12 }}>
                  <div className="compare">
                    <div className="mine">
                      <div className="muted sm" style={{ marginBottom: 6 }}>إجابتك</div>
                      <div style={{ fontWeight: 700 }}>
                        {probeInput.trim() ? (
                          <SolutionStepLines text={probeInput} extraMarginLines={1} />
                        ) : (
                          <span className="muted">حُلّت على الورقة</span>
                        )}
                      </div>
                    </div>
                    <div className="model">
                      <div className="c-green sm" style={{ fontWeight: 700, marginBottom: 6 }}>
                        الحل الصحيح
                      </div>
                      <div style={{ fontWeight: 700 }}>
                        <SolutionStepLines text={activePrompt.probeAnswerAr} extraMarginLines={1} />
                      </div>
                      {activePrompt.commonTrapAr && (
                        <div className="c-red sm" style={{ marginTop: 8 }}>
                          <strong>انتبه لهذا الخطأ الشائع:</strong> <MathText text={activePrompt.commonTrapAr} />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="row" style={{ marginTop: 14 }}>
                    <button type="button" className="btn ok fill" onClick={handleProbePassed}>
                      <Check size={16} />
                      أجبت صحيحاً، كانت مجرد زلّة
                    </button>
                    <button type="button" className="btn bad" onClick={handleProbeFailed}>
                      أخطأت هنا أيضاً
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* BACKTRACK */}
          {(itemPhase === 'backtrack' || itemPhase === 'backtrack_rubric') &&
            primaryBacktrackRoute &&
            primaryBacktrackSkill && (
              <div className="phase">
                <div className="phase-t c-red">التأكّد من القاعدة السابقة</div>
                <p className="muted sm" style={{ margin: '0 0 10px' }}>
                  <MathText text={primaryBacktrackRoute.rationaleAr} />
                </p>
                <div className="sm muted">
                  من برنامج {primaryBacktrackSkill.track}:{' '}
                  <b style={{ color: 'var(--ink)' }}>{primaryBacktrackSkill.skillNameAr}</b>
                </div>
                <div className="probe" style={{ marginTop: 8 }}>
                  <ExamStatementLines
                    text={
                      primaryBacktrackSkill.phase2DiscriminatingProbe.promptAr ||
                      primaryBacktrackSkill.phase1InitialDiagnostic.statementAr
                    }
                    extraMarginLines={1}
                  />
                </div>

                {itemPhase === 'backtrack' ? (
                  <div style={{ marginTop: 12 }}>
                    <MathAnswerInput
                      value={backtrackInput}
                      onChange={setBacktrackInput}
                      onSubmit={handleBacktrackSubmit}
                      onPaper={() => setItemPhase('backtrack_rubric')}
                      level={keypadLevelForTrack(primaryBacktrackSkill.track)}
                      label="جوابك عن القاعدة السابقة"
                      placeholder="اكتب خطوات جوابك…"
                      extraMarginLines={2}
                      geoSymbols={primaryBacktrackSkill.domainCode === 'GEO'}
                      enableDrawingPad={primaryBacktrackSkill.domainCode === 'GEO'}
                    />
                    <div className="row" style={{ marginTop: 14 }}>
                      <button type="button" className="btn pri" onClick={handleBacktrackSubmit}>
                        تحقق
                      </button>
                      <button type="button" className="btn bad" onClick={() => handleBacktrackVerdict(false)}>
                        أواجه صعوبة فيها أيضاً
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ marginTop: 12 }}>
                    <div className="model">
                      <div className="c-green sm" style={{ fontWeight: 700, marginBottom: 6 }}>
                        الحل الصحيح
                      </div>
                      <div style={{ fontWeight: 700 }}>
                        <SolutionStepLines
                          text={
                            primaryBacktrackSkill.phase2DiscriminatingProbe.expectedAnswerAr ||
                            primaryBacktrackSkill.phase1InitialDiagnostic.expectedAnswerAr
                          }
                          extraMarginLines={1}
                        />
                      </div>
                    </div>
                    <div className="row" style={{ marginTop: 14 }}>
                      <button type="button" className="btn ok fill" onClick={() => handleBacktrackVerdict(true)}>
                        أجبت صحيحاً، القاعدة السابقة سليمة
                      </button>
                      <button type="button" className="btn bad" onClick={() => handleBacktrackVerdict(false)}>
                        أحتاج مراجعة القاعدة السابقة أولاً
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

          {/* PHASE 3 */}
          {(itemPhase === 'phase3_remediation' || itemPhase === 'phase3_transfer') && (
            <div className="phase">
              {(currentMisconception || activePrompt.commonTrapAr) && (
                <div className="mine" style={{ borderColor: 'var(--red)' }}>
                  <div className="c-red sm" style={{ fontWeight: 700 }}>
                    أين يقع الخطأ عادةً؟
                  </div>
                  <div style={{ fontSize: 17, marginTop: 4 }}>
                    <MathText
                      text={currentMisconception?.analysisAndCounterexampleAr || activePrompt.commonTrapAr}
                    />
                  </div>
                </div>
              )}

              {activePrompt.hints.length > 0 && (
                <div style={{ marginTop: 18 }}>
                  <div className="between">
                    <span className="phase-t" style={{ margin: 0 }}>
                      <Lightbulb size={15} className="c-amber" style={{ display: 'inline', marginInlineEnd: 6 }} />
                      تلميحات تساعدك على الحل ({revealedHints} من {activePrompt.hints.length})
                    </span>
                    {revealedHints < activePrompt.hints.length && (
                      <button type="button" className="btn sm ghost" onClick={handleRevealNextHint}>
                        أظهر التلميح {revealedHints + 1}
                      </button>
                    )}
                  </div>
                  {activePrompt.hints.slice(0, revealedHints).map((h, i) => (
                    <div key={i} className="hint">
                      <b className="c-amber">{HINT_ROLE_LABELS_AR[h.role] ?? `تلميح ${h.level}`}: </b>
                      <MathText text={h.textAr} />
                    </div>
                  ))}
                </div>
              )}

              {itemPhase === 'phase3_transfer' ? (
                <div style={{ marginTop: 18 }}>
                  <div className="phase-t">تمرين شبيه بأرقام جديدة لتجرّب وحدك</div>
                  <div className="probe">
                    <ExamStatementLines text={activePrompt.transferPromptAr} extraMarginLines={1} />
                  </div>
                  <div style={{ marginTop: 10 }}>
                    <MathAnswerInput
                      value={transferInput}
                      onChange={setTransferInput}
                      onSubmit={() => handleMarkAssistedPractice(true)}
                      onPaper={() => handleMarkAssistedPractice(true)}
                      level={keypadLevelForTrack(selectedTrack)}
                      label="إجابتك عن التمرين الشبيه"
                      placeholder="اكتب خطوات حلك هنا أو على دفترك…"
                      extraMarginLines={2}
                      geoSymbols={Boolean(transferWorkspaceProfile?.isDrawingFocused || geoContext?.needsGeoSymbols)}
                      enableDrawingPad
                      highlightDrawing={Boolean(transferWorkspaceProfile?.isDrawingFocused)}
                      workspaceProfile={transferWorkspaceProfile}
                    />
                  </div>
                  <div className="row" style={{ marginTop: 14 }}>
                    <button type="button" className="btn pri" onClick={() => handleMarkAssistedPractice(true)}>
                      أتممت الحل
                    </button>
                    <button type="button" className="btn ghost" onClick={() => handleMarkAssistedPractice(false)}>
                      تخطّي الآن
                    </button>
                  </div>
                </div>
              ) : (
                <div className="row" style={{ marginTop: 18 }}>
                  <button type="button" className="btn ghost" onClick={() => setItemPhase('phase3_transfer')}>
                    جرّب تمريناً شبيهاً
                  </button>
                  <button type="button" className="btn pri" onClick={() => handleMarkAssistedPractice(null)}>
                    انتقل إلى السؤال التالي
                    <ArrowLeft size={15} />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* RESOLVED */}
          {itemPhase === 'resolved' && currentOutcome && (
            <div className="phase between">
              <div className="sm">
                <span className="muted">الحالة: </span>
                <b className={stateColorClass(currentOutcome.state)}>
                  {DIAGNOSTIC_STATE_META[currentOutcome.state].labelAr}
                </b>
                {currentOutcome.hintsUsed > 0 && (
                  <span className="muted"> ({currentOutcome.hintsUsed} تلميحات)</span>
                )}
              </div>
              <div className="row">
                {currentIndex > 0 && (
                  <button type="button" className="btn ghost" onClick={() => goToSkillAt(currentIndex - 1)}>
                    <ArrowRight size={15} />
                    السابق
                  </button>
                )}
                <button type="button" className="btn pri" onClick={handleNextOrFinish}>
                  {currentIndex + 1 < queueSkillIds.length ? 'السؤال التالي' : 'اعرض التقرير'}
                  <ArrowLeft size={15} />
                </button>
              </div>
            </div>
          )}
        </article>
      </>
    );
  }

  // ===================== REPORT =====================
  return shell(
    <>
      <header className="between" style={{ alignItems: 'flex-end' }}>
        <div>
          <p className="muted sm" style={{ margin: 0 }}>
            {studentInput.trim() || 'تلميذ QED'}، <span className="code">{selectedTrack}</span>،{' '}
            {activeTrackMeta?.cycleAr}
          </p>
          <h1 className="disp">ورقة النتيجة وبرنامج المراجعة</h1>
        </div>

        <div className="no-print row">
          {!studentOnly && onOpenSkillOnMap && (
            <button
              type="button"
              className="btn sm pri"
              onClick={() => {
                const firstFocus =
                  remediationPath[0]?.outcome.backtrackCheckedSkillId &&
                  remediationPath[0]?.outcome.backtrackPassed === false
                    ? remediationPath[0].outcome.backtrackCheckedSkillId
                    : remediationPath[0]?.skill.skillId ?? queueSkillIds[0] ?? '4AM-001';
                onOpenSkillOnMap(firstFocus);
              }}
            >
              <Compass size={14} />
              اعرض على الخريطة الوطنية
            </button>
          )}
          {!studentOnly && onOpenLearningPath && remediationPath[0] && (
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => onOpenLearningPath(remediationPath[0].skill.skillId)}
            >
              <Route size={14} />
              افتح المسار التعلّمي
            </button>
          )}
          {studentOnly && (
            <button type="button" className="btn sm pri" onClick={() => window.print()}>
              <Printer size={14} />
              اطبع الورقة
            </button>
          )}
          <button type="button" className="btn sm ghost" onClick={handleExportReportJson}>
            <Download size={14} />
            {studentOnly ? 'احفظ نسخة' : 'نزّل JSON'}
          </button>
          <button type="button" className="btn sm ghost" onClick={() => setScreen('setup')}>
            <RotateCcw size={14} />
            اختبار جديد
          </button>
        </div>
      </header>

      {appliedToStudioNotice && <div className="banner c-green">{appliedToStudioNotice}</div>}

      <dl className="sumbar">
        <div>
          <dt>نسبة التمكّن</dt>
          <dd>{reportSummary.readinessPct}%</dd>
        </div>
        <div>
          <dt>متقن بمفرده</dt>
          <dd className="c-green">
            {reportSummary.demonstrated} / {reportSummary.tested}
          </dd>
        </div>
        <div>
          <dt>قواعد سابقة</dt>
          <dd className="c-red">{reportSummary.prereqGap}</dd>
        </div>
        <div>
          <dt>دروس تحتاج مراجعة</dt>
          <dd className="c-red">{reportSummary.misconception}</dd>
        </div>
        <div>
          <dt>حُلّت بتلميح</dt>
          <dd className="c-amber">{reportSummary.assisted}</dd>
        </div>
        <div>
          <dt>مدة المراجعة المقترحة</dt>
          <dd>{reportSummary.totalRemediationMinutes} د</dd>
        </div>
      </dl>

      <section style={{ marginTop: 32 }}>
        <div className="between">
          <h2 className="disp" style={{ fontSize: 18 }}>
            ما تبدأ بمراجعته، بالترتيب ({remediationPath.length})
          </h2>
          <span className="muted sm">مرتّب من الأساس إلى الأعلى</span>
        </div>

        {remediationPath.length === 0 ? (
          <p className="banner c-green" style={{ fontWeight: 600 }}>
            أحسنت! أجبت عن كل الدروس التي فُحصت بمفردك، ولا توجد دروس تحتاج مراجعة حالياً.
          </p>
        ) : (
          <ol className="path">
            {remediationPath.map((item, idx) => (
              <li key={item.skill.skillId}>
                <div className="row" style={{ alignItems: 'flex-start', flex: 1, minWidth: 260, flexWrap: 'nowrap' }}>
                  <span className="n">{idx + 1}</span>
                  <div>
                    <div className="sm muted">
                      {!studentOnly && (
                        <>
                          <span className="code c-ink">{item.skill.skillId}</span>{' '}
                        </>
                      )}
                      <b className={stateColorClass(item.outcome.state)}>
                        {DIAGNOSTIC_STATE_META[item.outcome.state].labelAr}
                      </b>{' '}
                      — الوحدة {item.skill.unit}، نحو {item.skill.estimatedMinutes} دقيقة
                    </div>
                    <h3 style={{ fontSize: 15.5, fontWeight: 600 }}>
                      <MathText text={item.skill.skillNameAr} />
                    </h3>

                    {item.outcome.state === 'prereq_gap' && item.outcome.backtrackCheckedSkillId && (
                      <p className="c-red">
                        <strong>ابدأ بهذه القاعدة أولاً:</strong>{' '}
                        {item.outcome.backtrackRationaleAr}
                      </p>
                    )}
                    {item.misconception && (
                      <p>
                        <strong>ما تنتبه له عند المراجعة:</strong>{' '}
                        <MathText text={item.misconception.analysisAndCounterexampleAr} />
                      </p>
                    )}
                    <p>
                      <strong>تمرين للتثبيت وحدك:</strong>{' '}
                      <MathText text={item.skill.phase3RemediationAndTransfer.independentTransferTask.promptAr} />
                    </p>
                  </div>
                </div>

                {!studentOnly && (
                  <div className="no-print row" style={{ alignSelf: 'flex-start' }}>
                    {onOpenLearningPath && (
                      <button
                        type="button"
                        className="btn sm ghost"
                        onClick={() =>
                          onOpenLearningPath(
                            item.outcome.state === 'prereq_gap' && item.outcome.backtrackCheckedSkillId
                              ? item.outcome.backtrackCheckedSkillId
                              : item.skill.skillId
                          )
                        }
                      >
                        <Route size={13} />
                        المسار
                      </button>
                    )}
                    {onOpenSkillOnMap && (
                      <button type="button" className="btn sm ghost" onClick={() => onOpenSkillOnMap(item.skill.skillId)}>
                        <Compass size={13} />
                        الخريطة
                      </button>
                    )}
                    {onOpenExerciseInDecortiqueur && item.outcome.exerciseId && (
                      <button
                        type="button"
                        className="btn sm ghost"
                        onClick={() =>
                          onOpenExerciseInDecortiqueur(item.outcome.exerciseId!, item.outcome.usedStepId ?? undefined)
                        }
                      >
                        <GitBranch size={13} />
                        تفكيك التمرين
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      {demonstratedSkills.length > 0 && (
        <section style={{ marginTop: 32 }}>
          <h2 className="disp c-green" style={{ fontSize: 16 }}>
            دروس أتقنتها بمفردك ({demonstratedSkills.length})
          </h2>
          <div className="done">
            {demonstratedSkills.map((sk) =>
              !studentOnly && onOpenSkillOnMap ? (
                <button key={sk.skillId} type="button" onClick={() => onOpenSkillOnMap(sk.skillId)}>
                  <span>
                    <span className="code c-green">{sk.skillId}</span> {sk.skillNameAr}
                  </span>
                  <Check size={14} className="c-green" />
                </button>
              ) : (
                <div key={sk.skillId}>
                  <span>{sk.skillNameAr}</span>
                  <Check size={14} className="c-green" />
                </div>
              )
            )}
          </div>
        </section>
      )}
    </>,
    true
  );
};

const HelpIcon: React.FC = () => (
  <span aria-hidden="true" style={{ fontFamily: 'serif', fontWeight: 700 }}>
    ؟
  </span>
);