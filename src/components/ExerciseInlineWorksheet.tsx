import React, { useEffect, useMemo, useState } from 'react';
import {
  extractExerciseStructure,
  ParsedExerciseStructure,
  SubQuestionPrompt,
} from '../lib/examLineFormatter';
import {
  analyzeQuestionWorkspace,
  AdaptiveWorkspaceProfile,
} from '../lib/geoWorkspaceProfile';
import { detectGeoContext, GeoDetection, GeoGraphFigure } from './GeoGraphFigure';
import {
  DRAW_TAB_LABEL,
  EMPTY_GEO_DRAWING,
  GeoDrawingSnapshot,
  GeoGraphPad,
  hasGeoDrawingContent,
} from './GeoGraphPad';
import { KeypadLevel, MathAnswerInput } from './MathAnswerInput';
import { MathText } from './MathText';

/* =========================================================================
   Inline Per-Sub-Question Exam Worksheet (1AP – 3AS)
   Places each answer workspace (math keypad, Arabic proof sheet, AND
   question-adaptive geometry/graphing studio) directly underneath EACH
   sub-question instead of forcing the student to scroll to the end of
   the whole exercise.
   ========================================================================= */

export function composeSubAnswers(
  structure: ParsedExerciseStructure,
  subAnswers: Record<string, string>
): string {
  if (!structure.isMultiPart) {
    const id = structure.subQuestions[0]?.id ?? 'q-0';
    return (subAnswers[id] ?? '').trim();
  }
  const parts: string[] = [];
  for (const sq of structure.subQuestions) {
    const raw = (subAnswers[sq.id] ?? '').trim();
    if (!raw) continue;
    const prefix = sq.marker ? `${sq.marker} ` : '';
    const lines = raw.split('\n');
    if (lines.length === 1) {
      parts.push(`${prefix}${lines[0]}`);
    } else {
      parts.push(`${prefix}${lines[0]}\n${lines.slice(1).join('\n')}`);
    }
  }
  return parts.join('\n');
}

export function hasAnySubDrawing(subDrawings: Record<string, GeoDrawingSnapshot>): boolean {
  return Object.values(subDrawings).some((d) => hasGeoDrawingContent(d));
}

