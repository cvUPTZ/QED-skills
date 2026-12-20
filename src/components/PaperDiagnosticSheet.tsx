import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, Download, Loader2, Lock, Printer } from 'lucide-react';
import '../styles/paperDiagnostic.css';
import { MathExpr, MathText, SolutionStepLines } from './MathText';
import { detectGeoContext, GeoGraphFigure, hasRenderableGeoVisual } from './GeoGraphFigure';
import { extractExerciseStructure } from '../lib/examLineFormatter';
import { classifySubQuestion, SubQuestionClassification } from '../lib/subQuestionClassifier';
import { AdaptiveBoardType } from '../lib/geoWorkspaceProfile';
import {
  downloadVectorPrintHtml,
  exportStageSheetsToPdf,
  isEmbeddedIframe,
} from '../lib/paperPdfExport';

export interface PaperStudentItem {
  questionNumber: number;
  lessonTitleAr: string;
  unit: number;
  domainAr: string;
  sourceLabelAr: string;
  titleAr: string;
  statementAr: string;
  isolatedEntryGivensAr: string | null;
  hasFigure: boolean;
  actionVerbAr: string;
  points: number | null;
}

export interface PaperEducatorItem {
  questionNumber: number;
  skillId: string;
  lessonTitleAr: string;
  unit: number;
  expectedAnswerAr: string;
  acceptedAlternativesAr: string;
  commonTrapAr: string;
  misconceptionAnalysisAr: string;
  triggerClueAr: string;
  sympyVerified: boolean;
  probe: {
    durationMin: number;
    promptAr: string;
    expectedAnswerAr: string;
  };
  backtrack: {
    prereqTitleAr: string;
    prereqTrack: string;
    rationaleAr: string;
    promptAr: string;
    expectedAnswerAr: string;
  } | null;
  hints: Array<{
    level: number;
    roleLabelAr: string;
    textAr: string;
  }>;
  transferPromptAr: string;
}

export interface PaperDiagnosticPacket {
  variantCode: string;
  track: string;
  grade: string;
  cycle: 'Primary' | 'Middle' | 'High';
  cycleAr: string;
  trackLabelAr: string;
  termLabelAr: string;
  schoolYearAr: string;
  studentName: string;
  generatedAtIso: string;
  totalQuestions: number;
  studentItems: PaperStudentItem[];
  educatorItems: PaperEducatorItem[] | null;
}

type PaperDocTab = 'student' | 'summary' | 'educator' | 'cards';

interface PaperDiagnosticSheetProps {
  packet: PaperDiagnosticPacket;
  hasEducatorAuth: boolean;
  regenerating: boolean;
  onRegenerate: () => void;
  onOpenEducatorUnlock: () => void;
  onBack: () => void;
}

const ARABIC_ORDINALS = [
  'الأول',
  'الثاني',
  'الثالث',
  'الرابع',
  'الخامس',
  'السادس',
  'السابع',
  'الثامن',
  'التاسع',
  'العاشر',
  'الحادي عشر',
  'الثاني عشر',
  'الثالث عشر',
  'الرابع عشر',
  'الخامس عشر',
  'السادس عشر',
];

function formatExerciseOrdinal(num: number): string {
  const ord = ARABIC_ORDINALS[num - 1];
  return ord ? `التمرين ${ord}` : `التمرين ${num}`;
}

/* ============================================================================
   MONOCHROME VECTOR GEOMETRY / GRAPHING SHEET (PRINT-READY SVG)
   ============================================================================ */
