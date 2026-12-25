import React from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import {
  parseExamStatement,
  parseSolutionSteps,
  type ExamStatementLine,
  type SolutionStepLine,
} from '../lib/examLineFormatter';

/* =========================================================================
   RTL-Safe Mathematical Typesetting for Algerian Arabic Curriculum (1AP–3AS)
   Arabic flows right-to-left while mathematical notation flows left-to-right.
   Every math run is isolated with dir="ltr" + unicode-bidi:isolate and drawn
   with real stacked fractions, superscripts/subscripts, vinculum radicals,
   vectors, or KaTeX when LaTeX delimiters ($...$, $$...$$, \(...\), \[...\])
   are present.
   ========================================================================= */

const CSS = `
.mt-m{font-family:'STIX Two Text','Noto Sans Math','Cambria Math','DejaVu Serif',Georgia,'Times New Roman',serif;font-size:1.08em;line-height:1.35;
  direction:ltr;unicode-bidi:isolate;display:inline-block;white-space:nowrap;vertical-align:baseline;
  margin:0 .18em;text-align:left;font-variant-numeric:tabular-nums}
.mt-n{font-style:normal}
.mt-v{font-style:italic;padding:0 .03em}
.mt-s{font-style:normal}
.mt-fn{font-style:normal;margin-right:.14em;letter-spacing:-.01em}
.mt-u{font-style:normal;margin-left:.22em;font-family:'STIX Two Text','IBM Plex Sans Arabic',sans-serif;font-size:.86em}
.mt-o{margin:0 .24em}
.mt-o.u{margin:0 .05em 0 .1em}
.mt-t{display:inline}
.mt-f{display:inline-flex;flex-direction:column;align-items:center;vertical-align:middle;margin:0 .22em;direction:ltr;
  font-size:.92em;line-height:1.18;transform:translateY(-.04em)}
.mt-fn1{padding:0 .32em .14em;border-bottom:1.3px solid currentColor;line-height:1.15}
.mt-fd{padding:.18em .32em 0;line-height:1.15}
.mt-pw{display:inline-block}
.mt-sup{font-size:.72em;line-height:0;position:relative;top:-.45em;vertical-align:baseline;margin-left:.04em;font-style:normal}
.mt-sub{font-size:.7em;line-height:0;position:relative;top:.25em;vertical-align:baseline;margin-left:.04em;font-style:normal}
.mt-prime{font-style:normal;font-weight:700;font-size:1em;margin-left:.03em;margin-right:.04em;position:relative;top:-.04em}
.mt-int{display:inline-flex;align-items:center;margin:0 .16em 0 .08em;vertical-align:middle}
.mt-int-sym{font-size:1.38em;line-height:1;font-style:normal}
.mt-int-lim{display:inline-flex;flex-direction:column;justify-content:space-between;margin-left:.08em;font-size:.66em;line-height:1.08;min-height:1.8em}
.mt-int-hi{align-self:flex-start}
.mt-int-lo{align-self:flex-start}
.mt-r{display:inline-flex;flex-direction:row;align-items:stretch;vertical-align:baseline;direction:ltr;margin:.06em .1em 0 .06em;line-height:1.18}
.mt-rs{position:relative;display:inline-flex;align-items:stretch;flex:none;width:.66em;margin-right:-.5px}
.mt-rsvg{position:relative;top:.68px;width:100%;height:calc(100% - .68px);display:block;overflow:visible}
.mt-rb{display:inline-flex;align-items:baseline;border-top:1.35px solid currentColor;padding:.14em .18em .02em .12em}
.mt-vec{position:relative;display:inline-block;padding-top:.14em;font-style:normal}
.mt-vec::before{content:'→';position:absolute;top:-.58em;left:50%;transform:translateX(-50%);font-size:.72em;line-height:1}
.mt-ang{position:relative;display:inline-flex;flex-direction:column;align-items:center;line-height:1.05;vertical-align:baseline;margin:0 .06em;font-style:normal}
.mt-ang-hat{width:100%;min-width:.62em;height:.34em;display:block;margin-bottom:-.08em;overflow:visible}
.mt-ph{display:inline-block;min-width:.74em;height:.94em;border:1.5px dotted var(--red,#C83E2B);vertical-align:-.12em;margin:0 .06em}
.mt-blank{display:inline-block;min-width:2.4em;padding:0 .25em;margin:0 .18em;border-bottom:1.5px dotted var(--brand,#25788C);background:var(--brand-soft,#E5F3F6);color:var(--brand,#25788C);border-radius:2px;font-family:'STIX Two Text',Georgia,serif;font-weight:700;font-size:.9em;line-height:1.1;text-align:center;vertical-align:baseline}
.qp-sheet .mt-blank,.qp-sheet .mt-ph{background:transparent !important;color:#000000 !important;border-color:#000000 !important;border-radius:0 !important}
.qp-sheet .mt-blank{min-width:2.8em;border-bottom:1.25px dotted #000000 !important;color:transparent !important}
@media print{.mt-blank,.mt-ph{background:transparent !important;color:#000000 !important;border-color:#000000 !important;border-radius:0 !important}.mt-blank{color:transparent !important;border-bottom:1.25px dotted #000000 !important}}
.mt-w{direction:ltr;unicode-bidi:isolate;display:inline-block;font-family:'STIX Two Text','IBM Plex Mono',serif;margin:0 .1em}
.mt-code{direction:ltr;unicode-bidi:isolate;display:inline-block;font-family:'IBM Plex Mono','STIX Two Text',monospace;
  font-size:.88em;font-weight:600;letter-spacing:-.01em;margin:0 .12em}
.mt-block{display:block;text-align:center;margin:.65em 0;padding:.4em .5em;overflow-x:auto;
  border-top:1px dotted color-mix(in srgb,currentColor 35%,transparent);
  border-bottom:1px dotted color-mix(in srgb,currentColor 35%,transparent)}
.qp-sheet .mt-block{border-top:none;border-bottom:none;margin:.22em 0;padding:.12em 0}
.mt-block>.mt-m{font-size:1.38em;margin:0}
.mt-tex{display:inline-block !important;white-space:normal;direction:ltr;unicode-bidi:isolate;text-align:left}
.mt-tex .katex{font-size:1.06em;direction:ltr;unicode-bidi:isolate;text-align:left}
.mt-tex .katex-display{margin:.35em 0;overflow-x:auto;overflow-y:hidden;text-align:center}

/* Dedicated Exam Question / Sub-Question Line Sheet */
.mt-exam-lines{display:flex;flex-direction:column;gap:0;width:100%}
.mt-exam-row{display:flex;align-items:baseline;gap:10px;padding:9px 2px;
  border-bottom:1px dotted color-mix(in srgb,currentColor 20%,transparent)}
.mt-exam-row:last-child{border-bottom:none}
.mt-exam-row.is-context{padding-top:4px;padding-bottom:11px;
  border-bottom:1px solid color-mix(in srgb,currentColor 16%,transparent)}
.mt-exam-row.is-part{margin-top:8px;padding:8px 0 6px;font-weight:700;
  border-top:1.5px solid color-mix(in srgb,currentColor 28%,transparent);
  border-bottom:1px solid color-mix(in srgb,currentColor 22%,transparent)}
.mt-exam-row.is-question{padding-top:10px;padding-bottom:10px}
.mt-exam-row.is-subquestion{padding-right:26px;padding-top:8px;padding-bottom:8px}
.mt-exam-row.is-item{padding-right:30px;padding-top:7px;padding-bottom:7px}
.mt-exam-mark{flex:none;min-width:28px;font-weight:700;color:var(--red,#C81E1E);
  font-variant-numeric:tabular-nums;text-align:right;line-height:1.4}
.mt-exam-row.is-part .mt-exam-mark{color:var(--ink,#111);text-decoration:underline;
  text-decoration-color:var(--red,#C81E1E);text-underline-offset:4px}
.mt-exam-row.is-subquestion .mt-exam-mark{color:var(--blue,#1A3DB8);min-width:24px}
.mt-exam-row.is-item .mt-exam-mark{color:var(--muted,#4A4A46);min-width:16px}
.mt-exam-body{flex:1;min-width:0}

/* Dedicated Copybook Step Lines (Model Solutions & Student Steps) */
.mt-step-sheet{display:flex;flex-direction:column;width:100%;
  border-top:1px dotted color-mix(in srgb,currentColor 24%,transparent)}
.mt-step-row{display:flex;align-items:baseline;min-height:42px;
  border-bottom:1px dotted color-mix(in srgb,currentColor 24%,transparent)}
.mt-step-gutter{flex:none;width:44px;padding:8px 6px 8px 8px;text-align:center;
  font-size:13px;font-weight:700;color:var(--muted,#4A4A46);font-variant-numeric:tabular-nums;
  border-left:1.5px solid color-mix(in srgb,var(--red,#C81E1E) 42%,transparent);
  user-select:none;align-self:stretch;display:flex;align-items:center;justify-content:center}
.mt-step-content{flex:1;min-width:0;padding:7px 12px 7px 6px;line-height:1.85;overflow-x:auto}
.mt-step-row.is-margin{min-height:36px}
.mt-step-row.is-margin .mt-step-gutter{opacity:.35}
.mt-exam-margin{height:28px;border-bottom:1px dotted color-mix(in srgb,currentColor 14%,transparent)}
`;