const CSS = `
.ws{display:flex;flex-direction:column;gap:0}
.ws-intro{padding:14px 18px;border:1px solid var(--border,#D9E0DC);border-top:2px solid var(--ink,#141C1A);
  border-radius:3px;background:var(--sheet,#fff);font-size:17.5px;line-height:1.9}
.ws-part-h{margin-top:18px;padding:7px 2px 6px;font-family:'Alexandria',sans-serif;font-size:15px;font-weight:700;
  color:var(--ink,#141C1A);border-bottom:1.5px solid var(--ink,#141C1A)}
.ws-list{display:flex;flex-direction:column;margin-top:14px;border:1px solid var(--border,#D9E0DC);
  border-top:2px solid var(--ink,#141C1A);border-radius:3px;background:var(--sheet,#fff);overflow:hidden}
.ws-sq{padding:16px 18px;border-bottom:1px solid var(--border,#D9E0DC);transition:background-color 120ms ease}
.ws-sq:last-child{border-bottom:none}
.ws-sq.is-active{background:color-mix(in srgb,var(--teal,#9B27E0) 2.5%,var(--sheet,#fff))}
.ws-sq-head{display:flex;align-items:baseline;gap:10px;font-size:17.5px;line-height:1.85;color:var(--ink,#141C1A)}
.ws-sq-mark{flex:none;min-width:30px;font-family:'Alexandria',sans-serif;font-size:15.5px;font-weight:700;
  color:var(--teal,#9B27E0);font-variant-numeric:tabular-nums}
.ws-sq-body{flex:1;min-width:0}
.ws-sq-items{margin-top:6px;padding-right:18px;display:flex;flex-direction:column;gap:4px;font-size:16.5px}
.ws-sq-item{display:flex;align-items:baseline;gap:8px}
.ws-sq-bullet{color:var(--muted,#4D5D57);font-weight:700}

/* Compact inline answer slot directly under each inactive sub-question */
.ws-slot{margin-top:10px;margin-right:36px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;
  padding:10px 14px;border:1px dashed var(--border-strong,#B6C2BC);border-radius:3px;background:var(--band,#F3F5F2);
  cursor:pointer;text-align:right;transition:border-color 120ms ease,background-color 120ms ease}
.ws-slot:hover{border-color:var(--teal,#9B27E0);background:color-mix(in srgb,var(--teal,#9B27E0) 5%,var(--sheet,#fff))}
.ws-slot.has-val{border-style:solid;border-color:color-mix(in srgb,var(--teal,#9B27E0) 48%,var(--border-strong,#B6C2BC));
  background:var(--sheet,#fff)}
.ws-slot-main{flex:1;min-width:180px;display:flex;flex-direction:column;gap:3px}
.ws-slot-phd{font-size:14.5px;color:var(--muted,#4D5D57)}
.ws-slot-val{font-size:16px;color:var(--blue,#164E9F);font-weight:600;line-height:1.6}
.ws-slot-meta{font-family:'Alexandria',sans-serif;font-size:12px;font-weight:600;color:var(--teal,#9B27E0)}
.ws-slot-acts{display:inline-flex;align-items:center;gap:6px;flex:none}
.ws-mini-btn{min-height:32px;padding:0 11px;border:1px solid var(--border-strong,#B6C2BC);border-radius:3px;
  background:var(--sheet,#fff);color:var(--ink,#141C1A);font-family:'Alexandria',sans-serif;font-size:12px;font-weight:600;
  white-space:nowrap;cursor:pointer;transition:border-color 110ms ease,color 110ms ease,background-color 110ms ease}
.ws-mini-btn:hover{border-color:var(--teal,#9B27E0);color:var(--teal,#9B27E0)}
.ws-mini-btn.draw{border-color:color-mix(in srgb,var(--teal,#9B27E0) 55%,var(--border-strong,#B6C2BC));color:var(--teal,#9B27E0)}

/* Expanded inline answer box right under the active sub-question */
.ws-editor{margin-top:12px;padding-top:12px;border-top:1px dotted var(--border-strong,#B6C2BC)}
.ws-editor-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-top:10px}
.ws-next-sq{min-height:36px;padding:0 14px;border:1px solid var(--teal,#9B27E0);border-radius:3px;
  background:color-mix(in srgb,var(--teal,#9B27E0) 8%,var(--sheet,#fff));color:var(--teal,#9B27E0);
  font-family:'Alexandria',sans-serif;font-size:13px;font-weight:600;cursor:pointer;transition:background-color 110ms ease,color 110ms ease}
.ws-next-sq:hover{background:var(--teal,#9B27E0);color:var(--teal-ink,#FDFCF9)}
.ws-progress-meta{font-family:'Alexandria',sans-serif;font-size:12.5px;color:var(--muted,#4D5D57);font-variant-numeric:tabular-nums}

/* Read-only student answer preview under each sub-question (rubric/review phases) */
.ws-ro-ans{margin-top:8px;margin-right:36px;padding:8px 12px;border:1px solid var(--border,#D9E0DC);border-radius:3px;
  background:var(--band,#F3F5F2);font-size:15.5px;color:var(--blue,#164E9F)}

@media(max-width:640px){
  .ws-sq{padding:14px 12px}
  .ws-slot,.ws-ro-ans{margin-right:0}
}
`;

let styled = false;
function ensureStyle() {
  if (styled || typeof document === 'undefined') return;
  if (!document.getElementById('qed-worksheet-css')) {
    const el = document.createElement('style');
    el.id = 'qed-worksheet-css';
    el.textContent = CSS;
    document.head.appendChild(el);
  }
  styled = true;
}

