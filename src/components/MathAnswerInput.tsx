import React, { useEffect, useRef, useState } from 'react';
import { MathExpr, MathText } from './MathText';
import {
  DRAW_TAB_LABEL,
  GeoBoardType,
  GeoDrawingSnapshot,
  GeoGraphPad,
  hasGeoDrawingContent,
} from './GeoGraphPad';
import { AdaptiveWorkspaceProfile } from '../lib/geoWorkspaceProfile';

/* =========================================================================
   Custom Touch + Physical-Keyboard Multi-Step Math Copybook (1AP – 3AS)
   Built for Algerian students on phones and computers:
   - Dedicated lined step per calculation with red copybook margin gutter
   - Extra blank margin lines underneath so students can tap to write next step
   - Geometry & interval symbol row (∈, ∉, ⊥, ∥, °, →, [, ], ;)
   - Built-in interactive Geometry & Graph Drawing Pad tab (معلم / مرصوفة / مستقيم مدرّج)
   - Lined Arabic proof mode and "حللتها على الورقة" shortcut
   ========================================================================= */

export type KeypadLevel = 'primary' | 'basic' | 'algebra' | 'advanced';
type InputMode = 'math' | 'text' | 'draw';

export function keypadLevelForTrack(track?: string): KeypadLevel {
  if (!track) return 'basic';
  if (/^[1-5]AP$/i.test(track)) return 'primary';
  if (/^1AM$/i.test(track)) return 'basic';
  if (/^[2-4]AM$/i.test(track)) return 'algebra';
  return 'advanced';
}