let styled = false;
function ensureStyle() {
  if (styled || typeof document === 'undefined') return;
  let el = document.getElementById('qed-math-css') as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = 'qed-math-css';
    document.head.appendChild(el);
  }
  el.textContent = CSS;
  styled = true;
}

/* ---------------------------- tokenizer / parser ------------------------- */

const isDigit = (c?: string) => !!c && /[0-9\u0660-\u0669]/.test(c);
const toWestern = (s: string) =>
  s.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/٫/g, ',');

const FUNCS = ['PGCD', 'PPCM', 'sqrt', 'sin', 'cos', 'tan', 'ln', 'log', 'lim', 'exp'];
const FUNC_RE = /^(PGCD|PPCM|sqrt|sin|cos|tan|ln|log|lim|exp)(?![A-Za-z])/;
const BIN = new Set([
  '+', '-', '−', '*', '×', '·', '÷', '=', '<', '>', '≤', '≥', '≠', '≈', '±', ':', ';',
  '∈', '∉', '⊂', '∪', '∩', '⇒', '⇔', '→', '⊥', '∥',
]);
const OPGLYPH: Record<string, string> = { '*': '×', '-': '−' };
const COMPOUND_UNITS_SRC =
  'DA\\/kg|DA\\/m²|DA\\/m|DA\\/L|DA\\/h|km\\/h|m\\/s|m\\/min|cm\\/s|L\\/min|L\\/s|g\\/cm³|kg\\/m³|g\\/L|mol\\/L|rad\\/s';