const PrintableGeoCanvas: React.FC<{ board: AdaptiveBoardType }> = ({ board }) => {
  const width = 640;
  const height = board === 'numberline' ? 104 : 206;

  return (
    <div className="qp-geo-frame">
      <svg className="qp-geo-svg" viewBox={`0 0 ${width} ${height}`} width="100%">
        <rect x="0" y="0" width={width} height={height} fill="#FFFFFF" />

        {board === 'plane' && (
          <>
            {Array.from({ length: 31 }).map((_, i) => {
              const x = 20 + i * 20;
              return (
                <line
                  key={`vx-${i}`}
                  x1={x}
                  y1="10"
                  x2={x}
                  y2={height - 10}
                  stroke={x === 320 ? '#0A0E1A' : '#DFDCD5'}
                  strokeWidth={x === 320 ? 1.25 : 0.65}
                />
              );
            })}
            {Array.from({ length: 10 }).map((_, i) => {
              const y = 13 + i * 20;
              return (
                <line
                  key={`hy-${i}`}
                  x1="10"
                  y1={y}
                  x2={width - 10}
                  y2={y}
                  stroke={y === 103 ? '#0A0E1A' : '#DFDCD5'}
                  strokeWidth={y === 103 ? 1.25 : 0.65}
                />
              );
            })}
            <polygon points={`${width - 10},103 ${width - 18},99 ${width - 18},107`} fill="#0A0E1A" />
            <polygon points="320,10 316,18 324,18" fill="#0A0E1A" />
            <text x="311" y="116" fontSize="11" fontFamily="STIX Two Text, Georgia, serif" fontStyle="italic" fill="#0A0E1A">O</text>
            <text x="340" y="116" fontSize="10" fontFamily="STIX Two Text, Georgia, serif" fill="#292524">1</text>
            <text x="309" y="87" fontSize="10" fontFamily="STIX Two Text, Georgia, serif" fill="#292524">1</text>
            <text x={width - 22} y="95" fontSize="11" fontFamily="STIX Two Text, Georgia, serif" fontStyle="italic" fill="#0A0E1A">x</text>
            <text x="328" y="22" fontSize="11" fontFamily="STIX Two Text, Georgia, serif" fontStyle="italic" fill="#0A0E1A">y</text>
          </>
        )}

        {board === 'grid' && (
          <>
            {Array.from({ length: 31 }).map((_, i) => {
              const x = 20 + i * 20;
              return (
                <line
                  key={`gx-${i}`}
                  x1={x}
                  y1="10"
                  x2={x}
                  y2={height - 10}
                  stroke="#D6D3CB"
                  strokeWidth="0.7"
                />
              );
            })}
            {Array.from({ length: 10 }).map((_, i) => {
              const y = 13 + i * 20;
              return (
                <line
                  key={`gy-${i}`}
                  x1="10"
                  y1={y}
                  x2={width - 10}
                  y2={y}
                  stroke="#D6D3CB"
                  strokeWidth="0.7"
                />
              );
            })}
          </>
        )}

        {board === 'numberline' && (
          <>
            <line x1="28" y1="54" x2={width - 24} y2="54" stroke="#0A0E1A" strokeWidth="1.4" />
            <polygon points={`${width - 20},54 ${width - 29},50 ${width - 29},58`} fill="#0A0E1A" />
            {Array.from({ length: 15 }).map((_, i) => {
              const x = 44 + i * 40;
              const isOrigin = i === 7;
              return (
                <g key={`nl-${i}`}>
                  <line
                    x1={x}
                    y1={isOrigin ? 43 : 48}
                    x2={x}
                    y2={isOrigin ? 65 : 60}
                    stroke="#0A0E1A"
                    strokeWidth={isOrigin ? 1.5 : 0.9}
                  />
                  {isOrigin && (
                    <text x={x} y="81" textAnchor="middle" fontSize="12" fontFamily="STIX Two Text, Georgia, serif" fill="#0A0E1A">
                      0
                    </text>
                  )}
                  {i === 8 && (
                    <text x={x} y="81" textAnchor="middle" fontSize="11" fontFamily="STIX Two Text, Georgia, serif" fill="#44403C">
                      1
                    </text>
                  )}
                </g>
              );
            })}
          </>
        )}

        {board === 'stats' && (
          <>
            {Array.from({ length: 8 }).map((_, i) => {
              const y = 20 + i * 21;
              return (
                <line
                  key={`bc-${i}`}
                  x1="46"
                  y1={y}
                  x2={width - 20}
                  y2={y}
                  stroke="#DFDCD5"
                  strokeWidth="0.7"
                />
              );
            })}
            <line x1="46" y1="16" x2="46" y2={height - 22} stroke="#0A0E1A" strokeWidth="1.3" />
            <line x1="46" y1={height - 22} x2={width - 18} y2={height - 22} stroke="#0A0E1A" strokeWidth="1.3" />
            <polygon points="46,12 42,20 50,20" fill="#0A0E1A" />
            <polygon points={`${width - 14},${height - 22} ${width - 22},${height - 26} ${width - 22},${height - 18}`} fill="#0A0E1A" />
          </>
        )}

        {board === 'isometric' && (
          <>
            {Array.from({ length: 10 }).map((_, r) =>
              Array.from({ length: 24 }).map((__, c) => {
                const cx = 24 + c * 26 + (r % 2 === 0 ? 0 : 13);
                const cy = 18 + r * 19;
                if (cx > width - 16 || cy > height - 14) return null;
                return <circle key={`iso-${r}-${c}`} cx={cx} cy={cy} r="1.1" fill="#A8A29E" />;
              })
            )}
          </>
        )}

        {board === 'geometry' && (
          <>
            <path d="M16 26 V16 H26" stroke="#A8A29E" strokeWidth="0.9" fill="none" />
            <path d={`M${width - 26} 16 H${width - 16} V26`} stroke="#A8A29E" strokeWidth="0.9" fill="none" />
            <path d={`M16 ${height - 26} V${height - 16} H26`} stroke="#A8A29E" strokeWidth="0.9" fill="none" />
            <path d={`M${width - 26} ${height - 16} H${width - 16} V${height - 26}`} stroke="#A8A29E" strokeWidth="0.9" fill="none" />
            <g transform={`translate(28, ${height - 18})`}>
              <line x1="0" y1="0" x2="38" y2="0" stroke="#44403C" strokeWidth="1" />
              <line x1="0" y1="-3.5" x2="0" y2="3.5" stroke="#44403C" strokeWidth="1" />
              <line x1="38" y1="-3.5" x2="38" y2="3.5" stroke="#44403C" strokeWidth="1" />
              <text x="44" y="3.5" fontSize="10" fontFamily="STIX Two Text, Georgia, serif" fill="#44403C">
                1 cm
              </text>
            </g>
          </>
        )}
      </svg>
    </div>
  );
};