const CSS = `
.mk{margin-top:4px;font-family:'Tajawal',system-ui,sans-serif}
.mk-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.mk-lbl{font-family:'Alexandria',sans-serif;font-size:13.5px;color:var(--muted,#4D5D57);font-weight:600}
.mk-mode{display:inline-flex;flex-wrap:wrap;gap:6px}
.mk-mode button{min-height:36px;padding:0 13px;border:1px solid var(--border-strong,#B6C2BC);border-radius:3px;font-family:'Alexandria',sans-serif;font-size:13px;font-weight:600;background:var(--sheet,#fff);color:var(--muted,#4D5D57);white-space:nowrap;display:inline-flex;align-items:center;gap:6px;transition:background-color 120ms ease,color 120ms ease,border-color 120ms ease}
.mk-mode button:hover{border-color:var(--teal,#0B5D4B);color:var(--teal,#0B5D4B)}
.mk-mode button.is-geo-hint{border-color:color-mix(in srgb,var(--teal,#0B5D4B) 55%,var(--border-strong,#B6C2BC));color:var(--teal,#0B5D4B);background:color-mix(in srgb,var(--teal,#0B5D4B) 7%,var(--sheet,#fff))}
.mk-mode button[aria-pressed=true]{background:var(--teal,#0B5D4B);border-color:var(--teal,#0B5D4B);color:var(--teal-ink,#FDFCF9)}
.mk-dot{width:7px;height:7px;border-radius:1px;background:currentColor;display:inline-block}

/* Lined Copybook Multi-Step Sheet */
.mk-sheet{border:1px solid var(--border-strong,#B6C2BC);border-top:2px solid var(--ink,#141C1A);border-radius:3px;overflow:hidden;background:var(--sheet,#fff);cursor:text;
  transition:border-color 120ms ease}
.mk-sheet:focus{outline:none;border-color:var(--teal,#0B5D4B)}
.mk-sheet-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 14px;
  border-bottom:1px solid var(--border,#D9E0DC);
  background:var(--band,#F3F5F2);font-family:'Alexandria',sans-serif;font-size:12.5px;font-weight:500;color:var(--muted,#4D5D57)}
.mk-sheet-add{font-family:'Alexandria',sans-serif;font-size:12.5px;font-weight:600;
  color:var(--teal,#0B5D4B);border-bottom:1px solid color-mix(in srgb,var(--teal,#0B5D4B) 45%,transparent);padding:1px 0}
.mk-sheet-add:hover{border-bottom-color:var(--teal,#0B5D4B)}

.mk-row{display:flex;align-items:stretch;min-height:46px;
  border-bottom:1px dashed color-mix(in srgb,var(--border,#D9E0DC) 95%,transparent);
  transition:background-color 110ms ease}
.mk-row:last-child{border-bottom:none}
.mk-row.is-active{background:color-mix(in srgb,var(--blue,#164E9F) 5%,transparent)}
.mk-row.is-blank{min-height:36px;cursor:pointer}
.mk-row.is-blank:hover{background:color-mix(in srgb,var(--teal,#0B5D4B) 4%,transparent)}

.mk-gutter{flex:none;width:52px;display:flex;align-items:center;justify-content:center;
  font-family:'Alexandria',sans-serif;font-size:11.5px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--muted,#4D5D57);
  border-left:1.5px solid color-mix(in srgb,var(--red,#B83227) 42%,transparent);
  user-select:none;padding:4px}
.mk-row.is-active .mk-gutter{color:var(--blue,#164E9F)}
.mk-row.is-blank .mk-gutter{opacity:.4}

.mk-cell{flex:1;min-width:0;padding:8px 14px;display:flex;align-items:center;
  font-family:'STIX Two Text','Cambria Math',serif;font-size:23px;line-height:1.4;
  direction:ltr;text-align:left;color:var(--blue,#164E9F);word-break:break-word;overflow-x:auto}
.mk-cell.is-rtl-hint{direction:rtl;text-align:right;justify-content:flex-start}
.mk-phd{font-family:'Tajawal',system-ui,sans-serif;font-size:15px;color:var(--muted,#4D5D57);
  direction:rtl;display:inline-block;text-align:right}
.mk-blank-hint{font-family:'Tajawal',system-ui,sans-serif;font-size:13.5px;
  color:color-mix(in srgb,var(--muted,#4D5D57) 70%,transparent);direction:rtl;width:100%;text-align:right;
  user-select:none}
.mk-caret{display:inline-block;width:2px;height:1.12em;background:var(--ink,#141C1A);vertical-align:text-bottom;margin:0 1px}
@media(prefers-reduced-motion:no-preference){.mk-sheet:focus .mk-caret{animation:mkb 1s steps(1) infinite}}
@keyframes mkb{50%{opacity:0}}

.mk-row-del{flex:none;width:36px;display:flex;align-items:center;justify-content:center;
  color:var(--muted,#4D5D57);font-size:16px;opacity:.6;transition:opacity 110ms ease,color 110ms ease}
.mk-row-del:hover{opacity:1;color:var(--red,#B83227)}

/* Lined Arabic Text / Proof Copybook Mode */
.mk-ar-wrap{display:flex;border:1px solid var(--border-strong,#B6C2BC);border-top:2px solid var(--ink,#141C1A);border-radius:3px;overflow:hidden;background:var(--sheet,#fff);
  transition:border-color 120ms ease}
.mk-ar-margin{flex:none;width:44px;border-left:1.5px solid color-mix(in srgb,var(--red,#B83227) 42%,transparent);
  background:var(--band,#F3F5F2)}
.mk-ar-input{display:block;flex:1;min-width:0;min-height:185px;padding:10px 14px;border:none;
  background-color:transparent;
  background-image:repeating-linear-gradient(
    to bottom,
    transparent 0,
    transparent 37px,
    color-mix(in srgb,var(--border,#D9E0DC) 90%,transparent) 37px,
    color-mix(in srgb,var(--border,#D9E0DC) 90%,transparent) 38px
  );
  background-position:0 8px;
  color:var(--ink,#141C1A);font-family:'Tajawal',system-ui,sans-serif;
  font-size:17px;line-height:38px;direction:rtl;text-align:right;border-radius:0;resize:vertical}
.mk-ar-input:focus{outline:none}
.mk-ar-wrap:focus-within{border-color:var(--teal,#0B5D4B)}
.mk-ar-input::placeholder{color:var(--muted,#4D5D57)}

/* Multi-Step Live Textbook Preview */
.mk-prev{margin-top:10px;border:1px solid var(--border,#D9E0DC);border-radius:3px;overflow:hidden;
  background:var(--band,#F3F5F2)}
.mk-prev-head{display:flex;align-items:center;justify-content:space-between;padding:6px 14px;
  border-bottom:1px solid var(--border,#D9E0DC)}
.mk-prevl{font-family:'Alexandria',sans-serif;font-size:12.5px;color:var(--muted,#4D5D57);font-weight:600}
.mk-prev-steps{display:flex;flex-direction:column;background:var(--sheet,#fff)}
.mk-prev-row{display:flex;align-items:baseline;min-height:40px;
  border-bottom:1px dashed var(--border,#D9E0DC)}
.mk-prev-row:last-child{border-bottom:none}
.mk-prev-num{flex:none;width:38px;text-align:center;font-family:'STIX Two Text',serif;font-size:13px;font-weight:700;
  color:var(--muted,#4D5D57);font-variant-numeric:tabular-nums;
  border-left:1px solid color-mix(in srgb,var(--red,#B83227) 32%,transparent);padding:7px 4px;align-self:stretch;
  display:flex;align-items:center;justify-content:center}
.mk-prev-expr{flex:1;display:flex;justify-content:flex-end;align-items:center;min-height:38px;
  padding:4px 14px;overflow-x:auto}
.mk-prev .mt-m{font-size:1.42em;color:var(--blue,#164E9F)}

/* Tactile Architectural Math Keypad */
.mk-pad{margin-top:12px;display:grid;grid-template-columns:repeat(5,1fr);gap:5px;direction:ltr;max-width:480px}
.mk-ex{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:5px;padding-bottom:7px;margin-bottom:2px;
  border-bottom:1px solid var(--border,#D9E0DC)}
.mk-k{min-height:48px;min-width:46px;border:1px solid var(--border-strong,#B6C2BC);border-radius:3px;
  background:var(--sheet,#fff);color:var(--ink,#141C1A);
  font-family:'STIX Two Text','Cambria Math',serif;font-size:23px;line-height:1;
  display:flex;align-items:center;justify-content:center;touch-action:manipulation;user-select:none;
  transition:background-color 100ms ease,color 100ms ease,border-color 100ms ease}
.mk-k:hover{background:var(--band,#F3F5F2);border-color:var(--ink,#141C1A)}
.mk-k:active{background:var(--ink,#141C1A);color:var(--sheet,#fff);border-color:var(--ink,#141C1A)}
.mk-k.op{color:var(--blue,#164E9F);border-color:color-mix(in srgb,var(--blue,#164E9F) 36%,var(--border-strong,#B6C2BC));
  background:color-mix(in srgb,var(--blue,#164E9F) 5%,var(--sheet,#fff))}
.mk-k.op:hover,.mk-k.op:active{background:var(--blue,#164E9F);border-color:var(--blue,#164E9F);color:#fff}
.mk-k.fn{flex:1 1 0;min-width:50px;min-height:42px;
  background:var(--band,#F3F5F2);
  border:1px solid var(--border-strong,#B6C2BC);
  color:var(--ink,#141C1A);font-size:19px}
.mk-k.fn:hover,.mk-k.fn:active{background:var(--teal,#0B5D4B);border-color:var(--teal,#0B5D4B);color:var(--teal-ink,#FDFCF9)}
.mk-k.del{border-color:color-mix(in srgb,var(--red,#B83227) 42%,var(--border-strong,#B6C2BC));
  background:color-mix(in srgb,var(--red,#B83227) 5%,var(--sheet,#fff));color:var(--red,#B83227)}
.mk-k.del:hover,.mk-k.del:active{background:var(--red,#B83227);border-color:var(--red,#B83227);color:#fff}
.mk-k.nl{border-color:var(--teal,#0B5D4B);background:var(--teal,#0B5D4B);color:var(--teal-ink,#FDFCF9);grid-column:span 2}
.mk-k.nl:hover,.mk-k.nl:active{background:color-mix(in srgb,var(--teal,#0B5D4B) 84%,#000);border-color:transparent;color:var(--teal-ink,#FDFCF9)}
.mk-k.txt{font-family:'Alexandria',sans-serif;font-size:13px;font-weight:600}
.mk-k .mt-m{font-size:1em;margin:0}

.mk-tools{display:flex;flex-wrap:wrap;gap:14px 18px;align-items:center;margin-top:12px}
.mk-link{font-family:'Alexandria',sans-serif;font-size:13px;font-weight:600;
  color:var(--teal,#0B5D4B);border-bottom:1.5px solid color-mix(in srgb,var(--teal,#0B5D4B) 40%,transparent);
  padding:2px 0}
.mk-link:hover{border-bottom-color:var(--teal,#0B5D4B)}
.mk-hint{font-size:13.5px;color:var(--muted,#4D5D57)}
@media(max-width:520px){.mk-pad{max-width:none;gap:5px}.mk-k{min-height:52px;font-size:22px}.mk-k.fn{min-height:44px}}
`;