const SIMPLE_UNITS_SRC =
  'km²|km|hm|dam|dm²|dm³|dm|cm²|cm³|cm|mm|m²|m³|m|kg|hg|dag|dg|cg|mg|g|hL|daL|dL|cL|mL|ml|cl|dl|L|min|h|s|DA|ua';
const UNITS = new RegExp(`^(${COMPOUND_UNITS_SRC}|${SIMPLE_UNITS_SRC})(?![A-Za-z])`);
const UNIT_TOKEN_EXACT_RE = new RegExp(`^(?:${COMPOUND_UNITS_SRC}|${SIMPLE_UNITS_SRC})$`);
const SKILL_ID_RE = /^[1-5]A[PMS](?:-[A-Z]{1,3})?-\d{3}$/;
const TRACK_CODE_RE = /^[1-5]A[PMS](?:-[A-Z]{1,3})?$/;

const SUP_MAP: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁺': '+', '⁻': '-', 'ⁿ': 'n', 'ⁱ': 'i',
};

const SUB_MAP: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  '₊': '+', '₋': '-', 'ₙ': 'n', 'ᵢ': 'i',
};

function tokenize(s: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }

    // Vector arrow prefix: →AB
    if (c === '→' && /^[A-Za-z]{1,2}/.test(s.slice(i + 1))) {
      const vm = /^[A-Za-z]{1,2}/.exec(s.slice(i + 1));
      if (vm) {
        out.push('⃗' + vm[0]);
        i += 1 + vm[0].length;
        continue;
      }
    }

    // Angle circumflex marker: ∠D, ∠ASL, ∠xOy
    if (c === '∠') {
      const am = /^[A-Za-z]{1,3}(?:'|′)?/.exec(s.slice(i + 1));
      if (am) {
        out.push('§ANG:' + am[0]);
        i += 1 + am[0].length;
        continue;
      }
    }

    // Unicode superscript runs like 10⁻⁴, x², (1/2)ⁿ
    if (SUP_MAP[c]) {
      let run = '';
      while (i < s.length && SUP_MAP[s[i]]) {
        run += SUP_MAP[s[i]];
        i++;
      }
      out.push('^', '(', ...tokenize(run), ')');
      continue;
    }

    // Unicode subscript runs like u₀, u₁, uₙ
    if (SUB_MAP[c]) {
      let run = '';
      while (i < s.length && SUB_MAP[s[i]]) {
        run += SUB_MAP[s[i]];
        i++;
      }
      out.push('_', '(', ...tokenize(run), ')');
      continue;
    }

    // Fill-in-the-blank markers: ..., .., …, ___
    if (c === '…') {
      out.push('§BLANK');
      i++;
      continue;
    }
    if (c === '.' && s[i + 1] === '.') {
      let j = i;
      while (s[j] === '.') j++;
      out.push('§BLANK');
      i = j;
      continue;
    }
    if (c === '_' && s[i + 1] === '_') {
      let j = i;
      while (s[j] === '_') j++;
      out.push('§BLANK');
      i = j;
      continue;
    }

    if (isDigit(c)) {
      let j = i;
      while (isDigit(s[j])) j++;
      if ((s[j] === ',' || s[j] === '.' || s[j] === '٫') && isDigit(s[j + 1])) {
        j++;
        while (isDigit(s[j])) j++;
      }
      out.push(s.slice(i, j));
      i = j;
      continue;
    }

    if (/[A-Za-z]/.test(c)) {
      const prev = out[out.length - 1];
      if (prev && (isDigit(prev[0]) || prev === '§BLANK')) {
        const um = UNITS.exec(s.slice(i));
        if (um) { out.push('§' + um[1]); i += um[1].length; continue; }
      }
      const fm = FUNC_RE.exec(s.slice(i));
      if (fm) { out.push(fm[1]); i += fm[1].length; continue; }
      out.push(c);
      i++;
      continue;
    }

    // Derivative prime marks: f'(x), g''(x), f′(x), g″(x)
    if (c === '″') {
      out.push('″');
      i++;
      continue;
    }
    if (c === "'" || c === '’' || c === '′') {
      const next = s[i + 1];
      if (next === "'" || next === '’' || next === '′') {
        out.push('″');
        i += 2;
      } else {
        out.push('′');
        i++;
      }
      continue;
    }

    const two = s.slice(i, i + 2);
    if (two === '//') {
      out.push('∥');
      i += 2;
      continue;
    }
    if (two === '<=' || two === '>=' || two === '!=' || two === '==' || two === '=>' || two === '->') {
      out.push(
        two === '<=' ? '≤' :
        two === '>=' ? '≥' :
        two === '!=' ? '≠' :
        two === '==' ? '=' :
        two === '=>' ? '⇒' : '→'
      );
      i += 2;
      continue;
    }

    out.push(c);
    i++;
  }
  return out;
}