/* ============================================================================
   OPEN-PAGE ANSWER ZONES PER SUB-QUESTION
   ============================================================================ */
const PrintableAnswerZone: React.FC<{
  classification: SubQuestionClassification;
  cycle: 'Primary' | 'Middle' | 'High';
  isEarlyPrimary: boolean;
}> = ({ classification, cycle, isEarlyPrimary }) => {
  const {
    primitive,
    mathVariant,
    tablePreset,
    proofConfig,
    selectConfig,
    operationItems,
    euclideanHint,
    suggestedUnits,
    decompositionSpec,
    isMultiQuantityWordProblem,
    workspaceProfile,
  } = classification;

  if (primitive === 'grid_table' && tablePreset) {
    return (
      <div className="qp-ans-zone">
        <table className="qp-table" dir="rtl">
          <thead>
            <tr>
              <th dir="rtl">{tablePreset.kind === 'divisibility' ? 'العدد \\ القاسم' : ''}</th>
              {tablePreset.columns.map((col) => (
                <th key={col.id} dir={col.isMath ? 'ltr' : 'rtl'}>
                  {col.isMath ? <MathExpr src={col.labelAr} /> : col.labelAr}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tablePreset.rows.map((row) => (
              <tr key={row.id}>
                <td className="qp-cell-rowhead" dir={row.isMath ? 'ltr' : 'rtl'}>
                  {row.isMath ? <MathExpr src={row.label} /> : row.label}
                </td>
                {tablePreset.columns.map((col) => (
                  <td key={col.id} className="qp-cell-write">
                    {row.lockedCells?.[col.id] ? (
                      <MathText text={row.lockedCells[col.id]} inlineOnly />
                    ) : (
                      ''
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (primitive === 'structured_proof' && proofConfig) {
    const stages = [
      { label: proofConfig.stage1LabelAr, lines: 2 },
      { label: proofConfig.stage2LabelAr, lines: 2 },
      { label: proofConfig.stage3LabelAr, lines: 2 },
    ];
    return (
      <div className="qp-ans-zone">
        <div className="qp-proof-stages">
          {stages.map((st, idx) => (
            <div key={idx} className="qp-proof-stage">
              <div className="qp-proof-stage-title">{st.label}:</div>
              <div className="qp-ruled-area">
                {Array.from({ length: st.lines }).map((__, li) => (
                  <div key={li} className="qp-rule-line" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (primitive === 'direct_svg') {
    const board = workspaceProfile.recommendedBoard;
    return (
      <div className="qp-ans-zone">
        <PrintableGeoCanvas board={board} />
        {!isEarlyPrimary && (
          <div className="qp-ruled-area">
            <div className="qp-rule-line" />
          </div>
        )}
      </div>
    );
  }

  if (primitive === 'operations_list' && operationItems && operationItems.length > 0) {
    return (
      <div className="qp-ans-zone">
        <div className="qp-ops-cols">
          {operationItems.map((op) => (
            <div key={op.id} className="qp-op-line">
              <div className="qp-op-expr">
                <MathText text={op.expression} inlineOnly />
              </div>
              {op.compareChoices ? (
                <div className="qp-select-inline" style={{ gap: 14 }}>
                  {op.compareChoices.map((ch) => (
                    <span key={ch} className="qp-chk-inline">
                      <span className="qp-sq" />
                      <span>{ch}</span>
                    </span>
                  ))}
                </div>
              ) : op.blankCount === 0 ? (
                <div className="qp-op-write-line">
                  {op.unitHint ? <MathExpr src={op.unitHint} /> : ''}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (primitive === 'select_order' && selectConfig) {
    if (selectConfig.mode === 'tf') {
      return (
        <div className="qp-ans-zone">
          <div className="qp-select-inline">
            <span className="qp-chk-inline">
              <span className="qp-sq" />
              <span>صحيح</span>
            </span>
            <span className="qp-chk-inline">
              <span className="qp-sq" />
              <span>خطأ</span>
            </span>
            <span style={{ flex: 1, fontSize: 14, color: '#44403C', borderBottom: '0.75px dotted #78716C' }}>
              التعليل:
            </span>
          </div>
        </div>
      );
    }
    if (selectConfig.mode === 'order' && selectConfig.items) {
      return (
        <div className="qp-ans-zone">
          <div className="qp-order-row">
            {selectConfig.items.map((_, idx) => (
              <React.Fragment key={idx}>
                <span className="qp-order-blank" />
                {idx < selectConfig.items!.length - 1 && (
                  <span style={{ fontWeight: 700, fontSize: 15 }}>
                    {selectConfig.titleAr.includes('تنازلي') ? '>' : '<'}
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      );
    }
    if (selectConfig.mode === 'compare' && selectConfig.pairs) {
      return (
        <div className="qp-ans-zone">
          {selectConfig.pairs.map((p) => (
            <div key={p.id} className="qp-select-inline" style={{ justifyContent: 'center' }} dir="ltr">
              <MathText text={p.left} inlineOnly />
              <span className="qp-compare-slot" />
              <MathText text={p.right} inlineOnly />
            </div>
          ))}
        </div>
      );
    }
  }

  if (mathVariant === 'euclidean') {
    return (
      <div className="qp-ans-zone">
        <div className="qp-euc-academic">
          <div className="qp-euc-bar">
            <div className="qp-euc-lhs">
              <div className="qp-euc-dividend">{euclideanHint?.dividend ?? ''}</div>
              <div className="qp-euc-r-hint">r = ...</div>
            </div>
            <div className="qp-euc-rhs">
              <div className="qp-euc-divisor">{euclideanHint?.divisor ?? ''}</div>
              <div className="qp-euc-q-hint">q = ...</div>
            </div>
          </div>

          <div className="qp-euc-eqs">
            <div className="qp-final-line">
              <span className="qp-final-lbl">الحاصل:</span>
              <span className="qp-final-dots" />
              <span className="qp-final-lbl" style={{ marginRight: 14 }}>الباقي:</span>
              <span className="qp-final-dots" />
            </div>
            <div className="qp-final-line">
              <span className="qp-final-lbl">المساواة:</span>
              {euclideanHint ? (
                <span className="qp-euc-template">
                  <MathExpr src={`${euclideanHint.dividend} = ${euclideanHint.divisor} × ... + ...`} />
                </span>
              ) : (
                <span className="qp-final-dots" />
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (decompositionSpec) {
    return (
      <div className="qp-ans-zone">
        <div className="qp-decomp-line">
          <MathExpr src={decompositionSpec.templateExpr} />
        </div>
      </div>
    );
  }

  const unitLabel =
    !isMultiQuantityWordProblem && suggestedUnits.length === 1 ? suggestedUnits[0] : '';

  if (isEarlyPrimary) {
    return (
      <div className="qp-ans-zone">
        <div className="qp-ruled-area">
          <div className="qp-rule-line" />
          <div className="qp-rule-line" />
        </div>
      </div>
    );
  }

  if (cycle === 'High' || isMultiQuantityWordProblem) {
    return (
      <div className="qp-ans-zone">
        <div className="qp-ruled-area">
          <div className="qp-rule-line" />
          <div className="qp-rule-line" />
          <div className="qp-rule-line" />
        </div>
        {unitLabel && (
          <div className="qp-final-line">
            <span className="qp-final-lbl">الإجابة:</span>
            <span className="qp-final-dots" />
            <span className="qp-final-unit">
              (<MathExpr src={unitLabel} />)
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="qp-ans-zone">
      <div className="qp-ruled-area">
        <div className="qp-rule-line" />
        <div className="qp-rule-line" />
      </div>
      {unitLabel && (
        <div className="qp-final-line">
          <span className="qp-final-lbl">الإجابة:</span>
          <span className="qp-final-dots" />
          <span className="qp-final-unit">
            (<MathExpr src={unitLabel} />)
          </span>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   MAIN PAPER DIAGNOSTIC VIEW
   ============================================================================ */
export const PaperDiagnosticSheet: React.FC<PaperDiagnosticSheetProps> = ({
  packet,
  hasEducatorAuth,
  regenerating,
  onRegenerate,
  onOpenEducatorUnlock,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<PaperDocTab>('student');
  const [printAllDocs, setPrintAllDocs] = useState<boolean>(false);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);

  const handleDownloadPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    setExportError(null);
    try {
      const tabSuffix = printAllDocs ? 'all' : activeTab;
      const safeTrack = packet.track.replace(/[^A-Za-z0-9_-]/g, '');
      const fileName = `QED-${safeTrack}-${packet.variantCode}-${tabSuffix}.pdf`;
      await exportStageSheetsToPdf(stageRef.current, fileName);
    } catch (err: unknown) {
      setExportError(
        err instanceof Error ? err.message : 'تعذّر إنشاء ملف PDF حالياً.'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handleVectorPrint = () => {
    setExportError(null);
    const tabSuffix = printAllDocs ? 'all' : activeTab;
    const safeTrack = packet.track.replace(/[^A-Za-z0-9_-]/g, '');
    const htmlFileName = `QED-${safeTrack}-${packet.variantCode}-${tabSuffix}-print.html`;
    const docTitle = `الرياضيات — ${packet.trackLabelAr} (${packet.variantCode})`;

    if (isEmbeddedIframe()) {
      try {
        downloadVectorPrintHtml(stageRef.current, htmlFileName, docTitle);
      } catch (err: unknown) {
        setExportError(
          err instanceof Error ? err.message : 'تعذّر تجهيز نسخة الطباعة المتّجهة.'
        );
      }
      return;
    }

    try {
      window.print();
    } catch {
      try {
        downloadVectorPrintHtml(stageRef.current, htmlFileName, docTitle);
      } catch (err: unknown) {
        setExportError(
          err instanceof Error ? err.message : 'تعذّر تجهيز نسخة الطباعة المتّجهة.'
        );
      }
    }
  };

  const isEarlyPrimary = packet.track === '1AP' || packet.track === '2AP';
  const hasEducatorPack = Boolean(
    hasEducatorAuth && packet.educatorItems && packet.educatorItems.length > 0
  );

  const parsedStudentItems = useMemo(() => {
    return packet.studentItems.map((item) => {
      const structure = extractExerciseStructure(item.statementAr);
      const sharedIntroText = structure.introLines.map((l) => l.text).join('\n');
      const subEntries = structure.subQuestions.map((sub) => {
        const classification = classifySubQuestion({
          subText: sub.text,
          subItems: sub.items,
          sharedIntro: sharedIntroText,
          fullExerciseText: item.statementAr,
          domainAr: item.domainAr,
          track: packet.track,
          hasFigure: item.hasFigure,
          actionVerbAr: item.actionVerbAr,
          isMultiPart: structure.isMultiPart,
        });
        const geoDet = detectGeoContext(
          structure.isMultiPart ? sub.text : item.statementAr,
          /هندسة|أشكال|فضاء/.test(item.domainAr) ? 'GEO' : undefined,
          item.hasFigure && !structure.isMultiPart,
          item.actionVerbAr,
          item.lessonTitleAr
        );
        return {
          sub,
          classification,
          geoDet,
          showFigure: hasRenderableGeoVisual(geoDet),
        };
      });

      const introGeoDet =
        structure.isMultiPart && sharedIntroText
          ? detectGeoContext(
              sharedIntroText,
              /هندسة|أشكال|فضاء/.test(item.domainAr) ? 'GEO' : undefined,
              item.hasFigure,
              item.actionVerbAr,
              item.lessonTitleAr
            )
          : null;

      return {
        item,
        structure,
        subEntries,
        introGeoDet,
        showIntroFigure: introGeoDet ? hasRenderableGeoVisual(introGeoDet) : false,
      };
    });
  }, [packet]);

  const showStudentDoc = printAllDocs || activeTab === 'student';
  const showSummaryDoc = printAllDocs || activeTab === 'summary';
  const showEducatorDoc = hasEducatorPack && (printAllDocs || activeTab === 'educator');
  const showCardsDoc = hasEducatorPack && (printAllDocs || activeTab === 'cards');

  const a6Cards = useMemo(() => {
    if (!packet.educatorItems) return [];
    const cards: Array<{
      id: string;
      kind: 'probe' | 'backtrack' | 'hints' | 'transfer';
      kickerAr: string;
      code: string;
      lessonAr: string;
      bodyText?: string;
      hints?: PaperEducatorItem['hints'];
      keyText?: string;
      subNote?: string;
    }> = [];

    for (const edu of packet.educatorItems) {
      if (edu.probe?.promptAr) {
        cards.push({
          id: `probe-${edu.questionNumber}`,
          kind: 'probe',
          kickerAr: 'مسبار',
          code: `ت${edu.questionNumber}`,
          lessonAr: edu.lessonTitleAr,
          bodyText: edu.probe.promptAr,
          keyText: edu.probe.expectedAnswerAr,
        });
      }
      if (edu.backtrack) {
        cards.push({
          id: `back-${edu.questionNumber}`,
          kind: 'backtrack',
          kickerAr: `قبلي (${edu.backtrack.prereqTrack})`,
          code: `ت${edu.questionNumber}`,
          lessonAr: edu.backtrack.prereqTitleAr,
          subNote: edu.backtrack.rationaleAr,
          bodyText: edu.backtrack.promptAr,
          keyText: edu.backtrack.expectedAnswerAr,
        });
      }
      if (edu.hints && edu.hints.length > 0) {
        cards.push({
          id: `hints-${edu.questionNumber}`,
          kind: 'hints',
          kickerAr: 'تلميحات',
          code: `ت${edu.questionNumber}`,
          lessonAr: edu.lessonTitleAr,
          hints: edu.hints,
        });
      }
      if (edu.transferPromptAr) {
        cards.push({
          id: `trans-${edu.questionNumber}`,
          kind: 'transfer',
          kickerAr: 'تحويل',
          code: `ت${edu.questionNumber}`,
          lessonAr: edu.lessonTitleAr,
          bodyText: edu.transferPromptAr,
        });
      }
    }
    return cards;
  }, [packet.educatorItems]);

  return (
    <div className="qp-studio">
      {/* ==================== SCREEN-ONLY UTILITY BAR ==================== */}
      <header className="qp-bar no-print">
        <div className="qp-bar-inner">
          <div className="qp-bar-group">
            <button type="button" className="qp-back-link" onClick={onBack}>
              <ArrowRight size={14} />
              <span>العودة</span>
            </button>
            <span className="qp-bar-sep" aria-hidden="true">|</span>
            <nav className="qp-doc-nav" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'student'}
                className={`qp-doc-link ${activeTab === 'student' ? 'active' : ''}`}
                onClick={() => setActiveTab('student')}
              >
                ورقة التلميذ
              </button>
              <span className="qp-bar-sep" aria-hidden="true">/</span>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'summary'}
                className={`qp-doc-link ${activeTab === 'summary' ? 'active' : ''}`}
                onClick={() => setActiveTab('summary')}
              >
                خلاصة التقييم
              </button>
              <span className="qp-bar-sep" aria-hidden="true">/</span>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'educator'}
                className={`qp-doc-link ${activeTab === 'educator' ? 'active' : ''}`}
                onClick={() => setActiveTab('educator')}
              >
                {!hasEducatorPack && <Lock size={12} />}
                التصحيح
              </button>
              <span className="qp-bar-sep" aria-hidden="true">/</span>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'cards'}
                className={`qp-doc-link ${activeTab === 'cards' ? 'active' : ''}`}
                onClick={() => setActiveTab('cards')}
              >
                {!hasEducatorPack && <Lock size={12} />}
                بطاقات A6
              </button>
            </nav>
          </div>

          <div className="qp-bar-group">
            {!hasEducatorAuth && (
              <button type="button" className="qp-util-link" onClick={onOpenEducatorUnlock}>
                دخول الأستاذ
              </button>
            )}
            <button
              type="button"
              className="qp-util-link"
              disabled={regenerating}
              onClick={onRegenerate}
            >
              {regenerating ? 'جاري التجهيز…' : 'نموذج آخر'}
            </button>
            <label className="qp-util-check">
              <input
                type="checkbox"
                checked={printAllDocs}
                onChange={(e) => setPrintAllDocs(e.target.checked)}
                style={{ accentColor: '#0A0E1A' }}
              />
              <span>الكل</span>
            </label>
            <button
              type="button"
              className="qp-util-link"
              disabled={exportingPdf}
              onClick={handleVectorPrint}
              title="طباعة متّجهة عالية الدقة (PDF أصلي بنص عربي قابل للتحديد)"
            >
              <Printer size={13} />
              <span>طباعة / PDF متّجه</span>
            </button>
            <button
              type="button"
              className="qp-print-btn"
              disabled={exportingPdf}
              onClick={() => void handleDownloadPdf()}
            >
              {exportingPdf ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Download size={14} />
              )}
              <span>{exportingPdf ? 'جاري إنشاء PDF…' : 'تحميل PDF'}</span>
            </button>
          </div>
        </div>
        {exportError && (
          <div className="qp-bar-error" role="alert">
            {exportError}
          </div>
        )}
      </header>

      {/* ==================== A4 PAPER STAGE ==================== */}
      <main ref={stageRef} className="qp-stage">
        {/* ---------------- DOCUMENT 1: STUDENT PAPER (A4) ---------------- */}
        {showStudentDoc && (
          <article className={`qp-sheet ${isEarlyPrimary ? 'is-primary-early' : ''}`}>
            <header className="qp-masthead">
              <div className="qp-head-row">
                <div className="qp-head-right">
                  <strong>الرياضيات</strong>
                  <span> — {packet.trackLabelAr}</span>
                </div>
                <div className="qp-head-left">
                  <span>{packet.schoolYearAr} · {packet.termLabelAr}</span>
                  <span className="qp-mono-ref">{packet.variantCode}</span>
                </div>
              </div>

              <div className="qp-identity-line">
                <div className="qp-id-field">
                  <span>الاسم واللقب:</span>
                  <span className="qp-id-dots">{packet.studentName || ''}</span>
                </div>
                <div className="qp-id-field">
                  <span>القسم:</span>
                  <span className="qp-id-dots" />
                </div>
                <div className="qp-id-field">
                  <span>التاريخ:</span>
                  <span className="qp-id-dots" />
                </div>
              </div>
            </header>

            <div className="qp-exercises">
              {parsedStudentItems.map(
                ({ item, structure, subEntries, introGeoDet, showIntroFigure }) => (
                  <section key={item.questionNumber} className="qp-exercise">
                    <div className="qp-ex-head">
                      <h2 className="qp-ex-heading">
                        <span className="qp-ex-ordinal">
                          {formatExerciseOrdinal(item.questionNumber)}
                        </span>
                      </h2>
                      {item.points !== null && item.points > 0 && (
                        <span className="qp-ex-meta" dir="rtl">({item.points} ن)</span>
                      )}
                    </div>

                    {structure.introLines.length > 0 && (
                      <div className="qp-ex-intro">
                        {structure.introLines.map((ln, li) => (
                          <div key={li}>
                            <MathText text={ln.text} />
                          </div>
                        ))}
                      </div>
                    )}

                    {showIntroFigure && introGeoDet && (
                      <div className="qp-figure-wrap">
                        <GeoGraphFigure
                          detection={introGeoDet}
                          hasFigure={item.hasFigure}
                          bare
                          monochrome
                        />
                      </div>
                    )}

                    {item.isolatedEntryGivensAr && (
                      <div className="qp-isolated-note">
                        <strong>معطى: </strong>
                        <MathText text={item.isolatedEntryGivensAr} inlineOnly />
                      </div>
                    )}

                    <div className="qp-sub-list">
                      {subEntries.map(({ sub, classification, geoDet, showFigure }) => (
                        <div key={sub.id} className="qp-sub-item">
                          {sub.partHeading && (
                            <div className="qp-part-heading">
                              <MathText text={sub.partHeading} inlineOnly />
                            </div>
                          )}

                          <div className="qp-q-stem">
                            {sub.marker && <span className="qp-sub-mark">{sub.marker}</span>}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <MathText text={sub.text} />
                            </div>
                          </div>

                          {showFigure && (
                            <div className="qp-figure-wrap">
                              <GeoGraphFigure
                                detection={geoDet}
                                hasFigure={item.hasFigure}
                                bare
                                monochrome
                              />
                            </div>
                          )}

                          <PrintableAnswerZone
                            classification={classification}
                            cycle={packet.cycle}
                            isEarlyPrimary={isEarlyPrimary}
                          />
                        </div>
                      ))}
                    </div>
                  </section>
                )
              )}
            </div>
          </article>
        )}

        {/* ---------------- DOCUMENT 2: SUMMARY SHEET ---------------- */}
        {showSummaryDoc && (
          <article className={`qp-sheet ${printAllDocs ? 'qp-page-break' : ''}`}>
            <header className="qp-masthead">
              <div className="qp-head-row">
                <div className="qp-head-right">
                  <strong>خلاصة التقييم</strong>
                  <span> — {packet.trackLabelAr}</span>
                </div>
                <div className="qp-head-left">
                  <span>{packet.schoolYearAr}</span>
                  <span className="qp-mono-ref">{packet.variantCode}</span>
                </div>
              </div>

              <div className="qp-identity-line">
                <div className="qp-id-field">
                  <span>الاسم واللقب:</span>
                  <span className="qp-id-dots">{packet.studentName || ''}</span>
                </div>
                <div className="qp-id-field">
                  <span>القسم:</span>
                  <span className="qp-id-dots" />
                </div>
                <div className="qp-id-field">
                  <span>الإمضاء:</span>
                  <span className="qp-id-dots" />
                </div>
              </div>
            </header>

            <table className="qp-summary-table">
              <thead>
                <tr>
                  <th style={{ width: '32%' }}>متقَن</th>
                  <th style={{ width: '32%' }}>للتثبيت</th>
                  <th style={{ width: '36%' }}>للمراجعة</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <div className="qp-summary-lines">
                      {Array.from({ length: 10 }).map((_, i) => (
                        <div key={i} />
                      ))}
                    </div>
                  </td>
                  <td>
                    <div className="qp-summary-lines">
                      {Array.from({ length: 10 }).map((_, i) => (
                        <div key={i} />
                      ))}
                    </div>
                  </td>
                  <td>
                    <div className="qp-summary-lines">
                      {Array.from({ length: 10 }).map((_, i) => (
                        <div key={i} />
                      ))}
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </article>
        )}

        {/* ---------------- EDUCATOR ACCESS GATE (SCREEN ONLY) ---------------- */}
        {!hasEducatorPack && (activeTab === 'educator' || activeTab === 'cards') && !printAllDocs && (
          <section className="qp-gate-notice no-print">
            <Lock size={20} />
            <h3>التصحيح مخصّص للأستاذ</h3>
            <button type="button" className="qp-print-btn" onClick={onOpenEducatorUnlock}>
              دخول الأستاذ
            </button>
          </section>
        )}

        {/* ---------------- DOCUMENT 3: EDUCATOR ANSWER KEY ---------------- */}
        {showEducatorDoc && packet.educatorItems && (
          <article className={`qp-sheet ${printAllDocs ? 'qp-page-break' : ''}`}>
            <header className="qp-masthead">
              <div className="qp-head-row">
                <div className="qp-head-right">
                  <strong>التصحيح النموذجي</strong>
                  <span> — {packet.trackLabelAr}</span>
                </div>
                <div className="qp-head-left">
                  <span>{packet.termLabelAr}</span>
                  <span className="qp-mono-ref">{packet.variantCode}</span>
                </div>
              </div>
            </header>

            <table className="qp-edu-table">
              <thead>
                <tr>
                  <th style={{ width: '6%' }}>ت</th>
                  <th style={{ width: '34%' }}>الحل النموذجي</th>
                  <th style={{ width: '24%' }}>الخطأ الشائع</th>
                  <th style={{ width: '16%' }}>القبلي</th>
                  <th style={{ width: '20%' }}>التقييم</th>
                </tr>
              </thead>
              <tbody>
                {packet.educatorItems.map((edu) => (
                  <tr key={edu.questionNumber}>
                    <td style={{ textAlign: 'center', fontWeight: 700 }}>
                      {String(edu.questionNumber).padStart(2, '0')}
                    </td>
                    <td>
                      <div style={{ fontWeight: 700, marginBottom: 4 }}>
                        {edu.lessonTitleAr}
                      </div>
                      <SolutionStepLines text={edu.expectedAnswerAr} extraMarginLines={0} />
                      {edu.acceptedAlternativesAr && (
                        <div style={{ marginTop: 4, fontSize: 13, color: '#44403C' }}>
                          <MathText text={edu.acceptedAlternativesAr} inlineOnly />
                        </div>
                      )}
                    </td>
                    <td>
                      {edu.commonTrapAr ? (
                        <div className="qp-edu-trap">
                          <MathText text={edu.commonTrapAr} inlineOnly />
                        </div>
                      ) : (
                        <span style={{ color: '#78716C' }}>—</span>
                      )}
                      {edu.misconceptionAnalysisAr && (
                        <div style={{ marginTop: 4, fontSize: 12.5, color: '#44403C' }}>
                          <MathText text={edu.misconceptionAnalysisAr} inlineOnly />
                        </div>
                      )}
                    </td>
                    <td>
                      {edu.backtrack ? (
                        <div>
                          <strong>{edu.backtrack.prereqTitleAr}</strong>
                          <div style={{ fontSize: 12.5, color: '#57534E' }}>
                            ({edu.backtrack.prereqTrack})
                          </div>
                        </div>
                      ) : (
                        <span style={{ color: '#78716C' }}>—</span>
                      )}
                    </td>
                    <td>
                      <div className="qp-edu-checks">
                        <span className="qp-edu-chk">
                          <span className="qp-sq" />
                          <span>متقَن</span>
                        </span>
                        <span className="qp-edu-chk">
                          <span className="qp-sq" />
                          <span>للتثبيت</span>
                        </span>
                        <span className="qp-edu-chk">
                          <span className="qp-sq" />
                          <span>خطأ مفاهيمي</span>
                        </span>
                        <span className="qp-edu-chk">
                          <span className="qp-sq" />
                          <span>قبلي</span>
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>
        )}

        {/* ---------------- DOCUMENT 4: A6 CUT-OUT CARDS ---------------- */}
        {showCardsDoc && a6Cards.length > 0 && (
          <article className={`qp-sheet ${printAllDocs ? 'qp-page-break' : ''}`}>
            <header className="qp-masthead">
              <div className="qp-head-row">
                <div className="qp-head-right">
                  <strong>بطاقات A6</strong>
                  <span> — {packet.trackLabelAr}</span>
                </div>
                <div className="qp-head-left">
                  <span className="qp-mono-ref">{packet.variantCode}</span>
                </div>
              </div>
            </header>

            <div className="qp-a6-grid">
              {a6Cards.map((card) => (
                <section key={card.id} className="qp-a6-card">
                  <div>
                    <div className="qp-a6-head">
                      <span className="qp-a6-kind">{card.kickerAr}</span>
                      <span className="qp-a6-ref">{card.code}</span>
                    </div>
                    <div className="qp-a6-lesson">{card.lessonAr}</div>
                    {card.subNote && (
                      <div style={{ fontSize: 13, fontStyle: 'italic', color: '#57534E', marginBottom: 6 }}>
                        <MathText text={card.subNote} inlineOnly />
                      </div>
                    )}
                    {card.bodyText && (
                      <div className="qp-a6-body">
                        <MathText text={card.bodyText} />
                      </div>
                    )}
                    {card.hints && (
                      <div className="qp-a6-hints">
                        {card.hints.map((h) => (
                          <div key={h.level} className="qp-a6-hint-row">
                            <strong>{h.level}. </strong>
                            <MathText text={h.textAr} inlineOnly />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {card.keyText && (
                    <div className="qp-a6-key">
                      <strong>الحل: </strong>
                      <MathText text={card.keyText} inlineOnly />
                    </div>
                  )}
                </section>
              ))}
            </div>
          </article>
        )}
      </main>
    </div>
  );
};
