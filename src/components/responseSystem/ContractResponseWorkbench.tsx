import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { QEDMonogramV2 } from '../QEDBrandMark';
import { MathText } from '../MathText';
import { ResponseRenderer } from './ResponseRenderer';
import {
  QED_COMPONENT_REGISTRY,
  QED_RESPONSE_CONTRACTS,
  QED_SKILL_REGISTRY,
  diagnoseQuestionAttempt,
  evaluateQuestionSubmission,
  type FieldResponseValue,
  type QuestionDiagnosticResult,
  type QuestionEvaluationResult,
  type QuestionFamily,
  type SkillDocumentationStatus,
} from '../../lib/responseSystem';

export interface ContractResponseWorkbenchProps {
  onBack: () => void;
}

type WorkbenchTab = 'questions' | 'skills' | 'components';

const TRACK_ORDER = [
  '1AP', '2AP', '3AP', '4AP', '5AP',
  '1AM', '2AM', '3AM', '4AM',
  '1AS-ST', '2AS-SCI',
  '3AS-SE', '3AS-M', '3AS-TM', '3AS-GE', '3AS-LP',
];

const FAMILY_LABELS_BASE_AR: Record<QuestionFamily | 'all', string> = {
  all: 'الكل',
  arithmetic: 'الحساب',
  algebra: 'الجبر',
  geometry: 'الهندسة',
  graphs_statistics: 'الدوال والإحصاء',
};

const STATUS_LABELS_AR: Record<SkillDocumentationStatus, string> = {
  verified: 'موثّقة',
  inferred: 'مستنتجة',
  pending_review: 'قيد المراجعة',
  rejected: 'مرفوضة',
};

const PRIORITY_LABELS_AR: Record<string, string> = {
  priority_1: 'الأولوية الأولى (مُنفّذة)',
  priority_2: 'الأولوية الثانية (مُنفّذة)',
  priority_3: 'الأولوية الثالثة (عقد جاهز)',
  priority_4: 'الأولوية الرابعة (عقد جاهز)',
  later: 'لاحقة (عقد جاهز)',
};

const DIAG_STATUS_AR: Record<string, string> = {
  likely_mastered: 'إتقان مرجّح',
  concept_mastered_arithmetic_slip: 'المفهوم سليم · زلّة حسابية فقط',
  suspected_gap: 'فجوة مشتبه فيها (تحتاج بند تأكيد)',
  insufficient_evidence: 'دليل غير كافٍ',
};