type N =
  | { k: 'leaf'; v: string }
  | { k: 'op'; v: string }
  | { k: 'fn'; v: string }
  | { k: 'vec'; v: string }
  | { k: 'ang'; v: string }
  | { k: 'prime'; b: N; p: string }
  | { k: 'int'; lo: N[] | null; hi: N[] | null }
  | { k: 'group'; inner: N[] }
  | { k: 'frac'; n: N[]; d: N[] | null }
  | { k: 'pow'; b: N; e: N[] | null }
  | { k: 'sub'; b: N; s: N[] | null }
  | { k: 'root'; inner: N[] }
  | { k: 'term'; items: N[] };

const isOperandStart = (t?: string) =>
  !!t &&
  (isDigit(t[0]) ||
    t === '§BLANK' ||
    t.startsWith('§ANG:') ||
    t === '∫' ||
    /^[A-Za-zπ∞α-ωΑ-Ωℕℤ𝔻ℚℝℂ]$/.test(t) ||
    FUNCS.includes(t) ||
    t === '(' ||
    t === '√' ||
    t[0] === '§' ||
    t[0] === '⃗');

function parse(tokens: string[]): N[] {
  let p = 0;

  function seq(stopChar?: ')' | '}'): N[] {
    const out: N[] = [];
    while (p < tokens.length) {
      const t = tokens[p];
      if (stopChar && t === stopChar) break;
      if (isOperandStart(t)) { out.push(item()); continue; }
      p++;
      out.push(BIN.has(t) ? { k: 'op', v: t } : { k: 'leaf', v: t });
    }
    return out;
  }

  // A product like 2x or 3(x+1), optionally over a denominator: 2x/3
  function item(): N {
    const fs: N[] = [operand()];
    while (isOperandStart(tokens[p])) fs.push(operand());
    let left: N = fs.length > 1 ? { k: 'term', items: fs } : fs[0];
    while (tokens[p] === '/') {
      p++;
      const d = isOperandStart(tokens[p]) ? operand() : null;
      left = { k: 'frac', n: [left], d: d ? [d] : null };
    }
    return left;
  }

  function operand(): N {
    if (tokens[p] === '∫') {
      p++;
      let lo: N[] | null = null;
      let hi: N[] | null = null;
      while (tokens[p] === '_' || tokens[p] === '^') {
        const op = tokens[p++];
        if (op === '_') lo = script();
        else hi = script();
      }
      return { k: 'int', lo, hi };
    }
    let base = atom();
    while (tokens[p] === '′' || tokens[p] === '″' || tokens[p] === '^' || tokens[p] === '_') {
      const op = tokens[p++];
      if (op === '′' || op === '″') {
        base = { k: 'prime', b: base, p: op };
      } else if (op === '^') {
        base = { k: 'pow', b: base, e: script() };
      } else {
        base = { k: 'sub', b: base, s: script() };
      }
    }
    return base;
  }

  function script(): N[] | null {
    const t = tokens[p];
    if (t === undefined || t === ')' || t === '}') return null;
    if (t === '(') {
      p++;
      const inner = seq(')');
      if (tokens[p] === ')') p++;
      return inner;
    }
    if (t === '{') {
      p++;
      const inner = seq('}');
      if (tokens[p] === '}') p++;
      return inner;
    }
    if ((t === '-' || t === '−') && isDigit(tokens[p + 1]?.[0])) {
      const num = tokens[p + 1];
      p += 2;
      return [{ k: 'op', v: '-' }, { k: 'leaf', v: num }];
    }
    if (BIN.has(t) || t === '/') return null;
    p++;
    return [{ k: 'leaf', v: t }];
  }

  function atom(): N {
    const t = tokens[p++];
    if (t === '(') {
      const inner = seq(')');
      if (tokens[p] === ')') p++;
      return { k: 'group', inner };
    }
    if (t === '√' || t === 'sqrt') {
      if (tokens[p] === '(') {
        p++;
        const inner = seq(')');
        if (tokens[p] === ')') p++;
        return { k: 'root', inner };
      }
      if (tokens[p] === '{') {
        p++;
        const inner = seq('}');
        if (tokens[p] === '}') p++;
        return { k: 'root', inner };
      }
      if (isOperandStart(tokens[p])) return { k: 'root', inner: [operand()] };
      return { k: 'root', inner: [] };
    }
    if (t[0] === '⃗') return { k: 'vec', v: t.slice(1) };
    if (t.startsWith('§ANG:')) return { k: 'ang', v: t.slice(5) };
    if (FUNCS.includes(t)) return { k: 'fn', v: t };
    return { k: 'leaf', v: t };
  }

  return seq();
}

/* -------------------------------- renderer ------------------------------- */

const ph = (key: string) => <span key={key} className="mt-ph" aria-hidden="true" />;

