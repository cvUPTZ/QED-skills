import React, { useEffect, useRef, useState } from 'react';
import { MathExpr } from './MathText';

/* =========================================================================
   Why a custom keypad
   A phone's Arabic keyboard has no ×, ÷, √, powers or fractions, and a
   Latin keyboard hides them behind several symbol pages. A 11-year-old in
   1AM will not find them. So: the answer box is NOT a text field (no system
   keyboard pops up). The student taps big keys and sees the expression drawn
   as it will look in the textbook. A physical keyboard still works.
   ========================================================================= */

export type KeypadLevel = 'basic' | 'algebra' | 'advanced';

const CSS = `
.mk{margin-top:6px}
.mk-lbl{font-size:16px;color:var(--muted,#3A3A3A);display:block;margin-bottom:4px}
.mk-box{min-height:58px;padding:10px 12px;border:1.5px solid var(--ink,#000);background:transparent;cursor:text;
  font-family:'STIX Two Text','Cambria Math',serif;font-size:24px;line-height:1.5;direction:ltr;text-align:left;
  color:var(--blue,#1A3DB8);word-break:break-all}
.mk-box:focus{outline:3px solid var(--red,#D01F1F);outline-offset:2px}
.mk-phd{font-family:inherit;font-size:18px;color:var(--muted,#3A3A3A);direction:rtl;display:block;text-align:right}
.mk-caret{display:inline-block;width:2px;height:1.15em;background:var(--ink,#000);vertical-align:text-bottom;margin:0 1px}
@media(prefers-reduced-motion:no-preference){.mk-box:focus .mk-caret{animation:mkb 1s steps(1) infinite}}
@keyframes mkb{50%{opacity:0}}
.mk-prev{margin-top:8px;min-height:52px;padding:6px 12px;border-right:4px solid var(--blue,#1A3DB8);display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.mk-prevl{font-size:15px;color:var(--muted,#3A3A3A)}
.mk-prev .mt-m{font-size:1.5em;color:var(--blue,#1A3DB8)}
.mk-pad{margin-top:10px;display:grid;grid-template-columns:repeat(5,1fr);gap:6px;direction:ltr;max-width:440px}
.mk-ex{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px}
.mk-k{min-height:54px;min-width:54px;border:1.5px solid var(--ink,#000);background:var(--paper,#fff);color:var(--ink,#000);
  font-family:'STIX Two Text','Cambria Math',serif;font-size:24px;line-height:1;display:flex;align-items:center;justify-content:center;touch-action:manipulation}
.mk-k:active,.mk-k:hover{background:var(--ink,#000);color:var(--paper,#fff)}
.mk-k.fn{flex:1 1 0;min-width:62px;background:transparent;border-style:dashed}
.mk-k.del{border-color:var(--red,#D01F1F);color:var(--red,#D01F1F)}
.mk-k.del:active,.mk-k.del:hover{background:var(--red,#D01F1F);color:var(--paper,#fff)}
.mk-k.txt{font-family:'Amiri',serif;font-size:17px;font-weight:700}
.mk-k.wide{grid-column:span 3}
.mk-k .mt-m{font-size:1em;margin:0}
.mk-tools{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:10px}
.mk-link{font-size:16px;font-weight:700;text-decoration:underline;text-decoration-color:var(--red,#D01F1F);text-decoration-thickness:2px;text-underline-offset:6px}
@media(max-width:480px){.mk-pad{max-width:none}.mk-k{min-height:58px}}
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

/** Several equivalent spellings, so the answer checker can match whichever form the key holds. */
export function answerVariants(raw: string): string[] {
  const a = raw.replace(/\s+/g, ' ').trim();
  const ascii = a.replace(/÷/g, '/').replace(/×/g, '*').replace(/−/g, '-');
  const asciiDot = ascii.replace(/(\d),(\d)/g, '$1.$2');
  const sup = ascii.replace(/\^2/g, '²').replace(/\^3/g, '³');
  const supDot = sup.replace(/(\d),(\d)/g, '$1.$2');
  const pretty = a.replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/\*/g, '×').replace(/-/g, '−');
  return Array.from(new Set([ascii, asciiDot, sup, supDot, pretty])).filter((x) => x !== a);
}

const showRaw = (s: string) => s.replace(/\*/g, '×').replace(/-/g, '−');

/* --------------------------------- keys ---------------------------------- */

interface Key {
  l: React.ReactNode;
  aria: string;
  ins?: string;
  back?: number;
  act?: 'del' | 'clear' | 'left' | 'right';
  cls?: string;
}

const sup = (b: string, e: string) => (
  <span>
    {b}
    <sup style={{ fontSize: '.6em' }}>{e}</sup>
  </span>
);
const fracLabel = (
  <span className="mt-f" style={{ fontSize: '.78em' }}>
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
  le: { l: '≤', aria: 'أصغر أو يساوي', ins: '≤', cls: 'fn' } as Key,
  ge: { l: '≥', aria: 'أكبر أو يساوي', ins: '≥', cls: 'fn' } as Key,
  ne: { l: '≠', aria: 'يخالف', ins: '≠', cls: 'fn' } as Key,
  inf: { l: '∞', aria: 'ما لا نهاية', ins: '∞', cls: 'fn' } as Key,
  ln: { l: 'ln', aria: 'اللوغاريتم النيبيري', ins: 'ln()', back: 1, cls: 'fn' } as Key,
  lt: { l: '<', aria: 'أصغر من', ins: '<', cls: 'fn' } as Key,
  gt: { l: '>', aria: 'أكبر من', ins: '>', cls: 'fn' } as Key,
};

const EXTRAS: Record<KeypadLevel, Key[]> = {
  basic: [K.frac, K.x, K.sq, K.lt, K.gt],
  algebra: [K.frac, K.x, K.y, K.sq, K.pow, K.sqrt, K.a, K.b, K.lt, K.gt],
  advanced: [K.frac, K.x, K.y, K.sq, K.pow, K.sqrt, K.pi, K.le, K.ge, K.ne, K.inf, K.ln, K.lt, K.gt],
};

const D = (n: string): Key => ({ l: n, aria: n, ins: n });
const GRID: Key[] = [
  D('7'), D('8'), D('9'),
  { l: '÷', aria: 'قسمة', ins: '÷' },
  { l: '⌫', aria: 'امسح الرمز الأخير', act: 'del', cls: 'del' },
  D('4'), D('5'), D('6'),
  { l: '×', aria: 'ضرب', ins: '*' },
  { l: 'مسح', aria: 'امسح كل شيء', act: 'clear', cls: 'del txt' },
  D('1'), D('2'), D('3'),
  { l: '−', aria: 'ناقص', ins: '-' },
  { l: '(', aria: 'قوس مفتوح', ins: '(' },
  D('0'),
  { l: ',', aria: 'فاصلة عشرية', ins: ',' },
  { l: '=', aria: 'يساوي', ins: '=' },
  { l: '+', aria: 'زائد', ins: '+' },
  { l: ')', aria: 'قوس مغلق', ins: ')' },
  { l: '◀', aria: 'تحريك المؤشر يساراً', act: 'left' },
  { l: '▶', aria: 'تحريك المؤشر يميناً', act: 'right' },
  { l: 'مسافة', aria: 'مسافة', ins: ' ', cls: 'txt wide' },
];

/* -------------------------------- component ------------------------------ */

interface Props {
  value: string;
  onChange: (v: string) => void;
  onSubmit?: () => void;
  /** Student solved it on paper: skip typing and go to self-check. */
  onPaper?: () => void;
  level?: KeypadLevel;
  label?: string;
  placeholder?: string;
}

export const MathAnswerInput: React.FC<Props> = ({
  value,
  onChange,
  onSubmit,
  onPaper,
  level = 'basic',
  label,
  placeholder = 'اكتب إجابتك هنا',
}) => {
  ensureStyle();
  const [caret, setCaret] = useState<number>(value.length);
  const [padOpen, setPadOpen] = useState<boolean>(true);
  const boxRef = useRef<HTMLDivElement>(null);
  const lastInternal = useRef<string>(value);

  // value changed from outside (reset, restore a saved answer): put the caret at the end
  useEffect(() => {
    if (value !== lastInternal.current) {
      lastInternal.current = value;
      setCaret(value.length);
    }
  }, [value]);

  const commit = (next: string, nextCaret: number) => {
    lastInternal.current = next;
    onChange(next);
    setCaret(nextCaret);
  };
  const insert = (tok: string, back = 0) =>
    commit(value.slice(0, caret) + tok + value.slice(caret), caret + tok.length - back);
  const del = () => {
    if (caret > 0) commit(value.slice(0, caret - 1) + value.slice(caret), caret - 1);
  };
  const move = (d: number) => setCaret(Math.max(0, Math.min(value.length, caret + d)));

  const press = (k: Key) => {
    if (k.act === 'del') del();
    else if (k.act === 'clear') commit('', 0);
    else if (k.act === 'left') move(-1);
    else if (k.act === 'right') move(1);
    else if (k.ins !== undefined) insert(k.ins, k.back ?? 0);
    boxRef.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === 'Enter') { e.preventDefault(); onSubmit?.(); return; }
    if (k === 'Backspace') { e.preventDefault(); del(); return; }
    if (k === 'Delete') {
      e.preventDefault();
      if (caret < value.length) commit(value.slice(0, caret) + value.slice(caret + 1), caret);
      return;
    }
    if (k === 'ArrowLeft') { e.preventDefault(); move(-1); return; }
    if (k === 'ArrowRight') { e.preventDefault(); move(1); return; }
    if (k === 'Home') { e.preventDefault(); setCaret(0); return; }
    if (k === 'End') { e.preventDefault(); setCaret(value.length); return; }
    if (k.length === 1) { e.preventDefault(); insert(sanitizeChar(k)); }
  };

  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const t = Array.from(e.clipboardData.getData('text').replace(/\s+/g, ' ')).map(sanitizeChar).join('');
    if (t) insert(t);
  };

  const before = showRaw(value.slice(0, caret));
  const after = showRaw(value.slice(caret));

  return (
    <div className="mk">
      {label && <span className="mk-lbl">{label}</span>}

      <div
        ref={boxRef}
        className="mk-box"
        role="textbox"
        tabIndex={0}
        aria-label={label ?? 'إجابتك'}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onClick={() => boxRef.current?.focus({ preventScroll: true })}
      >
        {value === '' ? (
          <>
            <span className="mk-caret" aria-hidden="true" />
            <span className="mk-phd">{placeholder}</span>
          </>
        ) : (
          <>
            {before}
            <span className="mk-caret" aria-hidden="true" />
            {after}
          </>
        )}
      </div>

      <div className="mk-prev" aria-live="polite">
        <span className="mk-prevl">كما ستظهر في الكتاب</span>
        {value.trim() ? <MathExpr src={value} /> : <span className="mk-prevl">…</span>}
      </div>

      {padOpen && (
        <div className="mk-pad" role="group" aria-label="لوحة الرموز الرياضية">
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

      <div className="mk-tools">
        <button type="button" className="mk-link" onClick={() => setPadOpen((v) => !v)}>
          {padOpen ? 'أخفِ لوحة الرموز' : 'أظهر لوحة الرموز'}
        </button>
        {onPaper && (
          <button type="button" className="mk-link" onClick={onPaper}>
            حللتها على الورقة
          </button>
        )}
      </div>
    </div>
  );
};
