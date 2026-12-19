import React from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

/* =========================================================================
   Why this exists
   Arabic is right-to-left, math is left-to-right. When "(x+3)^2 = x^2+9"
   sits inside an Arabic sentence the bidi algorithm reorders numbers,
   operators and brackets, so equations come out mirrored or scrambled.
   Fix: find every math run, isolate it (dir=ltr + unicode-bidi:isolate),
   and draw it with real fractions, exponents and radicals.
   ========================================================================= */

const CSS = `
.mt-m{font-family:'STIX Two Text','Cambria Math','Times New Roman',serif;font-size:1.2em;line-height:1.3;
  direction:ltr;unicode-bidi:isolate;display:inline-block;white-space:nowrap;vertical-align:baseline;margin:0 .18em;text-align:left}
.mt-n{font-style:normal}
.mt-v{font-style:italic;padding:0 .03em}
.mt-s{font-style:normal}
.mt-fn{font-style:normal;margin-right:.12em}
.mt-u{font-style:normal;margin-left:.22em;font-family:inherit;font-size:.82em}
.mt-o{margin:0 .3em}
.mt-o.u{margin:0 .05em 0 .12em}
.mt-t{display:inline}
.mt-f{display:inline-flex;flex-direction:column;align-items:center;vertical-align:middle;margin:0 .2em;font-size:.96em;line-height:1.25}
.mt-fn1{padding:0 .32em .06em;border-bottom:.075em solid currentColor}
.mt-fd{padding:.06em .32em 0}
.mt-pw{display:inline-block}
.mt-sup{font-size:.68em;line-height:0;vertical-align:.62em;margin-left:.06em;font-style:normal}
.mt-r{display:inline-flex;align-items:stretch}
.mt-rs{font-size:1.15em;line-height:1}
.mt-rb{border-top:.075em solid currentColor;padding:0 .14em;margin-top:.14em}
.mt-ph{display:inline-block;min-width:.72em;height:.92em;border:1.5px dotted var(--red,#D01F1F);vertical-align:-.12em;margin:0 .06em}
.mt-w{direction:ltr;unicode-bidi:isolate;display:inline-block}
.mt-block{display:block;text-align:center;margin:.55em 0;padding:.25em 0;overflow-x:auto;
  border-top:1px dotted currentColor;border-bottom:1px dotted currentColor}
.mt-block>.mt-m{font-size:1.5em;margin:0}
.mt-tex .katex{font-size:1.05em}
`;
let styled = false;
function ensureStyle() {
  if (styled || typeof document === 'undefined') return;
  if (!document.getElementById('qed-math-css')) {
    const el = document.createElement('style');
    el.id = 'qed-math-css';
    el.textContent = CSS;
    document.head.appendChild(el);
  }
  styled = true;
}

/* ---------------------------- tokenizer / parser ------------------------- */

const isDigit = (c?: string) => !!c && /[0-9\u0660-\u0669]/.test(c);
const toWestern = (s: string) =>
  s.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/٫/g, '.');
const FUNCS = ['sqrt', 'sin', 'cos', 'tan', 'ln', 'log', 'lim', 'exp'];
const BIN = new Set(['+', '-', '−', '*', '×', '÷', '=', '<', '>', '≤', '≥', '≠', '≈', '±', ':']);
const OPGLYPH: Record<string, string> = { '*': '×', '-': '−' };
const UNITS = /^(km|cm|mm|dm|kg|mg|ml|mL|cl|dl|min|DA)(?![A-Za-z])/;

function tokenize(s: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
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
      if (prev && isDigit(prev[0])) {
        const um = UNITS.exec(s.slice(i));
        if (um) { out.push('§' + um[1]); i += um[1].length; continue; }
      }
      const m = /^(sqrt|sin|cos|tan|ln|log|lim|exp)(?![A-Za-z])/.exec(s.slice(i));
      if (m) { out.push(m[1]); i += m[1].length; continue; }
      out.push(c); i++; continue;
    }
    if (c === '²') { out.push('^', '2'); i++; continue; }
    if (c === '³') { out.push('^', '3'); i++; continue; }
    const two = s.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '!=' || two === '==') {
      out.push(two === '<=' ? '≤' : two === '>=' ? '≥' : two === '!=' ? '≠' : '=');
      i += 2;
      continue;
    }
    out.push(c); i++;
  }
  return out;
}

