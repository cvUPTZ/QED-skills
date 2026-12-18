import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  GitBranch,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  FOUR_LAYER_BUNDLE,
  FourLayerDocument,
  FourLayerItem,
  FourLayerStep,
  PRIMARY_SKILL_DICTIONARY,
  QA_FLAG_LABELS_AR,
  formatExerciseTitleAr,
  getAuditDocMeta,
  getItemExpectedClean,
  getLinkedRemediations,
  loadCustomStepsMap,
  resetCustomStepsForItem,
  resolvePrimarySkill,
  saveCustomStepsForItem,
} from '../lib/decomposition';
import { GRADE_LABELS_AR } from '../lib/curriculum';
import { QA_STATE_LABELS_AR } from '../lib/qaStore';
import { MathText } from './MathText';

interface ExerciseDecompositionViewProps {
  onOpenLearningPath: (skillId: string) => void;
}

interface FlattenedExercise {
  doc: FourLayerDocument;
  item: FourLayerItem;
}

/**
 * Interactive RTL SVG Step-Dependency Graph (DAG) for an exercise's decomposed steps.
 * Computes topological depth levels so steps flow right-to-left with curved arrows
 * showing exact `depends_on_steps` links.
 */
const StepDependencyDagSvg: React.FC<{
  steps: FourLayerStep[];
  selectedStepId: string | null;
  onSelectStep: (stepId: string) => void;
}> = ({ steps, selectedStepId, onSelectStep }) => {
  const layout = useMemo(() => {
    const byId = new Map(steps.map((s) => [s.step_id, s]));
    const depth = new Map<string, number>();

    const getDepth = (id: string, stack = new Set<string>()): number => {
      if (depth.has(id)) return depth.get(id)!;
      if (stack.has(id)) return 0;
      stack.add(id);
      const st = byId.get(id);
      if (!st || st.depends_on_steps.length === 0) {
        depth.set(id, 0);
        return 0;
      }
      const d =
        Math.max(
          ...st.depends_on_steps.map((dep) => (byId.has(dep) ? getDepth(dep, stack) : 0))
        ) + 1;
      depth.set(id, d);
      return d;
    };

    for (const s of steps) getDepth(s.step_id);

    const maxDepth = Math.max(0, ...steps.map((s) => depth.get(s.step_id) ?? 0));
    const colRows: Record<number, number> = {};
    const colW = 205;
    const rowH = 82;
    const nodeW = 166;
    const nodeH = 52;

    const positioned = steps.map((st) => {
      const lv = depth.get(st.step_id) ?? 0;
      const row = colRows[lv] ?? 0;
      colRows[lv] = row + 1;
      // RTL: Level 0 on the right, higher dependent levels towards the left
      const x = (maxDepth - lv) * colW + 24;
      const y = row * rowH + 22;
      return { step: st, lv, row, x, y };
    });

    const posById = new Map(positioned.map((p) => [p.step.step_id, p]));
    const maxRows = Math.max(1, ...Object.values(colRows));
    const width = Math.max(460, (maxDepth + 1) * colW + 28);
    const height = maxRows * rowH + 28;

    return { positioned, posById, width, height, nodeW, nodeH };
  }, [steps]);

  if (steps.length === 0) {
    return (
      <p className="py-6 text-center text-xs text-[#64606E]">
        لا توجد خطوات مفكّكة لهذا التمرين بعد.
      </p>
    );
  }

  return (
    <div dir="ltr" className="overflow-x-auto py-2">
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="mx-auto block h-auto w-full max-w-[760px]"
      >
        <defs>
          <marker
            id="qed-step-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--accent)" />
          </marker>
        </defs>

        {/* Directed dependency edges (prereq step -> dependent step, flowing Right to Left) */}
        {layout.positioned.map((target) =>
          target.step.depends_on_steps.map((depId) => {
            const src = layout.posById.get(depId);
            if (!src) return null;
            const x1 = src.x;
            const y1 = src.y + layout.nodeH / 2;
            const x2 = target.x + layout.nodeW + 3;
            const y2 = target.y + layout.nodeH / 2;
            const mx = (x1 + x2) / 2;
            const hi =
              selectedStepId === target.step.step_id || selectedStepId === src.step.step_id;
            return (
              <path
                key={`${depId}->${target.step.step_id}`}
                d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                fill="none"
                stroke={hi ? 'var(--accent)' : 'var(--mut)'}
                strokeWidth={hi ? 2.4 : 1.7}
                markerEnd="url(#qed-step-arrow)"
                opacity={hi ? 1 : 0.72}
              />
            );
          })
        )}

        {/* Atomic Step Nodes */}
        {layout.positioned.map(({ step, x, y }) => {
          const isSelected = selectedStepId === step.step_id;
          const primarySkill = step.step_skills[0]
            ? resolvePrimarySkill(step.step_skills[0])
            : null;
          const hasDeps = step.depends_on_steps.length > 0;
          const shortLabel =
            step.label_ar ||
            (primarySkill
              ? primarySkill.labelAr.length > 22
                ? `${primarySkill.labelAr.slice(0, 21)}…`
                : primarySkill.labelAr
              : step.step_id);

          return (
            <g
              key={step.step_id}
              transform={`translate(${x}, ${y})`}
              className="cursor-pointer"
              onClick={() => onSelectStep(step.step_id)}
            >
              <rect
                width={layout.nodeW}
                height={layout.nodeH}
                rx={7}
                fill={isSelected ? 'var(--accent)' : 'var(--surface)'}
                fillOpacity={isSelected ? 0.12 : 1}
                stroke={isSelected ? 'var(--accent)' : hasDeps ? 'var(--green)' : 'var(--hl2)'}
                strokeWidth={isSelected ? 2.2 : 1.5}
              />
              {/* Step Order Circle */}
              <circle
                cx={layout.nodeW - 18}
                cy={18}
                r={10}
                fill={hasDeps ? 'var(--green)' : 'var(--accent)'}
              />
              <text
                x={layout.nodeW - 18}
                y={22}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={700}
                fill="#FFFFFF"
                fontFamily="IBM Plex Mono, monospace"
              >
                {step.order}
              </text>
              {/* Step ID */}
              <text
                x={10}
                y={21}
                fontSize={9.5}
                fontWeight={600}
                fill="var(--mut)"
                fontFamily="IBM Plex Mono, monospace"
              >
                {step.step_id.split('-').slice(-2).join('-')}
              </text>
              {/* Arabic skill / step title */}
              <text
                x={layout.nodeW - 10}
                y={41}
                textAnchor="end"
                fontSize={10.5}
                fontWeight={600}
                fill="var(--ink)"
              >
                {shortLabel}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const ExerciseDecompositionView: React.FC<ExerciseDecompositionViewProps> = ({
  onOpenLearningPath,
}) => {
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [multiStepOnly, setMultiStepOnly] = useState<boolean>(false);
  const [flaggedOnly, setFlaggedOnly] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const [customStepsMap, setCustomStepsMap] = useState<Record<string, FourLayerStep[]>>(
    loadCustomStepsMap
  );

  // Default to the richest multi-step integrative problem (5AP Term 1 Exam Situation: 3 chained steps!)
  const [selectedItemId, setSelectedItemId] = useState<string>('DZ-5AP-T1E-SIT');
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);

  // New sub-step form state
  const [showAddStep, setShowAddStep] = useState<boolean>(false);
  const [newStepLabel, setNewStepLabel] = useState<string>('');
  const [newStepSkill, setNewStepSkill] = useState<string>('');
  const [newStepDep, setNewStepDep] = useState<string>('');

  const allExercises = useMemo<FlattenedExercise[]>(() => {
    const out: FlattenedExercise[] = [];
    for (const doc of FOUR_LAYER_BUNDLE.documents) {
      for (const item of doc.items) {
        out.push({ doc, item });
      }
    }
    return out;
  }, []);

  const getStepsForItem = (item: FourLayerItem): FourLayerStep[] =>
    customStepsMap[item.id] ?? item.steps ?? [];

  const stats = useMemo(() => {
    let totalSteps = 0;
    let multiStepCount = 0;
    let depCount = 0;
    for (const { item } of allExercises) {
      const sts = getStepsForItem(item);
      totalSteps += sts.length;
      if (sts.length > 1) multiStepCount++;
      for (const s of sts) depCount += s.depends_on_steps.length;
    }
    return {
      docs: FOUR_LAYER_BUNDLE.documents.length,
      items: allExercises.length,
      steps: totalSteps,
      multiStepCount,
      depCount,
    };
  }, [allExercises, customStepsMap]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FOUR_LAYER_BUNDLE.documents
      .map((doc) => {
        if (gradeFilter !== 'ALL' && doc.grade !== gradeFilter) return null;
        if (flaggedOnly && doc.qa_flags.length === 0) return null;
        const matchingItems = doc.items.filter((item) => {
          const sts = getStepsForItem(item);
          if (multiStepOnly && sts.length < 2) return false;
          if (q) {
            const title = formatExerciseTitleAr(doc, item).toLowerCase();
            const skillsStr = item.skills
              .map((s) => `${s} ${resolvePrimarySkill(s).labelAr}`)
              .join(' ')
              .toLowerCase();
            const hay = `${item.id} ${doc.doc_id} ${title} ${item.expected} ${skillsStr}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        if (matchingItems.length === 0) return null;
        return { doc, items: matchingItems };
      })
      .filter((x): x is { doc: FourLayerDocument; items: FourLayerItem[] } => x !== null);
  }, [gradeFilter, multiStepOnly, flaggedOnly, search, customStepsMap]);

  const activeEntry = useMemo<FlattenedExercise | null>(() => {
    const direct = allExercises.find((e) => e.item.id === selectedItemId);
    if (direct) return direct;
    const firstDoc = filteredDocs[0];
    if (firstDoc && firstDoc.items[0]) {
      return { doc: firstDoc.doc, item: firstDoc.items[0] };
    }
    return allExercises[0] ?? null;
  }, [allExercises, selectedItemId, filteredDocs]);

  const activeSteps = useMemo(
    () => (activeEntry ? getStepsForItem(activeEntry.item) : []),
    [activeEntry, customStepsMap]
  );

  const activeAuditMeta = useMemo(
    () => (activeEntry ? getAuditDocMeta(activeEntry.doc) : null),
    [activeEntry]
  );

  const linkedRemediations = useMemo(() => {
    if (!activeEntry) return [];
    const allSkillCodes = [
      ...activeEntry.item.skills,
      ...activeSteps.flatMap((s) => s.step_skills),
    ];
    return getLinkedRemediations(allSkillCodes);
  }, [activeEntry, activeSteps]);

  const isCustomized = activeEntry ? Boolean(customStepsMap[activeEntry.item.id]) : false;

  const gradeSkillOptions = useMemo(() => {
    if (!activeEntry) return [];
    const prefix = `DZ-${activeEntry.doc.grade}-SK-`;
    return Object.entries(PRIMARY_SKILL_DICTIONARY).filter(([code]) =>
      code.startsWith(prefix)
    );
  }, [activeEntry]);

  const handleAddStep = () => {
    if (!activeEntry) return;
    const nextOrder = activeSteps.length + 1;
    const skillCode = newStepSkill || activeEntry.item.skills[0] || gradeSkillOptions[0]?.[0] || '';
    const newStep: FourLayerStep = {
      step_id: `${activeEntry.item.id}-S${String(nextOrder).padStart(2, '0')}`,
      order: nextOrder,
      depends_on_steps: newStepDep ? [newStepDep] : [],
      step_skills: skillCode ? [skillCode] : [],
      gate: 'draft',
      label_ar: newStepLabel.trim() || undefined,
    };
    const updated = [...activeSteps, newStep];
    saveCustomStepsForItem(activeEntry.item.id, updated);
    setCustomStepsMap(loadCustomStepsMap());
    setSelectedStepId(newStep.step_id);
    setNewStepLabel('');
    setNewStepDep('');
    setShowAddStep(false);
  };

  const handleToggleStepDependency = (stepId: string, depStepId: string) => {
    if (!activeEntry || stepId === depStepId) return;
    const updated = activeSteps.map((st) => {
      if (st.step_id !== stepId) return st;
      const has = st.depends_on_steps.includes(depStepId);
      return {
        ...st,
        depends_on_steps: has
          ? st.depends_on_steps.filter((d) => d !== depStepId)
          : [...st.depends_on_steps, depStepId],
      };
    });
    saveCustomStepsForItem(activeEntry.item.id, updated);
    setCustomStepsMap(loadCustomStepsMap());
  };

  const handleRemoveStep = (stepId: string) => {
    if (!activeEntry || activeSteps.length <= 1) return;
    const updated = activeSteps
      .filter((s) => s.step_id !== stepId)
      .map((s, idx) => ({
        ...s,
        order: idx + 1,
        depends_on_steps: s.depends_on_steps.filter((d) => d !== stepId),
      }));
    saveCustomStepsForItem(activeEntry.item.id, updated);
    setCustomStepsMap(loadCustomStepsMap());
  };

  const handleResetItemSteps = () => {
    if (!activeEntry) return;
    resetCustomStepsForItem(activeEntry.item.id);
    setCustomStepsMap(loadCustomStepsMap());
  };

  const handleExportItemJson = () => {
    if (!activeEntry) return;
    const payload = {
      schema_version: FOUR_LAYER_BUNDLE.schema_version,
      document: {
        doc_id: activeEntry.doc.doc_id,
        grade: activeEntry.doc.grade,
        kind: activeEntry.doc.kind,
        audit_score_35: activeEntry.doc.audit_score_35,
        qa_flags: activeEntry.doc.qa_flags,
      },
      exercise: {
        ...activeEntry.item,
        steps: activeSteps,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qed-4layer-${activeEntry.item.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="mx-auto max-w-[1440px] px-4 pt-5 sm:px-6">
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-end justify-between gap-4 border-b border-[#E2DDD2] pb-3.5 dark:border-[#242C40]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#17161B] sm:text-2xl dark:text-[#F3F4F6]">
            تفكيك التمارين — البنية رباعية الطبقات (1AP–5AP)
          </h1>
          <p className="mt-0.5 text-xs text-[#64606E] sm:text-sm dark:text-[#94A3B8]">
            الوثيقة الرسمية ← التمرين / الوضعية ← الخطوات الذرية ومخطط الاعتمادية (DAG) ← المهارات والمعالجة
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportItemJson}
          disabled={!activeEntry}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#17161B] hover:border-[#6C22A6] disabled:opacity-40 dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>تصدير تفكيك التمرين JSON</span>
        </button>
      </div>

      {/* Quiet 1-line 4-Layer Telemetry Strip */}
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-[#EFEAE0] pb-3 text-xs text-[#64606E] dark:border-[#1E2436] dark:text-[#94A3B8]">
        <span>
          1. الوثائق:{' '}
          <strong className="font-mono-math text-[#17161B] dark:text-[#F3F4F6]">{stats.docs}</strong>
        </span>
        <span>
          2. التمارين:{' '}
          <strong className="font-mono-math text-[#17161B] dark:text-[#F3F4F6]">{stats.items}</strong>
        </span>
        <span>
          3. الخطوات المفكّكة:{' '}
          <strong className="font-mono-math text-[#6C22A6] dark:text-[#C084FC]">{stats.steps}</strong>
        </span>
        <span>
          تمارين متعددة الخطوات:{' '}
          <strong className="font-mono-math text-[#146C43] dark:text-[#34D399]">
            {stats.multiStepCount}
          </strong>
        </span>
        <span>
          روابط اعتمادية بين الخطوات:{' '}
          <strong className="font-mono-math text-[#17161B] dark:text-[#F3F4F6]">{stats.depCount}</strong>
        </span>
      </div>

      {/* Filter Toolbar */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64606E]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برمز التمرين، المهارة، أو النتيجة..."
            className="h-9 w-full rounded-md border border-[#E2DDD2] bg-[#FFFFFF] pr-9 pl-3 text-xs text-[#17161B] focus:border-[#6C22A6] focus:outline-none dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(['ALL', '1AP', '2AP', '3AP', '4AP', '5AP'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGradeFilter(g)}
              className={`font-mono-math h-9 rounded-md border px-2.5 text-xs font-semibold transition-colors ${
                gradeFilter === g
                  ? 'border-[#6C22A6] bg-[#6C22A6] text-white dark:border-[#B779FF] dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                  : 'border-[#E2DDD2] bg-[#FFFFFF] text-[#17161B] hover:border-[#6C22A6] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#E6E9F0]'
              }`}
            >
              {g === 'ALL' ? 'الكل' : g}
            </button>
          ))}
        </div>

        <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3 text-xs font-medium text-[#17161B] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#E6E9F0]">
          <input
            type="checkbox"
            checked={multiStepOnly}
            onChange={(e) => setMultiStepOnly(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#6C22A6]"
          />
          <span>متعددة الخطوات فقط ({stats.multiStepCount})</span>
        </label>

        <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3 text-xs font-medium text-[#17161B] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#E6E9F0]">
          <input
            type="checkbox"
            checked={flaggedOnly}
            onChange={(e) => setFlaggedOnly(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#B42318]"
          />
          <span>وثائق بها تنبيهات تحكيم</span>
        </label>
      </div>

      {/* Main Split Workbench: Document/Exercise Navigator + 4-Layer Decomposition Canvas */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* Right Pane: 10 Documents -> 48 Exercises Tree */}
        <aside className="max-h-[720px] overflow-y-auto rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] dark:border-[#242C40] dark:bg-[#111624]">
          {filteredDocs.length === 0 ? (
            <p className="p-6 text-center text-xs text-[#64606E]">
              لا توجد تمارين مطابقة لمرشحات البحث الحالية.
            </p>
          ) : (
            <div className="divide-y divide-[#E2DDD2] dark:divide-[#242C40]">
              {filteredDocs.map(({ doc, items }) => (
                <div key={doc.doc_id}>
                  {/* Document Group Header (Layer 1) */}
                  <div className="flex items-center justify-between gap-2 bg-[#FAF8F3] px-3.5 py-2 text-[11px] dark:bg-[#0D1220]">
                    <div className="min-w-0">
                      <span className="font-mono-math ml-1.5 font-bold text-[#6C22A6] dark:text-[#C084FC]">
                        {doc.grade}
                      </span>
                      <span className="font-semibold text-[#17161B] dark:text-[#F3F4F6]">
                        {doc.kind === 'exam' ? 'اختبار ف1' : 'فرض / وقفة ف1'}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {doc.qa_flags.length > 0 && (
                        <AlertTriangle className="h-3.5 w-3.5 text-[#B42318] dark:text-[#F87171]" />
                      )}
                      <span className="font-mono-math font-bold text-[#64606E] dark:text-[#94A3B8]">
                        {doc.audit_score_35}/35
                      </span>
                    </div>
                  </div>

                  {/* Exercises inside Document (Layer 2) */}
                  <div className="divide-y divide-[#EFEAE0] dark:divide-[#1E2436]">
                    {items.map((item) => {
                      const sts = getStepsForItem(item);
                      const isSel = activeEntry?.item.id === item.id;
                      const isMulti = sts.length > 1;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSelectedItemId(item.id);
                            setSelectedStepId(sts[0]?.step_id ?? null);
                            setShowAddStep(false);
                          }}
                          className={`block w-full px-3.5 py-2.5 text-right transition-colors ${
                            isSel
                              ? 'bg-[#6C22A6]/8 dark:bg-[#B779FF]/12'
                              : 'hover:bg-[#FAF8F3] dark:hover:bg-[#171D2E]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono-math font-bold text-[#17161B] dark:text-[#F3F4F6]">
                              {item.id}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {item.points_official != null && (
                                <span className="font-mono-math text-[10px] text-[#64606E]">
                                  {item.points_official} ن
                                </span>
                              )}
                              <span
                                className={`font-mono-math rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  isMulti
                                    ? 'bg-[#146C43]/12 text-[#146C43] dark:bg-[#34D399]/15 dark:text-[#34D399]'
                                    : 'bg-[#EFEAE0] text-[#64606E] dark:bg-[#1E2436] dark:text-[#94A3B8]'
                                }`}
                              >
                                {sts.length} {sts.length === 1 ? 'خطوة' : 'خطوات'}
                              </span>
                            </div>
                          </div>
                          <div className="mt-1 truncate text-xs text-[#64606E] dark:text-[#94A3B8]">
                            {item.skills
                              .map((s) => resolvePrimarySkill(s).labelAr)
                              .join(' · ')}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Left Pane: 4-Layer Decomposition Editorial Sheet (Zero Nested Box-in-Box) */}
        <div className="rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-6 sm:p-7 dark:border-[#242C40] dark:bg-[#111624]">
          {!activeEntry ? (
            <p className="py-12 text-center text-sm text-[#64606E]">
              اختر تمريناً من القائمة اليمنى لعرض تفكيكه رباعي الطبقات.
            </p>
          ) : (
            <div className="space-y-6">
              {/* LAYER 1 & 2 HEADER: Document & Exercise Context */}
              <div className="border-b border-[#E2DDD2] pb-5 dark:border-[#242C40]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64606E] dark:text-[#94A3B8]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-math font-bold text-[#6C22A6] dark:text-[#C084FC]">
                      {activeEntry.item.id}
                    </span>
                    <span>·</span>
                    <span>{GRADE_LABELS_AR[activeEntry.doc.grade] ?? activeEntry.doc.grade}</span>
                    <span>·</span>
                    <span className="font-mono-math">{activeEntry.doc.doc_id}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    {activeEntry.item.points_official != null && (
                      <span className="font-mono-math font-bold text-[#17161B] dark:text-[#F3F4F6]">
                        {activeEntry.item.points_official} نقاط رسمية
                      </span>
                    )}
                    <span className="border border-[#A16207]/40 px-2 py-0.5 text-[11px] font-semibold text-[#A16207] dark:text-[#FBBF24]">
                      {QA_STATE_LABELS_AR[activeEntry.item.gate]}
                    </span>
                  </div>
                </div>

                <h2 className="mt-2 text-xl font-bold text-[#17161B] dark:text-[#F3F4F6]">
                  {formatExerciseTitleAr(activeEntry.doc, activeEntry.item)}
                </h2>

                {activeAuditMeta && (
                  <p className="mt-1 text-xs text-[#64606E] dark:text-[#94A3B8]">
                    المصدر: {activeAuditMeta.sourceAr} · التقييم المرجعي للوثيقة:{' '}
                    <strong className="font-mono-math text-[#17161B] dark:text-[#F3F4F6]">
                      {activeEntry.doc.audit_score_35}/35
                    </strong>
                  </p>
                )}

                {/* Expected Solution Plate */}
                <div className="mt-3 rounded-md border border-[#146C43]/25 bg-[#FAF8F3] px-3.5 py-2.5 text-xs leading-relaxed text-[#17161B] dark:border-[#34D399]/25 dark:bg-[#0D1322] dark:text-[#E6E9F0]">
                  <strong className="text-[#146C43] dark:text-[#34D399]">
                    الإجابة المرجعية (الطبقة 2):{' '}
                  </strong>
                  <MathText text={getItemExpectedClean(activeEntry.item)} />
                </div>

                {/* Human-readable QA Flags if present */}
                {activeEntry.doc.qa_flags.length > 0 && (
                  <div className="mt-3 rounded-md border border-[#B42318]/30 bg-[#B42318]/6 px-3.5 py-2 text-xs text-[#B42318] dark:border-[#F87171]/30 dark:bg-[#B42318]/12 dark:text-[#F87171]">
                    <strong>تنبيهات التحكيم على الوثيقة: </strong>
                    {activeEntry.doc.qa_flags
                      .map((f) => QA_FLAG_LABELS_AR[f] ?? f)
                      .join(' · ')}
                  </div>
                )}
              </div>

              {/* LAYER 3: INTERACTIVE STEP DEPENDENCY DAG + ATOMIC DECOMPOSITION TABLE */}
              <div className="border-b border-[#E2DDD2] pb-6 dark:border-[#242C40]">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">
                      <GitBranch className="h-4 w-4 text-[#6C22A6] dark:text-[#C084FC]" />
                      <span>
                        الطبقة 3 — مخطط تفكيك الخطوات الذرية والاعتمادية ({activeSteps.length}{' '}
                        {activeSteps.length === 1 ? 'خطوة' : 'خطوات'})
                      </span>
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                      يقرأ المخطط من اليمين إلى اليسار؛ السهم يعني أن نجاح الخطوة اللاحقة يعتمد مباشرة على الخطوة السابقة.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isCustomized && (
                      <button
                        type="button"
                        onClick={handleResetItemSteps}
                        className="inline-flex h-8 items-center gap-1 rounded border border-[#E2DDD2] px-2.5 text-[11px] font-medium text-[#64606E] hover:border-[#B42318] hover:text-[#B42318] dark:border-[#242C40]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>استعادة الأصل</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowAddStep((v) => !v)}
                      className="inline-flex h-8 items-center gap-1 rounded bg-[#6C22A6] px-2.5 text-[11px] font-semibold text-white hover:bg-[#571989] dark:bg-[#B779FF] dark:text-[#0A0E1A]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>إضافة خطوة فرعية</span>
                    </button>
                  </div>
                </div>

                {/* Add Step Inline Form */}
                {showAddStep && (
                  <div className="mb-4 grid grid-cols-1 gap-2 border-y border-[#EFEAE0] py-3 sm:grid-cols-3 dark:border-[#1E2436]">
                    <input
                      type="text"
                      value={newStepLabel}
                      onChange={(e) => setNewStepLabel(e.target.value)}
                      placeholder="وصف الخطوة الفرعية (مثال: حساب الباقي)..."
                      className="h-8 rounded border border-[#E2DDD2] bg-[#FAF8F3] px-2.5 text-xs text-[#17161B] dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
                    />
                    <select
                      value={newStepSkill}
                      onChange={(e) => setNewStepSkill(e.target.value)}
                      className="h-8 rounded border border-[#E2DDD2] bg-[#FAF8F3] px-2 text-xs text-[#17161B] dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
                    >
                      <option value="">اختر مهارة الخطوة...</option>
                      {gradeSkillOptions.map(([code, meta]) => (
                        <option key={code} value={code}>
                          {code} — {meta.labelAr}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-2">
                      <select
                        value={newStepDep}
                        onChange={(e) => setNewStepDep(e.target.value)}
                        className="h-8 flex-1 rounded border border-[#E2DDD2] bg-[#FAF8F3] px-2 text-xs text-[#17161B] dark:border-[#242C40] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]"
                      >
                        <option value="">بلا اعتمادية سابقة</option>
                        {activeSteps.map((s) => (
                          <option key={s.step_id} value={s.step_id}>
                            تعتمد على الخطوة {s.order}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddStep}
                        className="h-8 rounded bg-[#146C43] px-3 text-xs font-semibold text-white hover:bg-[#0F5534]"
                      >
                        حفظ
                      </button>
                    </div>
                  </div>
                )}

                {/* Visual DAG */}
                <StepDependencyDagSvg
                  steps={activeSteps}
                  selectedStepId={selectedStepId}
                  onSelectStep={setSelectedStepId}
                />

                {/* Atomic Steps Hairline Table */}
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse text-right text-xs">
                    <thead>
                      <tr className="border-b border-[#E2DDD2] text-[#64606E] dark:border-[#242C40] dark:text-[#94A3B8]">
                        <th className="w-12 py-2 font-semibold">رتبة</th>
                        <th className="w-40 py-2 font-semibold">معرّف الخطوة</th>
                        <th className="py-2 font-semibold">المهارة الذرية المقاسة</th>
                        <th className="w-44 py-2 font-semibold">الاعتمادية (depends_on)</th>
                        <th className="w-28 py-2 text-left font-semibold">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#1E2436]">
                      {activeSteps.map((st) => {
                        const isSel = selectedStepId === st.step_id;
                        const priorSteps = activeSteps.filter((p) => p.order < st.order);
                        return (
                          <tr
                            key={st.step_id}
                            onClick={() => setSelectedStepId(st.step_id)}
                            className={`cursor-pointer transition-colors ${
                              isSel ? 'bg-[#6C22A6]/6 dark:bg-[#B779FF]/10' : ''
                            }`}
                          >
                            <td className="font-mono-math py-3 font-bold text-[#6C22A6] dark:text-[#C084FC]">
                              {st.order}
                            </td>
                            <td className="font-mono-math py-3 text-[11px] text-[#17161B] dark:text-[#E6E9F0]">
                              {st.step_id}
                            </td>
                            <td className="py-3">
                              {st.label_ar && (
                                <div className="font-bold text-[#17161B] dark:text-[#F3F4F6]">
                                  {st.label_ar}
                                </div>
                              )}
                              <div className="space-y-1">
                                {st.step_skills.map((sc) => {
                                  const resolved = resolvePrimarySkill(sc);
                                  return (
                                    <div key={sc} className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-mono-math text-[10px] font-semibold text-[#64606E]">
                                        {sc}
                                      </span>
                                      <span className="font-medium text-[#17161B] dark:text-[#F3F4F6]">
                                        {resolved.labelAr}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </td>
                            <td className="py-3">
                              {priorSteps.length === 0 ? (
                                <span className="text-[11px] text-[#64606E]">خطوة مستقلة (جذر)</span>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {priorSteps.map((p) => {
                                    const linked = st.depends_on_steps.includes(p.step_id);
                                    return (
                                      <button
                                        key={p.step_id}
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleToggleStepDependency(st.step_id, p.step_id);
                                        }}
                                        className={`font-mono-math rounded border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                                          linked
                                            ? 'border-[#146C43] bg-[#146C43]/12 text-[#146C43] dark:border-[#34D399] dark:text-[#34D399]'
                                            : 'border-[#E2DDD2] text-[#64606E] hover:border-[#6C22A6] dark:border-[#242C40]'
                                        }`}
                                        title="انقر لتبديل علاقة الاعتمادية مع هذه الخطوة"
                                      >
                                        {linked ? `✓ بعد خ${p.order}` : `+ ربط بخ${p.order}`}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </td>
                            <td className="py-3 text-left">
                              <div className="inline-flex items-center gap-1.5">
                                {st.step_skills[0] && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const gId = resolvePrimarySkill(st.step_skills[0]).graphSkillId;
                                      onOpenLearningPath(gId);
                                    }}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6C22A6] hover:underline dark:text-[#C084FC]"
                                  >
                                    <span>المسار</span>
                                    <ArrowLeft className="h-3 w-3" />
                                  </button>
                                )}
                                {activeSteps.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRemoveStep(st.step_id);
                                    }}
                                    className="p-1 text-[#64606E] hover:text-[#B42318]"
                                    aria-label="حذف الخطوة"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* LAYER 4: LINKED SKILLS & TARGETED REMEDIATION */}
              <div>
                <h3 className="mb-2.5 text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">
                  الطبقة 4 — الربط بالمنهاج الوطني وخطة المعالجة المرتبطة
                </h3>

                <div className="flex flex-wrap gap-2">
                  {[...new Set([...activeEntry.item.skills, ...activeSteps.flatMap((s) => s.step_skills)])].map(
                    (code) => {
                      const info = resolvePrimarySkill(code);
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => onOpenLearningPath(info.graphSkillId)}
                          className="inline-flex items-center gap-2 rounded border border-[#E2DDD2] px-3 py-1.5 text-xs text-[#17161B] transition-colors hover:border-[#6C22A6] hover:text-[#6C22A6] dark:border-[#242C40] dark:text-[#E6E9F0] dark:hover:border-[#B779FF]"
                        >
                          <span className="font-mono-math font-bold text-[#6C22A6] dark:text-[#C084FC]">
                            {code}
                          </span>
                          <span>{info.labelAr}</span>
                          <ArrowLeft className="h-3.5 w-3.5 opacity-60" />
                        </button>
                      );
                    }
                  )}
                </div>

                {linkedRemediations.length > 0 && (
                  <div className="mt-4 divide-y divide-[#EFEAE0] border-t border-[#EFEAE0] dark:divide-[#1E2436] dark:border-[#1E2436]">
                    {linkedRemediations.map((rem) => (
                      <div key={rem.misconception_id} className="py-3.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono-math font-bold text-[#B42318] dark:text-[#F87171]">
                            {rem.misconception_id}
                          </span>
                          <strong className="text-[#17161B] dark:text-[#F3F4F6]">
                            {rem.title_ar}
                          </strong>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#64606E] dark:text-[#94A3B8]">
                          <strong className="text-[#17161B] dark:text-[#E6E9F0]">
                            المسبار التشخيصي:{' '}
                          </strong>
                          <MathText text={rem.diagnostic_probe.prompt_ar} />
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#64606E] dark:text-[#94A3B8]">
                          <strong className="text-[#146C43] dark:text-[#34D399]">
                            قاعدة القرار:{' '}
                          </strong>
                          <MathText text={rem.diagnostic_probe.decision_rule_ar} />
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