let styled = false;
function ensureStyle() {
  if (styled || typeof document === 'undefined') return;
  if (!document.getElementById('qed-keypad-css')) {
    const el = document.createElement('style');
    el.id = 'qed-keypad-css';
    el.textContent = CSS;
    document.head.appendChild(el);
  }
  styled = true;
}

/* -------- normalising what the student types (keypad or keyboard) -------- */

export function sanitizeChar(ch: string): string {
  if (/[\u0660-\u0669]/.test(ch)) return String(ch.charCodeAt(0) - 0x0660);
  const map: Record<string, string> = { '×': '*', '−': '-', '–': '-', '،': ',', '٫': ',', '٪': '%' };
  return map[ch] ?? ch;
}

export function answerVariants(raw: string): string[] {
  const a = raw.replace(/\s+/g, ' ').trim();
  const ascii = a.replace(/÷/g, '/').replace(/×/g, '*').replace(/−/g, '-');
  const asciiDot = ascii.replace(/(\d),(\d)/g, '$1.$2');
  const sup = ascii.replace(/\^2/g, '²').replace(/\^3/g, '³');
  const supDot = sup.replace(/(\d),(\d)/g, '$1.$2');
  const pretty = a.replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/\*/g, '×').replace(/-/g, '−');
  return Array.from(new Set([a, ascii, asciiDot, sup, supDot, pretty])).filter(Boolean);
}