interface ExerciseInlineWorksheetProps {
  /** Unique key per exercise/question so active sub-question resets cleanly */
  exerciseKey: string;
  statementAr: string;
  domainAr: string;
  track?: string;
  hasFigure?: boolean;
  actionVerbAr?: string;
  level: KeypadLevel;
  /** Whether the student can currently type/draw inline under each sub-question */
  interactive: boolean;
  subAnswers: Record<string, string>;
  onSubAnswerChange: (subId: string, nextValue: string) => void;
  subDrawings: Record<string, GeoDrawingSnapshot>;
  onSubDrawingChange: (subId: string, nextDrawing: GeoDrawingSnapshot) => void;
  onSubmitExercise?: () => void;
  onPaper?: () => void;
  /** Optional external trigger (e.g., from figure button) to jump to drawing mode */
  externalOpenDrawCount?: number;
}

export const ExerciseInlineWorksheet: React.FC<ExerciseInlineWorksheetProps> = ({
  exerciseKey,
  statementAr,
  domainAr,
  track,
  hasFigure = false,
  actionVerbAr = '',
  level,
  interactive,
  subAnswers,
  onSubAnswerChange,
  subDrawings,
  onSubDrawingChange,
  onSubmitExercise,
  onPaper,
  externalOpenDrawCount = 0,
}) => {
  ensureStyle();

  const structure = useMemo(() => extractExerciseStructure(statementAr), [statementAr]);

  const domainHint = useMemo(
    () =>
      /هندسة|أشكال|فضاء/.test(domainAr)
        ? 'GEO'
        : /دوال|معطيات|إحصاء|احتمال/.test(domainAr)
          ? 'DAT'
          : undefined,
    [domainAr]
  );

  // Exercise-level geometric/visual detection (for the shared figure at top)
  const exerciseDetection: GeoDetection = useMemo(
    () => detectGeoContext(statementAr, domainHint, hasFigure, actionVerbAr),
    [statementAr, domainHint, hasFigure, actionVerbAr]
  );

  const sharedIntroText = useMemo(
    () => structure.introLines.map((l) => l.text).join(' '),
    [structure.introLines]
  );

  // Per-sub-question adaptive workspace profiles
  const subProfiles = useMemo(() => {
    const map: Record<string, { detection: GeoDetection; profile: AdaptiveWorkspaceProfile }> = {};
    for (const sq of structure.subQuestions) {
      const combinedText = [sharedIntroText, sq.text, ...sq.items].filter(Boolean).join('\n');
      const det = detectGeoContext(combinedText, domainHint, hasFigure, actionVerbAr);
      const prof = analyzeQuestionWorkspace({
        statementAr: combinedText,
        domainAr,
        track,
        hasFigure,
        actionVerbAr,
        detection: det,
      });
      map[sq.id] = { detection: det, profile: prof };
    }
    return map;
  }, [structure.subQuestions, sharedIntroText, domainHint, hasFigure, actionVerbAr, domainAr, track]);

  const [activeSubId, setActiveSubId] = useState<string>(
    structure.subQuestions[0]?.id ?? 'q-0'
  );
  const [drawSignals, setDrawSignals] = useState<Record<string, number>>({});

  useEffect(() => {
    setActiveSubId(structure.subQuestions[0]?.id ?? 'q-0');
    setDrawSignals({});
  }, [exerciseKey, structure.subQuestions]);

  // If external trigger fires, open drawing on the most drawing-relevant sub-question (or active one)
  useEffect(() => {
    if (externalOpenDrawCount <= 0) return;
    const drawingSq =
      structure.subQuestions.find((sq) => sq.id === activeSubId && subProfiles[sq.id]?.profile.isDrawingFocused) ??
      structure.subQuestions.find((sq) => subProfiles[sq.id]?.profile.isDrawingFocused) ??
      structure.subQuestions[0];
    if (drawingSq) {
      setActiveSubId(drawingSq.id);
      setDrawSignals((prev) => ({ ...prev, [drawingSq.id]: (prev[drawingSq.id] ?? 0) + 1 }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalOpenDrawCount]);

  const openDrawingForSub = (subId: string) => {
    setActiveSubId(subId);
    setDrawSignals((prev) => ({ ...prev, [subId]: (prev[subId] ?? 0) + 1 }));
  };

  const handleOpenFigureDrawing = () => {
    const drawingSq =
      structure.subQuestions.find((sq) => sq.id === activeSubId && subProfiles[sq.id]?.profile.isDrawingFocused) ??
      structure.subQuestions.find((sq) => subProfiles[sq.id]?.profile.isDrawingFocused) ??
      structure.subQuestions[0];
    if (drawingSq) {
      openDrawingForSub(drawingSq.id);
    }
  };

  const getDrawingForSub = (sq: SubQuestionPrompt): GeoDrawingSnapshot => {
    const existing = subDrawings[sq.id];
    if (existing) return existing;
    const recBoard = subProfiles[sq.id]?.profile.recommendedBoard ?? 'plane';
    return { ...EMPTY_GEO_DRAWING, board: recBoard };
  };

  const answeredCount = structure.subQuestions.filter(
    (sq) => (subAnswers[sq.id] ?? '').trim().length > 0 || hasGeoDrawingContent(subDrawings[sq.id])
  ).length;

  return (
    <div className="ws">
      {/* Shared Exercise Givens / Context (only when multi-part has an intro block) */}
      {structure.introLines.length > 0 && (
        <div className="ws-intro">
          {structure.introLines.map((ln, idx) => (
            <div key={idx} style={{ marginTop: idx > 0 ? 6 : 0 }}>
              <MathText text={ln.text} />
            </div>
          ))}
        </div>
      )}

      {/* Shared Exercise Figure / Schematic / Function Graph */}
      <GeoGraphFigure
        detection={exerciseDetection}
        hasFigure={hasFigure}
        canDrawNow={interactive}
        onOpenDrawing={interactive ? handleOpenFigureDrawing : undefined}
      />

      {/* Multi-part progress helper */}
      {interactive && structure.isMultiPart && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            marginTop: 14,
          }}
        >
          <span className="ws-progress-meta">
            أجب تحت كل سؤال فرعي مباشرة — ({answeredCount} من {structure.subQuestions.length})
          </span>
        </div>
      )}

      {/* Sub-Questions List — Each with its own inline answer workspace directly below it */}
      <div className="ws-list">
        {structure.subQuestions.map((sq, idx) => {
          const isActive = interactive && (activeSubId === sq.id || !structure.isMultiPart);
          const ansVal = subAnswers[sq.id] ?? '';
          const drawingVal = getDrawingForSub(sq);
          const hasDraw = hasGeoDrawingContent(drawingVal);
          const hasAnyAns = ansVal.trim().length > 0 || hasDraw;
          const sqMeta = subProfiles[sq.id];
          const sqProfile = sqMeta?.profile ?? null;
          const sqDetection = sqMeta?.detection ?? exerciseDetection;
          const nextSq = structure.subQuestions[idx + 1];

          return (
            <React.Fragment key={sq.id}>
              {sq.partHeading && (
                <div className="ws-part-h" style={{ paddingRight: 18, paddingLeft: 18 }}>
                  <MathText text={sq.partHeading} />
                </div>
              )}

              <div className={`ws-sq${isActive && structure.isMultiPart ? ' is-active' : ''}`}>
                {/* Sub-question prompt */}
                <div className="ws-sq-head">
                  {sq.marker && <span className="ws-sq-mark">{sq.marker}</span>}
                  <div className="ws-sq-body">
                    <MathText text={sq.text} />
                    {sq.items.length > 0 && (
                      <div className="ws-sq-items">
                        {sq.items.map((it, iIdx) => (
                          <div key={iIdx} className="ws-sq-item">
                            <span className="ws-sq-bullet" aria-hidden="true">•</span>
                            <MathText text={it} inlineOnly />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* INTERACTIVE MODE: Inline Answer Workspace right beneath this sub-question */}
                {interactive && isActive && (
                  <div className="ws-editor">
                    <MathAnswerInput
                      key={`${exerciseKey}-${sq.id}`}
                      value={ansVal}
                      onChange={(nextVal) => onSubAnswerChange(sq.id, nextVal)}
                      level={level}
                      label={
                        structure.isMultiPart
                          ? `إجابتك للسؤال ${sq.marker || idx + 1}`
                          : 'اكتب حلك هنا'
                      }
                      onSubmit={
                        nextSq
                          ? () => setActiveSubId(nextSq.id)
                          : onSubmitExercise
                      }
                      onPaper={onPaper}
                      placeholder={
                        structure.isMultiPart
                          ? `اكتب إجابة ${sq.marker || `السؤال ${idx + 1}`} هنا…`
                          : 'اكتب إجابتك هنا أو استعمل الأرقام بالأسفل…'
                      }
                      extraMarginLines={1}
                      geoSymbols={Boolean(sqDetection.needsGeoSymbols)}
                      enableDrawingPad
                      highlightDrawing={Boolean(sqProfile?.isDrawingFocused)}
                      openDrawTrigger={drawSignals[sq.id] ?? 0}
                      preferredBoard={sqProfile?.recommendedBoard ?? 'plane'}
                      workspaceProfile={sqProfile}
                      drawing={drawingVal}
                      onDrawingChange={(nextDrw) => onSubDrawingChange(sq.id, nextDrw)}
                    />

                    {structure.isMultiPart && nextSq && (
                      <div className="ws-editor-foot">
                        <span className="ws-progress-meta">
                          يمكنك الانتقال بحرية بين الأسئلة في أي وقت
                        </span>
                        <button
                          type="button"
                          className="ws-next-sq"
                          onClick={() => setActiveSubId(nextSq.id)}
                        >
                          انتقل للسؤال التالي {nextSq.marker ? `(${nextSq.marker})` : ''} ←
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* INTERACTIVE MODE (INACTIVE SUB-QUESTION): Compact clickable inline slot directly underneath */}
                {interactive && !isActive && (
                  <div
                    className={`ws-slot${hasAnyAns ? ' has-val' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveSubId(sq.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveSubId(sq.id);
                      }
                    }}
                  >
                    <div className="ws-slot-main">
                      {ansVal.trim() ? (
                        <div className="ws-slot-val">
                          <MathText text={ansVal.split('\n').slice(0, 2).join(' ، ')} inlineOnly />
                        </div>
                      ) : hasDraw ? (
                        <span className="ws-slot-meta">✓ يوجد رسم محفوظ لهذا السؤال</span>
                      ) : (
                        <span className="ws-slot-phd">
                          اضغط هنا لكتابة إجابة {sq.marker || `السؤال ${idx + 1}`}…
                        </span>
                      )}
                      {ansVal.trim() && hasDraw && (
                        <span className="ws-slot-meta">+ رسم هندسي محفوظ</span>
                      )}
                    </div>

                    <div className="ws-slot-acts">
                      <button
                        type="button"
                        className="ws-mini-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSubId(sq.id);
                        }}
                      >
                        {hasAnyAns ? 'تعديل الإجابة' : 'أجب هنا'}
                      </button>
                      <button
                        type="button"
                        className={`ws-mini-btn${sqProfile?.isDrawingFocused ? ' draw' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openDrawingForSub(sq.id);
                        }}
                      >
                        {DRAW_TAB_LABEL}
                      </button>
                    </div>
                  </div>
                )}

                {/* READ-ONLY REVIEW MODE (Phase 1 Rubric / Resolved): Show student's own answer right under each sub-question */}
                {!interactive && hasAnyAns && (
                  <div className="ws-ro-ans">
                    {ansVal.trim() && (
                      <div>
                        <strong style={{ fontSize: 13, color: 'var(--muted,#4D5D57)', marginLeft: 8 }}>
                          إجابتك:
                        </strong>
                        <MathText text={ansVal} />
                      </div>
                    )}
                    {hasDraw && (
                      <div style={{ marginTop: ansVal.trim() ? 10 : 0 }}>
                        <GeoGraphPad
                          value={drawingVal}
                          profile={sqProfile}
                          readOnly
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