type N =
  | { k: 'leaf'; v: string }
  | { k: 'op'; v: string }
  | { k: 'fn'; v: string }
  | { k: 'group'; inner: N[] }
  | { k: 'frac'; n: N[]; d: N[] | null }
  | { k: 'pow'; b: N; e: N[] | null }
  | { k: 'root'; inner: N[] }
  | { k: 'term'; items: N[] };

const isOperandStart = (t?: string) =>
  !!t &&
  (isDigit(t[0]) || /^[A-Za-zπ∞α-ω]$/.test(t) || FUNCS.includes(t) || t === '(' || t === '√' || t[0] === '§');

function parse(tokens: string[]): N[] {
  let p = 0;

  function seq(stop: boolean): N[] {
    const out: N[] = [];
    while (p < tokens.length) {
      const t = tokens[p];
      if (t === ')' && stop) break;
      if (isOperandStart(t)) { out.push(item()); continue; }
      p++;
      out.push(BIN.has(t) ? { k: 'op', v: t } : { k: 'leaf', v: t });
    }
    return out;
  }

  // a product like 2x or 3(x+1), optionally over a denominator: 2x/3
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
    let base = atom();
    while (tokens[p] === '^') {
      p++;
      base = { k: 'pow', b: base, e: expo() };
    }
    return base;
  }

  function expo(): N[] | null {
    const t = tokens[p];
    if (t === undefined || t === ')') return null;
    if (t === '(') {
      p++;
      const inner = seq(true);
      if (tokens[p] === ')') p++;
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
      const inner = seq(true);
      if (tokens[p] === ')') p++;
      return { k: 'group', inner };
    }
    if (t === '√' || t === 'sqrt') {
      if (tokens[p] === '(') {
        p++;
        const inner = seq(true);
        if (tokens[p] === ')') p++;
        return { k: 'root', inner };
      }
      if (isOperandStart(tokens[p])) return { k: 'root', inner: [atom()] };
      return { k: 'root', inner: [] };
    }
    if (FUNCS.includes(t)) return { k: 'fn', v: t };
    return { k: 'leaf', v: t };
  }

  return seq(false);
}

/* -------------------------------- renderer ------------------------------- */

const ph = (key: string) => <span key={key} className="mt-ph" aria-hidden="true" />;

function renderNodes(ns: N[], base: string): React.ReactNode[] {
  return ns.map((n, i) => {
    if (n.k === 'op') {
      const prev = ns[i - 1];
      const unary = !prev || prev.k === 'op';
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
      if (v[0] === '§') return <span key={key} className="mt-u">{v.slice(1)}</span>;
      if (isDigit(v[0])) return <span key={key} className="mt-n">{toWestern(v)}</span>;
      if (/^[A-Za-z]$/.test(v)) return <i key={key} className="mt-v">{v}</i>;
      return <span key={key} className="mt-s">{v}</span>;
    }
    case 'op':
      return <span key={key} className="mt-o">{OPGLYPH[n.v] ?? n.v}</span>;
    case 'fn':
      return <span key={key} className="mt-fn">{n.v}</span>;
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
    case 'root':
      return (
        <span key={key} className="mt-r">
          <span className="mt-rs">√</span>
          <span className="mt-rb">{n.inner.length ? renderNodes(n.inner, key + 'r') : ph(key + 'z')}</span>
        </span>
      );
  }
}

/** Renders one plain math expression, isolated left-to-right. */
export const MathExpr: React.FC<{ src: string }> = ({ src }) => {
  ensureStyle();
  const nodes = React.useMemo(() => parse(tokenize(src)), [src]);
  return (
    <span className="mt-m" dir="ltr">
      {renderNodes(nodes, 'm')}
    </span>
  );
};

/* ------------------------------ LaTeX ($...$) ---------------------------- */

function latexLite(s: string): string {
  return s
    .replace(/\\left|\\right/g, '')
    .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)')
    .replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)')
    .replace(/\\text\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\times|\\cdot/g, '*')
    .replace(/\\div/g, '÷')
    .replace(/\\leq?/g, '≤')
    .replace(/\\geq?/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\pi/g, 'π')
    .replace(/\\infty/g, '∞')
    .replace(/\^\{([^{}]*)\}/g, '^($1)')
    .replace(/[{}]/g, '');
}