const showRaw = (s: string) => s.replace(/\*/g, '×').replace(/-/g, '−');

/* --------------------------------- keys ---------------------------------- */

interface Key {
  l: React.ReactNode;
  aria: string;
  ins?: string;
  back?: number;
  act?: 'del' | 'clear' | 'left' | 'right' | 'newline';
  cls?: string;
}

const sup = (b: string, e: string) => (
  <span>
    {b}
    <sup style={{ fontSize: '.6em' }}>{e}</sup>
  </span>
);

const fracLabel = (
  <span className="mt-f" style={{ fontSize: '.76em', margin: 0 }}>
    <span className="mt-fn1">□</span>
    <span className="mt-fd">□</span>
  </span>
);

const K = {
  frac: { l: fracLabel, aria: 'كسر', ins: '/', cls: 'fn' } as Key,
  x: { l: <i>x</i>, aria: 'المجهول x', ins: 'x', cls: 'fn' } as Key,
  y: { l: <i>y</i>, aria: 'المجهول y', ins: 'y', cls: 'fn' } as Key,
  a: { l: <i>a</i>, aria: 'a', ins: 'a', cls: 'fn' } as Key,
  b: { l: <i>b</i>, aria: 'b', ins: 'b', cls: 'fn' } as Key,
  sq: { l: sup('x', '2'), aria: 'تربيع', ins: '^2', cls: 'fn' } as Key,
  pow: { l: sup('x', 'n'), aria: 'أس', ins: '^()', back: 1, cls: 'fn' } as Key,
  sqrt: { l: '√', aria: 'جذر تربيعي', ins: '√()', back: 1, cls: 'fn' } as Key,
  pi: { l: 'π', aria: 'باي', ins: 'π', cls: 'fn' } as Key,
  deg: { l: '°', aria: 'درجة', ins: '°', cls: 'fn' } as Key,
  pct: { l: '%', aria: 'بالمئة', ins: '%', cls: 'fn' } as Key,
  le: { l: '≤', aria: 'أصغر أو يساوي', ins: '≤', cls: 'fn' } as Key,
  ge: { l: '≥', aria: 'أكبر أو يساوي', ins: '≥', cls: 'fn' } as Key,
  ne: { l: '≠', aria: 'يخالف', ins: '≠', cls: 'fn' } as Key,
  inf: { l: '∞', aria: 'ما لا نهاية', ins: '∞', cls: 'fn' } as Key,
  ln: { l: 'ln', aria: 'اللوغاريتم النيبيري', ins: 'ln()', back: 1, cls: 'fn' } as Key,
  lt: { l: '<', aria: 'أصغر من', ins: '<', cls: 'fn' } as Key,
  gt: { l: '>', aria: 'أكبر من', ins: '>', cls: 'fn' } as Key,
};

const GEO_KEYS: Key[] = [
  { l: '∈', aria: 'ينتمي', ins: ' ∈ ', cls: 'fn' },
  { l: '∉', aria: 'لا ينتمي', ins: ' ∉ ', cls: 'fn' },
  { l: '⊥', aria: 'يعامد', ins: ' ⊥ ', cls: 'fn' },
  { l: '∥', aria: 'يوازي', ins: ' ∥ ', cls: 'fn' },
  { l: '°', aria: 'درجة', ins: '°', cls: 'fn' },
  { l: '→', aria: 'شعاع', ins: '→', cls: 'fn' },
  { l: '[ ]', aria: 'قطعة أو مجال', ins: '[]', back: 1, cls: 'fn' },
  { l: ';', aria: 'فاصلة إحداثيات', ins: ' ; ', cls: 'fn' },
  { l: '∪', aria: 'اتحاد مجالين', ins: ' ∪ ', cls: 'fn' },
];

const EXTRAS: Record<KeypadLevel, Key[]> = {
  primary: [K.frac, K.lt, K.gt, K.deg, K.pct],
  basic: [K.frac, K.x, K.sq, K.lt, K.gt, K.deg],
  algebra: [K.frac, K.x, K.y, K.sq, K.pow, K.sqrt, K.a, K.b, K.lt, K.gt],
  advanced: [K.frac, K.x, K.y, K.sq, K.pow, K.sqrt, K.pi, K.le, K.ge, K.ne, K.inf, K.ln, K.lt, K.gt],
};