function renderNodes(ns: N[], base: string): React.ReactNode[] {
  return ns.map((n, i) => {
    if (n.k === 'op') {
      const prev = ns[i - 1];
      const unary =
        (n.v === '-' || n.v === '−' || n.v === '+' || n.v === '±') &&
        (!prev || prev.k === 'op' || (prev.k === 'leaf' && (prev.v === '[' || prev.v === ']' || prev.v === ';' || prev.v === ',')));
      return (
        <span key={base + i} className={'mt-o' + (unary ? ' u' : '')}>
          {OPGLYPH[n.v] ?? n.v}
        </span>
      );
    }
    return renderNode(n, base + i);
  });
}

function renderNode(n: N, key: string): React.ReactNode {
  switch (n.k) {
    case 'leaf': {
      const v = n.v;
      if (v === '§BLANK') return <span key={key} className="mt-blank" aria-label="فراغ">……</span>;
      if (v[0] === '§') return <span key={key} className="mt-u">{v.slice(1)}</span>;
      if (isDigit(v[0])) return <span key={key} className="mt-n">{toWestern(v)}</span>;
      if (/^[A-Za-z]$/.test(v)) return <i key={key} className="mt-v">{v}</i>;
      return <span key={key} className="mt-s">{v}</span>;
    }
    case 'op':
      return <span key={key} className="mt-o">{OPGLYPH[n.v] ?? n.v}</span>;
    case 'fn':
      return <span key={key} className="mt-fn">{n.v}</span>;
    case 'vec':
      return <span key={key} className="mt-vec">{n.v}</span>;
    case 'ang':
      return (
        <span key={key} className="mt-ang">
          <svg
            className="mt-ang-hat"
            viewBox="0 0 20 7"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M 1 6.2 L 10 1.2 L 19 6.2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span>{n.v}</span>
        </span>
      );
    case 'prime':
      return (
        <span key={key} className="mt-pw">
          {renderNode(n.b, key + 'b')}
          <span className="mt-prime">{n.p}</span>
        </span>
      );
    case 'int':
      return (
        <span key={key} className="mt-int">
          <span className="mt-int-sym">∫</span>
          {(n.hi || n.lo) && (
            <span className="mt-int-lim">
              <span className="mt-int-hi">{n.hi && n.hi.length ? renderNodes(n.hi, key + 'hi') : ''}</span>
              <span className="mt-int-lo">{n.lo && n.lo.length ? renderNodes(n.lo, key + 'lo') : ''}</span>
            </span>
          )}
        </span>
      );
    case 'group':
      return (
        <span key={key} className="mt-g">
          {'('}
          {renderNodes(n.inner, key + 'g')}
          {')'}
        </span>
      );
    case 'term':
      return <span key={key} className="mt-t">{n.items.map((it, i) => renderNode(it, key + 't' + i))}</span>;
    case 'frac': {
      const unwrap = (x: N[]) =>
        x.length === 1 && x[0].k === 'group' ? renderNodes(x[0].inner, key + 'u') : renderNodes(x, key + 'u');
      return (
        <span key={key} className="mt-f">
          <span className="mt-fn1">{unwrap(n.n)}</span>
          <span className="mt-fd">{n.d ? unwrap(n.d) : ph(key + 'p')}</span>
        </span>
      );
    }
    case 'pow':
      return (
        <span key={key} className="mt-pw">
          {renderNode(n.b, key + 'b')}
          <sup className="mt-sup">{n.e && n.e.length ? renderNodes(n.e, key + 'e') : ph(key + 'q')}</sup>
        </span>
      );
    case 'sub':
      return (
        <span key={key} className="mt-pw">
          {renderNode(n.b, key + 'b')}
          <sub className="mt-sub">{n.s && n.s.length ? renderNodes(n.s, key + 's') : ph(key + 'qs')}</sub>
        </span>
      );
    case 'root':
      return (
        <span key={key} className="mt-r">
          <span className="mt-rs" aria-hidden="true">
            <svg
              className="mt-rsvg"
              viewBox="0 0 14 24"
              preserveAspectRatio="none"
              focusable="false"
            >
              <path
                d="M 0.8 14.2 L 3.7 12.4 L 6.7 22.2 L 13.4 0 L 14.8 0"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.35"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </span>
          <span className="mt-rb">
            {n.inner.length ? renderNodes(n.inner, key + 'r') : ph(key + 'z')}
          </span>
        </span>
      );
  }
}

/** Renders one plain mathematical expression, strictly isolated left-to-right (BiDi-safe in RTL). */
export const MathExpr: React.FC<{ src?: string; children?: React.ReactNode; className?: string }> = ({
  src,
  children,
  className,
}) => {
  ensureStyle();
  // Safety guard: never tokenize pure Arabic words letter-by-letter into LTR spans
  const hasArabic = src !== undefined && AR.test(src);
  const nodes = React.useMemo(
    () => (src !== undefined && !hasArabic ? parse(tokenize(src)) : null),
    [src, hasArabic]
  );
  if (hasArabic) {
    return (
      <span dir="rtl" className={className}>
        {src}
      </span>
    );
  }
  return (
    <span
      className={className ? `mt-m ${className}` : 'mt-m'}
      dir="ltr"
      style={{
        direction: 'ltr',
        unicodeBidi: 'isolate',
        display: 'inline-block',
      }}
    >
      {nodes ? renderNodes(nodes, 'm') : children}
    </span>
  );
};

/* ------------------------------ LaTeX ($...$) ---------------------------- */