const TeX: React.FC<{ src: string; display?: boolean }> = ({ src, display }) => {
  const html = React.useMemo(() => {
    try {
      return katex.renderToString(src, { displayMode: !!display, throwOnError: true, output: 'html', strict: 'ignore' });
    } catch {
      return null;
    }
  }, [src, display]);
  if (html) return <span className="mt-m mt-tex" dir="ltr" dangerouslySetInnerHTML={{ __html: html }} />;
  return <MathExpr src={latexLite(src)} />;
};

/* ------------------- finding bare math inside Arabic prose --------------- */

const AR = /[\u0600-\u06FF\u0750-\u077F]/;
const OPS = /[=+\-−×÷*/^<>≤≥≠≈√π²³∞%°]/;
const ACRONYM = /^\(?[A-Z]{2,}[a-z]*\)?$/;
const DASH = /^[-–—]$/;

type Seg = { t: 'text' | 'math' | 'word'; v: string };
type Tk = { v: string; c: 'ws' | 'math' | 'letters' | 'text'; trail: string };

function classify(core: string): Tk['c'] {
  if (AR.test(core)) return 'text';
  if (/[0-9\u0660-\u0669]/.test(core) || OPS.test(core) || /[()[\]{}]/.test(core)) return 'math';
  if (/^[A-Za-z]$/.test(core) || /^[A-Z]{2,3}$/.test(core)) return 'letters';
  return 'text';
}

function segment(line: string): Seg[] {
  const tks: Tk[] = line
    .split(/(\s+)/)
    .filter((x) => x !== '')
    .map((v) => {
      if (/^\s+$/.test(v)) return { v, c: 'ws' as const, trail: '' };
      const m = /^(.*?)([.,:;،؛؟!]+)$/.exec(v);
      const core = m && m[1] ? m[1] : v;
      const trail = m && m[1] ? m[2] : '';
      return { v: core, c: classify(core), trail };
    });

  // units like "cm" stay attached to the number before them
  tks.forEach((t, i) => {
    if (t.c !== 'text' || !/^(km|cm|mm|dm|kg|mg|ml|mL|cl|dl|min|DA)$/.test(t.v)) return;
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
    if (tk.c !== 'math' && tk.c !== 'letters') {
      pushText(tk.v + tk.trail);
      i++;
      continue;
    }
    let j = i;
    for (;;) {
      if (tks[j].trail) break;
      const nxt = tks[j + 1]?.c === 'ws' ? j + 2 : j + 1;
      if (nxt < tks.length && (tks[nxt].c === 'math' || tks[nxt].c === 'letters')) { j = nxt; continue; }
      break;
    }
    let run = tks.slice(i, j + 1);
    // a lone dash at the edge is a separator in the sentence, not a minus
    let before = '';
    let after = '';
    while (run.length > 1 && DASH.test(run[0].v)) { before += run[0].v + ' '; run = run.slice(1); }
    while (run.length > 1 && DASH.test(run[run.length - 1].v) && !run[run.length - 1].trail) {
      after = ' ' + run[run.length - 1].v + after;
      run = run.slice(0, -1);
    }
    pushText(before);
    const joined = run.map((t) => t.v).join(' ');
    segs.push({ t: run.every((t) => ACRONYM.test(t.v)) ? 'word' : 'math', v: joined });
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
    const inner = raw.startsWith('$$') ? raw.slice(2, -2) : raw.startsWith('$') ? raw.slice(1, -1) : raw.slice(2, -2);
    out.push({ v: inner.trim(), math: true, display });
    last = m.index + raw.length;
  }
  if (last < s.length) out.push({ v: s.slice(last), math: false, display: false });
  return out;
}

/* --------------------------------- public -------------------------------- */

export const MathText: React.FC<{ text?: string; className?: string }> = ({ text = '', className }) => {
  ensureStyle();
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
            if (sg.t === 'math') nodes.push(<MathExpr key={key} src={sg.v} />);
            else if (sg.t === 'word') {
              mathOnly = false;
              nodes.push(<bdi key={key} dir="ltr" className="mt-w">{sg.v}</bdi>);
            } else {
              if (sg.v.trim()) mathOnly = false;
              nodes.push(<React.Fragment key={key}>{sg.v}</React.Fragment>);
            }
          });
        });
        const mathNodes = nodes.filter((n) => !(React.isValidElement(n) && n.type === React.Fragment));
        if ((mathOnly && mathNodes.length === 1) || forceBlock) {
          return <span key={li} className="mt-block">{mathNodes}</span>;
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