const D = (n: string): Key => ({ l: n, aria: n, ins: n });

const GRID: Key[] = [
  D('7'),
  D('8'),
  D('9'),
  { l: '÷', aria: 'قسمة', ins: '÷', cls: 'op' },
  { l: '⌫', aria: 'امسح الرمز الأخير', act: 'del', cls: 'del' },

  D('4'),
  D('5'),
  D('6'),
  { l: '×', aria: 'ضرب', ins: '*', cls: 'op' },
  { l: 'مسح', aria: 'امسح كل شيء', act: 'clear', cls: 'del txt' },

  D('1'),
  D('2'),
  D('3'),
  { l: '−', aria: 'ناقص', ins: '-', cls: 'op' },
  { l: '(', aria: 'قوس مفتوح', ins: '(', cls: 'op' },

  D('0'),
  { l: ',', aria: 'فاصلة عشرية', ins: ',' },
  { l: '=', aria: 'يساوي', ins: '=', cls: 'op' },
  { l: '+', aria: 'زائد', ins: '+', cls: 'op' },
  { l: ')', aria: 'قوس مغلق', ins: ')', cls: 'op' },

  { l: '◀', aria: 'تحريك المؤشر يساراً', act: 'left' },
  { l: '▶', aria: 'تحريك المؤشر يميناً', act: 'right' },
  { l: 'مسافة', aria: 'مسافة', ins: ' ', cls: 'txt' },
  { l: '↵ سطر جديد', aria: 'إضافة خطوة في سطر جديد', act: 'newline', cls: 'txt nl' },
];

/* -------------------------------- component ------------------------------ */

interface Props {
  value: string;
  onChange: (v: string) => void;
  onSubmit?: () => void;
  onPaper?: () => void;
  level?: KeypadLevel;
  label?: string;
  placeholder?: string;
  compact?: boolean;
  extraMarginLines?: number;
  geoSymbols?: boolean;
  enableDrawingPad?: boolean;
  highlightDrawing?: boolean;
  openDrawTrigger?: number;
  preferredBoard?: GeoBoardType;
  workspaceProfile?: AdaptiveWorkspaceProfile | null;
  drawing?: GeoDrawingSnapshot;
  onDrawingChange?: (next: GeoDrawingSnapshot) => void;
}