function latexLite(s: string): string {
  return s
    .replace(/\\left|\\right/g, '')
    .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)')
    .replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)')
    .replace(/\\vec\s*\{([^{}]*)\}/g, '→$1')
    .replace(/\\text\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\times|\\cdot/g, '*')
    .replace(/\\div/g, '÷')
    .replace(/\\leq?/g, '≤')
    .replace(/\\geq?/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\pi/g, 'π')
    .replace(/\\infty/g, '∞')
    .replace(/\\in\b/g, '∈')
    .replace(/\^\{([^{}]*)\}/g, '^($1)')
    .replace(/_\{([^{}]*)\}/g, '_($1)')
    .replace(/[{}]/g, '');
}

const TeX: React.FC<{ src: string; display?: boolean }> = ({ src, display }) => {
  const html = React.useMemo(() => {
    try {
      return katex.renderToString(src, {
        displayMode: !!display,
        throwOnError: true,
        output: 'html',
        strict: 'ignore',
      });
    } catch {
      return null;
    }
  }, [src, display]);
  if (html) {
    return (
      <span
        className="mt-m mt-tex"
        dir="ltr"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  return <MathExpr src={latexLite(src)} />;
};

/* ------------------- finding bare math inside Arabic prose --------------- */

const AR = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const OPS = /[=+\-−×÷*/^_<>≤≥≠≈√π⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿⁱ₀₁₂₃₄₅₆₇₈₉₊₋ₙᵢ∞%°∈∉⊂∪∩⇒⇔→⊥∥∠ΔΓαβγθλμΩ'’′″∫]/;
const ACRONYM = /^\(?[A-Z]{2,}[a-z]*\)?$/;
const DASH = /^[-–—]$/;

type Seg = { t: 'text' | 'math' | 'word' | 'code'; v: string };
type Tk = { v: string; c: 'ws' | 'math' | 'letters' | 'code' | 'text'; trail: string };

function classify(core: string): Tk['c'] {
  if (AR.test(core)) return 'text';
  if (SKILL_ID_RE.test(core) || TRACK_CODE_RE.test(core)) return 'code';
  if (/\.\.|…|__/.test(core)) return 'math';
  if (/[0-9\u0660-\u0669]/.test(core) || OPS.test(core) || /[()[\]{}]/.test(core)) return 'math';
  if (/^[A-Za-z]$/.test(core) || /^[A-Z]{2,3}$/.test(core) || /^[DC][fgh]$/.test(core)) return 'letters';
  return 'text';
}

function normalizeAngleNotations(raw: string): string {
  let s = raw;
  // Explicit \widehat{...} or Unicode combining circumflex (D̂, Â)
  s = s.replace(/\\widehat\{([A-Za-z]{1,3})\}/g, '∠$1');
  s = s.replace(/([A-Za-z]{1,3})\u0302/g, '∠$1');
  // Explicit geometric angle measurements: D = 50°, ASL = 38°, ABC = 45° (excluding °C / °F temperatures)
  s = s.replace(/(?<![A-Za-z∠])([A-Z]{3}|[A-Z])\s*=\s*(\d+(?:[.,]\d+)?\s*°)(?![CF])/g, '∠$1 = $2');
  // Trig functions of 3-letter angles: sin(SRT), cos(ABC), tan(ADB)
  s = s.replace(/\b(sin|cos|tan)\s*\(\s*([A-Z]{3})\s*\)/g, '$1(∠$2)');
  // Equal 3-letter angle pairs: ABC = DKA
  s = s.replace(/(?<![A-Za-z∠])\b([A-Z]{3})\s*=\s*([A-Z]{3})\b/g, '∠$1 = ∠$2');
  // Explicit Arabic angle reference: "الزاوية D" / "قيس الزاوية ASL" / "الزاوية ABC"
  s = s.replace(/((?:قيس\s+)?(?:ال)?زاوية\s+)([A-Z]{3}|[A-Z])(?![A-Za-z])/g, '$1∠$2');
  return s;
}

const AR_POINT_TAG_RE = /(\(\s*\d+(?:[.,]\d+)?\s*ن\s*\))/g;

function segment(rawLine: string): Seg[] {
  // Keep Arabic point badges like "(1 ن)" or "(1.5 ن)" as pure RTL text so "(" never merges into preceding LTR math
  if (AR_POINT_TAG_RE.test(rawLine)) {
    AR_POINT_TAG_RE.lastIndex = 0;
    const parts = rawLine.split(AR_POINT_TAG_RE);
    const merged: Seg[] = [];
    for (const part of parts) {
      if (!part) continue;
      if (/^\(\s*\d+(?:[.,]\d+)?\s*ن\s*\)$/.test(part)) {
        merged.push({ t: 'text', v: ` ${part}` });
      } else {
        for (const seg of segment(part)) {
          const last = merged[merged.length - 1];
          if (seg.t === 'text' && last && last.t === 'text') last.v += seg.v;
          else merged.push(seg);
        }
      }
    }
    return merged;
  }

  // Normalize geometric parallel notation `//` -> `∥`, angle hats, and keep PGCD/PPCM arguments atomic LTR
  const line = normalizeAngleNotations(
    rawLine
      .replace(/(?<!:)\/\//g, '∥')
      .replace(/\b(PGCD|PPCM)\s*\(\s*([^()]+?)\s*\)/g, (_m, fn: string, inner: string) => {
        const compactInner = inner.replace(/\s*;\s*/g, ';');
        return `${fn}(${compactInner})`;
      })
  );

  const rawParts = line.split(/(\s+)/).filter((x) => x !== '');
  let parenDepth = 0;

  const tks: Tk[] = rawParts.map((v) => {
    if (/^\s+$/.test(v)) return { v, c: 'ws' as const, trail: '' };

    const opensInToken = (v.match(/\(/g) || []).length;
    const closesInToken = (v.match(/\)/g) || []).length;
    const depthBefore = parenDepth;
    parenDepth = Math.max(0, parenDepth + opensInToken - closesInToken);

    // Keep standalone `;` inside parentheses (e.g. PGCD(2024 ; 1144), A(6 ; 9)) as math
    if (v === ';' && (depthBefore > 0 || parenDepth > 0)) {
      return { v: ';', c: 'math' as const, trail: '' };
    }

    // Never strip fill-in-the-blank ellipses (`..`, `...`, `…`) as trailing sentence punctuation
    if (/(?:\.\.|…)$/.test(v)) {
      return { v, c: classify(v), trail: '' };
    }
    // Keep ASCII comma or semicolon inside open parentheses like `(AC=6cm,` or `PGCD(2024;`
    if (parenDepth > 0 && /[,;]$/.test(v)) {
      return { v, c: classify(v), trail: '' };
    }
    const m = /^(.*?)([.,:;،؛؟!]+)$/.exec(v);
    const core = m && m[1] ? m[1] : v;
    const trail = m && m[1] ? m[2] : '';
    return { v: core, c: classify(core), trail };
  });

  // Keep standalone `;` between two math tokens (e.g. French intervals ]-2 ; +∞[, [0 ; 5]) as math
  for (let k = 1; k < tks.length - 1; k++) {
    if (tks[k].v === ';' && tks[k].c !== 'math') {
      let prevIdx = k - 1;
      while (prevIdx >= 0 && tks[prevIdx].c === 'ws') prevIdx--;
      let nextIdx = k + 1;
      while (nextIdx < tks.length && tks[nextIdx].c === 'ws') nextIdx++;
      if (
        prevIdx >= 0 &&
        nextIdx < tks.length &&
        (tks[prevIdx].c === 'math' || tks[prevIdx].c === 'letters') &&
        !tks[prevIdx].trail &&
        (tks[nextIdx].c === 'math' || tks[nextIdx].c === 'letters')
      ) {
        tks[k] = { v: ';', c: 'math', trail: '' };
      }
    }
  }

  // Units like "cm", "m", "L", "DA", "kg", "DA/kg", "km/h" stay attached to the number before them
  tks.forEach((t, i) => {
    if (
      (t.c !== 'text' && t.c !== 'math') ||
      !UNIT_TOKEN_EXACT_RE.test(t.v)
    ) {
      return;
    }
    let j = i - 1;
    while (j >= 0 && tks[j].c === 'ws') j--;
    if (j >= 0 && tks[j].c === 'math' && !tks[j].trail) t.c = 'math';
  });

  const segs: Seg[] = [];
  const pushText = (v: string) => {
    if (!v) return;
    const last = segs[segs.length - 1];
    if (last && last.t === 'text') last.v += v;
    else segs.push({ t: 'text', v });
  };

  let i = 0;
  while (i < tks.length) {
    const tk = tks[i];
    if (tk.c === 'code') {
      segs.push({ t: 'code', v: tk.v });
      pushText(tk.trail);
      i++;
      continue;
    }
    if (tk.c !== 'math' && tk.c !== 'letters') {
      pushText(tk.v + tk.trail);
      i++;
      continue;
    }
    let j = i;
    for (;;) {
      if (tks[j].trail) break;
      const nxt = tks[j + 1]?.c === 'ws' ? j + 2 : j + 1;
      if (nxt < tks.length && (tks[nxt].c === 'math' || tks[nxt].c === 'letters')) {
        j = nxt;
        continue;
      }
      break;
    }
    let run = tks.slice(i, j + 1);
    // A lone dash at the edge is a sentence separator, not a minus sign
    let before = '';
    let after = '';
    while (run.length > 1 && DASH.test(run[0].v)) {
      before += run[0].v + ' ';
      run = run.slice(1);
    }
    while (run.length > 1 && DASH.test(run[run.length - 1].v) && !run[run.length - 1].trail) {
      after = ' ' + run[run.length - 1].v + after;
      run = run.slice(0, -1);
    }
    pushText(before);
    const joined = run.map((t) => t.v).join(' ');
    if (run.length === 1 && DASH.test(run[0].v)) {
      pushText(run[0].v);
    } else {
      segs.push({ t: run.every((t) => ACRONYM.test(t.v)) ? 'word' : 'math', v: joined });
    }
    pushText(after + run[run.length - 1].trail);
    i = j + 1;
  }
  return segs;
}

function splitDelims(s: string) {
  const re = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/g;
  const out: Array<{ v: string; math: boolean; display: boolean }> = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ v: s.slice(last, m.index), math: false, display: false });
    const raw = m[0];
    const display = raw.startsWith('$$') || raw.startsWith('\\[');
    const inner = raw.startsWith('$$')
      ? raw.slice(2, -2)
      : raw.startsWith('$')
        ? raw.slice(1, -1)
        : raw.slice(2, -2);
    out.push({ v: inner.trim(), math: true, display });
    last = m.index + raw.length;
  }
  if (last < s.length) out.push({ v: s.slice(last), math: false, display: false });
  return out;
}

/* --------------------------------- public -------------------------------- */

export const MathText: React.FC<{
  text?: string;
  className?: string;
  inlineOnly?: boolean;
}> = ({ text = '', className, inlineOnly = false }) => {
  ensureStyle();
  if (!text) return null;
  const lines = text.split(/\n+/).filter((l, i, a) => l.trim() !== '' || a.length === 1);

  return (
    <span className={className}>
      {lines.map((ln, li) => {
        const nodes: React.ReactNode[] = [];
        let mathOnly = true;
        let forceBlock = false;

        splitDelims(ln).forEach((pt, pi) => {
          if (pt.math) {
            if (pt.display) forceBlock = true;
            nodes.push(<TeX key={`${li}-${pi}`} src={pt.v} display={pt.display} />);
            return;
          }
          segment(pt.v).forEach((sg, si) => {
            const key = `${li}-${pi}-${si}`;
            if (sg.t === 'math') {
              nodes.push(<MathExpr key={key} src={sg.v} />);
            } else if (sg.t === 'code') {
              mathOnly = false;
              nodes.push(
                <bdi key={key} dir="ltr" className="mt-code">
                  {sg.v}
                </bdi>
              );
            } else if (sg.t === 'word') {
              mathOnly = false;
              nodes.push(
                <bdi key={key} dir="ltr" className="mt-w">
                  {sg.v}
                </bdi>
              );
            } else {
              if (sg.v.trim()) mathOnly = false;
              nodes.push(<React.Fragment key={key}>{sg.v}</React.Fragment>);
            }
          });
        });

        const mathNodes = nodes.filter(
          (n) => !(React.isValidElement(n) && n.type === React.Fragment)
        );
        if (!inlineOnly && ((mathOnly && mathNodes.length === 1) || forceBlock)) {
          return (
            <span key={li} className="mt-block">
              {mathNodes}
            </span>
          );
        }
        return (
          <React.Fragment key={li}>
            {li > 0 && <br />}
            {nodes}
          </React.Fragment>
        );
      })}
    </span>
  );
};

/**
 * Renders an exam statement so every part, question (1), 2)...), sub-question (أ), ب)...),
 * and semicolon-separated calculation item appears on its own dedicated line,
 * with optional extra margin lines below for clean reading rhythm.
 */
export const ExamStatementLines: React.FC<{
  text?: string;
  className?: string;
  extraMarginLines?: number;
}> = ({ text = '', className, extraMarginLines = 1 }) => {
  ensureStyle();
  const parsed: ExamStatementLine[] = React.useMemo(() => parseExamStatement(text), [text]);
  if (parsed.length === 0) return null;

  return (
    <div className={className ? `mt-exam-lines ${className}` : 'mt-exam-lines'}>
      {parsed.map((line, idx) => (
        <div key={idx} className={`mt-exam-row is-${line.kind}`}>
          {line.marker ? (
            <span className="mt-exam-mark">{line.marker}</span>
          ) : line.kind === 'item' ? (
            <span className="mt-exam-mark" aria-hidden="true">•</span>
          ) : null}
          <div className="mt-exam-body">
            <MathText text={line.text} inlineOnly={line.kind === 'item'} />
          </div>
        </div>
      ))}
      {extraMarginLines > 0 &&
        Array.from({ length: extraMarginLines }).map((_, i) => (
          <div key={`em-${i}`} className="mt-exam-margin" aria-hidden="true" />
        ))}
    </div>
  );
};

/**
 * Renders a model answer or submitted student derivation with each step
 * on its own dedicated ruled copybook line, plus optional blank margin lines.
 */
export const SolutionStepLines: React.FC<{
  text?: string;
  className?: string;
  extraMarginLines?: number;
}> = ({ text = '', className, extraMarginLines = 1 }) => {
  ensureStyle();
  const steps: SolutionStepLine[] = React.useMemo(() => parseSolutionSteps(text), [text]);
  if (steps.length === 0) return null;

  return (
    <div className={className ? `mt-step-sheet ${className}` : 'mt-step-sheet'}>
      {steps.map((step) => (
        <div key={step.stepNumber} className="mt-step-row">
          <div className="mt-step-gutter" aria-label={`الخطوة ${step.stepNumber}`}>
            {step.marker ?? step.stepNumber}
          </div>
          <div className="mt-step-content">
            <MathText text={step.text} inlineOnly />
          </div>
        </div>
      ))}
      {extraMarginLines > 0 &&
        Array.from({ length: extraMarginLines }).map((_, idx) => (
          <div key={`sm-${idx}`} className="mt-step-row is-margin" aria-hidden="true">
            <div className="mt-step-gutter">·</div>
            <div className="mt-step-content" />
          </div>
        ))}
    </div>
  );
};

