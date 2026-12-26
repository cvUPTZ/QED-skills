import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Compass,
  Filter,
  Layers,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Upload,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ClassStudentRecord,
  DOMAIN_META,
  DomainCode,
  GRADE_LABELS_AR,
  GRADE_ORDER,
  NODE_BY_ID,
  PREREQS_MAP,
  SKILL_NODES,
  STREAM_META,
  StreamCode,
  UNLOCKS_MAP,
  analyzeMasteryGraph,
  buildDefaultDemoMastery,
  computeClassAnalytics,
  computeParentReport,
  getLongestPrerequisiteChain,
  getNodeActivities,
  getNodeSteps,
  getOrbitalLayout,
  getSkillAncestors,
  getSkillDescendants,
  simulateClassForGrade,
} from '../lib/curriculum';
import { SkillVisualDiagram } from './SkillVisualDiagram';
import { MathText } from './MathText';
import { AtlasCamera, AtlasViewMode, RadialAtlasCanvas } from './RadialAtlasCanvas';
import { HalmosMascotSvg } from './HalmosMascot';
import {
  HalmosExplorationDock,
  HalmosLiveStatus,
  HalmosSpeedMode,
  HalmosStampTrigger,
} from './HalmosMapCompanion';
import { UniverseMode } from './AppSidebar';
import { HalmosLessonPlayer } from './HalmosLessonPlayer';
import { BktQuizCard } from './BktQuizCard';
import {
  DiagnosticRemediationDrawer,
  getExamItemsForSkill,
} from './DiagnosticRemediationDrawer';
import { TeachingPlanDiagram } from './TeachingPlanDiagram';
import { PathSidebarSummaryCard } from './LearningPathTrajectory';
import {
  QED_SYNC_CHANNEL,
  STEP_EVIDENCE_STORAGE_KEY,
  buildExerciseTraceOverlay,
  computeSkillEvidenceSummary,
  getDecortiqueurBridgeIndex,
  readStepEvidence,
} from '../lib/decortiqueurBridge';

const HALMOS_STAMPS_KEY = 'qed_halmos_stamps_v1';

const LEVEL_ACCENT_META: Record<string, { bg: string; text: string }> = {
  '4AM': { bg: '#34786F', text: '#FFFFFF' },
  '1AS': { bg: '#47609F', text: '#FFFFFF' },
  '2AS': { bg: '#4A7337', text: '#FFFFFF' },
  '3AS': { bg: '#C6C8B5', text: '#14201A' },
};

function loadHalmosStamps(): Set<string> {
  try {
    const raw = localStorage.getItem(HALMOS_STAMPS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed.map(String));
    }
  } catch {
    // ignore
  }
  return new Set();
}

export interface UniverseCanvasCommand {
  type:
    | 'search'
    | 'diagnostic'
    | 'explore_halmos'
    | 'mastery'
    | 'filter'
    | 'labels'
    | 'import'
    | 'reset';
  nonce: number;
}

export interface MapFocusRequest {
  skillId?: string;
  traceExerciseId?: string;
  nonce: number;
}

interface SkillUniverseViewProps {
  mode: UniverseMode;
  onChangeMode: (mode: UniverseMode) => void;
  onOpenLearningPath: (skillId: string) => void;
  onOpenExerciseInDecortiqueur?: (exerciseId: string, stepId?: string) => void;
  studentMastery: Record<string, number>;
  studentName: string;
  onUpdateMastery: (studentName: string, mastery: Record<string, number>) => void;
  canvasCommand?: UniverseCanvasCommand | null;
  focusRequest?: MapFocusRequest | null;
}

interface TourChapter {
  id: string;
  title: string;
  subtitle: string;
  focusGrade?: string;
  focusDomain?: DomainCode;
  focusIds?: string[];
  focusSkillId?: string;
  enableMastery?: boolean;
  camera: AtlasCamera;
}