export const MathAnswerInput: React.FC<Props> = ({
  value,
  onChange,
  onSubmit,
  onPaper,
  level = 'basic',
  label,
  placeholder = 'اكتب إجابتك هنا…',
  compact = false,
  extraMarginLines = 1,
  geoSymbols = false,
  enableDrawingPad = false,
  highlightDrawing = false,
  openDrawTrigger = 0,
  preferredBoard = 'plane',
  workspaceProfile = null,
  drawing,
  onDrawingChange,
}) => {
  ensureStyle();
  const lines = value.split('\n');
  const [activeLine, setActiveLine] = useState<number>(Math.max(0, lines.length - 1));
  const [caret, setCaret] = useState<number>(lines[lines.length - 1]?.length ?? 0);
  const [padOpen, setPadOpen] = useState<boolean>(!compact);
  const [mode, setMode] = useState<InputMode>('math');
  const [showGeoRow, setShowGeoRow] = useState<boolean>(geoSymbols);
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const lastInternal = useRef<string>(value);
  const lastDrawTriggerRef = useRef<number>(openDrawTrigger);

  useEffect(() => {
    setShowGeoRow(geoSymbols);
  }, [geoSymbols]);

  useEffect(() => {
    if (!enableDrawingPad && mode === 'draw') {
      setMode('math');
    }
  }, [enableDrawingPad, mode]);

  useEffect(() => {
    if (openDrawTrigger > lastDrawTriggerRef.current && enableDrawingPad) {
      setMode('draw');
      rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    lastDrawTriggerRef.current = openDrawTrigger;
  }, [openDrawTrigger, enableDrawingPad]);

  useEffect(() => {
    if (value !== lastInternal.current) {
      lastInternal.current = value;
      const nextLines = value.split('\n');
      const lastIdx = Math.max(0, nextLines.length - 1);
      setActiveLine(lastIdx);
      setCaret(nextLines[lastIdx]?.length ?? 0);
    }
  }, [value]);

  const safeLineIdx = Math.min(activeLine, Math.max(0, lines.length - 1));
  const currentLine = lines[safeLineIdx] ?? '';
  const safeCaret = Math.min(caret, currentLine.length);

  const commitLines = (nextLines: string[], nextLineIdx: number, nextCaret: number) => {
    const normalized = nextLines.length > 0 ? nextLines : [''];
    const joined = normalized.join('\n');
    lastInternal.current = joined;
    onChange(joined);
    const clampedIdx = Math.max(0, Math.min(normalized.length - 1, nextLineIdx));
    setActiveLine(clampedIdx);
    setCaret(Math.max(0, Math.min(normalized[clampedIdx].length, nextCaret)));
  };

  const insert = (tok: string, back = 0) => {
    const updated = [...lines];
    const ln = updated[safeLineIdx] ?? '';
    updated[safeLineIdx] = ln.slice(0, safeCaret) + tok + ln.slice(safeCaret);
    commitLines(updated, safeLineIdx, safeCaret + tok.length - back);
  };

  const insertNewStepLine = () => {
    const updated = [...lines];
    const ln = updated[safeLineIdx] ?? '';
    updated.splice(safeLineIdx, 1, ln.slice(0, safeCaret), ln.slice(safeCaret));
    commitLines(updated, safeLineIdx + 1, 0);
    sheetRef.current?.focus({ preventScroll: true });
  };

  const appendBlankStepLine = () => {
    const updated = [...lines, ''];
    commitLines(updated, updated.length - 1, 0);
    sheetRef.current?.focus({ preventScroll: true });
  };

  const appendTextLineFromDrawing = (summaryLine: string) => {
    const cleaned = lines.filter((l) => l.trim() !== '');
    const next = [...cleaned, summaryLine];
    commitLines(next, next.length - 1, summaryLine.length);
    setMode('math');
  };

  const removeStepLine = (idx: number) => {
    if (lines.length <= 1) {
      commitLines([''], 0, 0);
      return;
    }
    const updated = lines.filter((_, i) => i !== idx);
    const targetIdx = Math.max(0, Math.min(idx - 1, updated.length - 1));
    commitLines(updated, targetIdx, updated[targetIdx].length);
    sheetRef.current?.focus({ preventScroll: true });
  };

  const del = () => {
    if (safeCaret > 0) {
      const updated = [...lines];
      const ln = updated[safeLineIdx];
      updated[safeLineIdx] = ln.slice(0, safeCaret - 1) + ln.slice(safeCaret);
      commitLines(updated, safeLineIdx, safeCaret - 1);
    } else if (safeLineIdx > 0) {
      const updated = [...lines];
      const prevLen = updated[safeLineIdx - 1].length;
      updated[safeLineIdx - 1] = updated[safeLineIdx - 1] + updated[safeLineIdx];
      updated.splice(safeLineIdx, 1);
      commitLines(updated, safeLineIdx - 1, prevLen);
    }
  };

  const moveHorizontal = (d: number) => {
    const nextPos = safeCaret + d;
    if (nextPos >= 0 && nextPos <= currentLine.length) {
      setCaret(nextPos);
    } else if (d < 0 && safeLineIdx > 0) {
      setActiveLine(safeLineIdx - 1);
      setCaret(lines[safeLineIdx - 1].length);
    } else if (d > 0 && safeLineIdx < lines.length - 1) {
      setActiveLine(safeLineIdx + 1);
      setCaret(0);
    }
  };

  const press = (k: Key) => {
    if (k.act === 'del') del();
    else if (k.act === 'clear') commitLines([''], 0, 0);
    else if (k.act === 'left') moveHorizontal(-1);
    else if (k.act === 'right') moveHorizontal(1);
    else if (k.act === 'newline') insertNewStepLine();
    else if (k.ins !== undefined) insert(k.ins, k.back ?? 0);
    sheetRef.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      onSubmit?.();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === 'Enter') {
      e.preventDefault();
      insertNewStepLine();
      return;
    }
    if (k === 'Backspace') {
      e.preventDefault();
      del();
      return;
    }
    if (k === 'Delete') {
      e.preventDefault();
      if (safeCaret < currentLine.length) {
        const updated = [...lines];
        updated[safeLineIdx] = currentLine.slice(0, safeCaret) + currentLine.slice(safeCaret + 1);
        commitLines(updated, safeLineIdx, safeCaret);
      } else if (safeLineIdx < lines.length - 1) {
        const updated = [...lines];
        updated[safeLineIdx] = currentLine + updated[safeLineIdx + 1];
        updated.splice(safeLineIdx + 1, 1);
        commitLines(updated, safeLineIdx, safeCaret);
      }
      return;
    }
    if (k === 'ArrowLeft') {
      e.preventDefault();
      moveHorizontal(-1);
      return;
    }
    if (k === 'ArrowRight') {
      e.preventDefault();
      moveHorizontal(1);
      return;
    }
    if (k === 'ArrowUp') {
      e.preventDefault();
      if (safeLineIdx > 0) {
        const target = safeLineIdx - 1;
        setActiveLine(target);
        setCaret(Math.min(safeCaret, lines[target].length));
      }
      return;
    }
    if (k === 'ArrowDown') {
      e.preventDefault();
      if (safeLineIdx < lines.length - 1) {
        const target = safeLineIdx + 1;
        setActiveLine(target);
        setCaret(Math.min(safeCaret, lines[target].length));
      } else if (currentLine.trim() !== '') {
        appendBlankStepLine();
      }
      return;
    }
    if (k === 'Home') {
      e.preventDefault();
      setCaret(0);
      return;
    }
    if (k === 'End') {
      e.preventDefault();
      setCaret(currentLine.length);
      return;
    }
    if (k.length === 1) {
      e.preventDefault();
      insert(sanitizeChar(k));
    }
  };

  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rawText = e.clipboardData.getData('text').replace(/\r\n?/g, '\n');
    const pastedLines = rawText
      .split('\n')
      .map((ln) => Array.from(ln.replace(/\s+/g, ' ')).map(sanitizeChar).join(''));
    if (pastedLines.length === 0) return;

    const updated = [...lines];
    const leftPart = currentLine.slice(0, safeCaret);
    const rightPart = currentLine.slice(safeCaret);

    if (pastedLines.length === 1) {
      updated[safeLineIdx] = leftPart + pastedLines[0] + rightPart;
      commitLines(updated, safeLineIdx, safeCaret + pastedLines[0].length);
    } else {
      const merged = [
        leftPart + pastedLines[0],
        ...pastedLines.slice(1, -1),
        pastedLines[pastedLines.length - 1] + rightPart,
      ];
      updated.splice(safeLineIdx, 1, ...merged);
      const lastNewIdx = safeLineIdx + merged.length - 1;
      commitLines(updated, lastNewIdx, pastedLines[pastedLines.length - 1].length);
    }
  };

  const nonEmptySteps = lines
    .map((ln, idx) => ({ stepNumber: idx + 1, text: ln.trim() }))
    .filter((s) => s.text.length > 0);

  const hasSketch = hasGeoDrawingContent(drawing);

  return (
    <div ref={rootRef} className="mk">
      <div className="mk-head">
        {label ? <span className="mk-lbl">{label}</span> : <span />}
        <div className="mk-mode" role="group" aria-label="طريقة كتابة الإجابة">
          <button
            type="button"
            aria-pressed={mode === 'math'}
            onClick={() => {
              setMode('math');
              setPadOpen(true);
            }}
          >
            أرقام ورموز
          </button>
          <button
            type="button"
            aria-pressed={mode === 'text'}
            onClick={() => setMode('text')}
          >
            كتابة بالعربية
          </button>
          {enableDrawingPad && (
            <button
              type="button"
              className={highlightDrawing && mode !== 'draw' ? 'is-geo-hint' : undefined}
              aria-pressed={mode === 'draw'}
              onClick={() => setMode('draw')}
            >
              {DRAW_TAB_LABEL}
              {hasSketch && <span className="mk-dot" aria-label="يوجد رسم محفوظ" />}
            </button>
          )}
        </div>
      </div>

      {mode === 'draw' && enableDrawingPad ? (
        <GeoGraphPad
          initialBoard={workspaceProfile?.recommendedBoard ?? preferredBoard}
          profile={workspaceProfile}
          value={drawing}
          onChange={onDrawingChange}
          onInsertText={appendTextLineFromDrawing}
        />
      ) : mode === 'text' ? (
        <div className="mk-ar-wrap">
          <div className="mk-ar-margin" aria-hidden="true" />
          <textarea
            rows={Math.max(5, lines.length + extraMarginLines)}
            className="mk-ar-input"
            value={value}
            onChange={(e) => {
              lastInternal.current = e.target.value;
              onChange(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                onSubmit?.();
              }
            }}
            placeholder={'اكتب كل خطوة من البرهان في سطر مستقل...\nلدينا...\nومنه...\nإذن...'}
          />
        </div>
      ) : (
        <>
          <div
            ref={sheetRef}
            className="mk-sheet"
            role="textbox"
            aria-multiline="true"
            tabIndex={0}
            aria-label={label ?? 'ورقة الإجابة متعددة الخطوات'}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
          >
            <div className="mk-sheet-top">
              <span>إجابتك ({lines.length} {lines.length === 1 ? 'سطر' : 'أسطر'})</span>
              <button
                type="button"
                className="mk-sheet-add"
                onPointerDown={(e) => e.preventDefault()}
                onClick={appendBlankStepLine}
              >
                + سطر جديد
              </button>
            </div>

            {lines.map((ln, idx) => {
              const isActive = idx === safeLineIdx;
              const isEmptyFirst = lines.length === 1 && ln === '';
              const before = isActive ? showRaw(ln.slice(0, safeCaret)) : showRaw(ln);
              const after = isActive ? showRaw(ln.slice(safeCaret)) : '';

              return (
                <div
                  key={idx}
                  className={'mk-row' + (isActive ? ' is-active' : '')}
                  onClick={() => {
                    setActiveLine(idx);
                    setCaret(ln.length);
                    sheetRef.current?.focus({ preventScroll: true });
                  }}
                >
                  <div className="mk-gutter" aria-label={`الخطوة ${idx + 1}`}>
                    {idx + 1}
                  </div>
                  <div className={'mk-cell' + (isEmptyFirst ? ' is-rtl-hint' : '')}>
                    {isEmptyFirst ? (
                      <>
                        <span className="mk-caret" aria-hidden="true" />
                        <span className="mk-phd">{placeholder}</span>
                      </>
                    ) : (
                      <>
                        {before}
                        {isActive && <span className="mk-caret" aria-hidden="true" />}
                        {after}
                        {!isActive && ln === '' && (
                          <span className="mk-blank-hint">اضغط للكتابة…</span>
                        )}
                      </>
                    )}
                  </div>
                  {lines.length > 1 && (
                    <button
                      type="button"
                      className="mk-row-del"
                      title="حذف هذا السطر"
                      aria-label={`حذف السطر ${idx + 1}`}
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        removeStepLine(idx);
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}

            {Array.from({ length: extraMarginLines }).map((_, bIdx) => (
              <div
                key={`blank-${bIdx}`}
                className="mk-row is-blank"
                onClick={() => {
                  if (lines[lines.length - 1].trim() === '' && bIdx === 0) {
                    setActiveLine(lines.length - 1);
                    setCaret(0);
                    sheetRef.current?.focus({ preventScroll: true });
                  } else {
                    appendBlankStepLine();
                  }
                }}
              >
                <div className="mk-gutter" aria-hidden="true">
                  +
                </div>
                <div className="mk-cell is-rtl-hint">
                  {bIdx === 0 && (
                    <span className="mk-blank-hint">اضغط لإضافة سطر جديد…</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {nonEmptySteps.length > 0 && (
            <div className="mk-prev" aria-live="polite">
              <div className="mk-prev-steps">
                {nonEmptySteps.map((st) => {
                  const hasAr = /[\u0600-\u06FF]/.test(st.text);
                  return (
                    <div key={st.stepNumber} className="mk-prev-row">
                      <div className="mk-prev-num">{st.stepNumber}</div>
                      <div className="mk-prev-expr">
                        {hasAr ? (
                          <MathText text={st.text} inlineOnly />
                        ) : (
                          <MathExpr src={st.text} />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {padOpen && (
            <div className="mk-pad" role="group" aria-label="لوحة الرموز الرياضية">
              {showGeoRow && (
                <div className="mk-ex" aria-label="رموز الهندسة والمجالات">
                  {GEO_KEYS.map((k, i) => (
                    <button
                      key={`g-${i}`}
                      type="button"
                      className={'mk-k ' + (k.cls ?? '')}
                      aria-label={k.aria}
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => press(k)}
                    >
                      {k.l}
                    </button>
                  ))}
                </div>
              )}
              <div className="mk-ex">
                {EXTRAS[level].map((k, i) => (
                  <button
                    key={i}
                    type="button"
                    className={'mk-k ' + (k.cls ?? '')}
                    aria-label={k.aria}
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => press(k)}
                  >
                    {k.l}
                  </button>
                ))}
              </div>
              {GRID.map((k, i) => (
                <button
                  key={i}
                  type="button"
                  className={'mk-k ' + (k.cls ?? '')}
                  aria-label={k.aria}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => press(k)}
                >
                  {k.l}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div className="mk-tools">
        {mode === 'math' && (
          <>
            <button type="button" className="mk-link" onClick={() => setPadOpen((v) => !v)}>
              {padOpen ? 'إخفاء لوحة الأرقام' : 'إظهار لوحة الأرقام'}
            </button>
            <button type="button" className="mk-link" onClick={() => setShowGeoRow((v) => !v)}>
              {showGeoRow ? 'إخفاء رموز الهندسة' : 'رموز الهندسة (⊥ ∥ ∈)'}
            </button>
          </>
        )}
        {onPaper && (
          <button type="button" className="mk-link" onClick={onPaper}>
            أجبت على دفتري
          </button>
        )}
      </div>
    </div>
  );
};
