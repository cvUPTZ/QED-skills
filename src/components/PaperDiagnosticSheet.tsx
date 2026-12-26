import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckSquare,
  ClipboardCheck,
  Contrast,
  Download,
  FileText,
  Grid3x3,
  Layers,
  Loader2,
  Lock,
  Menu,
  PanelRightClose,
  PanelRightOpen,
  Printer,
  RefreshCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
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

export interface PaperPublicationGateMeta {
  previewMode: 'student_published_only' | 'educator_preview';
  totalInScope: number;
  publishedCount: number;
  blockedCount: number;
  blockedByState: {
    draft: number;
    rejected: number;
    retired: number;
    other: number;
  };
  noticeAr: string | null;
}

export interface PaperRemediationLoop {
  workedExampleAr: string;
  guidedPracticeHints: string[];
  independentTransferTaskAr: string;
  delayedRetentionCheckAr: string;
}

export type PaperPacketMode = 'diagnostic' | 'bem_20';

export interface PaperStudentItem {
  questionNumber: number;
  exerciseId?: string | null;
  sectionRole?: 'exercise' | 'situation';
  lessonTitleAr: string;
  unit: number;
  domainAr: string;
  sourceLabelAr: string;
  textbookRefAr?: string | null;
  titleAr: string;
  statementAr: string;
  promptLatex?: string | null;
  isolatedEntryGivensAr: string | null;
  hasFigure: boolean;
  figureSvg?: string | null;
  figureCaptionAr?: string | null;
  actionVerbAr: string;
  points: number | null;
  qaGate?: string;
  qaBadgeAr?: string;
}

export interface PaperSubQuestionSkillTarget {
  subQuestionId: string;
  marker: string;
  promptPreviewAr: string;
  targetSkillId: string;
  targetSkillNameAr: string;
  domainAr: string;
  prereqSkills: Array<{ skillId: string; titleAr: string }>;
  cognitiveActionAr: string;
  textbookRefAr: string | null;
  textbookPageId: string | null;
  points: number | null;
}

export interface PaperEducatorItem {
  questionNumber: number;
  skillId: string;
  stepId?: string | null;
  exerciseId?: string | null;
  qaGate?: string;
  qaBadgeAr?: string;
  lessonTitleAr: string;
  unit: number;
  textbookRefAr?: string | null;
  textbookPageId?: string | null;
  subQuestionSkills?: PaperSubQuestionSkillTarget[];
  expectedAnswerAr: string;
  expectedLatex?: string | null;
  solutionFigureSvg?: string | null;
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
  remediationLoop?: PaperRemediationLoop;
}

export interface PaperDiagnosticPacket {
  variantCode: string;
  packetMode?: PaperPacketMode;
  totalPoints?: number | null;
  track: string;
  grade: string;
  cycle: 'Primary' | 'Middle' | 'High';
  cycleAr: string;
  ageTier?: 'T1' | 'T2' | 'T3' | 'T4';
  trackLabelAr: string;
  termLabelAr: string;
  schoolYearAr: string;
  studentName: string;
  generatedAtIso: string;
  totalQuestions: number;
  publicationGate?: PaperPublicationGateMeta;
  scientificNeutralityAr?: string;
  studentItems: PaperStudentItem[];
  educatorItems: PaperEducatorItem[] | null;
}

type PaperDocTab = 'student' | 'summary' | 'blueprint' | 'educator' | 'cards';
type SubOutcomeState = 'mastered' | 'slip' | 'skill_gap' | 'prereq_gap';

const SUB_OUTCOME_OPTIONS: Array<{
  state: SubOutcomeState;
  labelAr: string;
  shortAr: string;
}> = [
  { state: 'mastered', labelAr: 'متقن', shortAr: 'متقن' },
  { state: 'slip', labelAr: 'هفوة', shortAr: 'هفوة' },
  { state: 'skill_gap', labelAr: 'فجوة مهارة', shortAr: 'مهارة' },
  { state: 'prereq_gap', labelAr: 'فجوة قبلية', shortAr: 'قبلي' },
];

interface PaperDiagnosticSheetProps {
  packet: PaperDiagnosticPacket;
  hasEducatorAuth: boolean;
  regenerating: boolean;
  darkMode?: boolean;
  onToggleDark?: () => void;
  onRegenerate: () => void;
  onSwitchPacketMode?: (mode: PaperPacketMode) => void;
  onOpenTextbookPage?: (pageId: string) => void;
  onOpenEducatorUnlock: () => void;
  onBack: () => void;
}

/**
 * Prevents bidi scrambling and orphan-letter wrapping on mixed codes
 * like "BEM4-نموذج 61-أ" or "P-نموذج 11-و".
 */
function renderVariantCode(code: string): React.ReactNode {
  const m = code.match(/^([A-Za-z0-9]+)-(.+)$/);
  if (!m) {
    return (
      <span dir="rtl" style={{ unicodeBidi: 'isolate', whiteSpace: 'nowrap' }}>
        {code}
      </span>
    );
  }
  return (
    <span dir="rtl" style={{ unicodeBidi: 'isolate', whiteSpace: 'nowrap' }}>
      <span>{m[2]}</span>
      <span aria-hidden="true"> · </span>
      <bdi dir="ltr">{m[1]}</bdi>
    </span>
  );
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

function formatExerciseOrdinal(num: number, sectionRole?: 'exercise' | 'situation'): string {
  if (sectionRole === 'situation') return 'الوضعية الإدماجية';
  const ord = ARABIC_ORDINALS[num - 1];
  return ord ? `التمرين ${ord}` : `التمرين ${num}`;
}

/**
 * Safely renders a canonical, Stage-3-verified monochrome SVG figure
 * via DOMParser XML sanitization (stripping scripts and event handlers).
 */
const CanonicalSvgFigure: React.FC<{
  svg: string;
  captionAr?: string | null;
}> = ({ svg, captionAr }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);

  React.useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.textContent = '';
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(svg, 'image/svg+xml');
      const root = doc.documentElement;
      if (!root || root.tagName.toLowerCase() !== 'svg') return;
      root.querySelectorAll('script, foreignObject').forEach((n) => n.remove());
      root.querySelectorAll('*').forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
          if (attr.name.toLowerCase().startsWith('on') || /^\s*javascript:/i.test(attr.value)) {
            el.removeAttribute(attr.name);
          }
        }
      });
      host.appendChild(document.importNode(root, true));
    } catch {
      // Ignore malformed SVG silently
    }
  }, [svg]);

  return (
    <div className="qp-figure-wrap">
      <div ref={hostRef} className="qp-canonical-svg" />
      {captionAr && <div className="qp-figure-caption">{captionAr}</div>}
    </div>
  );
};

/* ============================================================================
   MONOCHROME VECTOR GEOMETRY / GRAPHING SHEET (PRINT-READY SVG)
   Supports 5mm calibrated millimeter grid for High School (T4: 1AS–3AS).
   ============================================================================ */