export const SkillUniverseView: React.FC<SkillUniverseViewProps> = ({
  mode,
  onChangeMode,
  onOpenLearningPath,
  onOpenExerciseInDecortiqueur,
  studentMastery,
  studentName,
  onUpdateMastery,
  canvasCommand,
  focusRequest,
}) => {
  const layout = useMemo(() => getOrbitalLayout(), []);
  const longestChain = useMemo(() => getLongestPrerequisiteChain(), []);
  const [libraryRevision, setLibraryRevision] = useState<number>(0);
  const bridgeIndex = useMemo(() => {
    void libraryRevision;
    return getDecortiqueurBridgeIndex();
  }, [libraryRevision]);

  // Full-bleed Explorer state — start in Overview with NO drawer open so the radial universe breathes 100%
  const [atlasViewMode, setAtlasViewMode] = useState<AtlasViewMode>('overview');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [domainFilter, setDomainFilter] = useState<DomainCode | 'ALL'>('ALL');
  const [streamFilter, setStreamFilter] = useState<StreamCode>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showMasteryOverlay, setShowMasteryOverlay] = useState<boolean>(false);
  const [showLabels, setShowLabels] = useState<boolean>(false);
  const [showClassHeatmapOnMap, setShowClassHeatmapOnMap] = useState<boolean>(false);

  // Integrated QED modules state: Diagnostic Drawer, Living Halmos Companion, Decortiqueur Bridge & Trace
  const [diagnosticDrawerOpen, setDiagnosticDrawerOpen] = useState<boolean>(false);
  const [remediationGapIds, setRemediationGapIds] = useState<string[]>([]);
  const [stampedSkillIds, setStampedSkillIds] = useState<Set<string>>(loadHalmosStamps);
  const [halmosExploring, setHalmosExploring] = useState<boolean>(false);
  const [halmosDockOpen, setHalmosDockOpen] = useState<boolean>(false);
  const [halmosSpeedMode, setHalmosSpeedMode] = useState<HalmosSpeedMode>('normal');
  const [halmosCamFollow, setHalmosCamFollow] = useState<boolean>(true);
  const [halmosResetNonce, setHalmosResetNonce] = useState<number>(0);
  const [halmosStampTrigger, setHalmosStampTrigger] = useState<HalmosStampTrigger | null>(null);
  const [halmosStatus, setHalmosStatus] = useState<HalmosLiveStatus>({
    currentSkillId: '1AP-001',
    seenCount: 0,
    caption: '',
  });
  const [activeTraceExId, setActiveTraceExId] = useState<string | null>(null);
  const [evidenceRevision, setEvidenceRevision] = useState<number>(0);

  // Floating HUD drawers (only open on demand)
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [filterOpen, setFilterOpen] = useState<boolean>(false);
  const [importOpen, setImportOpen] = useState<boolean>(false);
  const [importText, setImportText] = useState<string>('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Teacher mode state
  const [teacherGrade, setTeacherGrade] = useState<string>('4AM');
  const [importedClass, setImportedClass] = useState<{
    classLabel: string;
    grade: string;
    students: ClassStudentRecord[];
  } | null>(null);

  // Guided Tour state
  const [tourStep, setTourStep] = useState<number>(0);
  const [tourPlaying, setTourPlaying] = useState<boolean>(false);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(false);

  // Camera (pan + zoom)
  const [camera, setCamera] = useState<AtlasCamera>({ x: 0, y: 0, scale: 1.04 });

  // Live Decortiqueur <-> Skill Universe cross-tab + in-app sync
  useEffect(() => {
    const bump = () => setEvidenceRevision((v) => v + 1);
    const onStorage = (e: StorageEvent) => {
      if (e.key === STEP_EVIDENCE_STORAGE_KEY) bump();
    };
    const bumpLib = () => {
      setLibraryRevision((v) => v + 1);
      bump();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('qed-step-evidence-changed', bump);
    window.addEventListener('qed-library-changed', bumpLib);
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(QED_SYNC_CHANNEL);
      bc.onmessage = (e) => {
        if (e.data && e.data.type === 'step-evidence') bump();
      };
    }
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('qed-step-evidence-changed', bump);
      window.removeEventListener('qed-library-changed', bumpLib);
      bc?.close();
    };
  }, []);

  const decortiqueurEvidenceBySkill = useMemo(() => {
    void evidenceRevision;
    return computeSkillEvidenceSummary();
  }, [evidenceRevision]);

  const activeExerciseTrace = useMemo(() => {
    void evidenceRevision;
    return activeTraceExId ? buildExerciseTraceOverlay(activeTraceExId) : null;
  }, [activeTraceExId, evidenceRevision]);

  const toggleHalmosStamp = (skillId: string) => {
    let didAdd = false;
    setStampedSkillIds((prev) => {
      const next = new Set(prev);
      if (next.has(skillId)) {
        next.delete(skillId);
      } else {
        next.add(skillId);
        didAdd = true;
      }
      try {
        localStorage.setItem(HALMOS_STAMPS_KEY, JSON.stringify([...next]));
      } catch {
        // ignore
      }
      return next;
    });
    if (didAdd) {
      setHalmosStampTrigger({ skillId, nonce: Date.now(), celebrate: false });
    }
  };

  // Celebrate with live rubber-stamp animation on the map when a Cahier Halmos lesson finishes
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const d = e.data;
      if (!d || typeof d !== 'object') return;
      if (d.qed === 'lesson-ended' && typeof d.skill === 'string' && NODE_BY_ID.has(d.skill)) {
        const sid = d.skill;
        setStampedSkillIds((prev) => {
          const next = new Set(prev);
          next.add(sid);
          try {
            localStorage.setItem(HALMOS_STAMPS_KEY, JSON.stringify([...next]));
          } catch {
            // ignore
          }
          return next;
        });
        setHalmosStampTrigger({ skillId: sid, nonce: Date.now(), celebrate: true });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Honor deep-link focus or exercise-trace requests from Decortiqueur / Learning Path
  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.traceExerciseId) {
      const trace = buildExerciseTraceOverlay(focusRequest.traceExerciseId);
      if (trace) {
        setActiveTraceExId(focusRequest.traceExerciseId);
        setSelectedId(null);
        setDiagnosticDrawerOpen(false);
        setHalmosExploring(false);
        const coords = [...trace.litSkillIds]
          .map((id) => layout.byId.get(id))
          .filter((p): p is NonNullable<typeof p> => Boolean(p));
        if (coords.length > 0) {
          const cx = coords.reduce((a, p) => a + p.x, 0) / coords.length;
          const cy = coords.reduce((a, p) => a + p.y, 0) / coords.length;
          setCamera({ x: -cx * 0.55, y: -cy * 0.55, scale: 1.5 });
        }
      }
    } else if (focusRequest.skillId) {
      const p = layout.byId.get(focusRequest.skillId);
      setActiveTraceExId(null);
      setSelectedId(focusRequest.skillId);
      setAtlasViewMode('explore');
      if (p) {
        setCamera({ x: -p.x * 0.55, y: -p.y * 0.55, scale: 1.48 });
      }
    }
  }, [focusRequest, layout]);

  // Handle commands dispatched from the right-edge slim tool rail
  useEffect(() => {
    if (!canvasCommand) return;
    if (canvasCommand.type === 'search') {
      setSearchOpen((v) => !v);
      setFilterOpen(false);
    } else if (canvasCommand.type === 'diagnostic') {
      setDiagnosticDrawerOpen((v) => !v);
      setFilterOpen(false);
      setSearchOpen(false);
    } else if (canvasCommand.type === 'explore_halmos') {
      setHalmosExploring((v) => {
        const next = !v;
        if (next) {
          setSelectedId(null);
          setActiveTraceExId(null);
          setHalmosDockOpen(true);
        }
        return next;
      });
    } else if (canvasCommand.type === 'mastery') {
      setShowMasteryOverlay((v) => !v);
    } else if (canvasCommand.type === 'filter') {
      setFilterOpen((v) => !v);
      setSearchOpen(false);
    } else if (canvasCommand.type === 'labels') {
      setShowLabels((v) => !v);
    } else if (canvasCommand.type === 'import') {
      setImportOpen(true);
    } else if (canvasCommand.type === 'reset') {
      setCamera({ x: 0, y: 0, scale: 1.04 });
      setGradeFilter('ALL');
      setDomainFilter('ALL');
      setStreamFilter('ALL');
      setShowClassHeatmapOnMap(false);
      setSelectedId(null);
      setActiveTraceExId(null);
      setRemediationGapIds([]);
      setHalmosExploring(false);
    }
  }, [canvasCommand]);

  // Focus search input when floating search opens & keyboard '/' and 'E' shortcuts
  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (e.key === '/' && !inInput) {
        e.preventDefault();
        setSearchOpen(true);
      } else if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'e' &&
        !inInput
      ) {
        e.preventDefault();
        setHalmosExploring((v) => {
          const next = !v;
          if (next) {
            setSelectedId(null);
            setActiveTraceExId(null);
            setHalmosDockOpen(true);
          }
          return next;
        });
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setFilterOpen(false);
        setImportOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Auto-start tour playback when switching into tour mode
  useEffect(() => {
    if (mode === 'tour') {
      setTourStep(0);
      setTourPlaying(true);
    } else {
      setTourPlaying(false);
    }
  }, [mode]);

  // Mastery analysis
  const masteryAnalysis = useMemo(() => analyzeMasteryGraph(studentMastery), [studentMastery]);

  // Teacher classroom dataset
  const activeClassData = useMemo(() => {
    if (importedClass && importedClass.grade === teacherGrade) {
      return importedClass;
    }
    return simulateClassForGrade(teacherGrade);
  }, [importedClass, teacherGrade]);

  const classReport = useMemo(
    () =>
      computeClassAnalytics(
        activeClassData.students,
        activeClassData.grade,
        activeClassData.classLabel
      ),
    [activeClassData]
  );

  const effectiveMasteryMap = useMemo(
    () => new Map<string, number>(Object.entries(masteryAnalysis.effective)),
    [masteryAnalysis.effective]
  );

  const classScoreMap = useMemo(() => {
    if (!showClassHeatmapOnMap) return undefined;
    const m = new Map<string, number>();
    for (const [id, st] of classReport.skillStats.entries()) {
      m.set(id, st.mean);
    }
    return m;
  }, [showClassHeatmapOnMap, classReport]);

  const parentReport = useMemo(
    () => computeParentReport(studentName, studentMastery),
    [studentName, studentMastery]
  );

  // Guided tour chapters
  const tourChapters = useMemo<TourChapter[]>(() => {
    const chainIds = longestChain.map((n) => n.id);
    const rootGapIds = [...masteryAnalysis.rootGaps];
    return [
      {
        id: 'overview',
        title: 'خريطة المنهاج الجزائري الكامل (12 سنة)',
        subtitle:
          `${SKILL_NODES.length} مهارة رياضية موزّعة على 4 قطاعات هندسية و12 مداراً سنوياً من 1AP في القلب حتى البكالوريا.`,
        camera: { x: 0, y: 0, scale: 1.02 },
      },
      {
        id: 'primary',
        title: 'الطور الابتدائي (1AP — 5AP): تأسيس البنية العددية',
        subtitle:
          'المدارات الخمسة الداخلية تبني العدّ والمراتب والعمليات الأربع والكسور العشرية.',
        focusIds: SKILL_NODES.filter((n) => n.g.endsWith('AP')).map((n) => n.id),
        focusSkillId: '3AP-001',
        camera: { x: 0, y: 0, scale: 1.7 },
      },
      {
        id: 'middle',
        title: 'الطور المتوسط (1AM — 4AM): الجسر نحو الجبر والبرهان',
        subtitle:
          'الأعداد النسبية، الحساب الحرفي، الدوال التآلفية، طالس وفيثاغورس استعداداً لشهادة التعليم المتوسط.',
        focusIds: SKILL_NODES.filter((n) => n.g.endsWith('AM')).map((n) => n.id),
        focusSkillId: '4AM-007',
        camera: { x: 0, y: 0, scale: 1.18 },
      },
      {
        id: 'domains',
        title: 'قطاع الفضاء والهندسة — التسلسل البرهاني',
        subtitle:
          'كل قطاع يجمع مهاراته المترابطة لتتدفق أسهم المتطلبات القبلية بوضوح من المركز إلى الخارج.',
        focusDomain: 'GEO',
        focusSkillId: '3AM-009',
        camera: { x: 110, y: -120, scale: 1.25 },
      },
      {
        id: 'chain',
        title: `أطول سلسلة متطلبات متصلة (${longestChain.length} مهارات)`,
        subtitle: `تمتد من ${longestChain[0]?.g ?? '1AP'} حتى ${
          longestChain[longestChain.length - 1]?.g ?? '3AS'
        }: أي فجوة مبكرة تنعكس تلقائياً على الحلقات التالية.`,
        focusIds: chainIds,
        focusSkillId: longestChain[Math.floor(longestChain.length / 2)]?.id ?? '4AM-007',
        camera: { x: 0, y: 0, scale: 1.08 },
      },
      {
        id: 'mastery',
        title: 'التشخيص الفوري للفجوات الجذرية للتلميذ',
        subtitle: `يُبرز التراكب ${masteryAnalysis.rootGaps.size} فجوة جذرية (قرمزية) و${masteryAnalysis.readyNext.size} مهارة جاهزة للتعلّم الآن.`,
        focusIds: rootGapIds.length > 0 ? rootGapIds : undefined,
        focusSkillId: rootGapIds[0] ?? '4AM-007',
        enableMastery: true,
        camera: { x: 0, y: 0, scale: 1.12 },
      },
    ];
  }, [longestChain, masteryAnalysis.rootGaps, masteryAnalysis.readyNext]);

  const currentChapter = tourChapters[tourStep] ?? tourChapters[0];

  useEffect(() => {
    if (mode !== 'tour') {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }
    setCamera(currentChapter.camera);
    if (currentChapter.focusSkillId) {
      setSelectedId(currentChapter.focusSkillId);
    }
    if (voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(`${currentChapter.title}. ${currentChapter.subtitle}`);
      u.lang = 'ar-DZ';
      u.rate = 0.98;
      window.speechSynthesis.speak(u);
    }
  }, [mode, tourStep, currentChapter, voiceEnabled]);

  useEffect(() => {
    if (mode !== 'tour' || !tourPlaying) return;
    const timer = window.setInterval(() => {
      setTourStep((s) => (s + 1) % tourChapters.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [mode, tourPlaying, tourChapters.length]);

  // Visible & highlighted nodes
  const visibleNodeIds = useMemo(() => {
    const out = new Set<string>();
    for (const n of SKILL_NODES) {
      if (gradeFilter !== 'ALL' && n.g !== gradeFilter) continue;
      if (domainFilter !== 'ALL' && n.d !== domainFilter) continue;
      if (streamFilter !== 'ALL' && n.g === '3AS' && n.st && n.st !== streamFilter) continue;
      out.add(n.id);
    }
    return out;
  }, [gradeFilter, domainFilter, streamFilter]);

  const highlightedNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (remediationGapIds.length > 0) {
      for (const gid of remediationGapIds) {
        set.add(gid);
        for (const anc of getSkillAncestors(gid)) set.add(anc);
      }
      return set;
    }
    if (mode === 'tour') {
      if (currentChapter.focusIds) {
        currentChapter.focusIds.forEach((id) => set.add(id));
      } else if (currentChapter.focusGrade) {
        SKILL_NODES.filter((n) => n.g === currentChapter.focusGrade).forEach((n) => set.add(n.id));
      } else if (currentChapter.focusDomain) {
        SKILL_NODES.filter((n) => n.d === currentChapter.focusDomain).forEach((n) => set.add(n.id));
      }
    }
    return set;
  }, [mode, currentChapter, remediationGapIds]);

  const activeFocusId = hoveredId ?? selectedId;
  const ancestorIds = useMemo(
    () => (activeFocusId ? getSkillAncestors(activeFocusId) : new Set<string>()),
    [activeFocusId]
  );
  const descendantIds = useMemo(
    () => (activeFocusId ? getSkillDescendants(activeFocusId) : new Set<string>()),
    [activeFocusId]
  );

  // Ordered topological prerequisite sequence for Learning Pathway mode (1AP roots -> selected skill)
  const pathwayOrder = useMemo(() => {
    const target = selectedId ?? (atlasViewMode === 'pathway' ? '4AM-007' : null);
    const map = new Map<string, number>();
    if (!target || atlasViewMode !== 'pathway') return map;
    const anc = getSkillAncestors(target);
    const allIds = [...anc, target];
    allIds.sort((a, b) => {
      const na = NODE_BY_ID.get(a);
      const nb = NODE_BY_ID.get(b);
      const gradeList: readonly string[] = GRADE_ORDER;
      const ga = na ? gradeList.indexOf(na.g) : 0;
      const gb = nb ? gradeList.indexOf(nb.g) : 0;
      if (ga !== gb) return ga - gb;
      return a.localeCompare(b);
    });
    allIds.forEach((id, idx) => map.set(id, idx + 1));
    return map;
  }, [selectedId, atlasViewMode]);

  // Search results (fixed: search by node.name & node.desc, not node.t!)
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SKILL_NODES.slice(0, 8);
    return SKILL_NODES.filter(
      (n) =>
        n.id.toLowerCase().includes(q) ||
        n.name.toLowerCase().includes(q) ||
        n.desc.toLowerCase().includes(q) ||
        n.g.toLowerCase().includes(q) ||
        DOMAIN_META[n.d].labelAr.toLowerCase().includes(q)
    ).slice(0, 12);
  }, [searchQuery]);

  const flyToSkill = (skillId: string) => {
    const p = layout.byId.get(skillId);
    setSelectedId(skillId);
    setSearchOpen(false);
    setActiveTraceExId(null);
    setHalmosExploring(false);
    if (p) {
      setCamera({
        x: -p.x * 0.55,
        y: -p.y * 0.55,
        scale: 1.45,
      });
    }
  };

  const triggerExerciseTrace = (exerciseId: string) => {
    const trace = buildExerciseTraceOverlay(exerciseId);
    if (!trace) return;
    setActiveTraceExId(exerciseId);
    setSelectedId(null);
    setHalmosExploring(false);
    const coords = [...trace.litSkillIds]
      .map((id) => layout.byId.get(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
    if (coords.length > 0) {
      const cx = coords.reduce((a, p) => a + p.x, 0) / coords.length;
      const cy = coords.reduce((a, p) => a + p.y, 0) / coords.length;
      setCamera({ x: -cx * 0.55, y: -cy * 0.55, scale: 1.5 });
    }
  };

  // JSON Import handler (single student OR class)
  const applyImportedJson = (rawText: string) => {
    try {
      const parsed = JSON.parse(rawText);
      if (Array.isArray(parsed.students) && parsed.students.length > 0) {
        const g = typeof parsed.grade === 'string' ? parsed.grade : teacherGrade;
        const students: ClassStudentRecord[] = parsed.students.map(
          (st: { name?: string; mastery?: Record<string, number> }, idx: number) => ({
            id: `IMP-${idx + 1}`,
            name: st.name || `تلميذ ${idx + 1}`,
            mastery: st.mastery || {},
          })
        );
        setImportedClass({
          classLabel: parsed.classLabel || `قسم مستورد (${g})`,
          grade: g,
          students,
        });
        setTeacherGrade(g);
        setImportError(null);
        setImportOpen(false);
        onChangeMode('teacher');
        return;
      }

      const masteryObj = parsed.mastery && typeof parsed.mastery === 'object' ? parsed.mastery : parsed;
      const cleaned: Record<string, number> = {};
      for (const [k, v] of Object.entries(masteryObj)) {
        if (NODE_BY_ID.has(k) && typeof v === 'number' && Number.isFinite(v)) {
          cleaned[k] = Math.max(0, Math.min(1, v));
        }
      }
      if (Object.keys(cleaned).length === 0) {
        setImportError('لم يُعثر على رموز مهارات صالحة في الملف.');
        return;
      }
      onUpdateMastery(typeof parsed.student === 'string' ? parsed.student : 'تلميذ مستورد', cleaned);
      setShowMasteryOverlay(true);
      setImportError(null);
      setImportOpen(false);
    } catch {
      setImportError('صيغة الملف غير صالحة — تحقق من الأقواس وعلامات التنصيص.');
    }
  };

  const selectedNode = selectedId ? NODE_BY_ID.get(selectedId) ?? null : null;
  const selectedPrereqs = selectedNode
    ? (PREREQS_MAP.get(selectedNode.id) ?? []).map((e) => NODE_BY_ID.get(e.s)).filter(Boolean)
    : [];
  const selectedUnlocks = selectedNode
    ? (UNLOCKS_MAP.get(selectedNode.id) ?? []).map((e) => NODE_BY_ID.get(e.t)).filter(Boolean)
    : [];
  const selectedSteps = selectedNode ? getNodeSteps(selectedNode) : [];
  const selectedActivities = selectedNode ? getNodeActivities(selectedNode) : [];
  const effectiveShowMastery =
    showMasteryOverlay || (mode === 'tour' && Boolean(currentChapter.enableMastery));

  // =====================================================================
  // MODE 1 & 4: FULL-BLEED IMMERSIVE RADIAL ATLAS (EXPLORE & GUIDED TOUR)
  // =====================================================================
  if (mode === 'explore' || mode === 'tour') {
    const activeFilterCount =
      (gradeFilter !== 'ALL' ? 1 : 0) +
      (domainFilter !== 'ALL' ? 1 : 0) +
      (streamFilter !== 'ALL' ? 1 : 0);

    return (
      <div className="relative h-[calc(100vh-3.25rem)] w-full overflow-hidden bg-[#FAF9F6] text-[#14201A] lg:h-screen">
        {/* The Full-Bleed Radial Curriculum Atlas */}
        <RadialAtlasCanvas
          layout={layout}
          camera={camera}
          onChangeCamera={setCamera}
          viewMode={atlasViewMode}
          selectedId={selectedId}
          hoveredId={hoveredId}
          onSelectNode={(id) => {
            setSelectedId(id);
            if (atlasViewMode === 'overview') setAtlasViewMode('explore');
            setSearchOpen(false);
            setFilterOpen(false);
          }}
          onClearSelection={() => {
            setSelectedId(null);
            if (atlasViewMode !== 'overview') setAtlasViewMode('overview');
          }}
          onHoverNode={setHoveredId}
          visibleNodeIds={visibleNodeIds}
          highlightedNodeIds={highlightedNodeIds}
          ancestorIds={ancestorIds}
          descendantIds={descendantIds}
          pathwayOrder={pathwayOrder}
          showMasteryOverlay={effectiveShowMastery}
          effectiveMastery={effectiveMasteryMap}
          rootGapIds={masteryAnalysis.rootGaps}
          readyNextIds={masteryAnalysis.readyNext}
          classScoreBySkill={classScoreMap}
          showLabels={showLabels}
          stampedSkillIds={stampedSkillIds}
          halmosExploring={halmosExploring}
          halmosSpeedMode={halmosSpeedMode}
          halmosCamFollow={halmosCamFollow}
          halmosResetNonce={halmosResetNonce}
          halmosStampTrigger={halmosStampTrigger}
          onHalmosStatusChange={setHalmosStatus}
          decortiqueurCoveredIds={bridgeIndex.coveredSkillIds}
          decortiqueurEvidenceBySkill={decortiqueurEvidenceBySkill}
          exerciseTrace={activeExerciseTrace}
          onMascotClick={(curSkillId) => {
            if (mode === 'tour') {
              setTourStep((s) => (s + 1) % tourChapters.length);
            } else {
              setHalmosDockOpen(true);
              if (halmosExploring && curSkillId) {
                setHalmosExploring(false);
                setSelectedId(curSkillId);
                setAtlasViewMode('explore');
              }
            }
          }}
        />

        {/* Top-Right Progressive Visualization Mode Switcher + Diagnostic Drawer & Halmos Explorer Triggers */}
        {!diagnosticDrawerOpen && (
          <div className="pointer-events-auto absolute top-2.5 right-2.5 left-2.5 z-20 flex flex-col items-end gap-2 sm:top-4 sm:right-4 sm:left-auto">
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <div
                role="tablist"
                aria-label="نمط عرض الخريطة"
                className="inline-flex items-center gap-0.5 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] p-0.5 text-[11px]"
              >
                {(
                  [
                    ['overview', 'نظرة عامة'],
                    ['explore', 'استكشاف'],
                    ['pathway', 'مسار التعلّم'],
                  ] as Array<[AtlasViewMode, string]>
                ).map(([mKey, mLabel]) => {
                  const active = atlasViewMode === mKey;
                  return (
                    <button
                      key={mKey}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setAtlasViewMode(mKey);
                        setActiveTraceExId(null);
                        if (mKey === 'pathway' && !selectedId) {
                          setSelectedId('4AM-007');
                        } else if (mKey === 'overview') {
                          setSelectedId(null);
                        }
                      }}
                      className={`rounded-[3px] px-2.5 py-1 font-semibold whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-[#1F6F80] text-white'
                          : 'text-[#5C655F] hover:text-[#14201A]'
                      }`}
                    >
                      {mLabel}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setDiagnosticDrawerOpen(true)}
                className="inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 text-[11px] font-bold text-[#14201A] transition-colors hover:border-[#1F6F80] hover:text-[#1F6F80]"
              >
                <span>التشخيص والعلاج</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setHalmosExploring((v) => {
                    const next = !v;
                    if (next) {
                      setSelectedId(null);
                      setActiveTraceExId(null);
                      setHalmosDockOpen(true);
                    }
                    return next;
                  })
                }
                className={`inline-flex h-7 items-center gap-1 rounded-[4px] border px-2.5 text-[11px] font-bold transition-colors ${
                  halmosExploring
                    ? 'border-[#C8372D] bg-[#C8372D] text-white'
                    : 'border-[#DDD9D0] bg-[#FFFFFF] text-[#5C655F] hover:border-[#C8372D] hover:text-[#14201A]'
                }`}
                title="تفعيل الاستكشاف التلقائي لهالموس على روابط الخريطة (E)"
              >
                <span>{halmosExploring ? '■ إيقاف هالموس' : '▶ تجوّل هالموس'}</span>
              </button>
            </div>

            {/* Quiet Status Strip ONLY when a filter / mastery / class heatmap / remediation is active */}
            {(effectiveShowMastery ||
              showClassHeatmapOnMap ||
              activeFilterCount > 0 ||
              remediationGapIds.length > 0 ||
              stampedSkillIds.size > 0) && (
              <div className="flex flex-wrap items-center gap-2 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-3 py-1.5 text-xs">
                {remediationGapIds.length > 0 && (
                  <span className="font-bold text-[#C8372D]">
                    مسار العلاج النشط ({remediationGapIds.length} فجوات)
                  </span>
                )}
                {showClassHeatmapOnMap && (
                  <span className="font-bold text-[#1F6F80]">
                    خريطة القسم ({activeClassData.classLabel})
                  </span>
                )}
                {effectiveShowMastery && !showClassHeatmapOnMap && (
                  <span className="font-bold text-[#228055]">
                    تشخيص {studentName} · {masteryAnalysis.rootGaps.size} فجوات جذرية
                  </span>
                )}
                {stampedSkillIds.size > 0 && (
                  <span className="font-mono-math text-[11px] font-bold text-[#228055]">
                    ∎ {stampedSkillIds.size}/{SKILL_NODES.length}
                  </span>
                )}
                {activeFilterCount > 0 && (
                  <span className="text-[#5C655F]">
                    {visibleNodeIds.size} / {SKILL_NODES.length} مهارة
                  </span>
                )}
                {(effectiveShowMastery ||
                  showClassHeatmapOnMap ||
                  activeFilterCount > 0 ||
                  remediationGapIds.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setGradeFilter('ALL');
                      setDomainFilter('ALL');
                      setStreamFilter('ALL');
                      setShowMasteryOverlay(false);
                      setShowClassHeatmapOnMap(false);
                      setRemediationGapIds([]);
                    }}
                    className="text-[11px] font-semibold text-[#C8372D] hover:underline"
                  >
                    مسح
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Docked Right-Side Diagnostic & Remediation Drawer */}
        <DiagnosticRemediationDrawer
          open={diagnosticDrawerOpen}
          onClose={() => setDiagnosticDrawerOpen(false)}
          onJumpToSkill={(sid) => flyToSkill(sid)}
          onApplyExamMastery={(label, delta) => {
            onUpdateMastery(label, { ...studentMastery, ...delta });
            setShowMasteryOverlay(true);
          }}
          remediationActive={remediationGapIds.length > 0}
          onToggleRemediationPath={(gaps) => {
            setRemediationGapIds(gaps);
            if (gaps.length > 0) {
              setShowMasteryOverlay(true);
              setActiveTraceExId(null);
            }
          }}
        />

        {/* Quiet Bottom-Right Graph Relationship Semantics Key */}
        {(selectedId || atlasViewMode === 'pathway') && (
          <div className="pointer-events-none absolute right-4 bottom-4 z-20 hidden items-center gap-3 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-3 py-1.5 text-[11px] text-[#5C655F] sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-[2px] w-4 bg-[#1F6F80]" />
              <span>متطلب قبلي</span>
            </span>
            {atlasViewMode !== 'pathway' && (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-0 w-4 border-t-2 border-dashed border-[#228055]" />
                <span>مهارة تابعة</span>
              </span>
            )}
            {atlasViewMode === 'pathway' && pathwayOrder.size > 0 && (
              <span className="font-mono-math font-bold text-[#1F6F80]">
                {pathwayOrder.size} محطات متسلسلة
              </span>
            )}
          </div>
        )}

        {/* Floating Command Search Palette (Top-Center, on demand) */}
        {searchOpen && (
          <div className="absolute top-4 left-1/2 z-30 w-[min(92vw,440px)] -translate-x-1/2 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF]">
            <div className="flex items-center gap-2 border-b border-[#DDD9D0] px-3.5 py-2.5">
              <Search className="h-4 w-4 text-[#5C655F]" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`ابحث في ${SKILL_NODES.length} مهارة (الرمز، العنوان، المستوى، الميدان)…`}
                className="w-full bg-transparent text-xs text-[#14201A] placeholder:text-[#5C655F] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="rounded p-1 text-[#5C655F] hover:text-[#14201A]"
                aria-label="إغلاق البحث"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="max-h-72 divide-y divide-[#DDD9D0] overflow-y-auto">
              {searchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => flyToSkill(item.id)}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-right text-xs transition-colors hover:bg-[#EBE5DC]/60"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-[#14201A]">
                      {item.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#5C655F]">
                      {GRADE_LABELS_AR[item.g] ?? item.g} · {DOMAIN_META[item.d].labelAr}
                    </div>
                  </div>
                  <bdi dir="ltr" className="font-mono-math shrink-0 text-[11px] font-bold text-[#1F6F80]">
                    {item.id}
                  </bdi>
                </button>
              ))}
              {searchResults.length === 0 && (
                <div className="py-6 text-center text-xs text-[#5C655F]">
                  لا توجد مهارات مطابقة لـ «{searchQuery}».
                </div>
              )}
            </div>
          </div>
        )}

        {/* Floating Filter & Layers Popover (Top-Right, on demand) */}
        {filterOpen && (
          <div className="absolute top-14 right-2.5 z-30 w-[min(92vw,320px)] rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] p-4 sm:right-4 sm:w-80">
            <div className="flex items-center justify-between border-b border-[#DDD9D0] pb-2.5">
              <span className="text-xs font-bold text-[#14201A]">
                تصفية الخريطة والطبقات
              </span>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="text-[#5C655F] hover:text-[#14201A]"
                aria-label="إغلاق التصفية"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-3 space-y-3 text-xs">
              <label className="block">
                <span className="font-semibold text-[#5C655F]">المستوى الدراسي</span>
                <select
                  value={gradeFilter}
                  onChange={(e) => setGradeFilter(e.target.value)}
                  className="mt-1 h-8 w-full rounded-[4px] border border-[#DDD9D0] bg-[#FAF9F6] px-2 text-xs text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                >
                  <option value="ALL">جميع المستويات (1AP → 3AS)</option>
                  {GRADE_ORDER.map((g) => (
                    <option key={g} value={g}>
                      {g} — {GRADE_LABELS_AR[g]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-[#5C655F]">الميدان الرياضي</span>
                <select
                  value={domainFilter}
                  onChange={(e) => setDomainFilter(e.target.value as DomainCode | 'ALL')}
                  className="mt-1 h-8 w-full rounded-[4px] border border-[#DDD9D0] bg-[#FAF9F6] px-2 text-xs text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                >
                  <option value="ALL">الميادين الأربعة</option>
                  {(['NUM', 'GEO', 'MEA', 'DAT'] as DomainCode[]).map((d) => (
                    <option key={d} value={d}>
                      {DOMAIN_META[d].labelAr}
                    </option>
                  ))}
                </select>
              </label>

              {gradeFilter === '3AS' && (
                <label className="block">
                  <span className="font-semibold text-[#5C655F]">شعبة البكالوريا</span>
                  <select
                    value={streamFilter}
                    onChange={(e) => setStreamFilter(e.target.value as StreamCode)}
                    className="mt-1 h-8 w-full rounded-[4px] border border-[#DDD9D0] bg-[#FAF9F6] px-2 text-xs text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                  >
                    {Object.values(STREAM_META).map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.labelAr}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="space-y-2 border-t border-[#DDD9D0] pt-2.5">
                <label className="flex cursor-pointer items-center justify-between">
                  <span className="font-semibold text-[#14201A]">
                    تراكب تشخيص التلميذ ({studentName})
                  </span>
                  <input
                    type="checkbox"
                    checked={showMasteryOverlay}
                    onChange={(e) => setShowMasteryOverlay(e.target.checked)}
                    className="accent-[#1F6F80]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between">
                  <span className="font-semibold text-[#14201A]">
                    إظهار عناوين المهارات على الكرات
                  </span>
                  <input
                    type="checkbox"
                    checked={showLabels}
                    onChange={(e) => setShowLabels(e.target.checked)}
                    className="accent-[#1F6F80]"
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Floating Left-Edge Slide-Over Skill Inspector (ONLY shown when a skill orb is clicked!) */}
        {selectedNode && (() => {
          const linkedExamItems = getExamItemsForSkill(selectedNode.id);
          const linkedDecExercises = bridgeIndex.bySkillId.get(selectedNode.id) ?? [];
          const stepEvAll = readStepEvidence();
          const gradeAccent = LEVEL_ACCENT_META[selectedNode.g];

          return (
            <aside className="absolute inset-x-2 top-2 bottom-2 z-30 flex flex-col overflow-hidden rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] sm:inset-x-auto sm:top-3 sm:bottom-3 sm:left-3 sm:w-[420px]">
              <div className="flex items-start justify-between gap-2 border-b border-[#DDD9D0] px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#5C655F]">
                    <bdi dir="ltr" className="font-mono-math font-bold text-[#1F6F80]">
                      {selectedNode.id}
                    </bdi>
                    <span>·</span>
                    <span
                      className="rounded-[2px] px-1.5 py-0.5 text-[10.5px] font-bold"
                      style={
                        gradeAccent
                          ? { backgroundColor: gradeAccent.bg, color: gradeAccent.text }
                          : { backgroundColor: '#EBE5DC', color: '#14201A' }
                      }
                    >
                      {GRADE_LABELS_AR[selectedNode.g] ?? selectedNode.g}
                    </span>
                  </div>
                  <h2 className="mt-1 text-sm font-bold leading-snug text-[#14201A]">
                    <MathText text={selectedNode.name} />
                  </h2>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[#5C655F]">
                    <MathText text={selectedNode.desc} />
                  </p>
                  <div className="mt-1 text-[10.5px] text-[#5C655F]">
                    {DOMAIN_META[selectedNode.d].labelAr}
                    {selectedNode.st
                      ? ` · ${STREAM_META[selectedNode.st]?.labelAr ?? selectedNode.st}`
                      : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="rounded p-1 text-[#5C655F] hover:bg-[#EBE5DC] hover:text-[#14201A]"
                  aria-label="إغلاق لوحة المهارة"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5 text-xs">
                {/* 1. Animated Cahier Halmos Lesson Player (314/314 skills) */}
                <HalmosLessonPlayer
                  skillId={selectedNode.id}
                  skillName={selectedNode.name}
                  isStamped={stampedSkillIds.has(selectedNode.id)}
                  onToggleStamp={toggleHalmosStamp}
                />

                {/* 2. Personalized Learning Path Summary Card (from path_viz.js) */}
                <PathSidebarSummaryCard
                  targetSkillId={selectedNode.id}
                  studentMastery={studentMastery}
                  onOpenLearningPath={onOpenLearningPath}
                />

                {/* 3. Parametric BKT Diagnostic Quiz (all 17 4AM BEM skills) */}
                <BktQuizCard
                  skillId={selectedNode.id}
                  initialMastery={studentMastery[selectedNode.id]}
                  onMasteryUpdate={(sid, nextPL) => {
                    onUpdateMastery(studentName, {
                      ...studentMastery,
                      [sid]: nextPL,
                    });
                    setShowMasteryOverlay(true);
                  }}
                  onOpenLearningPath={onOpenLearningPath}
                />

                {/* 4. Interactive Teaching Plan Diagram & 4-Rung Scaffolding Hint Ladder */}
                <TeachingPlanDiagram skill={selectedNode} />

                {/* 5. Linked Exam Items & 4AM Decortiqueur Bridge Card */}
                {linkedExamItems.length > 0 && (
                  <div className="border-r-[3px] border-r-[#1F6F80] border border-[#DDD9D0] bg-[#FAF9F6] p-2.5">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-bold text-[#14201A]">
                        مرتبط بالامتحان التشخيصي ({linkedExamItems.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setDiagnosticDrawerOpen(true)}
                        className="text-[10.5px] font-bold text-[#1F6F80] underline hover:text-[#175866]"
                      >
                        فتح الدرج ↗
                      </button>
                    </div>
                    <div className="space-y-1.5 text-[11px]">
                      {linkedExamItems.slice(0, 3).map(({ exam, item }, idx) => (
                        <div key={idx} className="leading-relaxed text-[#5C655F]">
                          <strong className="text-[#14201A]">
                            <bdi dir="ltr">{item.code}</bdi> (<bdi dir="ltr">{exam.grade}</bdi>):
                          </strong>{' '}
                          <MathText text={item.label} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {linkedDecExercises.length > 0 && (
                  <div className="border-r-[3px] border-r-[#1F6F80] border border-[#DDD9D0] bg-[#FAF9F6] p-2.5">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="font-bold text-[#14201A]">
                        تمارين مفكّكة ({linkedDecExercises.length})
                      </span>
                      {onOpenExerciseInDecortiqueur && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenExerciseInDecortiqueur(linkedDecExercises[0].exercise.id)
                          }
                          className="text-[10.5px] font-bold text-[#1F6F80] underline hover:text-[#175866]"
                        >
                          فتح التفكيك ↗
                        </button>
                      )}
                    </div>
                    <div className="divide-y divide-[#DDD9D0]">
                      {linkedDecExercises.slice(0, 5).map((entry) => {
                        const exEv = stepEvAll[entry.exercise.id]?.st ?? {};
                        const matchingSteps = entry.steps
                          .filter((s) => s.skillId === selectedNode.id)
                          .slice(0, 3);
                        return (
                          <div key={entry.exercise.id} className="py-1.5 first:pt-0.5 last:pb-0">
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenExerciseInDecortiqueur?.(entry.exercise.id)
                                }
                                className="min-w-0 truncate text-right text-[11.5px] font-bold text-[#14201A] hover:text-[#1F6F80]"
                              >
                                <bdi dir="ltr" className="font-mono-math ml-1 text-[#C8372D]">
                                  {entry.exercise.gradeTrack || entry.exercise.id}
                                </bdi>
                                {entry.exercise.title}
                              </button>
                              <button
                                type="button"
                                onClick={() => triggerExerciseTrace(entry.exercise.id)}
                                className="shrink-0 rounded-[3px] border border-[#1F6F80] bg-[#FFFFFF] px-1.5 py-0.5 text-[10px] font-bold text-[#1F6F80] transition-colors hover:bg-[#1F6F80] hover:text-white"
                              >
                                تتبّع على الخريطة
                              </button>
                            </div>
                            <div className="mt-1 space-y-0.5 pr-1">
                              {matchingSteps.map((ms) => {
                                const sv = exEv[ms.step.id];
                                const dotCol =
                                  sv === 'mastered'
                                    ? '#228055'
                                    : sv === 'assisted'
                                      ? '#1F6F80'
                                      : sv === 'failed'
                                        ? '#C8372D'
                                        : null;
                                return (
                                  <button
                                    key={ms.step.id}
                                    type="button"
                                    onClick={() =>
                                      onOpenExerciseInDecortiqueur?.(
                                        entry.exercise.id,
                                        ms.step.id
                                      )
                                    }
                                    className="flex w-full items-center gap-1.5 text-right text-[11px] text-[#5C655F] hover:text-[#14201A]"
                                  >
                                    {dotCol && (
                                      <span
                                        style={{ backgroundColor: dotCol }}
                                        className="inline-block h-2 w-2 shrink-0 rounded-full"
                                      />
                                    )}
                                    <bdi dir="ltr" className="font-mono-math font-bold text-[#1F6F80]">
                                      {ms.step.num}
                                    </bdi>
                                    <span className="truncate">{ms.step.title}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 6. Real 3-Act Mathematical Visual Explainer */}
                <SkillVisualDiagram skill={selectedNode} />

                {/* 7. Live Student Mastery Slider */}
                <div className="border-t border-[#DDD9D0] pt-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#14201A]">
                      إتقان {studentName}
                    </span>
                    <span className="font-mono-math font-bold text-[#1F6F80]">
                      {Math.round((studentMastery[selectedNode.id] ?? 0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round((studentMastery[selectedNode.id] ?? 0) * 100)}
                    onChange={(e) => {
                      const nextVal = Number(e.target.value) / 100;
                      onUpdateMastery(studentName, {
                        ...studentMastery,
                        [selectedNode.id]: nextVal,
                      });
                      setShowMasteryOverlay(true);
                    }}
                    className="mt-1.5 w-full accent-[#1F6F80]"
                  />
                </div>

                {/* 8. Prerequisites & Unlocks (fixed: pr.name & ul.name!) */}
                <div className="grid gap-3 border-t border-[#DDD9D0] pt-3">
                  <div>
                    <div className="font-bold text-[#1F6F80]">
                      المتطلبات القبلية المباشرة ({selectedPrereqs.length})
                    </div>
                    {selectedPrereqs.length > 0 ? (
                      <div className="mt-1.5 space-y-1">
                        {selectedPrereqs.map((pr) =>
                          pr ? (
                            <button
                              key={pr.id}
                              type="button"
                              onClick={() => flyToSkill(pr.id)}
                              className="flex w-full items-center justify-between rounded-[3px] px-2 py-1 text-right hover:bg-[#EBE5DC]/60"
                            >
                              <span className="truncate font-medium text-[#14201A]">
                                {pr.name}
                              </span>
                              <bdi dir="ltr" className="font-mono-math mr-2 shrink-0 text-[10.5px] text-[#5C655F]">
                                {pr.id}
                              </bdi>
                            </button>
                          ) : null
                        )}
                      </div>
                    ) : (
                      <p className="mt-1 text-[#5C655F]">
                        مهارة تأسيسية أولية بلا متطلب سابق.
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="font-bold text-[#228055]">
                      المهارات التي تفتحها ({selectedUnlocks.length})
                    </div>
                    {selectedUnlocks.length > 0 ? (
                      <div className="mt-1.5 space-y-1">
                        {selectedUnlocks.map((ul) =>
                          ul ? (
                            <button
                              key={ul.id}
                              type="button"
                              onClick={() => flyToSkill(ul.id)}
                              className="flex w-full items-center justify-between rounded-[3px] px-2 py-1 text-right hover:bg-[#EBE5DC]/60"
                            >
                              <span className="truncate font-medium text-[#14201A]">
                                {ul.name}
                              </span>
                              <bdi dir="ltr" className="font-mono-math mr-2 shrink-0 text-[10.5px] text-[#5C655F]">
                                {ul.id}
                              </bdi>
                            </button>
                          ) : null
                        )}
                      </div>
                    ) : (
                      <p className="mt-1 text-[#5C655F]">
                        مهارة ختامية على مستوى البكالوريا.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </aside>
          );
        })()}

        {/* Floating Exercise-Trace Mode Banner (Bottom-Center, when tracing an exercise from Decortiqueur) */}
        {activeExerciseTrace && (
          <div
            role="region"
            aria-label="تتبّع مسار التمرين على الخريطة"
            className="absolute bottom-4 left-1/2 z-30 flex w-[min(94vw,760px)] -translate-x-1/2 flex-wrap items-center gap-2 rounded-[4px] border border-[#DDD9D0] border-r-4 border-r-[#C8372D] bg-[#FFFFFF] px-3.5 py-2.5 text-xs text-[#14201A]"
          >
            <span className="font-bold">
              تتبّع التمرين{' '}
              <bdi dir="ltr" className="font-mono-math text-[#C8372D]">
                {activeExerciseTrace.exerciseId}
              </bdi>
              : {activeExerciseTrace.exerciseTitle}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {activeExerciseTrace.steps.map((st) => {
                const pillCls =
                  st.status === 'failed'
                    ? 'border-[#C8372D] bg-[#C8372D] text-white'
                    : st.status === 'mastered'
                      ? 'border-[#228055] bg-[#228055] text-white'
                      : st.status === 'assisted'
                        ? 'border-dashed border-[#1F6F80] bg-[#EBE5DC] text-[#14201A]'
                        : 'border-[#DDD9D0] bg-[#FAF9F6] text-[#14201A]';
                return (
                  <button
                    key={st.stepId}
                    type="button"
                    onClick={() =>
                      onOpenExerciseInDecortiqueur?.(
                        activeExerciseTrace.exerciseId,
                        st.stepId
                      )
                    }
                    className={`font-mono-math rounded-[3px] border px-1.5 py-0.5 text-[11px] font-bold transition-colors hover:border-[#1F6F80] ${pillCls}`}
                    title={st.title}
                  >
                    <bdi dir="ltr">
                      {st.num} · {st.skillId}
                    </bdi>
                  </button>
                );
              })}
            </div>
            <div className="mr-auto flex items-center gap-1.5">
              {onOpenExerciseInDecortiqueur && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenExerciseInDecortiqueur(activeExerciseTrace.exerciseId)
                  }
                  className="rounded-[3px] border border-[#DDD9D0] bg-[#EBE5DC] px-2.5 py-1 text-[11px] font-bold text-[#14201A] transition-colors hover:border-[#1F6F80] hover:bg-[#1F6F80] hover:text-white"
                >
                  فتح في التفكيك ↗
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveTraceExId(null);
                }}
                className="rounded-[3px] border border-[#DDD9D0] bg-[#FFFFFF] px-2 py-1 text-[11px] font-bold text-[#C8372D] transition-colors hover:border-[#C8372D] hover:bg-[#C8372D] hover:text-white"
              >
                إلغاء ✕
              </button>
            </div>
          </div>
        )}

        {/* Guided Presentation Tour Floating HUD (Bottom-Center) OR Halmos Quick-Launcher Medallion */}
        {mode === 'tour' ? (
          <div className="absolute bottom-4 left-1/2 z-30 flex w-[min(94vw,600px)] -translate-x-1/2 items-center gap-3 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-4 py-3">
            <HalmosMascotSvg size={38} withLabel={false} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#1F6F80]">
                <span className="font-bold">جولة هالموس الإرشادية</span>
                <span className="font-mono-math">
                  {tourStep + 1} / {tourChapters.length}
                </span>
              </div>
              <div className="truncate text-xs font-bold text-[#14201A]">
                {currentChapter.title}
              </div>
              <div className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[#5C655F]">
                {currentChapter.subtitle}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setTourStep((s) => (s - 1 + tourChapters.length) % tourChapters.length)
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#DDD9D0] text-[#14201A] hover:border-[#1F6F80]"
                aria-label="الفصل السابق"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setTourPlaying((p) => !p)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] bg-[#1F6F80] text-white hover:bg-[#175866]"
                aria-label={tourPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
              >
                {tourPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setTourStep((s) => (s + 1) % tourChapters.length)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#DDD9D0] text-[#14201A] hover:border-[#1F6F80]"
                aria-label="الفصل التالي"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setVoiceEnabled((v) => !v)}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-[3px] border ${
                  voiceEnabled
                    ? 'border-[#1F6F80] bg-[#EBE5DC] text-[#1F6F80]'
                    : 'border-[#DDD9D0] text-[#5C655F]'
                }`}
                title={voiceEnabled ? 'كتم التعليق الصوتي' : 'تفعيل التعليق الصوتي العربي'}
              >
                {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('explore')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] text-[#5C655F] hover:text-[#14201A]"
                aria-label="إنهاء الجولة"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : !activeExerciseTrace ? (
          <HalmosExplorationDock
            open={halmosDockOpen}
            onToggleOpen={setHalmosDockOpen}
            exploring={halmosExploring}
            onToggleExplore={() =>
              setHalmosExploring((v) => {
                const next = !v;
                if (next) {
                  setSelectedId(null);
                  setActiveTraceExId(null);
                  setHalmosDockOpen(true);
                }
                return next;
              })
            }
            speedMode={halmosSpeedMode}
            onCycleSpeed={() =>
              setHalmosSpeedMode((m) => (m === 'calm' ? 'normal' : m === 'normal' ? 'fast' : 'calm'))
            }
            camFollow={halmosCamFollow}
            onToggleCamFollow={() => setHalmosCamFollow((v) => !v)}
            onResetExplore={() => setHalmosResetNonce((n) => n + 1)}
            onInspectCurrentSkill={(sid) => {
              setHalmosExploring(false);
              setSelectedId(sid);
              setAtlasViewMode('explore');
            }}
            status={halmosStatus}
            stampsCount={stampedSkillIds.size}
            totalSkills={SKILL_NODES.length}
          />
        ) : null}

        {/* Subtle Bottom-Left Zoom Controls (hidden when inspector covers left edge) */}
        {!selectedNode && (
          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] p-1">
            <button
              type="button"
              onClick={() =>
                setCamera((c) => ({ ...c, scale: Math.min(3.2, +(c.scale * 1.18).toFixed(2)) }))
              }
              className="inline-flex h-7 w-7 items-center justify-center rounded-[3px] text-[#14201A] hover:bg-[#EBE5DC]"
              title="تكبير"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono-math min-w-[38px] text-center text-[10.5px] font-semibold text-[#5C655F]">
              {Math.round(camera.scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                setCamera((c) => ({ ...c, scale: Math.max(0.45, +(c.scale * 0.85).toFixed(2)) }))
              }
              className="inline-flex h-7 w-7 items-center justify-center rounded-[3px] text-[#14201A] hover:bg-[#EBE5DC]"
              title="تصغير"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCamera({ x: 0, y: 0, scale: 1.04 })}
              className="inline-flex h-7 w-7 items-center justify-center rounded-[3px] text-[#14201A] hover:bg-[#EBE5DC]"
              title="إعادة التوسيط"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Mastery / Class Import Modal */}
        {importOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#14201A]/45 p-4"
            onClick={() => setImportOpen(false)}
          >
            <div
              className="w-full max-w-lg rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[#DDD9D0] pb-3">
                <h3 className="text-sm font-bold text-[#14201A]">
                  استيراد بيانات إتقان التلميذ أو القسم
                </h3>
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="text-[#5C655F] hover:text-[#14201A]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#DDD9D0] bg-[#FAF9F6] px-3 text-xs font-semibold text-[#14201A] hover:border-[#1F6F80]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  اختيار ملف بيانات
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const demo = buildDefaultDemoMastery();
                    onUpdateMastery(demo.student, demo.mastery);
                    setShowMasteryOverlay(true);
                    setImportOpen(false);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#DDD9D0] px-3 text-xs font-semibold text-[#5C655F] hover:border-[#1F6F80] hover:text-[#14201A]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  استعادة نموذج <bdi dir="ltr">4AM</bdi> الافتراضي
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const rd = new FileReader();
                    rd.onload = () => setImportText(String(rd.result ?? ''));
                    rd.readAsText(f);
                    e.target.value = '';
                  }}
                />
              </div>
              <textarea
                dir="ltr"
                rows={6}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder='{"student":"أمين","mastery":{"4AM-001":0.85,"4AM-007":0.3}}'
                className="font-mono-math mt-3 w-full rounded-[4px] border border-[#DDD9D0] bg-[#FAF9F6] p-3 text-xs text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
              />
              {importError && (
                <p className="mt-2 text-xs font-semibold text-[#C8372D]">
                  {importError}
                </p>
              )}
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="h-8 rounded-[4px] border border-[#DDD9D0] px-3 text-xs font-semibold text-[#5C655F] hover:text-[#14201A]"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={() => applyImportedJson(importText)}
                  className="h-8 rounded-[4px] bg-[#1F6F80] px-4 text-xs font-bold text-white transition-colors hover:bg-[#175866]"
                >
                  تطبيق على الخريطة
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =====================================================================
  // MODE 2: TEACHER CLASS ANALYTICS
  // =====================================================================
  if (mode === 'teacher') {
    return (
      <div className="mx-auto max-w-[1220px] bg-[#FAF9F6] px-4 py-6 text-[#14201A] sm:px-6">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-[#14201A] pb-4">
          <div>
            <div className="text-xs font-semibold text-[#1F6F80]">
              لوحة تحليل القسم — الأستاذ
            </div>
            <h1 className="mt-1 text-2xl font-bold text-[#14201A]">
              {classReport.classLabel} ({classReport.studentCount} تلميذاً)
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={teacherGrade}
              onChange={(e) => setTeacherGrade(e.target.value)}
              className="h-9 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
            >
              {GRADE_ORDER.map((g) => (
                <option key={g} value={g}>
                  {g} — {GRADE_LABELS_AR[g]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setGradeFilter(teacherGrade);
                setShowClassHeatmapOnMap(true);
                onChangeMode('explore');
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-[4px] bg-[#1F6F80] px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#175866]"
            >
              <Compass className="h-3.5 w-3.5" />
              اعرض القسم على الخريطة الحلقية
            </button>
          </div>
        </header>

        {/* Swiss Hairline Metric Ledger */}
        <dl className="mt-6 grid grid-cols-1 divide-y divide-[#DDD9D0] border-y border-[#DDD9D0] sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:divide-x-reverse">
          <div className="py-4 sm:pl-6">
            <dt className="text-xs text-[#5C655F]">معدل إتقان القسم</dt>
            <dd className="font-mono-math mt-1 text-2xl font-bold text-[#14201A]">
              {Math.round(classReport.classAverage * 100)}%
            </dd>
          </div>
          <div className="py-4 sm:px-6">
            <dt className="text-xs text-[#5C655F]">مهارات بحاجة لمعالجة جماعية</dt>
            <dd className="font-mono-math mt-1 text-2xl font-bold text-[#C8372D]">
              {classReport.bottlenecks.length}
            </dd>
          </div>
          <div className="py-4 sm:pr-6">
            <dt className="text-xs text-[#5C655F]">تلاميذ بحاجة لمرافقة (&lt; 60%)</dt>
            <dd className="font-mono-math mt-1 text-2xl font-bold text-[#228055]">
              {classReport.studentsAtRisk.filter((s) => s.average < 0.6).length}
            </dd>
          </div>
        </dl>

        {/* Bottleneck Skills Table */}
        <section className="mt-8">
          <h2 className="text-sm font-bold text-[#14201A]">
            المهارات الحرجة ذات أعلى أولوية معالجة في القسم
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-[#DDD9D0] text-[#5C655F]">
                  <th className="py-2 font-semibold">الرمز</th>
                  <th className="py-2 font-semibold">المهارة</th>
                  <th className="py-2 text-left font-semibold">متوسط الإتقان</th>
                  <th className="py-2 text-left font-semibold">المتعثرون</th>
                  <th className="py-2 text-left font-semibold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD9D0]">
                {[...classReport.skillStats.values()]
                  .sort((a, b) => b.priorityScore - a.priorityScore)
                  .slice(0, 12)
                  .map((row) => (
                    <tr key={row.skill.id}>
                      <td className="font-mono-math py-2.5 font-bold text-[#1F6F80]">
                        <bdi dir="ltr">{row.skill.id}</bdi>
                      </td>
                      <td className="py-2.5 font-semibold text-[#14201A]">
                        {row.skill.t}
                      </td>
                      <td className="font-mono-math py-2.5 text-left font-bold text-[#14201A]">
                        {Math.round(row.mean * 100)}%
                      </td>
                      <td className="font-mono-math py-2.5 text-left text-[#C8372D]">
                        {row.strugglingCount} / {classReport.studentCount}
                      </td>
                      <td className="py-2.5 text-left">
                        <button
                          type="button"
                          onClick={() => onOpenLearningPath(row.skill.id)}
                          className="font-semibold text-[#1F6F80] hover:text-[#175866] hover:underline"
                        >
                          خطة المعالجة ←
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  // =====================================================================
  // MODE 3: PARENT PROGRESS REPORT
  // =====================================================================
  return (
    <div className="mx-auto max-w-[1040px] bg-[#FAF9F6] px-4 py-6 text-[#14201A] sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-[#14201A] pb-4">
        <div>
          <div className="text-xs font-semibold text-[#1F6F80]">
            تقرير التقدّم البيداغوجي — الولي
          </div>
          <h1 className="mt-1 text-2xl font-bold text-[#14201A]">
            متابعة التلميذ: {parentReport.studentName}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowMasteryOverlay(true);
            onChangeMode('explore');
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#14201A] transition-colors hover:border-[#1F6F80] hover:text-[#1F6F80]"
        >
          <Activity className="h-3.5 w-3.5 text-[#1F6F80]" />
          استكشاف الخريطة التشخيصية
        </button>
      </header>

      {/* Swiss Hairline Metric Ledger */}
      <dl className="mt-6 grid grid-cols-1 divide-y divide-[#DDD9D0] border-y border-[#DDD9D0] sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:divide-x-reverse">
        <div className="py-4 sm:pl-6">
          <dt className="text-xs text-[#5C655F]">نسبة التمكّن الكلي</dt>
          <dd className="font-mono-math mt-1 text-2xl font-bold text-[#228055]">
            {parentReport.totalTracked > 0
              ? Math.round((parentReport.masteredCount / parentReport.totalTracked) * 100)
              : 0}
            %
          </dd>
        </div>
        <div className="py-4 sm:px-6">
          <dt className="text-xs text-[#5C655F]">مهارات متقنة</dt>
          <dd className="font-mono-math mt-1 text-2xl font-bold text-[#14201A]">
            {parentReport.masteredCount}
          </dd>
        </div>
        <div className="py-4 sm:pr-6">
          <dt className="text-xs text-[#5C655F]">أولويات الدعم المنزلي</dt>
          <dd className="font-mono-math mt-1 text-2xl font-bold text-[#C8372D]">
            {parentReport.focusNext.length}
          </dd>
        </div>
      </dl>

      {/* Grade Progress Bars */}
      <section className="mt-8">
        <h2 className="text-sm font-bold text-[#14201A]">التقدّم عبر المستويات</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {parentReport.gradeProgress
            .filter((g) => g.mastered > 0)
            .map((g) => {
              const accent = LEVEL_ACCENT_META[g.grade];
              return (
                <div key={g.grade} className="text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#14201A]">
                      <bdi dir="ltr">{g.grade}</bdi> — {g.labelAr}
                    </span>
                    <span className="font-mono-math font-bold text-[#1F6F80]">
                      {g.pct}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-[2px] bg-[#EBE5DC]">
                    <div
                      className="h-full"
                      style={{
                        width: `${g.pct}%`,
                        backgroundColor: accent ? accent.bg : '#228055',
                      }}
                    />
                  </div>
                </div>
              );
            })}
        </div>
      </section>

      {/* Priority Home Focus */}
      <section className="mt-8 border-t border-[#DDD9D0] pt-6">
        <h2 className="text-sm font-bold text-[#14201A]">
          خطوات الدعم المقترحة هذا الأسبوع
        </h2>
        <div className="mt-3 divide-y divide-[#DDD9D0]">
          {parentReport.focusNext.map((item) => (
            <div key={item.skill.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
              <div>
                <div className="font-bold text-[#14201A]">{item.skill.t}</div>
                <div className="mt-0.5 text-[#5C655F]">{item.reasonAr}</div>
                <div className="mt-1 text-[11px] text-[#1F6F80]">{item.homeTipAr}</div>
              </div>
              <button
                type="button"
                onClick={() => onOpenLearningPath(item.skill.id)}
                className="font-semibold text-[#1F6F80] hover:text-[#175866] hover:underline"
              >
                فتح المسار ←
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
