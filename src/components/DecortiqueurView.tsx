import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Database,
  Download,
  Lightbulb,
  PanelBottomClose,
  PanelBottomOpen,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  ACTION_FAMILIES,
  ActionFamily,
  COGNITIVE_DEMAND_AR,
  DEFAULT_DECORTIQUEUR_EXERCISES,
  DecortiqueurExercise,
  ERROR_CATEGORY_AR,
  GRADE_TRACK_LABELS_AR,
  GRADE_TRACK_ORDER,
  HINT_STAGE_NAMES,
  JSON_IMPORT_SAMPLE,
  ProbeVerdict,
  STATUS_LABELS,
  STATUS_SHORT_LABELS,
  ScenarioPreset,
  StepRawStatus,
  buildAdaptiveItinerary,
  buildScenarioPreset,
  clearCustomImportedExercises,
  computeExerciseStats,
  computeStepStatuses,
  getCycleForTrack,
  getFamilyForVerb,
  getStepsById,
  isBacExercise,
  loadMergedLibrary,
  parseImportedLibrary,
  parseStatementSegments,
  saveCustomImportedExercises,
  stripHtml,
} from '../lib/decortiqueur';
import { NODE_BY_ID } from '../lib/curriculum';
import {
  CascadeAnalyticsCanvas,
  PointsLedgerCanvas,
  SwimlaneDagCanvas,
} from './DecortiqueurGraphs';
import { MathText } from './MathText';
import {
  readStepEvidence,
  writeExerciseStepEvidence,
} from '../lib/decortiqueurBridge';
import {
  getTextbook4amRefForSkill,
  inferTextbook4amRefFromText,
} from '../lib/textbook4amMap';

export interface DecortiqueurJumpRequest {
  exerciseId: string;
  stepId?: string;
  nonce: number;
}

interface DecortiqueurViewProps {
  jumpRequest?: DecortiqueurJumpRequest | null;
  onTraceOnSkillMap?: (exerciseId: string) => void;
  onOpenTextbook4AM?: (pageId?: string) => void;
}

type ScreenMode = 'library' | 'analyzer';
type VizTab = 'swim' | 'cascade' | 'points';
type SortKey = 'orig' | 'pts' | 'steps' | 'depth';
type CycleFilter = 'all' | 'primary' | 'middle' | 'secondary' | 'bac';

const SCENARIO_PRESETS: Array<{ key: Exclude<ScenarioPreset, null>; label: string }> = [
  { key: 'cascade', label: 'تعثّر متتالٍ' },
  { key: 'partial', label: 'إتقان جزئي' },
  { key: 'blank', label: 'مسار نظيف' },
];

const VIZ_TABS: Array<{ key: VizTab; label: string }> = [
  { key: 'swim', label: 'خريطة التفكيك' },
  { key: 'cascade', label: 'تحليل التتالي' },
  { key: 'points', label: 'سجل النقاط' },
];

const SORT_OPTIONS: Array<{ key: SortKey; label: string }> = [
  { key: 'orig', label: 'الترتيب الأصلي' },
  { key: 'pts', label: 'الأعلى نقاطاً' },
  { key: 'steps', label: 'الأكثر خطوات' },
  { key: 'depth', label: 'الأعمق اعتماداً' },
];

const RAW_STATUS_ORDER: StepRawStatus[] = ['neutral', 'mastered', 'assisted', 'failed'];

const FormattedStatement: React.FC<{ html: string }> = ({ html }) => {
  const segments = useMemo(() => parseStatementSegments(html), [html]);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.isMath ? (
          <bdi
            key={idx}
            dir="ltr"
            className="font-mono-math mx-0.5 inline-block rounded-[3px] bg-[#EBE5DC]/75 px-1.5 py-0.5 text-[0.94em] font-semibold leading-none text-[#14201A] align-baseline"
          >
            {seg.text}
          </bdi>
        ) : (
          <MathText key={idx} text={seg.text} />
        )
      )}
    </>
  );
};