const PrintableGeoCanvas: React.FC<{
  board: AdaptiveBoardType;
  isHighSchool?: boolean;
}> = ({ board, isHighSchool = false }) => {
  const width = 640;
  // On A4 printable width (~186mm -> 640px), 5mm ≈ 17.2px (so 10mm = 34.4px)
  const step5mm = 17.2;
  const height = board === 'numberline' ? 104 : isHighSchool ? 226 : 206;

  return (
    <div className="qp-geo-frame">
      <svg
        className="qp-geo-svg"
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        direction="ltr"
        style={{ direction: 'ltr', unicodeBidi: 'isolate' }}
      >
        <rect x="0" y="0" width={width} height={height} fill="#FFFFFF" />

        {board === 'plane' && (
          <>
            {isHighSchool ? (
              <>
                {Array.from({ length: 37 }).map((_, i) => {
                  const x = 10.8 + i * step5mm;
                  const isAxis = i === 18;
                  const isMajor = (i - 18) % 2 === 0;
                  return (
                    <line
                      key={`vx5-${i}`}
                      x1={x}
                      y1="8"
                      x2={x}
                      y2={height - 8}
                      stroke={isAxis ? '#000000' : isMajor ? '#9E9E9E' : '#D6D6D6'}
                      strokeWidth={isAxis ? 1.3 : isMajor ? 0.65 : 0.4}
                    />
                  );
                })}
                {Array.from({ length: 13 }).map((_, i) => {
                  const y = 9.8 + i * step5mm;
                  const isAxis = i === 6;
                  const isMajor = (i - 6) % 2 === 0;
                  return (
                    <line
                      key={`hy5-${i}`}
                      x1="8"
                      y1={y}
                      x2={width - 8}
                      y2={y}
                      stroke={isAxis ? '#000000' : isMajor ? '#9E9E9E' : '#D6D6D6'}
                      strokeWidth={isAxis ? 1.3 : isMajor ? 0.65 : 0.4}
                    />
                  );
                })}
                <polygon points={`${width - 8},113 ${width - 16},109 ${width - 16},117`} fill="#000000" />
                <polygon points="320.4,8 316.4,16 324.4,16" fill="#000000" />
                <text x="310" y="126" fontSize="11" fontFamily="STIX Two Text, Georgia, serif" fontStyle="italic" fill="#000000" direction="ltr">O</text>
                <text x="352" y="126" fontSize="10" fontFamily="STIX Two Text, Georgia, serif" fill="#000000" direction="ltr">1</text>
                <text x="281" y="126" fontSize="10" fontFamily="STIX Two Text, Georgia, serif" fill="#000000" direction="ltr">−1</text>
                <text x="309" y="83" fontSize="10" fontFamily="STIX Two Text, Georgia, serif" fill="#000000" direction="ltr">1</text>
                <text x="304" y="151" fontSize="10" fontFamily="STIX Two Text, Georgia, serif" fill="#000000" direction="ltr">−1</text>
                <text x={width - 22} y="105" fontSize="11" fontFamily="STIX Two Text, Georgia, serif" fontStyle="italic" fill="#000000" direction="ltr">x</text>
                <text x="328" y="21" fontSize="11" fontFamily="STIX Two Text, Georgia, serif" fontStyle="italic" fill="#000000" direction="ltr">y</text>
                <text x="16" y={height - 12} fontSize="9" fontFamily="JetBrains Mono, monospace" fill="#333333" direction="ltr">5 mm</text>
              </>
            ) : (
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
                      stroke={x === 320 ? '#000000' : '#CCCCCC'}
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
                      stroke={y === 103 ? '#000000' : '#CCCCCC'}
                      strokeWidth={y === 103 ? 1.25 : 0.65}
                    />
                  );
                })}
                <polygon points={`${width - 10},103 ${width - 18},99 ${width - 18},107`} fill="#000000" />
                <polygon points="320,10 316,18 324,18" fill="#000000" />
                <text x="311" y="116" fontSize="11" fontFamily="STIX Two Text, Georgia, serif" fontStyle="italic" fill="#000000">O</text>
                <text x="340" y="116" fontSize="10" fontFamily="STIX Two Text, Georgia, serif" fill="#000000">1</text>
                <text x="309" y="87" fontSize="10" fontFamily="STIX Two Text, Georgia, serif" fill="#000000">1</text>
                <text x={width - 22} y="95" fontSize="11" fontFamily="STIX Two Text, Georgia, serif" fontStyle="italic" fill="#000000">x</text>
                <text x="328" y="22" fontSize="11" fontFamily="STIX Two Text, Georgia, serif" fontStyle="italic" fill="#000000">y</text>
              </>
            )}
          </>
        )}

        {board === 'grid' && (
          <>
            {isHighSchool ? (
              <>
                {Array.from({ length: 37 }).map((_, i) => {
                  const x = 10.8 + i * step5mm;
                  const isMajor = i % 2 === 0;
                  return (
                    <line
                      key={`gx5-${i}`}
                      x1={x}
                      y1="8"
                      x2={x}
                      y2={height - 8}
                      stroke={isMajor ? '#A8A8A8' : '#D8D8D8'}
                      strokeWidth={isMajor ? 0.65 : 0.4}
                    />
                  );
                })}
                {Array.from({ length: 13 }).map((_, i) => {
                  const y = 9.8 + i * step5mm;
                  const isMajor = i % 2 === 0;
                  return (
                    <line
                      key={`gy5-${i}`}
                      x1="8"
                      y1={y}
                      x2={width - 8}
                      y2={y}
                      stroke={isMajor ? '#A8A8A8' : '#D8D8D8'}
                      strokeWidth={isMajor ? 0.65 : 0.4}
                    />
                  );
                })}
                <text x="16" y={height - 12} fontSize="9" fontFamily="JetBrains Mono, monospace" fill="#333333">5 mm</text>
              </>
            ) : (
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
                      stroke="#CCCCCC"
                      strokeWidth="0.7"
                    />
                  );
                })}
              </>
            )}
            {!isHighSchool &&
              Array.from({ length: 10 }).map((_, i) => {
                const y = 13 + i * 20;
                return (
                  <line
                    key={`gy-${i}`}
                    x1="10"
                    y1={y}
                    x2={width - 10}
                    y2={y}
                    stroke="#CCCCCC"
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
                    <text x={x} y="81" textAnchor="middle" fontSize="12" fontFamily="STIX Two Text, Georgia, serif" fill="#000000" direction="ltr">
                      0
                    </text>
                  )}
                  {i === 6 && (
                    <text x={x} y="81" textAnchor="middle" fontSize="11" fontFamily="STIX Two Text, Georgia, serif" fill="#222222" direction="ltr">
                      −1
                    </text>
                  )}
                  {i === 8 && (
                    <text x={x} y="81" textAnchor="middle" fontSize="11" fontFamily="STIX Two Text, Georgia, serif" fill="#222222" direction="ltr">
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
  compactMode?: boolean;
}> = ({ classification, cycle, isEarlyPrimary, compactMode = false }) => {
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
        <PrintableGeoCanvas board={board} isHighSchool={cycle === 'High'} />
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
          {!compactMode && <div className="qp-rule-line" />}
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
        {!compactMode && <div className="qp-rule-line" />}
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
  darkMode,
  onToggleDark,
  onRegenerate,
  onSwitchPacketMode,
  onOpenTextbookPage,
  onOpenEducatorUnlock,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<PaperDocTab>('student');
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [stageWidth, setStageWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [printAllDocs, setPrintAllDocs] = useState<boolean>(false);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [subOutcomes, setSubOutcomes] = useState<Record<string, SubOutcomeState>>({});
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = (e: MediaQueryListEvent | MediaQueryList) => {
      setIsMobile(e.matches);
      if (!e.matches) setMobileDrawerOpen(false);
    };
    onChange(mq);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const el = stageWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setStageWidth(w);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fitScale = useMemo(() => {
    if (!stageWidth || stageWidth >= 840) return 1;
    return Math.min(1, Math.max(0.36, (stageWidth - 16) / 804));
  }, [stageWidth]);

  const effectiveScale = zoomMode === 'fit' ? fitScale : zoomMode;

  const selectDocTab = (tab: PaperDocTab) => {
    setActiveTab(tab);
    if (isMobile) setMobileDrawerOpen(false);
  };

  const toggleSubOutcome = (subQuestionId: string, nextState: SubOutcomeState) => {
    const key = `${packet.variantCode}:${subQuestionId}`;
    setSubOutcomes((prev) => {
      if (prev[key] === nextState) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return { ...prev, [key]: nextState };
    });
  };

  const resetSubOutcomesForVariant = () => {
    const prefix = `${packet.variantCode}:`;
    setSubOutcomes((prev) => {
      const next: Record<string, SubOutcomeState> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(prefix)) next[k] = v;
      }
      return next;
    });
  };

  const handleDownloadPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    setExportError(null);
    const prevZoom = stageRef.current?.style.zoom ?? '';
    try {
      if (stageRef.current) stageRef.current.style.zoom = '1';
      const tabSuffix = printAllDocs ? 'all' : activeTab;
      const safeTrack = packet.track.replace(/[^A-Za-z0-9_-]/g, '');
      const fileName = `QED-${safeTrack}-${packet.variantCode}-${tabSuffix}.pdf`;
      await exportStageSheetsToPdf(stageRef.current, fileName);
    } catch (err: unknown) {
      setExportError(
        err instanceof Error ? err.message : 'تعذّر إنشاء ملف PDF حالياً.'
      );
    } finally {
      if (stageRef.current) stageRef.current.style.zoom = prevZoom;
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
      const isGeoDomain = /هندسة|أشكال|فضاء/.test(item.domainAr);

      const hasCanonicalSvg = Boolean(item.figureSvg);
      // If the exercise asks the student to construct/draw the figure themselves ("أنشئ الشكل"),
      // never auto-inject a partial procedural fallback SVG on the intro or subsequent sub-questions.
      const hasStudentConstructionSub = structure.subQuestions.some((s) =>
        /أنشئ\s+الشكل|ارسم\s+الشكل|أنجز\s+الشكل|مثّل\s+الشكل/.test(s.text)
      );
      const introGeoDet =
        !hasCanonicalSvg && !hasStudentConstructionSub && structure.isMultiPart && sharedIntroText
          ? detectGeoContext(
              sharedIntroText,
              isGeoDomain ? 'GEO' : undefined,
              item.hasFigure,
              item.actionVerbAr,
              item.lessonTitleAr
            )
          : null;
      const showIntroFigure =
        !hasCanonicalSvg &&
        !hasStudentConstructionSub &&
        Boolean(introGeoDet && hasRenderableGeoVisual(introGeoDet));

      const subEntries = structure.subQuestions.map((sub) => {
        const classification = classifySubQuestion({
          subText: sub.text,
          subItems: sub.items,
          sharedIntro: sharedIntroText,
          fullExerciseText: item.statementAr,
          domainAr: item.domainAr,
          track: packet.track,
          hasFigure: item.hasFigure && !hasCanonicalSvg,
          actionVerbAr: item.actionVerbAr,
          isMultiPart: structure.isMultiPart,
        });
        // Bind sub-question figures strictly to the sub-question's own prompt text/symbols
        // and NEVER render a fallback procedural figure when a verified canonical SVG is attached
        // or when the student is asked to construct the figure themselves.
        const geoDet = detectGeoContext(
          structure.isMultiPart ? sub.text : item.statementAr,
          isGeoDomain ? 'GEO' : undefined,
          !hasCanonicalSvg && item.hasFigure && !structure.isMultiPart,
          structure.isMultiPart ? '' : item.actionVerbAr,
          structure.isMultiPart ? '' : item.lessonTitleAr
        );
        const isDuplicateOfIntro =
          hasCanonicalSvg ||
          hasStudentConstructionSub ||
          (showIntroFigure &&
            introGeoDet &&
            geoDet.schematic !== null &&
            geoDet.schematic === introGeoDet.schematic);
        return {
          sub,
          classification,
          geoDet,
          showFigure:
            !hasCanonicalSvg &&
            !hasStudentConstructionSub &&
            !isDuplicateOfIntro &&
            hasRenderableGeoVisual(geoDet),
        };
      });

      return {
        item,
        structure,
        subEntries,
        introGeoDet,
        showIntroFigure,
      };
    });
  }, [packet]);

  const showStudentDoc = printAllDocs || activeTab === 'student';
  const showSummaryDoc = printAllDocs || activeTab === 'summary';
  const showBlueprintDoc = hasEducatorPack && (printAllDocs || activeTab === 'blueprint');
  const showEducatorDoc = hasEducatorPack && (printAllDocs || activeTab === 'educator');
  const showCardsDoc = hasEducatorPack && (printAllDocs || activeTab === 'cards');

  const blueprintRows = useMemo(() => {
    if (!packet.educatorItems) return [];
    const rows: Array<{
      questionNumber: number;
      exerciseLabelAr: string;
      sub: PaperSubQuestionSkillTarget;
    }> = [];
    for (const edu of packet.educatorItems) {
      const studentMatch = packet.studentItems.find((s) => s.questionNumber === edu.questionNumber);
      const exLabel = formatExerciseOrdinal(edu.questionNumber, studentMatch?.sectionRole);
      const list: PaperSubQuestionSkillTarget[] =
        edu.subQuestionSkills && edu.subQuestionSkills.length > 0
          ? edu.subQuestionSkills
          : [
              {
                subQuestionId: `EX${edu.questionNumber}-Q1`,
                marker: 'س1',
                promptPreviewAr: studentMatch?.titleAr || edu.lessonTitleAr,
                targetSkillId: edu.skillId,
                targetSkillNameAr: edu.lessonTitleAr,
                domainAr: studentMatch?.domainAr || '',
                prereqSkills: edu.backtrack
                  ? [
                      {
                        skillId: edu.backtrack.prereqTrack,
                        titleAr: `${edu.backtrack.prereqTitleAr} (${edu.backtrack.prereqTrack})`,
                      },
                    ]
                  : [],
                cognitiveActionAr: 'تطبيق منهجي',
                textbookRefAr: edu.textbookRefAr || studentMatch?.textbookRefAr || null,
                textbookPageId: edu.textbookPageId || null,
                points: studentMatch?.points ?? null,
              },
            ];
      for (const sub of list) {
        rows.push({
          questionNumber: edu.questionNumber,
          exerciseLabelAr: exLabel,
          sub,
        });
      }
    }
    return rows;
  }, [packet.educatorItems, packet.studentItems]);

  const skillRollup = useMemo(() => {
    const map = new Map<
      string,
      {
        skillId: string;
        skillNameAr: string;
        domainAr: string;
        textbookRefAr: string | null;
        textbookPageId: string | null;
        questionRefs: string[];
        outcomes: SubOutcomeState[];
      }
    >();
    for (const row of blueprintRows) {
      const { sub, questionNumber } = row;
      const existing = map.get(sub.targetSkillId) ?? {
        skillId: sub.targetSkillId,
        skillNameAr: sub.targetSkillNameAr,
        domainAr: sub.domainAr,
        textbookRefAr: sub.textbookRefAr,
        textbookPageId: sub.textbookPageId,
        questionRefs: [],
        outcomes: [],
      };
      existing.questionRefs.push(`ت${questionNumber} · ${sub.marker}`);
      const outcome = subOutcomes[`${packet.variantCode}:${sub.subQuestionId}`];
      if (outcome) existing.outcomes.push(outcome);
      if (!existing.textbookRefAr && sub.textbookRefAr) {
        existing.textbookRefAr = sub.textbookRefAr;
        existing.textbookPageId = sub.textbookPageId;
      }
      map.set(sub.targetSkillId, existing);
    }
    return Array.from(map.values()).map((entry) => {
      let statusAr = 'غير مقيّم بعد';
      let statusTone: 'neutral' | 'mastered' | 'probe' | 'gap' = 'neutral';
      if (entry.outcomes.length > 0) {
        if (entry.outcomes.includes('prereq_gap')) {
          statusAr = 'فجوة قبلية — رجوع للأساسيات';
          statusTone = 'gap';
        } else if (entry.outcomes.includes('skill_gap')) {
          statusAr = 'فجوة مهارة — معالجة موجّهة';
          statusTone = 'gap';
        } else if (entry.outcomes.includes('slip')) {
          statusAr = 'هفوة محتملة — تحقّق بمسبار';
          statusTone = 'probe';
        } else if (entry.outcomes.length === entry.questionRefs.length) {
          statusAr = 'إتقان مقدّر (مستقل)';
          statusTone = 'mastered';
        } else {
          statusAr = `جزئي (${entry.outcomes.length}/${entry.questionRefs.length})`;
          statusTone = 'probe';
        }
      }
      return { ...entry, statusAr, statusTone };
    });
  }, [blueprintRows, subOutcomes, packet.variantCode]);

  const markedBlueprintCount = useMemo(() => {
    const prefix = `${packet.variantCode}:`;
    return Object.keys(subOutcomes).filter((k) => k.startsWith(prefix)).length;
  }, [subOutcomes, packet.variantCode]);

  const resolvedAgeTier: 'T1' | 'T2' | 'T3' | 'T4' =
    packet.ageTier ||
    (isEarlyPrimary
      ? 'T1'
      : packet.cycle === 'Primary'
        ? 'T2'
        : packet.cycle === 'Middle'
          ? 'T3'
          : 'T4');
  const tierClass = `is-tier-${resolvedAgeTier.toLowerCase()}`;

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
      loopFootAr?: string;
    }> = [];

    for (const edu of packet.educatorItems) {
      const refCode = `${packet.variantCode} · ت${edu.questionNumber}`;
      if (edu.probe?.promptAr) {
        cards.push({
          id: `probe-${edu.questionNumber}`,
          kind: 'probe',
          kickerAr: 'مسبار فارق (0 تلميحات)',
          code: refCode,
          lessonAr: edu.lessonTitleAr,
          subNote: 'دليل غير كافٍ — يتطلّب مسباراً قبل تأكيد التصوّر الخاطئ',
          bodyText: edu.probe.promptAr,
          keyText: edu.probe.expectedAnswerAr,
        });
      }
      if (edu.backtrack) {
        cards.push({
          id: `back-${edu.questionNumber}`,
          kind: 'backtrack',
          kickerAr: `فجوة مشتبه بها — قبلي (${edu.backtrack.prereqTrack})`,
          code: refCode,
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
          kickerAr: 'تدرّج المعالجة (مثال + تلميحات)',
          code: refCode,
          lessonAr: edu.lessonTitleAr,
          subNote: edu.remediationLoop?.workedExampleAr || undefined,
          hints: edu.hints,
        });
      }
      if (edu.transferPromptAr) {
        cards.push({
          id: `trans-${edu.questionNumber}`,
          kind: 'transfer',
          kickerAr: 'مهمة انتقال مستقلة (0 تلميحات)',
          code: refCode,
          lessonAr: edu.lessonTitleAr,
          bodyText: edu.transferPromptAr,
          loopFootAr:
            edu.remediationLoop?.delayedRetentionCheckAr ||
            'فحص احتفاظ مؤجّل (5–7 أيام دون تلميحات) للتثبّت من الإتقان.',
        });
      }
    }
    return cards;
  }, [packet.educatorItems, packet.variantCode]);

  const activeTabTitleAr =
    activeTab === 'student'
      ? packet.packetMode === 'bem_20'
        ? 'موضوع BEM (20 ن)'
        : 'ورقة التلميذ (A4)'
      : activeTab === 'summary'
        ? 'خلاصة التقييم'
        : activeTab === 'blueprint'
          ? 'خريطة المهارات'
          : activeTab === 'educator'
            ? 'التصحيح النموذجي'
            : 'بطاقات المعالجة';

  const sidebarExpanded = isMobile ? true : !sidebarCollapsed;

  return (
    <div className="qp-studio">
      {/* ==================== MOBILE COMPACT TOP BAR (< 1024px) ==================== */}
      {isMobile && (
        <header className="qp-mobile-bar no-print">
          <div className="qp-mobile-bar-group">
            <button
              type="button"
              className="qp-side-collapse-btn"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="فتح قائمة النسخة الورقية"
              title="فتح القائمة"
            >
              <Menu size={17} />
            </button>
            <button
              type="button"
              className="qp-side-collapse-btn"
              onClick={onBack}
              aria-label="العودة إلى الإعداد"
              title="العودة إلى الإعداد"
            >
              <ArrowRight size={16} />
            </button>
            <span dir="ltr" className="qp-side-brand" aria-hidden="true">
              <span>QED</span>
              <span className="qp-side-stamp" />
            </span>
          </div>

          <span className="qp-mobile-bar-title">{activeTabTitleAr}</span>

          <div className="qp-mobile-bar-group">
            {onToggleDark && (
              <button
                type="button"
                className="qp-side-collapse-btn"
                onClick={onToggleDark}
                aria-label={darkMode ? 'الوضع النهاري' : 'الوضع الداكن'}
                title={darkMode ? 'الوضع النهاري' : 'الوضع الداكن'}
              >
                <Contrast size={15} />
              </button>
            )}
            <button
              type="button"
              className="qp-print-btn qp-mobile-pdf-btn"
              disabled={exportingPdf}
              onClick={() => void handleDownloadPdf()}
              aria-label="تحميل PDF"
              title="تحميل PDF"
            >
              {exportingPdf ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              <span>PDF</span>
            </button>
          </div>
        </header>
      )}

      {/* ==================== SCREEN-ONLY COLLAPSIBLE ARCHIVAL SIDEBAR (DRAWER ON MOBILE) ==================== */}
      {(!isMobile || mobileDrawerOpen) && (
      <div
        className={isMobile ? 'qp-drawer-backdrop no-print' : 'qp-sidebar-host no-print'}
        onClick={isMobile ? () => setMobileDrawerOpen(false) : undefined}
      >
      <aside
        className={`qp-sidebar no-print ${!sidebarExpanded ? 'collapsed' : ''} ${isMobile ? 'is-mobile-drawer' : ''}`}
        aria-label="أدوات النسخة الورقية"
        onClick={isMobile ? (e) => e.stopPropagation() : undefined}
      >
        <div className="qp-side-top">
          {/* Top Rail Header: Brand + Collapse / Close Toggle */}
          <div className="qp-side-head">
            {sidebarExpanded && (
              <div className="qp-side-brand-wrap">
                <span dir="ltr" className="qp-side-brand" aria-hidden="true">
                  <span>QED</span>
                  <span className="qp-side-stamp" />
                </span>
                <span className="qp-side-brand-sub">{packet.track}</span>
              </div>
            )}
            {isMobile ? (
              <button
                type="button"
                className="qp-side-collapse-btn"
                onClick={() => setMobileDrawerOpen(false)}
                title="إغلاق القائمة"
                aria-label="إغلاق القائمة"
              >
                <X size={16} />
              </button>
            ) : (
              <button
                type="button"
                className="qp-side-collapse-btn"
                onClick={() => setSidebarCollapsed((c) => !c)}
                title={sidebarCollapsed ? 'توسيع الشريط الجانبي' : 'طيّ إلى شريط الأيقونات'}
                aria-label={sidebarCollapsed ? 'توسيع الشريط الجانبي' : 'طيّ إلى شريط الأيقونات'}
              >
                {sidebarCollapsed ? <PanelRightOpen size={16} /> : <PanelRightClose size={16} />}
              </button>
            )}
          </div>

          {sidebarExpanded && (
            <div className="qp-side-meta">
              <div className="qp-side-track">{packet.trackLabelAr}</div>
              <div className="qp-side-sub">
                <span>{packet.termLabelAr}</span>
                <span aria-hidden="true">·</span>
                {renderVariantCode(packet.variantCode)}
              </div>
            </div>
          )}

          {/* Section 1: Documents */}
          <div className="qp-side-section">
            {sidebarExpanded && <div className="qp-side-label">المستندات</div>}
            <nav className="qp-side-nav" role="tablist" aria-orientation="vertical">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'student'}
                className={`qp-side-item ${activeTab === 'student' ? 'active' : ''}`}
                onClick={() => selectDocTab('student')}
                title="ورقة التلميذ (A4)"
              >
                <span className="qp-side-item-main">
                  <FileText size={15} className="qp-side-ico" />
                  {sidebarExpanded && <span>ورقة التلميذ</span>}
                </span>
                {sidebarExpanded && <span className="qp-side-tag">A4</span>}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'summary'}
                className={`qp-side-item ${activeTab === 'summary' ? 'active' : ''}`}
                onClick={() => selectDocTab('summary')}
                title="خلاصة التقييم"
              >
                <span className="qp-side-item-main">
                  <ClipboardCheck size={15} className="qp-side-ico" />
                  {sidebarExpanded && <span>خلاصة التقييم</span>}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'blueprint'}
                className={`qp-side-item ${activeTab === 'blueprint' ? 'active' : ''}`}
                onClick={() => selectDocTab('blueprint')}
                title="خريطة المهارات"
              >
                <span className="qp-side-item-main">
                  <Grid3x3 size={15} className="qp-side-ico" />
                  {sidebarExpanded && <span>خريطة المهارات</span>}
                </span>
                {sidebarExpanded && !hasEducatorPack && <Lock size={12} className="qp-side-lock" />}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'educator'}
                className={`qp-side-item ${activeTab === 'educator' ? 'active' : ''}`}
                onClick={() => selectDocTab('educator')}
                title="التصحيح النموذجي"
              >
                <span className="qp-side-item-main">
                  <CheckSquare size={15} className="qp-side-ico" />
                  {sidebarExpanded && <span>التصحيح النموذجي</span>}
                </span>
                {sidebarExpanded && !hasEducatorPack && <Lock size={12} className="qp-side-lock" />}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'cards'}
                className={`qp-side-item ${activeTab === 'cards' ? 'active' : ''}`}
                onClick={() => selectDocTab('cards')}
                title="بطاقات المعالجة (A6)"
              >
                <span className="qp-side-item-main">
                  <Layers size={15} className="qp-side-ico" />
                  {sidebarExpanded && <span>بطاقات المعالجة</span>}
                </span>
                {sidebarExpanded && (
                  <span className="qp-side-tag">
                    {!hasEducatorPack ? <Lock size={12} className="qp-side-lock" /> : 'A6'}
                  </span>
                )}
              </button>
            </nav>
          </div>

          {/* Section 2: Packet Mode (4AM) + Regenerate */}
          <div className="qp-side-section">
            {sidebarExpanded && <div className="qp-side-label">النموذج</div>}
            {sidebarExpanded && packet.track === '4AM' && onSwitchPacketMode && (
              <div className="qp-side-mode-list">
                <button
                  type="button"
                  className={`qp-side-item ${packet.packetMode !== 'bem_20' ? 'active' : ''}`}
                  disabled={regenerating}
                  onClick={() => {
                    onSwitchPacketMode('diagnostic');
                    if (isMobile) setMobileDrawerOpen(false);
                  }}
                >
                  <span>بطاقة تشخيصية</span>
                </button>
                <button
                  type="button"
                  className={`qp-side-item ${packet.packetMode === 'bem_20' ? 'active' : ''}`}
                  disabled={regenerating}
                  onClick={() => {
                    onSwitchPacketMode('bem_20');
                    if (isMobile) setMobileDrawerOpen(false);
                  }}
                >
                  <span>موضوع BEM</span>
                  <span className="qp-side-tag">20 ن</span>
                </button>
              </div>
            )}

            <button
              type="button"
              className="qp-side-ghost"
              disabled={regenerating}
              onClick={() => {
                onRegenerate();
                if (isMobile) setMobileDrawerOpen(false);
              }}
              title="توليد نموذج آخر"
            >
              <RefreshCw size={14} className={regenerating ? 'animate-spin' : ''} />
              {sidebarExpanded && <span>{regenerating ? 'جاري التجهيز…' : 'توليد نموذج آخر'}</span>}
            </button>

            {!hasEducatorAuth && (
              <button
                type="button"
                className="qp-side-ghost"
                onClick={() => {
                  onOpenEducatorUnlock();
                  if (isMobile) setMobileDrawerOpen(false);
                }}
                title="دخول الأستاذ"
              >
                <Lock size={14} />
                {sidebarExpanded && <span>دخول الأستاذ</span>}
              </button>
            )}
          </div>
        </div>

        {/* Bottom: Export, Print & Back */}
        <div className="qp-side-footer">
          {exportError && sidebarExpanded && (
            <div className="qp-side-error" role="alert">
              {exportError}
            </div>
          )}

          {sidebarExpanded && (
            <label className="qp-util-check">
              <input
                type="checkbox"
                checked={printAllDocs}
                onChange={(e) => setPrintAllDocs(e.target.checked)}
                style={{ accentColor: '#25788C' }}
              />
              <span>طباعة وتصدير كل المستندات</span>
            </label>
          )}

          <button
            type="button"
            className="qp-side-print-outline"
            disabled={exportingPdf}
            onClick={handleVectorPrint}
            title="طباعة / PDF متّجه"
          >
            <Printer size={15} />
            {sidebarExpanded && <span>طباعة / PDF متّجه</span>}
          </button>

          <button
            type="button"
            className="qp-print-btn qp-side-btn-full"
            disabled={exportingPdf}
            onClick={() => void handleDownloadPdf()}
            title="تحميل PDF"
          >
            {exportingPdf ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Download size={15} />
            )}
            {sidebarExpanded && <span>{exportingPdf ? 'جاري إنشاء PDF…' : 'تحميل PDF'}</span>}
          </button>

          {onToggleDark && (
            <button
              type="button"
              className="qp-side-ghost"
              onClick={onToggleDark}
              title={darkMode ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الداكن'}
            >
              <Contrast size={14} />
              {sidebarExpanded && <span>{darkMode ? 'الوضع النهاري' : 'الوضع الداكن'}</span>}
            </button>
          )}

          <button
            type="button"
            className="qp-side-ghost qp-side-back-foot"
            onClick={onBack}
            title="العودة"
          >
            <ArrowRight size={14} />
            {sidebarExpanded && <span>العودة إلى الإعداد</span>}
          </button>
        </div>
      </aside>
      </div>
      )}

      {/* ==================== A4 PAPER STAGE ==================== */}
      <div ref={stageWrapRef} className="qp-stage-wrap">
        <main
          ref={stageRef}
          className="qp-stage"
          style={
            effectiveScale !== 1
              ? {
                  zoom: effectiveScale,
                  padding: effectiveScale < 0.85 ? '10px 6px 84px' : undefined,
                }
              : undefined
          }
        >
        {/* ---------------- DOCUMENT 1: STUDENT PAPER (A4) ---------------- */}
        {showStudentDoc && (
          <article
            className={`qp-sheet ${tierClass} ${isEarlyPrimary ? 'is-primary-early' : ''}`}
          >
            <header className="qp-masthead">
              <div className="qp-head-row">
                <div className="qp-head-right" style={{ whiteSpace: 'nowrap' }}>
                  <strong>الرياضيات</strong>
                  <span> — {packet.trackLabelAr}</span>
                </div>
                <div className="qp-head-left" style={{ flexWrap: 'wrap', justifyContent: 'flex-end', gap: '4px 10px' }}>
                  <span style={{ whiteSpace: 'nowrap' }}>{packet.schoolYearAr} · {packet.termLabelAr}</span>
                  {packet.packetMode === 'bem_20' && packet.totalPoints === 20 && (
                    <span className="qp-ex-meta" dir="rtl" style={{ whiteSpace: 'nowrap' }}>التنقيط: 20 ن</span>
                  )}
                  <span className="qp-mono-ref">{renderVariantCode(packet.variantCode)}</span>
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
                          {formatExerciseOrdinal(item.questionNumber, item.sectionRole)}
                        </span>
                        {item.qaGate &&
                          item.qaGate !== 'published' &&
                          item.qaGate !== 'approved' && (
                            <span className="qp-qa-preview-badge">
                              معاينة الأستاذ: {item.qaBadgeAr || item.qaGate}
                            </span>
                          )}
                      </h2>
                      {item.points !== null && item.points > 0 && (
                        <span className="qp-ex-meta" dir="rtl">({item.points} ن)</span>
                      )}
                    </div>

                    {structure.introLines.length > 0 && (
                      <div className="qp-ex-intro">
                        {structure.introLines.map((ln, li) => (
                          <div key={li}>
                            <MathText text={ln.text} inlineOnly />
                          </div>
                        ))}
                      </div>
                    )}

                    {item.figureSvg ? (
                      <CanonicalSvgFigure
                        svg={item.figureSvg}
                        captionAr={item.figureCaptionAr}
                      />
                    ) : (
                      showIntroFigure &&
                      introGeoDet && (
                        <div className="qp-figure-wrap">
                          <GeoGraphFigure
                            detection={introGeoDet}
                            hasFigure={item.hasFigure}
                            bare
                            monochrome
                          />
                        </div>
                      )
                    )}

                    {!structure.isMultiPart && item.isolatedEntryGivensAr && (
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
                              <MathText text={sub.text} inlineOnly />
                              {sub.items.length > 0 &&
                                classification.primitive !== 'operations_list' &&
                                classification.primitive !== 'grid_table' && (
                                  <div className="qp-ops-cols" style={{ marginTop: 4 }}>
                                    {sub.items.map((subItem, si) => (
                                      <div key={si} className="qp-op-expr">
                                        <MathText text={subItem} inlineOnly />
                                      </div>
                                    ))}
                                  </div>
                                )}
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
                            compactMode={subEntries.length >= 3 || packet.packetMode === 'bem_20'}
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
                  <span className="qp-mono-ref">{renderVariantCode(packet.variantCode)}</span>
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
                  <th style={{ width: '24%' }}>التمرين / الموضوع</th>
                  {packet.packetMode === 'bem_20' ? (
                    <>
                      <th style={{ width: '16%' }}>التنقيط</th>
                      <th style={{ width: '20%' }}>العلامة المحصّلة</th>
                      <th style={{ width: '40%' }}>ملاحظات التصحيح والتوجيه</th>
                    </>
                  ) : (
                    <>
                      <th style={{ width: '18%' }}>متقن بمفرده</th>
                      <th style={{ width: '18%' }}>بمساعدة</th>
                      <th style={{ width: '18%' }}>للمراجعة</th>
                      <th style={{ width: '22%' }}>ملاحظات الأستاذ</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {packet.studentItems.map((it, idx) => {
                  const isSituation = packet.packetMode === 'bem_20' && it.points === 8;
                  const exLabel = isSituation
                    ? 'الوضعية الإدماجية'
                    : `التمرين ${idx + 1}`;
                  return (
                    <tr key={it.questionNumber}>
                      <td style={{ textAlign: 'right', padding: '8px 10px', fontWeight: 700 }}>
                        {exLabel}
                      </td>
                      {packet.packetMode === 'bem_20' ? (
                        <>
                          <td style={{ textAlign: 'center', padding: '8px' }}>
                            {it.points ?? '—'} ن
                          </td>
                          <td style={{ textAlign: 'center', padding: '8px', color: '#78716C' }}>
                            <span dir="ltr" style={{ unicodeBidi: 'isolate', whiteSpace: 'nowrap' }}>
                              ...... / {it.points ?? '—'}
                            </span>
                          </td>
                          <td style={{ padding: '8px 10px' }} />
                        </>
                      ) : (
                        <>
                          <td style={{ textAlign: 'center', padding: '8px' }}>☐</td>
                          <td style={{ textAlign: 'center', padding: '8px' }}>☐</td>
                          <td style={{ textAlign: 'center', padding: '8px' }}>☐</td>
                          <td style={{ padding: '8px 10px' }} />
                        </>
                      )}
                    </tr>
                  );
                })}
                {packet.packetMode === 'bem_20' && (
                  <tr>
                    <td style={{ textAlign: 'right', padding: '9px 10px', fontWeight: 800 }}>
                      المجموع العام
                    </td>
                    <td style={{ textAlign: 'center', padding: '9px', fontWeight: 800 }}>
                      {packet.totalPoints ?? 20} ن
                    </td>
                    <td style={{ textAlign: 'center', padding: '9px', fontWeight: 800 }}>
                      <span dir="ltr" style={{ unicodeBidi: 'isolate', whiteSpace: 'nowrap' }}>
                        ...... / {packet.totalPoints ?? 20}
                      </span>
                    </td>
                    <td style={{ padding: '9px 10px' }} />
                  </tr>
                )}
              </tbody>
            </table>

            <div className="qp-footnote">
              <strong>توجيهات المتابعة ({renderVariantCode(packet.variantCode)}): </strong>
              في حال تعثّر التلميذ في أحد التمارين، يُنصح بمراجعة درس المحور الموافق في الكتاب المدرسي ثم إعادة حلّ تمرين مشابه بمفرده.
            </div>
          </article>
        )}

        {/* ---------------- EDUCATOR ACCESS GATE (SCREEN ONLY) ---------------- */}
        {!hasEducatorPack &&
          (activeTab === 'blueprint' || activeTab === 'educator' || activeTab === 'cards') &&
          !printAllDocs && (
            <section className="qp-gate-notice no-print">
              <Lock size={20} />
              <h3>
                {activeTab === 'blueprint'
                  ? 'خريطة المهارات المستهدفة مخصّصة للأستاذ (مخفية عن التلميذ أثناء الاختبار)'
                  : 'التصحيح مخصّص للأستاذ'}
              </h3>
              <button type="button" className="qp-print-btn" onClick={onOpenEducatorUnlock}>
                دخول الأستاذ
              </button>
            </section>
          )}

        {/* ---------------- DOCUMENT 2B: SKILL BLUEPRINT & SUB-QUESTION TRACKER ---------------- */}
        {showBlueprintDoc && blueprintRows.length > 0 && (
          <article className={`qp-sheet ${printAllDocs ? 'qp-page-break' : ''}`}>
            <header className="qp-masthead">
              <div className="qp-head-row">
                <div className="qp-head-right">
                  <strong>خريطة المهارات المستهدفة حسب كل سؤال</strong>
                  <span> — {packet.trackLabelAr}</span>
                </div>
                <div className="qp-head-left">
                  <span>{packet.termLabelAr}</span>
                  <span className="qp-mono-ref">{packet.variantCode}</span>
                </div>
              </div>
              <div className="qp-bp-meta-strip">
                <span>
                  المهارات المغطّاة: <strong>{skillRollup.length}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  الأسئلة الفرعية المتتبَّعة: <strong>{blueprintRows.length}</strong>
                </span>
                {markedBlueprintCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="no-print">
                      المقيَّم: <strong>{markedBlueprintCount}/{blueprintRows.length}</strong>
                    </span>
                    <button
                      type="button"
                      className="qp-bp-reset no-print"
                      onClick={resetSubOutcomesForVariant}
                    >
                      إعادة ضبط التقييم
                    </button>
                  </>
                )}
              </div>
            </header>

            <section className="qp-bp-section">
              <h3 className="qp-bp-heading">1. ملخّص تغطية المهارات والحالة التشخيصية</h3>
              <table className="qp-edu-table qp-bp-table">
                <thead>
                  <tr>
                    <th style={{ width: '13%' }}>رمز المهارة</th>
                    <th style={{ width: '34%' }}>المهارة المستهدفة</th>
                    <th style={{ width: '21%' }}>الأسئلة الفرعية</th>
                    <th style={{ width: '16%' }}>مرجع الكتاب</th>
                    <th style={{ width: '16%' }}>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {skillRollup.map((sk) => (
                    <tr key={sk.skillId}>
                      <td className="qp-bp-code" dir="ltr">
                        {sk.skillId}
                      </td>
                      <td>
                        <div className="qp-bp-skill-title">{sk.skillNameAr}</div>
                        {sk.domainAr && <div className="qp-bp-submeta">{sk.domainAr}</div>}
                      </td>
                      <td className="qp-bp-refs">{sk.questionRefs.join(' · ')}</td>
                      <td>
                        {sk.textbookRefAr ? (
                          sk.textbookPageId && onOpenTextbookPage ? (
                            <button
                              type="button"
                              className="qp-bp-book-link"
                              onClick={() => onOpenTextbookPage(sk.textbookPageId!)}
                            >
                              {sk.textbookRefAr}
                            </button>
                          ) : (
                            <span className="qp-bp-submeta">{sk.textbookRefAr}</span>
                          )
                        ) : (
                          <span className="qp-bp-muted">—</span>
                        )}
                      </td>
                      <td>
                        <span className={`qp-bp-status is-${sk.statusTone}`}>{sk.statusAr}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="qp-bp-section">
              <h3 className="qp-bp-heading">2. جدول تتبّع المهارة المستهدفة لكل سؤال فرعي</h3>
              <table className="qp-edu-table qp-bp-table">
                <thead>
                  <tr>
                    <th style={{ width: '12%' }}>السؤال</th>
                    <th style={{ width: '38%' }}>المهارة المستهدفة ونصّ السؤال</th>
                    <th style={{ width: '22%' }}>المكتسبات القبلية والكتاب</th>
                    <th style={{ width: '28%' }}>تتبّع أداء التلميذ (4 حالات)</th>
                  </tr>
                </thead>
                <tbody>
                  {blueprintRows.map(({ questionNumber, exerciseLabelAr, sub }) => {
                    const currentOutcome =
                      subOutcomes[`${packet.variantCode}:${sub.subQuestionId}`] ?? null;
                    return (
                      <tr key={sub.subQuestionId}>
                        <td>
                          <div className="qp-bp-q-index">
                            ت{questionNumber} · {sub.marker}
                          </div>
                          <div className="qp-bp-submeta">{exerciseLabelAr}</div>
                          {sub.points !== null && (
                            <div className="qp-bp-submeta">({sub.points} ن)</div>
                          )}
                        </td>
                        <td>
                          <div className="qp-bp-target-line">
                            <span className="qp-bp-code" dir="ltr">
                              {sub.targetSkillId}
                            </span>
                            <span aria-hidden="true">·</span>
                            <strong>{sub.targetSkillNameAr}</strong>
                          </div>
                          <div className="qp-bp-prompt">
                            <MathText text={sub.promptPreviewAr} inlineOnly />
                          </div>
                          <div className="qp-bp-submeta">{sub.cognitiveActionAr}</div>
                        </td>
                        <td>
                          {sub.prereqSkills.length > 0 ? (
                            <div className="qp-bp-prereqs">
                              {sub.prereqSkills.map((pr) => (
                                <div key={pr.skillId} className="qp-bp-prereq-row">
                                  <span className="qp-bp-code-sm" dir="ltr">
                                    {pr.skillId}
                                  </span>{' '}
                                  <span>{pr.titleAr}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="qp-bp-muted">—</span>
                          )}
                          {sub.textbookRefAr && (
                            <div className="qp-bp-book-row">
                              {sub.textbookPageId && onOpenTextbookPage ? (
                                <button
                                  type="button"
                                  className="qp-bp-book-link"
                                  onClick={() => onOpenTextbookPage(sub.textbookPageId!)}
                                >
                                  {sub.textbookRefAr}
                                </button>
                              ) : (
                                <span className="qp-bp-submeta">{sub.textbookRefAr}</span>
                              )}
                            </div>
                          )}
                        </td>
                        <td>
                          {/* Interactive 4-state selector on screen */}
                          <div className="qp-bp-seg no-print" role="group" aria-label={`تقييم ${sub.subQuestionId}`}>
                            {SUB_OUTCOME_OPTIONS.map((opt) => {
                              const isActive = currentOutcome === opt.state;
                              return (
                                <button
                                  key={opt.state}
                                  type="button"
                                  aria-pressed={isActive}
                                  onClick={() => toggleSubOutcome(sub.subQuestionId, opt.state)}
                                  className={`qp-bp-seg-btn is-${opt.state} ${isActive ? 'is-active' : ''}`}
                                >
                                  {opt.labelAr}
                                </button>
                              );
                            })}
                          </div>
                          {/* Crisp monochrome checkboxes when printed */}
                          <div className="qp-bp-print-checks print-only-checks">
                            {SUB_OUTCOME_OPTIONS.map((opt) => (
                              <span key={opt.state} className="qp-edu-chk">
                                <span className="qp-sq">
                                  {currentOutcome === opt.state ? '✓' : ''}
                                </span>
                                <span>{opt.shortAr}</span>
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>

            <div className="qp-footnote">
              <strong>قاعدة الصدق البيداغوجي ({packet.variantCode}): </strong>
              تبقى رموز وأسماء المهارات مخفيّة عن ورقة التلميذ أثناء الإنجاز حتى لا يُكشَف المسعى الرياضي، وتُستعمل هنا للتصحيح الدقيق حسب كل سؤال فرعي وتوجيه المعالجة مباشرة إلى صفحة الكتاب المدرسي والمسبار الفارق.
            </div>
          </article>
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
                      <div style={{ fontWeight: 700, marginBottom: 2 }}>
                        {edu.lessonTitleAr}
                      </div>
                      {edu.subQuestionSkills && edu.subQuestionSkills.length > 0 && (
                        <div className="qp-edu-skill-map">
                          {edu.subQuestionSkills.map((sq, sqIdx) => (
                            <React.Fragment key={sq.subQuestionId}>
                              {sqIdx > 0 && <span aria-hidden="true"> · </span>}
                              <span>
                                {sq.marker}{' '}
                                <span className="qp-bp-code-sm" dir="ltr">
                                  {sq.targetSkillId}
                                </span>
                              </span>
                            </React.Fragment>
                          ))}
                        </div>
                      )}
                      <SolutionStepLines text={edu.expectedAnswerAr} extraMarginLines={0} />
                      {edu.solutionFigureSvg && (
                        <figure
                          className="qp-edu-solution-figure"
                          style={{
                            marginTop: 8,
                            padding: 6,
                            border: '1px solid #D6D3D1',
                            borderRadius: 4,
                            background: '#FFFFFF',
                          }}
                        >
                          <div
                            dir="ltr"
                            style={{ maxWidth: 320, margin: '0 auto' }}
                            dangerouslySetInnerHTML={{ __html: edu.solutionFigureSvg }}
                          />
                          <figcaption
                            style={{
                              fontSize: 11,
                              color: '#57534E',
                              textAlign: 'center',
                              marginTop: 4,
                            }}
                          >
                            الشكل التوضيحي للحل النموذجي (محجوب عن ورقة التلميذ)
                          </figcaption>
                        </figure>
                      )}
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
                          <span>إتقان مقدّر (0 تلميحات)</span>
                        </span>
                        <span className="qp-edu-chk">
                          <span className="qp-sq" />
                          <span>أداء بمساعدة (≠ إتقان)</span>
                        </span>
                        <span className="qp-edu-chk">
                          <span className="qp-sq" />
                          <span>دليل غير كافٍ — مسبار</span>
                        </span>
                        <span className="qp-edu-chk">
                          <span className="qp-sq" />
                          <span>فرضية تصوّر خاطئ</span>
                        </span>
                        <span className="qp-edu-chk">
                          <span className="qp-sq" />
                          <span>فجوة مشتبه بها (قبلي)</span>
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="qp-footnote">
              <strong>توجيه التفويج والمعالجة ({packet.variantCode}): </strong>
              لكل فجوة مؤكّدة: (1) مثال محلول ← (2) تدريب موجّه بـ 4 تلميحات ← (3) مهمة انتقال مستقلة (0 تلميحات) ← (4) فحص احتفاظ بعد 5–7 أيام.
              <div style={{ marginTop: 4 }}>
                {packet.scientificNeutralityAr ||
                  'ملاحظة علمية: التحقق الرمزي ومراجعة المحتوى يضمنان السلامة الرياضية والبيداغوجية للمنهاج، ولا يُعدّان بديلاً عن التحقق السيكومتري الميداني.'}
              </div>
            </div>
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
                  {card.loopFootAr && (
                    <div className="qp-a6-key">
                      <strong>المتابعة: </strong>
                      <span>{card.loopFootAr}</span>
                    </div>
                  )}
                </section>
              ))}
            </div>
          </article>
        )}
      </main>

      {(isMobile || fitScale < 0.98 || zoomMode !== 'fit') && (
        <div className="qp-floating-zoom no-print">
          <div className="qp-floating-zoom-bar">
            <button
              type="button"
              className={`qp-zoom-btn ${activeTab === 'student' ? 'active' : ''}`}
              onClick={() => setActiveTab('student')}
            >
              الورقة
            </button>
            <button
              type="button"
              className={`qp-zoom-btn ${activeTab === 'summary' ? 'active' : ''}`}
              onClick={() => setActiveTab('summary')}
            >
              الخلاصة
            </button>
            <span className="qp-zoom-sep" aria-hidden="true" />
            <button
              type="button"
              className="qp-zoom-btn"
              onClick={() =>
                setZoomMode(Math.max(0.36, Number((effectiveScale - 0.15).toFixed(2))))
              }
              title="تصغير الورقة"
              aria-label="تصغير الورقة"
            >
              <ZoomOut size={14} />
            </button>
            <button
              type="button"
              className="qp-zoom-btn accent"
              onClick={() => setZoomMode((prev) => (prev === 'fit' ? 1 : 'fit'))}
              title={zoomMode === 'fit' ? 'تكبير إلى الحجم الأصلي 100%' : 'ملاءمة عرض الشاشة'}
            >
              {zoomMode === 'fit' ? 'ملاءمة' : `${Math.round(effectiveScale * 100)}%`}
            </button>
            <button
              type="button"
              className="qp-zoom-btn"
              onClick={() =>
                setZoomMode(Math.min(1.6, Number((effectiveScale + 0.15).toFixed(2))))
              }
              title="تكبير الورقة"
              aria-label="تكبير الورقة"
            >
              <ZoomIn size={14} />
            </button>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