export const ContractResponseWorkbench: React.FC<ContractResponseWorkbenchProps> = ({ onBack }) => {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('questions');
  const [trackFilter, setTrackFilter] = useState<string>('all');
  const [familyFilter, setFamilyFilter] = useState<QuestionFamily | 'all'>('all');
  const [questionQuery, setQuestionQuery] = useState<string>('');
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>(
    QED_RESPONSE_CONTRACTS.questions[6]?.question_id ?? QED_RESPONSE_CONTRACTS.questions[0].question_id
  );
  const [showModelSolution, setShowModelSolution] = useState(false);

  const [lastEvaluation, setLastEvaluation] = useState<QuestionEvaluationResult | null>(null);
  const [lastDiagnosis, setLastDiagnosis] = useState<QuestionDiagnosticResult | null>(null);

  // Skill registry search & filter
  const [skillQuery, setSkillQuery] = useState('');
  const [skillStatusFilter, setSkillStatusFilter] = useState<SkillDocumentationStatus | 'all'>('all');

  const trackStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of QED_RESPONSE_CONTRACTS.questions) {
      counts.set(q.source_track, (counts.get(q.source_track) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => {
      const ia = TRACK_ORDER.indexOf(a[0]);
      const ib = TRACK_ORDER.indexOf(b[0]);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a[0].localeCompare(b[0]);
    });
  }, []);

  const trackScopedQuestions = useMemo(() => {
    if (trackFilter === 'all') return QED_RESPONSE_CONTRACTS.questions;
    return QED_RESPONSE_CONTRACTS.questions.filter((q) => q.source_track === trackFilter);
  }, [trackFilter]);

  const familyCounts = useMemo(() => {
    const counts: Record<QuestionFamily | 'all', number> = {
      all: trackScopedQuestions.length,
      arithmetic: 0,
      algebra: 0,
      geometry: 0,
      graphs_statistics: 0,
    };
    for (const q of trackScopedQuestions) {
      counts[q.family] += 1;
    }
    return counts;
  }, [trackScopedQuestions]);

  const filteredQuestions = useMemo(() => {
    const query = questionQuery.trim().toLowerCase();
    return trackScopedQuestions.filter((q) => {
      if (familyFilter !== 'all' && q.family !== familyFilter) return false;
      if (!query) return true;
      return (
        q.question_id.toLowerCase().includes(query) ||
        q.source_step_id.toLowerCase().includes(query) ||
        q.source_track.toLowerCase().includes(query) ||
        q.title_ar.toLowerCase().includes(query) ||
        q.measures.some((m) => m.skill_id.toLowerCase().includes(query))
      );
    });
  }, [trackScopedQuestions, familyFilter, questionQuery]);

  const activeQuestion = useMemo(
    () =>
      QED_RESPONSE_CONTRACTS.questions.find((q) => q.question_id === selectedQuestionId) ??
      filteredQuestions[0] ??
      QED_RESPONSE_CONTRACTS.questions[0],
    [selectedQuestionId, filteredQuestions]
  );

  const skillLookup = useMemo(
    () => new Map(QED_SKILL_REGISTRY.skills.map((s) => [s.skill_id, s])),
    []
  );

  const filteredSkills = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    return QED_SKILL_REGISTRY.skills.filter((s) => {
      if (skillStatusFilter !== 'all' && s.documentation_status !== skillStatusFilter) return false;
      if (!q) return true;
      return (
        s.skill_id.toLowerCase().includes(q) ||
        s.name_ar.toLowerCase().includes(q) ||
        s.track.toLowerCase().includes(q) ||
        s.domain_ar.toLowerCase().includes(q)
      );
    });
  }, [skillQuery, skillStatusFilter]);

  const handleSelectQuestion = (questionId: string) => {
    setSelectedQuestionId(questionId);
    setLastEvaluation(null);
    setLastDiagnosis(null);
    setShowModelSolution(false);
  };

  const handleEvaluateSubmission = (fields: Record<string, FieldResponseValue>) => {
    const evalRes = evaluateQuestionSubmission(activeQuestion, fields);
    const diagRes = diagnoseQuestionAttempt(activeQuestion, fields, evalRes);
    setLastEvaluation(evalRes);
    setLastDiagnosis(diagRes);
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#FAF9F6] text-[#14201A]">
      {/* Strict 3-zone top bar following design/DESIGN.md */}
      <header className="sticky top-0 z-30 border-b border-[#DDD9D0] bg-[#FAF9F6]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <div className="shrink-0 whitespace-nowrap">
            <QEDMonogramV2 />
          </div>

          <nav className="flex items-center gap-6 overflow-x-auto text-[14px]">
            {(
              [
                { id: 'questions', label: `عقود الأسئلة (${QED_RESPONSE_CONTRACTS.total_questions})` },
                { id: 'skills', label: `سجل المهارات (${QED_SKILL_REGISTRY.stats.total_skills})` },
                { id: 'components', label: `عقود المكونات (${QED_COMPONENT_REGISTRY.total_components})` },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex h-14 items-center whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'font-bold text-[#14201A]' : 'font-medium text-[#5C655F] hover:text-[#14201A]'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[#1F6F80]" />
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center gap-1.5 text-[14px] font-medium text-[#5C655F] hover:text-[#14201A] whitespace-nowrap shrink-0"
          >
            <ArrowRight className="h-4 w-4" />
            الرئيسية
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* ================================================================
            TAB 1: 12 REAL CONTRACT-DRIVEN QUESTIONS + EVALUATION & DIAGNOSIS
           ================================================================ */}
        {activeTab === 'questions' && (
          <div className="space-y-6">
            <div className="space-y-2 border-b border-[#DDD9D0] pb-5">
              <h1 className="text-[24px] font-bold tracking-tight text-[#14201A]">
                محرك عقود الإجابة والتقييم والتشخيص
              </h1>
              <p className="max-w-3xl text-[15px] leading-relaxed text-[#5C655F]">
                المهارة لا تختار واجهة الإجابة مباشرة؛ السؤال يحدد عقد الإجابة ومكوّناته وقواعد
                تقييمه. جرّب سؤالي طالس (<span dir="ltr">Q-GEO-01</span> و{' '}
                <span dir="ltr">Q-GEO-02</span>) لترى نفس المهارة{' '}
                <span dir="ltr" className="font-mono text-[#14201A]">4AM-004</span> بعقدين مختلفين.
              </p>

              {/* Level / Track selector across all 16 active levels (1AP–3AS) */}
              <div className="space-y-2.5 pt-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTrackFilter('all')}
                    className={`min-h-[40px] rounded-lg px-3 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      trackFilter === 'all'
                        ? 'bg-[#1F6F80] text-white'
                        : 'border border-[#DDD9D0] bg-white text-[#14201A] hover:bg-[#EBE5DC]'
                    }`}
                  >
                    كل المستويات ({QED_RESPONSE_CONTRACTS.total_questions})
                  </button>
                  {trackStats.map(([tr, count]) => {
                    const active = trackFilter === tr;
                    return (
                      <button
                        key={tr}
                        type="button"
                        onClick={() => {
                          setTrackFilter(tr);
                          const firstInTrack = QED_RESPONSE_CONTRACTS.questions.find(
                            (q) => q.source_track === tr
                          );
                          if (firstInTrack) handleSelectQuestion(firstInTrack.question_id);
                        }}
                        dir="ltr"
                        className={`min-h-[40px] rounded-lg px-2.5 text-[12.5px] font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#1F6F80] text-white'
                            : 'border border-[#DDD9D0] bg-white text-[#14201A] hover:bg-[#EBE5DC]'
                        }`}
                      >
                        {tr} ({count})
                      </button>
                    );
                  })}
                </div>

                {/* Family filter + search */}
                <div className="flex flex-wrap items-center gap-2">
                  {(['all', 'arithmetic', 'algebra', 'geometry', 'graphs_statistics'] as const).map(
                    (fam) => {
                      const active = familyFilter === fam;
                      return (
                        <button
                          key={fam}
                          type="button"
                          onClick={() => setFamilyFilter(fam)}
                          className={`min-h-[40px] rounded-lg px-3.5 text-[13.5px] font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-[#14201A] text-white'
                              : 'border border-[#DDD9D0] bg-white text-[#14201A] hover:bg-[#EBE5DC]'
                          }`}
                        >
                          {FAMILY_LABELS_BASE_AR[fam]} ({familyCounts[fam]})
                        </button>
                      );
                    }
                  )}
                  <input
                    type="search"
                    value={questionQuery}
                    onChange={(e) => setQuestionQuery(e.target.value)}
                    placeholder="ابحث بالمعرّف أو المهارة أو العنوان..."
                    className="min-h-[40px] flex-1 min-w-[200px] rounded-lg border border-[#DDD9D0] bg-white px-3 text-[13.5px] text-[#14201A] placeholder:text-[#848C87] focus:border-[#1F6F80] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
              {/* Left rail: scrollable contract list */}
              <aside className="space-y-2 rounded-xl border border-[#DDD9D0] bg-white p-3">
                <p className="px-2 py-1 text-[12.5px] font-semibold text-[#5C655F] tabular-nums">
                  الأسئلة المطابقة ({filteredQuestions.length})
                </p>
                <div className="max-h-[68vh] space-y-1.5 overflow-y-auto pl-1">
                  {filteredQuestions.map((q) => {
                    const selected = q.question_id === activeQuestion.question_id;
                    const primarySkill = q.measures[0]?.skill_id ?? '';
                    const compNames = q.response_contract.fields.map((f) => f.component).join(' + ');
                    return (
                      <button
                        key={q.question_id}
                        type="button"
                        onClick={() => handleSelectQuestion(q.question_id)}
                        className={`w-full rounded-lg border px-3.5 py-3 text-right transition-colors ${
                          selected
                            ? 'border-[#1F6F80] bg-[#EBE5DC]'
                            : 'border-transparent bg-transparent hover:border-[#DDD9D0] hover:bg-[#FAF9F6]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[12px] text-[#5C655F]">
                          <span dir="ltr" className="font-mono font-semibold text-[#1F6F80]">
                            {q.question_id} · {q.source_track} · {primarySkill}
                          </span>
                          <span>{q.action_verb_ar}</span>
                        </div>
                        <p className="mt-1 text-[13.5px] font-semibold leading-snug text-[#14201A]">
                          <MathText text={q.title_ar} inlineOnly />
                        </p>
                        <p dir="ltr" className="mt-1 truncate font-mono text-[11.5px] text-[#5C655F]">
                          {compNames}
                        </p>
                      </button>
                    );
                  })}
                  {filteredQuestions.length === 0 && (
                    <p className="px-3 py-6 text-center text-[13px] text-[#5C655F]">
                      لا توجد أسئلة مطابقة للتصفية الحالية.
                    </p>
                  )}
                </div>
              </aside>

              {/* Main stage: Question + Dynamic ResponseRenderer + Live Evaluation & Diagnostic */}
              <div className="space-y-6">
                {/* Question Card */}
                <article className="rounded-xl border border-[#DDD9D0] bg-white p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#5C655F]">
                    <span>
                      <span dir="ltr" className="font-mono font-semibold text-[#14201A]">
                        {activeQuestion.question_id}
                      </span>{' '}
                      · البند المصدري:{' '}
                      <span dir="ltr" className="font-mono">
                        {activeQuestion.source_step_id}
                      </span>{' '}
                      · المستوى: {activeQuestion.source_track}
                    </span>
                    <span className="tabular-nums">
                      النقاط: {activeQuestion.evaluation_rules.total_points}
                    </span>
                  </div>

                  <h2 className="text-[20px] font-bold text-[#14201A]">
                    <MathText text={activeQuestion.title_ar} inlineOnly />
                  </h2>

                  <div className="text-[16px] leading-[1.9] text-[#14201A]">
                    <MathText text={activeQuestion.statement_ar} />
                  </div>

                  {/* Measured skills metadata (unboxed clean prose) */}
                  <div className="border-t border-[#DDD9D0] pt-3 text-[13px] text-[#5C655F] space-y-1">
                    {activeQuestion.measures.map((m) => {
                      const sk = skillLookup.get(m.skill_id);
                      return (
                        <p key={m.skill_id}>
                          المهارة المقاسة:{' '}
                          <span dir="ltr" className="font-mono font-semibold text-[#14201A]">
                            {m.skill_id}
                          </span>{' '}
                          — <MathText text={sk?.name_ar ?? m.note_ar ?? ''} inlineOnly />
                        </p>
                      );
                    })}
                  </div>
                </article>

                {/* Dynamic Contract-Driven Renderer */}
                <ResponseRenderer
                  question={activeQuestion}
                  onSubmit={handleEvaluateSubmission}
                  onReset={() => {
                    setLastEvaluation(null);
                    setLastDiagnosis(null);
                  }}
                />

                {/* Evaluation + Diagnostic Results */}
                {lastEvaluation && lastDiagnosis && (
                  <section className="rounded-xl border border-[#DDD9D0] bg-white p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD9D0] pb-4">
                      <div className="flex items-center gap-2.5">
                        {lastEvaluation.overall_status === 'correct' ? (
                          <CheckCircle2 className="h-5 w-5 text-[#228055]" />
                        ) : lastEvaluation.overall_status === 'partial_credit' ? (
                          <AlertTriangle className="h-5 w-5 text-[#1F6F80]" />
                        ) : (
                          <XCircle className="h-5 w-5 text-[#C8372D]" />
                        )}
                        <h3 className="text-[18px] font-bold text-[#14201A]">
                          نتيجة التقييم والتشخيص
                        </h3>
                      </div>

                      <div className="text-[16px] font-bold tabular-nums text-[#14201A]">
                        {lastEvaluation.earned_points} / {lastEvaluation.max_points}
                      </div>
                    </div>

                    {/* Layer 5: Per-field Evaluation breakdown */}
                    <div className="space-y-2.5">
                      <h4 className="text-[14px] font-bold text-[#14201A]">
                        1. التقييم التفصيلي حسب الحقل (مع النقاط الجزئية والتكافؤ الرياضي)
                      </h4>
                      <div className="divide-y divide-[#DDD9D0] rounded-lg border border-[#DDD9D0] bg-[#FAF9F6]">
                        {lastEvaluation.field_outcomes.map((out) => (
                          <div
                            key={out.field_id}
                            className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 text-[14px]"
                          >
                            <div className="space-y-0.5">
                              <p className="font-semibold text-[#14201A]">
                                <span dir="ltr" className="font-mono text-[13px] text-[#5C655F]">
                                  {out.field_id}
                                </span>{' '}
                                · <MathText text={out.feedback_ar} inlineOnly />
                              </p>
                              {out.equivalence_used && (
                                <p className="text-[12.5px] text-[#228055]">
                                  طريقة التحقق: <span dir="ltr">{out.equivalence_used}</span>
                                </p>
                              )}
                            </div>
                            <span className="font-semibold tabular-nums text-[#14201A] shrink-0">
                              {out.earned_points} / {out.max_points}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Layer 6: Diagnostic Assessment */}
                    <div className="space-y-2.5">
                      <h4 className="text-[14px] font-bold text-[#14201A]">
                        2. المخرجات التشخيصية وفصل المفهوم عن خطأ الحساب
                      </h4>
                      <p className="text-[14.5px] leading-relaxed text-[#14201A]">
                        <MathText text={lastDiagnosis.summary_ar} />
                      </p>

                      <div className="space-y-2">
                        {lastDiagnosis.skill_assessments.map((sa) => (
                          <div
                            key={sa.skill_id}
                            className="rounded-lg border border-[#DDD9D0] bg-[#FAF9F6] px-4 py-3 text-[14px] space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span dir="ltr" className="font-mono font-semibold text-[#14201A]">
                                {sa.skill_id}
                              </span>
                              <span
                                className={`font-semibold ${
                                  sa.status === 'likely_mastered'
                                    ? 'text-[#228055]'
                                    : sa.status === 'concept_mastered_arithmetic_slip'
                                      ? 'text-[#1F6F80]'
                                      : 'text-[#C8372D]'
                                }`}
                              >
                                {DIAG_STATUS_AR[sa.status] ?? sa.status}
                              </span>
                            </div>
                            <p className="text-[13.5px] text-[#5C655F]">
                              <MathText text={sa.note_ar} inlineOnly />
                            </p>
                          </div>
                        ))}
                      </div>

                      {lastDiagnosis.observed_misconceptions.length > 0 && (
                        <div className="rounded-lg border border-[#C8372D]/40 bg-[#FFF8F7] p-4 space-y-2">
                          <p className="text-[14px] font-bold text-[#C8372D]">
                            تصورات خاطئة موثّقة تم رصدها
                          </p>
                          {lastDiagnosis.observed_misconceptions.map((mc) => (
                            <div key={mc.rule_id} className="space-y-1 text-[13.5px]">
                              <p className="font-semibold text-[#14201A]">
                                <span dir="ltr" className="font-mono text-[#C8372D]">
                                  {mc.misconception_id}
                                </span>{' '}
                                · <MathText text={mc.label_ar} inlineOnly />
                              </p>
                              <p className="text-[#5C655F]">
                                <MathText text={mc.description_ar} inlineOnly />
                              </p>
                              <p className="text-[#14201A]">
                                التوجيه العلاجي: <MathText text={mc.remediation_hint_ar} inlineOnly />
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Optional Model Solution toggle */}
                    <div className="border-t border-[#DDD9D0] pt-3">
                      <button
                        type="button"
                        onClick={() => setShowModelSolution((v) => !v)}
                        className="text-[14px] font-semibold text-[#1F6F80] hover:underline"
                      >
                        {showModelSolution ? 'إخفاء الحل النموذجي' : 'عرض الحل النموذجي المرجعي'}
                      </button>
                      {showModelSolution && (
                        <div className="mt-3 rounded-lg border border-[#DDD9D0] bg-[#FAF9F6] p-4 text-[14.5px] leading-relaxed text-[#14201A]">
                          <MathText text={activeQuestion.model_solution_ar} />
                        </div>
                      )}
                    </div>
                  </section>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================
            TAB 2: SKILL REGISTRY (314 REAL SKILLS FROM diagnostic_runner.json)
           ================================================================ */}
        {activeTab === 'skills' && (
          <div className="space-y-5">
            <div className="space-y-2 border-b border-[#DDD9D0] pb-5">
              <h1 className="text-[24px] font-bold text-[#14201A]">
                جرد المهارات الحقيقية ({QED_SKILL_REGISTRY.stats.total_skills} مهارة)
              </h1>
              <p className="text-[14.5px] text-[#5C655F] tabular-nums">
                مستخرج مباشرة من <span dir="ltr" className="font-mono">diagnostic_runner.json</span> ·
                موثّقة: {QED_SKILL_REGISTRY.stats.by_status.verified} · مستنتجة:{' '}
                {QED_SKILL_REGISTRY.stats.by_status.inferred} · قيد المراجعة:{' '}
                {QED_SKILL_REGISTRY.stats.by_status.pending_review} · مرفوضة:{' '}
                {QED_SKILL_REGISTRY.stats.by_status.rejected}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <input
                  type="search"
                  value={skillQuery}
                  onChange={(e) => setSkillQuery(e.target.value)}
                  placeholder="ابحث برمز المهارة (مثل 4AM-004) أو الاسم أو المستوى..."
                  className="min-h-[44px] flex-1 min-w-[240px] rounded-lg border border-[#DDD9D0] bg-white px-3.5 text-[14px] text-[#14201A] focus:border-[#1F6F80] focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'verified', 'inferred', 'pending_review'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSkillStatusFilter(st)}
                      className={`min-h-[44px] rounded-lg px-3 text-[13px] font-medium whitespace-nowrap shrink-0 ${
                        skillStatusFilter === st
                          ? 'bg-[#14201A] text-white'
                          : 'border border-[#DDD9D0] bg-white text-[#14201A] hover:bg-[#EBE5DC]'
                      }`}
                    >
                      {st === 'all' ? 'الكل' : STATUS_LABELS_AR[st]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#DDD9D0] bg-white">
              <table className="w-full border-collapse text-right text-[14px]">
                <thead>
                  <tr className="border-b border-[#DDD9D0] bg-[#FAF9F6] text-[13px] text-[#5C655F]">
                    <th className="px-4 py-3 font-semibold">المعرّف</th>
                    <th className="px-4 py-3 font-semibold">المستوى</th>
                    <th className="px-4 py-3 font-semibold">المهارة والمجال</th>
                    <th className="px-4 py-3 font-semibold">المتطلبات القبلية</th>
                    <th className="px-4 py-3 font-semibold">الدليل والحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDD9D0]">
                  {filteredSkills.slice(0, 80).map((sk) => (
                    <tr key={sk.skill_id} className="align-top hover:bg-[#FAF9F6]">
                      <td className="px-4 py-3 font-mono text-[13px] font-semibold text-[#1F6F80] whitespace-nowrap" dir="ltr">
                        {sk.skill_id}
                      </td>
                      <td className="px-4 py-3 text-[13px] font-medium whitespace-nowrap">
                        {sk.track} · و{sk.unit}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#14201A]">
                          <MathText text={sk.name_ar} inlineOnly />
                        </p>
                        <p className="mt-0.5 text-[12.5px] text-[#5C655F]">{sk.domain_ar}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[12.5px] text-[#5C655F]" dir="ltr">
                        {sk.prerequisites.length > 0 ? sk.prerequisites.join(', ') : '—'}
                      </td>
                      <td className="px-4 py-3 text-[13px] whitespace-nowrap tabular-nums">
                        <span
                          className={`font-semibold ${
                            sk.documentation_status === 'verified'
                              ? 'text-[#228055]'
                              : sk.documentation_status === 'inferred'
                                ? 'text-[#1F6F80]'
                                : 'text-[#5C655F]'
                          }`}
                        >
                          {STATUS_LABELS_AR[sk.documentation_status]}
                        </span>
                        <span className="text-[#5C655F]">
                          {' '}
                          · {sk.linked_exam_step_ids.length} خطوة
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredSkills.length > 80 && (
              <p className="text-[13px] text-[#5C655F] tabular-nums">
                عرض أول 80 مهارة من أصل {filteredSkills.length} مطابقة للبحث.
              </p>
            )}
          </div>
        )}

        {/* ================================================================
            TAB 3: 14 INPUT COMPONENT CONTRACTS
           ================================================================ */}
        {activeTab === 'components' && (
          <div className="space-y-6">
            <div className="space-y-2 border-b border-[#DDD9D0] pb-5">
              <h1 className="text-[24px] font-bold text-[#14201A]">
                مكتبة عقود مكونات الإدخال ({QED_COMPONENT_REGISTRY.total_components} مكوناً)
              </h1>
              <p className="max-w-3xl text-[14.5px] leading-relaxed text-[#5C655F]">
                {QED_COMPONENT_REGISTRY.architectural_note_ar}
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {QED_COMPONENT_REGISTRY.components.map((comp) => (
                <article
                  key={comp.component_id}
                  className="rounded-xl border border-[#DDD9D0] bg-white p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="text-[16px] font-bold text-[#14201A]">
                      {comp.display_name_ar}{' '}
                      <span dir="ltr" className="font-mono text-[13px] font-medium text-[#5C655F]">
                        ({comp.component_id})
                      </span>
                    </h2>
                    <span
                      className={`text-[12.5px] font-semibold ${
                        comp.implementation_status === 'implemented'
                          ? 'text-[#228055]'
                          : 'text-[#5C655F]'
                      }`}
                    >
                      {PRIORITY_LABELS_AR[comp.priority]}
                    </span>
                  </div>

                  <p className="text-[14px] leading-relaxed text-[#5C655F]">{comp.summary_ar}</p>

                  <div className="border-t border-[#DDD9D0] pt-3 text-[13px] space-y-1.5 text-[#14201A]">
                    <p>
                      <span className="font-semibold text-[#5C655F]">مخطط المخرجات: </span>
                      <span dir="ltr" className="font-mono">
                        {comp.output_schema.schema_id}
                      </span>{' '}
                      ({comp.evaluation_readability.canonical_output_type})
                    </p>
                    <p>
                      <span className="font-semibold text-[#5C655F]">الحالات غير الصالحة: </span>
                      {comp.invalid_states.map((st) => st.code).join(' · ')}
                    </p>
                    <p className="tabular-nums">
                      <span className="font-semibold text-[#5C655F]">إتاحة الوصول: </span>
                      اللمس والهاتف ولوحة المفاتيح · هدف لمس ≥{' '}
                      {comp.accessibility_and_input.min_touch_target_px}px
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