export const DecortiqueurView: React.FC<DecortiqueurViewProps> = ({
  jumpRequest,
  onTraceOnSkillMap,
  onOpenTextbook4AM,
}) => {
  const initialLib = useMemo(() => loadMergedLibrary(), []);
  const [library, setLibrary] = useState<DecortiqueurExercise[]>(initialLib.exercises);
  const [customCount, setCustomCount] = useState<number>(initialLib.customCount);
  const [screen, setScreen] = useState<ScreenMode>('library');
  const [importNotice, setImportNotice] = useState<string>('');
  const [showDataTools, setShowDataTools] = useState<boolean>(false);

  useEffect(() => {
    const syncLibrary = () => {
      const refreshed = loadMergedLibrary();
      setLibrary(refreshed.exercises);
      setCustomCount(refreshed.customCount);
    };
    window.addEventListener('qed-library-changed', syncLibrary);
    return () => window.removeEventListener('qed-library-changed', syncLibrary);
  }, []);

  // Library filter & sort state
  const [query, setQuery] = useState<string>('');
  const [cycleFilter, setCycleFilter] = useState<CycleFilter>('all');
  const [trackFilter, setTrackFilter] = useState<string | null>(null);
  const [termFilter, setTermFilter] = useState<string | null>(null);
  const [docTypeFilter, setDocTypeFilter] = useState<string | null>(null);
  const [familyFilter, setFamilyFilter] = useState<ActionFamily | null>(null);
  const [sortBy, setSortBy] = useState<SortKey>('orig');
  const [visibleCount, setVisibleCount] = useState<number>(24);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Analyzer state
  const [exIndex, setExIndex] = useState<number>(0);
  const [preset, setPreset] = useState<ScenarioPreset>('cascade');
  const [vizTab, setVizTab] = useState<VizTab>('swim');
  const [showInspector, setShowInspector] = useState<boolean>(true);

  const activeEx = library[exIndex] ?? library[0];

  const [rawState, setRawState] = useState<Record<string, StepRawStatus>>(
    () => buildScenarioPreset(library[0], 'cascade').rawState
  );
  const [verdicts, setVerdicts] = useState<Record<string, ProbeVerdict>>(
    () => buildScenarioPreset(library[0], 'cascade').verdicts
  );
  const [selectedStepId, setSelectedStepId] = useState<string>(
    () => buildScenarioPreset(library[0], 'cascade').selectedId
  );
  const [hintsUsed, setHintsUsed] = useState<Record<string, number>>({});

  // Precomputed library stats
  const allStats = useMemo(() => library.map(computeExerciseStats), [library]);

  const totalStepsCount = useMemo(
    () => allStats.reduce((sum, s) => sum + s.n, 0),
    [allStats]
  );

  const coveredSkillsCount = useMemo(() => {
    const s = new Set<string>();
    for (const ex of library) {
      ex.skillIds?.forEach((id) => s.add(id));
      ex.steps.forEach((st) => {
        if (st.skillId) s.add(st.skillId);
      });
    }
    return s.size;
  }, [library]);

  const cycleCounts = useMemo(() => {
    const counts: Record<CycleFilter, number> = {
      all: library.length,
      primary: 0,
      middle: 0,
      secondary: 0,
      bac: 0,
    };
    for (const ex of library) {
      const cyc = getCycleForTrack(ex.gradeTrack);
      counts[cyc] += 1;
      if (isBacExercise(ex)) counts.bac += 1;
    }
    return counts;
  }, [library]);

  const availableTracks = useMemo(() => {
    const set = new Set<string>();
    for (const ex of library) {
      if (!ex.gradeTrack) continue;
      if (cycleFilter === 'bac' && !isBacExercise(ex)) continue;
      if (
        cycleFilter !== 'all' &&
        cycleFilter !== 'bac' &&
        getCycleForTrack(ex.gradeTrack) !== cycleFilter
      ) {
        continue;
      }
      set.add(ex.gradeTrack);
    }
    const orderIndex = new Map<string, number>(GRADE_TRACK_ORDER.map((t, i) => [t, i]));
    return Array.from(set).sort(
      (a, b) => (orderIndex.get(a) ?? 999) - (orderIndex.get(b) ?? 999) || a.localeCompare(b)
    );
  }, [library, cycleFilter]);

  const availableTerms = useMemo(
    () => Array.from(new Set(library.map((e) => e.term).filter((x): x is string => Boolean(x)))),
    [library]
  );

  const availableDocTypes = useMemo(
    () => Array.from(new Set(library.map((e) => e.docType).filter((x): x is string => Boolean(x)))),
    [library]
  );

  const familyCounts = useMemo(() => {
    const counts: Record<ActionFamily, number> = { calc: 0, prove: 0, write: 0 };
    for (const st of allStats) {
      st.fams.forEach((f) => {
        counts[f] += 1;
      });
    }
    return counts;
  }, [allStats]);

  const hasActiveFilters = Boolean(
    query.trim() || cycleFilter !== 'all' || trackFilter || termFilter || docTypeFilter || familyFilter
  );

  const resetFilters = () => {
    setQuery('');
    setCycleFilter('all');
    setTrackFilter(null);
    setTermFilter(null);
    setDocTypeFilter(null);
    setFamilyFilter(null);
    setSortBy('orig');
    setVisibleCount(24);
  };

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = library
      .map((ex, idx) => {
        const famBreakdown: Record<ActionFamily, number> = { calc: 0, prove: 0, write: 0 };
        for (const st of ex.steps) {
          famBreakdown[getFamilyForVerb(st.verb)] += 1;
        }
        return { ex, idx, stats: allStats[idx], famBreakdown };
      })
      .filter(({ ex, stats }) => {
        if (cycleFilter === 'bac' && !isBacExercise(ex)) return false;
        if (
          cycleFilter !== 'all' &&
          cycleFilter !== 'bac' &&
          getCycleForTrack(ex.gradeTrack) !== cycleFilter
        ) {
          return false;
        }
        if (trackFilter && ex.gradeTrack !== trackFilter) return false;
        if (termFilter && ex.term !== termFilter) return false;
        if (docTypeFilter && ex.docType !== docTypeFilter) return false;
        if (familyFilter && !stats.fams.has(familyFilter)) return false;
        if (!q) return true;
        const haystack = [
          ex.id,
          ex.gradeTrack ?? '',
          ex.term ?? '',
          ex.docType ?? '',
          ex.source ?? '',
          ex.title,
          ex.indexLabel,
          ex.chapter,
          ex.level,
          (ex.skillIds ?? []).join(' '),
          stripHtml(ex.statement),
          ex.steps.map((s) => `${s.title} ${s.prereq} ${s.skillId ?? ''}`).join(' '),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });

    if (sortBy === 'pts') list.sort((a, b) => b.stats.pts - a.stats.pts);
    else if (sortBy === 'steps') list.sort((a, b) => b.stats.n - a.stats.n);
    else if (sortBy === 'depth') list.sort((a, b) => b.stats.depth - a.stats.depth);
    return list;
  }, [
    library,
    allStats,
    query,
    cycleFilter,
    trackFilter,
    termFilter,
    docTypeFilter,
    familyFilter,
    sortBy,
  ]);

  const loadExercise = (
    idx: number,
    nextPreset: Exclude<ScenarioPreset, null>,
    options?: { preferStored?: boolean; focusStepId?: string; persist?: boolean }
  ) => {
    const target = library[idx];
    if (!target) return;
    const snap = buildScenarioPreset(target, nextPreset);

    let nextRaw = snap.rawState;
    let nextVerdicts = snap.verdicts;
    let appliedPreset: ScenarioPreset = nextPreset;

    if (options?.preferStored) {
      const storedMap = readStepEvidence();
      const saved = storedMap[target.id];
      if (saved && saved.st && Object.keys(saved.st).length > 0) {
        const hydratedRaw: Record<string, StepRawStatus> = {};
        const hydratedVerdicts: Record<string, ProbeVerdict> = {};
        for (const st of target.steps) {
          hydratedRaw[st.id] = saved.st[st.id] ?? 'neutral';
          hydratedVerdicts[st.id] = saved.verdict?.[st.id] ?? null;
        }
        nextRaw = hydratedRaw;
        nextVerdicts = hydratedVerdicts;
        appliedPreset = null;
      }
    }

    const focusValid =
      options?.focusStepId && target.steps.some((s) => s.id === options.focusStepId);

    setExIndex(idx);
    setPreset(appliedPreset);
    setRawState(nextRaw);
    setVerdicts(nextVerdicts);
    setSelectedStepId(focusValid && options?.focusStepId ? options.focusStepId : snap.selectedId);
    setHintsUsed({});

    if (options?.persist) {
      writeExerciseStepEvidence(target.id, nextRaw, nextVerdicts);
    }
  };

  useEffect(() => {
    if (!jumpRequest) return;
    const idx = library.findIndex((ex) => ex.id === jumpRequest.exerciseId);
    if (idx < 0) return;
    loadExercise(idx, 'cascade', {
      preferStored: true,
      focusStepId: jumpRequest.stepId,
    });
    setScreen('analyzer');
    setShowInspector(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [jumpRequest, library]);

  const openExerciseFromLibrary = (idx: number) => {
    loadExercise(idx, preset ?? 'cascade', { preferStored: true });
    setScreen('analyzer');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImportJsonFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const res = parseImportedLibrary(parsed);
        if (res.ok.length > 0) {
          saveCustomImportedExercises(res.ok);
          setLibrary((prev) => {
            const next = [...prev];
            for (const item of res.ok) {
              const k = next.findIndex((x) => x.id === item.id);
              if (k >= 0) next[k] = item;
              else next.push(item);
            }
            return next;
          });
          setCustomCount((c) => c + res.ok.length);
        }
        const summary = `${file.name}: استُورد ${res.ok.length} من ${res.total} تمرين${
          res.bad.length
            ? ` · تم تجاهل ${res.bad.length} (${res.bad.slice(0, 3).join('، ')})`
            : ''
        }`;
        setImportNotice(summary);
      } catch (err) {
        setImportNotice(
          `ملف JSON غير صالح: ${err instanceof Error ? err.message : 'تعذّر التحليل'}`
        );
      }
    };
    reader.onerror = () => setImportNotice('تعذّرت قراءة الملف المختار.');
    reader.readAsText(file);
  };

  const handleExportJson = () => {
    const payload = { schemaVersion: 'qed-studio-k12-v2.9.1', exercises: library };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'qed-k12-decortiqueur-exercises.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleResetCustomLibrary = () => {
    clearCustomImportedExercises();
    setLibrary(DEFAULT_DECORTIQUEUR_EXERCISES);
    setCustomCount(0);
    setImportNotice(
      `تمت استعادة المكتبة الوطنية الأصلية (${DEFAULT_DECORTIQUEUR_EXERCISES.length} تمريناً · 1AP–3AS).`
    );
  };

  // Analyzer derived state
  const computedStatuses = useMemo(
    () => computeStepStatuses(activeEx, rawState),
    [activeEx, rawState]
  );

  const stepById = useMemo(() => getStepsById(activeEx), [activeEx]);
  const activeStep = stepById[selectedStepId] ?? activeEx.steps[0];
  const activeComputedStatus = computedStatuses[activeStep.id] ?? 'neutral';
  const activeHintsCount = hintsUsed[activeStep.id] ?? 0;

  const itinerary = useMemo(
    () => buildAdaptiveItinerary(activeEx, rawState, verdicts),
    [activeEx, rawState, verdicts]
  );

  const masteredSteps = useMemo(
    () => activeEx.steps.filter((s) => rawState[s.id] === 'mastered'),
    [activeEx, rawState]
  );

  const handleSetStepStatus = (stepId: string, nextStatus: StepRawStatus) => {
    const nextRaw: Record<string, StepRawStatus> = { ...rawState, [stepId]: nextStatus };
    const nextVerdicts: Record<string, ProbeVerdict> =
      nextStatus !== 'failed' ? { ...verdicts, [stepId]: null } : verdicts;
    setRawState(nextRaw);
    if (nextStatus !== 'failed') {
      setVerdicts(nextVerdicts);
    }
    setPreset(null);
    writeExerciseStepEvidence(activeEx.id, nextRaw, nextVerdicts);
  };

  const handleSetVerdict = (stepId: string, v: ProbeVerdict) => {
    const nextVerdicts: Record<string, ProbeVerdict> = { ...verdicts, [stepId]: v };
    setVerdicts(nextVerdicts);
    writeExerciseStepEvidence(activeEx.id, rawState, nextVerdicts);
  };

  const handleSetHintCount = (stepId: string, n: number) => {
    setHintsUsed((prev) => ({ ...prev, [stepId]: Math.max(0, Math.min(4, n)) }));
  };

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6">
      {/* Compact Editorial Masthead */}
      <header className="border-b border-[#DDD9D0] pb-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-semibold text-[#5C655F]">
              {screen === 'library' ? (
                <span>
                  المنهاج الجزائري <bdi dir="ltr">1AP–3AS</bdi> · {library.length} تمريناً مفكّكاً ·{' '}
                  {totalStepsCount} خطوة ذرية · {coveredSkillsCount} مهارة مرتبطة
                </span>
              ) : (
                <>
                  <bdi dir="ltr" className="font-mono-math font-bold text-[#1F6F80]">
                    {activeEx.id}
                  </bdi>
                  {activeEx.gradeTrack && (
                    <>
                      <span>·</span>
                      <bdi dir="ltr" className="font-mono-math">
                        {activeEx.gradeTrack}
                      </bdi>
                    </>
                  )}
                  {[
                    activeEx.term,
                    activeEx.docType,
                    activeEx.level,
                    `${activeEx.points} ن`,
                    activeEx.estimatedMinutes ? `${activeEx.estimatedMinutes} د` : '',
                    activeEx.sympyVerified ? 'محقّق رمزياً' : '',
                  ]
                    .filter(Boolean)
                    .map((part, idx) => (
                      <React.Fragment key={idx}>
                        <span>·</span>
                        <span>{part}</span>
                      </React.Fragment>
                    ))}
                </>
              )}
            </div>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-[#14201A] sm:text-2xl">
              {screen === 'library' ? (
                <>
                  مكتبة تفكيك التمارين (<bdi dir="ltr">1AP–3AS</bdi>)
                </>
              ) : (
                activeEx.title
              )}
            </h1>
            {screen === 'library' && (
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#5C655F]">
                فروض واختبارات جزائرية وبكالوريا 2026 مفكّكة إلى خطوات ذرية محقّقة رمزياً ومربوطة
                بمهارات الخريطة الوطنية، مع عزل تتالي الأخطاء والمسار العلاجي.
              </p>
            )}
          </div>

          {screen === 'analyzer' && (
            <div className="flex flex-wrap items-center gap-2">
              {onOpenTextbook4AM &&
                (activeEx.gradeTrack === '4AM' || activeEx.level === '4AM') &&
                (() => {
                  const primarySkill = activeEx.skillIds?.[0] ?? activeEx.steps.find((s) => s.skillId)?.skillId;
                  const tbRef =
                    getTextbook4amRefForSkill(primarySkill) ||
                    inferTextbook4amRefFromText('4AM', `${activeEx.chapter} ${activeEx.title}`);
                  if (!tbRef) return null;
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenTextbook4AM(tbRef.methodsPageId)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#228055] bg-[#228055] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1A6644]"
                        title={`فتح ${tbRef.shortLabelAr} في كتاب 4AM الرقمي`}
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>
                          كتاب <bdi dir="ltr">4AM</bdi>: طرائق (ص {tbRef.methodsPageNumber})
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenTextbook4AM(tbRef.exercisesPageId)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#228055]/40 bg-[#228055]/8 px-2.5 text-xs font-semibold text-[#228055] transition-colors hover:border-[#228055]"
                        title={`فتح تمارين أوظّف تعلّماتي للباب ${tbRef.chapterNumber}`}
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>أوظّف (ص {tbRef.exercisesPageNumber})</span>
                      </button>
                    </>
                  );
                })()}
              {onTraceOnSkillMap && (
                <button
                  type="button"
                  onClick={() => {
                    writeExerciseStepEvidence(activeEx.id, rawState, verdicts);
                    onTraceOnSkillMap(activeEx.id);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#1F6F80] bg-[#1F6F80] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#175866]"
                >
                  <Compass className="h-3.5 w-3.5" />
                  تتبّع على خريطة المهارات
                </button>
              )}
              <button
                type="button"
                onClick={() => setScreen('library')}
                className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#14201A] transition-colors hover:border-[#1F6F80] hover:text-[#1F6F80]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                المكتبة ({library.length})
              </button>
              <div className="inline-flex items-center rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF]">
                <button
                  type="button"
                  disabled={exIndex <= 0}
                  onClick={() => loadExercise(exIndex - 1, preset ?? 'cascade')}
                  className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold text-[#14201A] hover:text-[#1F6F80] disabled:opacity-35"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                  السابق
                </button>
                <span className="font-mono-math border-x border-[#DDD9D0] px-2.5 text-[11px] font-semibold text-[#5C655F]">
                  {exIndex + 1} / {library.length}
                </span>
                <button
                  type="button"
                  disabled={exIndex >= library.length - 1}
                  onClick={() => loadExercise(exIndex + 1, preset ?? 'cascade')}
                  className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold text-[#14201A] hover:text-[#1F6F80] disabled:opacity-35"
                >
                  التالي
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* SCREEN B: EXERCISE LIBRARY (3-TIER DISCOVERY ARCHITECTURE) */}
      {screen === 'library' ? (
        <section className="mt-5 space-y-4">
          {/* Cycle Segmented Tabs (Primary / Middle / Secondary / BAC 2026) */}
          <div
            role="tablist"
            aria-label="تصفية حسب الطور التعليمي"
            className="flex flex-wrap items-center gap-1.5 border-b border-[#DDD9D0] pb-3"
          >
            {(
              [
                { key: 'all', label: 'جميع الأطوار', count: cycleCounts.all },
                { key: 'primary', label: 'الابتدائي (1AP–5AP)', count: cycleCounts.primary },
                { key: 'middle', label: 'المتوسط (1AM–4AM)', count: cycleCounts.middle },
                { key: 'secondary', label: 'الثانوي (1AS–3AS)', count: cycleCounts.secondary },
                { key: 'bac', label: 'بكالوريا 2026', count: cycleCounts.bac },
              ] as Array<{ key: CycleFilter; label: string; count: number }>
            ).map((tab) => {
              const active = cycleFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setCycleFilter(tab.key);
                    setTrackFilter(null);
                    setVisibleCount(24);
                  }}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[4px] border px-3 text-xs whitespace-nowrap transition-colors ${
                    active
                      ? 'border-[#14201A] bg-[#EBE5DC] font-bold text-[#14201A]'
                      : 'border-[#DDD9D0] bg-[#FFFFFF] font-semibold text-[#5C655F] hover:border-[#1F6F80] hover:text-[#14201A]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono-math text-[11px] tabular-nums opacity-80">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Tier 1: Primary Discovery (Search + Action Family + Collapsible Management Toggle) */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[260px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[#5C655F]" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setVisibleCount(24);
                }}
                placeholder="ابحث بالعنوان، نص التمرين، خطوة، أو مهارة قبلية…"
                className="h-10 w-full rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] pr-10 pl-9 text-sm text-[#14201A] placeholder:text-[#5C655F] focus:border-[#1F6F80] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="مسح البحث"
                  className="absolute top-1/2 left-2.5 -translate-y-1/2 rounded p-1 text-[#5C655F] hover:text-[#14201A]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Segmented Action Family Switcher */}
            <div
              role="group"
              aria-label="تصفية حسب نوع الفعل الرياضي"
              className="inline-flex h-10 items-center rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] p-1 text-xs"
            >
              <button
                type="button"
                onClick={() => {
                  setFamilyFilter(null);
                  setVisibleCount(24);
                }}
                className={`h-full rounded-[3px] px-3 font-semibold transition-colors ${
                  familyFilter === null
                    ? 'bg-[#EBE5DC] text-[#14201A]'
                    : 'text-[#5C655F] hover:text-[#14201A]'
                }`}
              >
                الكل
              </button>
              {(['calc', 'prove', 'write'] as ActionFamily[]).map((fam) => {
                const meta = ACTION_FAMILIES[fam];
                const active = familyFilter === fam;
                return (
                  <button
                    key={fam}
                    type="button"
                    onClick={() => {
                      setFamilyFilter(active ? null : fam);
                      setVisibleCount(24);
                    }}
                    className={`inline-flex h-full items-center gap-1.5 rounded-[3px] px-3 font-semibold transition-colors ${
                      active
                        ? 'bg-[#1F6F80] text-white'
                        : 'text-[#5C655F] hover:text-[#14201A]'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-[2px]"
                      style={{ backgroundColor: active ? 'currentColor' : meta.accent }}
                    />
                    <span>{meta.label}</span>
                    <span className="font-mono-math text-[11px] opacity-75">
                      {familyCounts[fam]}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Tier 3 Trigger: Collapsible Data Management */}
            <button
              type="button"
              onClick={() => setShowDataTools((v) => !v)}
              aria-expanded={showDataTools}
              className={`inline-flex h-10 items-center gap-1.5 rounded-[4px] border px-3 text-xs font-semibold transition-colors ${
                showDataTools
                  ? 'border-[#1F6F80] bg-[#EBE5DC] text-[#14201A]'
                  : 'border-[#DDD9D0] bg-[#FFFFFF] text-[#5C655F] hover:border-[#1F6F80] hover:text-[#14201A]'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              <span>إدارة البيانات</span>
              {customCount > 0 && (
                <span className="font-mono-math text-[10.5px] text-[#1F6F80]">
                  (+{customCount})
                </span>
              )}
              {showDataTools ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportJsonFile(f);
                e.target.value = '';
              }}
            />
          </div>

          {/* Tier 3: Collapsible Import / Export / Schema Drawer */}
          {showDataTools && (
            <div className="rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-[#14201A]">
                    إدارة مجموعة التمارين
                  </div>
                  <p className="mt-0.5 text-[#5C655F]">
                    يُدمج الاستيراد حسب المعرّف مع فحص تلقائي لمنع التبعيات الدائرية بين الخطوات.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[#DDD9D0] bg-[#FAF9F6] px-3 font-semibold text-[#14201A] transition-colors hover:border-[#1F6F80] hover:text-[#1F6F80]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    استيراد ملف
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[#DDD9D0] bg-[#FAF9F6] px-3 font-semibold text-[#14201A] transition-colors hover:border-[#1F6F80] hover:text-[#1F6F80]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    تصدير ملف
                  </button>
                  {customCount > 0 && (
                    <button
                      type="button"
                      onClick={handleResetCustomLibrary}
                      className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[#C8372D]/35 bg-[#C8372D]/5 px-3 font-semibold text-[#C8372D] hover:bg-[#C8372D]/10"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      استعادة الأصلية
                    </button>
                  )}
                </div>
              </div>

              <details className="mt-3 border-t border-[#DDD9D0] pt-2.5">
                <summary className="cursor-pointer font-semibold text-[#5C655F] hover:text-[#14201A]">
                  عرض صيغة الملف القياسية
                </summary>
                <pre
                  dir="ltr"
                  className="font-mono-math mt-2 overflow-x-auto rounded-[4px] border border-[#DDD9D0] bg-[#FAF9F6] p-3 text-[11px] text-[#14201A]"
                >
                  {JSON_IMPORT_SAMPLE}
                </pre>
              </details>
            </div>
          )}

          {importNotice && (
            <div className="flex items-center justify-between gap-3 rounded-[4px] border border-[#1F6F80]/30 bg-[#EBE5DC]/60 px-3.5 py-2.5 text-xs text-[#14201A]">
              <span>{importNotice}</span>
              <button
                type="button"
                onClick={() => setImportNotice('')}
                className="text-[#5C655F] hover:text-[#14201A]"
                aria-label="إغلاق الإشعار"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Tier 2: Secondary Refinement Bar (Track + Term + DocType + Sort + Result Count) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[#DDD9D0] py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-[#5C655F]">المستوى:</span>
                <select
                  value={trackFilter ?? ''}
                  onChange={(e) => {
                    setTrackFilter(e.target.value || null);
                    setVisibleCount(24);
                  }}
                  className="h-8 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                >
                  <option value="">الكل ({availableTracks.length})</option>
                  {availableTracks.map((tr) => (
                    <option key={tr} value={tr}>
                      {GRADE_TRACK_LABELS_AR[tr] ?? tr}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-[#5C655F]">الفصل:</span>
                <select
                  value={termFilter ?? ''}
                  onChange={(e) => {
                    setTermFilter(e.target.value || null);
                    setVisibleCount(24);
                  }}
                  className="h-8 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                >
                  <option value="">جميع الفصول</option>
                  {availableTerms.map((tm) => (
                    <option key={tm} value={tm}>
                      {tm}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-[#5C655F]">الوثيقة:</span>
                <select
                  value={docTypeFilter ?? ''}
                  onChange={(e) => {
                    setDocTypeFilter(e.target.value || null);
                    setVisibleCount(24);
                  }}
                  className="h-8 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                >
                  <option value="">جميع الأنواع</option>
                  {availableDocTypes.map((dt) => (
                    <option key={dt} value={dt}>
                      {dt}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-[#5C655F]">الفرز:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                  className="h-8 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex items-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="font-semibold text-[#1F6F80] hover:text-[#175866] hover:underline"
                >
                  مسح الفلاتر
                </button>
              )}
              <span className="font-mono-math font-semibold tabular-nums text-[#5C655F]">
                عرض {filteredRows.length} من {library.length} تمرين
              </span>
            </div>
          </div>

          {/* Exercise Grid */}
          {filteredRows.length > 0 ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredRows.slice(0, visibleCount).map(({ ex, idx, stats, famBreakdown }) => {
                  const excerpt = stripHtml(ex.statement);
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => openExerciseFromLibrary(idx)}
                      className="group flex flex-col justify-between rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] p-5 text-right transition-colors hover:border-[#1F6F80]"
                    >
                      <div className="w-full">
                        {/* Unboxed Editorial Meta Row */}
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="font-mono-math shrink-0 font-bold text-[#1F6F80]">
                              <bdi dir="ltr">{ex.gradeTrack || ex.id}</bdi>
                            </span>
                            {ex.term && (
                              <>
                                <span className="text-[#DDD9D0]">·</span>
                                <span className="shrink-0 font-medium text-[#5C655F]">
                                  {ex.term}
                                </span>
                              </>
                            )}
                            {ex.docType && (
                              <>
                                <span className="text-[#DDD9D0]">·</span>
                                <span className="truncate font-medium text-[#5C655F]">
                                  {ex.docType}
                                </span>
                              </>
                            )}
                          </div>
                          <span className="font-mono-math shrink-0 font-bold tabular-nums text-[#14201A]">
                            {ex.points} ن
                          </span>
                        </div>

                        {/* Readable Arabic Title */}
                        <h2 className="mt-2 text-[15px] font-bold leading-snug text-[#14201A] group-hover:text-[#1F6F80]">
                          <MathText text={ex.title} />
                        </h2>

                        {/* Clean Statement Excerpt with Isolated Math */}
                        {excerpt && (
                          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#5C655F]">
                            <MathText text={excerpt} />
                          </p>
                        )}

                        {/* Explicit Named Action Family Summary */}
                        <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-[#5C655F]">
                          {(['calc', 'prove', 'write'] as ActionFamily[])
                            .filter((fam) => famBreakdown[fam] > 0)
                            .map((fam) => {
                              const meta = ACTION_FAMILIES[fam];
                              return (
                                <span key={fam} className="inline-flex items-center gap-1.5">
                                  <span
                                    className="h-2 w-2 rounded-[2px]"
                                    style={{ backgroundColor: meta.accent }}
                                  />
                                  <span>{meta.label}</span>
                                  <span className="font-mono-math font-semibold tabular-nums text-[#14201A]">
                                    {famBreakdown[fam]}
                                  </span>
                                </span>
                              );
                            })}
                          {ex.sympyVerified && (
                            <span className="mr-auto text-[10.5px] font-semibold text-[#228055]">
                              محقّق ✓
                            </span>
                          )}
                        </div>

                        {(ex.gradeTrack === '4AM' || ex.level === '4AM') &&
                          (() => {
                            const primarySkill =
                              ex.skillIds?.[0] ?? ex.steps.find((s) => s.skillId)?.skillId;
                            const tbRef =
                              getTextbook4amRefForSkill(primarySkill) ||
                              inferTextbook4amRefFromText('4AM', `${ex.chapter} ${ex.title}`);
                            if (!tbRef) return null;
                            return (
                              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                                <span
                                  role={onOpenTextbook4AM ? 'link' : undefined}
                                  tabIndex={onOpenTextbook4AM ? 0 : undefined}
                                  onClick={(e) => {
                                    if (!onOpenTextbook4AM) return;
                                    e.stopPropagation();
                                    onOpenTextbook4AM(tbRef.methodsPageId);
                                  }}
                                  onKeyDown={(e) => {
                                    if (!onOpenTextbook4AM) return;
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      onOpenTextbook4AM(tbRef.methodsPageId);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-[3px] border border-[#228055]/35 bg-[#228055]/8 px-2 py-0.5 font-semibold text-[#228055] hover:border-[#228055]"
                                >
                                  <BookOpen className="h-3 w-3" />
                                  <span>
                                    كتاب <bdi dir="ltr">4AM</bdi> · الباب {tbRef.chapterNumber} (ص{' '}
                                    {tbRef.methodsPageNumber}–{tbRef.exercisesPageNumber})
                                  </span>
                                </span>
                              </div>
                            );
                          })()}
                      </div>

                      {/* Card Footer with Structural Metrics & Explicit Inspection CTA */}
                      <div className="mt-4 flex w-full items-center justify-between gap-2 border-t border-[#DDD9D0] pt-3 text-[11px]">
                        <div className="flex min-w-0 items-center gap-2 text-[#5C655F]">
                          <span className="shrink-0 font-semibold tabular-nums text-[#14201A]">
                            {stats.n} {stats.n === 1 ? 'خطوة' : 'خطوات'}
                          </span>
                          <span>·</span>
                          <span className="shrink-0 tabular-nums">عمق {stats.depth}</span>
                          {ex.estimatedMinutes && (
                            <>
                              <span>·</span>
                              <span className="shrink-0 tabular-nums">{ex.estimatedMinutes} د</span>
                            </>
                          )}
                          {ex.chapter && (
                            <>
                              <span>·</span>
                              <span className="truncate">{ex.chapter}</span>
                            </>
                          )}
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 font-bold text-[#1F6F80] transition-transform group-hover:-translate-x-0.5">
                          <span>تحليل</span>
                          <ArrowLeft className="h-3 w-3" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {filteredRows.length > visibleCount && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((n) => n + 24)}
                    className="rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-5 py-2.5 text-xs font-semibold text-[#14201A] transition-colors hover:border-[#1F6F80] hover:text-[#1F6F80]"
                  >
                    عرض المزيد ({filteredRows.length - visibleCount} تمريناً إضافياً)
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-[4px] border border-dashed border-[#DDD9D0] py-12 text-center text-xs text-[#5C655F]">
              <p>لا توجد تمارين مطابقة لمعايير البحث والتصفية الحالية.</p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-2 font-semibold text-[#1F6F80] hover:text-[#175866] hover:underline"
                >
                  إعادة ضبط الفلاتر
                </button>
              )}
            </div>
          )}
        </section>
      ) : (
        /* SCREEN C: 4-REGION EXERCISE DECOMPOSITION WORKSPACE */
        <section className="mt-5 space-y-4">
          {/* Region A: Original Exercise Statement Plate */}
          <div className="rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-[#1F6F80]">
                نص التمرين الأصلي
                {activeEx.itemType ? ` · ${activeEx.itemType}` : ''}
              </span>
              {activeEx.source && (
                <span className="text-[#5C655F]">
                  المصدر: {activeEx.source}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[15px] leading-8 text-[#14201A]">
              <FormattedStatement html={activeEx.statement} />
            </p>
            {activeEx.sourceNotesAr &&
              activeEx.sourceNotesAr.trim() !== 'محلول ومحقّق بـ SymPy.' && (
                <div className="mt-3 rounded-[4px] border border-[#DDD9D0] bg-[#FAF9F6] px-3.5 py-2 text-xs leading-relaxed text-[#5C655F]">
                  <span className="ml-1.5 font-bold text-[#228055]">
                    ملاحظة التدقيق الرمزي:
                  </span>
                  <MathText text={activeEx.sourceNotesAr} />
                </div>
              )}
          </div>

          {/* Region B: Compact Unified Analysis Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-3.5 py-2.5">
            {/* Visualization Mode Switcher */}
            <div
              role="tablist"
              aria-label="أنماط عرض تفكيك التمرين"
              className="flex flex-wrap items-center gap-1"
            >
              {VIZ_TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={vizTab === t.key}
                  onClick={() => setVizTab(t.key)}
                  className={`rounded-[4px] px-3 py-1.5 text-xs font-bold transition-colors ${
                    vizTab === t.key
                      ? 'bg-[#1F6F80] text-white'
                      : 'text-[#5C655F] hover:bg-[#FAF9F6] hover:text-[#14201A]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Student Scenario Presets + Collapsible Inspector Toggle */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#5C655F]">محاكاة:</span>
              <div className="inline-flex items-center gap-1.5">
                {SCENARIO_PRESETS.map((sc) => (
                  <button
                    key={sc.key}
                    type="button"
                    onClick={() => loadExercise(exIndex, sc.key, { persist: true })}
                    className={`rounded-[4px] border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                      preset === sc.key
                        ? 'border-[#14201A]/40 bg-[#EBE5DC] text-[#14201A]'
                        : 'border-[#1F6F80]/60 bg-[#FFFFFF] text-[#14201A] hover:border-[#1F6F80] hover:text-[#1F6F80]'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowInspector((v) => !v)}
                className="inline-flex h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-[11.5px] font-semibold text-[#1F6F80] underline-offset-4 hover:text-[#175866] hover:underline"
              >
                {showInspector ? (
                  <>
                    <PanelBottomClose className="h-3.5 w-3.5" />
                    <span>إخفاء الفاحص</span>
                  </>
                ) : (
                  <>
                    <PanelBottomOpen className="h-3.5 w-3.5" />
                    <span>
                      فحص الخطوات (<bdi dir="ltr">{activeStep.num}</bdi>)
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Region C: Primary Spacious Decomposition Diagram */}
          <div className="overflow-hidden rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF]">
            {vizTab === 'swim' && (
              <SwimlaneDagCanvas
                ex={activeEx}
                statuses={computedStatuses}
                selectedId={activeStep.id}
                onSelect={(id) => {
                  setSelectedStepId(id);
                  if (!showInspector) setShowInspector(true);
                }}
                hintsUsed={hintsUsed}
              />
            )}

            {vizTab === 'cascade' && (
              <CascadeAnalyticsCanvas
                ex={activeEx}
                statuses={computedStatuses}
                selectedId={activeStep.id}
                onSelect={(id) => {
                  setSelectedStepId(id);
                  if (!showInspector) setShowInspector(true);
                }}
              />
            )}

            {vizTab === 'points' && (
              <PointsLedgerCanvas
                ex={activeEx}
                statuses={computedStatuses}
                selectedId={activeStep.id}
                onSelect={(id) => {
                  setSelectedStepId(id);
                  if (!showInspector) setShowInspector(true);
                }}
              />
            )}

            {/* Concise Semantic Key Bar */}
            <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 border-t border-[#DDD9D0] bg-[#FFFFFF] px-4 py-2.5 text-[11px] text-[#5C655F]">
              <div className="flex flex-wrap items-center gap-3.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-[2px] bg-[#47609F]" />
                  حساب
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-[2px] bg-[#1F6F80]" />
                  برهان
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-[2px] bg-[#8A6100]" />
                  كتابة
                </span>
                <span className="text-[#DDD9D0]">|</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-[2px] bg-[#228055]" />
                  متقن
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-[2px] border border-dashed border-[#8A6100] bg-[#E8E27A]/40" />
                  بمساعدة
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-[2px] bg-[#C8372D]" />
                  تعثّر
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-0.5 w-3.5 bg-[#1F6F80]" />
                  متطلب مباشر
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-0.5 w-3.5 border-t-2 border-dashed border-[#228055]" />
                  خطوة تابعة
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-0.5 w-3.5 border-t-2 border-dashed border-[#C8372D]" />
                  تتالي خطأ
                </span>
              </div>
            </div>
          </div>

          {/* Region D: Contextual Selected-Node Inspection & Adaptive Learning Path */}
          {showInspector && (
            <div className="grid gap-6 pt-1 lg:grid-cols-2">
              {/* RIGHT COLUMN: Step Inspector */}
              <article className="border-t-2 border-[#14201A] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#5C655F]">
                  <span>
                    الخطوة المختارة ·{' '}
                    <span className="font-mono-math text-[#14201A]">
                      <bdi dir="ltr">{activeStep.num}</bdi>
                    </span>{' '}
                    · {activeStep.verb} · {activeStep.pts}
                  </span>
                  <span
                    className={`font-bold ${
                      activeComputedStatus === 'failed' || activeComputedStatus === 'blocked'
                        ? 'text-[#C8372D]'
                        : activeComputedStatus === 'mastered'
                          ? 'text-[#228055]'
                          : activeComputedStatus === 'assisted'
                            ? 'text-[#8A6100]'
                            : 'text-[#5C655F]'
                    }`}
                  >
                    {STATUS_LABELS[activeComputedStatus]}
                  </span>
                </div>

                {/* Clear Operation vs. Associated Skill Distinction */}
                <h2 className="mt-1.5 text-lg font-bold text-[#14201A]">
                  <MathText text={activeStep.title} />
                </h2>

                {activeStep.skillId && (() => {
                  const targetNode = NODE_BY_ID.get(activeStep.skillId);
                  return (
                    <p className="mt-1 text-xs text-[#5C655F]">
                      <span className="ml-1.5 font-bold text-[#1F6F80]">
                        المهارة المستهدفة:
                      </span>
                      <span className="font-mono-math ml-1 font-semibold text-[#14201A]">
                        <bdi dir="ltr">{activeStep.skillId}</bdi>
                      </span>
                      {targetNode ? (
                        <>
                          <span>· </span>
                          <MathText text={targetNode.name} />
                        </>
                      ) : null}
                    </p>
                  );
                })()}

                {activeStep.prereq && (
                  <p className="mt-1 text-xs text-[#5C655F]">
                    <span className="ml-1.5 font-bold text-[#14201A]">
                      المتطلب القبلي:
                    </span>
                    <MathText text={activeStep.prereq} />
                  </p>
                )}

                {(activeStep.cognitiveDemand || activeStep.errorCategory) && (
                  <p className="mt-1 text-[11px] text-[#5C655F]">
                    {[
                      activeStep.cognitiveDemand
                        ? `المستوى المعرفي: ${
                            COGNITIVE_DEMAND_AR[activeStep.cognitiveDemand] ??
                            activeStep.cognitiveDemand
                          }`
                        : '',
                      activeStep.errorCategory
                        ? `نمط الخطأ: ${
                            ERROR_CATEGORY_AR[activeStep.errorCategory] ?? activeStep.errorCategory
                          }`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}

                {/* Target Result Banner */}
                {activeStep.result && (
                  <div className="mt-3 rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-3.5 py-2.5 text-sm font-bold text-[#14201A]">
                    <span className="ml-2 text-[11px] font-semibold text-[#5C655F]">
                      النتيجة المستهدفة:
                    </span>
                    <bdi dir="ltr" className="font-mono-math inline-block">
                      {activeStep.result}
                    </bdi>
                  </div>
                )}

                {/* Interactive Status Toggle Bar */}
                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  {RAW_STATUS_ORDER.map((k) => {
                    const isCurrent = (rawState[activeStep.id] ?? 'neutral') === k;
                    const activeCls =
                      k === 'mastered'
                        ? 'border-[#228055] bg-[#228055] text-white'
                        : k === 'failed'
                          ? 'border-[#C8372D] bg-[#C8372D] text-white'
                          : k === 'assisted'
                            ? 'border-[#8A6100] bg-[#8A6100] text-white'
                            : 'border-[#14201A] bg-[#EBE5DC] text-[#14201A]';
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => handleSetStepStatus(activeStep.id, k)}
                        className={`rounded-[4px] border px-3 py-1.5 text-xs font-bold transition-colors ${
                          isCurrent
                            ? activeCls
                            : 'border-[#DDD9D0] bg-[#FFFFFF] text-[#14201A] hover:border-[#1F6F80] hover:text-[#1F6F80]'
                        }`}
                      >
                        {STATUS_SHORT_LABELS[k]}
                      </button>
                    );
                  })}
                </div>

                {/* Diagnostic Probe Verdict (only when step is marked failed) */}
                {rawState[activeStep.id] === 'failed' && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[4px] border border-[#C8372D]/30 bg-[#C8372D]/5 px-3 py-2 text-xs">
                    <span className="font-bold text-[#C8372D]">حكم المسبار:</span>
                    <button
                      type="button"
                      onClick={() => handleSetVerdict(activeStep.id, 'slip')}
                      className={`rounded-[3px] border px-2.5 py-1 font-semibold transition-colors ${
                        verdicts[activeStep.id] === 'slip'
                          ? 'border-[#14201A] bg-[#EBE5DC] text-[#14201A]'
                          : 'border-[#DDD9D0] bg-[#FFFFFF] text-[#14201A] hover:border-[#1F6F80]'
                      }`}
                    >
                      زلّة عابرة
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetVerdict(activeStep.id, 'gap')}
                      className={`rounded-[3px] border px-2.5 py-1 font-semibold transition-colors ${
                        verdicts[activeStep.id] === 'gap'
                          ? 'border-[#C8372D] bg-[#C8372D] text-white'
                          : 'border-[#DDD9D0] bg-[#FFFFFF] text-[#14201A] hover:border-[#C8372D]'
                      }`}
                    >
                      فجوة قبلية مؤكدة
                    </button>
                  </div>
                )}

                {/* Diagnostic Field Table (Hairline Editorial Rows) */}
                <dl className="mt-4 divide-y divide-[#DDD9D0] border-t border-[#DDD9D0] text-xs">
                  {activeStep.clue && (
                    <div className="grid grid-cols-[120px_1fr] gap-3 py-2.5">
                      <dt className="font-bold text-[#5C655F]">
                        القرينة المُفعِّلة
                      </dt>
                      <dd className="leading-relaxed text-[#14201A]">
                        <MathText text={activeStep.clue} />
                      </dd>
                    </div>
                  )}
                  {activeStep.alternatives && (
                    <div className="grid grid-cols-[120px_1fr] gap-3 py-2.5">
                      <dt className="font-bold text-[#5C655F]">
                        البدائل المقبولة
                      </dt>
                      <dd className="leading-relaxed text-[#14201A]">
                        <MathText text={activeStep.alternatives} />
                      </dd>
                    </div>
                  )}
                  {activeStep.trap && (
                    <div className="grid grid-cols-[120px_1fr] gap-3 py-2.5">
                      <dt className="font-bold text-[#C8372D]">الفخ الشائع</dt>
                      <dd className="leading-relaxed text-[#C8372D]">
                        <MathText text={activeStep.trap} />
                      </dd>
                    </div>
                  )}
                  {activeStep.probe && (
                    <div className="grid grid-cols-[120px_1fr] gap-3 py-2.5">
                      <dt className="font-bold text-[#1F6F80]">
                        المسبار الفارق
                      </dt>
                      <dd className="leading-relaxed text-[#14201A]">
                        <MathText text={activeStep.probe} />
                      </dd>
                    </div>
                  )}
                  {activeStep.iso && (
                    <div className="grid grid-cols-[120px_1fr] gap-3 py-2.5">
                      <dt className="font-bold text-[#1F6F80]">
                        الدخول المعزول
                      </dt>
                      <dd className="leading-relaxed text-[#14201A]">
                        <MathText text={activeStep.iso} />
                      </dd>
                    </div>
                  )}
                </dl>

                {/* Progressive 4-Step Hint Ladder */}
                {activeStep.hints.length > 0 && (
                  <div className="mt-4 border-t border-[#DDD9D0] pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14201A]">
                        <Lightbulb className="h-3.5 w-3.5 text-[#8A6100]" />
                        سلّم التلميحات المتدرّج ({activeHintsCount} / {activeStep.hints.length})
                      </span>
                      <div className="flex items-center gap-1.5">
                        {activeHintsCount < activeStep.hints.length && (
                          <button
                            type="button"
                            onClick={() => handleSetHintCount(activeStep.id, activeHintsCount + 1)}
                            className="rounded-[4px] border border-[#8A6100]/40 bg-[#E8E27A]/30 px-2.5 py-1 text-xs font-bold text-[#14201A] transition-colors hover:bg-[#E8E27A]/55"
                          >
                            اكشف التلميح {activeHintsCount + 1} / {activeStep.hints.length}
                          </button>
                        )}
                        {activeHintsCount > 0 && (
                          <button
                            type="button"
                            onClick={() => handleSetHintCount(activeStep.id, 0)}
                            className="rounded-[4px] border border-[#DDD9D0] bg-[#FFFFFF] px-2.5 py-1 text-xs font-semibold text-[#5C655F] hover:text-[#14201A]"
                          >
                            أخفِ التلميحات
                          </button>
                        )}
                      </div>
                    </div>

                    {activeHintsCount > 0 && (
                      <div className="mt-3 space-y-2">
                        {activeStep.hints.slice(0, activeHintsCount).map((hintText, idx) => (
                          <div
                            key={idx}
                            className="rounded-[4px] border border-[#DDD9D0] border-r-2 border-r-[#E8E27A] bg-[#FFFFFF] px-3 py-2 text-xs leading-relaxed text-[#14201A]"
                          >
                            <span className="ml-1.5 font-bold text-[#8A6100]">
                              {idx + 1}. {HINT_STAGE_NAMES[idx] ?? `تلميح ${idx + 1}`}:
                            </span>
                            <MathText text={hintText} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </article>

              {/* LEFT COLUMN: Dynamic Adaptive Learning Path */}
              <article className="border-t-2 border-[#1F6F80] pt-4">
                <div className="text-[11px] font-semibold text-[#1F6F80]">
                  ترتيب التدخّل التكيّفي الفوري
                </div>
                <h2 className="mt-1 text-lg font-bold text-[#14201A]">
                  المسار التعلّمي المخصَّص الناتج
                </h2>

                {/* Skipped Mastered Banner */}
                {masteredSteps.length > 0 && (
                  <div className="mt-3 rounded-[4px] border border-[#228055]/30 bg-[#228055]/8 px-3.5 py-2.5 text-xs">
                    <div className="font-bold text-[#228055]">
                      مستثناة — إتقان مستقل مثبت ({masteredSteps.length}):
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {masteredSteps.map((ms) => (
                        <button
                          key={ms.id}
                          type="button"
                          onClick={() => setSelectedStepId(ms.id)}
                          className="rounded-[3px] border border-[#228055]/25 bg-[#FFFFFF] px-2 py-0.5 text-[11px] font-semibold text-[#228055] hover:underline"
                        >
                          <bdi dir="ltr">{ms.num}</bdi> · {ms.title} ✓
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Ordered Adaptive Intervention List */}
                <ol className="mt-4 divide-y divide-[#DDD9D0] border-t border-[#DDD9D0]">
                  {itinerary.map((item, idx) => {
                    const isFocused = item.id === activeStep.id && idx < itinerary.length - 1;
                    const toneClass =
                      item.tone === 'crimson'
                        ? 'text-[#C8372D]'
                        : item.tone === 'violet'
                          ? 'text-[#1F6F80]'
                          : 'text-[#5C655F]';

                    return (
                      <li
                        key={`${item.id}-${idx}`}
                        onClick={() => setSelectedStepId(item.id)}
                        className={`flex cursor-pointer gap-3 py-3 transition-colors hover:bg-[#FFFFFF] ${
                          isFocused ? '-mx-2 rounded-[4px] bg-[#EBE5DC]/65 px-2' : ''
                        }`}
                      >
                        <span className="font-mono-math mt-0.5 text-xs font-bold text-[#5C655F]">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className={`text-[11px] font-bold ${toneClass}`}>{item.kind}</div>
                          <div className="mt-0.5 text-xs font-bold text-[#14201A]">
                            <MathText text={item.title} />
                          </div>
                          <div className="mt-1 text-xs leading-relaxed text-[#5C655F]">
                            <MathText text={item.detail} />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </article>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
